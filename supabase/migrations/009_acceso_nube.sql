-- MusicFees 2.4.0: cualquiera puede crear su cuenta con Google, pero la nube se usa solo con permiso.
-- Ejecuta este archivo una sola vez en Supabase → SQL Editor → New query → Run (después de 008).
--
-- · mf_profiles.cloud_access: false al registrarse. Mientras sea false, la cuenta guarda solo en su
--   dispositivo: no crea, no sube, no reclama canciones, no comparte y no sincroniza hojas en la nube.
-- · Lo cambia un administrador desde la app (Cuentas → Dar acceso a la nube), por la función mf-admin.
--   Nadie puede dárselo a sí mismo: mf_profiles no tiene permiso de escritura para nadie desde el navegador.
-- · Los administradores siempre tienen nube. Las cuentas que ya existían conservan el acceso.
-- · Quitar el acceso no borra nada: la cuenta sigue viendo y bajando sus canciones, pero no guarda cambios.
-- · Editar con un enlace de dúo que te mandó otra persona sigue funcionando: se guarda en la nube del dueño.

alter table public.mf_profiles add column if not exists cloud_access boolean not null default false;
update public.mf_profiles set cloud_access = true where cloud_access = false;

-- ¿Quien llama puede usar la nube?
create or replace function public.mf_can_cloud()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.cloud_access or p.is_admin from mf_profiles p where p.id = auth.uid()), false);
$$;
revoke all on function public.mf_can_cloud() from public, anon;
grant execute on function public.mf_can_cloud() to authenticated;

-- ---------- reglas de las tablas ----------
drop policy if exists "mis canciones: crear" on public.mf_songs;
drop policy if exists "mis canciones: editar" on public.mf_songs;
create policy "mis canciones: crear" on public.mf_songs for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.mf_can_cloud()));
create policy "mis canciones: editar" on public.mf_songs for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and (select public.mf_can_cloud()));

drop policy if exists "mis versiones: crear" on public.mf_versions;
create policy "mis versiones: crear" on public.mf_versions for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.mf_can_cloud())
    and exists (select 1 from public.mf_songs s where s.id = song_id and s.owner_id = (select auth.uid())));

drop policy if exists mf_stage_own on public.mf_stage;
drop policy if exists "hojas: ver" on public.mf_stage;
drop policy if exists "hojas: borrar" on public.mf_stage;
drop policy if exists "hojas: crear" on public.mf_stage;
drop policy if exists "hojas: editar" on public.mf_stage;
create policy "hojas: ver" on public.mf_stage for select to authenticated using (owner_id = (select auth.uid()));
create policy "hojas: borrar" on public.mf_stage for delete to authenticated using (owner_id = (select auth.uid()));
create policy "hojas: crear" on public.mf_stage for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.mf_can_cloud()));
create policy "hojas: editar" on public.mf_stage for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and (select public.mf_can_cloud()));

-- ---------- funciones ----------
create or replace function public.mf_create_song(p_title text, p_data text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'MF_LOGIN: Entra con tu cuenta para guardar en la nube.'; end if;
  if not mf_can_cloud() then raise exception 'MF_NOCLOUD: Tu cuenta todavía no tiene acceso a la nube. Pídeselo al administrador; mientras, todo se guarda en este dispositivo.'; end if;
  if p_data is null or length(p_data) > 20000000 then raise exception 'La canción es demasiado grande'; end if;
  insert into mf_songs (title, data, owner_id) values (left(coalesce(nullif(p_title, ''), 'Sin título'), 120), p_data, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.mf_create_song(text, text) from public, anon;
grant execute on function public.mf_create_song(text, text) to authenticated;

create or replace function public.mf_save_song(p_id uuid, p_title text, p_data text, p_expected_version bigint default null, p_token uuid default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_acc text; v_cur bigint;
begin
  if p_data is null or length(p_data) > 20000000 then raise exception 'La canción es demasiado grande'; end if;
  select s.version into v_cur from mf_songs s where s.id = p_id for update;
  if not found then raise exception 'MF_GONE: Esa canción ya no está en la nube.'; end if;
  v_acc := mf_access(p_id, p_token);
  if v_acc is null or v_acc = 'view' then raise exception 'MF_FORBIDDEN: Este enlace no permite guardar cambios en la canción.'; end if;
  if v_acc = 'owner' and not mf_can_cloud() then
    raise exception 'MF_NOCLOUD: Tu cuenta no tiene acceso a la nube en este momento. Tus cambios quedan en este dispositivo.';
  end if;
  if p_expected_version is not null and p_expected_version <> v_cur then
    raise exception 'MF_CONFLICT %: Alguien guardó otra versión de esta canción mientras editabas.', v_cur;
  end if;
  update mf_songs
     set title = left(coalesce(nullif(p_title, ''), title), 120), data = p_data, version = version + 1, updated_at = now()
   where id = p_id
  returning version into v_cur;
  return v_cur;
end $$;
revoke all on function public.mf_save_song(uuid, text, text, bigint, uuid) from public;
grant execute on function public.mf_save_song(uuid, text, text, bigint, uuid) to anon, authenticated;

create or replace function public.mf_claim_song(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entra con tu cuenta primero.'; end if;
  if not mf_can_cloud() then raise exception 'MF_NOCLOUD: Tu cuenta todavía no tiene acceso a la nube. Pídeselo al administrador.'; end if;
  update mf_songs set owner_id = auth.uid(), live_key = gen_random_uuid() where id = p_id and owner_id is null;
end $$;
revoke all on function public.mf_claim_song(uuid) from public, anon;
grant execute on function public.mf_claim_song(uuid) to authenticated;

create or replace function public.mf_share_create(p_song uuid, p_role text default 'edit', p_label text default '', p_days int default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_token uuid;
begin
  if auth.uid() is null then raise exception 'MF_LOGIN: Entra con tu cuenta primero.'; end if;
  if not mf_can_cloud() then raise exception 'MF_NOCLOUD: Tu cuenta todavía no tiene acceso a la nube. Pídeselo al administrador.'; end if;
  if not exists (select 1 from mf_songs where id = p_song and owner_id = auth.uid()) then
    raise exception 'MF_FORBIDDEN: Solo el dueño de la canción puede crear enlaces.';
  end if;
  if (select count(*) from mf_shares where song_id = p_song and revoked_at is null) >= 20 then
    raise exception 'Esta canción ya tiene 20 enlaces activos: quita alguno primero.';
  end if;
  insert into mf_shares (song_id, role, label, created_by, expires_at)
  values (p_song, case when p_role = 'view' then 'view' else 'edit' end, left(coalesce(p_label, ''), 60), auth.uid(),
          case when p_days is null then null else now() + make_interval(days => greatest(1, least(p_days, 365))) end)
  returning token into v_token;
  return v_token;
end $$;
revoke all on function public.mf_share_create(uuid, text, text, int) from public, anon;
grant execute on function public.mf_share_create(uuid, text, text, int) to authenticated;
