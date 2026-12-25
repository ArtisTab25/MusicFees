-- 012 · Reportes de «Esto está mal» (Aprender y Laboratorio).
-- Los manda una cuenta que ya entró; la persona ve antes exactamente qué se envía. Solo quien reporta y los
-- administradores los leen. Se borran con la cuenta. Aplicarla no cambia nada de lo que ya funciona.
create table if not exists public.mf_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  version text not null default '' check (char_length(version) <= 20),
  what text not null check (char_length(what) between 1 and 300),
  note text not null default '' check (char_length(note) <= 1000),
  data jsonb not null default '{}' check (pg_column_size(data) <= 8000),
  image text check (image is null or (char_length(image) <= 200000 and image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  done boolean not null default false
);
create index if not exists mf_reports_user on public.mf_reports (user_id, created_at desc);
alter table public.mf_reports enable row level security;
revoke all on public.mf_reports from anon, authenticated;
grant select on public.mf_reports to authenticated;

create or replace function public.mf_is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select p.is_admin from mf_profiles p where p.id = auth.uid()), false);
$$;
revoke all on function public.mf_is_admin() from public, anon;
grant execute on function public.mf_is_admin() to authenticated;
drop policy if exists "reportes propios o del administrador" on public.mf_reports;
create policy "reportes propios o del administrador" on public.mf_reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.mf_is_admin()));

-- Enviar: hasta 20 al día por cuenta.
create or replace function public.mf_report_send(p_what text, p_note text default '', p_data jsonb default '{}', p_image text default null, p_version text default '')
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'MF_FORBIDDEN: Entra con tu cuenta para enviar el reporte.'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_report:' || auth.uid()::text));
  if (select count(*) from mf_reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'MF_LIMIT: Ya enviaste 20 reportes hoy. Este quedó guardado en tu equipo.';
  end if;
  insert into mf_reports (user_id, what, note, data, image, version)
    values (auth.uid(), left(p_what, 300), left(coalesce(p_note, ''), 1000), coalesce(p_data, '{}'), p_image, left(coalesce(p_version, ''), 20)) returning id into v;
  return v;
end $$;
revoke all on function public.mf_report_send(text, text, jsonb, text, text) from public, anon;
grant execute on function public.mf_report_send(text, text, jsonb, text, text) to authenticated;

-- Marcar como resuelto (administrador).
create or replace function public.mf_report_done(p_id uuid, p_done boolean default true)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not mf_is_admin() then raise exception 'MF_FORBIDDEN: Solo el administrador puede cerrar reportes.'; end if;
  update mf_reports set done = coalesce(p_done, true) where id = p_id;
end $$;
revoke all on function public.mf_report_done(uuid, boolean) from public, anon;
grant execute on function public.mf_report_done(uuid, boolean) to authenticated;
