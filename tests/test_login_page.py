"""La página «Entrar»: la normal se puede indexar; las que llevan un mensaje, no."""
import ast
import html
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "infra/lambda/auth/handler.py"


def _landing(**kw):
    """Ejecuta solo `landing`, sin importar el módulo (pide AWS)."""
    fn = next(n for n in ast.parse(SRC.read_text(encoding="utf-8")).body if isinstance(n, ast.FunctionDef) and n.name == "landing")
    env = {"html": html, "CSS": "", "BG": "", "LOGO": "", "G_LOGO": "", "_resp": lambda status, body: body}
    exec(compile(ast.Module([fn], []), str(SRC), "exec"), env)  # noqa: S102 - código propio del repositorio
    return env["landing"](**kw)


def test_login_page_is_indexable():
    page = _landing(base="https://ejemplo.test")
    assert 'content="index,follow"' in page and '<link rel="canonical" href="https://ejemplo.test/auth/login">' in page


def test_messages_are_not():
    for page in (_landing(message="Has cerrado la sesión."), _landing(message="Error", base="https://ejemplo.test")):
        assert 'content="noindex,follow"' in page and "canonical" not in page
