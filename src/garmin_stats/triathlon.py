"""Ciclismo y triatlón a partir de data.js (Python puro, sin pandas: también corre en la Lambda de la API).

- Bici: FTP (test > el mayor entre el del reloj y tus mejores esfuerzos), 7 zonas de potencia (Coggan), curva de
  potencia, semanas y sesiones con velocidad, vatios, IF y TSS.
- Triatlón: reparto y forma por disciplina, transiciones bici→carrera, carreras tramo a tramo y tiempo previsto en
  sprint, olímpico, media y larga distancia, ajustado con lo que has hecho en tus propias carreras.
- Carga sin pulso: los vatios (o el ritmo) se pasan al pulso que tendrías con ese esfuerzo, y de ahí a TRIMP, para
  que una hora de rodillo cuente en la misma escala que una hora corriendo.
"""

from __future__ import annotations

import math
import statistics
from datetime import date, datetime, timedelta

SWIM, BIKE, RUNS = "Natación", "Bici", ("Correr", "Cinta")
TRI = "Triatlón"
INDOOR_BIKE = ("indoor_cycling", "virtual_ride")
CURVE = ((5, "5 s"), (60, "1 min"), (300, "5 min"), (1200, "20 min"), (3600, "1 h"))

# ======================================================================== carga sin pulso
HRR_AT_THRESHOLD = 0.85  # fracción de la reserva de pulso en el umbral (media de la población)


def trimp_per_min(hrr: float) -> float:
    """TRIMP de Banister por minuto a una fracción de la reserva de pulso (0-1)."""
    x = min(1.0, max(0.0, hrr))
    return x * 0.64 * math.exp(1.92 * x)


def hrr_from_trimp(per_min: float) -> float:
    """Inversa de `trimp_per_min`: qué fracción de la reserva de pulso da ese TRIMP por minuto."""
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if trimp_per_min(mid) < per_min:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


# ======================================================================== potencia
def bad_power_ids(rides: list[dict]) -> set:
    """Sesiones con vatios imposibles para ti (otra persona en la bici, sensor sin calibrar): no cuentan.
    `rides`: [{"id", "min", "np", "p20"}]. Se comparan con tu propio historial."""
    ref = sorted(v for r in rides if (r.get("min") or 0) >= 10 and (v := r.get("p20") or r.get("np")))
    if len(ref) >= 8:
        limit = 1.5 * ref[int(0.9 * (len(ref) - 1))]
    else:
        limit = 420.0
    return {r["id"] for r in rides if max(r.get("p20") or 0, r.get("np") or 0) > limit}


# (zona, nombre, desde, hasta, para qué), en parte del FTP (Coggan)
POWER_ZONES = [(1, "Recuperación", 0.0, 0.55, "Soltar piernas"), (2, "Resistencia", 0.56, 0.75, "Fondo, horas largas"),
               (3, "Tempo", 0.76, 0.90, "Ritmo de media y larga distancia"), (4, "Umbral", 0.91, 1.05, "Bloques de 10-20 min"),
               (5, "VO2max", 1.06, 1.20, "Series de 3-5 min"), (6, "Anaeróbica", 1.21, 1.50, "Repeticiones de 30 s a 2 min"),
               (7, "Sprint", 1.51, None, "Esfuerzos de pocos segundos")]


def power_zones(ftp: float) -> list[dict]:
    out, lo = [], 0
    for z, n, _, b, use in POWER_ZONES:  # cada zona empieza justo donde acaba la anterior (sin huecos de 1 W al redondear)
        hi = round(ftp * b) if b else None
        out.append({"zone": z, "name": n, "lo": lo, "hi": hi, "use": use})
        lo = (hi or 0) + 1
    return out


def _rides(data: dict) -> list[dict]:
    return [a for a in data.get("activities") or [] if a.get("group") == BIKE]


def _pw(a: dict, s: int) -> float | None:
    return (a.get("pw") or {}).get(str(s))


def bad_rides(data: dict) -> set:
    return bad_power_ids([{"id": a["id"], "min": a.get("min"), "np": a.get("np"), "p20": _pw(a, 1200)} for a in _rides(data)])


def _iso(d: date) -> str:
    return d.isoformat()


def weight_kg(data: dict, today: date) -> float | None:
    """Último peso apuntado, si tiene menos de un año."""
    lim = _iso(today - timedelta(days=365))
    return next((w["kg"] for w in reversed(data.get("weights") or []) if w.get("kg") and w["d"] >= lim), None)


def ftp_block(data: dict, settings: dict, today: date | None = None) -> dict | None:
    """Tu FTP y de dónde sale. El test manda. Sin test, el mayor entre el del reloj y lo que has demostrado: un
    esfuerzo real nunca puede estar por encima del FTP, pero sí por debajo si no has ido a tope."""
    today = today or date.today()
    test = settings.get("bike_test") or {}
    src = []
    if test.get("ftp_w"):
        lab = f"Tu test de 20 min: {test['p20_w']} W" if test.get("p20_w") else "FTP que has puesto"
        src.append({"kind": "test", "w": round(test["ftp_w"]), "label": lab, "date": test.get("date")})
    auto = []
    watch = data.get("watchFtp") or {}
    if watch.get("w") and watch.get("date", "") >= _iso(today - timedelta(days=365)):
        auto.append({"kind": "watch", "w": round(watch["w"]), "label": "FTP de tu cuenta de Garmin", "date": watch["date"],
                     "since": watch.get("since")})
    bad = bad_rides(data)
    lim = _iso(today - timedelta(days=180))
    best = None
    for a in _rides(data):
        if a["start"][:10] < lim or a["id"] in bad:
            continue
        for s, f, lab in ((1200, 0.95, "20 min"), (3600, 1.0, "1 h")):
            w = _pw(a, s)
            if w and (best is None or w * f > best["raw"]):
                best = {"kind": "effort", "raw": w * f, "w": round(w * f), "date": a["start"][:10], "id": a["id"],
                        "label": f"Tu mejor {lab} de los últimos 6 meses ({round(w)} W)"}
    if best:
        best.pop("raw")
        auto.append(best)
    auto.sort(key=lambda x: -x["w"])
    src += auto
    if not src:
        return None
    top = src[0]
    old = bool(top["kind"] == "test" and top.get("date") and top["date"] < _iso(today - timedelta(days=120)))
    if top["kind"] == "watch" and top.get("since"):
        old = top["since"] < _iso(today - timedelta(days=365))  # el reloj lleva más de un año sin moverlo
    return {"w": top["w"], "source": top["kind"], "label": top["label"], "date": top.get("date"), "since": top.get("since"),
            "stale": old, "others": [{"kind": s["kind"], "w": s["w"], "label": s["label"]} for s in src[1:]]}


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _kmh(a: dict) -> float | None:
    """Velocidad media en km/h (tiempo en movimiento)."""
    if a.get("pace"):
        return round(60 / a["pace"], 1)
    if a.get("km") and a.get("min"):
        return round(a["km"] / a["min"] * 60, 1)
    return None


def _weekly(rows: list[dict], weeks: int, today: date) -> list[dict]:
    mon = _monday(today)
    out = {_iso(mon - timedelta(weeks=i)): {"start": _iso(mon - timedelta(weeks=i)), "km": 0.0, "h": 0.0, "sessions": 0}
           for i in range(weeks - 1, -1, -1)}
    for a in rows:
        w = out.get(_iso(_monday(date.fromisoformat(a["start"][:10]))))
        if w:
            w["km"] += a.get("km") or 0
            w["h"] += (a.get("min") or 0) / 60
            w["sessions"] += 1
    return [{**w, "km": round(w["km"], 1), "h": round(w["h"], 2)} for w in out.values()]


def bike_block(data: dict, settings: dict, today: date | None = None, weeks: int = 16) -> dict | None:
    today = today or date.today()
    rides = _rides(data)
    ftp = ftp_block(data, settings, today)
    if not rides and not ftp:
        return None
    bad = bad_rides(data)
    kg = weight_kg(data, today)
    good = [a for a in rides if a["id"] not in bad]
    lim90 = _iso(today - timedelta(days=90))
    curve = []
    for s, lab in CURVE:
        pts = [(w, a) for a in good if (w := _pw(a, s))]
        if not pts:
            continue
        w, a = max(pts, key=lambda x: x[0])
        r90 = [w2 for w2, a2 in pts if a2["start"][:10] >= lim90]
        curve.append({"s": s, "label": lab, "w": round(w), "d": a["start"][:10], "id": a["id"],
                      "w90": round(max(r90)) if r90 else None})
    sess = []
    for a in rides[-40:]:
        np_ = a.get("np") if a["id"] not in bad else None
        row = {"id": a["id"], "d": a["start"][:10], "name": a.get("name"), "km": a.get("km"), "min": a.get("min"), "kmh": _kmh(a),
               "hr": a.get("hr"), "rpm": a.get("rpm"), "np": np_, "w": a.get("w") if a["id"] not in bad else None,
               "trimp": a.get("trimp"), "elev": a.get("elev"), "indoor": a.get("type") in INDOOR_BIKE, "badPower": a["id"] in bad or None}
        if np_ and ftp and a.get("min"):
            f = np_ / ftp["w"]
            row["if"] = round(f, 2)
            row["tss"] = round(f * f * a["min"] / 60 * 100)
        sess.append({k: v for k, v in row.items() if v is not None})
    outdoor = [a for a in good if a.get("type") not in INDOOR_BIKE and not str(a.get("type", "")).startswith("e_bike")
               and (a.get("km") or 0) >= 20 and (v := _kmh(a)) and v < 55]
    fast = max(outdoor, key=lambda a: _kmh(a) or 0) if outdoor else None
    real = [a for a in good if a.get("km") and not str(a.get("type", "")).startswith("e_bike")]
    longest = max(real, key=lambda a: a["km"]) if real else None
    pick = lambda a: a and {"id": a["id"], "d": a["start"][:10], "km": a.get("km"), "min": a.get("min"), "kmh": _kmh(a),  # noqa: E731
                            "indoor": a.get("type") in INDOOR_BIKE}
    r90 = [a for a in rides if a["start"][:10] >= lim90]
    pz = [0.0] * 7  # minutos por zona de potencia, últimos 90 días (con las zonas de ahora no: con las del reloj ese día)
    for a in r90:
        if a.get("pz") and a["id"] not in bad:
            pz = [x + y for x, y in zip(pz, a["pz"])]
    tot = lambda rows: (len(rows), round(sum(a.get("km") or 0 for a in rows), 1), round(sum(a.get("min") or 0 for a in rows) / 60, 1))  # noqa: E731
    n, km, h = tot(rides)
    n9, km9, h9 = tot(r90)
    return {
        "ftp": ftp, "kg": kg, "wkg": round(ftp["w"] / kg, 2) if ftp and kg else None,
        "zones": power_zones(ftp["w"]) if ftp else [], "curve": curve, "weeks": _weekly(rides, weeks, today),
        "sessions": sess, "fastest": pick(fast), "longest": pick(longest), "test": settings.get("bike_test") or None,
        "powerMin90": [round(x) for x in pz] if any(pz) else None, "badPower": len(bad),
        "totals": {"sessions": n, "km": km, "h": h, "sessions90": n9, "km90": km9, "h90": h9},
    }


# ======================================================================== triatlón
# clave: (nombre, natación km, bici km, carrera km, IF en la bici, factor de carrera tras la bici, transiciones s)
DISTANCES = {
    "sprint": ("Triatlón sprint", 0.75, 20.0, 5.0, 0.92, 1.05, 180),
    "olympic": ("Triatlón olímpico", 1.5, 40.0, 10.0, 0.87, 1.06, 240),
    "half": ("Media distancia (70.3)", 1.9, 90.0, 21.0975, 0.78, 1.09, 420),
    "full": ("Larga distancia (Ironman)", 3.8, 180.0, 42.195, 0.70, 1.14, 720),
}
GOAL_KEY = {v[0]: k for k, v in DISTANCES.items()}
# Parte de cada distancia que conviene haber hecho seguida en los últimos 2 meses para llegar con aguante
ENDURANCE = {"sprint": (0.8, 0.8, 0.8), "olympic": (0.8, 0.8, 0.8), "half": (0.8, 0.7, 0.75), "full": (0.8, 0.65, 0.65)}


def _interp(x: float, pts: list[tuple[float, float]]) -> float:
    """Interpolación lineal en log(x) entre puntos ordenados; fuera del rango, el extremo."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (math.log(x / x0) / math.log(x1 / x0))
    return pts[-1][1]


def swim_seconds(css: float, km: float) -> float:
    """Segundos para `km` en aguas abiertas. El ritmo cae un poco con la distancia respecto al CSS."""
    f = _interp(km, [(0.4, 0.97), (0.75, 1.0), (1.5, 1.025), (1.9, 1.035), (3.8, 1.07)])
    return css * f * km * 10


def bike_speed(watts: float, kg: float) -> float:
    """km/h en llano y sin viento con esos vatios (posición de triatlón, asfalto normal, bici y ropa 9,5 kg)."""
    m, cda, crr, rho = kg + 9.5, 0.32, 0.005, 1.2
    lo, hi = 1.0, 25.0
    for _ in range(50):
        v = (lo + hi) / 2
        if (0.5 * rho * cda * v ** 3 + crr * m * 9.81 * v) / 0.97 < watts:
            lo = v
        else:
            hi = v
    return (lo + hi) / 2 * 3.6 * 0.96  # curvas, avituallamientos y cambios de ritmo


def _bike_if(km: float) -> float:
    return _interp(km, [(d[2], d[4]) for d in DISTANCES.values()])


def _run_factor(km: float) -> float:
    return _interp(km, [(d[3], d[5]) for d in DISTANCES.values()])


def _ability(data: dict, today: date) -> dict:
    """Con qué se calcula cada disciplina: CSS, FTP + peso (o tu velocidad real en ruta) y VDOT."""
    ftp = ((data.get("bike") or {}).get("ftp") or {}).get("w")
    kg = weight_kg(data, today) or 72.0
    lim = _iso(today - timedelta(days=365))
    road = sorted((_kmh(a) or 0 for a in _rides(data) if a["start"][:10] >= lim and a.get("type") not in INDOOR_BIKE
                   and not str(a.get("type", "")).startswith("e_bike") and (a.get("km") or 0) >= 20 and _kmh(a)), reverse=True)[:3]
    return {"css": (data.get("swim") or {}).get("css"), "ftp": ftp, "kg": kg,
            "road": statistics.median(road) if road else None, "vdot": (data.get("paces") or {}).get("vdot")}


def _leg_seconds(ab: dict, leg: str, km: float) -> float | None:
    from .training import race_time
    if leg == "swim":
        return swim_seconds(ab["css"], km) if ab["css"] else None
    if leg == "bike":
        if ab["ftp"]:
            return km / bike_speed(ab["ftp"] * _bike_if(km), ab["kg"]) * 3600
        if ab["road"]:  # sin vatios: tu velocidad en salidas de más de 20 km, algo más alta en carrera corta
            return km / (ab["road"] * _interp(km, [(20, 1.08), (40, 1.05), (90, 1.0), (180, 0.95)])) * 3600
        return None
    return race_time(ab["vdot"], km * 1000) * _run_factor(km) if ab["vdot"] else None


def calibration(races: list[dict], ab: dict, today: date) -> dict:
    """Cuánto te desvías del modelo en tus carreras de los últimos 18 meses (1 = clavado, 1,05 = un 5 % más lento)."""
    lim = _iso(today - timedelta(days=548))
    lo_hi = {"swim": (0.9, 1.2), "bike": (0.88, 1.25), "run": (0.92, 1.2)}
    min_km = {"swim": 0.5, "bike": 12, "run": 3}
    out = {}
    for leg in ("swim", "bike", "run"):
        r = []
        for race in races:
            if race["d"] < lim:
                continue
            for x in race["legs"]:
                if x["leg"] == leg and (x.get("km") or 0) >= min_km[leg]:
                    p = _leg_seconds(ab, leg, x["km"])
                    if p and 0.75 < x["s"] / p < 1.4:  # fuera de eso: GPS malo, avería, paseo...
                        r.append(x["s"] / p)
        if r:
            lo, hi = lo_hi[leg]
            out[leg] = round(min(hi, max(lo, statistics.median(r))), 3)
    return out


def races_block(data: dict) -> list[dict]:
    """Triatlones y duatlones con sus tramos (los decodifica `multisport.py` del FIT)."""
    out = []
    for a in data.get("activities") or []:
        if a.get("group") != TRI or not a.get("legs"):
            continue
        legs = a["legs"]
        total = sum(x["s"] for x in legs)
        kinds = {x["leg"] for x in legs}
        out.append({"id": a["id"], "d": a["start"][:10], "name": a.get("name"), "total": round(total), "legs": legs,
                    "kind": "Triatlón" if "swim" in kinds else "Duatlón" if {"bike", "run"} <= kinds else "Multideporte",
                    "transitions": sum(x["s"] for x in legs if x["leg"] == "transition")})
    return out[::-1]


def predictions(data: dict, races: list[dict], today: date) -> list[dict]:
    ab = _ability(data, today)
    cal = calibration(races, ab, today)
    lim = _iso(today - timedelta(days=56))
    acts = [a for a in data.get("activities") or [] if a["start"][:10] >= lim]
    longest = {
        "swim": max((a.get("km") or 0 for a in acts if a.get("group") == SWIM), default=0),
        "bike": max((a.get("km") or 0 for a in acts if a.get("group") == BIKE), default=0),
        "run": max((a.get("km") or 0 for a in acts if a.get("group") in RUNS), default=0),
    }
    out = []
    for key, (name, sk, bk, rk, *_, trans) in DISTANCES.items():
        secs = {}
        for leg, km in (("swim", sk), ("bike", bk), ("run", rk)):
            s = _leg_seconds(ab, leg, km)
            if s:
                secs[leg] = s * cal.get(leg, 1.0)
        need = dict(zip(("swim", "bike", "run"), (f * km for f, km in zip(ENDURANCE[key], (sk, bk, rk)))))
        short = [{"leg": leg, "have": round(longest[leg], 1), "need": round(n, 1)} for leg, n in need.items() if longest[leg] < n]
        row = {"key": key, "name": name, "km": {"swim": sk, "bike": bk, "run": round(rk, 1)}, "trans": trans,
               "missing": [x for x in ("swim", "bike", "run") if x not in secs], "short": short}
        if len(secs) == 3:
            total = sum(secs.values()) + trans
            pct = {"sprint": 0.04, "olympic": 0.045, "half": 0.06, "full": 0.08}[key] + (0 if cal else 0.02) + 0.01 * len(short)
            row.update({leg: round(s) for leg, s in secs.items()}, total=round(total), lo=round(total * (1 - pct)), hi=round(total * (1 + pct)))
            if ab["ftp"]:
                row["bikeW"] = round(ab["ftp"] * _bike_if(bk))
        out.append(row)
    return out


def discipline(a: dict) -> str | None:
    g = a.get("group")
    return "swim" if g == SWIM else "bike" if g == BIKE else "run" if g in RUNS else "gym" if g == "Fuerza" else None


def _parts(a: dict) -> list[tuple[str, float, float, float]]:
    """(disciplina, km, minutos, carga) de una actividad; un triatlón se reparte entre sus tramos."""
    d = discipline(a)
    if d:
        return [(d, a.get("km") or 0, a.get("min") or 0, a.get("trimp") or 0)]
    if a.get("group") == TRI and a.get("legs"):
        legs = [x for x in a["legs"] if x["leg"] in ("swim", "bike", "run")]
        tot = sum(x["s"] for x in legs) or 1
        return [(x["leg"], x.get("km") or 0, x["s"] / 60, (a.get("trimp") or 0) * x["s"] / tot) for x in legs]
    return []


def balance(data: dict, today: date, weeks: int = 12) -> dict:
    """Horas, km y carga por disciplina y semana, y la forma (media móvil de 42 días) de cada una."""
    mon = _monday(today)
    keys = ("swim", "bike", "run", "gym")
    wk = {_iso(mon - timedelta(weeks=i)): {"start": _iso(mon - timedelta(weeks=i)), **{k: {"km": 0.0, "h": 0.0, "load": 0.0} for k in keys}}
          for i in range(weeks - 1, -1, -1)}
    first = today - timedelta(days=365)
    daily = {k: {} for k in keys}
    for a in data.get("activities") or []:
        d = a["start"][:10]
        if d < _iso(first):
            continue
        w = wk.get(_iso(_monday(date.fromisoformat(d))))
        for leg, km, mins, load in _parts(a):
            daily[leg][d] = daily[leg].get(d, 0) + load
            if w:
                w[leg]["km"] += km
                w[leg]["h"] += mins / 60
                w[leg]["load"] += load
    ctl = {}
    for k in keys:
        v, hist = 0.0, []
        for i in range(366):
            d = first + timedelta(days=i)
            v += (daily[k].get(_iso(d), 0) - v) / 42
            if (today - d).days % 7 == 0 and (today - d).days <= 7 * 26:
                hist.append(round(v, 1))
        ctl[k] = {"now": round(v, 1), "trend": hist}
    rows = [{**w, **{k: {"km": round(w[k]["km"], 1), "h": round(w[k]["h"], 2), "load": round(w[k]["load"])} for k in keys}} for w in wk.values()]
    last4 = rows[-5:-1]  # 4 semanas completas (la actual está a medias)
    h = {k: sum(w[k]["h"] for w in last4) for k in ("swim", "bike", "run")}
    tot = sum(h.values())
    return {"weeks": rows, "ctl": ctl, "hoursWeek4": round(tot / 4, 1),
            "share4": {k: round(100 * v / tot) for k, v in h.items()} if tot else None}


def bricks(data: dict, today: date, gap_min: int = 60) -> list[dict]:
    """Transiciones: una carrera que empieza menos de una hora después de acabar la bici (últimos 12 meses)."""
    lim = _iso(today - timedelta(days=365))
    acts = [a for a in data.get("activities") or [] if a["start"][:10] >= lim]
    out = []
    for i, a in enumerate(acts):
        if a.get("group") != BIKE or (a.get("min") or 0) < 15:
            continue
        end = datetime.fromisoformat(a["start"]) + timedelta(minutes=a.get("min") or 0)
        for b in acts[i + 1:i + 4]:
            if b.get("group") not in RUNS or (b.get("min") or 0) < 5:
                continue
            gap = (datetime.fromisoformat(b["start"]) - end).total_seconds() / 60
            if -3 <= gap <= gap_min:
                out.append({"d": a["start"][:10], "bikeId": a["id"], "runId": b["id"], "bikeMin": round(a["min"]), "bikeKm": a.get("km"),
                            "runKm": b.get("km"), "runMin": round(b["min"]), "pace": b.get("pace"), "gap": max(0, round(gap))})
                break
    return out[::-1]


def tri_block(data: dict, today: date | None = None) -> dict | None:
    """Todo lo de triatlón. Solo si en el último año has hecho al menos dos de las tres disciplinas, o alguna carrera."""
    today = today or date.today()
    lim = _iso(today - timedelta(days=365))
    n = {"swim": 0, "bike": 0, "run": 0}
    for a in data.get("activities") or []:
        d = discipline(a)
        if d in n and a["start"][:10] >= lim:
            n[d] += 1
    races = races_block(data)
    if sum(v >= 3 for v in n.values()) < 2 and not races:
        return None
    br = bricks(data, today)
    ab = _ability(data, today)
    return {
        "sessions365": n, "balance": balance(data, today), "races": races[:12], "bricks": br[:8], "bricksYear": len(br),
        "predictions": predictions(data, races, today), "calibration": calibration(races, ab, today) or None,
        "basis": {"css": ab["css"], "ftp": ab["ftp"], "vdot": ab["vdot"], "kg": weight_kg(data, today),
                  "roadKmh": ab["road"] if not ab["ftp"] else None},
    }
