# Decisões delegadas — 2026-12-28

Base: leitura de specs e código; nada foi executado. Critério: não prometer o que não existe, proteger dinheiro real, menor esforço.

## Urgente

- **U1. Hoje uma conta `premium` comanda o bot real do dono.** `plan_auth.ALLOWED_PLANS` libera todo `/trade_bot/*` para `premium`, e só existe um bot. **Decisão: Trade Bot e `/chat/reload-llm` só para `owner`** (API e UI) até cada conta ter o seu bot (F7). O token do operador segue valendo.
- **U2. A correção de `trade-bot-real-protection-fix.md` não está no código:** em REAL, stop e alvo não chegam à Binance. Com `exit_policy=protection` (padrão do repositório) a venda da IA também é ignorada; com `confirm`, a saída exige 2 sinais contrários. O valor em uso no Raspberry não foi verificado. **Decisão: corrigir só código e testes offline, em git worktree separado**, pois `Trade_Bot/src` é montado no contêiner e um restart carregaria código parcial, que poderia vender SOL/XRP. Sem merge, deploy ou restart. Falha de proteção não vende sozinha.
- **U3. A tela do bot mostra um "Stop" que pode não estar na corretora.** **Decisão:** a API envia `protected` (existe `stop_loss_order_id`) em `active_positions`; se não for `true`, Stop e Alvo mostram "Planejado — não confirmado na corretora".

## Decisões

**1. Alertas: entregar a checagem mínima, sem backend.** O esquema já tem `enabled` e `last_triggered_at`.
- Só preço (≥ ou ≤), na Binance, com o painel aberto e intervalo próprio de 30 s. Visitante: só BTC, salvo no navegador. Alvo tem de ser > 0; ignorar preço ausente, zero ou antigo (`lastPrice ?? 0` dispararia "≤" falso).
- Disparo único: grava `enabled=false` e `last_triggered_at`. No Supabase, update condicional a `enabled=true`, e só avisa quem alterou a linha (evita duplicar entre abas). "Reativar" limpa a data.
- Permissão de notificação só no clique de salvar. `new Notification` em try/catch (falha em alguns celulares); aviso na tela sempre.
- Logado e o Supabase falhou: mostrar erro. Hoje diz "sucesso local", mas a lista não muda.
- Página: "Checamos o preço periodicamente (em geral, a cada 30 s a 1 min) enquanto o painel estiver aberto. Oscilações rápidas entre checagens podem não disparar. Com o painel fechado ou o aparelho suspenso, o alerta não dispara."
- Notificação: "BTC chegou a US$ X (alerta: ≥ US$ Y)". Status: Ativo · Pausado · Disparado em dd/mm hh:mm. Tour: "Defina um preço e avisamos quando ele for atingido, enquanto o painel estiver aberto."
- Landing: "Aviso no navegador quando o preço que você definiu for atingido, com o painel aberto."

**2. Landing x Trade Bot: o produto público não executa ordens; a automação é privada e não está à venda.** É o que diz o PRODUCT.md e combina com U1.
- Hero: "Aconselha — não envia ordens por você". Como funciona: "A ordem, se houver, é você quem envia na sua corretora."
- Rodapé: "Advisor de cripto: não é exchange e não envia ordens em nome dos usuários. Existe uma automação de uso privado do operador, não oferecida ao público. Criptoativos têm risco alto, inclusive de perda total. Conteúdo educacional, não é recomendação financeira." Incluir links para Termos e Privacidade (hoje ausentes). Não há FAQ; não criar.
- Termos: não execução, risco, e o e-mail da landing no lugar da "página de contato" inexistente. Privacidade: mensagens e contexto do chat vão a provedores de IA terceirizados; alertas ficam na conta ou no navegador.

**3. Chat: exigir conta gratuita, com bloqueio no servidor.** Cada mensagem custa LLM, e esconder só na UI não impede abuso.
- API: `/chat`, `/chat/stream` e `/chat/reset` aceitam token do operador ou JWT válido de qualquer plano. Checagem nova só em `/auth/v1/user` (não usar `check_bearer`: ele lê `plan` e daria 503 sem a migração), com cache e limite por usuário. Supabase fora ou não configurado = 503, salvo `CHAT_ALLOW_ANONYMOUS=true` (só dev).
- UI: visitante abre o chat e vê "O chat usa IA e precisa de uma conta gratuita.", com Criar conta e Entrar. 401: "Sua sessão expirou. Entre de novo." 503: "Chat indisponível agora."
- Landing: sob "Abrir chat no painel", "Precisa de conta gratuita".

**4. Entrada: implementar.** `/last_recommendation` já devolve `Price`, `Date` e `Time`. Mostrar "Entrada (preço do sinal)" com data/hora ao lado de Alvo e Stop, no card e na página do ativo. Preço ausente ou 0 vira "—", nunca o preço atual.

**5. Market Exit: sem dado suficiente, sem número.** Cada indicador engole o próprio erro e o total cai em 50, "Risco Moderado"; tirar só o `catch` não basta.
- Peso válido < 60%: `score: null` e "Indisponível", no card e na página. De 60 a 99%: "Parcial: N de 8 indicadores".
- MVRV, Puell e NUPL usam só preço: rotular "aproximação por preço" e remover "on-chain" e "eficácia histórica". Apagar `estimatedHashRate` (não usado). Exibir os pesos realmente usados (a tela mostra outros). `calculateRSI` usa as variações mais antigas; usar as recentes.
- Landing: "Oito indicadores de mercado, alguns aproximados a partir do preço, somam um score de 0 a 100."

**6. F7: agora só spec e guard-rails; nenhuma chave de usuário é coletada** (nem formulário nem tabela), porque um vazamento custaria dinheiro de terceiros.
- Alvo: chave cifrada por conta, com chave mestra em KMS fora do banco; só um executor isolado decifra, e a API apenas enfileira. Um bot, estado e fila por conta. Recusar chave com saque ou transferência; só spot; IP fixo obrigatório (um Raspberry doméstico pode não ter). Limites de perda, parada geral, revogação e auditoria.
- Fases: U1+U2 → paper por conta → real só do dono → convidados com limite baixo → público.
- Riscos para o advogado: se executar ordens ou vender sinais exige autorização (CVM, Banco Central); responsabilidade por falha de stop, vazamento e indisponibilidade; LGPD; termos da Binance.

**7. CSP `script-src`: em etapas, depois de A e B e antes de publicar.** Hash não cobre os 19 handlers `onclick`/`onchange` do dashboard. Ordem: empacotar as libs de CDN pelo Vite (Chart.js está sem versão fixa) → trocar handlers por `addEventListener` → mover os 2 scripts da landing para arquivos (o de retorno do login roda primeiro) → `Report-Only` → aplicar no Nginx e em `vercel.json`. Sem nonce (site estático); SRI só se sobrar CDN.

## Backlog (por prioridade)

| # | Item | Classe | Pacote |
|---|---|---|---|
| 1 | U2: código e testes offline do bot | FAZER AGORA; deploy PRECISA DO DONO | P |
| 2 | U1, U3 e chat com conta (decisão 3) | FAZER AGORA | E + B |
| 3 | Alertas, Entrada, Market Exit (1, 4, 5) | FAZER AGORA | B |
| 4 | Textos da landing, termos, privacidade | FAZER AGORA; revisão jurídica PRECISA DO DONO | A |
| 5 | README raiz: `?tradeBotToken=` e "sem token fica aberto" estão errados | FAZER AGORA | C |
| 6 | Modais: `role=dialog`, foco preso e devolvido, Esc, rótulos | FAZER AGORA | B |
| 7 | "Owner" → "Operador"; tour devolve a página e o ativo de antes | FAZER AGORA | B |
| 8 | ESLint/Prettier (só config, sem reformatar em massa); E2E Playwright de login e dashboard com rede simulada (rodar pode exigir libs do Chromium) | FAZER AGORA | C |
| 9 | Remover `main_site/` (com `index_2.html`), `dashboard/dev/` e docs obsoletos; links `file:///b:/` | FAZER AGORA | C |
| 10 | Specs de F7 e CSP; corrigir docs que dão o bot a `premium` | FAZER AGORA | D |
| 11 | Antes de publicar: CSP; fechar `/docs` e a porta 8000 (criar `/health` antes, o healthcheck usa `/docs`) | DEPOIS | – |
| 12 | Modo informado pelo próprio bot; alertas com painel fechado; layout na conta (exige migração); tema claro; rotas; Portfólio; `console.log` | DEPOIS | – |

## Pacotes

Os 4 pedidos não cobriam backend e se sobrepunham nos modais. Ajuste: modais em B; novos E (API) e P (bot).

| Pacote | Pode tocar | NÃO pode |
|---|---|---|
| **A** Landing | `frontend/index.html` (menos o 1º `<script>`), `terms.html`, `privacy.html` | o resto |
| **B** Dashboard | `frontend/dashboard/**` exceto `docs/`, `dev/`, `package.json`; `shared/auth/plan.js` e seu teste | landing, `frontend/package.json`, backend |
| **C** Qualidade e docs | `frontend/package.json` e lock, configs de lint/Playwright, `frontend/e2e/`, `main_site/`, `frontend/docs/`, `dashboard/docs/`, `dashboard/dev/`, READMEs da raiz e do frontend, `.gitignore` | código-fonte (só relata lint), `vite.config.js`, backend |
| **D** Specs | `specs/**`, incluindo `SECURITY.md`, `plan-setup.md`, roadmap e `onboarding-tour.md` | este arquivo, `trade-bot-real-protection-fix.md`, código |
| **E** API | `backend/API/**`, `docker-compose.yml` (só `CHAT_ALLOW_ANONYMOUS`) | `backend/Trade_Bot/**` |
| **P** Bot | `backend/Trade_Bot/src/**` e `tests/**`, em worktree e branch próprios | árvore principal, `data/`, `.env`, Binance, Raspberry |

Paralelo: A, B, D, E, P. Em C, docs já; `npm install` e E2E depois de B. Nomear `e2e/*.e2e.js` com `testMatch`, senão o Vitest os executa. **A, B e E entram juntos.** Sem push, deploy, restart ou uso de chaves.

## Perguntas para o dono

1. SOL e XRP (no registro de 2026-12-21, abaixo do stop planejado e sem stop na corretora): vender, manter ou pôr stop manual? **Responder antes de atualizar o bot.**
2. Se a proteção falhar numa compra nova: manter a posição e avisar (padrão adotado) ou vender a mercado?
3. Quando atualizar o Raspberry e quem acompanha o primeiro ciclo? O endereço é `192.168.15.25`? Qual `exit_policy` está ativa lá?
4. A API tem `SUPABASE_URL` e `SUPABASE_ANON_KEY`? (sem elas, o chat responde 503). `add_profiles_plan.sql` foi aplicada e sua conta está como `owner`? (sem isso, o bot some da sua tela).
5. Quem revisa juridicamente termos, privacidade e F7? O e-mail `contato@aiinvestadvisor.com` é monitorado?
6. Confirma o Trade Bot privado até o F7? Isso adia a decisão de 2026-12-12 ("só para contas premium").
