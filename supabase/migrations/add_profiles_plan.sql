-- Plano do usuário (free/premium/owner) em public.profiles.
-- Lido pela API (backend/API/plan_auth.py) com o JWT do próprio usuário (RLS).
-- NÃO executar automaticamente: aplicar manualmente no SQL Editor (ver specs/frontend/03-shell/plan-setup.md).

alter table public.profiles
  add column if not exists plan text not null default 'free';

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles
  add constraint profiles_plan_check check (plan in ('free','premium','owner'));

-- 1) Usuário NÃO pode alterar o próprio plano.
-- A policy profiles_update_own (using/with check por user_id) continua valendo por linha,
-- mas permitia atualizar QUALQUER coluna. Restringimos por coluna (privilégio):
revoke update on public.profiles from authenticated, anon;
grant update (name, updated_at) on public.profiles to authenticated;
-- (email e user_id também ficam imutáveis pelo cliente; email é sincronizado pelo trigger de signup.)

-- 2) Defesa em profundidade: trigger bloqueia mudança de plan por quem não é service_role/postgres
-- (cobre o SQL Editor? Não: o SQL Editor roda como postgres e é permitido, por isso é o caminho do dono).
create or replace function public.guard_profile_plan()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.plan is distinct from old.plan
     and coalesce(nullif(auth.role(), ''), current_user) not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'plan nao pode ser alterado pelo usuario' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_plan on public.profiles;
create trigger profiles_guard_plan
before update on public.profiles
for each row execute procedure public.guard_profile_plan();

-- 3) Cadastro: handle_new_user NÃO lê plan de raw_user_meta_data (o usuário controla esse JSON).
-- Recriada explicitamente sem plan: o novo profile sempre nasce com o default 'free'.
-- No conflito (re-execução), plan NÃO é tocado.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (user_id) do update
    set email = excluded.email,
        name = excluded.name,
        updated_at = now();
  return new;
end;
$$;
