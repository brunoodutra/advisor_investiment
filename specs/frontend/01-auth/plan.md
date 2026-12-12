# Plano técnico — Spec 01 Auth

## Pré-requisito: bootstrap mínimo do Vite (F0, só o necessário)
- `frontend/package.json` com Vite; multi-page: entradas `index.html` (landing), `login/index.html`, `dashboard/index.html`.
- `frontend/shared/tokens.css` com os tokens do roadmap §6; fontes Archivo e IBM Plex Mono via `@fontsource` (sem Google Fonts em runtime).
- `@supabase/supabase-js` por npm (sai o import por CDN).
- Dockerfile em dois estágios: build Node → Nginx servindo `dist/`. `nginx.conf` e `vercel.json`: servir `/login` e `/dashboard/` por diretório, sem cair no fallback da landing.
- Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (build-arg no compose); checagem no build que falha se a chave começar com `sb_secret_`.
- A landing e o dashboard continuam funcionando como estão; só trocam os links e o carregamento do Supabase.

## Módulos novos (`frontend/shared/auth/`)
| Arquivo | Responsabilidade |
|---|---|
| `client.js` | cria o cliente Supabase único (PKCE, `persistSession`, `detectSessionInUrl`); exporta `getClient()` e `isConfigured()` |
| `session.js` | `getUser()`, `onAuthChange(cb)`, `signOut()`; substitui `state.auth` e o evento `auth:changed` por uma API única |
| `errors.js` | `mapAuthError(error)` → `{code, message, recoverable}` em pt-BR, tabela por `error.code`/`status`; testável |
| `redirect.js` | `safeNext(raw)` valida caminho interno; `buildLoginUrl(next)` |
| `actions.js` | `signInPassword`, `signUp`, `signInGoogle`, `requestReset`, `updatePassword`, `resendConfirmation`; todas retornam `{ok, error}` já mapeado, com timeout |

## Página `/login` (`frontend/login/`)
- `index.html` semântico (form, labels, `aria-live`), `login.css` com tokens, `login.js` com máquina de estados simples: `idle → submitting → (error | success | verify-email)`, mais telas `reset-request`, `reset-update`.
- Um só ponto de render de erro; limpar o erro a cada nova tentativa ou edição de campo.
- Rodapé com Termos e Privacidade.

## Integração com o dashboard
- `dashboard/auth.js`: remover formulário, painel de config, `setAuthTab`, `showSupabaseConfigPanel`, `location.reload()`. Fica só: guarda de rota (`requireAuth(page)` → redireciona a `buildLoginUrl`), rótulo/botões da nav, logout, tratamento de sessão expirada (`SIGNED_OUT` / falha de refresh).
- Remover `#auth-page` de `dashboard/index.html` e o painel de config; remover `supabaseRuntimeConfig.js` e `supabase.local.js(.example)` e as chaves em `localStorage`.
- `script.js`/`userSettings.js`/`alerts.js`: trocar `auth:changed` e `state.auth` pela API de `session.js`.
- Landing: CTAs para `/login` e `/login?mode=signup`.

## Decisões técnicas
- **Mapeamento de erros por código**, não por texto da mensagem (o texto do Supabase muda). Códigos relevantes: `invalid_credentials`, `email_not_confirmed`, `user_already_exists`, `weak_password`, `over_request_rate_limit`, `over_email_send_rate_limit`, `signup_disabled`, `provider_disabled`, `validation_failed`; erros de rede viram `network`.
- **Anti-enumeração:** em "esqueci a senha" a mensagem de sucesso é sempre a mesma, exista ou não o e-mail.
- **OAuth:** `redirectTo = origin + '/login?next=...'`; o cliente com `detectSessionInUrl` conclui a troca do código e então a página redireciona. `access_denied` do Google → aviso neutro.
- **Sem estado global solto:** a sessão é lida do cliente Supabase; nav e guardas assinam `onAuthChange`.
- **next persistido** em `sessionStorage` antes de ir ao Google, para sobreviver ao retorno mesmo se o provedor descartar a query.

## Testes
- Unitários (Vitest): `errors.js` (tabela completa), `redirect.js` (casos de open redirect), `actions.js` com cliente mockado (timeout, erro de rede).
- E2E (Playwright), com Supabase mockado por interceptação de rede: senha errada → erro e novo envio funciona sem reload; login ok → redireciona e atualiza a nav; `next` malicioso; sessão expirada. Verificação manual do Google em ambiente com credenciais reais.
- Checagem de acessibilidade (axe) na página de login.

## Riscos
- Confirmação de e-mail ativa sem SMTP próprio limita envios no plano gratuito do Supabase → configurar SMTP antes de produção.
- Ordem de migração: o dashboard só pode perder o `#auth-page` depois de `/login` estar publicado e os CTAs trocados; fazer em PRs separados.
- Usuários com configuração antiga em `localStorage` (limpar chaves legadas no primeiro load).
