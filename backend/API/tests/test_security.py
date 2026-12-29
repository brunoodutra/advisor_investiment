"""Segurança da API: token do operador (fail-closed), tools privadas do chat e limites do chat."""
import importlib
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
fastapi_testclient = pytest.importorskip("fastapi.testclient")


def load_api(monkeypatch, token="", allow_unauth=""):
    monkeypatch.setenv("TRADE_BOT_API_TOKEN", token)
    monkeypatch.setenv("TRADE_BOT_ALLOW_UNAUTHENTICATED", allow_unauth)
    sys.modules.pop("API.API_setup", None)
    module = importlib.import_module("API.API_setup")
    return module, fastapi_testclient.TestClient(module.app)


def test_sem_token_configurado_bloqueia_trade_bot(monkeypatch):
    _, client = load_api(monkeypatch)
    for method, path in [("get", "/trade_bot/dashboard"), ("get", "/trade_bot/config"),
                         ("post", "/trade_bot/toggle"), ("post", "/trade_bot/emergency_close"),
                         ("post", "/chat/reload-llm")]:
        r = getattr(client, method)(path)
        assert r.status_code == 503, (method, path, r.status_code)


def test_com_token_exige_header_correto_inclusive_em_get(monkeypatch):
    _, client = load_api(monkeypatch, token="segredo-de-teste")
    assert client.get("/trade_bot/dashboard").status_code == 401
    assert client.get("/trade_bot/dashboard", headers={"X-Trade-Bot-Token": "errado"}).status_code == 401
    assert client.post("/trade_bot/toggle").status_code == 401
    ok = client.get("/trade_bot/dashboard", headers={"X-Trade-Bot-Token": "segredo-de-teste"})
    assert ok.status_code not in (401, 503)
    bearer = client.get("/trade_bot/dashboard", headers={"Authorization": "Bearer segredo-de-teste"})
    assert bearer.status_code not in (401, 503)


def test_preflight_cors_nao_exige_token(monkeypatch):
    _, client = load_api(monkeypatch, token="segredo-de-teste")
    r = client.options(
        "/trade_bot/dashboard",
        headers={"Origin": "http://localhost:8080", "Access-Control-Request-Method": "GET"},
    )
    assert r.status_code in (200, 204)


def test_escape_hatch_de_dev_so_com_flag_explicita(monkeypatch):
    _, client = load_api(monkeypatch, allow_unauth="true")
    assert client.get("/trade_bot/dashboard").status_code not in (401, 503)


def test_rotas_publicas_continuam_abertas(monkeypatch):
    _, client = load_api(monkeypatch)
    assert client.get("/docs").status_code == 200


def test_tool_do_bot_so_para_operador(monkeypatch):
    load_api(monkeypatch)
    from API.chat_agent import tools
    assert tools._is_tool_allowed("get_trade_bot_summary", []) is False
    names = [t["function"]["name"] for t in tools.get_openai_tools([])]
    assert "get_trade_bot_summary" not in names
    marker = tools.operator_session.set(True)
    try:
        assert tools._is_tool_allowed("get_trade_bot_summary", []) is True
        assert "get_trade_bot_summary" in [t["function"]["name"] for t in tools.get_openai_tools([])]
    finally:
        tools.operator_session.reset(marker)


def test_chat_limita_requisicoes_e_tamanho(monkeypatch):
    monkeypatch.setenv("CHAT_ALLOW_ANONYMOUS", "true")  # limites valem também no modo dev
    module, client = load_api(monkeypatch)
    module._CHAT_RATE_LIMIT = 2
    module._chat_hits.clear()
    big = {"sessionId": "s", "messages": [{"role": "user", "content": "x" * 30000}]}
    assert client.post("/chat", json=big).status_code == 413
    module._chat_hits.clear()
    small = {"sessionId": "s", "messages": []}
    codes = [client.post("/chat", json=small).status_code for _ in range(4)]
    assert 429 in codes
