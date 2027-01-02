"""El chat que pregunta primero: qué merece una pregunta, cada cuánto, qué hace la respuesta y cuándo se avisa en el móvil."""
from __future__ import annotations

import ast
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from garmin_stats import ai, billing, checkin as C, coach, server, users, wellness
from test_food import DATA, api  # noqa: F401 - fixture de la API en AWS con S3 de mentira

NOW = datetime.now().replace(hour=9, minute=30)
DAY = NOW.date()


def d(n: int) -> str:
    return (DAY - timedelta(days=n)).isoformat()


def report(last=7.4, score=80, **kw) -> dict:
    """Un mes normal: 7 h 24 min cada noche, el reloj puesto y un entreno cada dos días."""
    days = [{"d": d(n), "sleepH": 7.4, "sleepScore": 80, "rhr": 50, "steps": 8000} for n in range(30, 0, -1)]
    return {"days": [*days, {"d": d(0), "sleepH": last, "sleepScore": score, "rhr": 50}],
            "activities": [{"start": f"{d(n)}T08:00:00", "km": 8} for n in range(1, 30, 2)], "alerts": [], "records": [],
            "wellness": {"injuries": []}, "coach": {"plan": None}, **kw}


def item(n: int, kind="sleep", answer=None, **kw) -> dict:
    return {"id": f"{d(n)}-{kind}", "kind": kind, "day": d(n), "text": "¿Qué tal?", "replies": ["Bien"], "facts": {}, "ref": "", "shown": 1, "answer": answer, **kw}


def kinds(data) -> list[str]:
    return [s["kind"] for s in C.signals(data, NOW)]


SILENT = {"items": [item(40, "know", "Sí", ref=q[0]) for q in C.KNOW]}  # ya ha contestado a todo lo de conocerse


# ------------------------------------------------------------------ qué merece una pregunta
def test_a_normal_day_asks_nothing():
    assert kinds(report()) == [] and C.pick(report(), SILENT, NOW) is None


@pytest.mark.parametrize("last, score, asks", [(4.6, 38, True), (5.3, 70, True), (5.9, 70, False), (6.2, 40, True), (7.5, 40, False)])
def test_bad_night(last, score, asks):
    assert ("sleep" in kinds(report(last, score))) is asks


def test_short_sleeper_is_not_asked_every_day():
    data = report(5.2, 75)
    for row in data["days"][:-1]:
        row["sleepH"] = 5.6  # duerme siempre así: no es una mala noche
    assert "sleep" not in kinds(data)


def test_last_night_must_be_from_today():
    data = report(4.0, 30)
    data["days"][-1]["d"] = d(1)
    assert "sleep" not in kinds(data)


def test_signals_from_plan_injuries_alerts_and_records():
    ses = [{"date": d(1), "type": "long", "title": "Tirada larga", "status": "done"}, {"date": d(3), "type": "easy", "title": "Suave", "status": "missed"},
           {"date": d(5), "type": "easy", "title": "Suave", "status": "missed"}]
    data = report(wellness={"injuries": [{"id": "x1", "area": "rodilla", "severity": 3, "start": d(6), "end": None}]},
                  alerts=[{"id": "rhr-high", "date": d(0), "body": "+6 lpm"}, {"id": "acwr-high", "date": d(0), "body": "1,6"}],
                  records=[{"group": "Carrera", "label": "5 km", "date": d(1)}],
                  coach={"plan": {"raceDate": d(-7), "goal": "10 km", "weeks": [{"sessions": ses}]}})
    assert kinds(data) == ["race", "injury", "recovery", "record", "load", "missed", "session"]
    ses[0]["feedback"] = {"rating": 4}  # ya la valoró en el plan
    assert "session" not in kinds(data)


def test_quiet_only_with_the_watch_on():
    data = report(activities=[{"start": f"{d(n)}T08:00:00"} for n in (10, 12, 14, 16, 18)])
    assert kinds(data) == ["quiet"]
    for row in data["days"][-4:]:
        row.update(rhr=None, steps=None)
    assert kinds(data) == []  # sin reloj no se sabe: no se pregunta


def test_every_signal_has_short_easy_replies_and_discreet_push():
    ses = [{"date": d(1), "type": "long", "title": "Tirada", "status": "done"}]
    data = report(4.4, 30, alerts=[{"id": i, "date": d(0), "body": "x"} for i in ("hrv-low", "acwr-high", "sleep-debt")],
                  records=[{"label": "5 km", "date": d(0)}], coach={"plan": {"raceDate": d(1), "weeks": [{"sessions": ses}]}},
                  wellness={"injuries": [{"id": "x", "area": "gemelo", "severity": 2, "start": d(9)}]})
    for s in [*C.signals(data, NOW), C._next_know({"items": []})]:
        assert 3 <= len(s["replies"]) <= 4 and all(len(r) <= 24 for r in s["replies"]) and s["text"].count("?") == 1, s
        if p := s.get("push"):  # se lee con el móvil bloqueado: sin cifras, sin la marca y sin decir qué se ha visto
            assert not any(ch.isdigit() for ch in p["title"] + p["body"]) and "Runch" not in p["title"]
            assert "gemelo" not in p["body"]


# ------------------------------------------------------------------ sin invadir
def test_one_a_day_and_never_at_night():
    bad = report(4.4, 30)
    assert C.pick(bad, {}, NOW)["kind"] == "sleep"
    assert C.pick(bad, {"items": [item(0, "record", "Increíble")]}, NOW) is None
    for h in (22, 23, 0, 3, 6):
        assert C.pick(bad, {}, NOW.replace(hour=h)) is None
    assert C.pick(bad, {"off": True}, NOW) is None


def test_same_topic_rests_and_four_a_week():
    bad = report(4.4, 30)
    assert C.pick(bad, {"items": [item(2, "sleep", "Bien")]}, NOW) is None
    assert C.pick(bad, {"items": [item(3, "sleep", "Bien")]}, NOW)["kind"] == "sleep"
    week = [item(n, k, "Bien") for n, k in ((6, "race"), (5, "load"), (4, "sleep"), (2, "record"))]
    assert C.pick(bad, {"items": week}, NOW) is None


def test_silence_after_two_unanswered():
    bad = report(4.4, 30)
    assert C.pick(bad, {"items": [item(9, "load"), item(4, "record")]}, NOW) is None
    assert C.pick(bad, {"items": [item(12, "load"), item(7, "record")]}, NOW)["kind"] == "sleep"  # una semana después, otra oportunidad
    assert C.pick(bad, {"items": [item(9, "load"), item(4, "record", "Genial")]}, NOW)["kind"] == "sleep"


def test_questions_never_seen_do_not_count():
    bad = report(4.4, 30)
    assert C.pick(bad, {"items": [item(4, "load", shown=None), item(1, "sleep", shown=None)]}, NOW)["kind"] == "sleep"


def test_getting_to_know_questions_are_asked_once_and_spaced():
    st: dict = {"items": []}
    first = C.pick(report(), st, NOW)
    assert first["kind"] == "know" and first["ref"] == C.KNOW[0][0]
    st["items"] = [item(5, "know", "Dormir bien", ref=first["ref"])]
    assert C.pick(report(), st, NOW) is None
    st["items"][0]["day"] = d(6)
    assert C.pick(report(), st, NOW)["ref"] == C.KNOW[1][0]


# ------------------------------------------------------------------ la frase
def test_without_ai_the_template_is_used(monkeypatch):
    monkeypatch.setattr(ai, "_api_key", lambda: None)
    s = C.signals(report(4.63, 40), NOW)[0]
    assert C.write(s, {"items": []}) == s["text"] and "4 h 38 min" in s["text"]


@pytest.mark.parametrize("said, stop, ok", [("Has dormido poco. ¿Qué ha pasado?", "end_turn", True), ("Has dormido poco.", "end_turn", False),
                                            ("x" * 400 + "?", "end_turn", False), ("¿Cortada?", "max_tokens", False), (None, "refusal", False)])
def test_ai_opener_is_checked(monkeypatch, said, stop, ok):
    seen = {}

    def parse(**kw):
        seen.update(kw)
        return SimpleNamespace(parsed_output=said and C.Opener(message=said), stop_reason=stop, usage=None)
    client = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(parse=parse)))
    monkeypatch.setattr(ai, "_api_key", lambda: "k")
    monkeypatch.setattr(ai, "over_budget", lambda: False)
    monkeypatch.setattr(ai, "pick_model", lambda m: m)
    monkeypatch.setattr(ai, "_log_usage", lambda *a: 0)
    monkeypatch.setattr(C.anthropic, "Anthropic", lambda **_: client)
    s = C.signals(report(4.4, 40), NOW)[0]
    assert C.write(s, {"items": [item(20, "sleep", "El bebé")]}) == (said if ok else s["text"])
    assert "El bebé" in seen["messages"][0]["content"]  # lo que ya contó no se vuelve a preguntar


# ------------------------------------------------------------------ la respuesta
@pytest.fixture
def files(tmp_path, monkeypatch):
    for mod, name, attr in ((wellness, "wellness.json", "PATH"), (C, "checkins.json", "PATH"), (coach, "coach.json", "STATE")):
        monkeypatch.setattr(mod, attr, tmp_path / name)
    return tmp_path


@pytest.mark.parametrize("said, sev, closed", [("Ya no me molesta", 3, True), ("Va a mejor", 2, False), ("Va a peor", 4, False), ("Sigue igual", 3, False),
                                               ("me duele al bajar escaleras", 3, False)])
def test_injury_answer_updates_it(files, said, sev, closed):
    it = wellness.injury({"action": "add", "area": "rodilla", "severity": 3})["injuries"][0]
    q = item(0, "injury", ref=it["id"], replies=["Ya no me molesta", "Va a mejor", "Sigue igual", "Va a peor"])
    got = C.answer({"items": [q]}, q, said)
    now = wellness.load()["injuries"][0]
    assert now["severity"] == sev and bool(now["end"]) is closed
    assert bool(got["done"]) is (said in ("Ya no me molesta", "Va a mejor", "Va a peor")) and got["changed"] == (["wellness.json"] if got["done"] else [])


def test_session_answer_is_the_plan_feedback_and_retry_does_nothing_twice(files):
    coach.save({"plan": None})
    q = item(0, "session", ref=d(1), replies=["Muy bien", "Duro, pero bien", "Se me hizo largo", "Acabé con molestias"])
    got = C.answer({"items": [q]}, q, "Acabé con molestias")
    assert coach.load()["feedback"][d(1)]["rating"] == 2 and got["button"]["to"] == "injury" and got["new"]
    again = C.answer({"items": [q]}, q, "Acabé con molestias")
    assert again["changed"] == [] and not again["new"] and again["done"] == got["done"]
    assert C.answer({"items": [q]}, q, "Gracias")["done"] is None and q["answer"] == "Acabé con molestias"


def test_another_question_is_not_an_answer(files):
    q = item(0)
    C.answer({"items": [q]}, q, "¿Cuánto corrí en agosto?")
    assert C.for_ai({"items": [q]}) == []
    C.answer({"items": [q]}, q, "Había ruido en la calle")  # y luego sí contesta
    assert C.for_ai({"items": [q]})[0]["respuesta"] == "Había ruido en la calle"


def test_coach_reads_what_the_person_told(files):
    assert "lo_que_ha_contado_en_el_chat" not in wellness.for_coach()
    C.save({"items": [item(200, "know", "Por la tarde"), item(200, "sleep", "viejo"), item(2, "sleep", "Mucho estrés"), item(1, "load")]})
    assert [r["respuesta"] for r in wellness.for_coach()["lo_que_ha_contado_en_el_chat"]] == ["Por la tarde", "Mucho estrés"]


# ------------------------------------------------------------------ API
@pytest.fixture
def web(api, monkeypatch):  # noqa: F811
    monkeypatch.setattr(C, "QUIET", (24, 0))  # las pruebas pueden correr de noche
    monkeypatch.setattr(ai, "_api_key", lambda: None)
    notes: list[str] = []
    monkeypatch.setattr(server, "ask", lambda msgs, note="": (notes.append(note), {"answer": "Vale."})[1])
    today = date.today()
    data = {**DATA(), "days": [{"d": (today - timedelta(days=n)).isoformat(), "sleepH": 4.5 if n == 0 else 7.5, "sleepScore": 40, "rhr": 50}
                               for n in range(20, -1, -1)]}
    api.s3.objs["site/u/u1/data.js"] = ("window.__GARMIN__=" + json.dumps(data) + ";\n").encode()
    api.notes = notes
    api.state = lambda name: json.loads(api.s3.objs[f"users/u1/state/{name}"])
    return api


def test_api_opens_the_chat_instead_of_the_summary(web):
    ask = web.call("POST", "/api/brief", {})[1]
    assert ask["brief"] is None and ask["checkin"]["id"].endswith("-sleep") and len(ask["checkin"]["replies"]) == 4
    last = web.call("GET", "/api/chat")[1]["messages"][-1]
    assert last["checkin"] == ask["checkin"]["id"] and last["role"] == "assistant"
    assert web.call("POST", "/api/brief", {})[1]["checkin"] == ask["checkin"]  # aún no la ha visto: la misma, sin escribir otra
    assert len(web.call("GET", "/api/chat")[1]["messages"]) == 1
    web.call("POST", "/api/checkin/seen", {"id": ask["checkin"]["id"]})
    assert "checkin" not in web.call("POST", "/api/brief", {})[1]
    assert "checkins.json" not in str([k for k in web.s3.objs if "u2" in k])


def test_api_menu_always_gives_the_summary(web):
    assert "checkin" not in web.call("POST", "/api/brief", {"menu": True})[1]


def test_api_answer_is_saved_and_push_is_offered_once(web):
    web.s3.objs["users/u1/state/push.json"] = json.dumps([{"endpoint": "https://x"}]).encode()
    q = web.call("POST", "/api/brief", {})[1]["checkin"]
    body = {"checkin": q["id"], "messages": [{"role": "assistant", "content": q["text"]}, {"role": "user", "content": "Me costó dormir"}]}
    code, out = web.call("POST", "/api/ask", body)
    assert code == 200 and out["askPush"] is True and q["text"] in web.notes[0]
    assert web.state("checkins.json")["items"][0]["answer"] == "Me costó dormir"
    assert "askPush" not in web.call("POST", "/api/ask", {**body, "messages": [*body["messages"], {"role": "user", "content": "gracias"}]})[1]
    assert web.call("GET", "/api/me")[1]["checkin"] == {"off": False, "push": None}
    assert web.call("POST", "/api/checkin/prefs", {"push": True, "off": "sí"})[1] == {"off": False, "push": True}
    assert web.state("checkins.json")["items"][0]["answer"] == "Me costó dormir"  # cambiar los avisos no borra lo demás


def test_api_normal_question_is_untouched(web):
    web.call("POST", "/api/ask", {"messages": [{"role": "user", "content": "¿Qué tal?"}]})
    web.call("POST", "/api/ask", {"checkin": "no-existe", "messages": [{"role": "user", "content": "¿Qué tal?"}]})
    assert web.notes == ["", ""]


def test_chat_says_where_to_call_when_it_is_serious():
    assert "024" in server.CHAT_SYSTEM and "112" in server.CHAT_SYSTEM


# ------------------------------------------------------------------ avisos en el móvil
def test_push_needs_permission_and_respects_limits():
    bad, yes = report(4.4, 30), {"push": True}
    assert C.push_message(bad, yes, [], set(), NOW)["title"] == "¿Qué tal la noche?"
    for st in ({}, {"push": False}, {"push": None}, {"push": True, "off": True}):
        assert C.push_message(bad, st, [], set(), NOW) is None
    assert C.push_message(bad, yes, [], {d(0)}, NOW) is None  # ya ha entrado hoy
    assert C.push_message(bad, yes, [d(0)], set(), NOW) is None  # uno al día
    assert C.push_message(bad, yes, [d(5), d(3), d(1)], {d(5), d(3), d(1)}, NOW) is None  # tres a la semana
    assert C.push_message(bad, yes, [d(12), d(8)], set(), NOW) is None  # los dos últimos no le interesaron: descanso
    assert C.push_message(bad, yes, [d(12), d(8)], {d(7)}, NOW)  # entró al día siguiente
    assert C.push_message(bad, yes, [d(20), d(14)], set(), NOW)
    assert C.push_message(report(), {**SILENT, "push": True}, [], set(), NOW) is None


def _notify_env(objs: dict, sent: list):
    """Ejecuta las funciones de notify.py sin importar el módulo (pide AWS y pywebpush)."""
    src = Path(__file__).resolve().parents[1] / "infra/lambda/sync/notify.py"

    class NoSuchKey(Exception):
        pass

    def get_object(Key, **_):  # noqa: N803
        if Key not in objs:
            raise NoSuchKey
        return {"Body": SimpleNamespace(read=lambda: objs[Key] if isinstance(objs[Key], bytes) else json.dumps(objs[Key]).encode())}
    at = datetime.now(timezone.utc)
    s3 = SimpleNamespace(get_object=get_object, exceptions=SimpleNamespace(NoSuchKey=NoSuchKey),
                         put_object=lambda Key, Body, **_: objs.__setitem__(Key, Body),  # noqa: N803
                         list_objects_v2=lambda Prefix, **_: {"Contents": [{"Key": k, "LastModified": at} for k in objs if k.startswith(Prefix)]})  # noqa: N803
    env = {"json": json, "date": date, "datetime": SimpleNamespace(now=lambda: NOW), "users": users, "billing": billing, "checkin": C, "BUCKET": "b", "OWNER": "o",
           "s3": s3, "ssm": SimpleNamespace(get_parameter=lambda **_: {"Parameter": {"Value": "k"}}), "WebPushException": RuntimeError,
           "webpush": lambda subscription_info, data, **_: sent.append((subscription_info["endpoint"], json.loads(data)))}
    fns = [n for n in ast.parse(src.read_text(encoding="utf-8")).body if isinstance(n, ast.FunctionDef)]
    exec(compile(ast.Module(fns, []), str(src), "exec"), env)  # noqa: S102 - código propio del repositorio
    return env["handler"]


def test_care_push_end_to_end():
    people = [{"uid": u, "email": f"{u}@example.com", "role": "friend", "status": "active", "name": "Ana"} for u in ("u1", "u2")]
    objs = {"admin/users.json": {"users": people}}
    for u in ("u1", "u2"):
        objs[f"site/u/{u}/data.js"] = ("window.__GARMIN__=" + json.dumps(report(4.4, 30)) + ";\n").encode()
        objs[f"users/{u}/state/push.json"] = [{"endpoint": u}]
    objs["users/u1/state/checkins.json"] = {"push": True}
    sent: list = []
    handler = _notify_env(objs, sent)
    handler({"kind": "care"}, None)
    assert [(e, m["tag"]) for e, m in sent] == [("u1", "care")]  # u2 no lo ha pedido
    handler({"kind": "care"}, None)
    assert len(sent) == 1 and json.loads(objs["users/u1/state/care.json"])["sent"] == [date.today().isoformat()]
    # Por la mañana, uno solo por persona: el de «¿cómo estás?» ocupa el sitio del de siempre
    del objs["users/u1/state/care.json"]
    sent.clear()
    handler({}, None)
    assert [(e, m["tag"]) for e, m in sent] == [("u1", "care"), ("u2", "morning")]
    sent.clear()
    handler({"uid": "u1"}, None)  # al activar los avisos, el normal
    assert [m["tag"] for _, m in sent] == ["morning"]
