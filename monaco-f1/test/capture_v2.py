# -*- coding: utf-8 -*-
"""Capture the 5 required v2 screenshots for MONACO F1 (redesigned UI / controls / FX).
Usage: python3 capture_v2.py [name ...]   (names: title chase ers tcam mobile)

The continuous rAF simulation is paused (simPaused) right after the countdown so every
scenario advances deterministically through window.__MONACO.advance(), and callouts /
timers stay frozen for the frame we capture.
"""
import sys, time, json
from harness import *

W, H = 1280, 720

def main():
    want = sys.argv[1:] or ["title", "chase", "ers", "tcam", "mobile"]
    with sync_playwright() as pw:
        if any(k in want for k in ("title", "chase", "ers", "tcam")):
            br, pg, logs = open_page(pw, W, H)
            wait_frames(pg, 3)

            if "title" in want:
                shot(pg, "v2_01_title.jpg", quality=90)

            pg.click("#btnPlay"); time.sleep(0.15)
            pg.evaluate("window.__MONACO.skipCountdown()")
            pg.evaluate("window.__MONACO.pauseSim(true)")

            if "chase" in want:
                # chase view, high speed, hard LEFT steering with rivals just ahead
                pg.evaluate("window.__MONACO.setCam('chase')")
                pg.evaluate("window.__MONACO.teleportDist(46, -0.6, 228, {gaps:[9, 15, 21, -9, -16], lats:[-2.3, 2.2, 0.4, 2.7, -2.6], cam:'chase'})")
                pg.keyboard.down("ArrowUp"); pg.keyboard.down("ArrowLeft")
                st = pg.evaluate("window.__MONACO.advance(0.42)")
                wait_frames(pg, 3)
                shot(pg, "v2_02_chase_steer_left.jpg", quality=90)
                print("chase:", json.dumps({"player": st["player"], "wheel": pg.evaluate("window.__MONACO.wheel()")}), flush=True)
                pg.keyboard.up("ArrowLeft"); pg.keyboard.up("ArrowUp")

            if "ers" in want:
                # ERS boost + slipstream overtake: rival directly ahead, fire Space, pass it
                pg.evaluate("window.__MONACO.setCam('chase')")
                pg.evaluate("window.__MONACO.teleportDist(70, 0.2, 300, {gaps:[2.4, 14, 22, -8, -15], lats:[0.2, -2.2, 2.3, 2.6, -2.6], cam:'chase'})")
                pg.evaluate("window.__MONACO.advance(0.05)")   # settle grid → P4
                pg.keyboard.down("ArrowUp"); pg.keyboard.down("Space")
                st = None
                for _ in range(60):
                    st = pg.evaluate("window.__MONACO.advance(0.06)")
                    if st["player"]["pos"] <= 3 and st["player"]["boost"] and st["callout"] == "OVERTAKE!":
                        break
                st = pg.evaluate("window.__MONACO.advance(0.10)")
                wait_frames(pg, 3)
                shot(pg, "v2_03_ers_overtake.jpg", quality=90)
                print("ers:", json.dumps({"player": st["player"], "callout": st["callout"], "wheel": pg.evaluate("window.__MONACO.wheel()"), "fx": pg.evaluate("window.__MONACO.status().boostFx")}), flush=True)
                pg.keyboard.up("Space"); pg.keyboard.up("ArrowUp")

            if "tcam" in want:
                pg.evaluate("window.__MONACO.setCam('tcam')")
                pg.evaluate("window.__MONACO.teleportDist(52, 0.0, 238, {gaps:[8, 13, 18, -9, -15], lats:[-2.2, 2.3, 0.2, 2.6, -2.6], cam:'tcam'})")
                pg.keyboard.down("ArrowUp"); pg.keyboard.down("ArrowLeft")
                st = pg.evaluate("window.__MONACO.advance(0.40)")
                wait_frames(pg, 4)
                shot(pg, "v2_04_tcam_steer.jpg", quality=90)
                print("tcam:", json.dumps({"wheel": pg.evaluate("window.__MONACO.wheel()"), "lat": st["player"]["lat"]}), flush=True)
                pg.keyboard.up("ArrowLeft"); pg.keyboard.up("ArrowUp")

            print("desktop logs:", logs[:8], flush=True)
            br.close()

        if "mobile" in want:
            br, pg, logs = open_page(pw, 844, 390, mobile=True)
            wait_frames(pg, 2)
            pg.tap("#btnPlay"); time.sleep(0.25)
            pg.evaluate("window.__MONACO.skipCountdown()")
            pg.evaluate("window.__MONACO.pauseSim(true)")
            pg.evaluate("window.__MONACO.teleportDist(58, -0.6, 212, {gaps:[9, 15, 21, -9, -16], lats:[-2.3, 2.2, 0.4, 2.7, -2.6], cam:'chase'})")
            # real multi-touch: hold GAS + LEFT (◀) at the same time via CDP touch points
            gas = pg.locator("#tGas").bounding_box()
            tl = pg.locator("#tL").bounding_box()
            cdp = pg.context.new_cdp_session(pg)
            pts = [
                {"x": gas["x"] + gas["width"] / 2, "y": gas["y"] + gas["height"] / 2, "id": 1},
                {"x": tl["x"] + tl["width"] / 2, "y": tl["y"] + tl["height"] / 2, "id": 2},
            ]
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts})
            st = pg.evaluate("window.__MONACO.advance(0.45)")
            wait_frames(pg, 3)
            shot(pg, "v2_05_mobile_v2.jpg", quality=90)
            print("mobile:", json.dumps({"player": st["player"], "touch": pg.evaluate("({l: document.getElementById('tL').classList.contains('down'), g: document.getElementById('tGas').classList.contains('down')})")}), flush=True)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            print("mobile logs:", logs[:8], flush=True)
            br.close()

if __name__ == "__main__":
    main()
