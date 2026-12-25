// Revisión asistida: de duda en duda. Oyes tu toma, oyes lo escrito, y confirmas o corriges con un toque.
import "../compose/compose.css"; import "./grabar.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { bajar } from "../compose/oido";
import { listen, type What } from "../compose/escribir";
import { fromPcm } from "../compose/ideas";
import { playPcm, stopPcm } from "../compose/ui";
import { tomasOf, type Toma } from "../compose/tomas";
import { barOfId, kindOf, voiceAt } from "../score/model";
import { lens, read, sum, write } from "../arreglo/base";
import { midiName } from "../score/chords";
import { compare, fixes, put, snap, TEXT, toTicks, withDoubts, type Item } from "./revision";
import { gone } from "./sobre";

export async function revisionSheet(s: Sheets, want?: string) {
  const c = s.c, { ed } = c, id = c.songId, all = id ? (await tomasOf(id).catch(() => [] as Toma[])).filter((x) => barOfId(ed.score, x.bar) >= 0) : [], root = h("div", { class: "gr" }); let dead = false;
  const trackOf = (x: Toma) => { const i = ed.score.tracks.findIndex((q) => q.name === x.track); return i >= 0 ? i : ed.cursor.t; }, sel = h("select", { id: "rv-toma", onchange: () => void open(all.find((x) => x.id === sel.value)!) }, ...all.map((x) => h("option", { value: x.id }, `Compás ${barOfId(ed.score, x.bar) + 1} · ${x.track} · ${new Date(x.t).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}${x.unida ? " · unida" : ""}`))) as HTMLSelectElement, box = h("div", { class: "gr", "aria-live": "polite" });
  const open = async (T: Toma) => {
    stopPcm(); sel.value = T.id; const t = trackOf(T), v = t === ed.cursor.t ? ed.cursor.v : 0, a = barOfId(ed.score, T.bar), z = Math.min(ed.score.masterBars.length - 1, a + T.bars - 1), tr = ed.score.tracks[t]; if (kindOf(tr) === "drums") { box.replaceChildren(h("p", { class: "note" }, "La revisión compara alturas: en batería usa «Escuchar la toma» y corrige en la partitura.")); return; }
    box.replaceChildren(h("p", { class: "note", role: "status" }, "Comparando tu toma con lo escrito…")); const L = lens(ed.score, a, z), base = ed.score.masterBars[a].start, multi = read(ed.score, t, a, z, v).some((x) => x.ns.length > 1), low = Math.min(...(tr.staves[0].tuning.length ? tr.staves[0].tuning : [99])) < 36, what: What = multi ? "acordes" : low ? "bajo" : "melodia", pcm = fromPcm(T.pcm);
    let hs: ReturnType<typeof toTicks>; try { hs = toTicks(await listen(await bajar(pcm, T.sr), 16000, what, undefined, c.prefs.mlBackend as string | undefined), T.offset, T.bpm).filter((x) => x.s < sum(L)); } catch (e) { box.replaceChildren(h("p", { class: "note" }, (e as Error).message)); return; } if (dead || sel.value !== T.id) return;
    const ev0 = read(ed.score, t, a, z, v), pairs = ev0.flatMap((x) => { const q = hs.find((y) => Math.abs(y.s - x.s) < 200), p = x.ns[0]?.pitch; return q && p != null ? [p - q.p] : []; }).sort((x, y) => x - y), shift = pairs.length ? Math.round(pairs[pairs.length >> 1] / 12) * 12 : 0;
    const amber = c.doubts().filter((d) => d.t === t && d.v === v && d.b >= a && d.b <= z).flatMap((d) => { const b = voiceAt(tr, d.b, v)?.beats[d.i]; return b ? [ed.score.masterBars[d.b].start - base + b.playbackStart] : []; }), items: Item[] = withDoubts(compare(ev0, hs.map((x) => ({ ...x, s: snapTo(x.s) })), shift), ev0, amber).slice(0, 80);
    let i = 0, ok = 0, fixed = 0; const sec = (k: number) => T.offset + (k / 960) * (60 / T.bpm), nm = (p: number) => midiName(p, "es"), total = items.length;
    const place = (x: Item) => { let b = a, k = x.s; while (b < z && k >= L[b - a]) k -= L[b++ - a]; const beats = voiceAt(ed.score.tracks[t], b, v)?.beats ?? [], j = beats.reduce((m, q, n) => (q.playbackStart <= k + 5 ? n : m), 0); return { b, i: j }; };
    const mine = (x: Item) => playPcm(pcm.slice(Math.max(0, Math.round((sec(x.s) - 0.25) * T.sr)), Math.round((sec(x.e) + 0.3) * T.sr)), T.sr), theirs = async (ps: number[], x: Item) => { stopPcm(); if (!ps.length) return; const { ctx, playBar } = await import("../band/synth"), q = 60 / T.bpm; playBar([{ t: 0, inst: "comp", len: Math.max(0.5, (x.e - x.s) / 960), vel: 1.4, midi: ps }], ctx().currentTime + 0.05, q, { drums: 0, bass: 0, comp: 1.3 }); };
    const draw = () => {
      const x = items[i]; if (!x) { box.replaceChildren(h("p", null, total ? `Revisadas ${total}: ${ok} quedaron igual y ${fixed} corregiste.` : "Lo escrito y tu toma dicen lo mismo. No encontré nada que revisar."), h("div", { class: "gr-acts" }, h("button", { class: "ghost", onclick: () => { stopPcm(); playPcm(pcm, T.sr); } }, "Oír toda la toma"))); c.setDoubts([]); return; }
      const w = place(x); ed.setCursor({ t, v, b: w.b, i: w.i }, true); const step = (d: number) => { i = Math.max(0, i + d); draw(); };
      box.replaceChildren(h("p", { class: "rv-at" }, `${i + 1} de ${total} · compás ${w.b + 1}`), h("h3", null, TEXT[x.kind]), h("p", null, x.kind === "altura" ? `Escrito: ${x.has.map(nm).join(" + ")}. En tu toma suena ${x.got.map(nm).join(" + ")}.` : x.has.length ? `Escrito: ${x.has.map(nm).join(" + ")}.` : `En tu toma suena ${x.got.map(nm).join(" + ")}.`),
        h("div", { class: "gr-acts" }, h("button", { class: "ghost", onclick: () => mine(x) }, "Oír mi toma"), h("button", { class: "ghost", disabled: !x.has.length, onclick: () => void theirs(x.has, x) }, "Oír lo escrito")),
        h("div", { class: "rv-opts", role: "group", "aria-label": "Qué hago" }, ...fixes(x, nm).map((f, k) => h("div", null, h("button", { class: k ? "ghost" : "primary", onclick: () => { if (f.same) ok++; else { const now = read(ed.score, t, a, z, v), op = write(ed.score, t, a, L, put(now, { ...x, s: Math.round(x.s) }, f.to), { v }); if (JSON.stringify(op) !== "[]") ed.commit(op); fixed++; } step(1); } }, f.label), f.to.length && !f.same ? h("button", { class: "ghost", "aria-label": `Oír ${f.to.map(nm).join(" + ")}`, onclick: () => void theirs(f.to, x) }, "Oír") : null))),
        h("div", { class: "gr-acts" }, h("button", { class: "ghost", disabled: !i, onclick: () => step(-1) }, "Anterior"), h("button", { class: "ghost", onclick: () => step(1) }, "Dejar para después")));
    }; draw();
  };
  const snapTo = (k: number) => { const g = snap(k), t3 = snap(k, 320); return Math.abs(g - k) <= Math.abs(t3 - k) ? g : t3; };
  if (!all.length) root.append(h("p", null, "Esta canción no tiene tomas guardadas."), h("p", { class: "note" }, "Graba con «Tomas» o con «Escribir tocando» y vuelve aquí para revisarla nota por nota."), h("button", { class: "primary", onclick: () => void s.grabar("tomas") }, "Grabar tomas")); else root.append(h("div", { class: "field" }, h("label", { for: "rv-toma" }, "Toma"), sel), box);
  s.panel("Revisar mi toma", "dock", root); gone(root, () => { dead = true; stopPcm(); });
  if (all.length) { const here = all.filter((x) => { const b = barOfId(ed.score, x.bar); return ed.cursor.b >= b && ed.cursor.b < b + x.bars; }); await open(all.find((x) => x.id === want) ?? here[0] ?? all[0]); }
}
