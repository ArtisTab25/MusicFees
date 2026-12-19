-- MusicFees 2.3.2: auditoría de seguridad (19 dic 2026).
-- Ejecuta este archivo una sola vez en Supabase → SQL Editor → New query → Run (después de 001–007).
--
-- · Quita permisos de tabla que sobraban (anon tenía todos los permisos sobre mf_profiles; las reglas RLS lo
--   frenaban, pero si alguna regla cambiara quedaría abierto). TRUNCATE no pasa por RLS: nadie lo necesita.
-- · Topes en la base para lo que antes solo topaba la app (tamaño de canción, título, etiquetas), porque la
--   app también inserta directo en mf_songs y alguien con la llave pública podía saltarse mf_create_song.
-- · Al borrar una cuenta, sus canciones se borran con ella. Antes quedaban «sin dueño», y una canción sin
--   dueño la abre y la sobrescribe cualquiera que tenga su enlace.
-- · Un enlace «solo ver» ya no recibe la llave del canal en vivo: con ella podía mandar cambios al dúo y el
--   anfitrión los guardaba en la nube (de ver a editar).

-- ---------- permisos de tabla ----------
revoke all on public.mf_profiles from anon;
revoke all on public.mf_profiles from authenticated;
grant select on public.mf_profiles to authenticated;

revoke truncate, references, trigger on public.mf_songs from authenticated;
revoke all on public.mf_songs from anon;
revoke truncate, references, trigger, update on public.mf_versions from authenticated;
revoke all on public.mf_versions from anon;
revoke truncate, references, trigger on public.mf_stage from authenticated;
revoke all on public.mf_stage from anon;
revoke all on public.mf_shares from anon;
revoke insert, update, delete, truncate, references, trigger on public.mf_shares from authenticated;

-- Funciones de disparador: no se llaman desde fuera.
revoke all on function public.mf_stage_touch() from public, anon, authenticated;

-- ---------- topes en la base ----------
alter table public.mf_songs drop constraint if exists mf_songs_data_len;
alter table public.mf_songs add constraint mf_songs_data_len check (length(data) <= 20000000);
alter table public.mf_songs drop constraint if exists mf_songs_title_len;
alter table public.mf_songs add constraint mf_songs_title_len check (length(title) <= 200);
alter table public.mf_songs drop constraint if exists mf_songs_tags_len;
alter table public.mf_songs add constraint mf_songs_tags_len check (cardinality(tags) <= 40 and length(array_to_string(tags, '')) <= 2000);
alter table public.mf_versions drop constraint if exists mf_versions_text_len;
alter table public.mf_versions add constraint mf_versions_text_len check (length(title) <= 200 and length(label) <= 200);

-- ---------- borrar cuenta = borrar sus canciones ----------
alter table public.mf_songs drop constraint if exists mf_songs_owner_id_fkey;
alter table public.mf_songs add constraint mf_songs_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete cascade;

-- ---------- la llave del canal en vivo solo para quien puede editar ----------
create or replace function public.mf_get_song(p_id uuid, p_token uuid default null)
returns table (id uuid, title text, data text, version bigint, updated_at timestamptz, access text, owned boolean, live_key uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_acc text;
begin
  if not exists (select 1 from mf_songs s where s.id = p_id) then return; end if;
  v_acc := mf_access(p_id, p_token);
  if v_acc is null then raise exception 'MF_FORBIDDEN: Este enlace ya no da acceso a la canción. Pídele a su dueño uno nuevo.'; end if;
  return query select s.id, s.title, s.data, s.version, s.updated_at, v_acc, s.owner_id is not null,
    case when v_acc in ('owner', 'edit') then s.live_key else null end
    from mf_songs s where s.id = p_id;
end $$;
revoke all on function public.mf_get_song(uuid, uuid) from public;
grant execute on function public.mf_get_song(uuid, uuid) to anon, authenticated;

-- Se cambian las llaves de canal actuales: quien abrió antes un enlace «solo ver» ya no entra al dúo.
update public.mf_songs set live_key = gen_random_uuid();

-- 008b: crear en la nube ya exigía sesión (005); ahora anon ni siquiera puede llamar a la función.
revoke execute on function public.mf_create_song(text, text) from anon;
