"""Importar una librería pesada solo cuando se usa de verdad."""
from __future__ import annotations

import importlib.util
import sys
from types import ModuleType


def lazy_import(name: str) -> ModuleType:
    """Como `import name`, pero el módulo se ejecuta la primera vez que se le pide algo.

    La librería `anthropic` tarda segundos en cargar en una Lambda recién arrancada, y casi ninguna petición (ver el plan, la
    comida, la compra) la necesita: con un `import` normal lo pagaban todas.
    """
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.find_spec(name)
    if spec is None or spec.loader is None:
        raise ModuleNotFoundError(f"No module named {name!r}", name=name)
    spec.loader = importlib.util.LazyLoader(spec.loader)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module
