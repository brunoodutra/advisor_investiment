# Spec 01 — Autenticação (/login)

Status: rascunho · Depende de: decisões em [../00-roadmap.md](../00-roadmap.md)

## Contexto
O login atual vive dentro da SPA (`frontend/dashboard/auth.js`, `#auth-page` em `dashboard/index.html`). Problemas relatados: erros de login e necessidade de recarregar a página. Causas prováveis (a confirmar no passo 1 do plano): mensagens cruas do Supabase sem tradução ou limpeza entre tentativas; configuração Supabase em `localStorage` com `location.reload()` ao salvar; falha silenciosa no import do SDK via CDN; navegação pós-login dependente de `state.auth.redirectTo`.

## Objetivo
Entrada profissional e confiável: e-mail/senha e Google, sem nunca exigir recarregar a página, com erros claros em pt-BR.

## Fora de escopo
Planos/premium e vínculo com exchange (F7), GitHub/Apple, magic link, MFA.

## Requisitos funcionais
- **RF1** Página própria `/login`, com abas Entrar / Criar conta e parâmetro `?next=<rota interna>`. `next` só aceita caminhos relativos internos (sem `//`, sem esquema), senão cai em `/dashboard/`.
- **RF2** Entrar com e-mail e senha.
- **RF3** Criar conta com nome, e-mail, senha e aceite de Termos/Privacidade. Se a confirmação de e-mail estiver ativa, mostrar tela "Verifique seu e-mail" com reenvio (com intervalo mínimo entre reenvios).
- **RF4** Entrar/criar com Google (`signInWithOAuth`), retornando à rota de `next`.
- **RF5** Recuperar senha: pedir e-mail, enviar link, tela de nova senha ao voltar do link (`PASSWORD_RECOVERY`).
- **RF6** Mensagens de erro traduzidas e acionáveis, mapeadas por código de erro do Supabase (credenciais inválidas, e-mail não confirmado, usuário já existe, senha fraca, limite de tentativas, rede/timeout, provedor indisponível, erro desconhecido). Nunca expor texto cru em inglês; log técnico só no console.
- **RF7** Após login, redirecionar a `next` sem recarregar; nav do dashboard reflete o usuário na hora.
- **RF8** Se já logado ao abrir `/login`, redirecionar a `next`.
- **RF9** Logout limpa estado e sessão e mantém o usuário no dashboard em modo demonstração (o dashboard tem modo público limitado ao BTC). Sessão expirada no dashboard leva a `/login?next=<rota atual>` com aviso "Sua sessão expirou".
- **RF10** Remover o painel de configuração do Supabase (URL/anon key) da UI. Configuração vem de variáveis de build (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Sem config, a página mostra "Login indisponível no momento" (e erro técnico no console), sem formulário de chaves.
- **RF11** Landing e dashboard apontam para `/login` (CTAs "Entrar" e "Criar conta" com `?mode=signup`).

## Requisitos de UX/UI
Tokens e direção em [../00-roadmap.md](../00-roadmap.md) §6.
- **UX1** Layout em duas colunas no desktop: formulário + painel de marca com valor real do produto (sinais CNN, sentimento, chat); uma coluna no mobile.
- **UX2** CTA em latão com texto escuro; inputs em surface-2 com borda forte (≥3:1) e anel de foco de 2px; labels visíveis ligados por `for`/`id`.
- **UX3** Botão de envio mostra loading e desabilita campos durante a requisição; proteção contra duplo envio.
- **UX4** Validação inline ao sair do campo (e-mail válido, senha com mínimo definido pelo Supabase), foco vai ao primeiro campo inválido no envio.
- **UX5** Mostrar/ocultar senha; `autocomplete` correto (`email`, `current-password` no login, `new-password` no cadastro); campos com fonte ≥16px e alvos ≥44px no mobile.
- **UX6** Erros em região `aria-live="polite"`, junto ao formulário, sem culpar o usuário (ex.: "E-mail ou senha incorretos.").
- **UX7** Sinais de confiança verdadeiros: conexão criptografada, links de Termos e Privacidade, aviso "conteúdo educacional, não é recomendação". Nada de selos ou números que não existam.
- **UX8** Todo o texto em pt-BR, voz direta, botões com verbo ("Entrar", "Criar conta", "Enviar link"), mesmo nome da ação nos toasts.

- **RF12** Política de senha robusta: mínimo 8 caracteres, com maiúscula, minúscula, número e símbolo. Validação inline com checklist de requisitos e a mesma regra aplicada no Supabase (Authentication → Providers → Email → Minimum password length 8 e Password requirements: lowercase, uppercase, digits, symbols), porque a regra no frontend sozinha não protege a API. Habilitar também "Prevent use of leaked passwords" se o plano permitir.

## Requisitos não funcionais
- **RNF1** Segurança: só a anon key no frontend (manter a checagem de `sb_secret_` no build); `next` validado contra open redirect; sem tokens em logs; PKCE no fluxo OAuth.
- **RNF2** Acessibilidade: navegação completa por teclado, foco visível, contraste AA.
- **RNF3** Desempenho: `/login` não carrega Chart.js, TradingView nem módulos do dashboard.
- **RNF4** Resiliência: timeout e erro de rede do SDK tratados com mensagem e botão "Tentar de novo"; nenhum estado que exija F5.

## Critérios de aceite
1. Senha errada → mensagem pt-BR em até 1 s; o formulário continua utilizável, sem recarregar.
2. Após uma falha, tentar de novo com dados corretos entra normalmente.
3. Login válido → vai para `next` e a nav mostra o e-mail sem reload.
4. `next=https://evil.com` e `next=//evil.com` são ignorados e levam a `/dashboard/`.
5. Google: ida e volta restaura a sessão e a rota de origem; cancelar no Google volta ao formulário com aviso, sem erro técnico.
6. Conta nova com confirmação de e-mail → tela de verificação; reenvio respeita o intervalo.
7. Recuperação de senha completa o ciclo: pedir link → abrir link → definir nova senha → entrar.
8. Sem variáveis Supabase no build, `/login` mostra "indisponível" e nenhum campo de chaves.
9. Sessão expirada no dashboard → `/login?next=...` com aviso, e volta à rota após entrar.
10. Teclado: todo o fluxo é executável sem mouse; leitor de tela anuncia os erros.
11. `/login` não requisita bundles do dashboard (verificável na aba Network).

## Pré-requisitos externos (feitos por você)
- Habilitar o provider Google no Supabase (Authentication → Providers).
- Criar OAuth Client (tipo Web) no Google Cloud com o redirect do Supabase (`https://<projeto>.supabase.co/auth/v1/callback`).
- Cadastrar Site URL e Redirect URLs no Supabase para local, `localhost:8080` e produção.
- Decidir se a confirmação de e-mail fica ativa e configurar o SMTP para produção.
- Textos dos e-mails (confirmação, recuperação) em pt-BR.

## Questões abertas
- Domínio de produção para as redirect URLs.

