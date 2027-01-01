# -*- coding: utf-8 -*-
"""Capture the 7 required screenshots for MONACO F1.
Usage: python3 capture.py [name ...]   (names: title chase fxoff tunnel harbor tcam mobile)
"""
import sys, time, json
from harness import *

W, H = 1280, 720

def ready_race(pg):
    pg.click("#btnPlay"); time.sleep(0.15)
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.setAutopilot(true)")

def main():
    want = sys.argv[1:] or ["title", "chase", "fxoff", "tunnel", "harbor", "tcam", "mobile"]
    with sync_playwright() as pw:
        if "title" in want or "chase" in want or "fxoff" in want or "tunnel" in want or "harbor" in want or "tcam" in want:
            br, pg, logs = open_page(pw, W, H)
            wait_frames(pg, 3)
            if "title" in want:
                shot(pg, "01_title_grid.jpg", quality=90)
            if any(k in want for k in ("chase", "fxoff", "tunnel", "harbor", "tcam")):
                ready_race(pg)
            if "chase" in want:
                pg.evaluate("window.__MONACO.teleportDist(22, -0.3, 225, {gaps:[6.8,11.5,16.5,-8,-14], lats:[-2.4,2.3,-0.2,2.6,-2.6], cam:'chase'})")
                pg.evaluate("window.__MONACO.advance(1.05)")
                pg.evaluate("window.__MONACO.pauseSim(true)")
                wait_frames(pg, 2)
                shot(pg, "02_race_chase_fx_on.jpg", quality=90)
                print("chase:", json.dumps(pg.evaluate("window.__MONACO.status().player")), flush=True)
            if "fxoff" in want:
                if "chase" not in want:
                    pg.evaluate("window.__MONACO.teleportDist(22, -0.3, 225, {gaps:[6.8,11.5,16.5,-8,-14], lats:[-2.4,2.3,-0.2,2.6,-2.6], cam:'chase'})")
                    pg.evaluate("window.__MONACO.advance(1.05)")
                    pg.evaluate("window.__MONACO.pauseSim(true)")
                    wait_frames(pg, 2)
                pg.evaluate("window.__MONACO.setFX(false)")
                wait_frames(pg, 2)
                shot(pg, "03_fx_off_compare.jpg", quality=90)
                pg.evaluate("window.__MONACO.setFX(true)")
                wait_frames(pg, 2)
            pg.evaluate("window.__MONACO.pauseSim(false)")
            if "tunnel" in want:
                pg.evaluate("window.__MONACO.teleportDist(888, 0.0, 205)")
                pg.evaluate("window.__MONACO.advance(0.32)")
                pg.evaluate("window.__MONACO.pauseSim(true)")
                wait_frames(pg, 2)
                shot(pg, "04_tunnel_view.jpg", quality=90)
                print("tunnel:", json.dumps(pg.evaluate("window.__MONACO.status().player")), flush=True)
                pg.evaluate("window.__MONACO.pauseSim(false)")
            if "harbor" in want:
                pg.evaluate("window.__MONACO.teleportDist(1088, 0.0, 178)")
                pg.evaluate("window.__MONACO.advance(0.45)")
                pg.evaluate("window.__MONACO.pauseSim(true)")
                wait_frames(pg, 2)
                shot(pg, "05_harbor_yachts.jpg", quality=90)
                print("harbor:", json.dumps(pg.evaluate("window.__MONACO.status().player")), flush=True)
                pg.evaluate("window.__MONACO.pauseSim(false)")
            if "tcam" in want:
                pg.evaluate("window.__MONACO.teleportDist(52, 0.0, 235, {cam:'tcam'})")
                pg.evaluate("window.__MONACO.advance(1.0)")
                pg.evaluate("window.__MONACO.pauseSim(true)")
                wait_frames(pg, 2)
                shot(pg, "06_tcam_onboard.jpg", quality=90)
                pg.evaluate("window.__MONACO.pauseSim(false)")
            print("desktop logs:", logs[:10], flush=True)
            br.close()

        if "mobile" in want:
            br, pg, logs = open_page(pw, 844, 390, mobile=True)
            pg.evaluate("window.__MONACO.setLivery(1)")
            pg.tap("#btnPlay"); time.sleep(0.2)
            pg.evaluate("window.__MONACO.skipCountdown()")
            pg.evaluate("window.__MONACO.setAutopilot(true)")
            pg.evaluate("window.__MONACO.teleportDist(60, -0.4, 218)")
            pg.evaluate("window.__MONACO.advance(1.2)")
            pg.evaluate("window.__MONACO.pauseSim(true)")
            wait_frames(pg, 2)
            shot(pg, "07_mobile_race.jpg", quality=90)
            print("mobile:", json.dumps(pg.evaluate("window.__MONACO.status().player")), flush=True)
            print("mobile logs:", logs[:10], flush=True)
            br.close()

if __name__ == "__main__":
    main()
