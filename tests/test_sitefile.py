"""Los dos archivos de datos de la web: `first.js` (lo justo para la primera pantalla) y `data.js` (todo)."""
import json
from datetime import date, timedelta

from garmin_stats import sitefile

TODAY = date(2026, 12, 31)


def _day(back):
    return (TODAY - timedelta(days=back)).isoformat()


def _data(days, every=3, weeks=0):
    acts = [{"id": i, "start": _day(b) + " 08:00:00", "group": "run" if i % 2 else "bike", "km": 10.0, "min": 50.0, "type": "running"}
            for i, b in enumerate(range(days - 1, -1, -every))]
    data = {"generatedAt": _day(0) + "T08:00:00", "days": [{"d": _day(b)} for b in range(days - 1, -1, -1)], "activities": acts}
    if weeks:
        start = TODAY - timedelta(days=TODAY.weekday())
        data["coach"] = {"plan": {"goal": "10K", "history": [1, 2, 3], "memory": ["algo"], "weeks": [
            {"start": (start + timedelta(weeks=n - 3)).isoformat(), "sessions": [{"title": "Rodaje", "description": "Suave", "workout": [1], "strength": [2], "target": "5:30"}]}
            for n in range(weeks)]}}
    return data


def _load(js):
    assert js.startswith("window.__GARMIN__=") and js.endswith(";\n")
    return json.loads(js[len("window.__GARMIN__="):-2])


def test_short_history_is_sent_whole():
    data = _data(90)
    first = sitefile.first_screen(data)
    assert first == data and "partial" not in first and "whole" not in first


def test_empty_account():
    data = {"generatedAt": _day(0) + "T08:00:00", "days": [], "activities": []}
    assert sitefile.first_screen(data) == data


def test_long_history_keeps_the_last_days():
    data = _data(800)
    first = sitefile.first_screen(data)
    assert first["partial"] and len(first["days"]) == sitefile.DAYS and first["days"][-1]["d"] == _day(0)
    assert len(first["activities"]) == sitefile.ACTIVITIES and first["activities"][-1] is data["activities"][-1]
    dense = sitefile.first_screen(_data(800, every=1))
    assert len(dense["activities"]) == sitefile.DAYS  # todas las de esos días, aunque pasen del mínimo


def test_whole_totals_match_the_full_history():
    data = _data(800)
    data["activities"].append({"id": -1, "start": _day(700) + " 08:00:00", "group": "gym", "type": "strength_training", "min": 40,
                               "sets": [{"reps": 8, "kg": 0}, {"reps": 8, "kg": 60}, {"reps": 0}]})
    data["activities"].sort(key=lambda a: a["start"])
    year = [a for a in data["activities"] if a["start"][:10] >= _day(364)]
    whole = sitefile.first_screen(data)["whole"]
    assert whole["sessions"] == len(year) and whole["min"] == sum(a["min"] for a in year)
    assert whole["km"] == {g: sum(a["km"] for a in year if a["group"] == g) for g in ("run", "bike")}
    assert whole["noKg"] == 1  # de siempre, no solo del último año


def test_plan_detail_only_for_near_weeks():
    data = _data(90, weeks=12)
    before = json.dumps(data)
    first = sitefile.first_screen(data)
    detail = [w["start"] for w in first["coach"]["plan"]["weeks"] if "description" in w["sessions"][0]]
    monday = TODAY - timedelta(days=TODAY.weekday())
    assert detail == [monday.isoformat(), (monday + timedelta(weeks=1)).isoformat()]
    assert all(s["title"] == "Rodaje" for w in first["coach"]["plan"]["weeks"] for s in w["sessions"])
    assert all("target" not in w["sessions"][0] for w in first["coach"]["plan"]["weeks"] if w["start"] not in detail) and first["coach"]["plan"]["memory"] == []
    assert first["partial"] and "whole" not in first and first["coach"]["plan"]["history"] == [3]
    assert json.dumps(data) == before  # no toca los datos de entrada


def test_files_have_everything_in_data_js():
    data = _data(800, weeks=12)
    out = sitefile.files(data)
    assert set(out) == {"data.js", "first.js"}
    assert _load(out["data.js"]) == data
    assert _load(out["first.js"]) == sitefile.first_screen(data) and len(out["first.js"]) < len(out["data.js"]) / 2
