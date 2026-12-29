"""Autorização por plano (Supabase) para /trade_bot/* e /chat/reload-llm.

Caminho (b): `Authorization: Bearer <jwt de sessão do Supabase>` de um usuário cujo
plano (public.profiles.plan) seja 'premium' ou 'owner'. O token compartilhado do
operador continua tratado em API_setup.py (caminho a).

Segurança:
- usa SÓ a anon key (nunca service role); o plano é lido com o PRÓPRIO JWT do usuário,
  então a RLS de profiles vale;
- falha do Supabase = nega (fail closed);
- JWT nunca é logado; cache guarda apenas o hash SHA-256 do token.
"""
import hashlib
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ALLOWED_PLANS = ("premium", "owner")
CACHE_TTL_SECONDS = 60.0
CACHE_MAX_ENTRIES = 512
HTTP_TIMEOUT_SECONDS = 3.0
_UUID_RE = re.compile(r"^[0-9a-fA-F-]{32,36}$")

# Resultados possíveis (status HTTP a devolver): 200 ok, 401 inválido, 403 sem plano, 503 desligado/indisponível.
_cache: dict = {}
_cache_lock = threading.Lock()


def _cfg():
    url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    anon = (os.getenv("SUPABASE_ANON_KEY") or "").strip()
    return url, anon


def enabled() -> bool:
    url, anon = _cfg()
    return bool(url and anon)


def _http_get_json(url: str, headers: dict):
    """Camada HTTP (monkeypatchável nos testes). Retorna (status, json|None). Levanta em falha de rede."""
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT_SECONDS) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as exc:
        return exc.code, None


def _lookup(jwt: str) -> int:
    url, anon = _cfg()
    headers = {"apikey": anon, "Authorization": f"Bearer {jwt}", "Accept": "application/json"}
    try:
        status, user = _http_get_json(f"{url}/auth/v1/user", headers)
        if status in (401, 403):
            return 401
        if status != 200 or not isinstance(user, dict):
            return 503
        uid = str(user.get("id") or "")
        if not _UUID_RE.match(uid):
            return 401
        q = urllib.parse.urlencode({"select": "plan", "user_id": f"eq.{uid}"})
        status, rows = _http_get_json(f"{url}/rest/v1/profiles?{q}", headers)
        if status in (401, 403):
            return 401
        if status != 200 or not isinstance(rows, list):
            return 503
        plan = rows[0].get("plan") if rows and isinstance(rows[0], dict) else None
        return 200 if plan in ALLOWED_PLANS else 403
    except Exception:
        # Sem detalhes (poderiam conter o token na URL/headers): apenas nega.
        return 503


def check_bearer(jwt: str) -> int:
    """Status HTTP da autorização por plano: 200, 401, 403 ou 503. Bloqueante (rodar em thread)."""
    if not enabled():
        return 503
    if not jwt or len(jwt) > 4096:
        return 401
    key = hashlib.sha256(jwt.encode()).hexdigest()
    now = time.monotonic()
    with _cache_lock:
        hit = _cache.get(key)
        if hit and hit[0] > now:
            return hit[1]
    status = _lookup(jwt)
    if status != 503:  # indisponibilidade não é cacheada
        with _cache_lock:
            if len(_cache) >= CACHE_MAX_ENTRIES:
                for k in [k for k, v in _cache.items() if v[0] <= now]:
                    _cache.pop(k, None)
                while len(_cache) >= CACHE_MAX_ENTRIES:
                    _cache.pop(next(iter(_cache)), None)
            _cache[key] = (now + CACHE_TTL_SECONDS, status)
    return status


def clear_cache():
    with _cache_lock:
        _cache.clear()
        _user_cache.clear()


# --- Login simples (qualquer plano): só /auth/v1/user, sem ler profiles ---
_user_cache: dict = {}


def _lookup_user(jwt: str):
    """(status, uid). 200 = JWT válido; 401 inválido; 503 indisponível."""
    url, anon = _cfg()
    headers = {"apikey": anon, "Authorization": f"Bearer {jwt}", "Accept": "application/json"}
    try:
        status, user = _http_get_json(f"{url}/auth/v1/user", headers)
        if status in (401, 403):
            return 401, None
        if status != 200 or not isinstance(user, dict):
            return 503, None
        uid = str(user.get("id") or "")
        if not _UUID_RE.match(uid):
            return 401, None
        return 200, uid
    except Exception:
        return 503, None


def check_user(jwt: str):
    """Valida um JWT de qualquer plano (free ou maior). Retorna (status, uid|None).

    Falha fechada: Supabase não configurado/indisponível = 503; token ausente/inválido = 401.
    Bloqueante (rodar em thread). Não depende da coluna `plan`.
    """
    if not enabled():
        return 503, None
    if not jwt or len(jwt) > 4096:
        return 401, None
    key = hashlib.sha256(jwt.encode()).hexdigest()
    now = time.monotonic()
    with _cache_lock:
        hit = _user_cache.get(key)
        if hit and hit[0] > now:
            return hit[1], hit[2]
    status, uid = _lookup_user(jwt)
    if status != 503:
        with _cache_lock:
            if len(_user_cache) >= CACHE_MAX_ENTRIES:
                for k in [k for k, v in _user_cache.items() if v[0] <= now]:
                    _user_cache.pop(k, None)
                while len(_user_cache) >= CACHE_MAX_ENTRIES:
                    _user_cache.pop(next(iter(_user_cache)), None)
            _user_cache[key] = (now + CACHE_TTL_SECONDS, status, uid)
    return status, uid
