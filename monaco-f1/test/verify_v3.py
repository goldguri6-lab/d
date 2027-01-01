# -*- coding: utf-8 -*-
"""MONACO F1 v3 verification — AI pace overhaul, NORMAL/PRO/INSANE difficulty pills,
barrier scrape friction (no more 20s ArrowUp wall-ride cheat), rival ERS + flame,
overtake lane-pick, launch, and v2 regression checks.

Run:  python3 verify_v3.py   (log → verify_v3_log.txt)
"""
import sys, time, json, math
from harness import *

# SwiftShader (software WebGL) in this sandbox drops the context after long sessions — an
# environment artefact, not an app error. Everything else in console/pageerror still fails.
SANDBOX_WARN = "CONTEXT_LOST_WEBGL"
def errs(logs):
    return [l for l in logs if not (l[0] == "warning" and SANDBOX_WARN in l[1])]

PASS = []; FAIL = []
def check(name, cond, detail=""):
    (PASS if cond else FAIL).append(name)
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(detail) if detail != "" else ""), flush=True)


def refresh(pg):
    pg.evaluate("window.__MONACO.startRace()")
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")


def auto_race(pg, diff, max_t=150.0):
    """Full 3-lap race with the autopilot (lane-following) player + ERS."""
    pg.evaluate("window.__MONACO.setAutopilot(false)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.setDifficulty('%s')" % diff)
    pg.evaluate("window.__MONACO.setAutopilot(true)")
    t = 0.0; peaks = [0] * 5; peakP = 0; flame = 0.0; boosted = False; latMax = 0.0; swap = 0; prev = None
    s = None
    while t < max_t:
        s = pg.evaluate("window.__MONACO.advance(0.5)")
        t = s["raceTime"]; peakP = max(peakP, s["player"]["kmh"])
        for j, a in enumerate(s["ai"]):
            peaks[j] = max(peaks[j], a["kmh"]); latMax = max(latMax, abs(a["lat"]))
            if a.get("boost"):
                boosted = True; flame = max(flame, a.get("flame", 0))
        order = tuple(sorted(range(5), key=lambda j: -s["ai"][j]["prog"]))
        if prev is not None and order != prev: swap += 1
        prev = order
        if s["state"] == "finished": break
    ai = s["ai"]
    return dict(diff=diff, t=round(s["raceTime"], 2), finished=(s["state"] == "finished"),
                pbest=s["player"]["best"], ppeak=peakP, ppos=s["player"]["pos"], pprog=s["player"]["prog"],
                aibest=[a["best"] for a in ai], aipeak=peaks, aprog=[a["prog"] for a in ai],
                flame=flame, boosted=boosted, latmax=latMax, swaps=swap)


def throttle_race(pg, diff, max_t=170.0):
    """ArrowUp only (no steering, no ERS): the wall-riding cheat run."""
    pg.evaluate("window.__MONACO.setAutopilot(false)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.setDifficulty('%s')" % diff)
    pg.keyboard.down("ArrowUp")
    t = 0.0; n = 0; wallFrames = 0; s = None
    while t < max_t:
        s = pg.evaluate("window.__MONACO.advance(0.25)")
        t = s["raceTime"]; n += 1
        if s["player"].get("wall", 0) > 0.05: wallFrames += 1
        if s["state"] == "finished": break
    pg.keyboard.up("ArrowUp")
    return dict(diff=diff, t=round(s["raceTime"], 2), pbest=s["player"]["best"], ppeak=s["player"]["kmh"],
                ppos=s["player"]["pos"], pprog=s["player"]["prog"], aprog=[a["prog"] for a in s["ai"]],
                aibest=[a["best"] for a in s["ai"]], wallPct=round(100.0 * wallFrames / max(1, n)))


# =====================================================================
def session_a(pw):
    """load · title difficulty pills (default PRO) · pause pills · mid-race switch"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 3)
    st0 = pg.evaluate("window.__MONACO.status()")
    check("load: title state", st0["state"] == "title")
    check("load: default difficulty is PRO", st0["difficulty"] == "PRO", st0["difficulty"])
    check("load: track 1.6-2.0km · 120 buildings · 6 cars", 1600 <= st0["trackLen"] <= 2000 and st0["buildings"] >= 80 and len(st0["ai"]) == 5,
          (st0["trackLen"], st0["buildings"]))
    check("GA4 G-TSGNR1ZEGZ + game_id monaco-f1 in head", pg.evaluate("""(() => { const h = document.head.innerHTML; return h.includes('G-TSGNR1ZEGZ') && h.includes("monaco-f1"); })()"""))

    pills = pg.evaluate("""Array.from(document.querySelectorAll('#titleDiff .dpill')).map(e => ({t:e.textContent.trim(), on:e.classList.contains('on'), p:e.getAttribute('aria-pressed')}))""")
    check("title: 3 compact difficulty pills NORMAL / PRO / INSANE, PRO active", [p["t"] for p in pills] == ["NORMAL", "PRO", "INSANE"] and [p["on"] for p in pills] == [False, True, False], pills)
    geo = pg.evaluate("""(() => {
      const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
      return { diff: r('titleDiff'), fx: r('titleFx'), play: r('btnPlay'), rowH: document.getElementById('titleDiff').getBoundingClientRect().height };
    })()""")
    # sits right next to FX ON on the same row, after the RACE CTA
    sameRow = abs((geo["diff"][1] + geo["diff"][3]) / 2 - (geo["fx"][1] + geo["fx"][3]) / 2) < 6
    check("title: pill row sits on the action row between RACE and FX ON", sameRow and geo["diff"][0] >= geo["play"][2] - 2 and geo["fx"][0] >= geo["diff"][2] - 2 and geo["rowH"] <= 44,
          {k: [round(v) for v in val] for k, val in geo.items() if k != "rowH"})

    # click pills on the title screen
    pg.click("#titleDiff [data-diff='INSANE']"); time.sleep(0.08)
    d1 = pg.evaluate("window.__MONACO.difficulty")
    on1 = pg.evaluate("Array.from(document.querySelectorAll('#titleDiff .dpill')).map(e => e.classList.contains('on'))")
    check("title: clicking INSANE sets difficulty INSANE + pill state", d1 == "INSANE" and on1 == [False, False, True], (d1, on1))
    pg.click("#titleDiff [data-diff='NORMAL']"); time.sleep(0.08)
    d2 = pg.evaluate("window.__MONACO.difficulty")
    pg.click("#titleDiff [data-diff='PRO']"); time.sleep(0.08)
    d3 = pg.evaluate("window.__MONACO.difficulty")
    check("title: clicking NORMAL / PRO switches back", d2 == "NORMAL" and d3 == "PRO", (d2, d3))

    # race → pause → pills inside the pause modal
    pg.click("#btnPlay"); time.sleep(0.15)
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.advance(0.4)")
    pg.click("#btnPause"); time.sleep(0.1)
    ppa = pg.evaluate("""(() => { const m = document.getElementById('pause'); return { vis: !m.classList.contains('hide'),
      pills: Array.from(document.querySelectorAll('#pauseDiff .dpill')).map(e => e.textContent.trim() + (e.classList.contains('on') ? '*' : '')), rect: document.getElementById('pauseDiff').getBoundingClientRect().toJSON() }; })()""")
    check("pause: modal shows the same difficulty pills (PRO active)", ppa["vis"] and ppa["pills"] == ["NORMAL", "PRO*", "INSANE"], ppa["pills"])
    pg.click("#pauseDiff [data-diff='NORMAL']"); time.sleep(0.08)
    d4 = pg.evaluate("window.__MONACO.difficulty")
    on4 = pg.evaluate("Array.from(document.querySelectorAll('#pauseDiff .dpill')).map(e => e.classList.contains('on'))")
    check("pause: clicking NORMAL mid-race changes difficulty + pill state", d4 == "NORMAL" and on4 == [True, False, False], (d4, on4))
    pg.click("#pResume"); time.sleep(0.1)
    check("pause: resume closes modal", pg.evaluate("!window.__MONACO.status().modalPaused"))

    check("zero console / page errors (session A)", len(errs(logs)) == 0, errs(logs)[:5])
    br.close()


# =====================================================================
def session_b(pw):
    """launch (0->100 / 0->250) · rival ERS flame · convoy overtake lane-pick · graze vs wall-ride"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")

    # ---------- launch: player ArrowUp (no ERS) vs PRO rivals ----------
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.keyboard.down("ArrowUp")
    ai_marks = [dict() for _ in range(5)]; p_marks = {}; t = 0.0
    for _ in range(160):
        s = pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
        t = round(s["raceTime"], 3)
        kmh = s["player"]["kmh"]
        if kmh >= 100 and "t100" not in p_marks: p_marks["t100"] = t
        if kmh >= 250 and "t250" not in p_marks: p_marks["t250"] = t
        for j, a in enumerate(s["ai"]):
            if a["kmh"] >= 100 and "t100" not in ai_marks[j]: ai_marks[j]["t100"] = t
            if a["kmh"] >= 250 and "t250" not in ai_marks[j]: ai_marks[j]["t250"] = t
        if t >= 5.5: break
    pg.keyboard.up("ArrowUp")
    ai_t100 = [m.get("t100", 99) for m in ai_marks]; ai_t250 = [m.get("t250", 99) for m in ai_marks]
    check("launch: rivals explode off the line (0->100 in <=1.9s)", max(ai_t100) <= 1.9, ai_t100)
    check("launch: rivals 0->250 in <=4.8s (matching the player's ArrowUp launch)",
          max(ai_t250) <= 4.8 and max(ai_t250) <= p_marks.get("t250", 0) + 0.5, (ai_t250, p_marks))

    # ---------- rival ERS flame on the main straight ----------
    pg.evaluate("window.__MONACO.setAutopilot(false)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.setDifficulty('PRO')")
    pg.evaluate("window.__MONACO.teleportDist(150, 0.2, 280, {gaps:[7, 12, 17, 22, 27], lats:[-2.2, 2.1, -0.4, 1.8, -1.6]})")
    pg.keyboard.down("ArrowUp")
    boost_seen = False; flame_vis = False; ers_drop = 0.0
    for _ in range(36):
        s = pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
        for a in s["ai"]:
            if a["boost"] and a["flame"] > 0.5:
                boost_seen = True; flame_vis = True
        ers_drop = max(ers_drop, max([1.0 - a["ers"] for a in s["ai"]]))
        if boost_seen and ers_drop > 0.05: break
    pg.keyboard.up("ArrowUp")
    check("rivals deploy ERS on the main straight (battery drains, exhaust flame lit)", boost_seen and flame_vis and ers_drop > 0.02, (boost_seen, flame_vis, round(ers_drop, 3)))

    # ---------- clean overtaking lane-pick: nose-to-tail convoy fans out, no pile-up ----------
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.teleportDist(120, 0, 230, {gaps:[4, 8, 12, 16, 20], lats:[0.2, 0.0, -0.2, 0.1, -0.1]})")
    pg.keyboard.down("ArrowUp")
    for _ in range(16): s = pg.evaluate("window.__MONACO.advance(0.25)")
    lats = [a["lat"] for a in s["ai"]]
    spread = max(lats) - min(lats)
    wide = sum(1 for x in lats if abs(x) >= 1.8)
    overlap = 0
    for i in range(5):
        for j in range(i + 1, 5):
            if abs(s["ai"][i]["prog"] - s["ai"][j]["prog"]) < 4.6 and abs(lats[i] - lats[j]) < 2.0: overlap += 1
    pg.keyboard.up("ArrowUp")
    check("overtake: convoy fans out onto different lanes (no conga line, no overlap)",
          spread >= 4.0 and wide >= 2 and overlap == 0, (round(spread, 2), wide, overlap, [round(x, 1) for x in lats]))

    # ---------- light graze stays smooth; sustained corner wall-riding bleeds speed ----------
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.teleportDist(40, -5.9, 300, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0]})")
    pg.keyboard.down("ArrowUp"); pg.keyboard.down("ArrowRight")
    pg.evaluate("window.__MONACO.advance(0.2, 0.05)")
    g = pg.evaluate("window.__MONACO.status().player")
    pg.keyboard.up("ArrowRight")
    g2 = pg.evaluate("window.__MONACO.advance(0.3)")
    pg.keyboard.up("ArrowUp")
    check("barrier: a 0.2s graze at 300 km/h stays smooth (>=285 km/h, no trap)", g["wall"] > 0.3 and g["kmh"] >= 285 and g2["player"]["kmh"] >= 270, (g["wall"], g["kmh"], g2["player"]["kmh"]))

    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.teleportDist(645, 5.9, 250, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0]})")
    pg.keyboard.down("ArrowUp")
    s = pg.evaluate("window.__MONACO.advance(1.2)")
    pg.keyboard.up("ArrowUp")
    check("barrier: wall-riding through the hairpin bleeds real speed but never dead-stops (30-115 km/h)",
          30 <= s["player"]["kmh"] <= 115 and s["player"]["wall"] > 0.4, (s["player"]["kmh"], round(s["player"]["wall"], 2)))

    check("zero console / page errors (session B)", len(errs(logs)) == 0, errs(logs)[:5])
    br.close()


# =====================================================================
def session_c(pw):
    """AI pace per difficulty vs the steered autopilot+ERS player"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")

    pro = auto_race(pg, "PRO")
    print("PRO   :", json.dumps({k: (round(v, 2) if isinstance(v, float) else v) for k, v in pro.items() if k not in ("aibest", "aipeak", "aprog")}), "| aiBest", [round(x, 2) for x in pro["aibest"]], "| aiPeak", pro["aipeak"], "| aprog", [round(x) for x in pro["aprog"]], "| pprog", round(pro["pprog"]), flush=True)
    ins = auto_race(pg, "INSANE")
    print("INSANE:", json.dumps({k: (round(v, 2) if isinstance(v, float) else v) for k, v in ins.items() if k not in ("aibest", "aipeak", "aprog")}), "| aiBest", [round(x, 2) for x in ins["aibest"]], "| aiPeak", ins["aipeak"], "| aprog", [round(x) for x in ins["aprog"]], "| pprog", round(ins["pprog"]), flush=True)
    nor = auto_race(pg, "NORMAL")
    print("NORMAL:", json.dumps({k: (round(v, 2) if isinstance(v, float) else v) for k, v in nor.items() if k not in ("aibest", "aipeak", "aprog")}), "| aiBest", [round(x, 2) for x in nor["aibest"]], "| aiPeak", nor["aipeak"], "| aprog", [round(x) for x in nor["aprog"]], "| pprog", round(nor["pprog"]), flush=True)

    pb = pro["pbest"]
    check("player reference (autopilot+ERS) laps ~35.3s", pb is not None and 34.0 <= pb <= 36.2, round(pb, 2) if pb else pb)

    # ---- PRO (default) ----
    check("PRO: rivals lap 34.0-35.8s (fast competitive pack)", all(34.0 <= x <= 35.8 for x in pro["aibest"]), [round(x, 2) for x in pro["aibest"]])
    check("PRO: rivals hit 315-352 km/h on the straights", min(pro["aipeak"]) >= 315 and max(pro["aipeak"]) <= 352, pro["aipeak"])
    check("PRO: rivals use ERS with visible exhaust flame", pro["boosted"] and pro["flame"] >= 0.5, (pro["boosted"], round(pro["flame"], 2)))
    check("PRO: rivals stay on track (|lat| <= 6.26)", pro["latmax"] <= 6.26, round(pro["latmax"], 2))
    lead_gap_pro = max(pro["aprog"]) - pro["pprog"]
    check("PRO: wheel-to-wheel battle — leader within 1.5s (~80-130 m) at the flag", -5 <= lead_gap_pro <= 130, round(lead_gap_pro, 1))
    check("PRO: player lap pace within 0.6s of the fastest rival", abs(min(pro["aibest"]) - pb) <= 0.6, (round(min(pro["aibest"]), 2), round(pb, 2)))

    # ---- INSANE ----
    check("INSANE: rivals lap 33.0-34.9s (champion level)", all(33.0 <= x <= 34.9 for x in ins["aibest"]), [round(x, 2) for x in ins["aibest"]])
    check("INSANE: rivals hit 320+ km/h and deploy ERS aggressively", min(ins["aipeak"]) >= 320 and ins["boosted"], (ins["aipeak"], ins["boosted"]))
    check("INSANE: faster than PRO", min(ins["aibest"]) < min(pro["aibest"]) - 0.4, (round(min(ins["aibest"]), 2), round(min(pro["aibest"]), 2)))
    check("INSANE: autopilot player is challenged (rivals beat the ~35.3s reference)", min(ins["aibest"]) < pb - 0.8, (round(min(ins["aibest"]), 2), round(pb, 2)))

    # ---- NORMAL ----
    check("NORMAL: rivals lap 36.0-38.8s (comfortable fun)", all(36.0 <= x <= 38.8 for x in nor["aibest"]), [round(x, 2) for x in nor["aibest"]])
    check("NORMAL: slower than PRO", min(nor["aibest"]) > min(pro["aibest"]) + 0.5, (round(min(nor["aibest"]), 2), round(min(pro["aibest"]), 2)))
    check("NORMAL: autopilot player wins comfortably", nor["ppos"] == 1 and nor["pprog"] > max(nor["aprog"]), (nor["ppos"], round(nor["pprog"]), [round(x) for x in nor["aprog"]]))

    check("difficulty switch is honoured per race (PRO/INSANE/NORMAL laps ordered)", min(ins["aibest"]) < min(pro["aibest"]) < min(nor["aibest"]))
    check("zero console / page errors (session C)", len(errs(logs)) == 0, errs(logs)[:5])
    br.close()


# =====================================================================
def session_d(pw):
    """ArrowUp-only wall-riding is no longer a 20s cheat lap; real racing lines win"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")

    auto_pro = auto_race(pg, "PRO")   # steered reference line in the same session
    pro_wall = throttle_race(pg, "PRO")
    print("PRO ArrowUp-only:", json.dumps({k: (round(v, 2) if isinstance(v, float) else v) for k, v in pro_wall.items() if k not in ("aibest", "aprog")}), "| aibest", [round(x, 2) for x in pro_wall["aibest"]], "| aprog", [round(x) for x in pro_wall["aprog"]], "| pprog", round(pro_wall["pprog"]), flush=True)
    nor_wall = throttle_race(pg, "NORMAL")
    print("NORMAL ArrowUp-only:", json.dumps({k: (round(v, 2) if isinstance(v, float) else v) for k, v in nor_wall.items() if k not in ("aibest", "aprog")}), "| aibest", [round(x, 2) for x in nor_wall["aibest"]], "| aprog", [round(x) for x in nor_wall["aprog"]], "| pprog", round(nor_wall["pprog"]), flush=True)

    check("ArrowUp-only wall-riding really is wall-riding (scraping >20% of the lap)", pro_wall["wallPct"] >= 20, pro_wall["wallPct"])
    pro_avg = pro_wall["t"] / 3.0; nor_avg = nor_wall["t"] / 3.0
    check("PRO: ArrowUp-only no longer a 20s cheat lap (avg lap >= 36.5s, best >= 33.0s)", pro_avg >= 36.5 and pro_wall["pbest"] >= 33.0, (round(pro_avg, 2), round(pro_wall["pbest"], 2)))
    check("PRO: wall-riding is slower than the steered racing line (autopilot+ERS, >= +1.5s over 3 laps)", pro_wall["t"] >= auto_pro["t"] + 1.5, (pro_wall["t"], auto_pro["t"]))
    check("PRO: wall-rider does not win (P4 or lower)", pro_wall["ppos"] >= 4, pro_wall["ppos"])
    check("NORMAL: ArrowUp-only still not a cheat (avg lap >= 36.5s, does not win)", nor_avg >= 36.5 and nor_wall["ppos"] >= 2, (round(nor_avg, 2), nor_wall["ppos"]))

    check("zero console / page errors (session D)", len(errs(logs)) == 0, errs(logs)[:5])
    br.close()


# =====================================================================
def session_e(pw):
    """v2 regression: steering/wheels, ERS top speed, results/restart/title/livery, mobile pills"""
    br, pg, logs = open_page(pw, 1280, 720)
    wait_frames(pg, 2)
    pg.evaluate("window.__MONACO.startRace()"); pg.evaluate("window.__MONACO.skipCountdown()"); pg.evaluate("window.__MONACO.pauseSim(true)")

    # steering direction + wheels (v2 core)
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(60, 0, 200, {gaps:[200,240,280,-200,-240], lats:[0,0,0,0,0], cam:'chase'})")
    pg.keyboard.down("ArrowUp"); pg.evaluate("window.__MONACO.advance(0.2)")
    lat0 = pg.evaluate("window.__MONACO.status().player.lat")
    pg.keyboard.down("ArrowLeft"); sL = pg.evaluate("window.__MONACO.advance(0.40)"); wL = pg.evaluate("window.__MONACO.wheel()"); pg.keyboard.up("ArrowLeft")
    check("v2: ArrowLeft steers LEFT with front wheels + steering wheel", sL["player"]["lat"] - lat0 > 0.8 and wL["steerPivotY"][0] > 0.3 and wL["steerWheelZ"] < -0.5, (round(sL["player"]["lat"] - lat0, 2), wL["steerPivotY"]))
    pg.keyboard.up("ArrowUp")

    # ERS + slipstream top speed still 350+
    refresh(pg)
    pg.evaluate("window.__MONACO.teleportDist(60, 0.2, 330, {gaps:[14, 22, 30, -8, -15], lats:[2.7, -2.2, 2.3, 2.6, -2.6], cam:'chase'})")
    pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
    pg.keyboard.down("ArrowUp"); pg.keyboard.down("Space")
    top = 0
    for _ in range(70):
        s = pg.evaluate("window.__MONACO.advance(0.05, 0.05)")
        top = max(top, s["player"]["kmh"])
        if s["player"]["kmh"] >= 352: break
    pg.keyboard.up("Space"); pg.keyboard.up("ArrowUp")
    check("v2: player top speed 350+ km/h with ERS + slipstream", top >= 350, top)

    # camera / FX
    cams = []
    for _ in range(3):
        pg.click("#btnCam"); time.sleep(0.05)
        cams.append(pg.evaluate("window.__MONACO.status().camMode"))
    check("v2: camera cycles chase->tcam->bumper->chase", cams == ["tcam", "bumper", "chase"], cams)
    pg.evaluate("window.__MONACO.setFX(false)"); wait_frames(pg, 1)
    f_off = pg.evaluate("window.__MONACO.status().fxOn")
    pg.evaluate("window.__MONACO.setFX(true)"); wait_frames(pg, 1)
    check("v2: FX toggle off/on", f_off is False and pg.evaluate("window.__MONACO.status().fxOn") is True)

    # full autopilot race → results → restart → title → livery
    pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.setAutopilot(true)")
    s = None
    for _ in range(90):
        s = pg.evaluate("window.__MONACO.advance(2.0)")
        if s["state"] == "finished": break
    pg.evaluate("window.__MONACO.setAutopilot(false)")
    check("v2: autopilot completes 3 laps & finishes", s["state"] == "finished" and s["player"]["laps"] == 3, (s["raceTime"], s["player"]["laps"]))
    pg.evaluate("window.__MONACO.pauseSim(false)")
    pg.wait_for_function("!document.getElementById('results').classList.contains('hide')", timeout=60000)
    rows = pg.evaluate("document.querySelectorAll('#resTable .res-row').length")
    check("v2: results modal appears with 6 rows", rows == 6, rows)
    pg.click("#rRestart"); time.sleep(0.1)
    check("v2: restart resets to countdown", pg.evaluate("window.__MONACO.state") == "countdown")
    pg.evaluate("window.__MONACO.toTitle()")
    check("v2: return to title", pg.evaluate("window.__MONACO.state") == "title")
    pg.evaluate("window.__MONACO.setLivery(2)")
    team = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--team').trim()")
    check("v2: livery selector changes player car + team accent", team == "#1d5fe0", team)
    check("zero console / page errors (session E)", len(errs(logs)) == 0, errs(logs)[:5])
    br.close()

    # ---------- mobile title: pills fit on the action row ----------
    br, pg, logs = open_page(pw, 844, 390, mobile=True)
    wait_frames(pg, 3)
    geo = pg.evaluate("""(() => {
      const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return {l:b.left, t:b.top, r:b.right, b:b.bottom}; };
      const pills = Array.from(document.querySelectorAll('#titleDiff .dpill')).map(e => { const b = e.getBoundingClientRect(); return {t:e.textContent.trim(), l:b.left, r:b.right, h:b.height}; });
      return { diff: r('titleDiff'), fx: r('titleFx'), play: r('btnPlay'), pills, vw: innerWidth, vh: innerHeight,
               scrollW: document.documentElement.scrollWidth };
    })()""")
    ok = (geo["diff"]["l"] >= geo["play"]["r"] - 2 and geo["fx"]["l"] >= geo["diff"]["r"] - 2 and geo["fx"]["r"] <= geo["vw"] and geo["scrollW"] <= geo["vw"] + 1
          and all(p["r"] <= geo["diff"]["r"] + 1 and p["h"] >= 20 for p in geo["pills"]) and geo["diff"]["b"] <= geo["vh"])
    check("mobile: title pills fit next to RACE / FX ON with no overflow", ok, {k: (round(v, 1) if isinstance(v, float) else v) for k, v in geo.items() if k != "pills"})
    pg.tap("#titleDiff [data-diff='INSANE']"); time.sleep(0.1)
    check("mobile: tapping a pill sets difficulty", pg.evaluate("window.__MONACO.difficulty") == "INSANE")
    pg.tap("#btnPlay"); time.sleep(0.2)
    pg.evaluate("window.__MONACO.skipCountdown()")
    pg.evaluate("window.__MONACO.pauseSim(true)")
    pg.evaluate("window.__MONACO.advance(0.3)")
    check("mobile: race starts with pill difficulty applied", pg.evaluate("window.__MONACO.status().state") == "racing" and pg.evaluate("window.__MONACO.difficulty") == "INSANE")
    check("zero console / page errors (mobile)", len(errs(logs)) == 0, errs(logs)[:5])
    br.close()


if __name__ == "__main__":
    # optional session filter so slow sandbox runs can be split:  python3 verify_v3.py a c
    SESS = {"a": session_a, "b": session_b, "c": session_c, "d": session_d, "e": session_e}
    want = [k.lower() for k in sys.argv[1:]] or list(SESS.keys())
    with sync_playwright() as pw:
        for k in want:
            fn = SESS[k]
            try:
                fn(pw)
            except Exception as e:
                check("session %s crashed" % fn.__name__, False, repr(e)[:300])
    print("\nRESULT: %d passed, %d failed" % (len(PASS), len(FAIL)), flush=True)
    if FAIL:
        print("FAILED:", FAIL, flush=True)
