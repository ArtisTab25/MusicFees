-- 007: hojas de cifrado y repertorios de «Tocar en vivo» en la nube, para tenerlos en todos tus dispositivos.
-- Cada fila es de su dueño y nadie más la ve (no se comparten: cada músico tiene lo suyo; se manda copia).
-- Se borra con una lápida (deleted = true) para que el borrado llegue a los demás dispositivos.

create table if not exists public.mf_stage (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chart', 'setlist')),
  id text not null check (id ~ '^(hoja|rep)-[0-9a-f-]{36}$'),
  data jsonb not null check (pg_column_size(data) < 2000000),
  t bigint not null check (t > 0),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, kind, id)
);
create index if not exists mf_stage_owner_t on public.mf_stage (owner_id, t);

alter table public.mf_stage enable row level security;
drop policy if exists mf_stage_own on public.mf_stage;
create policy mf_stage_own on public.mf_stage for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.mf_stage from anon;
grant select, insert, update, delete on public.mf_stage to authenticated;

-- Límite por cuenta (las lápidas también cuentan, para no llenar la base borrando y creando).
create or replace function public.mf_stage_quota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.mf_stage where owner_id = new.owner_id) >= 3000 then
    raise exception 'MF_QUOTA: llegaste al límite de 3000 hojas y repertorios en la nube.';
  end if;
  return new;
end $$;
revoke all on function public.mf_stage_quota() from public, anon, authenticated;
drop trigger if exists mf_stage_quota on public.mf_stage;
create trigger mf_stage_quota before insert on public.mf_stage for each row execute function public.mf_stage_quota();

-- Al cambiar, se guarda la hora del servidor (la `t` es la del dispositivo, para decidir cuál gana).
create or replace function public.mf_stage_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Un dispositivo atrasado no pisa lo más nuevo: gana la `t` mayor.
  if new.t < old.t then return old; end if;
  new.updated_at := now(); return new;
end $$;
drop trigger if exists mf_stage_touch on public.mf_stage;
create trigger mf_stage_touch before update on public.mf_stage for each row execute function public.mf_stage_touch();
