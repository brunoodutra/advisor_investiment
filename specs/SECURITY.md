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

## Autorização por plano (F7 — servidor)
- `/trade_bot/*` e `/chat/reload-llm` (inclusive GET) aceitam: (a) token compartilhado `TRADE_BOT_API_TOKEN` (`X-Trade-Bot-Token` ou `Authorization: Bearer`), OU (b) `Authorization: Bearer <JWT Supabase>` de usuário com `profiles.plan` em `premium`/`owner`.
- Implementação: `backend/API/plan_auth.py`. Valida o JWT em `{SUPABASE_URL}/auth/v1/user` (header `apikey` = anon key) e lê o plano em `/rest/v1/profiles` com o próprio JWT (a RLS vale). Nunca usa service role.
- Respostas: 401 sem credencial/JWT inválido; 403 usuário válido sem plano; 503 serviço sem credenciais configuradas ou Supabase indisponível (fail closed, não cacheado).
- Cache em memória por SHA-256 do token: 60 s, máx. 512 entradas. JWT nunca é logado. Timeout de 3 s.
- Variáveis (serviço `api`): `SUPABASE_URL`, `SUPABASE_ANON_KEY` (vazias = caminho (b) desligado; (a) segue).
- Banco: `supabase/migrations/add_profiles_plan.sql` (coluna `plan`, UPDATE por coluna, trigger anti-escalada). Passo a passo em `specs/frontend/03-shell/plan-setup.md`.
- Limitação: o plano só é checado nessas rotas; o frontend continua só ocultando UI.
