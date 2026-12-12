# advisor_investiment (Docker)

Pipeline CNN → API → dashboard, com Trade Bot opcional (paper/real na Binance).

Serviços via Docker Compose:
- **frontend**: site + dashboard estático (Nginx). Painel do Trade Bot em `/dashboard/` (abas, KPIs, pause, emergency close).
- **api**: FastAPI (porta 8000) — recomendações, sentimento, chat e estado do bot (JSON em `backend/Trade_Bot/data/`).
- **inference**: geração contínua de sinais (Buy/Sell/Hold) em `backend/AI/Classification/Real_Time_Inference/Recommendations/`
- **trade_bot** (profile `bot`): executa sinais. Único processo que envia ordens à exchange. A API só enfileira comandos em `commands.json`.

## Pré-requisitos
- Docker + Docker Compose (plugin `docker compose`)

## Variáveis de ambiente

Crie um `.env` na raiz (mesma pasta do `docker-compose.yml`):

```env
# --- LLM (opcional, /chat) ---
OPENROUTER_API_KEY=
OPENROUTER_BASE_URL=
GROQ_API_KEY=
DEEPINFRA_API_KEY=
# DEEPINFRA_TOKEN=   # alias aceito (mesmo valor do token DeepInfra)
DEEPINFRA_BASE_URL=
OLLAMA_HOST=

# --- Trade bot ---
TRADING_MODE=PAPER
MARKET_MODE=FUTURES
PAPER_BALANCE=1000
BINANCE_API_KEY=
BINANCE_SECRET_KEY=

# Protege POST /trade_bot/* (toggle, config, emergency close).
# Sem este valor, as mutações ficam abertas (apenas para dev local).
TRADE_BOT_API_TOKEN=

# Origens do dashboard (CORS). Padrão: localhost:8080
FRONTEND_ORIGINS=http://localhost:8080,http://127.0.0.1:8080
```

Provedor ativo em `backend/LLM_chat/config/config.yaml` (`llm.provider`: `groq` | `openrouter` | `deepinfra`) + modelo em `llm.models.chat`. DeepInfra usa o endpoint OpenAI-compatible (`https://api.deepinfra.com/v1/openai`).

Não versionar chaves. Se vazou, rotacione.

No dashboard, se `TRADE_BOT_API_TOKEN` estiver definido na API, grave o mesmo valor no browser:

```js
localStorage.setItem('TRADE_BOT_API_TOKEN', 'seu-token')
```

(ou use `?tradeBotToken=` na URL). Detalhes do robô: [backend/Trade_Bot/README.md](backend/Trade_Bot/README.md).

## Subir tudo (servidor/PC)

Sobe **frontend + api + inference**:

```bash
docker compose up -d --build
```

URLs:
- Frontend: http://localhost:8080/
- Dashboard: http://localhost:8080/dashboard/
- API docs: http://localhost:8000/docs

## Subir com o bot (opcional)

```bash
docker compose --profile bot up -d --build
```

O bot só opera enquanto `bot_config.json` estiver `status: running` (toggle no dashboard). Fechamento emergencial e close por ativo são enfileirados e o bot executa **mesmo pausado**.

## Raspberry (API + inferência TFLite)

Nesta máquina o kernel é 64 bits (`uname -m` = `aarch64`) e o userland é 32 bits (`dpkg --print-architecture` = `armhf`, cliente Docker ELF 32 bits). Imagem `linux/arm64` não sobe: o processo morre com exit 159 por causa de `/etc/ld.so.preload` (`libarmmem` 32 bits). O compose da Pi **não** força `platform: linux/arm64`.

O frontend fica no PC (depois na Vercel). Na Pi sobem só API e inferência:

```bash
docker compose -f docker-compose.yml -f docker-compose.rpi.yml up -d --build api inference
```

`docker-compose.rpi.yml` troca a inferência para `backend/Dockerfile.inference.tflite`, define `MODEL_BACKEND=tflite` e monta a pasta de modelos do host em modo somente leitura. Assim um `.tflite` novo entra com `restart inference`, sem rebuild.

### Por que a imagem é Python 3.11 e piwheels

PyPI não publica wheel armv7 de numpy, pandas e scikit-learn para o Python desta imagem. O `uname -m` ainda diz `aarch64`, então um build from source configura o alvo errado e quebra. As duas Dockerfiles instalam com:

```bash
pip install --prefer-binary --extra-index-url https://www.piwheels.org/simple
```

piwheels tem wheel `cp311` `linux_armv7l`. Por isso a base é `python:3.11-slim`, não 3.10.

Pacotes de sistema que as wheels exigem e o `slim` não traz:

- `libopenblas0` — numpy (API e inferência)
- `libatomic1` — scipy, puxado pelo scikit-learn na inferência

`uvicorn` vai sem o extra `[standard]`. Esse extra puxa `uvloop`, e a versão atual não tem wheel armv7. O `ccxt` fica em `4.5.60` (`backend/Trade_Bot/requirements.txt`): a partir de `4.5.81` ele exige `uvloop==0.22.1`, que só tem wheel aarch64.

### Modelos

Não copie a pasta `models` inteira. A inferência TFLite usa, em `backend/AI/Classification/Experiments/Cryptos/models/`:

- `model_CNN_MultiHead_2D_crypto_{BTC,ETH,ADA,SOL,XRP}_last.tflite`
- `model_CNN_MultiHead_2D_crypto_{CRYPTO}_last/config.json`

`saved_model.pb`, `variables/`, `assets/` e `*_history.csv` são do treino Keras. Cada moeda carrega o próprio `.tflite`. Sem o arquivo, aquela moeda é pulada (a ADA ficou assim até o arquivo chegar). Git ignora `*.tflite` e essa pasta; a cópia é por `rsync`, não por `git pull`.

### Bot na Pi

O bot continua no profile `bot` e não sobe no comando acima. Padrão do projeto: `TRADING_MODE=PAPER` e `status: paused` em `bot_settings.yaml`. São dois interruptores independentes. Detalhe em [backend/Trade_Bot/README.md](backend/Trade_Bot/README.md).

```bash
docker compose --profile bot -f docker-compose.yml -f docker-compose.rpi.yml up -d trade_bot
```

No `.env`, não ponha comentário na mesma linha (`TRADING_MODE=REAL #PAPER`). O Compose pode tratar o texto inteiro como valor.

## GPU (NVIDIA / WSL2)

Se `nvidia-smi` funciona no WSL:

```bash
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build
```

Com o bot:

```bash
docker compose --profile bot -f docker-compose.yml -f docker-compose.gpu.yml up -d --build
```

## Logs e diagnóstico

```bash
docker compose ps
docker compose logs -f
docker compose logs -f api
docker compose logs -f inference
docker compose logs -f frontend
docker compose logs -f trade_bot
```

Heartbeat do loop do bot: campo `last_loop_at` em `backend/Trade_Bot/data/bot_config.json`.

## Parar tudo

```bash
docker compose down
```
