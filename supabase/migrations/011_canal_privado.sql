-- 011 · Canales privados del dúo en vivo.
-- Hasta aquí el canal era público con nombre secreto (mf-song-<canción>-<llave>). Con esto la nube revisa además,
-- al entrar, que la llave sea la vigente de esa canción: una llave vieja o inventada ya no abre nada.
-- Aplicarla sola no cambia nada para la app publicada: las reglas solo cuentan para los canales privados.
create or replace function public.mf_live_ok(p_topic text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m text[];
begin
  m := regexp_match(coalesce(p_topic, ''), '^mf-song-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$');
  if m is null then return false; end if;
  return exists (select 1 from mf_songs s where s.id = m[1]::uuid and s.live_key = m[2]::uuid);
end $$;
revoke all on function public.mf_live_ok(text) from public;
grant execute on function public.mf_live_ok(text) to anon, authenticated;

drop policy if exists "musicfees: oir el duo" on realtime.messages;
create policy "musicfees: oir el duo" on realtime.messages for select to anon, authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and public.mf_live_ok((select realtime.topic())));
drop policy if exists "musicfees: tocar en el duo" on realtime.messages;
create policy "musicfees: tocar en el duo" on realtime.messages for insert to anon, authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and public.mf_live_ok((select realtime.topic())));
