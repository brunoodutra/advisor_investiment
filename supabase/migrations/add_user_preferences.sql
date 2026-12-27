-- Preferências de interface por usuário (hoje: estado do tour de primeiro acesso).
-- Lido/gravado pelo dashboard (frontend/dashboard/tour/storage.js) com o JWT do próprio usuário (RLS).
-- NÃO executar automaticamente: aplicar manualmente no SQL Editor (ver specs/frontend/03-shell/plan-setup.md, seção 5).
-- Sem esta tabela o tour continua funcionando: o estado fica só no localStorage do navegador.

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tour_status text not null check (tour_status in ('completed', 'skipped')),
  tour_version integer not null default 0 check (tour_version >= 0),
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

-- Cada usuário enxerga e escreve apenas a própria linha. Sem policy de delete (a linha some por cascade).
drop policy if exists user_preferences_select_own on public.user_preferences;
create policy user_preferences_select_own on public.user_preferences
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists user_preferences_insert_own on public.user_preferences;
create policy user_preferences_insert_own on public.user_preferences
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists user_preferences_update_own on public.user_preferences;
create policy user_preferences_update_own on public.user_preferences
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Privilégios mínimos: visitante (anon) não toca na tabela.
revoke all on public.user_preferences from anon;
grant select, insert, update on public.user_preferences to authenticated;
