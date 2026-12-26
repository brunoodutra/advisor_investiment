# Trade Bot em modo REAL: compras nunca são reconhecidas e nunca recebem stop

Documento de passagem para o agente que vai corrigir. Escrito em 2026-12-26. Tudo abaixo foi verificado lendo o código e os dados, sem alterar o bot e sem falar com a Binance.

## Regras que valem para toda a tarefa

- O bot opera **dinheiro real** (`TRADING_MODE=REAL`, `MARKET_MODE=SPOT`), num Raspberry (provavelmente `192.168.15.25`; o usuário ainda não confirmou).
- **Não faça deploy, não reinicie o bot e não toque no Raspberry.** Entregue só código e testes no repositório. O usuário decide quando e como atualizar.
- **Não use as chaves da Binance do `.env`** e não chame a API da Binance (nem ordens, nem saldo). Todo teste é offline, com uma exchange falsa. Para checar a biblioteca, use `docker run --network none`.
- Não edite o `.env` e não imprima segredos.
- Não faça push nem abra PR sem aprovação. Branch atual: `feature/tradebot-ui`; crie uma branch própria para a correção.
- Responda ao usuário em português.

## Causa raiz (confirmada)

### 1. A compra nunca sai de PENDING

`backend/Trade_Bot/src/trade_manager.py`, em `sync_state`, compara o status da ordem com `"FILLED"`, `"CANCELED"`, `"REJECTED"` e `"EXPIRED"` (linhas 153 e 178). O mesmo vale para as ordens de stop e alvo (linhas 199 e 218).

Em modo REAL, `exchange.get_order` devolve o resultado do `ccxt.fetch_order`, que usa status unificados em minúsculas. Medido na ccxt 4.5.60:

| Binance | ccxt |
|---|---|
| NEW | open |
| FILLED | closed |
| CANCELED | canceled |
| REJECTED | rejected |
| EXPIRED | expired |

Só o modo PAPER devolve `"FILLED"` (o código simulado em `exchange_client.py` escreve esse valor). Por isso o modo simulado funciona e o real não.

Consequência: a compra real fica `PENDING` para sempre, então `place_protection_orders` nunca roda e **nenhuma posição real jamais teve stop ou alvo na Binance**. A posição só sai por sinal contrário da IA (`REVERSAL`), e com `exit_policy=confirm` isso exige 2 sinais seguidos.

Evidência no histórico local (`backend/Trade_Bot/data/order_history.json`), eventos de ordens reais (IDs sem prefixo `paper_`): 44 `ENTRY_ACCEPTED`, **0 `ENTRY_FILLED`**, **0 `SPOT_PROTECTION_CREATED`**. Nas posições fechadas, `stop_loss` e `take_profit` estão `null`.

### 2. O envio do stop também está quebrado

`exchange_client.create_oco_order` (modo real) chama `self.exchange.create_order(symbol, "OCO", ...)`. A ccxt 4.5.60 rejeita isso, testado offline: `InvalidOrder: binance OCO is not a valid order type for the SOL/USDT market`.

Hoje isso fica escondido pelo item 1. Se só o item 1 for corrigido, o `except` de `place_protection_orders` chama `close_position_market(trade, reason="PROTECTION_FAILED")`, **que vende a posição a mercado**.

### 3. Rótulo de modo errado na tela (já corrigido)

A API não recebia `TRADING_MODE` e `MARKET_MODE` no `docker-compose.yml` e mostrava PAPER/FUTURES por padrão. Corrigido no commit `05d9dc3`. Só vale no Raspberry depois que ele atualizar o código e recriar o serviço `api`.

## Estado conhecido das posições (consulta de 2026-12-21)

| Ativo | Entrada | Stop planejado | Preço | Situação |
|---|---|---|---|---|
| SOLUSDT | 118,35 (2026-09-29) | 116,51 | cerca de 57,8 | PENDING, cerca de −$113 |
| XRPUSDT | 0,9521 (2026-12-02) | 0,9375 | cerca de 0,75 | PENDING, cerca de −$51 |

As duas já passaram do stop planejado. **Se uma versão corrigida do bot fosse ligada agora**, ela tentaria armar a proteção dessas duas, a proteção falharia e o bot as venderia a mercado, realizando cerca de $164 de prejuízo. O usuário ainda não decidiu o que fazer com elas. O item 3 abaixo existe para impedir isso.

## O que fazer

### 1. Normalizar o status das ordens

Crie um helper único (por exemplo `normalize_order_status(raw)`) que aceite as duas grafias e devolva um conjunto fixo: `FILLED`, `OPEN`, `PARTIALLY_FILLED`, `CANCELED`, `REJECTED`, `EXPIRED`. Considere `closed` como `FILLED`, `canceled`/`cancelled` como `CANCELED`, e entradas em maiúsculas ou com espaços.

Use o helper em **todos** os pontos de `trade_manager.py` que comparam status de ordem: linhas 153, 178, 199 e 218. Para `closed`, confira também que a quantidade executada (`filled`) é maior que zero antes de tratar como executada; uma ordem `closed` com `filled == 0` não é compra.

Ordem parcialmente executada (`PARTIALLY_FILLED`, ou ccxt `open` com `filled > 0`): decida e documente o comportamento. O mínimo aceitável é não armar proteção sobre a quantidade errada e registrar um evento.

### 2. Enviar o stop e o alvo no formato correto

Substitua a chamada `create_order(..., "OCO", ...)` pela chamada que a Binance e a ccxt realmente aceitam para uma lista de ordens OCO no spot. A Binance tem o endpoint novo `POST /api/v3/orderList/oco` (parâmetros `aboveType`, `belowType` etc.) e o antigo `/order/oco` está descontinuado. Pesquise no código-fonte instalado da ccxt (`implicit API`, como `privatePostOrderListOco`) e na documentação da Binance, e confirme qual a versão instalada realmente expõe. Se a ccxt não tiver método unificado, use o método implícito.

- A requisição deve ser verificada **offline**: monte os parâmetros, inspecione o que seria enviado, sem rede. A prova de que o formato antigo falha está no comando abaixo; faça um equivalente para o novo.
- O parsing das respostas (`orderReports` / `orders`) deve gerar o `stop_loss_order_id` e o `take_profit_order_id` que o resto do código espera. Confira os nomes dos campos na resposta documentada.
- A versão da ccxt do Raspberry pode ser diferente da do container `api` usado nos testes. Registre a versão testada e peça ao usuário para conferir a do Raspberry (`pip show ccxt` dentro do container do bot).
- Se o OCO continuar inviável, a alternativa é uma ordem de stop-limit isolada mais acompanhamento do alvo por software. Só vá por aí se registrar o motivo.

### 3. Não vender sozinho posição que já passou do stop

Em `place_protection_orders` (e no caminho do `except`), antes de tentar armar proteção, compare o preço atual com `stop_loss_price`. Se o preço já está além do stop (para compra: preço menor ou igual ao stop):

- **não** envie ordem e **não** chame `close_position_market`;
- registre um evento novo (por exemplo `PROTECTION_SKIPPED_PAST_STOP`) com preço, stop e motivo;
- marque o trade para decisão humana e mantenha a posição, sem repetir o aviso a cada ciclo (um aviso por trade, ou a cada N horas).

Além disso, a falha de proteção em geral (`SPOT_PROTECTION_FAILED`) **não deve vender sozinha**. O comportamento atual (vender a mercado quando o stop falha) é uma decisão de risco do usuário: pergunte a ele se mantém, e por padrão deixe a posição aberta e registre o erro de forma bem visível.

### 4. Aplicar a correção às posições antigas com cuidado

As posições que já estão `PENDING` (SOL e XRP) vão ser lidas como executadas na primeira rodada depois da correção. Isso é correto, mas o passo 3 precisa impedir a venda. Teste esse caminho exato: estado PENDING antigo, ordem `closed`, preço abaixo do stop.

### 5. Verificar também

- O que acontece com compras reais antigas que ficaram PENDING e foram fechadas por `REVERSAL` (o histórico tem 3 `POSITION_NOT_FOUND` e 5 `STALE_REAL_STATE_CLOSED`): confirme que a correção não muda esse comportamento.
- `process_signal` (a partir da linha ~700 de `trade_manager.py`) e o resto do arquivo: procure outras comparações de status ou suposições do modo simulado.
- No fluxo de entrada de `process_signal`, o registro `status: "PENDING"` (linha ~929) continua válido.

## Testes obrigatórios (adicione em `backend/Trade_Bot/tests/`)

Use uma exchange falsa (sem rede, sem chaves). Já existem `test_exit_policy.py` e `test_position_size.py` como modelo.

1. Ordem de entrada com status `closed` e `filled > 0`: o trade vai para OPEN e a proteção é armada.
2. Ordem de entrada `canceled`/`rejected`/`expired`: o trade fecha como não executado.
3. Ordem de entrada `closed` com `filled == 0`: não vira OPEN.
4. Ordens de stop ou alvo `closed`: o trade fecha com o motivo certo e cancela a outra perna.
5. Entrada normal, preço acima do stop: a ordem de proteção correta é enviada (verifique os parâmetros da requisição na exchange falsa).
6. **Posição já abaixo do stop (o caso de SOL e XRP): nenhuma venda é enviada**, o evento novo é registrado e a posição continua aberta.
7. Falha ao enviar a proteção em posição normal: segue a decisão do usuário (por padrão, não vende), e o erro é registrado.
8. O modo PAPER continua passando como antes (rode os testes existentes).
9. O helper aceita as duas grafias e valores estranhos (`None`, vazio, maiúsculas e minúsculas).

Como rodar os testes de backend neste repositório:

```
docker run --rm --entrypoint sh -v "$PWD/backend:/app/backend" -w /app/backend advisor_investiment-api:latest -c "pip install -q pytest; python -m pytest Trade_Bot/tests -q -p no:cacheprovider"
```

Como provar que o formato antigo do OCO falha (sem rede):

```
docker run --rm --network none --entrypoint python advisor_investiment-api:latest -c "
import ccxt
e=ccxt.binance()
m={'id':'SOLUSDT','symbol':'SOL/USDT','base':'SOL','quote':'USDT','spot':True,'type':'spot','contract':False,'linear':None,'inverse':None,'swap':False,'future':False,'option':False,'margin':False,'precision':{'amount':0.001,'price':0.01},'limits':{},'info':{'orderTypes':['LIMIT','LIMIT_MAKER','MARKET','STOP_LOSS_LIMIT','TAKE_PROFIT_LIMIT']}}
e.set_markets([m])
print(e.create_order_request('SOL/USDT','OCO','sell',1.0,124.9,{'stopPrice':'116.5','stopLimitPrice':'116.5','stopLimitTimeInForce':'GTC'}))"
```

## O que entregar ao usuário

- Código e testes em uma branch, sem deploy.
- Uma nota curta com: a versão da ccxt testada, a decisão sobre venda automática quando a proteção falha, e o procedimento de atualização do Raspberry.
- Procedimento sugerido para o Raspberry: **primeiro** o usuário decide sobre SOL e XRP (vender, manter ou colocar stop manual na Binance); só depois atualiza o código e reinicia o bot; e observa o primeiro ciclo no log, sem deixar sem acompanhamento.

## Melhoria recomendada: o modo exibido deve vir do próprio bot

A tela mostra o modo (REAL/PAPER, SPOT/FUTURES) lido de `environment` no `/trade_bot/dashboard`. Hoje a API calcula isso das variáveis do **container dela** (`_get_trade_bot_environment` em `backend/API/API_setup.py`), e não do bot. Quando essas variáveis faltam, ela assume PAPER + FUTURES e a tela **mostra modo simulado com dinheiro real**. Isso aconteceu em 2026-12-26.

Faça o bot gravar o modo que ele realmente usa ao iniciar (por exemplo `state.patch_config({"trading_mode": ..., "market_mode": ...})` em `main.py`, junto de `last_loop_at`) e faça a API devolver esse valor em `environment`, usando as variáveis do container só como alternativa. Teste os dois caminhos. Em caso de divergência ou ausência, a API deve devolver o modo como `unknown`, e a tela deve mostrar "Modo não confirmado" em vez de PAPER.

## Problemas relacionados, fora do escopo desta correção

- A API do Raspberry roda uma versão antiga: leitura e comandos (`/trade_bot/toggle`, `/trade_bot/emergency_close`, `/trade_bot/positions/close`) ficam abertos para a rede se `TRADE_BOT_API_TOKEN` não estiver definido. A versão nova deste repositório exige o token (branch `feature/tradebot-ui` e anteriores, ainda sem merge).
- A saída por `exit_policy=confirm` exige 2 sinais contrários seguidos, e com a correção do status ela passa a coexistir com stop e alvo reais. Reavalie se os parâmetros de risco (`risk_per_trade`, stop de 2% padrão em `_protection_levels`) ainda fazem sentido.
