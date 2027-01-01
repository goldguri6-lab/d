# -*- coding: utf-8 -*-
"""MONACO F1 v2 verification: arrow keys / steering direction / wheels / ERS / touch / physics / race.

Split into several short browser sessions so the slow software WebGL (SwiftShader) never
idles long enough to hit Chromium's GPU watchdog in this sandbox.
"""
import sys, time, json, math
from harness import *

PASS = []; FAIL = []
def check(name, cond, detail=""):
    (PASS if cond else FAIL).append(name)
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(detail) if detail != "" else ""), flush=True)

def refresh(pg):
    """fresh race, countdown skipped, rAF simulation paused for deterministic stepping"""
    pg.evaluate("window.__MONACO.startRace()")
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")


def session_a(pw):
    """load · countdown · grid controls · arrow keys throttle/steer/brake · wheels · ERS"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 3)
    st0 = pg.evaluate("window.__MONACO.status()")
    check("load: title state", st0["state"] == "title")
    check("load: track length 1.6-2.0km", 1600 <= st0["trackLen"] <= 2000, st0["trackLen"])
    check("load: procedural buildings", st0["buildings"] >= 80, st0["buildings"])
    check("load: 6 cars (1 player + 5 AI)", len(st0["ai"]) == 5)
    check("GA4 G-TSGNR1ZEGZ + game_id monaco-f1 in head", pg.evaluate("""(() => { const h = document.head.innerHTML; return h.includes('G-TSGNR1ZEGZ') && h.includes("monaco-f1"); })()"""))
    check("title: sleek RACE CTA + livery swatches rendered", pg.evaluate("(() => { const b = document.querySelector('#btnPlay .cta-m'); return !!b && b.textContent.trim()==='RACE' && document.querySelectorAll('#liveryRow .swatch').length === 7; })()"))

    # ---------------- countdown ----------------
    pg.click("#btnPlay"); time.sleep(0.12)
    pg.evaluate("window.__MONACO.pauseSim(true)")
    r0 = pg.evaluate("window.__MONACO.status()")
    check("PLAY enters countdown with HOLD GAS prompt visible", r0["state"] == "countdown" and r0["holdMsg"] is True, (r0["state"], r0["holdMsg"]))
    pg.evaluate("window.__MONACO.startRace()")   # reset countdown timer to 0 (sim is paused)
    r1 = pg.evaluate("window.__MONACO.stepCountdown(0.05)")
    check("countdown state entered + HOLD GAS prompt visible", r1["state"] == "countdown" and r1["hold"] is True, r1)
    seq = []; tcd = 0.06
    for _ in range(400):
        r = pg.evaluate("window.__MONACO.stepCountdown(0.02)")
        tcd += 0.02
        if r["state"] == "countdown":
            seq.append(r["lightsOn"])
        else:
            break
    mono = all(seq[i] >= seq[i - 1] for i in range(1, len(seq)))
    check("start lights come on progressively 0->5", 0 in seq and 5 in seq and mono, sorted(set(seq)))
    check("snappy countdown 2.6-3.5s", 2.6 <= tcd <= 3.5, round(tcd, 2))
    st = pg.evaluate("window.__MONACO.status()")
    check("countdown -> racing, hold prompt hidden, lights cleared", st["state"] == "racing" and st["holdMsg"] is False and st["lightsOn"] == 0, (st["state"], st["holdMsg"], st["lightsOn"]))

    # controls live on the grid during countdown: rev + steering pivots + steering wheel
    pg.evaluate("window.__MONACO.startRace()")
    pg.keyboard.down("ArrowLeft"); pg.keyboard.down("ArrowUp")
    pg.evaluate("window.__MONACO.stepCountdown(0.5)")
    pg.evaluate("window.__MONACO.stepCountdown(0.02)")
    wgrid = pg.evaluate("window.__MONACO.wheel()")
    sgrid = pg.evaluate("window.__MONACO.status()")
    pg.keyboard.up("ArrowLeft"); pg.keyboard.up("ArrowUp")
    check("grid: steering pivots & steering wheel turn during countdown", wgrid["steerPivotY"][0] > 0.3 and wgrid["steerPivotY"][1] > 0.3 and wgrid["steerWheelZ"] < -0.5, (wgrid["steerPivotY"], wgrid["steerWheelZ"]))
    check("grid: rev sound/RPM responds to held GAS", sgrid["player"]["rpm"] > 7000, sgrid["player"]["rpm"])

    # ---------------- arrow keys: throttle ----------------
    refresh(pg)
    pg.evaluate("window.__MONACO.setCam('chase')")
    pg.evaluate("window.__MONACO.teleportDist(0, 0, 0, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp")
    marks = {}
    for i in range(120):
        s = pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
        t = round((i + 1) * 0.05, 2)
        kmh = s["player"]["kmh"]
        if "t1" not in marks and t >= 1.0: marks["t1"] = kmh
        if "t100" not in marks and kmh >= 100: marks["t100"] = t
        if "t150" not in marks and kmh >= 150: marks["t150"] = t
        if "t250" not in marks and kmh >= 250: marks["t250"] = t
        if t >= 5.05: break
    check("ArrowUp accelerates immediately (>=55 km/h after 1.0s)", marks.get("t1", 0) >= 55, marks)
    check("0->100 km/h in ~1.5-2.0s", 1.3 <= marks.get("t100", 9) <= 2.0, marks.get("t100"))
    check("0->150 km/h quickly (<=2.6s)", marks.get("t150", 9) <= 2.6, marks.get("t150"))
    check("0->250 km/h fast (<=5.1s)", marks.get("t250", 99) <= 5.1, marks.get("t250"))
    pg.keyboard.up("ArrowUp")

    # ---------------- arrow keys: steering directions ----------------
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(60, 0, 200, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp")
    pg.evaluate("window.__MONACO.advance(0.2)")
    lat0 = pg.evaluate("window.__MONACO.status().player.lat")
    pg.keyboard.down("ArrowLeft")
    sL = pg.evaluate("window.__MONACO.advance(0.40)")
    wL = pg.evaluate("window.__MONACO.wheel()")
    dL = sL["player"]["lat"] - lat0
    check("ArrowLeft moves car LEFT (lat increases)", dL > 0.8, (lat0, sL["player"]["lat"]))
    check("ArrowLeft rotates front steering pivots > 0.3 rad", wL["steerPivotY"][0] > 0.3 and wL["steerPivotY"][1] > 0.3, wL["steerPivotY"])
    check("ArrowLeft turns cockpit steering wheel", wL["steerWheelZ"] < -0.5, wL["steerWheelZ"])
    pg.keyboard.up("ArrowLeft")
    pg.keyboard.down("ArrowRight")
    sR0 = pg.evaluate("window.__MONACO.status()")
    sR = pg.evaluate("window.__MONACO.advance(0.85)")
    wR = pg.evaluate("window.__MONACO.wheel()")
    dR = sR["player"]["lat"] - sR0["player"]["lat"]
    check("ArrowRight moves car RIGHT (lat decreases)", dR < -0.8, (sR0["player"]["lat"], sR["player"]["lat"]))
    check("ArrowRight rotates front steering pivots opposite (< -0.3 rad)", wR["steerPivotY"][0] < -0.3 and wR["steerPivotY"][1] < -0.3, wR["steerPivotY"])
    check("ArrowRight turns cockpit steering wheel opposite", wR["steerWheelZ"] > 0.5, wR["steerWheelZ"])
    pg.keyboard.up("ArrowRight")
    pg.evaluate("window.__MONACO.advance(0.5)")
    wC = pg.evaluate("window.__MONACO.wheel()")
    check("steering recentres when keys released", abs(wC["steerPivotY"][0]) < 0.08, wC["steerPivotY"])

    # ---------------- wheel spin ----------------
    spins = []
    for _ in range(5):
        a = pg.evaluate("window.__MONACO.status().player")
        pg.evaluate("window.__MONACO.advance(0.04, 0.04)")
        b = pg.evaluate("window.__MONACO.status().player")
        spins.append((round(b["wheelTotal"] - a["wheelTotal"], 2), a["wheelRot"], b["wheelRot"]))
    check("wheel spin angle changes every frame while moving", all(x[0] > 0.3 and abs(x[2] - x[1]) > 1e-3 for x in spins), spins)

    # ---- A/D alias works the same as arrow keys
    pg.keyboard.down("KeyA"); sA = pg.evaluate("window.__MONACO.advance(0.3)"); pg.keyboard.up("KeyA")
    check("A key steers LEFT like ArrowLeft", sA["player"]["latVel"] > 1.0, sA["player"]["latVel"])
    pg.keyboard.down("KeyD"); sD = pg.evaluate("window.__MONACO.advance(0.5)"); pg.keyboard.up("KeyD")
    check("D key steers RIGHT like ArrowRight", sD["player"]["latVel"] < -1.0, sD["player"]["latVel"])

    # ---------------- brake (ArrowDown) ----------------
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(40, 0, 280, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowDown")
    sb = pg.evaluate("window.__MONACO.advance(0.8, 0.05)")
    pg.keyboard.up("ArrowDown")
    check("ArrowDown brakes hard (drops >85 km/h in 0.8s)", 280 - sb["player"]["kmh"] > 85, sb["player"]["kmh"])
    wbrk = pg.evaluate("window.__MONACO.wheel()")
    check("body pitches nose-down under braking", wbrk["bodyPitch"] > 0.01, wbrk["bodyPitch"])

    # ---------------- ERS (Space) + flame + FOV ----------------
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(40, 0, 200, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp")
    base = pg.evaluate("window.__MONACO.advance(0.7, 0.05)")
    pg.keyboard.up("ArrowUp")
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(40, 0, 200, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp")
    pg.evaluate("window.__MONACO.advance(0.15, 0.05)")
    fovBase = pg.evaluate("window.__MONACO.status().camFov")
    pg.keyboard.down("Space")
    ers = pg.evaluate("window.__MONACO.advance(0.7, 0.05)")
    wers = pg.evaluate("window.__MONACO.wheel()")
    pg.keyboard.up("Space"); pg.keyboard.up("ArrowUp")
    check("Space activates ERS boost & drains battery", ers["player"]["boost"] is True and ers["player"]["ers"] < 0.95, (ers["player"]["boost"], ers["player"]["ers"]))
    check("ERS accelerates noticeably harder than throttle alone", (ers["player"]["kmh"] - base["player"]["kmh"]) > 6, (base["player"]["kmh"], ers["player"]["kmh"]))
    check("exhaust flame visible & glowing while boosting", wers["flameVisible"] is True and wers["flameOpacity"] > 0.3, (wers["flameVisible"], wers["flameOpacity"]))
    check("body squats under ERS/acceleration", wers["bodyPitch"] < -0.01, wers["bodyPitch"])
    fovBoost = pg.evaluate("window.__MONACO.status().camFov")
    check("dynamic FOV punch on boost", fovBoost > fovBase + 2.0, (fovBase, fovBoost))
    check("speed-line / boost post uniform driven", pg.evaluate("window.__MONACO.status().boostFx") > 0.7, pg.evaluate("window.__MONACO.status().boostFx"))

    check("zero console / page errors (desktop A)", len(logs) == 0, logs[:5])
    br.close()


def session_b(pw):
    """top speed · barrier · cam/FX/pause · full autopilot race · results · livery"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    pg.evaluate("window.__MONACO.startRace()")
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")

    # ---------------- top speed: ERS + slipstream ----------------
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(60, 0.2, 330, {gaps:[14, 22, 30, -8, -15], lats:[2.7, -2.2, 2.3, 2.6, -2.6], cam:'chase'})")
    pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
    pg.keyboard.down("ArrowUp"); pg.keyboard.down("Space")
    top = 0; draftSeen = False; badgeSeen = False
    for _ in range(70):
        s = pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
        top = max(top, s["player"]["kmh"])
        if s["player"]["draft"]: draftSeen = True
        if s["draftBadge"]: badgeSeen = True
        if s["player"]["kmh"] >= 352: break
    check("slipstream detected behind rival + badge shown", draftSeen and badgeSeen, (draftSeen, badgeSeen))
    check("top speed 350+ km/h with ERS + slipstream", top >= 350, top)
    pg.keyboard.up("Space"); pg.keyboard.up("ArrowUp")

    # ---------------- barrier: deflect & slide, never kills momentum ----------------
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(60, 5.2, 230, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp"); pg.keyboard.down("ArrowRight")
    hit = False; maxAbs = 0; speeds = []
    for _ in range(20):
        s = pg.evaluate("window.__MONACO.advance(0.05)")
        maxAbs = max(maxAbs, abs(s["player"]["lat"]))
        speeds.append(s["player"]["kmh"])
        if s["player"]["wall"]: hit = True
    pg.keyboard.up("ArrowRight")
    check("barrier contact clamps lateral position", hit and maxAbs <= 6.3, (hit, maxAbs))
    sp0 = speeds[0]; sp1 = speeds[-1]
    check("wall ride keeps momentum (>=70% speed after 1s scraping)", sp1 >= sp0 * 0.70, (sp0, sp1))
    progA = s["player"]["prog"]
    s2 = pg.evaluate("window.__MONACO.advance(0.6)")
    check("car keeps driving forward after wall scrape", s2["player"]["prog"] > progA + 20, (progA, s2["player"]["prog"]))
    pg.keyboard.up("ArrowUp")

    # ---------------- camera cycle / FX toggle / pause ----------------
    cams = []
    for _ in range(3):
        pg.click("#btnCam"); time.sleep(0.05)
        cams.append(pg.evaluate("window.__MONACO.status().camMode"))
    check("camera cycles chase->tcam->bumper->chase", cams == ["tcam", "bumper", "chase"], cams)
    pg.evaluate("window.__MONACO.setFX(false)"); wait_frames(pg, 1)
    f_off = pg.evaluate("window.__MONACO.status().fxOn")
    t_off = pg.evaluate("document.getElementById('btnFx').className")
    pg.evaluate("window.__MONACO.setFX(true)"); wait_frames(pg, 1)
    f_on = pg.evaluate("window.__MONACO.status().fxOn")
    check("FX toggle off/on + button state", f_off is False and f_on is True and "off" in t_off, (f_off, f_on, t_off))
    pg.evaluate("window.__MONACO.pauseSim(false)")
    pg.click("#btnPause"); time.sleep(0.1)
    p1 = pg.evaluate("({p: window.__MONACO.status().modalPaused, v: !document.getElementById('pause').classList.contains('hide')})")
    pg.click("#pResume"); time.sleep(0.1)
    p2 = pg.evaluate("window.__MONACO.status().modalPaused")
    check("pause modal opens & resumes", p1["p"] and p1["v"] and p2 is False, (p1, p2))
    pg.evaluate("window.__MONACO.pauseSim(true)")

    check("zero console / page errors (desktop B)", len(logs) == 0, logs[:5])
    br.close()


def session_c(pw):
    """full autopilot race · callouts · results · restart · livery"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    pg.evaluate("window.__MONACO.startRace()")
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")
    refresh(pg)
    pg.evaluate("window.__MONACO.setAutopilot(true)")
    seen = []; finished = False; aiLatMax = 0.0; aiMoved = False; s = None
    for i in range(90):
        s = pg.evaluate("window.__MONACO.advance(2.0)")
        if s["callout"] and s["callout"] not in seen: seen.append(s["callout"])
        aiLatMax = max(aiLatMax, max(abs(a["lat"]) for a in s["ai"]))
        if max(a["kmh"] for a in s["ai"]) > 200: aiMoved = True
        if s["state"] == "finished": finished = True; break
    check("AI rivals race hard (200+ km/h) and stay on track (|lat|<=6.3)", aiMoved and aiLatMax <= 6.3, round(aiLatMax, 2))
    check("autopilot completes 3 laps & finishes", finished, (s["raceTime"], s["player"]["laps"]))
    check("lap timer & best lap recorded", s["player"]["best"] is not None and 20 < s["player"]["best"] < 60, s["player"]["best"])
    check("race callouts fire (OVERTAKE! + FINAL LAP)", "OVERTAKE!" in seen and "FINAL LAP" in seen, seen)
    check("AI lap times competitive with player", abs(min(a["best"] for a in s["ai"]) - s["player"]["best"]) < 6.0, (s["player"]["best"], [round(a["best"], 2) for a in s["ai"]]))
    pg.evaluate("window.__MONACO.pauseSim(false)")
    pg.wait_for_function("!document.getElementById('results').classList.contains('hide')", timeout=60000)
    rows = pg.evaluate("document.querySelectorAll('#resTable .res-row').length")
    resVis = pg.evaluate("!document.getElementById('results').classList.contains('hide')")
    check("results modal appears with 6 rows", resVis and rows == 6, rows)
    pg.click("#rRestart"); time.sleep(0.1)
    check("restart resets to countdown", pg.evaluate("window.__MONACO.state") == "countdown")
    pg.evaluate("window.__MONACO.toTitle()")
    check("return to title", pg.evaluate("window.__MONACO.state") == "title")
    pg.evaluate("window.__MONACO.setLivery(2)")
    team = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--team').trim()")
    check("livery selector changes player car + team accent", team == "#1d5fe0", team)

    check("zero console / page errors (desktop C)", len(logs) == 0, logs[:5])
    br.close()


def session_mobile(pw):
    br, pg, logs = open_page(pw, 844, 390, mobile=True)
    wait_frames(pg, 2)
    check("mobile detection: body.mobile", pg.evaluate("document.body.classList.contains('mobile')"))
    shot(pg, "v2_06_mobile_title.jpg", quality=88)
    pg.tap("#btnPlay"); time.sleep(0.2)
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")
    check("mobile: touch controls visible after start", pg.evaluate("!document.getElementById('touch').classList.contains('hide')"))
    pg.evaluate("window.__MONACO.teleportDist(58, -1.0, 120, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    gas = pg.locator("#tGas").bounding_box(); tl = pg.locator("#tL").bounding_box(); tr = pg.locator("#tR").bounding_box()
    cdp = pg.context.new_cdp_session(pg)
    pts = [
        {"x": gas["x"] + gas["width"] / 2, "y": gas["y"] + gas["height"] / 2, "id": 1},
        {"x": tl["x"] + tl["width"] / 2, "y": tl["y"] + tl["height"] / 2, "id": 2},
    ]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts})
    s0 = pg.evaluate("window.__MONACO.status()")
    touchState = pg.evaluate("({l: document.getElementById('tL').classList.contains('down'), g: document.getElementById('tGas').classList.contains('down')})")
    s1 = pg.evaluate("window.__MONACO.advance(0.5)")
    check("multi-touch GAS + ◀ both register", touchState["l"] and touchState["g"], touchState)
    check("multi-touch GAS accelerates", s1["player"]["kmh"] > 140, (s0["player"]["kmh"], s1["player"]["kmh"]))
    check("multi-touch ◀ steers LEFT while GAS held", s1["player"]["lat"] > s0["player"]["lat"] + 0.6, (s0["player"]["lat"], s1["player"]["lat"]))
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    s_rel = pg.evaluate("window.__MONACO.advance(0.5, 0.05)")
    rel_state = pg.evaluate("({l: document.getElementById('tL').classList.contains('down'), g: document.getElementById('tGas').classList.contains('down')})")
    check("touch release clears inputs", rel_state == {"l": False, "g": False} and abs(s_rel["player"]["latVel"]) < 0.8, (rel_state, s_rel["player"]["latVel"]))
    pts2 = [
        {"x": gas["x"] + gas["width"] / 2, "y": gas["y"] + gas["height"] / 2, "id": 1},
        {"x": tr["x"] + tr["width"] / 2, "y": tr["y"] + tr["height"] / 2, "id": 3},
    ]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts2})
    s3 = pg.evaluate("window.__MONACO.advance(0.45)")
    check("multi-touch GAS + ▶ steers RIGHT", s3["player"]["latVel"] < -1.0 and s3["player"]["kmh"] > s_rel["player"]["kmh"], (s3["player"]["latVel"], s3["player"]["kmh"]))
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    rects = pg.evaluate("""(() => { const b = id => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }; return { gas: b('tGas'), tl: b('tL'), cluster: b('cluster') }; })()""")
    ov = lambda a, b: not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])
    check("mobile HUD cluster does not overlap touch paddles", not ov(rects["cluster"], rects["gas"]) and not ov(rects["cluster"], rects["tl"]), rects)
    # ERS pedal works on touch
    ers = pg.locator("#tErs").bounding_box()
    pg.evaluate("window.__MONACO.teleportDist(60, 0, 200, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pts3 = [
        {"x": gas["x"] + gas["width"] / 2, "y": gas["y"] + gas["height"] / 2, "id": 1},
        {"x": ers["x"] + ers["width"] / 2, "y": ers["y"] + ers["height"] / 2, "id": 4},
    ]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts3})
    s5 = pg.evaluate("window.__MONACO.advance(0.3)")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    check("mobile ERS pedal fires boost", s5["player"]["boost"] is True, s5["player"]["boost"])
    check("zero console / page errors (mobile)", len(logs) == 0, logs[:5])
    br.close()


with sync_playwright() as pw:
    session_a(pw)
    session_b(pw)
    session_c(pw)
    session_mobile(pw)

print("\nRESULT: %d passed, %d failed" % (len(PASS), len(FAIL)), flush=True)
if FAIL:
    print("FAILED:", FAIL, flush=True)
    sys.exit(1)
