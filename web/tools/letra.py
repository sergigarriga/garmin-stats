"""Recorta la letra de la app (Google Sans Flex, licencia OFL): pesos 400-500, un archivo básico con lo que usa la app en castellano y
catalán, y otro con el resto de signos latinos, que el navegador solo baja si aparece alguno.

    cd web && uv run --with fonttools --with brotli python tools/letra.py

Escribe src/fonts/*.woff2 (el básico, también en public/fonts para la portada y la página de entrar) e imprime el `unicode-range` de cada uno, que va en index.html.
"""
import io
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SRC = "node_modules/@fontsource-variable/google-sans-flex/files/google-sans-flex-latin-wght-normal.woff2"
# U+200B: el espacio invisible que MUI pone en sus campos; sin él bajaría el segundo archivo solo por eso.
BASIC = {*range(0x20, 0x7F), *map(ord, "¡¿·ªº«»°²³×±–—‘’“”…•€−½›ÁÉÍÓÚÜÑÇÀÈÒÏáéíóúüñçàèòï\u00a0\u200b")}
FEATURES = ["kern", "mark", "mkmk", "ccmp", "locl", "liga", "calt", "tnum", "pnum", "lnum"]


def ranges(codes) -> str:
    out, codes = [], sorted(codes)
    start = prev = codes[0]
    for c in [*codes[1:], None]:
        if c != prev + 1:
            out.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
            start = c
        prev = c
    return ", ".join(out)


have = set(TTFont(SRC).getBestCmap()) - {0x0D}
whole = io.BytesIO()
font = instancer.instantiateVariableFont(TTFont(SRC), {"wght": (400, 500)})
font.flavor = None
font.save(whole)
for name, codes in (("basica", BASIC & have), ("resto", have - BASIC)):
    whole.seek(0)
    f, opts = TTFont(whole), subset.Options()
    opts.layout_features = FEATURES
    s = subset.Subsetter(opts)
    s.populate(unicodes=codes)
    s.subset(f)
    f.flavor = "woff2"
    out = Path(f"src/fonts/google-sans-flex-{name}.woff2")
    f.save(out)
    if name == "basica":
        Path("public/fonts/google-sans-flex-latin.woff2").write_bytes(out.read_bytes())
    print(name, out.stat().st_size, ranges(codes))
