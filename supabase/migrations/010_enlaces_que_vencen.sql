-- MusicFees 2.5.0: enlaces que vencen de verdad, canciones sin dueño y llave del dúo que se renueva.
-- Ejecuta este archivo una sola vez en Supabase → SQL Editor → New query → Run (después de 009).
--
-- · Las canciones viejas sin dueño pasan a la cuenta del primer administrador. Desde ahora una canción sin
--   dueño no la abre ni la guarda nadie con solo saber su enlace.
-- · Cuando un enlace vence, también cambia la llave del canal en vivo (antes solo cambiaba al quitarlo a mano):
--   quien ya estaba dentro deja de recibir y de mandar cambios.
-- · mf_live_key: consulta ligera (sin bajar la canción) con la que la app pregunta cada pocos minutos por la
--   llave actual, para que quienes sí tienen acceso se pasen solos al canal nuevo.

create index if not exists mf_shares_created_by_idx on public.mf_shares (created_by);

-- ---------- canciones sin dueño ----------
update public.mf_songs s
   set owner_id = a.id, live_key = gen_random_uuid()
  from (select id from public.mf_profiles where is_admin order by created_at, id limit 1) a
 where s.owner_id is null;

create or replace function public.mf_access(p_id uuid, p_token uuid)
returns text
language sql stable security definer set search_path = public as $$
  select case
    when s.owner_id is null then null
    when s.owner_id = auth.uid() then 'owner'
    else (select sh.role from mf_shares sh
           where sh.token = p_token and sh.song_id = s.id and sh.revoked_at is null
             and (sh.expires_at is null or sh.expires_at > now())
           order by (sh.role = 'edit') desc limit 1)
  end
  from mf_songs s where s.id = p_id;
$$;
revoke all on function public.mf_access(uuid, uuid) from public, anon, authenticated;

-- La lista de recientes: solo títulos de canciones propias.
create or replace function public.mf_list_songs(p_ids uuid[])
returns table (id uuid, title text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.title, s.updated_at from mf_songs s
   where s.id = any (p_ids) and s.owner_id = auth.uid()
   order by s.updated_at desc;
$$;

-- ---------- enlaces vencidos ----------
-- Cierra los enlaces de esta canción que ya vencieron y, si había alguno, cambia la llave del canal.
create or replace function public.mf_close_expired(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from mf_shares where song_id = p_id and revoked_at is null and expires_at <= now()) then return; end if;
  update mf_shares set revoked_at = expires_at where song_id = p_id and revoked_at is null and expires_at <= now();
  -- Si otra consulta los cerró un instante antes, ella ya cambió la llave.
  if found then update mf_songs set live_key = gen_random_uuid() where id = p_id; end if;
end $$;
revoke all on function public.mf_close_expired(uuid) from public, anon, authenticated;

-- Llave actual del canal en vivo, para quien puede editar. Null si solo puede ver.
create or replace function public.mf_live_key(p_id uuid, p_token uuid default null)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare v_acc text; v_key uuid;
begin
  perform mf_close_expired(p_id);
  v_acc := mf_access(p_id, p_token);
  if v_acc is null then raise exception 'MF_FORBIDDEN: Este enlace ya no da acceso a la canción. Pídele a su dueño uno nuevo.'; end if;
  if v_acc = 'view' then return null; end if;
  select s.live_key into v_key from mf_songs s where s.id = p_id;
  return v_key;
end $$;
revoke all on function public.mf_live_key(uuid, uuid) from public;
grant execute on function public.mf_live_key(uuid, uuid) to anon, authenticated;

-- Abrir la canción también cierra lo vencido (por eso deja de ser «stable»).
create or replace function public.mf_get_song(p_id uuid, p_token uuid default null)
returns table (id uuid, title text, data text, version bigint, updated_at timestamptz, access text, owned boolean, live_key uuid)
language plpgsql volatile security definer set search_path = public as $$
declare v_acc text;
begin
  if not exists (select 1 from mf_songs s where s.id = p_id) then return; end if;
  perform mf_close_expired(p_id);
  v_acc := mf_access(p_id, p_token);
  if v_acc is null then raise exception 'MF_FORBIDDEN: Este enlace ya no da acceso a la canción. Pídele a su dueño uno nuevo.'; end if;
  return query select s.id, s.title, s.data, s.version, s.updated_at, v_acc, s.owner_id is not null,
    case when v_acc in ('owner', 'edit') then s.live_key else null end
    from mf_songs s where s.id = p_id;
end $$;
revoke all on function public.mf_get_song(uuid, uuid) from public;
grant execute on function public.mf_get_song(uuid, uuid) to anon, authenticated;
