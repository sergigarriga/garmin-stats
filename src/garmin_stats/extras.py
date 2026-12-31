"""Preparación diaria, avisos, resumen de la semana, récords y detalle de cada actividad."""

from __future__ import annotations

import json
import logging
import math
import re
from datetime import date
from pathlib import Path

import fitdecode
import numpy as np
import pandas as pd

from . import FIT_DIR

log = logging.getLogger(__name__)


def _f(v, nd=1):
    if v is None:
        return None
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    if math.isnan(v) or math.isinf(v):
        return None
    return int(round(v)) if nd == 0 else round(v, nd)


# ======================================================================== preparación
READY_LABELS = [
    (80, "Óptima", "Tu cuerpo está listo para un entreno exigente."),
    (60, "Buena", "Buen día para entrenar con normalidad."),
    (40, "Moderada", "Mejor un entreno suave o técnico."),
    (0, "Baja", "Hoy toca descanso o algo muy suave."),
]


def _label(score: float):
    for lim, name, msg in READY_LABELS:
        if score >= lim:
            return name, msg
    return READY_LABELS[-1][1:]


def readiness(day: pd.DataFrame) -> tuple[pd.Series, dict | None]:
    """Puntuación 0-100 por día frente a TU normalidad (28 días previos):
    HRV 30 %, sueño 30 %, pulso en reposo 20 %, carga 20 %. Se reparte el peso si falta algo."""
    d = day

    def base(col, fn):
        # Normalidad = tus 28 mediciones anteriores (aunque haya huecos sin reloj).
        v = d[col].dropna()
        r = getattr(v.shift(1).rolling(28, min_periods=7), fn)()
        return r.reindex(d.index).ffill()

    hrv_m, hrv_s = base("hrv", "mean"), base("hrv", "std")
    rhr_m = base("rhr", "mean")

    comp = pd.DataFrame(index=d.index)
    z = (d["hrv"] - hrv_m) / hrv_s.clip(lower=3)
    comp["hrv"] = (55 + 22 * z).clip(5, 100)
    dur = (d["sleep_h"] / 7.5 * 100).clip(0, 100)
    comp["sleep"] = (0.6 * d["score"] + 0.4 * dur).where(d["score"].notna(), dur)
    delta = d["rhr"] - rhr_m
    comp["rhr"] = (75 - 9 * delta).clip(5, 100)
    acwr = d["acwr"].shift(1) if "acwr" in d else pd.Series(np.nan, index=d.index)
    load = pd.Series(np.interp(acwr.fillna(1.0), [0, 1.0, 1.3, 1.5, 2.0], [85, 80, 62, 42, 15]), index=d.index)
    comp["load"] = load.where(d["rhr"].notna() | d["sleep_h"].notna())

    w = {"hrv": 0.3, "sleep": 0.3, "rhr": 0.2, "load": 0.2}
    num = sum(comp[k].fillna(0) * v for k, v in w.items())
    den = sum(comp[k].notna() * v for k, v in w.items())
    has = comp[["hrv", "sleep", "rhr"]].notna().sum(axis=1) >= 2
    score = (num / den).where(has & (den > 0))

    latest = None
    s = score.dropna()
    if not s.empty:
        dt = s.index[-1]
        row, val = d.loc[dt], float(s.iloc[-1])
        name, msg = _label(val)
        parts = []
        if pd.notna(comp.at[dt, "hrv"]):
            parts.append({"key": "hrv", "label": "HRV", "score": _f(comp.at[dt, "hrv"], 0),
                          "detail": f"{_f(row['hrv'], 0)} ms frente a tu media de {_f(hrv_m.at[dt], 0)} ms"})
        if pd.notna(comp.at[dt, "sleep"]):
            parts.append({"key": "sleep", "label": "Sueño", "score": _f(comp.at[dt, "sleep"], 0),
                          "detail": (f"{int(row['sleep_h'])} h {int(round(row['sleep_h'] % 1 * 60)):02d} min"
                                     + (f" · nota {int(row['score'])}" if pd.notna(row.get("score")) else ""))})
        if pd.notna(comp.at[dt, "rhr"]):
            dl = row["rhr"] - rhr_m.at[dt]
            parts.append({"key": "rhr", "label": "Pulso en reposo", "score": _f(comp.at[dt, "rhr"], 0),
                          "detail": f"{_f(row['rhr'], 0)} lpm, " + (
                              "igual que tu media" if abs(dl) < 0.5 else
                              f"{abs(dl):.0f} {'más' if dl > 0 else 'menos'} que tu media")})
        if pd.notna(comp.at[dt, "load"]):
            a = acwr.at[dt]
            parts.append({"key": "load", "label": "Carga reciente", "score": _f(comp.at[dt, "load"], 0),
                          "detail": "sin entrenos recientes" if pd.isna(a) else f"ratio de carga {a:.2f}".replace(".", ",")})
        latest = {"date": dt.strftime("%Y-%m-%d"), "score": _f(val, 0), "label": name, "message": msg, "parts": parts}
    return score, latest


# ======================================================================== ahora mismo
def _hm_local(ms: int) -> str:
    from datetime import datetime
    return datetime.fromtimestamp(ms / 1000).strftime("%H:%M")


def live(store, today: date | None = None) -> dict | None:
    """Lo último que ha mandado el reloj HOY: Body Battery actual, curva de energía y pulso, y a qué hora.
    Garmin solo lo tiene cuando el reloj se sincroniza con el móvil, así que se dice hasta qué hora hay datos."""
    key = (today or date.today()).isoformat()
    ds = store.get("daily_summary", key) or {}
    bb = store.get("body_battery", key) or {}
    hr = store.get("heart_rate", key) or {}
    out: dict = {"date": key}
    end = ((ds.get("wellnessChronology") or {}).get("endTimestampLocal") or "")[11:16]
    if end:
        out["asOf"] = end
    bbd = ds.get("bodyBattery") or {}
    for k_out, k_in in (("bbNow", "latestValue"), ("bbMax", "maxValue"), ("bbMin", "minValue"),
                        ("bbCharged", "chargedValue"), ("bbDrained", "drainedValue")):
        if bbd.get(k_in) is not None:
            out[k_out] = bbd[k_in]
    pts = [p for p in (bb.get("bodyBatteryValuesArray") or []) if isinstance(p, list) and len(p) >= 2 and p[1] is not None]
    if pts:
        out["bbSeries"] = [[_hm_local(p[0]), p[1]] for p in pts]
        if "bbNow" not in out:
            out["bbNow"] = pts[-1][1]
    fb = bb.get("bodyBatteryDynamicFeedbackEvent") or bbd.get("dynamicFeedbackEvent") or {}
    if fb.get("feedbackShortType"):
        out["bbFeedback"] = fb["feedbackShortType"]
    vals = [p for p in (hr.get("heartRateValues") or []) if isinstance(p, list) and len(p) >= 2 and p[1]]
    if vals:
        out["hrLast"], out["hrLastAt"] = vals[-1][1], _hm_local(vals[-1][0])
        step = max(1, len(vals) // 96)  # unos 15 min por punto
        out["hrSeries"] = [[_hm_local(p[0]), p[1]] for p in vals[::step]]
    resp = ds.get("respiration") or {}
    if resp.get("latestValue"):
        out["respNow"] = resp["latestValue"]
    return out if len(out) > 1 else None


# ======================================================================== avisos
def alerts(day: pd.DataFrame) -> list[dict]:
    """Avisos suaves cuando algo se sale de tu normalidad (solo con datos recientes)."""
    out = []
    today = pd.Timestamp(date.today())
    recent = day[day.index >= today - pd.Timedelta(days=3)]
    if recent["rhr"].notna().sum() == 0 and (recent.get("sleep_h") is None or recent["sleep_h"].notna().sum() == 0):
        return out  # sin datos de los últimos días: no avisar de cosas viejas
    base = day[(day.index < today - pd.Timedelta(days=2)) & (day.index >= today - pd.Timedelta(days=32))]

    r_now = day["rhr"].dropna().tail(2)
    if len(r_now) and base["rhr"].notna().sum() >= 10 and r_now.mean() >= base["rhr"].mean() + 5:
        out.append({"id": "rhr-high", "category": "heart", "level": "attention",
                    "title": "Tu pulso en reposo está más alto de lo normal",
                    "body": f"{r_now.mean():.0f} lpm frente a tu media de {base['rhr'].mean():.0f}. Puede ser cansancio, "
                            "poco sueño, alcohol o un resfriado que empieza. Si se mantiene, tómatelo con calma."})
    h_now = day["hrv"].dropna().tail(2) if "hrv" in day else pd.Series(dtype=float)
    if len(h_now) == 2 and "base_low" in day:
        low = day["base_low"].dropna()
        if len(low) and (h_now < low.iloc[-1]).all():
            out.append({"id": "hrv-low", "category": "recovery", "level": "attention",
                        "title": "Tu HRV lleva dos noches por debajo de tu rango",
                        "body": f"{h_now.iloc[-1]:.0f} ms, por debajo de tu mínimo normal ({low.iloc[-1]:.0f} ms). "
                                "Tu cuerpo está recuperándose: prioriza dormir bien y entrena suave."})
    if "sleep_h" in day:
        last7 = day["sleep_h"].dropna()
        last7 = last7[last7.index >= today - pd.Timedelta(days=7)]
        if len(last7) >= 5 and (last7 < 7).mean() >= 0.85:
            out.append({"id": "sleep-debt", "category": "sleep", "level": "attention",
                        "title": "Llevas una semana durmiendo poco",
                        "body": f"{int((last7 < 7).sum())} de tus últimas {len(last7)} noches bajo 7 h (media "
                                f"{last7.mean():.1f} h). Una noche larga o una siesta corta ayudan a recuperar.".replace(".", ",", 1)})
    if "acwr" in day and pd.notna(day["acwr"].iloc[-1]) and day["acwr"].iloc[-1] > 1.5:
        out.append({"id": "acwr-high", "category": "training", "level": "attention",
                    "title": "Has subido la carga muy de golpe",
                    "body": f"Esta semana entrenas {day['acwr'].iloc[-1]:.1f} veces tu media del último mes. ".replace(".", ",", 1)
                            + "Es el patrón típico antes de una lesión: mete un día suave."})
    bb = day["bb_max"].dropna().tail(3)
    if len(bb) == 3 and (bb < 50).all() and bb.index[-1] >= today - pd.Timedelta(days=2):
        out.append({"id": "bb-low", "category": "energy", "level": "info",
                    "title": "Te estás levantando con poca energía",
                    "body": f"Tu Body Battery no pasa de {bb.max():.0f} en los últimos 3 días. Dormir antes y bajar el "
                            "ritmo por la tarde suele ayudar a recargar."})
    for a in out:
        a["date"] = today.strftime("%Y-%m-%d")
    return out


# ======================================================================== semana
def _week_stats(day: pd.DataFrame, acts: pd.DataFrame, start: pd.Timestamp) -> dict:
    end = start + pd.Timedelta(days=6)
    d = day[(day.index >= start) & (day.index <= end)]
    a = acts[(acts["date"] >= start) & (acts["date"] <= end)] if not acts.empty else acts
    runs = a[a["group"].isin(["Correr", "Cinta"])] if not a.empty else a
    km = lambda g, nd=1: _f(a.loc[a["group"] == g, "distance_km"].sum(), nd) if len(a) else 0  # noqa: E731
    m = lambda c: _f(d[c].mean(), 1) if c in d and d[c].notna().any() else None  # noqa: E731
    return {
        "start": start.strftime("%Y-%m-%d"), "end": end.strftime("%Y-%m-%d"),
        "daysWorn": int(d["rhr"].notna().sum()),
        "sleepH": m("sleep_h"), "sleepScore": m("score"), "steps": _f(d["steps"].mean(), 0) if d["steps"].notna().any() else None,
        "rhr": m("rhr"), "hrv": m("hrv"), "stress": m("stress_avg"), "bbMax": m("bb_max"),
        "intensity": _f((d["im_moderate"].fillna(0) + 2 * d["im_vigorous"].fillna(0)).sum(), 0),
        "sessions": int(len(a)), "hours": _f(a["duration_min"].sum() / 60, 1) if len(a) else 0,
        "runKm": _f(runs["distance_km"].sum(), 1) if len(runs) else 0,
        "bikeKm": km("Bici"), "swimKm": km("Natación", 2),
        "load": _f(d["load"].sum(), 0) if "load" in d else None,
        "nightsUnder7": int((d["sleep_h"] < 7).sum()) if "sleep_h" in d else None,
    }


def last_weeks(day: pd.DataFrame, acts: pd.DataFrame) -> dict:
    """Última semana completa (lunes a domingo) y la anterior."""
    today = pd.Timestamp(date.today())
    this_monday = today - pd.Timedelta(days=today.day_of_week)
    last = this_monday - pd.Timedelta(days=7)
    return {"current": _week_stats(day, acts, this_monday),
            "last": _week_stats(day, acts, last),
            "previous": _week_stats(day, acts, last - pd.Timedelta(days=7))}


# ======================================================================== récords
def _sport_records(acts: pd.DataFrame) -> list[dict]:
    """Récords de bici, natación y triatlón. Se descartan los registros imposibles (vatios de otra persona, largos mal
    contados, velocidades de coche)."""
    from .triathlon import bad_power_ids
    out = []

    def add(group, label, row, value, kind):
        out.append({"group": group, "label": label, "value": value, "kind": kind,
                    "date": row["date"].strftime("%Y-%m-%d"), "activityId": int(row["activity_id"])})

    bike = acts[(acts["group"] == "Bici") & ~acts["type"].str.startswith("e_bike")]
    if not bike.empty:
        road = bike[~bike["type"].isin(["indoor_cycling", "virtual_ride"]) & (bike["distance_km"] >= 5)]
        if not road.empty:
            b = road.loc[road["distance_km"].idxmax()]
            add("Ciclismo", "Salida más larga", b, _f(b["distance_km"], 1), "km")
            v = road[road["distance_km"] >= 20]
            v = v.assign(kmh=v["distance_km"] / v["moving_min"] * 60)
            v = v[v["kmh"] < 55]
            if not v.empty:
                b = v.loc[v["kmh"].idxmax()]
                add("Ciclismo", "Media más rápida (20 km o más)", b, _f(b["kmh"], 1), "kmh")
        if "p1200" in bike and bike["p1200"].notna().any():
            bad = bad_power_ids([{"id": r.activity_id, "min": r.duration_min, "np": _f(r.norm_power), "p20": _f(r.p1200)}
                                 for r in bike.itertuples() if pd.notna(r.p1200) or pd.notna(r.norm_power)])
            ok = bike[~bike["activity_id"].isin(bad)]
            for col, label in (("p300", "Mejores 5 min"), ("p1200", "Mejores 20 min"), ("p3600", "Mejor hora")):
                s = ok.dropna(subset=[col])
                if not s.empty:
                    b = s.loc[s[col].idxmax()]
                    add("Ciclismo", label, b, _f(b[col], 0), "watts")
    swim = acts[acts["group"] == "Natación"]
    if not swim.empty:
        b = swim.loc[swim["distance_km"].idxmax()]
        if b["distance_km"] > 0:
            add("Natación", "Nado más largo", b, _f(b["distance_km"] * 1000, 0), "m")
        from .tables import SWIM_SPLITS
        from .training import swim_bests
        rows = [{"id": int(r.activity_id), "start": r.start.isoformat(),
                 "sb": {str(m): _f(getattr(r, f"swim_{m}_s", None), 0) for m in SWIM_SPLITS}} for r in swim.itertuples()]
        for b in swim_bests(rows, date.today()):
            if b["m"] != 750:
                out.append({"group": "Natación", "label": f"Mejor {b['m']} m", "value": b["s"], "kind": "time", "date": b["d"],
                            "activityId": b["id"]})
    tri = acts[acts["group"] == "Triatlón"]
    if not tri.empty:
        b = tri.loc[tri["duration_min"].idxmax()]
        add("Triatlón", "Prueba más larga", b, float(b["duration_min"] * 60), "time")
    return out


def records(acts: pd.DataFrame, day: pd.DataFrame) -> list[dict]:
    out = []
    runs = acts[acts["group"] == "Correr"]
    for col, label in (("best_1k_s", "1 km"), ("best_5k_s", "5 km"), ("best_10k_s", "10 km"),
                       ("best_21k_s", "Media maratón"), ("best_42k_s", "Maratón")):
        s = runs.dropna(subset=[col]) if col in runs else pd.DataFrame()
        if not s.empty:
            b = s.loc[s[col].idxmin()]
            out.append({"group": "Carrera", "label": f"Mejor {label}", "value": float(b[col]), "kind": "time",
                        "date": b["date"].strftime("%Y-%m-%d"), "activityId": int(b["activity_id"])})
    if not runs.empty:
        b = runs.loc[runs["distance_km"].idxmax()]
        out.append({"group": "Carrera", "label": "Carrera más larga", "value": _f(b["distance_km"], 2), "kind": "km",
                    "date": b["date"].strftime("%Y-%m-%d"), "activityId": int(b["activity_id"])})
    if "vo2max_fit" in runs and runs["vo2max_fit"].notna().any():  # solo carrera (ver export.py)
        b = runs.loc[runs["vo2max_fit"].idxmax()]
        out.append({"group": "Carrera", "label": "VO2max más alto", "value": _f(b["vo2max_fit"], 1), "kind": "vo2",
                    "date": b["date"].strftime("%Y-%m-%d")})
    out += _sport_records(acts)
    for col, label, kind, fn in (("steps", "Día con más pasos", "steps", "idxmax"),
                                 ("score", "Mejor nota de sueño", "score", "idxmax"),
                                 ("rhr", "Pulso en reposo más bajo", "bpm", "idxmin"),
                                 ("hrv", "HRV más alta", "ms", "idxmax")):
        if col in day and day[col].notna().any():
            idx = getattr(day[col], fn)()
            out.append({"group": "Salud", "label": label, "value": _f(day.at[idx, col], 0), "kind": kind,
                        "date": idx.strftime("%Y-%m-%d")})
    return out


# ======================================================================== gimnasio
# Categorías de ejercicio del estándar FIT (exercise_category) → nombre en castellano.
EXERCISES = {
    0: "Press de banca", 1: "Gemelos", 2: "Cardio", 3: "Acarreos", 4: "Leñador", 5: "Core", 6: "Abdominales",
    7: "Curl de bíceps", 8: "Peso muerto", 9: "Aperturas", 10: "Puente de glúteo", 11: "Estabilidad de cadera",
    12: "Swing", 13: "Hiperextensiones", 14: "Elevaciones laterales", 15: "Curl femoral", 16: "Elevación de piernas",
    17: "Zancadas", 18: "Halterofilia", 19: "Plancha", 20: "Pliometría", 21: "Dominadas", 22: "Flexiones",
    23: "Remo", 24: "Press de hombro", 25: "Estabilidad de hombro", 26: "Encogimientos", 27: "Sit-ups",
    28: "Sentadilla", 29: "Cuerpo completo", 30: "Extensión de tríceps", 31: "Calentamiento", 32: "Carrera",
}


def parse_sets(path: Path) -> list[dict]:
    """Series activas registradas por el reloj: ejercicio, repeticiones, peso (kg) y duración."""
    out = []
    with fitdecode.FitReader(path, check_crc=fitdecode.CrcCheck.DISABLED) as r:
        for fr in r:
            if not isinstance(fr, fitdecode.FitDataMessage) or fr.name != "set":
                continue
            v = {f.name: f.value for f in fr.fields}
            if v.get("set_type") != "active":
                continue
            reps, dur = v.get("repetitions") or 0, v.get("duration") or 0
            if reps <= 0 or dur > 600:  # sin repeticiones o "serie" que es la sesión entera
                continue
            cats = v.get("category") or ()
            cats = cats if isinstance(cats, (tuple, list)) else (cats,)
            cat = next((c for c in cats if isinstance(c, int) and c < 65534), None)
            names = v.get("category_subtype") if v.get("category_subtype") is not None else v.get("exercise_name")
            names = names if isinstance(names, (tuple, list)) else (names,)
            idx = next((x for x in names if isinstance(x, int) and x < 65534), None)
            name = _FIT_NAMES.get((cat, idx))
            out.append({"ex": EXERCISES.get(cat, "Otro ejercicio"), **({"name": name} if name else {}), "reps": int(reps),
                        "kg": _f(v.get("weight"), 1), "dur": _f(dur, 0)})
    return out


_EX_FILE = json.loads((Path(__file__).parent / "garmin_exercises.json").read_text())
_CATEGORY_IDS = {k: v["id"] for k, v in _EX_FILE.items()}
# Nombre concreto de cada ejercicio en castellano ("Peso muerto con mancuernas"): {CATEGORIA: {SUB_CATEGORIA: nombre}}.
try:
    _NAMES_ES = json.loads((Path(__file__).parent / "garmin_exercise_names_es.json").read_text())
except OSError:
    _NAMES_ES = {}


def _snake(camel: str) -> str:
    return re.sub(r"(?<=[a-z])(?=[A-Z0-9])|(?<=[0-9])(?=[A-Za-z])|(?<=[A-Z])(?=[A-Z][a-z])", "_", camel).upper()


# Para el FIT: (id de categoría, índice del ejercicio) → nombre en castellano.
_FIT_NAMES = {(v["id"], idx): _NAMES_ES.get(_snake(cat), {}).get(_snake(name))
              for cat, v in _EX_FILE.items() for name, idx in v["names"].items()}


def sets_from_summary(a: dict) -> list[dict]:
    """Series según el resumen de la actividad en Garmin Connect (`summarizedExerciseSets`).
    Ahí entran los cambios hechos a mano en la app (pesos, reps) que NO se reescriben en el FIT del reloj.
    Solo hay totales por ejercicio: las repeticiones se reparten en series iguales y el peso es el medio
    (volumen / reps); si no todas las series pesaron igual, `kgMax` lleva la más pesada. Los ejercicios por tiempo
    (planchas) salen con `reps` 0 y la duración de cada serie en `dur` (s)."""
    out = []
    for e in a.get("summarizedExerciseSets") or []:
        cat_s, sub_s = str(e.get("category") or ""), str(e.get("subCategory") or "")
        parts = cat_s.lower().split("_")
        key = parts[0] + "".join(w.title() for w in parts[1:])
        n, reps = int(e.get("sets") or 0), int(e.get("reps") or 0)
        secs = (e.get("duration") or 0) / 1000
        if n <= 0 or key not in _CATEGORY_IDS or (reps <= 0 and secs <= 0):
            continue
        ex = EXERCISES.get(_CATEGORY_IDS[key], "Otro ejercicio")
        base = {"ex": ex, "name": _NAMES_ES.get(cat_s, {}).get(sub_s) or ex}
        if reps <= 0:  # por tiempo
            out += [{**base, "reps": 0, "kg": None, "dur": _f(secs / n, 0)} for _ in range(n)]
            continue
        kg = _f(e["volume"] / reps / 1000, 1) if e.get("volume") else None
        top = _f((e.get("maxWeight") or 0) / 1000, 1)
        extra = {"kgMax": top} if kg and top and top - kg > 0.5 else {}
        for i in range(n):
            out.append({**base, "reps": reps // n + (1 if i < reps % n else 0), "kg": kg, "dur": 0.0, **extra})
    return out


def _totals(sets: list[dict]) -> dict:
    t: dict = {}
    for x in sets:
        if not x["reps"]:
            continue
        n, r, m = t.get(x["ex"], (0, 0, 0.0))
        t[x["ex"]] = (n + 1, r + x["reps"], max(m, x.get("kgMax") or x["kg"] or 0))
    return t


def best_sets(fit_sets: list[dict], a: dict) -> list[dict]:
    """Series del FIT (una a una) salvo que el resumen de Garmin Connect tenga otros totales: entonces
    se editó después en la app y manda el resumen. Los ejercicios por tiempo siempre salen del resumen."""
    summ = sets_from_summary(a)
    if not summ:
        return fit_sets
    f, g = _totals(fit_sets), _totals(summ)
    same = f.keys() == g.keys() and all(f[k][:2] == g[k][:2] and abs(f[k][2] - g[k][2]) < 0.6 for k in f)
    if not same:
        return summ
    timed = [x for x in summ if not x["reps"]]
    return fit_sets + timed if timed else fit_sets


def parse_new_strength(store) -> int:
    """Lee las series de las sesiones de fuerza aún no procesadas (si su FIT está disponible)."""
    if not FIT_DIR.exists() or not any(FIT_DIR.glob("*.fit")):
        return 0
    done = store.keys("strength_sets")
    n = 0
    for key, a in store.items("activity"):
        if key in done or (a.get("activityType") or {}).get("typeKey") != "strength_training":
            continue
        fit = FIT_DIR / f"{key}.fit"
        if not fit.exists():
            continue
        try:
            store.put("strength_sets", key, best_sets(parse_sets(fit), a))
            n += 1
        except Exception as e:  # FIT corrupto
            log.warning("Series de %s: %s", key, e)
    store.commit()
    return n


def strength_summary(sets_by_act: dict[str, list], acts: pd.DataFrame) -> dict:
    """Resumen para el coach: últimas sesiones y progresión por ejercicio (mejor serie)."""
    rows = []
    for a in acts[acts["type"] == "strength_training"].sort_values("start").itertuples():
        sets = sets_by_act.get(str(a.activity_id)) or []
        by_ex: dict[str, list] = {}
        for s in sets:
            by_ex.setdefault(s["ex"], []).append(s)
        rows.append({"fecha": a.start.strftime("%Y-%m-%d"), "min": _f(a.duration_min, 0),
                     "ejercicios": {ex: [f"{s['reps']}x{s['kg']}kg" if s.get("kg") else f"{s['reps']} reps" if s["reps"] else f"{int(s.get('dur') or 0)} s" for s in ss]
                                    for ex, ss in by_ex.items()}})
    progress: dict[str, list] = {}
    for r in rows:
        for ex, ss in r["ejercicios"].items():
            progress.setdefault(ex, []).append({"fecha": r["fecha"], "series": ss})
    return {"ultimas_sesiones": rows[-6:], "por_ejercicio": {k: v[-4:] for k, v in progress.items()},
            "nota": "Si no hay kg, el reloj no registró el peso de esa serie (solo repeticiones)."}


# ======================================================================== triatlones y duatlones
LEG = {"swimming": "swim", "cycling": "bike", "running": "run", "transition": "transition"}


def parse_legs(path: Path) -> list[dict]:
    """Tramos de una actividad multideporte: el FIT trae una sesión por tramo (natación, T1, bici, T2, carrera).
    Los segundos con el reloj parado entre dos tramos se suman a la transición: en carrera el crono no para."""
    ses = []
    with fitdecode.FitReader(path, check_crc=fitdecode.CrcCheck.DISABLED) as r:
        for fr in r:
            if isinstance(fr, fitdecode.FitDataMessage) and fr.name == "session":
                v = {f.name: f.value for f in fr.fields}
                if v.get("start_time") and v.get("total_timer_time"):
                    ses.append(v)
    ses.sort(key=lambda v: v["start_time"])
    legs: list[dict] = []
    for i, v in enumerate(ses):
        leg = LEG.get(str(v.get("sport")), "other")
        secs, km = float(v["total_timer_time"]), (v.get("total_distance") or 0) / 1000
        gap = 0.0
        if i + 1 < len(ses):
            gap = (ses[i + 1]["start_time"] - v["start_time"]).total_seconds() - secs
        x = {"leg": leg, "s": round(secs), "km": _f(km, 3) if leg != "transition" and km else None,
             "hr": _f(v.get("avg_heart_rate") or None, 0), "hrMax": _f(v.get("max_heart_rate") or None, 0)}
        if gap > 5:
            if leg == "transition":
                x["s"] = round(secs + gap)
            elif LEG.get(str(ses[i + 1].get("sport"))) == "transition":
                ses[i + 1]["total_timer_time"] = float(ses[i + 1]["total_timer_time"]) + gap
                ses[i + 1]["start_time"] = ses[i + 1]["start_time"] - pd.Timedelta(seconds=gap)
            else:  # sin transición marcada: se añade como tal
                legs.append({k: y for k, y in x.items() if y is not None})
                x = {"leg": "transition", "s": round(gap)}
        legs.append({k: y for k, y in x.items() if y is not None})
    return legs


def parse_new_multisport(store) -> int:
    """Lee los tramos de los triatlones aún no procesados (si su FIT está disponible)."""
    done, n = store.keys("multisport"), 0
    for key, a in store.items("activity"):
        if key in done or (a.get("activityType") or {}).get("typeKey") not in ("multi_sport", "triathlon", "duathlon"):
            continue
        fit = FIT_DIR / f"{key}.fit"
        if not fit.exists():
            continue
        try:
            store.put("multisport", key, parse_legs(fit))
            n += 1
        except Exception as e:  # FIT corrupto
            log.warning("Tramos de %s: %s", key, e)
    if n:
        store.commit()
    return n


# ======================================================================== detalle de actividad
DETAIL_VERSION = "4"
SEMI = 180 / 2 ** 31


def _parse_detail(path: Path) -> tuple[pd.DataFrame, list[dict]]:
    rows, laps = [], []
    with fitdecode.FitReader(path, check_crc=fitdecode.CrcCheck.DISABLED) as r:
        for fr in r:
            if not isinstance(fr, fitdecode.FitDataMessage):
                continue
            if fr.name == "record":
                v = {f.name: f.value for f in fr.fields}
                if v.get("timestamp") is None:
                    continue
                lat, lon = v.get("position_lat"), v.get("position_long")
                cad = v.get("cadence")
                if cad is not None and v.get("fractional_cadence"):
                    cad = cad + v["fractional_cadence"]
                rows.append({
                    "ts": v["timestamp"], "hr": v.get("heart_rate") or None,
                    "speed": v.get("enhanced_speed") if v.get("enhanced_speed") is not None else v.get("speed"),
                    "dist": v.get("distance"), "alt": v.get("enhanced_altitude") if v.get("enhanced_altitude") is not None else v.get("altitude"),
                    "cad": cad, "power": v.get("power"),
                    "lat": lat * SEMI if isinstance(lat, int) else None, "lon": lon * SEMI if isinstance(lon, int) else None,
                })
            elif fr.name == "lap":
                v = {f.name: f.value for f in fr.fields}
                laps.append({"time": _f(v.get("total_timer_time"), 0), "dist": _f(v.get("total_distance"), 0),
                             "hr": _f(v.get("avg_heart_rate") or None, 0),
                             "power": _f(v.get("avg_power"), 0), "stroke": v.get("swim_stroke") if isinstance(v.get("swim_stroke"), str) else None,
                             "speed": _f(v.get("enhanced_avg_speed") or v.get("avg_speed"), 3),
                             "ascent": _f(v.get("total_ascent"), 0)})
    df = pd.DataFrame(rows)
    if not df.empty:
        df["ts"] = pd.to_datetime(df["ts"], utc=True)
        df = df.sort_values("ts").reset_index(drop=True)
        df["t"] = (df["ts"] - df["ts"].iloc[0]).dt.total_seconds()
        alt = df["alt"].dropna().astype(float)
        # Altímetro averiado: altitudes imposibles o saltos de más de 25 m de una muestra a la siguiente, muchas veces
        if len(alt) and (alt.min() < -430 or alt.max() > 6500 or (alt.diff().abs() > 25).sum() > 5):
            df["alt"] = None
    return df, laps


def _splits(df: pd.DataFrame, step: int = 1) -> list[dict]:
    """Parciales cada `step` km (1 corriendo o andando, 5 en bici)."""
    if df.empty or df["dist"].isna().all() or df["dist"].max() < 900 * step:
        return []
    out, k, start = [], 1, 0
    d = df.dropna(subset=["dist"]).reset_index(drop=True)
    for i in range(len(d)):
        if d.at[i, "dist"] >= k * step * 1000 or i == len(d) - 1:
            seg = d.iloc[start:i + 1]
            secs = seg["t"].iloc[-1] - seg["t"].iloc[0]
            km = (seg["dist"].iloc[-1] - seg["dist"].iloc[0]) / 1000
            if km < 0.2 * step:
                break
            alt = seg["alt"].dropna()
            out.append({"km": k * step if km > 0.95 * step else round((k - 1) * step + km, 2), "time": _f(secs, 0),
                        "pace": _f(secs / 60 / km, 3), "hr": _f(seg["hr"].mean(), 0),
                        "elev": _f(alt.iloc[-1] - alt.iloc[0], 0) if len(alt) > 1 else None,
                        **({"w": _f(seg["power"].mean(), 0)} if "power" in seg and seg["power"].notna().any() else {})})
            start, k = i, k + 1
    return out


def _downsample(df: pd.DataFrame, n: int) -> pd.DataFrame:
    step = max(1, math.ceil(len(df) / n))
    return df.iloc[::step]


def write_activity_details(am: pd.DataFrame, site_dir: Path, zones: list | None) -> int:
    """Un archivo site/acts/<id>.js por actividad (se carga bajo demanda con <script>)."""
    out_dir = site_dir / "acts"
    out_dir.mkdir(parents=True, exist_ok=True)
    # En AWS los detalles ya publicados están en S3: el handler deja aquí su lista para no rehacerlos.
    index = out_dir / "_published.txt"
    published = set(index.read_text().split()) if index.exists() else set()
    written = 0
    for a in am.itertuples():
        fit = FIT_DIR / f"{a.activity_id}.fit"
        dst = out_dir / f"{a.activity_id}.js"
        if not fit.exists() or str(a.activity_id) in published:
            continue
        if dst.exists():
            with dst.open() as f:
                if f.readline().strip() == f"// v{DETAIL_VERSION}":
                    continue
        try:
            df, laps = _parse_detail(fit)
        except Exception as e:  # FIT corrupto
            log.warning("Detalle %s: %s", a.activity_id, e)
            continue
        series, track = [], []
        if not df.empty:
            s = _downsample(df, 900)
            for r in s.itertuples():
                pace = 60 / (r.speed * 3.6) if r.speed and r.speed > 0.8 else None  # min/km
                series.append([_f(r.t, 0), _f(r.hr, 0), _f(pace, 2), _f(r.alt, 1),
                               _f(r.dist / 1000 if r.dist is not None else None, 3),
                               _f(r.cad * 2 if r.cad is not None and a.group in ("Correr", "Cinta") else r.cad, 0)]
                              + ([_f(r.power, 0)] if a.group == "Bici" else []))
            g = df.dropna(subset=["lat", "lon"])
            g = g[(g["lat"].abs() > 0.0001) | (g["lon"].abs() > 0.0001)]
            if len(g) > 10:
                track = [[round(x, 5), round(y, 5)] for x, y in _downsample(g, 700)[["lat", "lon"]].itertuples(index=False)]
        detail = {
            "id": int(a.activity_id), "series": series, "cols": ["t", "hr", "pace", "alt", "km", "cad"] + (["w"] if a.group == "Bici" else []),
            "track": track, "splits": _splits(df, 5 if a.group == "Bici" else 1) if a.group not in ("Natación", "Triatlón") else [], "laps": laps if len(laps) > 1 else [],
            "zones": [_f(getattr(a, f"z{i}_min"), 1) or 0 for i in range(1, 6)], "zoneFloors": zones,
            "elevGain": _f(a.elev_gain, 0), "minHr": _f(a.min_hr, 0), "recoveryHr": _f(a.recovery_hr, 0),
            "stride": _f(a.stride_m, 2), "gct": _f(a.gct_ms, 0), "vertOsc": _f(a.vert_osc_cm, 1),
            "power": _f(a.avg_power, 0), "location": a.location if isinstance(a.location, str) else None,
            "teLabel": a.te_label if isinstance(a.te_label, str) else None,
        }
        dst.write_text(f"// v{DETAIL_VERSION}\nwindow.__ACTS__=window.__ACTS__||{{}};window.__ACTS__[{int(a.activity_id)}]="
                       + json.dumps(detail, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
        written += 1
    return written
