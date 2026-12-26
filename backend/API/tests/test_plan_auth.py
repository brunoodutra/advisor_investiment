"""Autorização por plano: Supabase simulado (sem rede)."""
import importlib
import logging
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
fastapi_testclient = pytest.importorskip("fastapi.testclient")

UID = "123e4567-e89b-12d3-a456-426614174000"
JWT_SECRET = "eyJ.jwt-super-secreto.sig"
SHARED = "segredo-operador"


class FakeSupabase:
    def __init__(self):
        self.users = {}   # jwt -> plan
        self.down = False
        self.calls = 0

    def __call__(self, url, headers):
        self.calls += 1
        if self.down:
            raise OSError("rede fora: " + headers.get("Authorization", ""))
        assert headers["apikey"] == "anon-key"
        jwt = headers["Authorization"][7:]
        if jwt not in self.users:
            return 401, None
        if "/auth/v1/user" in url:
            return 200, {"id": UID}
        assert f"user_id=eq.{UID}" in url and "select=plan" in url
        plan = self.users[jwt]
        return 200, [{"plan": plan}] if plan else []


@pytest.fixture
def env(monkeypatch):
    def make(token=SHARED, supabase=True):
        monkeypatch.setenv("TRADE_BOT_API_TOKEN", token)
        monkeypatch.setenv("TRADE_BOT_ALLOW_UNAUTHENTICATED", "")
        monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co" if supabase else "")
        monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key" if supabase else "")
        sys.modules.pop("API.API_setup", None)
        mod = importlib.import_module("API.API_setup")
        from API import plan_auth
        plan_auth.clear_cache()
        fake = FakeSupabase()
        monkeypatch.setattr(plan_auth, "_http_get_json", fake)
        return fastapi_testclient.TestClient(mod.app), fake, plan_auth
    return make


def bearer(t=JWT_SECRET):
    return {"Authorization": f"Bearer {t}"}


def test_token_compartilhado_continua_ok(env):
    client, fake, _ = env()
    r = client.get("/trade_bot/dashboard", headers={"X-Trade-Bot-Token": SHARED})
    assert r.status_code not in (401, 403, 503)
    assert fake.calls == 0


@pytest.mark.parametrize("plan", ["owner", "premium"])
def test_jwt_owner_premium_ok(env, plan):
    client, fake, _ = env()
    fake.users[JWT_SECRET] = plan
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code not in (401, 403, 503)
    assert client.post("/chat/reload-llm", headers=bearer()).status_code not in (401, 403, 503)


@pytest.mark.parametrize("plan", ["free", None, "outro"])
def test_free_ou_sem_profile_403(env, plan):
    client, fake, _ = env()
    fake.users[JWT_SECRET] = plan
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code == 403
    assert client.post("/trade_bot/toggle", headers=bearer()).status_code == 403


def test_jwt_invalido_401(env):
    client, _, _ = env()
    assert client.get("/trade_bot/dashboard", headers=bearer("lixo")).status_code == 401


def test_get_sem_credencial_401(env):
    client, _, _ = env()
    assert client.get("/trade_bot/dashboard").status_code == 401
    assert client.get("/trade_bot/config").status_code == 401


def test_supabase_fora_nega_e_nao_cacheia(env):
    client, fake, _ = env()
    fake.users[JWT_SECRET] = "owner"
    fake.down = True
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code == 503
    fake.down = False
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code not in (401, 403, 503)


def test_variaveis_ausentes_desliga_caminho_b(env):
    client, fake, _ = env(supabase=False)
    fake.users[JWT_SECRET] = "owner"
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code == 401
    assert fake.calls == 0
    assert client.get("/trade_bot/dashboard", headers={"X-Trade-Bot-Token": SHARED}).status_code not in (401, 403, 503)


def test_sem_token_e_sem_supabase_503(env):
    client, _, _ = env(token="", supabase=False)
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code == 503


def test_sem_token_compartilhado_mas_com_supabase(env):
    client, fake, _ = env(token="")
    fake.users[JWT_SECRET] = "owner"
    assert client.get("/trade_bot/dashboard", headers=bearer()).status_code not in (401, 403, 503)
    assert client.get("/trade_bot/dashboard").status_code == 401


def test_cache_usa_e_expira(env, monkeypatch):
    client, fake, plan_auth = env()
    fake.users[JWT_SECRET] = "premium"
    client.get("/trade_bot/dashboard", headers=bearer())
    n = fake.calls
    client.get("/trade_bot/dashboard", headers=bearer())
    assert fake.calls == n  # servido do cache
    real = plan_auth.time.monotonic
    monkeypatch.setattr(plan_auth.time, "monotonic", lambda: real() + plan_auth.CACHE_TTL_SECONDS + 1)
    client.get("/trade_bot/dashboard", headers=bearer())
    assert fake.calls > n  # expirou


def test_cache_tem_tamanho_maximo(env, monkeypatch):
    client, fake, plan_auth = env()
    monkeypatch.setattr(plan_auth, "CACHE_MAX_ENTRIES", 3)
    for i in range(10):
        fake.users[f"t{i}"] = "owner"
        plan_auth.check_bearer(f"t{i}")
    assert len(plan_auth._cache) <= 3
    assert JWT_SECRET not in "".join(plan_auth._cache)  # só hashes


def test_jwt_nao_vaza_em_logs_nem_respostas(env, caplog, capsys):
    client, fake, _ = env()
    caplog.set_level(logging.DEBUG)
    fake.down = True
    r1 = client.get("/trade_bot/dashboard", headers=bearer())
    fake.down = False
    r2 = client.get("/trade_bot/dashboard", headers=bearer())  # inválido (não está em users)
    out = capsys.readouterr()
    for r in (r1, r2):
        assert JWT_SECRET not in r.text and JWT_SECRET not in str(r.headers)
    assert JWT_SECRET not in caplog.text and JWT_SECRET not in out.out + out.err
