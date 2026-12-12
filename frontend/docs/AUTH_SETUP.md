# Configuração de autenticação (Supabase)

O login vive em `/login` (`frontend/login/`). A lógica compartilhada está em `frontend/shared/auth/`.

## Variáveis de build
Somente a **anon/publishable key** (pública por desenho). Nunca a service role (`sb_secret_`): o build falha se detectar.

- Dev: copie `frontend/.env.example` para `frontend/.env.local` e preencha.
- Docker: defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no `.env` da raiz (o `docker-compose.yml` repassa como build args).

## Painel do Supabase
**Authentication → URL Configuration**
- Site URL: URL principal (produção, ou `http://localhost:8080` enquanto não houver domínio).
- Redirect URLs: `http://localhost:5173/**`, `http://localhost:8080/**`, `https://SEU-DOMINIO/**`.

**Authentication → Providers**
- Google habilitado. No Google Cloud, o redirect autorizado é `https://<projeto>.supabase.co/auth/v1/callback`.
- Email: mínimo 8 caracteres e requisitos de maiúscula, minúscula, número e símbolo (mesma regra do formulário).

**Confirmação de e-mail e SMTP:** com confirmação ativa, configure SMTP próprio antes de produção (o envio padrão é limitado) e traduza os templates para pt-BR.
