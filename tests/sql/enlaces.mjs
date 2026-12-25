// Prueba las migraciones completas en un Postgres de verdad dentro de Node (PGlite), sin tocar la nube.
// Uso: npm run test:sql
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const DIR = new URL("../../supabase/migrations/", import.meta.url);
const ANA = "00000000-0000-4000-8000-00000000000a", BETO = "00000000-0000-4000-8000-00000000000b";
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  create schema realtime; create table realtime.messages (id bigint generated always as identity, topic text, extension text, payload jsonb); alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
  grant usage on schema realtime to anon, authenticated; grant select, insert on realtime.messages to anon, authenticated; grant execute on function realtime.topic() to anon, authenticated;`);
await db.query("insert into auth.users values ($1, 'axel@musicfees.app', '{}'), ($2, 'beto@x.mx', '{}')", [ANA, BETO]);
let vieja;
for (const f of readdirSync(DIR).sort()) {
  if (f.startsWith("010")) vieja = (await db.query("insert into mf_songs (title, data) values ('Vieja', '{}') returning id, live_key")).rows[0];
  await db.exec(readFileSync(new URL(f, DIR), "utf8"));
}
const como = async (uid, sql, args = []) => {
  await db.exec(`set app.uid = '${uid ?? ""}'; set role ${uid ? "authenticated" : "anon"}`);
  try { return (await db.query(sql, args)).rows; } finally { await db.exec("reset role; set app.uid = ''"); }
};
const llave = (id) => db.query("select live_key from mf_songs where id = $1", [id]).then((r) => r.rows[0].live_key);
const cancion = (await como(ANA, "select mf_create_song('Mía', '{}') as id"))[0].id;

test("la canción sin dueño queda a nombre del administrador y su enlace viejo ya no abre", async () => {
  const s = (await db.query("select owner_id, live_key from mf_songs where id = $1", [vieja.id])).rows[0];
  assert.equal(s.owner_id, ANA); assert.notEqual(s.live_key, vieja.live_key);
  await assert.rejects(como(null, "select * from mf_get_song($1)", [vieja.id]), /MF_FORBIDDEN/);
  await db.query("update mf_songs set owner_id = null where id = $1", [vieja.id]);
  await assert.rejects(como(null, "select * from mf_get_song($1)", [vieja.id]), /MF_FORBIDDEN/);
  await assert.rejects(como(null, "select mf_save_song($1, 'x', '{}')", [vieja.id]), /MF_FORBIDDEN/);
  assert.equal((await como(null, "select * from mf_list_songs(array[$1]::uuid[])", [vieja.id])).length, 0);
});
test("un enlace vigente abre, guarda y recibe la llave; uno de solo ver no la recibe", async () => {
  const ed = (await como(ANA, "select mf_share_create($1, 'edit', '', 7) as t", [cancion]))[0].t;
  const ver = (await como(ANA, "select mf_share_create($1, 'view', '', 1) as t", [cancion]))[0].t;
  assert.equal((await como(null, "select access from mf_get_song($1, $2)", [cancion, ed]))[0].access, "edit");
  assert.equal(Number((await como(null, "select mf_save_song($1, 'x', '{}', null, $2) as v", [cancion, ed]))[0].v), 2);
  assert.equal((await como(null, "select mf_live_key($1, $2) as k", [cancion, ed]))[0].k, await llave(cancion));
  assert.equal((await como(null, "select mf_live_key($1, $2) as k", [cancion, ver]))[0].k, null);
  await assert.rejects(como(null, "select mf_live_key($1)", [cancion]), /MF_FORBIDDEN/);
  await assert.rejects(como(BETO, "select mf_live_key($1)", [cancion]), /MF_FORBIDDEN/);
});
test("al vencer un enlace cambia la llave una sola vez y los demás siguen entrando", async () => {
  const v = (await como(ANA, "select mf_share_create($1, 'edit', '', 1) as t", [cancion]))[0].t;
  const sigue = (await como(ANA, "select mf_share_create($1, 'edit') as t", [cancion]))[0].t;
  const antes = await llave(cancion);
  await db.query("update mf_shares set expires_at = now() - interval '1 minute' where token = $1", [v]);
  const k1 = (await como(ANA, "select mf_live_key($1) as k", [cancion]))[0].k;
  const k2 = (await como(null, "select mf_live_key($1, $2) as k", [cancion, sigue]))[0].k;
  assert.notEqual(k1, antes); assert.equal(k1, k2);
  await assert.rejects(como(null, "select mf_live_key($1, $2)", [cancion, v]), /MF_FORBIDDEN/);
  await assert.rejects(como(null, "select mf_save_song($1, 'x', '{}', null, $2)", [cancion, v]), /MF_FORBIDDEN/);
});
test("nadie llama desde fuera a las funciones internas ni lee tablas ajenas", async () => {
  await assert.rejects(como(null, "select mf_close_expired($1)", [cancion]), /permission denied/);
  await assert.rejects(como(BETO, "select mf_access($1, null)", [cancion]), /permission denied/);
  await assert.rejects(como(null, "select * from mf_songs"), /permission denied/);
  assert.equal((await como(BETO, "select * from mf_songs")).length, 0);
  assert.equal((await como(BETO, "select * from mf_shares")).length, 0);
});
test("al canal privado del dúo solo se entra con la llave vigente", async () => {
  const entra = async (uid, tema, ext = "broadcast") => {
    await db.query("select set_config('realtime.topic', $1, false)", [tema]);
    try { await como(uid, "insert into realtime.messages (topic, extension) values ($1, $2)", [tema, ext]); } catch (e) { assert.match(e.message, /row-level security/); return false; }
    return (await como(uid, "select * from realtime.messages")).length > 0;
  };
  const k = await llave(cancion), tema = `mf-song-${cancion}-${k}`;
  for (const quien of [ANA, null]) { assert.ok(await entra(quien, tema)); assert.ok(await entra(quien, tema, "presence")); }
  assert.ok(!(await entra(ANA, tema, "postgres_changes")));
  for (const malo of ["", "otro", `mf-song-${cancion}`, `mf-song-${cancion}-${BETO}`, `mf-song-${vieja.id}-${k}`, `${tema}-x`, `mf-song-${cancion}-' or true --`]) { assert.ok(!(await entra(ANA, malo)), malo); assert.equal((await como(null, "select * from realtime.messages")).length, 0); assert.ok(!(await entra(null, malo)), malo); }
  await db.query("update mf_songs set live_key = gen_random_uuid() where id = $1", [cancion]);
  assert.ok(!(await entra(ANA, tema)), "la llave vieja ya no abre"); assert.ok(await entra(ANA, `mf-song-${cancion}-${await llave(cancion)}`));
});
test("reportes: solo con cuenta, cada quien ve los suyos, el administrador todos, y con tope diario", async () => {
  await assert.rejects(como(null, "select mf_report_send('x')"), /permission denied|MF_FORBIDDEN/);
  const id = (await como(BETO, "select mf_report_send('Guitarra, Fa', 'el meñique', '{\"a\":1}', 'data:image/jpeg;base64,AAAA', '3.3.0') as id"))[0].id;
  assert.equal((await como(BETO, "select * from mf_reports")).length, 1); assert.equal((await como(ANA, "select * from mf_reports")).length, 1);
  await como(ANA, "select mf_report_send('Piano')"); assert.equal((await como(BETO, "select * from mf_reports")).length, 1, "no ve el de otra persona");
  await assert.rejects(como(null, "select * from mf_reports"), /permission denied/);
  await assert.rejects(como(BETO, "insert into mf_reports (user_id, what) values ($1, 'x')", [BETO]), /permission denied/);
  await assert.rejects(como(BETO, "select mf_report_done($1)", [id]), /MF_FORBIDDEN/); await como(ANA, "select mf_report_done($1)", [id]);
  assert.equal((await como(BETO, "select done from mf_reports"))[0].done, true);
  await assert.rejects(como(BETO, "select mf_report_send('x', '', '{}', 'data:text/html;base64,AAAA')"), /check constraint/);
  for (let i = 0; i < 19; i++) await como(BETO, "select mf_report_send('x')"); await assert.rejects(como(BETO, "select mf_report_send('x')"), /MF_LIMIT/);
  await db.query("delete from auth.users where id = $1", [BETO]); assert.equal((await db.query("select * from mf_reports where user_id = $1", [BETO])).rows.length, 0, "se borran con la cuenta");
});
