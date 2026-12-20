from typing import Any, Dict, List, Optional

from API.news_scraper import get_crypto_news as _fetch_crypto_news
from API.news_scraper import get_sentiment_analysis_payload

from contextvars import ContextVar

ALWAYS_ALLOWED_TOOLS = {"get_trade_bot_summary"}
# Tools com dados privados do operador: só disponíveis quando a requisição trouxe o token válido.
OPERATOR_ONLY_TOOLS = {"get_trade_bot_summary"}
operator_session: ContextVar[bool] = ContextVar("operator_session", default=False)
NEWS_LIMIT = 5
HISTORY_LIMIT = 20
KNOWN_CRYPTOS = ("BTC", "ETH", "SOL", "ADA", "XRP")

CRYPTO_ALIASES = {
    "btc": "BTC",
    "bitcoin": "BTC",
    "biticoin": "BTC",
    "biticooind": "BTC",
    "biticooin": "BTC",
    "eth": "ETH",
    "ethereum": "ETH",
    "ether": "ETH",
    "sol": "SOL",
    "solana": "SOL",
    "ada": "ADA",
    "cardano": "ADA",
    "xrp": "XRP",
    "ripple": "XRP",
}

TOOL_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_recommendation",
            "description": "Retorna a ultima recomendacao de IA (Buy/Sell/Hold) para UM criptoativo.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crypto": {"type": "string", "description": "Simbolo do ativo, ex: BTC"},
                    "model": {"type": "string", "description": "Modelo de IA, default CNN"},
                },
                "required": ["crypto"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_latest_recommendations",
            "description": (
                "Lista a ultima recomendacao de TODOS os ativos monitorados (BTC, ETH, SOL, ADA, XRP). "
                "Use para perguntas como 'ultimas recomendacoes de venda/compra' ou panorama geral. "
                "Filtre com signal=Sell|Buy|Hold quando o usuario pedir um tipo especifico."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "model": {"type": "string", "description": "Modelo de IA, default CNN"},
                    "signal": {
                        "type": "string",
                        "description": "Filtro opcional: Sell, Buy ou Hold. Sem filtro retorna todos.",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_recommendation_history",
            "description": (
                "Historico recente de recomendacoes de UM ativo. "
                "Use para 'ultimas vendas do BTC' ou sinais recentes de um crypto."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "crypto": {"type": "string"},
                    "model": {"type": "string"},
                    "last_n": {"type": "integer", "minimum": 1, "maximum": 50},
                    "signal": {
                        "type": "string",
                        "description": "Filtro opcional: Sell, Buy ou Hold",
                    },
                },
                "required": ["crypto"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_target_stop",
            "description": "Retorna target e stop-loss para um criptoativo e perfil de risco.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crypto": {"type": "string"},
                    "profile": {"type": "string", "description": "conservative|moderate|aggressive"},
                    "model": {"type": "string"},
                },
                "required": ["crypto"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_crypto_news_sentiment",
            "description": "Analise de sentimento das noticias recentes do ativo.",
            "parameters": {
                "type": "object",
                "properties": {"crypto": {"type": "string"}},
                "required": ["crypto"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_crypto_news",
            "description": "Lista noticias recentes do ativo (titulo, resumo, fonte).",
            "parameters": {
                "type": "object",
                "properties": {
                    "crypto": {"type": "string"},
                    "limit": {"type": "integer", "minimum": 1, "maximum": 5},
                },
                "required": ["crypto"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_trade_bot_summary",
            "description": "Resumo do trade bot: status, PnL e posicoes ativas.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_chart_snapshot",
            "description": "Snapshot do grafico atual (candles recentes e indicadores ativos). Sem argumentos.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_market_context",
            "description": "Contexto de mercado (Fear&Greed, dominance, etc). Sem argumentos.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
]


def normalize_crypto(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    raw = str(value).strip()
    if not raw:
        return None
    cleaned = "".join(ch for ch in raw.lower() if ch.isalnum() or ch.isspace())
    cleaned = " ".join(cleaned.split())
    if cleaned in CRYPTO_ALIASES:
        return CRYPTO_ALIASES[cleaned]
    compact = cleaned.replace(" ", "")
    if compact in CRYPTO_ALIASES:
        return CRYPTO_ALIASES[compact]
    upper = raw.upper().strip()
    if upper in KNOWN_CRYPTOS:
        return upper
    # fuzzy: contains known name
    for alias, symbol in CRYPTO_ALIASES.items():
        if alias in compact or compact in alias:
            return symbol
    return upper or None


def get_openai_tools(allowed_tools: Optional[List[str]] = None) -> List[Dict[str, Any]]:
    allowed = set(allowed_tools or []) | set(ALWAYS_ALLOWED_TOOLS)
    if not operator_session.get():
        allowed -= OPERATOR_ONLY_TOOLS
    tools = []
    for spec in TOOL_DEFINITIONS:
        name = ((spec.get("function") or {}).get("name") or "")
        if name in allowed:
            tools.append(spec)
    return tools


def _api_setup():
    from API import API_setup

    return API_setup


def _normalize_signal(signal: Optional[str]) -> Optional[str]:
    if not signal:
        return None
    s = str(signal).strip().capitalize()
    if s in {"Sell", "Buy", "Hold"}:
        return s
    low = str(signal).strip().lower()
    mapping = {
        "venda": "Sell",
        "sell": "Sell",
        "compra": "Buy",
        "buy": "Buy",
        "manter": "Hold",
        "hold": "Hold",
    }
    return mapping.get(low)


def get_recommendation(crypto: str, model: str = "CNN") -> Dict[str, Any]:
    symbol = normalize_crypto(crypto)
    if not symbol:
        return {"error": "crypto_required"}
    try:
        rec = _api_setup().get_last_recommendation(model, symbol)
        if not rec:
            return {"error": "not_available", "crypto": symbol}
        return {
            "crypto": symbol,
            "Date": rec.get("Date"),
            "Time": rec.get("Time"),
            "recommendation": rec.get("recommendation"),
            "percentage": rec.get("percentage"),
            "Price": rec.get("Price"),
        }
    except Exception as exc:
        return {"error": str(exc), "crypto": symbol}


def list_latest_recommendations(model: str = "CNN", signal: Optional[str] = None) -> Dict[str, Any]:
    wanted = _normalize_signal(signal)
    items = []
    for symbol in KNOWN_CRYPTOS:
        rec = get_recommendation(symbol, model)
        if rec.get("error"):
            items.append({"crypto": symbol, "error": rec.get("error")})
            continue
        if wanted and str(rec.get("recommendation") or "").strip().capitalize() != wanted:
            continue
        items.append(rec)
    return {
        "model": model,
        "signal_filter": wanted,
        "count": len([i for i in items if not i.get("error")]),
        "items": items,
    }


def get_recommendation_history_tool(
    crypto: str,
    model: str = "CNN",
    last_n: int = HISTORY_LIMIT,
    signal: Optional[str] = None,
) -> Dict[str, Any]:
    symbol = normalize_crypto(crypto)
    if not symbol:
        return {"error": "crypto_required"}
    safe_n = max(1, min(int(last_n or HISTORY_LIMIT), 50))
    wanted = _normalize_signal(signal)
    try:
        history = _api_setup().get_recommendation_history(model, symbol, safe_n)
        if not history:
            return {"error": "not_available", "crypto": symbol}
        items = []
        for row in history:
            reco = str(row.get("recommendation") or "").strip().capitalize()
            if wanted and reco != wanted:
                continue
            items.append(
                {
                    "Date": row.get("Date"),
                    "Time": row.get("Time"),
                    "recommendation": row.get("recommendation"),
                    "percentage": row.get("percentage"),
                    "Price": row.get("Price"),
                }
            )
        # history is chronological; prefer most recent first for the LLM
        items = list(reversed(items))[:safe_n]
        return {
            "crypto": symbol,
            "model": model,
            "signal_filter": wanted,
            "count": len(items),
            "items": items,
        }
    except Exception as exc:
        return {"error": str(exc), "crypto": symbol}


def get_target_stop(crypto: str, profile: str = "moderate", model: str = "CNN") -> Dict[str, Any]:
    symbol = normalize_crypto(crypto)
    if not symbol:
        return {"error": "crypto_required"}
    try:
        ts = _api_setup().get_last_target_stop(model, symbol, profile)
        if not ts:
            return {"error": "not_available", "crypto": symbol, "profile": profile}
        return {
            "crypto": symbol,
            "profile": profile,
            "target": ts.get("target"),
            "stop_loss": ts.get("stop_loss"),
        }
    except Exception as exc:
        return {"error": str(exc), "crypto": symbol, "profile": profile}


def get_crypto_news_sentiment(crypto: str) -> Dict[str, Any]:
    symbol = normalize_crypto(crypto)
    if not symbol:
        return {"error": "crypto_required"}
    try:
        payload = get_sentiment_analysis_payload(crypto=symbol, limit=NEWS_LIMIT, lang="mixed")
        top_news = payload.get("Top_news") or []
        if isinstance(top_news, list):
            top_news = top_news[:NEWS_LIMIT]
        return {
            "crypto": payload.get("crypto") or symbol,
            "Sentiment": payload.get("Sentiment"),
            "confidence": payload.get("confidence"),
            "rationale": payload.get("rationale"),
            "key_drivers": (payload.get("key_drivers") or [])[:5],
            "sentiment_method": payload.get("sentiment_method"),
            "Top_news": top_news,
            "news_count": payload.get("news_count"),
        }
    except Exception as exc:
        return {"error": str(exc), "crypto": symbol}


def get_crypto_news(crypto: str, limit: int = NEWS_LIMIT) -> Dict[str, Any]:
    symbol = normalize_crypto(crypto)
    if not symbol:
        return {"error": "crypto_required"}
    safe_limit = max(1, min(int(limit or NEWS_LIMIT), NEWS_LIMIT))
    try:
        payload = _fetch_crypto_news(crypto=symbol, limit=safe_limit, lang="mixed")
        items = payload.get("news_items") or []
        trimmed = []
        for item in items[:safe_limit]:
            trimmed.append(
                {
                    "title": item.get("title"),
                    "summary": (item.get("summary") or "")[:200],
                    "source": item.get("source"),
                }
            )
        return {
            "crypto": payload.get("crypto") or symbol,
            "news_items": trimmed,
            "sources_used": (payload.get("sources_used") or [])[:10],
        }
    except Exception as exc:
        return {"error": str(exc), "crypto": symbol}


def get_trade_bot_summary() -> Dict[str, Any]:
    try:
        dashboard = _api_setup()._get_trade_bot_dashboard()
        summary = dashboard.get("summary") or {}
        positions = dashboard.get("active_positions") or []
        return {
            "bot_status": dashboard.get("bot_status"),
            "summary": {
                "active_positions": summary.get("active_positions"),
                "closed_trades": summary.get("closed_trades"),
                "win_rate": summary.get("win_rate"),
                "realized_pnl_usd": summary.get("realized_pnl_usd"),
                "open_pnl_usd": summary.get("open_pnl_usd"),
            },
            "active_positions": positions[:5],
        }
    except Exception as exc:
        return {"error": str(exc)}


def get_chart_snapshot(context: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not context or not isinstance(context, dict):
        return {"error": "not_in_request"}
    chart = context.get("chart")
    if not chart:
        return {"error": "not_in_request"}
    candles_tail = chart.get("candlesTail") or chart.get("candles_tail") or []
    if isinstance(candles_tail, list):
        candles_tail = candles_tail[:15]
    return {
        "candlesSummary": chart.get("candlesSummary"),
        "candlesTail": candles_tail,
        "indicators": chart.get("indicators"),
    }


def get_market_context(context: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not context or not isinstance(context, dict):
        return {"error": "not_in_request"}
    market = context.get("market")
    if not market:
        return {"error": "not_in_request"}
    return market if isinstance(market, dict) else {"error": "not_in_request"}


def _is_tool_allowed(name: str, allowed_tools: List[str]) -> bool:
    if name in OPERATOR_ONLY_TOOLS and not operator_session.get():
        return False
    if name in ALWAYS_ALLOWED_TOOLS:
        return True
    return name in allowed_tools


def execute_tool(
    name: str,
    args: Optional[Dict[str, Any]],
    *,
    hints: Dict[str, Any],
    context: Optional[Dict[str, Any]],
    allowed_tools: List[str],
) -> Dict[str, Any]:
    args = args if isinstance(args, dict) else {}
    if not _is_tool_allowed(name, allowed_tools):
        return {"error": "tool_not_allowed", "tool": name}

    crypto = normalize_crypto(args.get("crypto") or hints.get("crypto"))
    model = args.get("model") or hints.get("model") or "CNN"
    profile = args.get("profile") or hints.get("profile") or "moderate"

    if name == "get_recommendation":
        return get_recommendation(crypto, model)
    if name == "list_latest_recommendations":
        return list_latest_recommendations(model, args.get("signal"))
    if name == "get_recommendation_history":
        return get_recommendation_history_tool(
            crypto,
            model,
            args.get("last_n", HISTORY_LIMIT),
            args.get("signal"),
        )
    if name == "get_target_stop":
        return get_target_stop(crypto, profile, model)
    if name == "get_crypto_news_sentiment":
        return get_crypto_news_sentiment(crypto)
    if name == "get_crypto_news":
        return get_crypto_news(crypto, args.get("limit", NEWS_LIMIT))
    if name == "get_trade_bot_summary":
        return get_trade_bot_summary()
    if name == "get_chart_snapshot":
        return get_chart_snapshot(context)
    if name == "get_market_context":
        return get_market_context(context)
    return {"error": "unknown_tool", "tool": name}
