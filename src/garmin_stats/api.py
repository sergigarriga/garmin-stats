"""Cliente con pausa entre peticiones, reintentos, caché de token y relevo ante caídas regionales de Garmin."""

from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from pathlib import Path

import requests
from garmin_personal_api import (
    GarminPersonalApiClient,
    PersonalApiAuthenticator,
    resolve_api_key,
)
from garmin_personal_api.auth import BearerToken, _jwt_expiration
from garmin_personal_api.errors import HttpError

log = logging.getLogger(__name__)

RETRY_STATUS = {429, 500, 502, 503, 504}
TOKEN_URL = "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token"


def _default_token_cache() -> Path:
    root = os.environ.get("GARMIN_STATS_ROOT")
    if root:
        return Path(root) / "data" / "garmin_token.json"
    return Path("~/.config/garmin/connect-personal-api-bearer-token.json").expanduser()


def _fallback_token_via_lambda(api_key: str, arn: str) -> str | None:
    """Canjea la clave desde us-east-1 cuando el nodo europeo de Garmin devuelve HTTP 5xx."""
    import boto3

    region = arn.split(":")[3] if ":" in arn else "us-east-1"
    resp = boto3.client("lambda", region_name=region).invoke(
        FunctionName=arn,
        InvocationType="RequestResponse",
        Payload=json.dumps({"key": api_key}).encode(),
    )
    data = json.loads(resp["Payload"].read().decode() or "{}")
    status = int(data.get("status") or 502)
    body = str(data.get("body") or "")
    if 200 <= status < 300 and body.strip():
        return body.strip()
    raise HttpError(status_code=status, method="POST", url=TOKEN_URL, response_text=body)


def obtain_garmin_token(
    api_key: str | None = None,
    *,
    cache_file: str | Path | None = None,
    force_refresh: bool = False,
) -> str:
    """Devuelve un bearer token válido reutilizando la caché de 24 h y salvando fallos 5xx regionales."""
    key = (api_key if api_key is not None else resolve_api_key()).strip()
    cpath = Path(cache_file) if cache_file is not None else _default_token_cache()
    if cpath.exists():
        try:
            cpath.chmod(0o600)
        except OSError:
            pass
    auth = PersonalApiAuthenticator(bearer_token_cache_file=cpath)
    try:
        delay = 2.0
        for attempt in range(1, 4):
            try:
                return auth.obtain_token(key, force_refresh=force_refresh).access_token
            except HttpError as e:
                if e.status_code not in RETRY_STATUS:
                    raise
                arn = os.environ.get("GARMIN_TOKEN_FALLBACK_ARN")
                if arn:
                    log.warning("Garmin token devolvió HTTP %s en esta región; probando relevo US", e.status_code)
                    access_token = _fallback_token_via_lambda(key, arn)
                    if access_token:
                        fp = hashlib.sha256(f"{auth.base_url}\0{key}".encode()).hexdigest()
                        token = BearerToken(access_token=access_token, expires_at=_jwt_expiration(access_token))
                        auth._write_cached_token(fp, token)
                        log.info("Token de Garmin obtenido por relevo US y guardado en caché (24 h)")
                        return access_token
                if attempt < 3:
                    log.warning("HTTP %s al pedir token de Garmin, reintento en %.0fs", e.status_code, delay)
                    time.sleep(delay)
                    delay *= 2.5
                    continue
                raise
            except (requests.ConnectionError, requests.Timeout):
                if attempt >= 3:
                    raise
                time.sleep(delay)
                delay *= 2.5
        raise RuntimeError("No se pudo obtener el token de Garmin")
    finally:
        auth.close()


class Api:
    """Envuelve el cliente oficial. Cada llamada espera `pause` segundos antes."""

    def __init__(self, pause: float = 0.35, max_retries: int = 6) -> None:
        self._pause = pause
        self._max_retries = max_retries
        self._cache_file = _default_token_cache()
        self._client = GarminPersonalApiClient(self._token())
        self.calls = 0

    def _token(self, force: bool = False) -> str:
        return obtain_garmin_token(cache_file=self._cache_file, force_refresh=force)

    def call(self, method: str, *args, **kwargs):
        delay = 5.0
        refreshed = False
        for attempt in range(1, self._max_retries + 1):
            time.sleep(self._pause)
            self.calls += 1
            try:
                return getattr(self._client, method)(*args, **kwargs)
            except HttpError as e:
                if e.status_code == 401 and not refreshed:
                    log.info("Token rechazado, pido uno nuevo")
                    self._client.update_bearer_token(self._token(force=True))
                    refreshed = True
                    continue
                if e.status_code in RETRY_STATUS and attempt < self._max_retries:
                    log.warning("HTTP %s en %s, reintento en %.0fs", e.status_code, method, delay)
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise
            except (requests.ConnectionError, requests.Timeout):
                if attempt >= self._max_retries:
                    raise
                log.warning("Error de red en %s, reintento en %.0fs", method, delay)
                time.sleep(delay)
                delay *= 2
        raise RuntimeError(f"{method}: sin respuesta tras {self._max_retries} intentos")

    def close(self) -> None:
        self._client.close()
