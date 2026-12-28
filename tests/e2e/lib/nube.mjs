// Nube de mentira para las pruebas del dúo: guarda canciones con versión y reparte el canal en vivo (protocolo de Supabase Realtime 2).
export class Nube {
  songs = new Map(); subs = new Map(); guardados = 0; mensajes = 0;
  constructor(id, title, data) { this.songs.set(id, { id, title, data, version: 1, updated_at: new Date().toISOString() }); }
  /** Conecta un navegador. Devuelve cómo cortarle y regresarle la señal. */
  async conecta(ctx) {
    const st = { on: true, socks: new Set() }, H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, json = (r, b, s = 200) => r.fulfill({ status: s, headers: H, contentType: "application/json", body: JSON.stringify(b) });
    await ctx.route(/supabase\.co/, async (r) => {
      const q = r.request(), u = new URL(q.url()); if (!st.on) return r.abort("internetdisconnected"); if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: H }); const b = q.postDataJSON?.() ?? {}, s = this.songs.get(b.p_id);
      if (u.pathname.endsWith("/rpc/mf_get_song")) return json(r, s ? [{ ...s, access: "edit", owned: false, live_key: "llave" }] : []);
      if (u.pathname.endsWith("/rpc/mf_live_key")) return json(r, "llave");
      if (u.pathname.endsWith("/rpc/mf_save_song")) { if (b.p_expected_version != null && b.p_expected_version !== s.version) return json(r, { code: "P0001", message: `MF_CONFLICT ${s.version}: Hay una versión más nueva` }, 400); s.version++; s.data = b.p_data; s.title = b.p_title; s.updated_at = new Date().toISOString(); this.guardados++; return json(r, s.version); }
      return json(r, []);
    });
    await ctx.routeWebSocket(/supabase\.co/, (ws) => {
      if (!st.on) { ws.close({ code: 1001 }); return; } st.socks.add(ws); let topic = "", key = "", jr = ""; const send = (m) => { try { ws.send(JSON.stringify(m)); } catch { /* ya cerró */ } };
      const me = { send: (ev, p) => send([null, null, topic, ev, p]), get key() { return key; }, meta: null }, bye = () => { st.socks.delete(ws); this.subs.get(topic)?.delete(me); this.presencia(topic); };
      const ok = (ref) => send([jr, ref, topic, "phx_reply", { status: "ok", response: {} }]);
      ws.onMessage((m) => {
        if (!st.on) return; let ref, t, ev, p;
        if (typeof m === "string") { const a = JSON.parse(m); [, ref, t, ev, p] = Array.isArray(a) ? a : [a.join_ref, a.ref, a.topic, a.event, a.payload]; if (ev === "phx_join") jr = Array.isArray(a) ? a[0] : a.join_ref; }
        else { const b = Buffer.from(m), L = [...b.subarray(1, 6)], s = []; let o = 7; for (const n of L) { s.push(b.subarray(o, o + n).toString()); o += n; } ref = s[1]; t = s[2]; ev = "broadcast"; p = { type: "broadcast", event: s[3], payload: JSON.parse(b.subarray(o).toString()) }; }
        if (t === "phoenix") { send([null, ref, "phoenix", "phx_reply", { status: "ok", response: {} }]); return; }
        if (ev === "phx_join") { topic = t; key = p.config?.presence?.key ?? ""; if (!this.subs.has(t)) this.subs.set(t, new Set()); this.subs.get(t).add(me); ok(ref); this.presencia(t); return; }
        if (ev === "phx_leave") { ok(ref); bye(); return; }
        if (ev === "presence") { me.meta = p.payload; ok(ref); this.presencia(t); return; }
        if (ev === "broadcast") { this.mensajes++; ok(ref); setTimeout(() => { for (const x of this.subs.get(t) ?? []) if (x !== me) x.send("broadcast", p); }, 30); return; }
        ok(ref);
      });
      ws.onClose(bye); me.bye = bye;
    });
    return { corta: async () => { st.on = false; await ctx.setOffline(true); for (const w of [...st.socks]) { await w.close({ code: 1001 }).catch(() => {}); } st.socks.clear(); for (const [t, l] of this.subs) { for (const x of [...l]) if (x.key === st.key) l.delete(x); this.presencia(t); } }, vuelve: async () => { st.on = true; await ctx.setOffline(false); }, st };
  }
  presencia(t) { const l = [...(this.subs.get(t) ?? [])], s = Object.fromEntries(l.filter((x) => x.meta).map((x) => [x.key, { metas: [{ phx_ref: x.key, ...x.meta }] }])); for (const x of l) x.send("presence_state", s); }
}
