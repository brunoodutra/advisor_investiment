# CryptoDash Pro

Estrutura reorganizada do projeto:

- `index.html`: landing principal publicada na raiz
- `dashboard/`: SPA do dashboard
- `dashboard/docs/`: documentacao e notas do dashboard
- `docs/`: documentacao geral do projeto
- `supabase/`: schema SQL e recursos do banco
- `api/reco/`: proxy/serverless para recomendacoes

Documentos principais:

- [AUTH_SETUP.md](docs/AUTH_SETUP.md)
- [DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [ROADMAP.md](docs/ROADMAP.md)

Dashboard:

- entrada: [index.html](dashboard/index.html)
- docs tecnicas: [dashboard/docs](dashboard/docs/)

## Qualidade

- `npm run lint` (ESLint, config enxuta; Prettier disponível via `npm run format:check`, sem reformatação em massa)
- `npm run e2e`: Playwright sobre `vite preview` (build automático, sem Supabase/segredos). Requer `npx playwright install chromium` e libs de sistema do Chromium (`npx playwright install-deps`). Sem as libs, rode em container com a imagem `mcr.microsoft.com/playwright`.
