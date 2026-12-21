# Segurança — auditoria de 2026-12-20

## Configuração obrigatória
- `TRADE_BOT_API_TOKEN` no `.env` da raiz (gere com `openssl rand -hex 32`). Sem ele, `/trade_bot/*` e `/chat/reload-llm` respondem 503.
- No navegador do operador, uma única vez: `.../dashboard/#tradeBotToken=SEU_TOKEN` (o token é salvo e removido da URL).
- `TRADE_BOT_ALLOW_UNAUTHENTICATED=true` abre tudo sem token: só para desenvolvimento local.

## Corrigido
- `/trade_bot/*` exige token também em GET (antes qualquer um lia posições e configuração); fechado quando não há token configurado; comparação em tempo constante.
- Tool do chat com dados do bot só para quem envia o token.
- `/chat/reload-llm` protegido; limite de requisições e de tamanho no chat; erro interno não é mais enviado ao cliente.
- URL da API e token não vêm mais de query string/localStorage em produção (um link malicioso capturava o token).
- Escape de HTML em alertas, sinal histórico e logs; links de notícias só `http(s)`.
- Cabeçalhos no Nginx (nosniff, anti-iframe, referrer, permissions, CSP parcial).

## Segredos no git
- As chaves atuais (Binance, Groq, OpenRouter, Ollama) **não** estão no GitHub (histórico remoto verificado).
- Elas **estão** em duas branches locais: `backup-com-secrets` e `desing_refactor`. Nunca as envie (`git push --all` / `--mirror` enviaria).

## Pendente
- Autorização por usuário e plano no servidor (validar JWT do Supabase): F7. Até lá, o token é de um único operador e fica no `localStorage`.
- CSP `script-src` e SRI/empacotamento das bibliotecas de CDN. O script inline de retorno do login em `frontend/index.html` vai precisar de hash ou nonce.
- `/docs` da API público; porta 8000 exposta na rede local.
- Limite do chat é por IP e por processo (2 workers); atrás de proxy, todos contam como um IP.
- Vercel: os cabeçalhos do Nginx não se aplicam lá.
