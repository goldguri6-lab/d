# -*- coding: utf-8 -*-
"""Input / pause / touch probe."""
import sys, time, json
from harness import *

with sync_playwright() as pw:
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    # keyboard shortcut G (FX), C (cam)
    fx0 = pg.evaluate("window.__MONACO.status().fxOn")
    pg.keyboard.press("KeyG"); time.sleep(0.1)
    fx1 = pg.evaluate("window.__MONACO.status().fxOn")
    pg.keyboard.press("KeyG"); time.sleep(0.1)
    pg.keyboard.press("KeyC"); time.sleep(0.1)
    cam = pg.evaluate("window.__MONACO.status().camMode")
    pg.keyboard.press("KeyC"); pg.keyboard.press("KeyC"); time.sleep(0.1)
    print("FX toggled by G:", fx0, "->", fx1, "| C cam:", cam, pg.evaluate("window.__MONACO.status().camMode"))

    pg.click("#btnPlay"); time.sleep(0.1)
    pg.evaluate("window.__MONACO.stepCountdown(12)")
    st = pg.evaluate("window.__MONACO.status()")
    print("state:", st["state"], "laps:", st["player"]["laps"], "prog:", st["player"]["prog"])
    # hold W for 2s sim via advance (keys are read from real keydown listeners)
    pg.keyboard.down("KeyW")
    st1 = pg.evaluate("window.__MONACO.advance(1.0)")
    pg.keyboard.down("KeyA")
    st2 = pg.evaluate("window.__MONACO.advance(0.6)")
    pg.keyboard.up("KeyA")
    pg.keyboard.down("Space")
    st3 = pg.evaluate("window.__MONACO.advance(1.0)")
    pg.keyboard.up("Space"); pg.keyboard.up("KeyW")
    print("W accel kmh:", st1["player"]["kmh"], "| A steer lat:", st2["player"]["lat"], "| Space ERS riser:", st3["player"]["ers"])

    # pause button / modal
    pg.click("#btnPause"); time.sleep(0.15)
    p1 = pg.evaluate("({paused: window.__MONACO.status().modalPaused, vis: !document.getElementById('pause').classList.contains('hide')})")
    pg.click("#pResume"); time.sleep(0.15)
    p2 = pg.evaluate("({paused: window.__MONACO.status().modalPaused, vis: !document.getElementById('pause').classList.contains('hide')})")
    print("pause:", p1, "resume:", p2)
    pg.keyboard.press("KeyP"); time.sleep(0.1)
    p3 = pg.evaluate("window.__MONACO.status().modalPaused")
    pg.keyboard.press("Escape"); time.sleep(0.1)
    p4 = pg.evaluate("window.__MONACO.status().modalPaused")
    print("P/Esc pause toggle:", p3, p4)

    # R reset
    pg.evaluate("window.__MONACO.teleportDist(40, 5.5, 200)")
    pg.keyboard.press("KeyR"); time.sleep(0.05)
    st_r = pg.evaluate("window.__MONACO.status().player")
    print("R reset lat/kmh:", st_r["lat"], st_r["kmh"])
    print("logs:", logs[:5])
    br.close()

    # mobile touch
    br, pg, logs = open_page(pw, 844, 390, mobile=True)
    print("body.mobile:", pg.evaluate("document.body.classList.contains('mobile')"), "touch hidden:", pg.evaluate("document.getElementById('touch').classList.contains('hide')"))
    pg.tap("#btnPlay"); time.sleep(0.1)
    print("after play touch hidden:", pg.evaluate("document.getElementById('touch').classList.contains('hide')"))
    pg.evaluate("window.__MONACO.stepCountdown(12)")
    # simulate touch press on GAS via pointer events
    pg.dispatch_event("#tGas", "pointerdown")
    st = pg.evaluate("window.__MONACO.advance(1.0)")
    pg.dispatch_event("#tGas", "pointerup")
    print("touch GAS kmh after 1s:", st["player"]["kmh"])
    pg.dispatch_event("#tL", "pointerdown")
    st2 = pg.evaluate("window.__MONACO.advance(0.6)")
    pg.dispatch_event("#tL", "pointerup")
    print("touch LEFT lat:", st2["player"]["lat"])
    print("mobile logs:", logs[:5])
    br.close()
