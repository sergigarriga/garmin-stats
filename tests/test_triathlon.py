"""Bici, natación y triatlón: carga sin pulso, grabaciones dobles, FTP, CSS, tramos, previsiones y plan."""

from datetime import date, datetime, timedelta, timezone

import pandas as pd
import pytest

from garmin_stats import coach, extras, metrics as M, odds, settings, tables as T, training, triathlon as tri

TODAY = date.today()


def _act(i, group="Bici", type_="indoor_cycling", days=1, hour=9, km=30.0, mins=60.0, **kw):
    d = TODAY - timedelta(days=days)
    return {"id": i, "start": f"{d.isoformat()}T{hour:02d}:00", "type": type_, "group": group, "km": km, "min": mins,
            "pace": mins / km if km else None, "z": [0] * 5, **kw}


def _frame(rows):
    base = {"avg_hr": None, "max_hr": None, "min_hr": None, "norm_power": None, "p1200": None, "p300": None, "p3600": None, "trimp": None,
            "trimp_source": None, "ef": None, "decoupling_pct": None, "type": "indoor_cycling", "group": "Bici", "distance_km": 0.0,
            "duration_min": 60.0, "max_ftp": None, **{f"z{i}_min": 0.0 for i in range(1, 6)}}
    df = pd.DataFrame([{**base, **r, "activity_id": n + 1} for n, r in enumerate(rows)])
    df["start"] = pd.to_datetime(df["start"])
    df["date"] = df["start"].dt.normalize()
    df["moving_min"] = df["duration_min"]
    for c in ("avg_hr", "norm_power", "p1200", "p300", "p3600", "trimp", "max_ftp"):
        df[c] = df[c].astype(float)
    return df


# ---------------------------------------------------------------- limpieza
@pytest.mark.parametrize("gain,km,group,type_,lo,hi,ok", [
    (14793, 20.3, "Correr", "running", 10, 90, False),       # altímetro averiado
    (250, 20.3, "Correr", "running", 10, 90, True),
    (900, 60, "Bici", "road_biking", -500, 400, False),      # altitud imposible
    (1265, 12.5, "Bici", "road_biking", 300, 1570, False),  # más que el Angliru entero: por encima del límite
    (1000, 4, "Caminar", "hiking", 800, 1800, True),         # subida de montaña
    (3824, 48, "Triatlón", "multi_sport", 0, 300, False),
])
def test_elevation_garbage_is_dropped(gain, km, group, type_, lo, hi, ok):
    a = {"elevationGain": gain, "distance": km * 1000, "minElevation": lo, "maxElevation": hi}
    assert (T.clean_elevation(a, group, type_) == gain) is ok


def test_zero_heart_rate_in_fit_is_not_a_measurement():
    ts = pd.date_range("2026-01-01", periods=600, freq="s")
    a = _frame([{"start": "2026-01-01T09:00", "duration_min": 10}]).itertuples()
    row = M._compute_activity_row(next(a), pd.DataFrame({"ts": ts, "hr": [0] * 600}), 50, 180)
    assert pd.isna(row["trimp"]) and row["trimp_source"] is None


# ---------------------------------------------------------------- carga sin pulso
def test_same_ride_recorded_twice_counts_once_with_pulse_and_watts():
    am = _frame([
        {"start": "2026-01-01T18:22", "duration_min": 96, "avg_hr": 107, "trimp": 59, "trimp_source": "fit", "z2_min": 40},
        {"start": "2026-01-01T18:23", "duration_min": 95, "distance_km": 41.8, "norm_power": 134},
        {"start": "2026-01-02T18:00", "duration_min": 60, "distance_km": 25, "norm_power": 130},
    ])
    out = M.merge_double_recordings(am)
    assert list(out["activity_id"]) == [2, 3]
    first = out.iloc[0]
    assert (first["avg_hr"], first["trimp"], first["norm_power"], first["z2_min"]) == (107, 59, 134, 40)


def test_piece_inside_a_longer_recording_does_not_add_load_twice():
    am = _frame([
        {"start": "2026-01-01T11:49", "duration_min": 120, "avg_hr": 101, "trimp": 50, "trimp_source": "fit"},
        {"start": "2026-01-01T11:53", "duration_min": 58, "distance_km": 37, "norm_power": 150},
    ])
    out = M.fill_load(M.merge_double_recordings(am), 200)
    assert len(out) == 2 and out["trimp"].sum() == 50


def test_two_different_sessions_the_same_day_are_kept():
    am = _frame([
        {"start": "2026-01-01T09:00", "duration_min": 60, "norm_power": 130},
        {"start": "2026-01-01T10:05", "duration_min": 60, "norm_power": 130},
    ])
    assert len(M.merge_double_recordings(am)) == 2


def test_rides_without_pulse_get_load_from_watts_calibrated_with_own_sessions():
    real = tri.trimp_per_min(0.50) * 60  # 130 W = 50 % de la reserva de pulso
    rows = [{"start": f"2026-01-0{i}T09:00", "avg_hr": 110, "trimp": real, "trimp_source": "fit", "norm_power": 130} for i in range(1, 5)]
    am = _frame(rows + [{"start": "2026-01-06T09:00", "norm_power": 130}, {"start": "2026-01-07T09:00", "norm_power": 160}])
    out = M.fill_load(am, None)
    assert out["trimp"].iloc[4] == pytest.approx(real, rel=0.01)
    assert out["trimp"].iloc[5] > real * 1.3
    assert list(out["trimp_source"].iloc[4:]) == ["vatios", "vatios"]


def test_ftp_is_used_when_there_is_nothing_to_calibrate_with():
    out = M.fill_load(_frame([{"start": "2026-01-06T09:00", "norm_power": 200}]), 200)
    assert out["trimp"].iloc[0] == pytest.approx(tri.trimp_per_min(tri.HRR_AT_THRESHOLD) * 60)


def test_other_sessions_without_pulse_use_own_median_and_walks_stay_without_load():
    rows = [{"start": f"2026-01-0{i}T09:00", "avg_hr": 120, "trimp": 60, "trimp_source": "fit", "type": "road_biking"} for i in range(1, 5)]
    am = _frame(rows + [{"start": "2026-01-06T09:00", "type": "road_biking", "duration_min": 120},
                        {"start": "2026-01-07T09:00", "type": "walking", "group": "Caminar"}])
    out = M.fill_load(am, None)
    assert out["trimp"].iloc[4] == pytest.approx(120) and out["trimp_source"].iloc[4] == "estimada"
    assert pd.isna(out["trimp"].iloc[5])


def test_someone_elses_watts_are_ignored():
    rides = [{"id": i, "min": 60, "np": 140 + i, "p20": 150 + i} for i in range(12)] + [{"id": 99, "min": 58, "np": 428, "p20": 429}]
    assert tri.bad_power_ids(rides) == {99}
    assert tri.bad_power_ids([{"id": 1, "min": 60, "np": 250, "p20": 260}]) == set()


# ---------------------------------------------------------------- FTP y bici
def test_ftp_priority_test_then_highest_of_watch_and_effort():
    data = {"activities": [_act(1, pw={"1200": 200, "3600": 180}, np=185)], "watchFtp": {"w": 170, "date": TODAY.isoformat(), "since": "2020-01-01"}}
    f = tri.ftp_block(data, {})
    assert (f["w"], f["source"], f["stale"]) == (190, "effort", False)
    data["watchFtp"]["w"] = 210
    f = tri.ftp_block(data, {})
    assert (f["w"], f["source"], f["stale"]) == (210, "watch", True)  # el del reloj lleva años sin moverse
    f = tri.ftp_block(data, {"bike_test": {"ftp_w": 205, "p20_w": 216, "date": TODAY.isoformat()}})
    assert (f["w"], f["source"]) == (205, "test") and len(f["others"]) == 2
    assert tri.ftp_block({"activities": []}, {}) is None


def test_bike_block_speed_tss_and_zones():
    data = {"activities": [_act(1, km=36, mins=60, np=200, w=190), _act(2, km=0, mins=30, pace=None)],
            "weights": [{"d": TODAY.isoformat(), "kg": 70}]}
    b = tri.bike_block(data, {"bike_test": {"ftp_w": 200, "date": TODAY.isoformat()}})
    s = b["sessions"][0]
    assert (s["kmh"], s["if"], s["tss"]) == (36.0, 1.0, 100)
    assert b["wkg"] == 2.86 and len(b["zones"]) == 7 and b["zones"][3]["lo"] == 181 and b["zones"][6]["hi"] is None
    assert tri.bike_block({"activities": []}, {}) is None


def test_bike_test_validation(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "PATH", tmp_path / "settings.json")
    assert settings.set_bike_test({"p20_w": 210})["bike_test"] == {"ftp_w": 200, "p20_w": 210, "date": TODAY.isoformat()}
    assert settings.set_bike_test({"ftp_w": 180})["bike_test"]["ftp_w"] == 180
    for bad in ({}, {"ftp_w": "x"}, {"ftp_w": 900}, {"p20_w": 20}, {"ftp_w": 200, "date": "2999-01-01"}):
        with pytest.raises(ValueError):
            settings.set_bike_test(bad)
    assert "bike_test" not in settings.set_bike_test({"clear": True})


# ---------------------------------------------------------------- natación
def _swim(i, days, km=2.0, pace100=110, **sb):
    return _act(i, "Natación", "lap_swimming", days, km=km, mins=km * 10 * pace100 / 60, sb={k[1:]: v for k, v in sb.items()})


def test_css_from_best_splits_ignores_a_miscounted_length():
    swims = [_swim(1, 10, m400=400), _swim(2, 20, m400=446), _swim(3, 30, m400=448)]  # 400 en 6:40 suelto: no cuadra con los demás
    s = training.swim_block({"activities": swims}, {})
    assert s["cssSource"] == "splits" and s["css"] == round(446 / 4 * 1.045)
    assert s["from"]["m"] == 400
    long_ = training.css_from_splits([_swim(1, 10, m1500=1650)], TODAY)
    assert long_["css"] == pytest.approx(110 * 0.99)
    assert training.css_from_splits([_swim(1, 400, m400=400)], TODAY) is None  # más de 6 meses


def test_css_without_splits_keeps_the_old_estimate_and_test_wins():
    data = {"activities": [_swim(1, 10, pace100=131)]}
    assert training.swim_block(data, {})["cssSource"] == "estimate"
    t = {"swim_test": {"t400_s": 420, "t200_s": 200}}
    assert (training.swim_block(data, t)["css"], training.swim_block(data, t)["cssSource"]) == (110, "test")


def test_impossible_100_is_not_a_record():
    rows = [_swim(i, 10 + i, m100=s, m400=405) for i, s in enumerate((66, 69, 87, 90))]
    assert next(b for b in training.swim_bests(rows, TODAY) if b["m"] == 100)["s"] == 87


# ---------------------------------------------------------------- triatlón
def _data(**kw):
    acts = []
    for w in range(1, 12):
        acts += [_swim(100 + w, w * 7, m400=440), _act(200 + w, "Bici", "road_biking", w * 7 + 1, km=50, mins=110, trimp=80),
                 _act(300 + w, "Correr", "running", w * 7 + 2, km=12, mins=66, trimp=90)]
    data = {"activities": sorted(acts + kw.pop("extra", []), key=lambda a: a["start"]), "weights": [{"d": TODAY.isoformat(), "kg": 70}],
            "paces": {"vdot": 45.0}, "days": [], **kw}
    data["swim"] = training.swim_block(data, {})
    data["bike"] = tri.bike_block(data, {"bike_test": {"ftp_w": 210, "date": TODAY.isoformat()}})
    data["tri"] = tri.tri_block(data)
    return data


def test_predictions_are_ordered_and_plausible():
    p = {x["key"]: x for x in _data()["tri"]["predictions"]}
    assert p["sprint"]["total"] < p["olympic"]["total"] < p["half"]["total"] < p["full"]["total"]
    assert 65 * 60 < p["sprint"]["total"] < 85 * 60 and 2.2 * 3600 < p["olympic"]["total"] < 2.9 * 3600
    assert p["olympic"]["lo"] < p["olympic"]["total"] < p["olympic"]["hi"]
    assert {x["leg"] for x in p["full"]["short"]} == {"swim", "bike", "run"} and p["sprint"]["short"] == []


def test_bike_speed_physics():
    assert 31 < tri.bike_speed(200, 70) < 35  # posición normal, con curvas y avituallamientos
    assert tri.bike_speed(250, 70) > tri.bike_speed(200, 70) > tri.bike_speed(200, 90)


def test_own_races_calibrate_the_prediction_and_split_the_load():
    legs = [{"leg": "swim", "s": 1980, "km": 1.5}, {"leg": "transition", "s": 200}, {"leg": "bike", "s": 5200, "km": 40.0},
            {"leg": "transition", "s": 60}, {"leg": "run", "s": 3400, "km": 10.0}]
    race = _act(9, "Triatlón", "multi_sport", 30, km=51.5, mins=180, pace=None, legs=legs, trimp=300)
    plain, cal = _data()["tri"], _data(extra=[race])["tri"]
    assert cal["races"][0]["kind"] == "Triatlón" and cal["races"][0]["total"] == 10840 and cal["races"][0]["transitions"] == 260
    assert cal["calibration"]["run"] > 1
    t = lambda d: next(x for x in d["predictions"] if x["key"] == "olympic")  # noqa: E731
    assert t(cal)["total"] > t(plain)["total"]
    wk = tri._parts(race)
    assert [x[0] for x in wk] == ["swim", "bike", "run"] and sum(x[3] for x in wk) == pytest.approx(300)


def test_bricks_need_a_run_right_after_the_ride():
    ride = _act(1, "Bici", "road_biking", 3, 9, km=30, mins=60)
    soon = {**_act(2, "Correr", "running", 3, 10, km=4, mins=20), "start": ride["start"][:11] + "10:08"}
    late = {**_act(3, "Correr", "running", 3, 18, km=4, mins=20)}
    assert [b["gap"] for b in tri.bricks({"activities": [ride, soon]}, TODAY)] == [8]
    assert tri.bricks({"activities": [ride, late]}, TODAY) == []


def test_only_for_people_who_do_more_than_one_sport():
    runs = {"activities": [_act(i, "Correr", "running", i, km=10, mins=50) for i in range(1, 9)]}
    assert tri.tri_block(runs) is None


class _Frame:
    def __init__(self, name, **v):
        self.name, self.fields = name, [type("F", (), {"name": k, "value": x})() for k, x in v.items()]


def test_legs_from_fit_put_stopped_time_in_the_transition(monkeypatch):
    t0 = datetime(2026, 6, 14, 6, 26, tzinfo=timezone.utc)
    at = lambda s: t0 + timedelta(seconds=s)  # noqa: E731
    frames = [
        _Frame("session", sport="swimming", start_time=at(0), total_timer_time=2100.0, total_distance=1500.0, avg_heart_rate=0),
        _Frame("session", sport="transition", start_time=at(2580), total_timer_time=1.0, total_distance=0.0),
        _Frame("session", sport="cycling", start_time=at(2581), total_timer_time=3800.0, total_distance=35000.0, avg_heart_rate=142),
        _Frame("session", sport="running", start_time=at(6441), total_timer_time=3000.0, total_distance=10000.0, avg_heart_rate=160),
    ]

    class Reader:
        def __init__(self, *a, **k): pass
        def __enter__(self): return iter(frames)
        def __exit__(self, *a): return False
    monkeypatch.setattr(extras.fitdecode, "FitReader", Reader)
    monkeypatch.setattr(extras.fitdecode, "FitDataMessage", _Frame)
    legs = extras.parse_legs(None)
    assert [(x["leg"], x["s"]) for x in legs] == [("swim", 2100), ("transition", 481), ("bike", 3800), ("transition", 60), ("run", 3000)]
    assert "hr" not in legs[0] and legs[2]["hr"] == 142 and legs[2]["km"] == 35.0


# ---------------------------------------------------------------- plan
def _status(session, acts):
    by = {}
    for a in acts:
        by.setdefault(a["start"][:10], []).append(a)
    return coach._match({"date": acts[0]["start"][:10], "distance_km": None, "duration_min": None, **session}, by)["status"]


def test_plan_matches_bike_brick_and_race():
    ride, run = _act(1, km=0, mins=62, pace=None), _act(2, "Correr", "running", km=5, mins=25)
    race = _act(3, "Triatlón", "multi_sport", km=51.5, mins=160, pace=None)
    assert _status({"type": "bike", "duration_min": 60, "distance_km": 30}, [ride]) == "done"  # en rodillo manda el tiempo
    assert _status({"type": "bike", "duration_min": 60}, [run]) == "missed"
    assert _status({"type": "brick", "duration_min": 85}, [ride, run]) == "done"
    assert _status({"type": "brick", "duration_min": 60}, [ride]) == "partial"
    assert _status({"type": "race", "distance_km": 51.5}, [race]) == "done"


def test_week_km_only_counts_running(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "PATH", tmp_path / "s.json")
    d = (TODAY - timedelta(days=1)).isoformat()
    plan = {"plan": {"weeks": [{"start": d, "sessions": [
        {"date": d, "type": "bike", "title": "Bici", "distance_km": 60, "duration_min": 120},
        {"date": d, "type": "easy", "title": "Rodaje", "distance_km": 8, "duration_min": 44}]}]}}
    w = coach.with_compliance(plan, {"activities": [_act(1, km=61, mins=121), _act(2, "Correr", "running", km=8, mins=44)]})["weeks"][0]
    assert (w["plannedKm"], w["actualKm"], w["plannedMin"], w["actualMin"]) == (8, 8, 164, 165)


def test_triathlon_goal_uses_its_own_coach_rules_and_runners_keep_theirs():
    assert coach._system("Media maratón") == coach.SYSTEM and coach._system(None) == coach.SYSTEM
    s = coach._system("Triatlón olímpico")
    assert "entrenador de triatlón" in s and '"brick"' in s
    assert set(tri.GOAL_KEY) == {"Triatlón sprint", "Triatlón olímpico", "Media distancia (70.3)", "Larga distancia (Ironman)"}


def test_goal_odds_for_a_triathlon():
    t = _data()["tri"]
    now = next(x for x in t["predictions"] if x["key"] == "olympic")["total"]
    plan = lambda s: {"goal": "Triatlón olímpico", "goalTime": f"{s // 3600}:{s % 3600 // 60:02d}:00",  # noqa: E731
                      "raceDate": (TODAY + timedelta(weeks=10)).isoformat(), "weeks": []}
    easy, hard = odds.compute(plan(int(now * 1.15)), None, tri=t), odds.compute(plan(int(now * 0.85)), None, tri=t)
    assert easy["pct"] > 85 and hard["pct"] < 15 and easy["predictedS"] < easy["nowS"] == now
    assert odds.compute(plan(int(now)), None, tri=None) is None


def test_ai_never_gets_minutes_per_km_for_swims_and_rides():
    from garmin_stats import ai
    swim, ride = ai._activity(_swim(1, 1, pace100=110)), ai._activity(_act(2, km=36, mins=60, np=180, w=170))
    assert swim["pace_per_100m"] == "1:50" and "pace" not in swim
    assert ride["kmh"] == 36.0 and ride["np_watts"] == 180 and "pace" not in ride
    last = ai._last_activity([_act(3, km=30, mins=60, days=5), _act(2, km=36, mins=60)])
    assert last["kmh"] == 36.0 and last["similar_recent"]["kmh"] == 30.0 and "pace" not in last and "pace" not in last["similar_recent"]


def test_power_zones_have_no_gaps():
    z = tri.power_zones(194)
    assert z[0]["lo"] == 0 and all(b["lo"] == a["hi"] + 1 for a, b in zip(z, z[1:])) and z[-1]["hi"] is None


def test_hr_max_check_only_with_several_sessions():
    from garmin_stats.training import hr_max_check
    day = date(2026, 6, 1)
    acts = lambda vals: [{"start": "2026-05-01T08:00", "hrMax": v} for v in vals]  # noqa: E731
    base = {"profile": {"max_hr": 180}}
    assert hr_max_check({**base, "activities": acts([200, 170, 175, 178, 184, 183])}, day) is None  # un pico suelto no cuenta
    r = hr_max_check({**base, "activities": acts([192, 191, 190, 189, 188, 170])}, day)
    assert r == {"max": 180, "seen": 188, "n": 5, "of": 6}
    assert hr_max_check({"profile": {}, "activities": acts([192] * 9)}, day) is None
