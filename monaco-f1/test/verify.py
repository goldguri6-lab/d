# -*- coding: utf-8 -*-
"""Functional verification for MONACO F1: countdown, laps, AI, barriers, FX, finish, results."""
import sys, time, json, math, os
from harness import *

PASS = []; FAIL = []
def check(name, cond, detail=""):
    (PASS if cond else FAIL).append(name)
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(detail) if detail != "" else ""), flush=True)

with sync_playwright() as pw:
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    st0 = pg.evaluate("window.__MONACO.status()")
    check("load: title state", st0["state"] == "title")
    check("load: track length 1.6-2.0km", 1600 <= st0["trackLen"] <= 2000, st0["trackLen"])
    check("load: procedural buildings", st0["buildings"] >= 80, st0["buildings"])
    check("load: 6 cars (1 player + 5 AI)", len(st0["ai"]) == 5)

    # --- start countdown via real click; verify 5-light sequence -> racing
    pg.click("#btnPlay"); time.sleep(0.1)
    r1 = pg.evaluate("window.__MONACO.stepCountdown(0.05)")
    check("countdown state entered", r1["state"] == "countdown", r1)
    seq = []
    for _ in range(60):
        r = pg.evaluate("window.__MONACO.stepCountdown(0.22)")
        seq.append((r["state"], r["lightsOn"]))
        if r["state"] != "countdown": break
    lights_seq = [l for (s, l) in seq if s == "countdown"]
    mono = all(lights_seq[i] >= lights_seq[i-1] for i in range(1, len(lights_seq)))
    check("start lights come on progressively 0->5", 0 in lights_seq and 5 in lights_seq and mono and len(set(lights_seq)) >= 4, sorted(set(lights_seq)))
    r4 = pg.evaluate("window.__MONACO.stepCountdown(0.05)")
    racing = r4["state"] == "racing"
    st_r = pg.evaluate("window.__MONACO.status()")
    print("render fps (software swiftshader):", st_r["fps"], flush=True)
    check("countdown -> racing (lights out) & lights cleared", racing and r4["lightsOn"] == 0, r4)
    check("race timer starts near zero", st_r["raceTime"] < 1.5, st_r["raceTime"])

    # --- FX toggle check via button (also verifies DOM)
    pg.evaluate("window.__MONACO.setFX(false)"); wait_frames(pg, 1)
    f_off = pg.evaluate("window.__MONACO.status().fxOn")
    t_off = pg.evaluate("document.getElementById('btnFx').textContent")
    pg.evaluate("window.__MONACO.setFX(true)"); wait_frames(pg, 1)
    f_on = pg.evaluate("window.__MONACO.status().fxOn")
    t_on = pg.evaluate("document.getElementById('btnFx').textContent")
    check("FX toggle off/on + button label", f_off is False and f_on is True and "OFF" in t_off and "ON" in t_on, (t_off, t_on))

    # --- camera cycle via button
    cams = []
    for _ in range(3):
        pg.click("#btnCam"); time.sleep(0.05)
        cams.append(pg.evaluate("window.__MONACO.status().camMode"))
    check("camera cycles chase->tcam->bumper->chase", cams == ["tcam", "bumper", "chase"], cams)

    # --- barrier bounce test (steer hard into the wall, then release)
    pg.evaluate("window.__MONACO.teleportDist(30, 0, 200, {cam:'chase'})")
    pg.keyboard.down("ArrowUp"); pg.keyboard.down("ArrowRight")
    hit = False
    for _ in range(40):
        st = pg.evaluate("window.__MONACO.advance(0.1)")
        if abs(st["player"]["lat"]) >= 6.24: hit = True; break
    lat_at_hit = abs(st["player"]["lat"]); kmh_at_hit = st["player"]["kmh"]
    pg.keyboard.up("ArrowRight")
    samples = []
    for _ in range(10):
        st = pg.evaluate("window.__MONACO.advance(0.06)")
        samples.append((st["player"]["lat"], st["player"]["kmh"]))
    pg.keyboard.up("ArrowUp")
    bounced = any(abs(s[0]) < lat_at_hit - 0.35 for s in samples)
    maxlat = max(abs(s[0]) for s in samples)
    check("player hits barrier & lat clamped (<=6.25)", hit and lat_at_hit <= 6.3 and maxlat <= 6.3, (round(lat_at_hit, 2), round(maxlat, 2), kmh_at_hit))
    check("barrier bounce pushes car back inward", bounced, [(round(a, 2), b) for a, b in samples])

    # --- AI cars move & stay on track
    st_ai = pg.evaluate("window.__MONACO.advance(2.0)")
    ai_kmh = [a["kmh"] for a in st_ai["ai"]]
    ai_lat = [abs(a["lat"]) for a in st_ai["ai"]]
    check("AI rivals accelerate & race", max(ai_kmh) > 80, ai_kmh)
    check("AI cars stay on track", max(ai_lat) <= 6.3, ai_lat)

    # --- full 3-lap race with autopilot: lap counting + finish + results
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.setAutopilot(true)")
    laps_seen = []
    finished = False
    t_s = time.time()
    for step in range(40):
        st = pg.evaluate("window.__MONACO.advance(8.0)")
        laps_seen.append(st["player"]["laps"])
        if st["state"] == "finished" or st["player"]["finished"]:
            finished = True
            break
    dt_adv = time.time() - t_s
    st_f = pg.evaluate("window.__MONACO.status()")
    check("autopilot completes 3 laps & finishes", finished and st_f["player"]["finished"], {"laps": st_f["player"]["laps"], "raceTime": st_f["raceTime"], "adv": round(dt_adv, 2)})
    check("lap counter progressed 1->2->3", laps_seen[0] == 0 and max(laps_seen) >= 3, laps_seen)
    check("best lap recorded", st_f["player"]["best"] is not None and st_f["player"]["best"] > 20, st_f["player"]["best"])
    check("AI completed progress", all(a["prog"] > 1000 for a in st_f["ai"]), [a["prog"] for a in st_f["ai"]])
    # let the finish reveal timer run in the live loop
    try:
        pg.wait_for_function("!document.getElementById('results').classList.contains('hide')", timeout=30000)
        res_visible = True
    except Exception:
        res_visible = False
    rows = pg.evaluate("Array.from(document.querySelectorAll('#resTable .res-row')).map(e=>e.textContent)")
    check("results modal appears with 6 rows", res_visible and len(rows) == 6, rows[:2])

    # --- restart & back to title
    pg.click("#rRestart"); time.sleep(0.2)
    st_rs = pg.evaluate("window.__MONACO.status()")
    check("restart resets to countdown", st_rs["state"] == "countdown" and st_rs["player"]["laps"] == 0, st_rs["state"])
    pg.evaluate("window.__MONACO.toTitle()"); time.sleep(0.2)
    st_t = pg.evaluate("window.__MONACO.status()")
    check("return to title", st_t["state"] == "title")

    # --- livery selector works (rebuild player car)
    pg.click("#liveryRow .swatch:nth-child(3)"); wait_frames(pg, 1)
    lv = pg.evaluate("window.__MONACO.dbg().cars[5].lv")
    check("livery selector changes player car", lv == 2, lv)

    print("console/page errors:", len(logs), logs[:6], flush=True)
    check("zero console / page errors", len(logs) == 0, logs[:3])
    br.close()

print("\nRESULT: %d passed, %d failed" % (len(PASS), len(FAIL)))
if FAIL:
    print("FAILED:", FAIL)
