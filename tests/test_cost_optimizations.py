"""Pruebas de las optimizaciones de coste y memoria (caché fit_metrics, sync incremental, Store sin escrituras vacías, dispatch)."""

from __future__ import annotations

import hashlib
import importlib.util
import json
import math
import os
import sqlite3
import sys
import time
import types
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from garmin_stats import google_health as GH
from garmin_stats import metrics as M
from garmin_stats import tables as T
from garmin_stats.store import Store
from garmin_stats.sync import Syncer

REPO = Path(__file__).resolve().parents[1]


def _sha(p: Path) -> str:
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def _make_fit_run(aid: int, minutes: int = 50, hr_base: float = 148.0, speed: float = 3.2) -> pd.DataFrame:
    t0 = pd.Timestamp("2026-12-01 08:00:00")
    n = minutes * 60
    ts = [t0 + pd.Timedelta(seconds=i) for i in range(0, n, 5)]
    hr = [hr_base + (i / len(ts)) * 6.0 for i in range(len(ts))]
    return pd.DataFrame({
        "activity_id": aid,
        "ts": ts,
        "hr": hr,
        "speed": [speed] * len(ts),
        "cadence": [85.0] * len(ts),
        "distance": [speed * 5 * i for i in range(len(ts))],
        "altitude": [100.0] * len(ts),
        "power": [250.0] * len(ts),
    })


def _seed_activities(store: Store, n_fit: int = 5) -> None:
    for i in range(1, n_fit + 1):
        aid = 1000 + i
        day = (date(2026, 12, 1) + timedelta(days=i)).isoformat()
        store.put("activity", aid, {
            "activityId": aid,
            "activityName": f"Carrera {i}",
            "activityType": {"typeKey": "running"},
            "startTimeLocal": f"{day} 08:00:00",
            "distance": 10000.0,
            "duration": 3000.0,
            "movingDuration": 3000.0,
            "averageHR": 150 + i,
            "maxHR": 175,
            "averageSpeed": 3.2,
        })
        rec = _make_fit_run(aid, minutes=50, hr_base=145.0 + i, speed=3.1 + 0.05 * i)
        rec.to_sql("fit_records", store.conn, if_exists="append", index=False)
        store.put("fit_summary", aid, {"vo2max_fit": 52.0 + i * 0.2, "n_records": len(rec)})

    # Actividad sin FIT (solo media)
    store.put("activity", 2001, {
        "activityId": 2001,
        "activityName": "Fuerza",
        "activityType": {"typeKey": "strength_training"},
        "startTimeLocal": "2026-12-10 18:00:00",
        "distance": 0.0,
        "duration": 2400.0,
        "movingDuration": 2400.0,
        "averageHR": 118,
    })
    store.commit()


def test_store_put_and_set_state_skip_unchanged_writes(tmp_path):
    p = tmp_path / "garmin.sqlite"
    s = Store(p)
    assert s.put("daily_summary", "2026-12-29", {"steps": 5000}) is True
    assert s.set_state("last_sync", "2026-12-29") is True
    assert s.dirty is True
    s.close()
    h1 = _sha(p)

    # Reabrir y escribir exactamente lo mismo: cero mutación en el archivo SQLite
    s2 = Store(p)
    assert s2.dirty is False
    assert s2.put("daily_summary", "2026-12-29", {"steps": 5000}) is False
    assert s2.set_state("last_sync", "2026-12-29") is False
    assert s2.dirty is False
    s2.close()
    assert _sha(p) == h1

    # Cambio real: sí escribe y marca dirty
    s3 = Store(p)
    assert s3.put("daily_summary", "2026-12-29", {"steps": 6200}) is True
    assert s3.dirty is True
    s3.close()
    assert _sha(p) != h1


def test_activity_metrics_cached_matches_uncached_and_skips_fit_records(tmp_path, monkeypatch):
    p = tmp_path / "garmin.sqlite"
    store = Store(p)
    _seed_activities(store, n_fit=5)

    acts = T.activities(store)
    fs = T.fit_summary(store)
    expected = M.activity_metrics(acts, fs, T.fit_records(store, acts["activity_id"]), 55, 190)

    # Primera ejecución con chunk_size=2 (fuerza múltiples lotes por rowid)
    got = M.activity_metrics_cached(store, acts, fs, 55, 190, chunk_size=2)
    for col in ("trimp", "ef", "decoupling_pct"):
        np.testing.assert_allclose(got[col].to_numpy(float), expected[col].to_numpy(float), rtol=1e-12, equal_nan=True)
    assert list(got["trimp_source"]) == list(expected["trimp_source"])
    assert list(got["vo2max_fit"].fillna(-1)) == list(expected["vo2max_fit"].fillna(-1))
    store.close()
    digest_after_cache = _sha(p)

    # Segunda ejecución: NO debe tocar fit_records ni modificar garmin.sqlite
    store2 = Store(p)
    monkeypatch.setattr(T, "fit_records_for_metrics", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("no debe leer fit_records")))
    monkeypatch.setattr(T, "fit_record_spans", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("no debe escanear fit_records")))
    got2 = M.activity_metrics_cached(store2, acts, fs, 55, 190, chunk_size=2)
    for col in ("trimp", "ef", "decoupling_pct"):
        np.testing.assert_allclose(got2[col].to_numpy(float), expected[col].to_numpy(float), rtol=1e-12, equal_nan=True)
    assert store2.dirty is False
    store2.close()
    assert _sha(p) == digest_after_cache


def test_activity_metrics_cached_invalidates_on_hr_change_and_new_fit(tmp_path):
    store = Store(tmp_path / "garmin.sqlite")
    _seed_activities(store, n_fit=2)
    acts = T.activities(store)
    fs = T.fit_summary(store)

    first = M.activity_metrics_cached(store, acts, fs, 55, 190)
    # Cambiar FC en reposo: invalida la firma y recalcula idéntico a uncached
    changed = M.activity_metrics_cached(store, acts, fs, 48, 190)
    expected_changed = M.activity_metrics(acts, fs, T.fit_records(store, acts["activity_id"]), 48, 190)
    np.testing.assert_allclose(changed["trimp"].to_numpy(float), expected_changed["trimp"].to_numpy(float), rtol=1e-12, equal_nan=True)
    assert not np.allclose(first["trimp"].to_numpy(float), changed["trimp"].to_numpy(float))

    # Llega el FIT de la actividad 2001 (antes era "media")
    rec_new = _make_fit_run(2001, minutes=40, hr_base=120.0, speed=0.0)
    rec_new.to_sql("fit_records", store.conn, if_exists="append", index=False)
    store.put("fit_summary", 2001, {"n_records": len(rec_new)})
    store.commit()
    upgraded = M.activity_metrics_cached(store, acts, T.fit_summary(store), 48, 190)
    row_2001 = upgraded[upgraded["activity_id"] == 2001].iloc[0]
    assert row_2001["trimp_source"] == "fit"
    store.close()


class _FakeGarminApi:
    def __init__(self, pages: list[list[dict]]):
        self.pages = pages
        self.calls_log: list[tuple] = []
        self.calls = 0

    def call(self, method: str, *args, **kwargs):
        self.calls += 1
        self.calls_log.append((method, args, kwargs))
        if method == "search_activities":
            idx = kwargs.get("start", 0) // 100
            return self.pages[idx] if idx < len(self.pages) else []
        if method == "get_activity":
            return {"activityId": args[0], "summaryDTO": {}}
        if method == "get_user_profile_settings":
            return {"displayName": "Test"}
        if method == "get_heart_rate_zones":
            return [{"sport": "DEFAULT", "restingHeartRateUsed": 52, "maxHeartRateUsed": 190}]
        if method == "get_fitness_age":
            return {"fitnessAge": 28}
        if method.startswith("get_daily_") or method == "get_weight_measurements":
            return {"data": []} if method == "get_daily_summaries" else []
        return {}


def test_incremental_sync_activities_stops_after_first_page(tmp_path, monkeypatch):
    p = tmp_path / "garmin.sqlite"
    store = Store(p)
    today = date(2026, 12, 29)
    # 250 actividades ya guardadas (3 páginas)
    all_acts = [{
        "activityId": 5000 - i,
        "startTimeLocal": f"{(today - timedelta(days=i)).isoformat()} 08:00:00",
        "activityType": {"typeKey": "running"},
    } for i in range(250)]
    for a in all_acts:
        store.put("activity", a["activityId"], a)
        store.put("activity_detail", a["activityId"], {"summaryDTO": {}})
    store.set_state("first_date", "2026-01-01")
    # Olvidamos el detalle de una actividad antigua (#4800, fuera de la página 0) para comprobar que aún se recupera
    store.conn.execute("DELETE FROM raw WHERE dataset='activity_detail' AND key='4800'")
    store.commit()

    pages = [all_acts[:100], all_acts[100:200], all_acts[200:]]
    api = _FakeGarminApi(pages)
    syncer = Syncer(api, store, intraday=False, fit=False)
    syncer.today = today
    monkeypatch.delenv("GARMIN_STATS_FULL_ACT_SYNC", raising=False)
    syncer.sync_activities()

    search_calls = [c for c in api.calls_log if c[0] == "search_activities"]
    detail_calls = [c for c in api.calls_log if c[0] == "get_activity"]
    assert len(search_calls) == 1  # solo página 0 en vez de las 3
    assert [c[1][0] for c in detail_calls] == [4800]  # recupera el detalle pendiente antiguo

    # Con GARMIN_STATS_FULL_ACT_SYNC=1 sí recorre todas las páginas
    monkeypatch.setenv("GARMIN_STATS_FULL_ACT_SYNC", "1")
    api2 = _FakeGarminApi(pages)
    syncer2 = Syncer(api2, store, intraday=False, fit=False)
    syncer2.today = today
    syncer2.sync_activities()
    assert len([c for c in api2.calls_log if c[0] == "search_activities"]) == 3
    store.close()


def test_sync_ranges_with_deadline_keeps_sqlite_clean_when_unchanged(tmp_path):
    p = tmp_path / "garmin.sqlite"
    store = Store(p)
    today = date(2026, 12, 29)
    for ds_name in ("daily_summary", "hrv", "sleep", "body_battery", "weight", "hydration"):
        store.set_state(f"done:{ds_name}", today.isoformat())
    store.put("profile", "settings", {"displayName": "Test"})
    store.put("profile", "hr_zones", [{"sport": "DEFAULT", "restingHeartRateUsed": 52, "maxHeartRateUsed": 190}])
    store.put("fitness_age", today.isoformat(), {"fitnessAge": 28})
    store.commit()
    store.close()
    h1 = _sha(p)

    store2 = Store(p)
    api = _FakeGarminApi([])
    syncer = Syncer(api, store2, intraday=False, fit=False)
    syncer.today = today
    syncer.deadline = time.time() + 300
    syncer.sync_profile()
    syncer.sync_ranges(date(2026, 12, 1))
    assert not any(c[0] == "get_fitness_age" for c in api.calls_log)  # ya bajada hoy
    assert store2.dirty is False
    store2.close()
    assert _sha(p) == h1


def test_google_health_heart_rate_skips_old_empty_days_on_repeat(tmp_path):
    store = Store(tmp_path / "gh.sqlite")
    calls = []

    class _FakeGHClient:
        calls = 0

        def list(self, data_type, flt=None, max_pages=5):
            calls.append((data_type, flt))
            return []

    today = date(2026, 12, 29)
    s = GH.Syncer(_FakeGHClient(), store, today=today, deadline=0)
    s.sync_heart_rate()
    assert len(calls) == GH.INTRADAY_DAYS  # primera vez: 7 días

    calls.clear()
    s2 = GH.Syncer(_FakeGHClient(), store, today=today, deadline=0)
    s2.sync_heart_rate()
    assert len(calls) == GH.REFRESH_DAYS  # siguientes veces: solo los últimos 3 días
    store.close()


def test_dispatch_throttles_idle_and_empty_users_and_forget_clears_fit_metrics(tmp_path, monkeypatch):
    # Fake S3/Lambda mínimo para cargar infra/lambda/sync/handler.py
    class _FakeS3:
        class exceptions:
            class NoSuchKey(Exception):
                pass
            class ClientError(Exception):
                pass

        def __init__(self, objs):
            self.objs = objs

        def get_object(self, Bucket, Key):
            if Key not in self.objs:
                raise self.exceptions.NoSuchKey(Key)
            return {"Body": types.SimpleNamespace(read=lambda: self.objs[Key])}

        def get_paginator(self, _name):
            s3 = self

            class _P:
                def paginate(self, Bucket, Prefix=""):
                    yield {"Contents": [{"Key": k} for k in sorted(s3.objs) if k.startswith(Prefix)]}

            return _P()

    class _FakeLam:
        def __init__(self):
            self.invokes = []

        def invoke(self, FunctionName, InvocationType, Payload):
            self.invokes.append(json.loads(Payload.decode()))

    now = int(time.time())
    today = time.strftime("%Y-%m-%d", time.localtime(now))
    old_day = time.strftime("%Y-%m-%d", time.localtime(now - 15 * 86400))
    objs = {
        "admin/users.json": json.dumps({"users": [
            {"uid": "active1", "status": "active"},
            {"uid": "idle1", "status": "active"},
            {"uid": "idle_due", "status": "active"},
            {"uid": "empty1", "status": "active", "source": "google"},
            {"uid": "empty_due", "status": "active", "source": "google"},
        ]}).encode(),
        f"users/active1/usage/{today}": b"1",
        "users/active1/state/sync_status.json": json.dumps({"status": "done", "finished": now - 3600}).encode(),
        f"users/idle1/usage/{old_day}": b"1",
        "users/idle1/state/sync_status.json": json.dumps({"status": "done", "finished": now - 3600}).encode(),
        f"users/idle_due/usage/{old_day}": b"1",
        "users/idle_due/state/sync_status.json": json.dumps({"status": "done", "finished": now - 22 * 3600}).encode(),
        f"users/empty1/usage/{today}": b"1",
        "users/empty1/state/sync_status.json": json.dumps({"status": "done", "finished": now - 3600, "empty": True}).encode(),
        f"users/empty_due/usage/{today}": b"1",
        "users/empty_due/state/sync_status.json": json.dumps({"status": "done", "finished": now - 11 * 3600, "empty": True}).encode(),
    }
    s3, lam = _FakeS3(objs), _FakeLam()
    fake_boto3 = types.SimpleNamespace(client=lambda name: {"s3": s3, "lambda": lam}.get(name, types.SimpleNamespace()))
    old_env = {k: os.environ.get(k) for k in ("TZ", "HOME", "GARMIN_STATS_ROOT")}
    monkeypatch.setenv("BUCKET", "b")
    monkeypatch.setenv("AWS_LAMBDA_FUNCTION_NAME", "sync")
    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)
    try:
        spec = importlib.util.spec_from_file_location("sync_handler_opt_test", REPO / "infra/lambda/sync/handler.py")
        h = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(h)

        out = h._dispatch()
        assert sorted(i["uid"] for i in lam.invokes) == ["active1", "empty_due", "idle_due"]
        assert out["skipped"] == 2

        lam.invokes.clear()
        h._dispatch(force=True)
        assert sorted(i["uid"] for i in lam.invokes) == ["active1", "empty1", "empty_due", "idle1", "idle_due"]

        # _forget también borra fit_metrics
        monkeypatch.setattr(h, "ROOT", tmp_path / "gs")
        (h.ROOT / "data").mkdir(parents=True)
        db = sqlite3.connect(h.ROOT / "data/garmin.sqlite")
        db.execute("CREATE TABLE raw (dataset TEXT, key TEXT, payload TEXT, fetched_at TEXT)")
        db.executemany("INSERT INTO raw VALUES (?, ?, '{}', 'x')",
                       [(d, k) for d in ("activity", "fit_summary", "fit_metrics") for k in ("7", "8")])
        db.commit()
        db.close()
        h._forget("7")
        db = sqlite3.connect(h.ROOT / "data/garmin.sqlite")
        left = set(db.execute("SELECT dataset, key FROM raw"))
        db.close()
        assert ("fit_metrics", "7") not in left and ("fit_metrics", "8") in left
    finally:
        for k, v in old_env.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        time.tzset()
