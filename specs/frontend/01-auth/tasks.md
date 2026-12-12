# Tarefas — Spec 01 Auth

Legenda: [ ] pendente. Cada bloco é um PR.

## PR 1 — Bootstrap Vite e tokens
- [x] Criar `frontend/package.json`, `vite.config.js` multi-page (landing, login, dashboard)
- [x] `shared/tokens.css` (roadmap §6) e fontes locais (Archivo, IBM Plex Mono)
- [x] Dockerfile em dois estágios e ajuste do `docker-compose.yml` (build args `VITE_*`)
- [x] `nginx.conf` e `vercel.json` servindo `/login` e `/dashboard/`
- [ ] Landing e dashboard continuam idênticos funcionalmente (smoke manual no navegador; build e HTTP verificados)
- [x] Check de build contra `sb_secret_`

## PR 2 — Núcleo de auth (sem UI)
- [x] `client.js`, `session.js`, `redirect.js`, `errors.js`, `actions.js`, `password.js`
- [x] Testes unitários (errors, redirect, actions, password) — 57 testes, `npm test`

## PR 3 — Página /login
- [x] HTML semântico + CSS com tokens (duas colunas / mobile)
- [x] Entrar, Criar conta, estados de loading, validação inline, mostrar senha
- [x] Tela "Verifique seu e-mail" com reenvio
- [x] Recuperar senha e nova senha
- [x] Google OAuth (+ `next` em `sessionStorage`, `access_denied`)
- [x] Redirecionamento se já logado
- [x] Testes de integração com jsdom (13 cenários). Pendente: E2E em navegador real (Playwright) e axe — o Chromium local não tem as libs de sistema

## PR 4 — Integração com o dashboard e landing
- [x] `auth.js` enxuto, guarda de rota com `buildLoginUrl`, sessão expirada
- [x] Remover `#auth-page`, painel de config, `supabaseRuntimeConfig.js`, `supabase.local.js*`
- [ ] Migrar `state.auth`/`auth:changed` para `session.js` (adiado: `dashboard/auth.js` mantém `state.auth`, `auth:changed` e a API antiga como camada de compatibilidade sobre `shared/auth`; alerts.js e userSettings.js seguem inalterados)
- [x] CTAs da landing para `/login`
- [x] Limpar chaves legadas do `localStorage`

## Configuração externa (você)
- [ ] Provider Google no Supabase e OAuth Client no Google Cloud
- [ ] Redirect URLs (local, `:8080`, produção)
- [ ] SMTP e templates de e-mail em pt-BR
- [ ] Definir política de senha e se a confirmação de e-mail fica ativa

## Verificação final
- [ ] Os 11 critérios de aceite da spec
