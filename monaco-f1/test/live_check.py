# -*- coding: utf-8 -*-
"""Live GitHub Pages smoke check."""
import time, json
from playwright.sync_api import sync_playwright
LAUNCH = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"]
with sync_playwright() as pw:
    br = pw.chromium.launch(args=LAUNCH)
    ctx = br.new_context(viewport={"width": 1280, "height": 720})
    pg = ctx.new_page(); logs = []
    pg.on("console", lambda m: logs.append((m.type, m.text[:200])) if m.type == "error" else None)
    pg.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:300])))
    pg.goto("https://goldguri6-lab.github.io/d/monaco-f1/?t=" + str(int(time.time())))
    pg.wait_for_function("window.__MONACO && window.__MONACO.ready === true", timeout=120000)
    st = pg.evaluate("window.__MONACO.status()")
    print("LIVE ready:", st["state"], "track:", st["trackLen"], "buildings:", st["buildings"])
    pg.click("#btnPlay"); time.sleep(0.15)
    pg.evaluate("window.__MONACO.stepCountdown(12)")
    pg.evaluate("window.__MONACO.teleportDist(52, 0.0, 230)"); pg.evaluate("window.__MONACO.advance(1.0)")
    st2 = pg.evaluate("window.__MONACO.status()")
    print("LIVE racing:", st2["state"], "kmh:", st2["player"]["kmh"], "fx:", st2["fxOn"], "ai:", [a["kmh"] for a in st2["ai"]], "lightsHidden:", pg.evaluate("document.getElementById('lights').classList.contains('hide')"))
    print("LIVE console errors:", logs[:5])
    br.close()
