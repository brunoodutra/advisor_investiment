"""Chat exige conta (JWT Supabase de qualquer plano); falha fechada. Supabase simulado."""
import importlib
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
fastapi_testclient = pytest.importorskip("fastapi.testclient")

UID = "123e4567-e89b-12d3-a456-426614174000"
JWT = "eyJ.jwt-do-usuario.sig"
SHARED = "segredo-operador"
BODY = {"sessionId": "s", "messages": []}


@pytest.fixture
def env(monkeypatch):
    def make(supabase=True, anonymous=""):
        monkeypatch.setenv("TRADE_BOT_API_TOKEN", SHARED)
        monkeypatch.setenv("TRADE_BOT_ALLOW_UNAUTHENTICATED", "")
        monkeypatch.setenv("CHAT_ALLOW_ANONYMOUS", anonymous)
        monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co" if supabase else "")
        monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key" if supabase else "")
        sys.modules.pop("API.API_setup", None)
        mod = importlib.import_module("API.API_setup")
        from API import plan_auth
        plan_auth.clear_cache()
        state = {"down": False, "calls": []}

        def fake(url, headers):
            state["calls"].append(url)
            if state["down"]:
                raise OSError("rede fora")
            if headers["Authorization"] != f"Bearer {JWT}":
                return 401, None
            assert "/auth/v1/user" in url  # nunca lê profiles/plan
            return 200, {"id": UID}

        monkeypatch.setattr(plan_auth, "_http_get_json", fake)
        mod._chat_hits.clear()
        return fastapi_testclient.TestClient(mod.app), state, mod
    return make


PATHS = ["/chat", "/chat/stream", "/chat/reset"]


@pytest.mark.parametrize("path", PATHS)
def test_sem_token_401(env, path):
    client, _, _ = env()
    assert client.post(path, json=BODY).status_code == 401


@pytest.mark.parametrize("path", PATHS)
def test_supabase_nao_configurado_503(env, path):
    client, _, _ = env(supabase=False)
    r = client.post(path, json=BODY, headers={"Authorization": f"Bearer {JWT}"})
    assert r.status_code == 503


def test_jwt_invalido_401_e_supabase_fora_503(env):
    client, state, _ = env()
    assert client.post("/chat", json=BODY, headers={"Authorization": "Bearer lixo"}).status_code == 401
    state["down"] = True
    assert client.post("/chat", json=BODY, headers={"Authorization": f"Bearer {JWT}"}).status_code == 503


@pytest.mark.parametrize("path", ["/chat", "/chat/stream"])
def test_jwt_valido_qualquer_plano_passa(env, path):
    client, state, _ = env()
    r = client.post(path, json=BODY, headers={"Authorization": f"Bearer {JWT}"})
    assert r.status_code not in (401, 403, 503)
    assert all("/rest/v1/profiles" not in u for u in state["calls"])


def test_token_do_operador_passa_sem_supabase(env):
    client, state, _ = env(supabase=False)
    r = client.post("/chat", json=BODY, headers={"X-Trade-Bot-Token": SHARED})
    assert r.status_code not in (401, 403, 503)
    assert state["calls"] == []


def test_anonimo_so_com_flag_explicita(env):
    client, _, _ = env(supabase=False, anonymous="true")
    assert client.post("/chat", json=BODY).status_code not in (401, 503)


def test_limite_por_usuario(env):
    client, _, mod = env()
    mod._CHAT_RATE_LIMIT = 2
    h = {"Authorization": f"Bearer {JWT}"}
    codes = [client.post("/chat", json=BODY, headers=h).status_code for _ in range(4)]
    assert 429 in codes
    assert f"user:{UID}" in mod._chat_hits


def test_reload_llm_continua_restrito(env):
    client, _, _ = env()
    h = {"Authorization": f"Bearer {JWT}"}  # free: sem plano -> não passa como operador/plano
    assert client.post("/chat/reload-llm", headers=h).status_code in (401, 403, 503)
    assert client.post("/chat/reload-llm").status_code == 401


def test_posicoes_expoem_protected(env, monkeypatch):
    client, _, mod = env()
    trades = [
        {"symbol": "BTCUSDT", "status": "OPEN", "side": "buy", "entry_price": 100, "quantity": 1, "stop_loss_order_id": "9"},
        {"symbol": "ETHUSDT", "status": "OPEN", "side": "buy", "entry_price": 10, "quantity": 1},
    ]
    real = mod._load_json_list
    monkeypatch.setattr(mod, "_load_json_list",
                        lambda p: trades if "active_trades" in str(p) else real(p))
    r = client.get("/trade_bot/dashboard", headers={"X-Trade-Bot-Token": SHARED})
    assert r.status_code == 200
    pos = {p["symbol"]: p for p in r.json()["active_positions"]}
    assert pos["BTCUSDT"]["protected"] is True
    assert pos["ETHUSDT"]["protected"] is False
