# -*- coding: utf-8 -*-
"""Capture v3 screenshots: difficulty pills (title / pause / mobile), rival ERS flame, pack battle.
Usage: python3 capture_v3.py [title pause ers pack mobile]   (default: all)
"""
import sys, time, json
from harness import *

W, H = 1280, 720

def main():
    want = sys.argv[1:] or ["title", "pause", "ers", "pack", "mobile"]
    with sync_playwright() as pw:
        if any(k in want for k in ("title", "pause", "ers", "pack")):
            br, pg, logs = open_page(pw, W, H)
            wait_frames(pg, 3)

            if "title" in want:
                shot(pg, "v3_01_title_pro.jpg", quality=90)
                pg.click("#titleDiff [data-diff='INSANE']"); time.sleep(0.12)
                wait_frames(pg, 2)
                shot(pg, "v3_02_title_insane.jpg", quality=90)
                pg.click("#titleDiff [data-diff='PRO']"); time.sleep(0.1)

            pg.click("#btnPlay"); time.sleep(0.15)
            pg.evaluate("window.__MONACO.skipCountdown()")
            pg.evaluate("window.__MONACO.pauseSim(true)")

            if "pause" in want:
                pg.evaluate("window.__MONACO.setDifficulty('PRO')")
                pg.evaluate("window.__MONACO.advance(0.4)")
                pg.click("#btnPause"); time.sleep(0.1)
                wait_frames(pg, 2)
                shot(pg, "v3_03_pause_difficulty.jpg", quality=90)
                pg.click("#pResume"); time.sleep(0.1)

            if "ers" in want:
                # rivals deploy ERS on the main straight → close-up on a boosting rival's exhaust flame
                import math
                pg.evaluate("window.__MONACO.setCam('chase')")
                pg.evaluate("window.__MONACO.teleportDist(150, 0.2, 280, {gaps:[6.5, 11, 15.5, 20, 24.5], lats:[-2.2, 2.1, -0.5, 1.8, -1.4], cam:'chase'})")
                st = None
                for _ in range(12):
                    st = pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
                    if sum(1 for a in st["ai"] if a["boost"] and a["flame"] > 0.8) >= 2: break
                d = pg.evaluate("window.__MONACO.dbg()")
                c = d["cars"][4] if st["ai"][4]["boost"] else d["cars"][3]
                yaw = c["yaw"]; px, py, pz = c["pos"]
                fx, fz = math.sin(yaw), math.cos(yaw)
                pg.evaluate("window.__MONACO.freeCam(%f,%f,%f,%f,%f,%f,44)" % (px - fx * 4.6, 1.15, pz - fz * 4.6, px + fx * 1.2, 0.55, pz + fz * 1.2))
                pg.evaluate("window.__MONACO.advance(0.001)")   # applies the free camera
                pg.evaluate("window.__MONACO.stepRender()")
                wait_frames(pg, 2); time.sleep(0.3)
                shot(pg, "v3_04_rival_ers_flame.jpg", quality=90)
                print("ers:", json.dumps({"ai": [(a["kmh"], a["boost"], a["flame"]) for a in st["ai"]], "t": st["raceTime"]}), flush=True)
                pg.evaluate("window.__MONACO.clearFreeCam()")

            if "pack" in want:
                pg.evaluate("window.__MONACO.setCam('chase')")
                pg.evaluate("window.__MONACO.teleportDist(52, -0.6, 232, {gaps:[5.5, 11, 16, -5, 6], lats:[2.0, -2.4, 0.3, 2.6, -6.5], cam:'chase'})")
                pg.keyboard.down("ArrowUp")
                st = pg.evaluate("window.__MONACO.advance(0.30)")
                wait_frames(pg, 2)
                shot(pg, "v3_05_race_pack_battle.jpg", quality=90)
                print("pack:", json.dumps({"player": st["player"]["kmh"], "ai": [a["kmh"] for a in st["ai"]], "pos": st["player"]["pos"]}), flush=True)
                pg.keyboard.up("ArrowUp")

            print("desktop logs:", logs[:8], flush=True)
            br.close()

        if "mobile" in want:
            br, pg, logs = open_page(pw, 844, 390, mobile=True)
            wait_frames(pg, 3)
            shot(pg, "v3_06_mobile_title_pills.jpg", quality=90)
            print("mobile logs:", logs[:6], flush=True)
            br.close()

if __name__ == "__main__":
    main()
