// Arreglador (17) y adaptar a otro instrumento (18). Las voces interiores se eligen todas juntas, mirando la frase completa:
// que se muevan poco, que esté la tercera del acorde, que no se crucen y que no caminen en quintas u octavas paralelas.
import { groupsAt } from "../score/metrica";
import { sections } from "../score/structure";
import { presetById } from "../score/instruments";
import { harmonize } from "../compose/harmonize";
import "../crear/patrones";
import { barHits, roleOf, STYLES, toPart, type BarIn } from "../band/band";
import { fretEvents } from "../transcribe/fretting";
import type { ClipNote, Op } from "../score/model";
import { degree, fit, lens, line, mod, pitchOf, reachOf, read, readAll, spanAt, spans, sum, toEv, write, type Ev, type Key, type N, type Score, type Span } from "./base";

export type Texture = "largo" | "melodia";
export interface Part { preset: string; name: string; evs: Ev[] }
export interface Ensemble { id: string; name: string; why: string; kind: "voces" | "mariachi" | "trio"; v: [string, string, number, number][] }
export const ENSEMBLES: Ensemble[] = [
  { id: "cuerdas", name: "Cuarteto de cuerdas", why: "Dos violines, viola y chelo.", kind: "voces", v: [["violin", "Violín 1", 57, 88], ["violin", "Violín 2", 55, 79], ["viola", "Viola", 48, 74], ["cello", "Chelo", 36, 62]] },
  { id: "metales", name: "Metales", why: "Dos trompetas, trombón y tuba.", kind: "voces", v: [["trumpet", "Trompeta 1", 57, 81], ["trumpet", "Trompeta 2", 55, 76], ["trombone", "Trombón", 43, 67], ["tuba", "Tuba", 29, 53]] },
  { id: "maderas", name: "Maderas", why: "Flauta, clarinete, sax alto y sax barítono.", kind: "voces", v: [["flute", "Flauta", 62, 93], ["clarinet", "Clarinete", 55, 82], ["sax_alto", "Sax alto", 50, 76], ["sax_bari", "Sax barítono", 37, 62]] },
  { id: "coro", name: "Coro a cuatro voces", why: "Soprano, contralto, tenor y bajo, en su registro cómodo.", kind: "voces", v: [["choir", "Soprano", 60, 79], ["choir", "Contralto", 55, 72], ["choir", "Tenor", 48, 67], ["choir", "Bajo (voz)", 40, 60]] },
  { id: "mariachi", name: "Mariachi", why: "Violines a dos voces, trompeta que contesta, vihuela y guitarrón.", kind: "mariachi", v: [] },
  { id: "trio", name: "Trío romántico", why: "Requinto con la melodía y adornos, segunda voz, guitarra de bolero y tololoche.", kind: "trio", v: [] },
];
/** Acordes escritos; si no hay, los que mejor le quedan a la melodía. */
export function chordsFor(sc: Score, a: number, z: number, mel: N[], k: Key): { sp: Span[]; guessed: boolean } {
  const sp = spans(sc, a, z); if (sp.length || !mel.length) return { sp, guessed: false };
  const L = lens(sc, a, z); let p = 0; const hs = harmonize(mel.map((n) => ({ start: n.s / 960, len: (n.e - n.s) / 960, midi: n.p })), k, L.map((x) => x / 960));
  return { guessed: true, sp: L.flatMap((x, i) => { const h = hs[i], s = p; p += x; if (!h) return []; return [{ s, e: p, name: h.name, pcs: h.pcs, root: h.root, bass: h.root }]; }) };
}
interface Slot { s: number; e: number; top: number; c: Span; /** la melodía se mueve mientras estas voces sostienen: no cuenta para completar el acorde */ moves?: boolean }
/** Las tres voces de abajo para cada momento. Viterbi sobre las mejores combinaciones de cada uno. */
export function voices(slots: Slot[], rg: [number, number][]): number[][] {
  const cand = slots.map((x, i) => {
    const third = x.c.pcs.find((p) => [3, 4].includes(mod(p - x.c.root))), sev = x.c.pcs.find((p) => [9, 10, 11].includes(mod(p - x.c.root))), pool = (r: [number, number], pcs: number[], hi: number) => { const o: number[] = []; for (let p = r[0]; p <= Math.min(r[1], hi); p++) if (pcs.includes(mod(p))) o.push(p); return o; }, mid = rg.map(([a, b]) => (a + b) / 2), same = i > 0 && slots[i - 1].c.name === x.c.name, out: { v: number[]; c: number }[] = [];
    for (const b of pool(rg[2], same ? [x.c.bass, mod(x.c.root + 7)].filter((p) => p === x.c.bass || x.c.pcs.includes(p)) : [x.c.bass], 200)) for (const t of pool(rg[1], x.c.pcs, x.top)) { if (t < b) continue; for (const a of pool(rg[0], x.c.pcs, x.top)) { if (a < t) continue;
      const has = new Set((x.moves ? [a, t, b] : [x.top, a, t, b]).map(mod)); let c = 0; if (third != null && !has.has(third)) c += 5; if (sev != null && !has.has(sev)) c += 2; if (!has.has(x.c.root)) c += 1.5; if (a === t) c += 1.5; if (x.top === a) c += 1.5; if (x.top - a > 12) c += (x.top - a - 12) * 0.4; if (a - t > 12) c += 2; if (t - b > 19) c += 1; if (x.top - a === 1 || a - t === 1) c += 3; if (mod(b) !== x.c.bass) c += 1.2; if (third != null && [x.top, a, t, b].filter((p) => mod(p) === third).length > 1) c += 1;
      c += Math.abs(a - mid[0]) * 0.05 + Math.abs(t - mid[1]) * 0.05 + Math.abs(b - mid[2]) * 0.05; out.push({ v: [a, t, b], c }); } }
    out.sort((p, q) => p.c - q.c); return out.length ? out.slice(0, 36) : [{ v: [], c: 0 }];
  });
  const move = (p: number[], q: number[], t0: number, t1: number) => { if (!p.length || !q.length) return 0; let c = 0; p.forEach((x, i) => { const d = Math.abs(x - q[i]); c += d * (i === 2 ? 0.12 : 0.3) + (d > 7 ? 1.2 : 0); }); const A = [t0, ...p], B = [t1, ...q]; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const u = mod(A[i] - A[j]), w = mod(B[i] - B[j]); if (u === w && (u === 7 || u === 0) && A[i] !== B[i] && A[j] !== B[j] && Math.sign(B[i] - A[i]) === Math.sign(B[j] - A[j])) c += 2.5; } return c; };
  let cost = cand[0]?.map((x) => x.c) ?? []; const back: number[][] = [];
  for (let i = 1; i < cand.length; i++) { const bk: number[] = []; cost = cand[i].map((x, j) => { let b = Infinity; cand[i - 1].forEach((y, q) => { const v = cost[q] + move(y.v, x.v, slots[i - 1].top, slots[i].top); if (v < b) { b = v; bk[j] = q; } }); return b + x.c; }); back.push(bk); }
  const out: number[][] = []; let j = cost.indexOf(Math.min(...cost)); for (let i = cand.length - 1; i >= 0; i--) { out[i] = cand[i][j].v; if (i) j = back[i - 1][j]; } return out;
}
/** Momentos donde cambian las voces: en cada acorde, o en cada nota de la melodía. */
export function slotsOf(mel: N[], sp: Span[], tx: Texture): Slot[] {
  const at = new Set<number>(); for (const c of sp) at.add(c.s); if (tx === "melodia") for (const n of mel) if (spanAt(sp, n.s)) at.add(n.s);
  const l = [...at].sort((a, b) => a - b), end = sp.length ? sp[sp.length - 1].e : 0; let last = mel[0]?.p ?? 72;
  return l.map((s, i) => { const c = spanAt(sp, s)!, on = mel.filter((n) => n.s <= s + 1 && n.e > s + 1), e = tx === "melodia" ? Math.min(l[i + 1] ?? end, on.length ? Math.max(...on.map((n) => n.e)) : 1e9) : Math.min(l[i + 1] ?? end, c.e); if (on.length) last = on[on.length - 1].p; else { const nx = mel.find((n) => n.s >= s && n.s < e); if (nx) last = nx.p; } return { s, e, top: last, c, moves: mel.some((n) => n.s > s + 1 && n.s < e - 1) }; }).filter((x) => x.e - x.s >= 100);
}
/** Segunda voz una tercera (o cuarta) abajo que respeta el acorde en las notas que pesan. */
export function thirds(mel: N[], sp: Span[], k: Key): N[] { return mel.map((n) => { const c = spanAt(sp, n.s), x = degree(n.p, k), d = pitchOf(x.d - 2, k); if (!c || (n.s % 960 > 5 && n.e - n.s < 960) || c.pcs.includes(mod(d))) return { ...n, p: d }; const p = [n.p - 3, n.p - 4, n.p - 5, n.p - 6, n.p - 7].find((q) => c.pcs.includes(mod(q))); return { ...n, p: p ?? d }; }); }
/** Respuestas en los huecos: arpegio de corcheas que sube a la nota del acorde que sigue. */
export function replies(mel: N[], sp: Span[], total: number, [lo, hi]: [number, number]): N[] {
  const out: N[] = [], gaps: [number, number][] = []; let p = 0; for (const n of [...mel, { s: total, e: total, p: 0 }]) { const hold = p && n.s - p >= 960 ? p : null, prev = mel.filter((m) => m.e <= n.s + 5).pop(); if (hold != null) gaps.push([hold, n.s]); else if (prev && prev.e - prev.s >= 2880 && Math.abs(prev.e - n.s) < 10) gaps.push([prev.s + 1440, prev.e]); p = Math.max(p, n.e); }
  for (const [a0, z] of gaps) { const n = Math.min(6, Math.floor((z - a0) / 480)), a = z - n * 480; if (n < 2) continue; let q = Math.round(lo + (hi - lo) * 0.35); for (let i = 0; i < n; i++) { const c = spanAt(sp, a + i * 480); if (!c) continue; let x = q + (i ? 1 : 0); while (!c.pcs.includes(mod(x)) || x < lo) x++; if (x > hi) { x = q - 1; while (!c.pcs.includes(mod(x))) x--; } out.push({ s: a + i * 480, e: a + (i + 1) * 480, p: x, dyn: 4 }); q = x; } }
  return out;
}
function rhythm(sc: Score, a: number, z: number, sp: Span[], style: string): { comp: Ev[]; bass: Ev[] } {
  const st = (STYLES.find((x) => x.id === style) ?? STYLES[1]), L = lens(sc, a, z), secs = sections(sc), comp: Ev[] = [], bass: Ev[] = []; let p = 0;
  L.forEach((len, i) => { const m = sc.masterBars[a + i], sec = secs.find((s) => a + i >= s.b && a + i <= s.e), ch = sp.filter((c) => c.s < p + len && c.e > p).map((c) => ({ at: Math.max(0, c.s - p) / 960, name: c.name })), next = spanAt(sp, p + len)?.name, b: BarIn = { meter: `${m.timeSignatureNumerator}/${m.timeSignatureDenominator}`, chords: ch, role: roleOf(sec?.name ?? ""), first: sec?.b === a + i, last: false, next, groups: groupsAt(sc, a + i).groups, index: i }; if (ch.length) { const h = barHits(st, b); for (const e of toPart(h, "comp")) comp.push({ s: p + e.s, e: Math.min(p + e.e, p + len), ns: e.notes, dyn: 4 }); for (const e of toPart(h, "bass")) bass.push({ s: p + e.s, e: Math.min(p + e.e, p + len), ns: e.notes, dyn: 5 }); } p += len; });
  return { comp, bass };
}
const move = (evs: Ev[], [lo, hi]: [number, number]): Ev[] => evs.map((x) => ({ ...x, ns: x.ns.map((n) => { let p = n.pitch!; while (p < lo) p += 12; while (p > hi) p -= 12; return { pitch: p, fx: n.fx }; }).filter((n, i, l) => l.findIndex((y) => y.pitch === n.pitch) === i) }));
export function arrange(sc: Score, t: number, a: number, z: number, id: string, tx: Texture, k: Key): { parts: Part[]; guessed: boolean } {
  const E = ENSEMBLES.find((e) => e.id === id)!, raw = line(read(sc, t, a, z)), { sp, guessed } = chordsFor(sc, a, z, raw, k), total = sum(lens(sc, a, z)), slow = sc.tempo < 112, tri = sc.masterBars[a].timeSignatureNumerator === 3 && sc.masterBars[a].timeSignatureDenominator === 4;
  if (!raw.length || !sp.length) return { parts: [], guessed };
  if (E.kind === "voces") {
    const mel = fit(raw, [E.v[0][2], E.v[0][3]]), sl = slotsOf(mel, sp, tx), vs = voices(sl, E.v.slice(1).map((v) => [v[2], v[3]] as [number, number]));
    const parts: Part[] = [{ preset: E.v[0][0], name: E.v[0][1], evs: toEv(mel) }];
    E.v.slice(1).forEach(([preset, name], i) => { const l: N[] = []; sl.forEach((x, j) => { const p = vs[j][i]; if (p == null) return; const last = l[l.length - 1]; if (tx === "largo" && last && last.p === p && last.e === x.s) { last.e = x.e; return; } l.push({ s: x.s, e: x.e, p, dyn: 4 }); }); parts.push({ preset, name, evs: toEv(l) }); });
    return { parts, guessed };
  }
  if (E.kind === "mariachi") {
    const mel = fit(raw, [62, 88]), r = rhythm(sc, a, z, sp, tri ? "vals" : slow ? "bolero" : "norteno");
    return { guessed, parts: [{ preset: "violin", name: "Violines 1", evs: toEv(mel) }, { preset: "violin", name: "Violines 2", evs: toEv(fit(thirds(mel, sp, k), [55, 84], sum(mel.map((n) => n.p)) / mel.length - 4)) }, { preset: "trumpet", name: "Trompeta", evs: toEv(replies(mel, sp, total, [57, 79])) }, { preset: "vihuela", name: "Vihuela", evs: move(r.comp, [57, 74]) }, { preset: "guitarron", name: "Guitarrón", evs: move(r.bass, [33, 52]) }].filter((p) => p.evs.length) };
  }
  const mel = fit(raw, [57, 84]), r = rhythm(sc, a, z, sp, tri ? "vals" : "bolero"), ans = replies(mel, sp, total, [62, 84]), req = [...mel.map((n) => { const x = ans.find((q) => q.s > n.s && q.s < n.e); return x ? { ...n, e: x.s } : n; }), ...ans].sort((p, q) => p.s - q.s);
  return { guessed, parts: [{ preset: "requinto", name: "Requinto", evs: toEv(req) }, { preset: "voice", name: "Segunda voz", evs: toEv(fit(thirds(mel, sp, k), [52, 74])) }, { preset: "gtr_nylon", name: "Guitarra", evs: move(r.comp, [45, 72]) }, { preset: "tololoche", name: "Tololoche", evs: move(r.bass, [28, 50]) }] };
}
export function partsOps(sc: Score, a: number, z: number, parts: Part[]): Op[] {
  const N0 = sc.tracks.length, L = lens(sc, a, z), ops: Op[] = parts.map((p) => ({ k: "trackAdd", preset: p.preset, name: p.name }) as Op);
  parts.forEach((p, i) => { const pr = presetById(p.preset); ops.push(...write(sc, N0 + i, a, L, p.evs, { track: { tuning: pr?.kind === "tab" ? pr.tuning : undefined } })); }); return ops;
}

// ---------------------------------------------------------------- adaptar a otro instrumento
export type Level = 1 | 2 | 3;
export const LEVELS: [Level, string, string][] = [[1, "Fácil", "Dos notas a la vez como mucho, sin semicorcheas y en las primeras posiciones."], [2, "Media", "Hasta cuatro notas y doce trastes."], [3, "Completa", "Todo lo que el instrumento alcanza."]];
const ONE = /^(violin|viola|cello|voice|trumpet|trumpet_mute|trombone|tuba|horn|sax_|clarinet|flute|panflute|harmonica|lead_|bass_|tololoche|guitarron|synbass)/;
export interface Adapted { evs: Ev[]; low: Ev[]; ops: Op[]; dropped: number; moved: number; error?: string }
export function adapt(sc: Score, t: number, a: number, z: number, id: string, lv: Level): Adapted {
  const pr = presetById(id), none = { evs: [], low: [], ops: [], dropped: 0, moved: 0 }; if (!pr || pr.kind === "drums") return { ...none, error: "Ese instrumento no toca alturas." };
  let evs = readAll(sc, t, a, z).filter((x) => x.ns.some((n) => n.pitch != null)); if (!evs.length) return { ...none, error: "No hay notas en esos compases." };
  const max = ONE.test(id) ? 1 : Math.min(pr.tuning?.length ?? 6, lv === 1 ? 2 : lv === 2 ? 4 : 6), bass = pr.group === "Bajos", fretMax = lv === 1 ? 5 : lv === 2 ? 12 : 20, tun = pr.kind === "tab" ? pr.tuning! : null, L = lens(sc, a, z), count = (l: Ev[]) => sum(l.map((x) => x.ns.length)), before = count(evs);
  // Ritmo: en fácil, lo que cae en semicorchea se quita y la nota anterior lo cubre.
  if (lv === 1) { const o: Ev[] = []; for (const x of evs) { if (x.s % 480 > 5 && x.s % 320 > 5) { const p = o[o.length - 1]; if (p) p.e = Math.max(p.e, x.e); continue; } o.push({ ...x }); } evs = o; }
  // Notas: siempre la de arriba (o la de abajo si es un bajo); luego el bajo; luego las que dan color.
  const pick = (ns: ClipNote[]) => { const l = [...new Set(ns.map((n) => n.pitch).filter((p): p is number => p != null))].sort((x, y) => y - x); if (bass) return [l[l.length - 1]]; if (l.length <= max) return l; const o = [l[0]]; if (max > 1) o.push(l[l.length - 1]); for (const p of l.slice(1, -1)) if (o.length < max && !o.some((q) => mod(q) === mod(p))) o.push(p); for (const p of l.slice(1, -1)) if (o.length < max && !o.includes(p)) o.push(p); return o.sort((x, y) => y - x); };
  const tops = evs.map((x) => ({ s: x.s, e: x.e, p: pick(x.ns)[0] })), rg: [number, number] = tun ? [Math.min(...tun), Math.max(...tun) + fretMax] : reachOf(id), k0 = fit(tops, max > 1 && !tun ? rg : [tun && max > 1 ? rg[0] + 12 : rg[0], rg[1]]); let moved = 0;
  const all = evs.map((x, i) => { const sh = k0[i].p - tops[i].p, fx = (p: number) => (x.ns.find((n) => n.pitch === p)?.fx ?? []).filter((f) => pr.kind === "tab" || !["palmMute", "dead", "harmonic", "slide", "hammer"].includes(f)); const ns = pick(x.ns).map((p) => { let q = p + sh; while (q < rg[0]) q += 12; while (q > rg[1]) q -= 12; if (q !== p) moved++; return { pitch: q, fx: fx(p) }; }).filter((n, j, l) => l.findIndex((y) => y.pitch === n.pitch) === j); return { ...x, ns }; });
  let out: Ev[] = all, low: Ev[] = [];
  if (tun) { const r = fretEvents(all.map((x) => x.ns.map((n) => n.pitch!)), tun, fretMax); out = all.map((x, i) => ({ ...x, ns: r.placed[i].map((q) => ({ pitch: q.pitch, str: q.str, fret: q.fret, fx: x.ns.find((n) => n.pitch === q.pitch)?.fx ?? [] })) })); }
  else if (pr.grand) { low = all.map((x) => ({ ...x, ns: x.ns.filter((n) => n.pitch! < 60) })).filter((x) => x.ns.length); out = all.map((x) => ({ ...x, ns: x.ns.filter((n) => n.pitch! >= 60) })).filter((x) => x.ns.length); }
  const N0 = sc.tracks.length, ops: Op[] = [{ k: "trackAdd", preset: id, name: `${sc.tracks[t].name} · ${pr.name}` }, ...write(sc, N0, a, L, out, { track: { tuning: tun ?? undefined } }), ...(low.length ? write(sc, N0, a, L, low, { v: 4, track: {} }) : [])];
  return { evs: out, low, ops, dropped: before - count(out) - count(low), moved };
}
