"""El aviso de la mañana: el título nunca es «Runch» (el iPhone ya añade «from Runch» debajo)."""
import ast
import json
from datetime import date
from pathlib import Path
from types import SimpleNamespace

import pytest

from garmin_stats import users

SRC = Path(__file__).resolve().parents[1] / "infra/lambda/sync/notify.py"
TODAY = date.today().isoformat()
READY = {"date": TODAY, "score": 78, "label": "Alta", "message": "Día para apretar."}
SESSION = {"title": "Rodaje suave", "distance_km": 8.0}


class NoSuchKey(Exception):
    pass


def _message(data, name="Ana López"):
    """Ejecuta solo `message`, sin importar el módulo (pide AWS y pywebpush)."""
    def get_object(**_):
        if data is None:
            raise NoSuchKey
        body = "window.__GARMIN__=" + json.dumps(data, ensure_ascii=False) + ";\n"
        return {"Body": SimpleNamespace(read=lambda: body.encode())}

    fn = next(n for n in ast.parse(SRC.read_text(encoding="utf-8")).body if isinstance(n, ast.FunctionDef) and n.name == "message")
    env = {"json": json, "date": date, "users": users, "BUCKET": "b",
           "s3": SimpleNamespace(get_object=get_object, exceptions=SimpleNamespace(NoSuchKey=NoSuchKey))}
    exec(compile(ast.Module([fn], []), str(SRC), "exec"), env)  # noqa: S102 - código propio del repositorio
    return env["message"]("u1", name)


@pytest.mark.parametrize("data, title, body", [
    ({"readiness": READY, "coach": {"today": {"session": SESSION, "tip": "Sal sin mirar el ritmo."}}},
     "Preparación 78 · Alta", "Hoy: Rodaje suave · 8 km\nSal sin mirar el ritmo."),
    ({"readiness": READY}, "Preparación 78 · Alta", "Día para apretar."),
    # La preparación es de otro día (el reloj aún no ha subido la noche): manda la sesión
    ({"readiness": {**READY, "date": "2026-01-01"}, "coach": {"today": {"session": SESSION}}},
     "Hoy: Rodaje suave · 8 km", "Toca para ver cómo vas hoy."),
    ({"readiness": None, "coach": None}, "Buenos días, Ana", "Toca para ver cómo vas hoy."),
    (None, "Buenos días, Ana", "Toca para ver cómo vas hoy."),
])
def test_message(data, title, body):
    m = _message(data)
    assert (m["title"], m["body"], m["url"]) == (title, body, "/#hoy")


def test_without_name():
    assert _message(None, name=" ")["title"] == "Buenos días"


def test_app_name_is_never_the_title():
    for path in ("infra/lambda/sync/notify.py", "infra/lambda/api/handler.py", "web/public/sw.js"):
        text = (SRC.parents[3] / path).read_text(encoding="utf-8")
        assert '"title": "Runch' not in text and "title: 'Runch" not in text and "|| 'Runch'" not in text, path
