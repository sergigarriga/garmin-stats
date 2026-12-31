"""Los dos archivos de datos que carga la web de cada persona (Python puro: también corre en la Lambda de la API).

- `data.js`: todo.
- `first.js`: lo mismo con solo los últimos meses de días y actividades, y el plan sin el detalle de las semanas lejanas (menos
  de la mitad). Es lo que baja al abrir, para que la primera pantalla salga antes; la app pide `data.js` en cuanto la ha pintado.
"""

import json
from datetime import date, timedelta

DAYS = 120        # cubre los 90 días que enseñan las páginas de entrada y las medias de 30 que calculan
ACTIVITIES = 60   # como mínimo, aunque sean más antiguas (última VO2max, comparaciones)
YEAR = 365        # el «1 año» de la web
DETAIL = ("description", "workout", "strength", "target", "weather_note")  # de cada sesión: solo se ve al abrirla o al desplegar su semana
LATER = ("aiUsage",)  # lo que sale al final de una página


def _js(data: dict) -> str:
    return "window.__GARMIN__=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"


def _short_coach(coach: dict | None, today: date) -> dict | None:
    """El plan con el detalle solo de esta semana y la que viene, y el último ajuste. El mismo objeto si no hay nada que quitar."""
    plan = (coach or {}).get("plan")
    if not plan:
        return coach
    since, until = (today - timedelta(days=6)).isoformat(), (today + timedelta(days=7)).isoformat()
    near = [since <= w["start"] <= until for w in plan["weeks"]]
    if all(near):
        return coach
    weeks = [w if ok else {**w, "sessions": [{k: v for k, v in s.items() if k not in DETAIL} for s in w["sessions"]]}
             for w, ok in zip(plan["weeks"], near, strict=True)]
    return {**coach, "plan": {**plan, "weeks": weeks, "history": (plan.get("history") or [])[-1:], "memory": []}}


def _whole(days: list[dict], acts: list[dict]) -> dict:
    """Los totales que Entreno (último año) y Gimnasio (de siempre) enseñan arriba del todo, para no esperar al historial."""
    since = max((date.fromisoformat(days[-1]["d"]) - timedelta(days=YEAR - 1)).isoformat(), days[0]["d"])
    year = [a for a in acts if a["start"][:10] >= since]
    km: dict[str, float] = {}
    for a in year:
        km[a["group"]] = km.get(a["group"], 0) + (a.get("km") or 0)
    sets = (s for a in acts if a.get("type") == "strength_training" for s in a.get("sets") or [])
    return {"sessions": len(year), "min": round(sum(a.get("min") or 0 for a in year), 1), "km": {k: round(v, 2) for k, v in km.items()},
            "noKg": sum((s.get("reps") or 0) > 0 and not s.get("kg") for s in sets)}


def first_screen(data: dict) -> dict:
    """Los datos que hacen falta para la primera pantalla, con `partial` si falta algo por traer."""
    out, days, acts = dict(data), data.get("days") or [], data.get("activities") or []
    if len(days) > DAYS:
        since = days[-DAYS]["d"]
        n = max(sum(a["start"] >= since for a in acts), ACTIVITIES)  # las actividades van de la más antigua a la más nueva
        out |= {"days": days[-DAYS:], "activities": acts[-n:], "whole": _whole(days, acts), "partial": True}
    if data.get("coach") and (coach := _short_coach(data["coach"], date.fromisoformat(data["generatedAt"][:10]))) is not data["coach"]:
        out |= {"coach": coach, "partial": True}
    return {k: v for k, v in out.items() if k not in LATER} if out.get("partial") else out


def files(data: dict) -> dict[str, str]:
    """Nombre → contenido, para escribirlos o subirlos siempre juntos."""
    return {"data.js": _js(data), "first.js": _js(first_screen(data))}
