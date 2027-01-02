import pytest

from garmin_stats import checkin


@pytest.fixture(autouse=True)
def _checkins_in_tmp(tmp_path, monkeypatch):
    """Las preguntas del coach se guardan al pedir el resumen: que ninguna prueba escriba en la carpeta data/ de verdad."""
    monkeypatch.setattr(checkin, "PATH", tmp_path / "checkins.json")
