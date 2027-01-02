"""Avisos al móvil (Web Push).

Los lanza EventBridge Scheduler. Para cada persona lee su data.js (site/u/<uid>/) y envía una notificación a cada
suscripción guardada en users/<uid>/state/push.json. Las caducadas (404/410) se borran. Hay dos:
  - el de la mañana (7:30): preparación de hoy y sesión del plan. Con {"uid"} (al activar los avisos), solo a esa persona;
  - el de «¿cómo estás?» ({"kind": "care"}, varias veces al día): solo para quien ha dicho que sí y si se ha visto algo que lo
    merezca. Cuándo y cuánto lo decide checkin.push_message. Si coincide con el de la mañana, sale uno solo: el de «¿cómo estás?».

El título nunca es «Runch»: el iPhone ya escribe debajo «from Runch» y quedaba «Runch from Runch».
"""

import json
import os
import time
from datetime import date, datetime

os.environ["TZ"] = "CET-1CEST,M3.5.0,M10.5.0/3"  # hora de Madrid sin tzdata
time.tzset()

import boto3
from pywebpush import WebPushException, webpush

from garmin_stats import billing, checkin, users

BUCKET = os.environ["BUCKET"]
OWNER = os.environ["OWNER_EMAIL"]
s3 = boto3.client("s3")
ssm = boto3.client("ssm")


def _get_json(key, default):
    try:
        return json.loads(s3.get_object(Bucket=BUCKET, Key=key)["Body"].read())
    except s3.exceptions.NoSuchKey:
        return default


def message(uid: str, name: str = "") -> dict:
    hello = f"Buenos días, {name.split()[0]}" if name.strip() else "Buenos días"
    try:
        raw = s3.get_object(Bucket=BUCKET, Key=users.site_prefix(uid) + "data.js")["Body"].read().decode()
        data = json.loads(raw[raw.index("=") + 1:].rstrip().rstrip(";"))
    except (s3.exceptions.NoSuchKey, ValueError):
        return {"title": hello, "body": "Toca para ver cómo vas hoy.", "url": "/#hoy", "tag": "morning"}
    r = data.get("readiness") or {}
    coach = data.get("coach") or {}
    today = (coach.get("today") or {})
    s = today.get("session") or {}
    ready = r.get("date") == date.today().isoformat()
    km = f" · {s['distance_km']:g} km" if s.get("distance_km") else ""
    session = f"Hoy: {s['title']}{km}" if s else ""
    advice = today.get("tip") or (r.get("message") if ready else "") or ""
    if ready and r.get("score") is not None:
        title, lines = f"Preparación {r['score']} · {r['label']}", [session, advice]
    elif session:
        title, lines = session, [advice]
    else:
        title, lines = hello, [advice]
    return {"title": title, "body": "\n".join(x for x in lines if x) or "Toca para ver cómo vas hoy.", "url": "/#hoy", "tag": "morning"}


def handler(event, _ctx):
    event = event or {}
    private_key = ssm.get_parameter(Name="/garmin-stats/vapid-private", WithDecryption=True)["Parameter"]["Value"]
    people = [u for u in users.load(s3, BUCKET) if u.get("status") == "active"]
    if event.get("uid"):
        people = [u for u in people if u["uid"] == event["uid"]]
    sent = 0
    for u in people:
        try:
            care = None if event.get("uid") else _care(u)
            msg = care or (None if event.get("kind") == "care" else message(u["uid"], u.get("name") or ""))
            n = _notify(u["uid"], msg, private_key) if msg else 0
            if care and n:
                _care_sent(u["uid"])
            sent += n
        except Exception as e:  # noqa: BLE001 - que una persona no deje sin aviso a las demás
            print("notify error", u["uid"], str(e)[:200])
    return {"sent": sent}


def _care(user: dict) -> dict | None:
    """El aviso de «¿cómo estás?» que toca ahora mismo, o None (casi siempre)."""
    uid, sp = user["uid"], users.state_prefix(user["uid"])
    st = _get_json(sp + "checkins.json", {})
    if st.get("push") is not True or not billing.entitled(user):
        return None
    try:
        raw = s3.get_object(Bucket=BUCKET, Key=users.site_prefix(uid) + "data.js")["Body"].read().decode()
        data = json.loads(raw[raw.index("=") + 1:].rstrip().rstrip(";"))
    except (s3.exceptions.NoSuchKey, ValueError):
        return None
    prefix, today = f"users/{uid}/usage/", date.today().isoformat()  # un archivo por día en que ha abierto la app
    days = {o["Key"][len(prefix):-len(".json")]: o["LastModified"] for o in s3.list_objects_v2(Bucket=BUCKET, Prefix=prefix).get("Contents") or []}
    # Mirarla pasada la medianoche, antes de acostarse, no cuenta como haber entrado hoy
    opened = {d for d, at in days.items() if d != today or at.astimezone().hour >= 5}
    msg = checkin.push_message(data, st, _get_json(sp + "care.json", {}).get("sent") or [], opened, datetime.now())
    return msg and {**msg, "url": "/#hoy", "tag": "care"}


def _care_sent(uid: str) -> None:
    key = users.state_prefix(uid) + "care.json"
    sent = [*(_get_json(key, {}).get("sent") or []), date.today().isoformat()]
    s3.put_object(Bucket=BUCKET, Key=key, Body=json.dumps({"sent": sent[-30:]}).encode(), ContentType="application/json")


def _notify(uid: str, msg: dict, private_key: str) -> int:
    key = users.state_prefix(uid) + "push.json"
    subs = _get_json(key, [])
    if not subs:
        return 0
    payload = json.dumps(msg, ensure_ascii=False)
    keep, sent = [], 0
    for sub in subs:
        try:
            webpush(subscription_info=sub, data=payload, vapid_private_key=private_key,
                    vapid_claims={"sub": f"mailto:{OWNER}"}, headers={"Urgency": "high"}, ttl=6 * 3600)
            keep.append(sub)
            sent += 1
        except WebPushException as e:
            code = getattr(e.response, "status_code", None)
            print("push error", uid, code, str(e)[:200])
            if code not in (404, 410):  # 404/410 = suscripción caducada: se descarta
                keep.append(sub)
    if len(keep) != len(subs):
        s3.put_object(Bucket=BUCKET, Key=key, Body=json.dumps(keep).encode())
    print(f"notify: {uid} sent={sent}/{len(subs)} kept={len(keep)}")
    return sent
