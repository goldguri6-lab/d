# -*- coding: utf-8 -*-
"""Shared Playwright harness for MONACO F1 visual exploration."""
import os, sys, time, json
from playwright.sync_api import sync_playwright

ROOT = "/workspace/monaco-f1"
URL = "file://" + os.path.join(ROOT, "index.html")
SHOTS = os.path.join(ROOT, "shots")
LAUNCH = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
          "--ignore-gpu-blocklist", "--enable-webgl", "--disable-dev-shm-usage",
          "--autoplay-policy=no-user-gesture-required"]

def stub_routes(ctx):
    ctx.route("**://www.googletagmanager.com/**", lambda r: r.fulfill(status=200, content_type="application/javascript", body="window.dataLayer=window.dataLayer||[];"))
    ctx.route("**://*.google-analytics.com/**", lambda r: r.fulfill(status=200, body=""))
    ctx.route("**://*.analytics.google.com/**", lambda r: r.fulfill(status=200, body=""))

def open_page(pw, w=1280, h=720, mobile=False):
    br = pw.chromium.launch(args=LAUNCH)
    opts = dict(viewport={"width": w, "height": h}, device_scale_factor=1)
    if mobile:
        opts.update(is_mobile=True, has_touch=True)
    ctx = br.new_context(**opts)
    stub_routes(ctx)
    pg = ctx.new_page()
    logs = []
    pg.on("console", lambda m: logs.append((m.type, m.text[:300])) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:500])))
    pg.goto(URL)
    pg.wait_for_function("window.__MONACO && window.__MONACO.ready === true && window.__MONACO.status().state === 'title'", timeout=120000)
    return br, pg, logs

def wait_frames(pg, n=2, timeout=120000):
    f0 = pg.evaluate("window.__MONACO.status().frame")
    pg.wait_for_function("window.__MONACO.status().frame >= %d" % (f0 + n), timeout=timeout)

def shot(pg, name, quality=88):
    path = os.path.join(SHOTS, name)
    pg.screenshot(path=path, type="jpeg", quality=quality)
    print("SHOT", name, flush=True)
    return path
