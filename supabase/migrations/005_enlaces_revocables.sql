-- MusicFees 1.5: enlaces del dúo que se pueden quitar, guardado sin pisar cambios ajenos y cuotas.
-- Ejecuta este archivo una sola vez en Supabase → SQL Editor → New query → Run (después de 001, 003 y 004).
--
-- · Antes, quien tuviera el id de una canción la podía leer y sobrescribir para siempre, aunque tuviera
--   dueño. Ahora el enlace lleva una llave aparte (mf_shares.token) que el dueño puede quitar.
-- · Las canciones viejas sin dueño siguen abriéndose con el enlace de siempre; al reclamarlas
--   (mf_claim_song) pasan a necesitar llave.
-- · mf_save_song compara la versión: si alguien guardó antes, avisa en vez de pisar su trabajo.
-- · Para crear en la nube hace falta cuenta, y cada cuenta tiene un tope (canciones y espacio) para que
--   nadie llene los 500 MB gratis de la base.
-- La app 1.4.x sigue funcionando con esta base (abre y guarda sus canciones; ya no crea sin cuenta).

-- ---------- tamaño máximo por canción: 20 MB de texto (antes 8; ya hay canciones de 12 MB) ----------
alter table public.mf_versions drop constraint if exists mf_versions_data_check;
alter table public.mf_versions add constraint mf_versions_data_check check (length(data) <= 20000000);

-- ---------- enlaces ----------
create table if not exists public.mf_shares (
  token uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.mf_songs (id) on delete cascade,
  role text not null default 'edit' check (role in ('edit', 'view')),
  label text not null default '' check (length(label) <= 60),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);
create index if not exists mf_shares_song_idx on public.mf_shares (song_id);
alter table public.mf_shares enable row level security;
drop policy if exists "enlaces: ver los de mis canciones" on public.mf_shares;
create policy "enlaces: ver los de mis canciones" on public.mf_shares for select to authenticated
  using (exists (select 1 from public.mf_songs s where s.id = song_id and s.owner_id = (select auth.uid())));
revoke all on public.mf_shares from anon, authenticated;
grant select on public.mf_shares to authenticated;

-- Qué puede hacer quien llama con esta canción: 'owner', 'edit', 'view' o null (nada).
create or replace function public.mf_access(p_id uuid, p_token uuid)
returns text
language sql stable security definer set search_path = public as $$
  select case
    when s.owner_id is not null and s.owner_id = auth.uid() then 'owner'
    when s.owner_id is null then 'edit'
    else (select sh.role from mf_shares sh
           where sh.token = p_token and sh.song_id = s.id and sh.revoked_at is null
             and (sh.expires_at is null or sh.expires_at > now())
           order by (sh.role = 'edit') desc limit 1)
  end
  from mf_songs s where s.id = p_id;
$$;
revoke all on function public.mf_access(uuid, uuid) from public, anon, authenticated;

-- ---------- cuotas ----------
-- 300 canciones y 120 MB por cuenta (canciones + versiones en la nube), medido como ocupa en disco
-- (Postgres comprime el texto: una canción de 12 MB ocupa ~0,5 MB). Tres cuentas caben en el plan gratis.
create or replace function public.mf_quota()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner uuid := new.owner_id; v_used bigint; v_count int;
begin
  if v_owner is null then return new; end if;
  if tg_op = 'UPDATE' and new.data is not distinct from old.data and new.owner_id is not distinct from old.owner_id then return new; end if;
  select coalesce(sum(pg_column_size(data)), 0) into v_used from mf_songs
   where owner_id = v_owner and (tg_table_name <> 'mf_songs' or id <> new.id);
  v_used := v_used + coalesce((select sum(pg_column_size(data)) from mf_versions where owner_id = v_owner), 0);
  -- La canción nueva todavía no está comprimida: se cuenta entera (de más, nunca de menos).
  if v_used + octet_length(new.data) > 120 * 1024 * 1024 then
    raise exception 'MF_QUOTA: Tu cuenta llegó a 120 MB en la nube. Borra versiones o canciones que ya no uses.';
  end if;
  if tg_table_name = 'mf_songs' and tg_op = 'INSERT' then
    select count(*) into v_count from mf_songs where owner_id = v_owner;
    if v_count >= 300 then raise exception 'MF_QUOTA: Tu cuenta llegó a 300 canciones en la nube.'; end if;
  end if;
  return new;
end $$;
revoke all on function public.mf_quota() from public, anon, authenticated;
drop trigger if exists mf_songs_quota on public.mf_songs;
create trigger mf_songs_quota before insert or update on public.mf_songs for each row execute function public.mf_quota();
drop trigger if exists mf_versions_quota on public.mf_versions;
create trigger mf_versions_quota before insert on public.mf_versions for each row execute function public.mf_quota();

-- ---------- crear, abrir y guardar ----------
create or replace function public.mf_create_song(p_title text, p_data text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'MF_LOGIN: Entra con tu cuenta para guardar en la nube.'; end if;
  if p_data is null or length(p_data) > 20000000 then raise exception 'La canción es demasiado grande'; end if;
  insert into mf_songs (title, data, owner_id) values (left(coalesce(nullif(p_title, ''), 'Sin título'), 120), p_data, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

drop function if exists public.mf_get_song(uuid);
create or replace function public.mf_get_song(p_id uuid, p_token uuid default null)
returns table (id uuid, title text, data text, version bigint, updated_at timestamptz, access text, owned boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_acc text;
begin
  if not exists (select 1 from mf_songs s where s.id = p_id) then return; end if;
  v_acc := mf_access(p_id, p_token);
  if v_acc is null then raise exception 'MF_FORBIDDEN: Este enlace ya no da acceso a la canción. Pídele a su dueño uno nuevo.'; end if;
  return query select s.id, s.title, s.data, s.version, s.updated_at, v_acc, s.owner_id is not null
    from mf_songs s where s.id = p_id;
end $$;

drop function if exists public.mf_save_song(uuid, text, text);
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
  if p_expected_version is not null and p_expected_version <> v_cur then
    raise exception 'MF_CONFLICT %: Alguien guardó otra versión de esta canción mientras editabas.', v_cur;
  end if;
  update mf_songs
     set title = left(coalesce(nullif(p_title, ''), title), 120), data = p_data, version = version + 1, updated_at = now()
   where id = p_id
  returning version into v_cur;
  return v_cur;
end $$;

-- La lista de recientes solo muestra títulos de canciones propias o sin dueño.
create or replace function public.mf_list_songs(p_ids uuid[])
returns table (id uuid, title text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.title, s.updated_at from mf_songs s
   where s.id = any (p_ids) and (s.owner_id is null or s.owner_id = auth.uid())
   order by s.updated_at desc;
$$;

-- ---------- administrar enlaces (solo el dueño) ----------
create or replace function public.mf_share_create(p_song uuid, p_role text default 'edit', p_label text default '', p_days int default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_token uuid;
begin
  if auth.uid() is null then raise exception 'MF_LOGIN: Entra con tu cuenta primero.'; end if;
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

create or replace function public.mf_share_revoke(p_token uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update mf_shares sh set revoked_at = now()
   where sh.token = p_token and sh.revoked_at is null
     and exists (select 1 from mf_songs s where s.id = sh.song_id and s.owner_id = auth.uid());
  if not found then raise exception 'MF_FORBIDDEN: Ese enlace no es de una canción tuya o ya estaba quitado.'; end if;
end $$;

-- Permisos
revoke all on function public.mf_get_song(uuid, uuid) from public;
revoke all on function public.mf_save_song(uuid, text, text, bigint, uuid) from public;
revoke all on function public.mf_share_create(uuid, text, text, int) from public, anon;
revoke all on function public.mf_share_revoke(uuid) from public, anon;
grant execute on function public.mf_get_song(uuid, uuid) to anon, authenticated;
grant execute on function public.mf_save_song(uuid, text, text, bigint, uuid) to anon, authenticated;
grant execute on function public.mf_share_create(uuid, text, text, int) to authenticated;
grant execute on function public.mf_share_revoke(uuid) to authenticated;
