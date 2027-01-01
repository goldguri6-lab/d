# -*- coding: utf-8 -*-
"""Live GitHub Pages smoke check (v2): load, countdown, arrow keys, steering, wheels, ERS."""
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
    print("LIVE ready:", st["state"], "track:", st["trackLen"], "buildings:", st["buildings"], "quality:", st["quality"])
    pills = pg.evaluate("Array.from(document.querySelectorAll('#titleDiff .dpill')).map(e => e.textContent.trim() + (e.classList.contains('on') ? '*' : ''))")
    print("LIVE difficulty:", st.get("difficulty"), "| title pills:", pills)
    pg.click("#btnPlay"); time.sleep(0.15)
    pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()")
    t = 0.0; seq = []
    for _ in range(300):
        r = pg.evaluate("window.__MONACO.stepCountdown(0.02)"); t += 0.02
        if r["state"] == "countdown": seq.append(r["lightsOn"])
        else: break
    print("LIVE countdown sec:", round(t, 2), "lights:", sorted(set(seq)), "state:", pg.evaluate("window.__MONACO.state"))
    pg.evaluate("window.__MONACO.teleportDist(60, 0, 120, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp")
    s0 = pg.evaluate("window.__MONACO.advance(0.5)")
    pg.keyboard.down("ArrowLeft")
    sL = pg.evaluate("window.__MONACO.advance(0.4)")
    wL = pg.evaluate("window.__MONACO.wheel()")
    pg.keyboard.up("ArrowLeft"); pg.keyboard.down("ArrowRight")
    sR0 = pg.evaluate("window.__MONACO.status()")
    sR = pg.evaluate("window.__MONACO.advance(0.8)")
    wR = pg.evaluate("window.__MONACO.wheel()")
    pg.keyboard.up("ArrowRight"); pg.keyboard.down("Space")
    sE = pg.evaluate("window.__MONACO.advance(0.6)")
    wE = pg.evaluate("window.__MONACO.wheel()")
    pg.keyboard.up("Space"); pg.keyboard.up("ArrowUp")
    print("LIVE ArrowUp 0.5s kmh:", s0["player"]["kmh"])
    print("LIVE ArrowLeft  lat:", s0["player"]["lat"], "->", sL["player"]["lat"], "| pivot:", wL["steerPivotY"], "| steering wheel z:", wL["steerWheelZ"])
    print("LIVE ArrowRight lat:", sR0["player"]["lat"], "->", sR["player"]["lat"], "| pivot:", wR["steerPivotY"], "| steering wheel z:", wR["steerWheelZ"])
    print("LIVE Space boost:", sE["player"]["boost"], "kmh:", sE["player"]["kmh"], "flame:", wE["flameVisible"])
    ok = (sL["player"]["lat"] > s0["player"]["lat"] + 0.6 and sR["player"]["lat"] < sR0["player"]["lat"] - 0.6
          and wL["steerPivotY"][0] > 0.3 and wR["steerPivotY"][0] < -0.3 and sE["player"]["boost"] and wE["flameVisible"]
          and 2.6 <= t <= 3.5 and len(logs) == 0
          and st.get("difficulty") == "PRO" and pills == ["NORMAL", "PRO*", "INSANE"])
    print("LIVE PASS:", ok)
    print("LIVE console errors:", logs[:5])
    br.close()
