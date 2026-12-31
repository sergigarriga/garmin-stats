"""Las respuestas de la API y del login van comprimidas (CloudFront no comprime lo que no guarda en caché)."""
import ast
import base64
import gzip
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def _gz_of(path):
    """Solo la función `_gz` del handler, sin importar el módulo entero (pide AWS)."""
    tree = ast.parse((ROOT / path).read_text(encoding="utf-8"))
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "_gz")
    env = {"base64": base64, "gzip": gzip}
    exec(compile(ast.Module([fn], []), path, "exec"), env)  # noqa: S102 - código propio del repositorio
    return env["_gz"]


@pytest.mark.parametrize("path", ["infra/lambda/api/handler.py", "infra/lambda/auth/handler.py"])
def test_gz(path):
    gz = _gz_of(path)
    ok = {"headers": {"Accept-Encoding": "gzip, deflate, br"}}
    body = json.dumps({"texto": "Menú y compra, día a día. " * 200}, ensure_ascii=False)
    r = {"statusCode": 200, "headers": {"content-type": "application/json", "cache-control": "no-store"}, "cookies": ["a=1"], "body": body}
    z = gz(ok, r)
    assert z["isBase64Encoded"] and z["headers"]["content-encoding"] == "gzip"
    assert z["headers"]["cache-control"] == "no-store" and z["cookies"] == ["a=1"]
    assert gzip.decompress(base64.b64decode(z["body"])).decode() == body
    assert len(z["body"]) < len(body) / 5
    # Se queda igual: navegador sin gzip, respuesta pequeña, ya codificada, sin cuerpo o que no es HTTP (tareas internas)
    assert gz({"headers": {}}, r) is r and gz({}, r) is r
    for same in ({**r, "body": "{}"}, {**r, "isBase64Encoded": True}, {"statusCode": 302, "headers": {}}, {"ok": True}, None):
        assert gz(ok, same) is same
