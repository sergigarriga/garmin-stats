"""La librería de IA no se carga hasta que se usa (si no, cada arranque de la API tardaba segundos)."""
import subprocess
import sys

import pytest

from garmin_stats.lazy import lazy_import


def _run(code):
    return subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True).stdout.split()


def test_modules_do_not_load_the_ai_library():
    out = _run("import sys\nfrom garmin_stats import ai, brief, coach, food, server, shopping\n"
               "print('anthropic.types' in sys.modules)\nai.anthropic.APIStatusError\nprint('anthropic.types' in sys.modules)\n"
               "import anthropic\nprint(all(m.anthropic is anthropic for m in (ai, brief, coach, food, server, shopping)))")
    assert out == ["False", "True", "True"]


def test_lazy_import_missing():
    with pytest.raises(ModuleNotFoundError):
        lazy_import("no_existe_esta_libreria")
