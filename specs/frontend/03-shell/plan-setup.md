# Plano do usuário (free / premium / owner) — passo a passo

A API só libera `/trade_bot/*` e `/chat/reload-llm` por JWT se `profiles.plan` for `premium` ou `owner`.
O token compartilhado do operador continua valendo como alternativa.

## 1. Aplicar a migração
No Supabase: **SQL Editor** → colar `supabase/migrations/add_profiles_plan.sql` → Run.
Efeitos: coluna `plan` (padrão `free`), usuário comum perde UPDATE em `plan`/`email`/`user_id`
(só `name` e `updated_at`), trigger extra bloqueia troca de plano por não-admin; o cadastro novo sempre nasce `free`.

## 2. Marcar a sua conta como owner
No SQL Editor (roda como `postgres`, permitido pelo trigger):
```sql
update public.profiles set plan = 'owner' where email = '<seu-email>';
```
Verificar:
```sql
select user_id, email, plan from public.profiles where email = '<seu-email>';
```
Teste do bloqueio (logado como usuário comum, via client/REST): `update profiles set plan='owner'` deve falhar com permission denied.

## 3. Configurar a API
No `.env` (somente anon/publishable key, NUNCA service role):
`SUPABASE_URL=https://<projeto>.supabase.co` e `SUPABASE_ANON_KEY=<anon key>`.
Depois recriar o serviço `api` (`docker compose up -d --force-recreate api`).
O cache de plano na API dura até 60 s: mudança de plano leva até 1 min para valer.

## 4. Rollback
```sql
drop trigger if exists profiles_guard_plan on public.profiles;
drop function if exists public.guard_profile_plan();
grant update on public.profiles to authenticated;  -- restaura o estado anterior (policy por linha continua)
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles drop column if exists plan;
```
Remover `SUPABASE_URL`/`SUPABASE_ANON_KEY` do `.env` desliga o caminho por JWT (o token do operador segue funcionando).

## 5. Preferências do usuário (estado do tour de primeiro acesso)
Opcional: sem esta tabela o tour funciona igual, guardando o estado só no `localStorage` do navegador
(o servidor só faz o "já vi" acompanhar a conta entre dispositivos).

1. **Aplicar:** SQL Editor → colar `supabase/migrations/add_user_preferences.sql` → Run. Cria `public.user_preferences`
   (`user_id` pk → `auth.users`, `tour_status` `completed|skipped`, `tour_version`, `updated_at`) com RLS: cada usuário
   lê/insere/atualiza só a própria linha; `anon` não tem acesso.
2. **Conferir** (deve listar 3 policies): `select policyname from pg_policies where tablename = 'user_preferences';`
3. **Testar:** logado, concluir ou pular o tour; depois `select * from public.user_preferences;` (SQL Editor) mostra a linha.
   Em outro navegador com a mesma conta o tour não reaparece.
4. **Reabrir o tour:** menu da conta (desktop) ou "Mais" (celular) → "Ver o tour de novo". Não altera a linha até concluir/pular de novo.
5. **Forçar o tour para uma conta:** `delete from public.user_preferences where user_id = '<uuid>';` e recarregar.
6. **Novos passos:** subir `TOUR_VERSION` em `frontend/dashboard/tour/steps.js` e marcar os passos novos com `since: <nova versão>`;
   quem já viu o tour só vê os novos.
7. **Rollback:** `drop table if exists public.user_preferences;` (o tour volta a usar só o `localStorage`).
