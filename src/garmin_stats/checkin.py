"""El chat que empieza él la conversación: mira los datos, elige como mucho UNA cosa que merezca una pregunta y la hace.

Qué preguntar lo deciden reglas fijas (sin IA); la IA solo redacta la frase y, si no está, vale la de la plantilla.
Para no invadir, aquí están todos los límites y los usan igual la app y los avisos del móvil:
  - una pregunta al día y MAX_WEEK a la semana; el mismo tema descansa COOL días antes de volver;
  - si las dos últimas se quedan sin contestar, se calla REST_DAYS días;
  - de noche (QUIET) no pregunta; se apaga del todo desde el menú, y los avisos al móvil hay que aceptarlos aparte.

Estado en data/checkins.json (solo lo escribe la API):
  {"off": bool, "push": None | bool, "items": [{"id", "kind", "day", "text", "replies", "facts", "ref", "at", "shown", "answer", "done",
   "aside": ha preguntado otra cosa, "askPush": con su respuesta se le ofreció avisar en el móvil}]}
"""

from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta

from pydantic import BaseModel, Field, ValidationError

from . import DATA_DIR
from .lazy import lazy_import

anthropic = lazy_import("anthropic")  # solo se carga al hablar con la IA

log = logging.getLogger(__name__)

PATH = DATA_DIR / "checkins.json"
MAX_WEEK = 4
REST_DAYS = 7
QUIET = (22, 7)  # de 22:00 a 7:00 no se pregunta nada
COOL = {"race": 2, "sleep": 3, "injury": 4, "recovery": 5, "record": 3, "quiet": 14, "load": 7, "missed": 7, "session": 4,
        "debt": 14, "know": 6}
HARD = ("long", "tempo", "intervals", "brick", "race")
PUSH_MAX_WEEK = 3
PUSH_REST_DAYS = 14

# Para conocer a la persona: una a la semana como mucho, solo si no hay nada más que preguntar, y cada una se hace una vez.
KNOW = [
    ("motivo", "Me gustaría ayudarte mejor. ¿Qué es lo que más te gustaría conseguir con todo esto?",
     ["Sentirme mejor", "Bajar mis marcas", "Perder peso", "Desconectar"]),
    ("dificultad", "Una pregunta para afinar tus entrenos: ¿qué es lo que más te cuesta?",
     ["Ser constante", "Dormir bien", "Comer bien", "Sacar tiempo"]),
    ("hora", "¿A qué hora te sienta mejor entrenar? Lo tendré en cuenta.",
     ["Por la mañana", "A mediodía", "Por la tarde", "Me da igual"]),
    ("disfrute", "¿Qué es lo que más disfrutas de entrenar?",
     ["Ir rápido", "Las tiradas largas", "Hacerlo en compañía", "Acabar y sentirme bien"]),
    ("tono", "¿Cómo prefieres que te hable?", ["Directo y breve", "Explicando el porqué", "Dándome ánimos"]),
]


# ------------------------------------------------------------------ estado
def load() -> dict:
    try:
        return clean(json.loads(PATH.read_text()))
    except (OSError, ValueError):
        return clean({})


def clean(d: dict) -> dict:
    d = d if isinstance(d, dict) else {}
    return {"off": bool(d.get("off")), "push": d.get("push") if isinstance(d.get("push"), bool) else None,
            "items": [i for i in d.get("items") or [] if isinstance(i, dict) and i.get("id") and i.get("day")]}


def save(st: dict) -> None:
    lim = (date.today() - timedelta(days=366)).isoformat()
    st["items"] = [i for i in st["items"] if i["day"] >= lim][-120:]
    PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(st, ensure_ascii=False, indent=1))
    tmp.replace(PATH)


def prefs(st: dict) -> dict:
    st = clean(st)
    return {"off": st["off"], "push": st["push"]}


def set_prefs(st: dict, payload: dict) -> dict:
    st = clean(st)
    for k in ("off", "push"):
        if isinstance(payload.get(k), bool):
            st[k] = payload[k]
    return st


def find(st: dict, cid: str) -> dict | None:
    return next((i for i in reversed(st["items"]) if i["id"] == cid), None)


# ------------------------------------------------------------------ qué merece una pregunta
def _hm(h: float) -> str:
    m = round(h * 60)
    return f"{m // 60} h {m % 60:02d} min" if m % 60 else f"{m // 60} h"


def _sig(kind: str, text: str, replies: list[str], facts: dict, push: tuple[str, str] | None = None, ref: str = "") -> dict:
    return {"kind": kind, "text": text, "replies": replies, "facts": facts, "ref": ref,
            **({"push": {"title": push[0], "body": push[1]}} if push else {})}


def signals(data: dict, now: datetime) -> list[dict]:
    """Todo lo que hoy merecería una pregunta, de más a menos importante. Los avisos del móvil no llevan cifras de salud:
    se leen con la pantalla bloqueada."""
    today = now.date()
    iso = today.isoformat()
    ago = lambda n: (today - timedelta(days=n)).isoformat()  # noqa: E731
    days = [d for d in data.get("days") or [] if d.get("d")]
    acts = [a for a in data.get("activities") or [] if a.get("start")]
    plan = (data.get("coach") or {}).get("plan") or {}
    alerts = {a.get("id"): a for a in data.get("alerts") or [] if a.get("date") == iso}
    injuries = [i for i in (data.get("wellness") or {}).get("injuries") or [] if not i.get("end")]
    worn = any(d["d"] >= ago(2) and (d.get("rhr") is not None or d.get("steps")) for d in days[-4:])
    out: list[dict] = []

    race = str(plan.get("raceDate") or "")
    if race in (ago(-7), ago(-1)):
        left = 1 if race == ago(-1) else 7
        out.append(_sig("race", "Mañana es el día. ¿Cómo llegas?" if left == 1 else "Queda una semana para tu carrera. ¿Cómo lo ves?",
                        ["Con ganas", "Con nervios", "Con dudas", "Con molestias"], {"objetivo": plan.get("goal"), "dias_para_la_carrera": left},
                        ("Mañana es el día" if left == 1 else "Queda una semana", "¿Cómo llegas? Repasamos lo importante en un minuto.")))
    elif race in (ago(1), ago(2)):
        out.append(_sig("race", "¿Cómo fue la carrera? Cuéntamelo todo.", ["Mejor de lo esperado", "Como esperaba", "Se me hizo dura", "No pude correr"],
                        {"objetivo": plan.get("goal"), "fecha": race}, ("¿Cómo fue la carrera?", "Cuéntamelo y preparamos la recuperación.")))

    night = next((d for d in reversed(days[-2:]) if d["d"] == iso and d.get("sleepH")), None)
    if night:
        prev = [d["sleepH"] for d in days if d.get("sleepH") and ago(30) <= d["d"] < iso]
        usual = sum(prev) / len(prev) if len(prev) >= 7 else None
        h, score = night["sleepH"], night.get("sleepScore")
        if (h < 5.5 and (usual is None or h <= usual - 1)) or (score is not None and score < 45 and h < 6.5):
            out.append(_sig("sleep", f"Esta noche has dormido {_hm(h)}, menos de lo que necesitas. ¿Cómo te encuentras?",
                            ["Me acosté tarde", "Me costó dormir", "Me desperté mucho", "Me encuentro bien"],
                            {"horas_dormidas": _hm(h), "nota": score, "media_30_dias": usual and _hm(usual)},
                            ("¿Qué tal la noche?", "Parece que ha sido corta. Cuéntame cómo estás y ajustamos el día.")))

    old = next((i for i in sorted(injuries, key=lambda i: -(i.get("severity") or 0)) if str(i.get("start")) <= ago(3)), None)
    if old:
        out.append(_sig("injury", f"¿Cómo va la molestia que apuntaste ({old['area']})?", ["Ya no me molesta", "Va a mejor", "Sigue igual", "Va a peor"],
                        {"zona": old["area"], "desde_hace_dias": (today - date.fromisoformat(str(old["start"])[:10])).days},
                        ("¿Cómo va esa molestia?", "Cuéntamelo y adapto tus entrenos si hace falta."), ref=str(old.get("id") or "")))

    if "rhr-high" in alerts or "hrv-low" in alerts:
        out.append(_sig("recovery", "Tu cuerpo lleva un par de días pidiendo calma. ¿Notas algo?",
                        ["Tengo cansancio", "Creo que me resfrío", "Mucho estrés", "Me encuentro bien"],
                        {"avisos": [alerts[k].get("body") for k in ("rhr-high", "hrv-low") if k in alerts]},
                        ("¿Cómo te encuentras hoy?", "Parece que tu cuerpo pide algo de calma. ¿Me cuentas?")))

    best = next((r for r in data.get("records") or [] if ago(2) <= str(r.get("date") or "") <= iso), None)
    if best:
        out.append(_sig("record", f"Tienes marca nueva: {best.get('label')}. ¿Cómo te sentiste?", ["Increíble", "Sufrí mucho", "¿Qué viene ahora?"],
                        {"marca": best.get("label"), "deporte": best.get("group"), "fecha": best.get("date")}))

    # Solo con el reloj en uso: sin datos no se sabe si ha entrenado, y preguntarlo sonaría a reproche
    last = max((a["start"][:10] for a in acts), default="")
    if worn and last and last <= ago(8) and not injuries:
        before = sum(1 for a in acts if (date.fromisoformat(last) - timedelta(days=28)).isoformat() <= a["start"][:10] <= last)
        if before >= 4:
            n = (today - date.fromisoformat(last)).days
            out.append(_sig("quiet", f"Llevas {n} días sin entrenar y quería saber de ti. ¿Todo bien?",
                            ["Descanso a propósito", "No tengo tiempo", "Tengo molestias", "Me cuesta arrancar"],
                            {"dias_sin_entrenar": n, "entrenos_en_las_4_semanas_anteriores": before},
                            ("¿Todo bien?", "Hace días que no sé de ti. Sin prisa: cuéntame cómo vas.")))

    if "acwr-high" in alerts:
        out.append(_sig("load", "Has apretado bastante esta semana. ¿Cómo tienes las piernas?",
                        ["Con fuerza", "Algo cargadas", "Me duele algo", "Quiero aflojar"], {"aviso": alerts["acwr-high"].get("body")}))

    sessions = [s for w in plan.get("weeks") or [] for s in w.get("sessions") or [] if s.get("date")]
    missed = [s for s in sessions if s.get("status") == "missed" and ago(7) <= s["date"] < iso]
    if worn and len(missed) >= 2:
        out.append(_sig("missed", "Esta semana se te han quedado entrenos por el camino, y no pasa nada. ¿Qué lo ha puesto difícil?",
                        ["Me faltó tiempo", "Me faltó energía", "Tenía molestias", "No me apetecía"],
                        {"sesiones_sin_hacer": [f"{s['date']}: {s.get('title')}" for s in missed][:5]}))

    done = next((s for s in reversed(sessions) if s.get("type") in HARD and s.get("status") == "done" and ago(1) <= s["date"] <= iso
                 and not s.get("feedback")), None)
    if done:
        when = "de hoy" if done["date"] == iso else "de ayer"
        out.append(_sig("session", f"¿Cómo te sentó el entreno {when} ({done.get('title')})?",
                        ["Muy bien", "Duro, pero bien", "Se me hizo largo", "Acabé con molestias"],
                        {"sesion": done.get("title"), "previsto": done.get("target"), "hecho": done.get("actual")}, ref=done["date"]))

    if "sleep-debt" in alerts:
        out.append(_sig("debt", "Llevas una semana durmiendo poco. ¿Qué te está quitando horas?", ["El trabajo", "La cabeza no para", "Me acuesto tarde", "Otra cosa"],
                        {"aviso": alerts["sleep-debt"].get("body")}))
    return out


def _next_know(st: dict) -> dict | None:
    asked = {i.get("ref") for i in st["items"] if i.get("kind") == "know"}
    q = next((q for q in KNOW if q[0] not in asked), None)
    return q and {"kind": "know", "text": q[1], "replies": q[2], "facts": {}, "ref": q[0], "fixed": True}


def pick(data: dict, st: dict, now: datetime) -> dict | None:
    """La pregunta de hoy, o None si hoy toca dejar tranquila a la persona."""
    st = clean(st)
    today = now.date()
    if st["off"] or now.hour >= QUIET[0] or now.hour < QUIET[1]:
        return None
    items = st["items"] = [i for i in st["items"] if i.get("shown") or i.get("answer")]  # las que no llegó a ver no cuentan
    days_since = lambda i: (today - date.fromisoformat(i["day"])).days  # noqa: E731
    if any(days_since(i) < 1 for i in items) or sum(1 for i in items if days_since(i) < 7) >= MAX_WEEK:
        return None
    if len(items) >= 2 and not any(i.get("answer") for i in items[-2:]) and days_since(items[-1]) < REST_DAYS:
        return None
    resting = {i["kind"] for i in items if days_since(i) < COOL.get(i["kind"], 7)}
    s = next((s for s in signals(data, now) if s["kind"] not in resting), None)
    if s:
        return s
    return _next_know(st) if not items or days_since(items[-1]) >= COOL["know"] else None


# ------------------------------------------------------------------ la frase
class Opener(BaseModel):
    message: str = Field(description="Dos frases como mucho, máx. 190 caracteres: lo que has visto y UNA pregunta")


SYSTEM = """Eres el coach de una app de salud y deporte en España. Has visto algo en los datos de una persona y le escribes tú primero por el chat, como alguien que se interesa de verdad por ella.
- Dos frases como mucho: qué has visto, con un dato si ayuda, y UNA sola pregunta fácil de contestar. Máximo 190 caracteres.
- La pregunta tiene que poder contestarse con las 'respuestas' que verá debajo como botones, pero no las enumeres: ya las ve.
- Te importa la persona, no la cifra. No regañes, no alarmes, no diagnostiques y no des todavía consejos: primero escuchas.
- Si es algo bueno, alégrate con ella. Si es algo malo, naturalidad.
- Castellano de España, tuteando, palabras de la calle. Género neutro: ni adjetivos ni participios que concuerden con la persona.
- Sin saludo, sin emojis, sin markdown, sin "he detectado" ni "según tus datos". Duraciones como "5 h 38 min".
- Usa solo los datos que te doy, y de ellos uno como mucho: nada de listas de fechas, notas sobre 5 ni siglas (HRV es "el descanso de tu cuerpo").
- 'ya_ha_contado' es para que no preguntes lo que ya sabes. Solo lo nombras si explica justo lo de hoy."""


def write(sig: dict, st: dict) -> str:
    """La frase con IA. Sin clave, sin saldo, con fallo o con algo raro, la de la plantilla: la pregunta sale igual."""
    from . import ai
    key = ai._api_key()
    if sig.get("fixed") or not key or ai.over_budget():
        return sig["text"]
    model = ai.pick_model(ai.PREMIUM)
    lim = (date.today() - timedelta(days=45)).isoformat()  # solo lo del mismo tema: sacar lo de otro día sin venir a cuento agobia
    told = for_ai({"items": [i for i in st["items"] if i["kind"] == sig["kind"] and i["day"] >= lim]})
    prompt = json.dumps({"tema": sig["kind"], "datos": sig["facts"], "ejemplo": sig["text"], "respuestas": sig["replies"],
                         "ya_ha_contado": told}, ensure_ascii=False, default=str)
    try:
        client = anthropic.Anthropic(api_key=key, max_retries=0, timeout=20)
        resp = client.beta.messages.parse(
            model=model, **(ai.FALLBACKS if model != ai.MODEL else {}), max_tokens=1500, output_config={"effort": "low"},
            system=SYSTEM, messages=[{"role": "user", "content": prompt}], output_format=Opener)
    except (anthropic.APIStatusError, anthropic.APIConnectionError, anthropic.APITimeoutError, ValidationError) as e:
        log.warning("Pregunta del coach: la IA no ha respondido (%s)", type(e).__name__)
        return sig["text"]
    ai._log_usage(resp, "pregunta", model)
    text = " ".join((resp.parsed_output.message if resp.parsed_output else "").split())
    return text if resp.stop_reason not in ("refusal", "max_tokens") and "?" in text and len(text) <= 320 else sig["text"]


def create(sig: dict, st: dict, now: datetime) -> dict:
    """Redacta la pregunta y la apunta como la de hoy."""
    day = now.date().isoformat()
    item = {"id": f"{day}-{sig['kind']}", "kind": sig["kind"], "day": day, "text": write(sig, st), "replies": sig["replies"],
            "facts": sig["facts"], "ref": sig.get("ref") or "", "at": now.astimezone().isoformat(timespec="seconds"),
            "shown": None, "answer": None}
    st["items"].append(item)
    return item


def today_item(st: dict, now: datetime) -> dict | None:
    return next((i for i in reversed(st["items"]) if i["day"] == now.date().isoformat()), None)


def public(item: dict) -> dict:
    return {"id": item["id"], "text": item["text"], "replies": item["replies"]}


# ------------------------------------------------------------------ la respuesta
RATING = {"Muy bien": 5, "Duro, pero bien": 4, "Se me hizo largo": 2, "Acabé con molestias": 2}
TO_INJURY = {"Con molestias", "Me duele algo", "Tengo molestias", "Tenía molestias", "Acabé con molestias"}
TO_PLAN = {"Quiero aflojar", "Algo cargadas", "No tengo tiempo", "Me faltó tiempo", "Me faltó energía", "Creo que me resfrío", "Tengo cansancio"}


def answer(st: dict, item: dict, text: str) -> dict:
    """Apunta la primera respuesta y hace lo que pide, solo si ha pulsado un botón (un texto libre se guarda, pero no cambia nada).
    Devuelve {"changed": archivos tocados, "new": es la primera vez, "done": lo hecho en palabras, "button": atajo que ofrecer}."""
    text = " ".join(str(text).split())[:300]
    button = ({"label": "Apuntar la molestia", "to": "injury"} if text in TO_INJURY
              else {"label": "Ver mi plan", "to": "plan"} if text in TO_PLAN else None)
    if item.get("answer") and not item.get("aside"):  # ya contestada: la misma otra vez es un reintento, otra es que siguen hablando
        again = item["answer"] == text
        return {"changed": [], "new": False, "done": item.get("done") if again else None, "button": button if again else None}
    item["answer"] = text
    item["aside"] = text.endswith("?") and text not in item["replies"]  # ha preguntado otra cosa: no cuenta como respuesta
    changed, done = [], None
    if text in item["replies"]:
        if item["kind"] == "injury":
            done = _injury(item, text)
            changed = ["wellness.json"] if done else []
        elif item["kind"] == "session" and text in RATING:
            from . import coach
            coach.feedback(item["ref"], RATING[text], text)
            changed, done = ["coach.json"], "Valoración del entreno guardada"
    item["done"] = done
    return {"changed": changed, "new": True, "done": done, "button": button}


def offer_push(st: dict, item: dict, now: datetime) -> bool:
    """¿Se le ofrece avisar en el móvil? Solo si aún no ha dicho ni sí ni no, y una vez al mes como mucho."""
    lim = (now.date() - timedelta(days=30)).isoformat()
    if st["push"] is not None or item.get("aside") or any(i.get("askPush") and i["day"] > lim and i is not item for i in st["items"]):
        return False
    item["askPush"] = True
    return True


def _injury(item: dict, text: str) -> str | None:
    from . import wellness
    it = next((i for i in wellness.active_injuries() if i["id"] == item["ref"]), None)
    if not it or text == "Sigue igual":
        return None
    if text == "Ya no me molesta":
        wellness.injury({"action": "close", "id": it["id"]})
        return f"Molestia cerrada: {it['area']}"
    sev = max(1, min(5, (it.get("severity") or 2) + (1 if text == "Va a peor" else -1)))
    if sev == it.get("severity"):
        return None
    wellness.injury({"action": "update", "id": it["id"], "severity": sev})
    return f"Molestia actualizada: {it['area']}, {sev} de 5"


def for_ai(st: dict | None = None) -> list[dict]:
    """Lo que la persona ha ido contando (90 días; lo de conocerla, siempre): lo leen el chat, el resumen del día y el plan."""
    st = clean(st) if st is not None else load()
    lim = (date.today() - timedelta(days=90)).isoformat()
    rows = [i for i in st["items"] if i.get("answer") and not i.get("aside") and (i["kind"] == "know" or i["day"] >= lim)]
    return [{"fecha": i["day"], "pregunta": i["text"], "respuesta": i["answer"]} for i in rows[-15:]]


def system_note(item: dict, done: str | None) -> str:
    """Instrucciones para contestar cuando la conversación la ha empezado la app."""
    return (f"ESTA CONVERSACIÓN LA HAS EMPEZADO TÚ. El {item['day']} le escribiste: «{item['text']}»\n"
            "Lo que habías visto: " + json.dumps(item.get("facts") or {}, ensure_ascii=False, default=str) + "\n"
            "Ahora te contesta. Responde como alguien que escucha: primero, en una frase, recoge lo que te dice sin juzgar; después, una sola cosa "
            "concreta para hoy (entreno, descanso o comida) que encaje con lo que cuenta y con su plan; y, solo si te ayuda a afinar, una pregunta "
            "corta. Sin siglas ni cifras técnicas. Máximo 70 palabras, sin listas. Si dice que está bien, créelo y no insistas. Si pregunta otra cosa, contesta a eso y ya está.\n"
            + (f"La app acaba de hacer esto por él o ella: {done}. Menciónalo.\n" if done else "")
            + "No digas que has cambiado el plan ni que has apuntado otra cosa: tú no puedes. El plan se ajusta cada lunes contando con lo que te diga.")


# ------------------------------------------------------------------ avisos al móvil
def push_message(data: dict, st: dict, sent: list[str], opened: set[str], now: datetime) -> dict | None:
    """Aviso de «¿cómo estás?» para el móvil, o None. `sent`: días en que ya se mandó uno; `opened`: días en que abrió la app.
    Solo con permiso expreso, uno al día, PUSH_MAX_WEEK a la semana, nunca si hoy ya ha entrado, y si los dos últimos no le
    hicieron abrir la app, descanso de PUSH_REST_DAYS días."""
    st = clean(st)
    today = now.date()
    iso = today.isoformat()
    if st["push"] is not True or iso in opened or iso in sent:
        return None
    gap = lambda d: (today - date.fromisoformat(d)).days  # noqa: E731
    if sum(1 for d in sent if gap(d) < 7) >= PUSH_MAX_WEEK:
        return None
    nxt = lambda d: (date.fromisoformat(d) + timedelta(days=1)).isoformat()  # noqa: E731
    if len(sent) >= 2 and not any({d, nxt(d)} & opened for d in sent[-2:]) and gap(sent[-1]) < PUSH_REST_DAYS:
        return None
    sig = pick(data, st, now)
    return sig.get("push") if sig else None
