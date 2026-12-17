-- MusicFees 1.5.3: el canal en vivo del dúo deja de ser adivinable.
-- Antes el canal se llamaba mf-song-<id>: quien supiera el id podía entrar al dúo aunque el dueño le
-- hubiera quitado el enlace. Ahora el nombre lleva una llave secreta por canción (live_key) que solo
-- entrega mf_get_song a quien tiene acceso, y que cambia al quitar un enlace o al reclamar una canción.

alter table public.mf_songs add column if not exists live_key uuid not null default gen_random_uuid();

drop function if exists public.mf_get_song(uuid, uuid);
create or replace function public.mf_get_song(p_id uuid, p_token uuid default null)
returns table (id uuid, title text, data text, version bigint, updated_at timestamptz, access text, owned boolean, live_key uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_acc text;
begin
  if not exists (select 1 from mf_songs s where s.id = p_id) then return; end if;
  v_acc := mf_access(p_id, p_token);
  if v_acc is null then raise exception 'MF_FORBIDDEN: Este enlace ya no da acceso a la canción. Pídele a su dueño uno nuevo.'; end if;
  return query select s.id, s.title, s.data, s.version, s.updated_at, v_acc, s.owner_id is not null, s.live_key
    from mf_songs s where s.id = p_id;
end $$;
revoke all on function public.mf_get_song(uuid, uuid) from public;
grant execute on function public.mf_get_song(uuid, uuid) to anon, authenticated;

-- Quitar un enlace también cambia la llave del canal (quien la tenía ya no ve ni manda nada en vivo).
create or replace function public.mf_share_revoke(p_token uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_song uuid;
begin
  update mf_shares sh set revoked_at = now()
   where sh.token = p_token and sh.revoked_at is null
     and exists (select 1 from mf_songs s where s.id = sh.song_id and s.owner_id = auth.uid())
  returning sh.song_id into v_song;
  if v_song is null then raise exception 'MF_FORBIDDEN: Ese enlace no es de una canción tuya o ya estaba quitado.'; end if;
  update mf_songs set live_key = gen_random_uuid() where id = v_song;
end $$;
revoke all on function public.mf_share_revoke(uuid) from public, anon;
grant execute on function public.mf_share_revoke(uuid) to authenticated;

-- Reclamar una canción vieja sin dueño: deja de abrirse sin llave, y el canal también cambia.
create or replace function public.mf_claim_song(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entra con tu cuenta primero.'; end if;
  update mf_songs set owner_id = auth.uid(), live_key = gen_random_uuid() where id = p_id and owner_id is null;
end $$;
revoke all on function public.mf_claim_song(uuid) from public, anon;
grant execute on function public.mf_claim_song(uuid) to authenticated;
