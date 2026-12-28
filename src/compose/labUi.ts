// Estudio de grabación: grabas (una entrada o las dos), ves el espectro con las notas encima y cambias las condiciones hasta
// que lo escrito sea lo que tocaste. La toma no se toca: solo cambia cómo se escucha.
import "./compose.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { Recorder } from "./recorder";
import { bajar, consejo, espectro, limpiar } from "./oido";
import { isBeat, listen, myCond, planTake, toHits, type Heard1, type What } from "./escribir";
import { findTempo, phase, steady, type Heard } from "./captura";
import { baseCond, fixCond, hzOf, PRESETS, sameCond, type Cond, type Spectrum } from "./lab";
import { putToma, tomasOf, type Toma } from "./tomas";
import { fromPcm, toPcm } from "./ideas";
import { onGone, playPcm, seg, stopPcm } from "./ui";
import { levelBar } from "../audio/nivelUi";
import { inputChip } from "../audio/entradaUi";
import { entrada, isDirect } from "../audio/entrada";
import { micError, onMicLost, setMicKind } from "../audio/mic";
import { barIds, barOfId, kindOf, voiceAt, type Op } from "../score/model";
import { PRESETS as INSTR } from "../score/instruments";
import { midiName } from "../score/chords";
import { pieceName } from "./golpesUi";

const WHAT: [What, string][] = [["melodia", "Melodía"], ["acordes", "Acordes"], ["bajo", "Bajo"], ["ritmo", "Ritmo"], ["percu", "Percusión"]];
interface Lane { x: Float32Array; what: What; cond: Cond; heard: Heard[]; gone: Set<string>; sp: Spectrum | null; tip: { id: string; text: string } | null; before: number | null; bpm: number; offset: number; free: boolean; /** suena a bajo aunque se pidió melodía */ bass?: boolean }
const key = (n: Heard) => `${n.p}@${Math.round(n.s * 20)}`;
/** Colores del espectro: de madera oscura a latón y hueso. */
const LUT = (() => { const S = [[0, 24, 20, 17], [0.35, 58, 36, 24], [0.6, 140, 74, 30], [0.82, 217, 164, 65], [1, 255, 246, 228]], o = new Uint8ClampedArray(1024); for (let i = 0; i < 256; i++) { const v = i / 255; let k = 0; while (k < S.length - 2 && S[k + 1][0] < v) k++; const a = S[k], b = S[k + 1], t = (v - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) o[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * t; o[i * 4 + 3] = 255; } return o; })();
let last: { song: string; lanes: Lane[] } | null = null;

export function labSheet(s: Sheets, tomaId?: string) {
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>, SR = 16000, song = c.songId ?? "";
  const mb0 = () => ed.score.masterBars[ed.cursor.b], low = kindOf(ed.track) === "tab" && Math.min(...ed.track.staves[0].tuning) < 36;
  let what: What = kindOf(ed.track) === "drums" ? "percu" : low ? "bajo" : (["cifrado"].includes(P["cap:que"] as string) ? "acordes" : (P["cap:que"] as What) ?? "melodia");
  let two = P["lab:dos"] === true, free = P["lab:libre"] !== false, lanes: Lane[] = last?.song === song ? last.lanes : [], cur = 0, sel = -1, zoom = 1, clean = false, dead = false, job = 0, at = -1;
  const lane = (): Lane | null => lanes[cur] ?? null, shown = (l: Lane) => l.heard.filter((n) => !l.gone.has(key(n)));
  const status = h("p", { class: "hm-status", role: "status" }, "Graba algo y aquí ves su sonido: abajo lo grave, arriba lo agudo. Las notas que oigo salen encuadradas."), say = (t: string) => { status.textContent = t; };

  // ---------- dibujo ----------
  const cv = h("canvas", { class: "lab-cv", role: "img", "aria-label": "Espectro: todavía no hay toma" }) as HTMLCanvasElement, wave = h("canvas", { class: "lab-wave", "aria-hidden": "true" }) as HTMLCanvasElement, head = h("i", { class: "lab-head", hidden: true }), inner = h("div", { class: "lab-in" }, cv, wave, head), scroll = h("div", { class: "lab-scroll", role: "group", tabindex: "0", "aria-label": "Espectro de la toma" }, inner), axis = h("div", { class: "lab-axis", "aria-hidden": "true" }), view = h("div", { class: "lab-view" }, axis, scroll);
  const H = 240, WH = 34; let img: HTMLCanvasElement | null = null, imgOf: Spectrum | null = null;
  /** Notas que se ven: el registro buscado con un poco de aire; en ritmo, todo. */
  const span = (l: Lane | null): [number, number] => { if (!l || isBeat(l.what)) return [24, 107]; return [Math.max(21, l.cond.lo - 3), Math.min(108, l.cond.hi + 10)]; };
  const W = () => { const l = lane(), secs = l ? l.x.length / SR : 4; return Math.max(scroll.clientWidth || 320, Math.min(7000, secs * 46 * zoom)); };
  const paint = () => {
    const l = lane(), [a, z] = span(l), w = Math.round(W()), dpr = w > 3500 ? 1 : Math.min(2, devicePixelRatio || 1); inner.style.width = `${w}px`;
    for (const [e, hh] of [[cv, H], [wave, WH]] as const) { e.width = w * dpr; e.height = hh * dpr; e.style.width = `${w}px`; e.style.height = `${hh}px`; }
    const g = cv.getContext("2d")!, y = (m: number) => H - ((m - a + 0.5) / (z - a + 1)) * H; g.scale(dpr, dpr); g.fillStyle = "#18140f"; g.fillRect(0, 0, w, H); if (!l?.sp) { axisDraw(a, z, y); return; }
    const sp = l.sp; if (imgOf !== sp) { img = h("canvas") as HTMLCanvasElement; img.width = sp.cols; img.height = sp.rows; const d = new ImageData(sp.cols, sp.rows); for (let r = 0; r < sp.rows; r++) for (let k = 0; k < sp.cols; k++) { const v = sp.d[r * sp.cols + k] * 4, o = ((sp.rows - 1 - r) * sp.cols + k) * 4; d.data[o] = LUT[v]; d.data[o + 1] = LUT[v + 1]; d.data[o + 2] = LUT[v + 2]; d.data[o + 3] = 255; } img.getContext("2d")!.putImageData(d, 0, 0); imgOf = sp; }
    const top = (z + 1 - sp.lo) * sp.per, hh = (z - a + 1) * sp.per; g.imageSmoothingEnabled = true; g.drawImage(img!, 0, sp.rows - top, sp.cols, hh, 0, 0, w, H);
    g.strokeStyle = "rgba(241,233,223,.16)"; g.lineWidth = 1; for (let m = Math.ceil(a / 12) * 12; m <= z; m += 12) { g.beginPath(); g.moveTo(0, Math.round(y(m)) + 0.5); g.lineTo(w, Math.round(y(m)) + 0.5); g.stroke(); }
    const secs = l.x.length / SR, X = (t: number) => (t / secs) * w, hn = Math.max(7, H / (z - a + 1)), beat = isBeat(l.what);
    shown(l).forEach((n, i) => { const x0 = X(n.s), on = i === sel, doubt = (n.c ?? 1) < 0.55; g.lineWidth = on ? 3 : 2; g.strokeStyle = on ? "#fff" : doubt ? "#ffb74d" : "#7ee06f"; g.fillStyle = on ? "rgba(255,255,255,.28)" : "rgba(126,224,111,.18)"; if (beat) { g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0, H); g.stroke(); return; } const ww = Math.max(4, X(n.e) - x0 - 1); g.beginPath(); g.roundRect(x0, y(n.p) - hn / 2, ww, hn, 3); g.fill(); g.stroke(); });
    const q = wave.getContext("2d")!; q.scale(dpr, dpr); q.fillStyle = "#d9a441"; const st = w / sp.cols; sp.wave.forEach((v, k) => { const e = (v / 255) * (WH - 4); q.fillRect(k * st, (WH - e) / 2, Math.max(1, st - 0.3), Math.max(1, e)); });
    axisDraw(a, z, y); cv.setAttribute("aria-label", `Espectro de ${Math.round(secs)} segundos con ${shown(l).length} notas detectadas`);
  };
  const axisDraw = (a: number, z: number, y: (m: number) => number) => { const l: HTMLElement[] = []; for (let m = Math.ceil(a / 12) * 12; m <= z; m += 12) l.push(h("span", { style: `top:${Math.round(y(m))}px` }, midiName(m, "es"))); axis.replaceChildren(...l); };
  cv.onclick = (e) => { const l = lane(); if (!l?.sp) return; const r = cv.getBoundingClientRect(), [a, z] = span(l), t = ((e.clientX - r.left) / r.width) * (l.x.length / SR), m = z + 0.5 - ((e.clientY - r.top) / r.height) * (z - a + 1), ns = shown(l); let b = -1, bd = isBeat(l.what) ? 0.25 : 9; ns.forEach((n, i) => { const dt = t < n.s ? n.s - t : t > n.e ? t - n.e : 0, d = isBeat(l.what) ? Math.abs(n.s - t) : dt * 12 + Math.abs(n.p - m); if (d < bd && (isBeat(l.what) || dt < 0.25)) { bd = d; b = i; } }); pick(b); };
  const info = h("div", { class: "lab-info" }), nav = h("div", { class: "inline lab-nav" });
  const pick = (i: number, move = false) => {
    const l = lane(), ns = l ? shown(l) : []; sel = i >= 0 && i < ns.length ? i : -1; paint(); const n = ns[sel];
    info.replaceChildren(...(n && l ? [h("b", null, l.what === "percu" ? pieceName(n.p) : l.what === "ritmo" ? `Golpe ${sel + 1}` : midiName(n.p, "es")), h("span", null, `${isBeat(l.what) ? "" : `${hzOf(n.p).toFixed(1)} Hz · `}${n.s.toFixed(2)} s · ${Math.round((n.e - n.s) * 1000)} ms · ${(n.c ?? 1) >= 0.8 ? "segura" : (n.c ?? 1) >= 0.55 ? "probable" : "con duda"}`),
      h("button", { class: "ghost", onclick: () => { l.gone.add(key(n)); pick(Math.min(sel, shown(l).length - 1)); count(); } }, "Quitar")] : [h("span", null, ns.length ? "Toca una nota para ver qué es, o quítala si no la tocaste." : "")]));
    if (n && l && move) { const x = (n.s / (l.x.length / SR)) * inner.clientWidth; if (x < scroll.scrollLeft + 20 || x > scroll.scrollLeft + scroll.clientWidth - 40) scroll.scrollLeft = x - 60; }
  };
  // ---------- escuchar ----------
  let raf = 0; const quiet = () => { stopPcm(); cancelAnimationFrame(raf); head.hidden = true; playB.replaceChildren(icon("play", 18), "Oír"); at = -1; };
  const playB = h("button", { class: "ghost" }, icon("play", 18), "Oír") as HTMLButtonElement;
  playB.onclick = async () => {
    if (at >= 0) { quiet(); return; } const l = lane(); if (!l) return; const n = shown(l)[sel], from = n ? Math.max(0, n.s - 0.05) : 0, y = clean ? await limpiar(l.x, SR, l.cond) : l.x; if (dead) return;
    playPcm(y.subarray(Math.floor(from * SR)).slice(), SR); at = performance.now(); playB.replaceChildren(icon("close", 18), "Detener"); head.hidden = false; const secs = l.x.length / SR;
    const go = () => { if (at < 0) return; const t = from + (performance.now() - at) / 1000; if (t >= secs || dead) { quiet(); return; } const x = (t / secs) * inner.clientWidth; head.style.transform = `translateX(${x}px)`; if (x > scroll.scrollLeft + scroll.clientWidth - 30) scroll.scrollLeft = x - 40; raf = requestAnimationFrame(go); }; go();
  };
  // ---------- análisis ----------
  const how = h("p", { class: "lab-count" }), tip = h("div", { class: "lab-tip" });
  const count = () => { const l = lane(); if (!l) { how.textContent = ""; tip.replaceChildren(); return; } const n = shown(l).length, d = l.heard.filter((x) => (x.c ?? 1) < 0.55).length; how.textContent = `${n} ${isBeat(l.what) ? (n === 1 ? "golpe" : "golpes") : n === 1 ? "nota" : "notas"}${l.before != null && l.before !== n ? ` (antes ${l.before})` : ""}${d ? `, ${d} con duda` : ""}`; if (l.bass) { tip.replaceChildren(h("span", null, "Suena más grave que una melodía. ¿Es un bajo?"), h("button", { class: "ghost", onclick: () => setWhat("bajo") }, "Sí, es un bajo")); write.disabled = true; return; } tip.replaceChildren(...(l.tip ? [h("span", null, l.tip.text), l.tip.id && !sameCond(fixCond(PRESETS.find((p) => p.id === l.tip!.id)!.set, l.what), l.cond) ? h("button", { class: "ghost", onclick: () => use(l.tip!.id) }, "Probar") : null].filter((x): x is HTMLElement => !!x) : [])); write.disabled = !n; writeAll.hidden = lanes.length < 2; };
  const analyse = async (l: Lane, pct = true): Promise<void> => {
    const me = ++job, prev = l.sp ? shown(l).length : null; if (pct) say("Escuchando…");
    try {
      const [sp, heard] = await Promise.all([espectro(l.x, SR, l.cond), listen(l.x, SR, l.what, (p) => { if (me === job && pct) say(`Escuchando… ${Math.round(p)} %`); }, P.mlBackend as string | undefined, undefined, isDirect(), l.cond)]);
      if (dead || (me !== job && lane() === l)) return; l.sp = sp; l.heard = heard; l.before = prev; if (!l.tip) l.tip = await consejo(l.x, SR, heard, l.what); if (dead) return;
      // Nada en el registro de melodía: quizá es un bajo.
      l.bass = !heard.length && l.what === "melodia" && (await listen(l.x, SR, "bajo", undefined, undefined, undefined, isDirect(), baseCond("bajo"))).length > 2; if (dead) return;
      if (lane() === l) { pick(-1); count(); say(heard.length ? "Cambia las condiciones y mira cómo cambian las notas." : "No oí notas con estas condiciones. Prueba «Toque suave» o revisa el registro."); }
    } catch (e) { say((e as Error).message); }
  };
  let wait = 0; const again = () => { clearTimeout(wait); wait = window.setTimeout(() => { const l = lane(); if (l) void analyse(l); }, 260); };
  // ---------- condiciones ----------
  const box = h("div", { class: "lab-cond" });
  const use = (id: string) => { const l = lane(), p = PRESETS.find((x) => x.id === id)!; const cd = fixCond(l && (l.what === "bajo") ? { ...p.set, lo: undefined as never, hi: undefined as never } : p.set, l?.what ?? what); if (l) { l.cond = cd; l.gone.clear(); } draw(); again(); };
  const slide = (label: string, v: number, a: number, z: number, step: number, txt: (v: number) => string, on: (v: number) => void, ends?: [string, string]) => { const o = h("output", null, txt(v)), i = h("input", { type: "range", min: a, max: z, step, value: v, "aria-label": label, oninput: () => { o.textContent = txt(Number(i.value)); on(Number(i.value)); i.setAttribute("aria-valuetext", txt(Number(i.value))); again(); } }) as HTMLInputElement; return h("label", { class: "lab-sl" }, h("span", null, label), o, i, ends ? h("small", null, h("span", null, ends[0]), h("span", null, ends[1])) : null); };
  const save = h("button", { class: "ghost" }) as HTMLButtonElement;
  const drawSave = () => { const l = lane(), w = l?.what ?? what, mine = myCond(w), same = !!l && !!mine && sameCond(mine, l.cond), nm = WHAT.find(([k]) => k === w)![1].toLowerCase(); save.hidden = !l && !mine; save.textContent = same || (!l && mine) ? `Dejar de usarlas siempre para ${nm}` : `Usar siempre para ${nm}`; save.onclick = () => { const all = { ...((P["cap:cond"] as Record<string, Cond>) ?? {}) }; if (same || !l) delete all[w]; else all[w] = l.cond; P["cap:cond"] = all; c.savePrefs(); c.toast(same || !l ? "Al grabar se usan otra vez las condiciones de la app." : `Listo: así se escucha ${nm} cada vez que grabes, también en Tocar en vivo.`); drawSave(); }; };
  const draw = () => {
    const l = lane(), w = l?.what ?? what, cd = l?.cond ?? myCond(w) ?? baseCond(w), set = (p: Partial<Cond>) => { if (l) l.cond = fixCond({ ...l.cond, ...p }, w); drawSave(); chips(); };
    const chipBox = h("div", { class: "menu-tabs lab-pre", role: "group", "aria-label": "Condiciones de la grabación" }), why = h("p", { class: "note" }), chips = () => { const now = lane()?.cond ?? cd, isOn = (id: string) => sameCond(fixCond(w === "bajo" ? { ...PRESETS.find((p) => p.id === id)!.set, lo: 23, hi: 67 } : PRESETS.find((p) => p.id === id)!.set, w), now), on = PRESETS.find((p) => isOn(p.id)); chipBox.replaceChildren(...PRESETS.filter((p) => w !== "bajo" || p.id !== "voz").map((p) => h("button", { "aria-pressed": p === on, onclick: () => use(p.id) }, p.name))); why.textContent = on?.why ?? "Ajustadas a mano."; };
    const beat = isBeat(w), open = P["lab:mano"] === true; chips(); drawSave();
    box.replaceChildren(h("h3", null, "Condiciones"), chipBox, why, h("details", { class: "nv-more", open, ontoggle: (e: Event) => { P["lab:mano"] = (e.target as HTMLDetailsElement).open; c.savePrefs(); } }, h("summary", null, "Ajustar a mano"), h("div", { class: "lab-sls" }, ...[
      slide("Notas suaves", cd.sens, 0, 1, 0.02, (v) => `${Math.round(v * 100)} %`, (v) => set({ sens: v }), ["Solo las claras", "Hasta las que apenas suenan"]),
      slide("Separar notas", cd.split, 0, 1, 0.02, (v) => `${Math.round(v * 100)} %`, (v) => set({ split: v }), ["Unir", "Cada ataque aparte"]),
      ...(beat ? [] : [slide("Nota más corta", cd.min, 0.03, 0.4, 0.01, (v) => `${Math.round(v * 1000)} ms`, (v) => set({ min: v })), slide("Desde", cd.lo, 21, 90, 1, (v) => `${midiName(v, "es")} · ${Math.round(hzOf(v))} Hz`, (v) => set({ lo: v })), slide("Hasta", cd.hi, 30, 103, 1, (v) => `${midiName(v, "es")} · ${Math.round(hzOf(v))} Hz`, (v) => set({ hi: v }))]),
      h("div", { class: "field" }, h("span", { class: "lbl" }, "Ruido del cuarto"), seg<Cond["room"]>("Ruido del cuarto", [["auto", "Quitar zumbido"], ["fuerte", "Restar el fondo"], ["no", "No tocar"]], cd.room, (v) => { set({ room: v }); again(); })),
      slide("Cortar graves", cd.hp, 0, 400, 10, (v) => (v ? `${v} Hz` : "No"), (v) => set({ hp: v })), slide("Cortar agudos", cd.lp ? cd.lp : 7800, 800, 7800, 100, (v) => (v < 7800 ? `${(v / 1000).toFixed(1)} kHz` : "No"), (v) => set({ lp: v >= 7800 ? 0 : v }))])), h("div", { class: "inline" }, save));
  };
  // ---------- grabar ----------
  let rec: Recorder | null = null, tick = 0, auto = 0, opening = false; const recB = h("button", { class: "rec" }, icon("mic", 22), "Grabar") as HTMLButtonElement;
  const live = (r: Recorder) => {
    const an = r.mic!.ac.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0.2; an.minDecibels = -95; an.maxDecibels = -20; r.mic!.out.connect(an); const b = new Uint8Array(an.frequencyBinCount), w = Math.round(scroll.clientWidth || 320), [a, z] = isBeat(what) ? [24, 107] : [Math.max(21, baseCond(what).lo - 3), Math.min(108, baseCond(what).hi + 10)], y = (m: number) => H - ((m - a + 0.5) / (z - a + 1)) * H; inner.style.width = `${w}px`; cv.width = w; cv.height = H; cv.style.width = `${w}px`; cv.style.height = `${H}px`; wave.width = w; wave.height = WH; wave.style.width = `${w}px`; axisDraw(a, z, y);
    const g = cv.getContext("2d")!, q = wave.getContext("2d")!; g.fillStyle = "#18140f"; g.fillRect(0, 0, w, H); let prev = 0; const col = g.createImageData(2, H), hz = r.mic!.ac.sampleRate / an.fftSize;
    const step = (t: number) => { if (rec !== r || dead) return; requestAnimationFrame(step); if (t - prev < 32) return; prev = t; an.getByteFrequencyData(b); for (let yy = 0; yy < H; yy++) { const m = z + 0.5 - (yy / H) * (z - a + 1), f = hzOf(m) / hz, i = Math.floor(f), v = Math.round((b[i] ?? 0) * (1 - f + i) + (b[i + 1] ?? 0) * (f - i)) * 4; for (let k = 0; k < 2; k++) { const o = (yy * 2 + k) * 4; col.data[o] = LUT[v]; col.data[o + 1] = LUT[v + 1]; col.data[o + 2] = LUT[v + 2]; col.data[o + 3] = 255; } }
      g.drawImage(cv, -2, 0); g.putImageData(col, w - 2, 0); q.drawImage(wave, -2, 0); q.fillStyle = "#18140f"; q.fillRect(w - 2, 0, 2, WH); q.fillStyle = "#d9a441"; const e = Math.max(1, (r.mic?.meter.level ?? 0) * (WH - 4)); q.fillRect(w - 2, (WH - e) / 2, 2, e); }; requestAnimationFrame(step);
  };
  const stop = async () => {
    if (!rec) return; clearInterval(tick); clearTimeout(auto); const lost = rec.lost, was = free, bpm = Math.round(ed.tempoHere), t = rec.stop(); rec = null; recB.replaceChildren(icon("mic", 22), "Grabar otra"); recB.classList.remove("on");
    if (t.secs < 0.5) { say("Muy corta. Graba al menos una frase."); return; } say("Preparando…"); if (lost > 0.03) c.toast(`Se perdieron ${lost.toFixed(2)} s de sonido. En «Entrada de sonido» elige el búfer largo.`, true);
    const xs = await Promise.all([t.x, ...(t.x2 ? [t.x2] : [])].map((x) => bajar(x, t.sr))); if (dead) return;
    lanes = xs.map((x) => ({ x, what, cond: myCond(what) ?? fixCond(isDirect() ? PRESETS[1].set : {}, what), heard: [], gone: new Set<string>(), sp: null, tip: null, before: null, bpm, offset: t.offset, free: was })); cur = 0; last = { song, lanes }; out.replaceChildren(); refresh(); for (const l of [...lanes].reverse()) await analyse(l, l === lanes[0]);
  };
  recB.onclick = async () => {
    if (opening) return; if (rec) { void stop(); return; } quiet(); setMicKind(what); const r = new Recorder(); opening = true;
    try { await r.open({ two }); } catch (e) { c.toast(micError(e), true); return; } finally { opening = false; } if (dead) { r.stop(); return; }
    if (two && !r.mic?.out2) c.toast("Esta entrada solo tiene un canal: grabo ese.");
    rec = r; recB.replaceChildren(icon("close", 22), "Detener"); recB.classList.add("on"); const t0 = Date.now(), num = mb0().timeSignatureNumerator, den = mb0().timeSignatureDenominator; if (!free) r.click((ed.tempoHere * den) / 4, num, 1, 0, undefined, !isDirect() && P["mic:phones"] !== true);
    live(r); say(free ? "Grabando. Toca tu frase y detén." : "Un compás de entrada y tocas."); tick = window.setInterval(() => { const q = Math.floor((Date.now() - t0) / 1000); say(`Grabando ${Math.floor(q / 60)}:${String(q % 60).padStart(2, "0")}`); if (q >= 120) void stop(); }, 500);
  };
  // ---------- escribir ----------
  const out = h("div", { class: "inline" }), write = h("button", { class: "primary" }) as HTMLButtonElement, writeAll = h("button", { class: "ghost", hidden: true }, "Escribir las dos, cada una en su pista") as HTMLButtonElement;
  const plan = (l: Lane): Heard1 => { let heard = shown(l), bpm = l.bpm, offset = l.offset; const hs = toHits({ heard, what: l.what }); if (l.free) { const f = findTempo(hs), e = steady(heard, f.bpm, f.offset); if (e.drift > 0.015) heard = e.ns; bpm = f.bpm; offset = f.offset; } else offset += phase(hs, bpm, offset); return { heard, bpm, offset, free: l.free, meter: null, fine: "auto", oct: 0, what: l.what }; };
  const newTrack = (l: Lane, i: number): Op => { const tr = ed.track, k = kindOf(tr); if (l.what === "percu") return { k: "trackAdd", preset: "drums", name: "Percusión" }; if (l.what === "bajo" && !low) return { k: "trackAdd", preset: "bass_finger", name: "Bajo" }; if (low && !isBeat(l.what) && l.what !== "bajo") return { k: "trackAdd", preset: "gtr_clean", name: `Entrada ${i + 1}` }; const pr = INSTR.find((p) => p.kind === k && p.program === tr.playbackInfo.program) ?? INSTR.find((p) => p.kind === (k === "drums" ? "tab" : k))!; return { k: "trackAdd", preset: pr.id, name: `${tr.name} · entrada ${i + 1}`, ...(k === "tab" ? { tuning: tr.staves[0].tuning.slice() } : {}) }; };
  const doWrite = (all: boolean) => {
    const list = (all ? lanes : [lane()!]).filter((l) => shown(l).length), b = ed.cursor.b, t0 = ed.cursor.t, v0 = ed.cursor.v, said: string[] = [], empty = ed.score.tracks.every((_, t) => ed.score.masterBars.every((_m, i) => !voiceAt(ed.score.tracks[t], i, 0)?.beats.some((x) => x.notes.length)));
    let n0 = 0; list.forEach((l) => {
      const i = lanes.indexOf(l), k = plan(l), fits = l.what === "percu" ? kindOf(ed.score.tracks[t0]) === "drums" : kindOf(ed.score.tracks[t0]) !== "drums" && !(l.what === "bajo" && !low); let t = t0, v = v0;
      const { w, L } = planTake(ed.score, k, b, l.what === "percu" ? "drums" : ed.score.tracks[t0], { min: 1 }), busy = fits && w.bars.some((_, j) => voiceAt(ed.score.tracks[t0], b + j, v0)?.beats.some((x) => x.notes.length)), ops: Op[] = []; void L;
      const apart = !fits || n0 > 0 || (busy && !confirm(`En los compases ${b + 1} a ${b + w.bars.length} ya hay música. ¿La reemplazo? (Cancelar: se escribe en una pista nueva.)`));
      if (apart) { ops.push(newTrack(l, i)); t = ed.score.tracks.length; v = 0; } if (ops.length) ed.commit(ops);
      const w2 = apart ? planTake(ed.score, k, b, l.what === "percu" ? "drums" : ed.score.tracks[t], { min: 1 }).w : w, more: Op[] = []; for (let j = ed.score.masterBars.length; j < b + w2.bars.length; j++) more.push({ k: "barIns", at: j }); if (empty && l.free && !n0) more.push({ k: "songProp", prop: "tempo", val: Math.round(k.bpm) });
      w2.bars.forEach((beats, j) => more.push({ k: "setVoice", t, b: b + j, v, beats })); ed.commit(more); said.push(`«${ed.score.tracks[t].name}», compases ${b + 1} a ${b + w2.bars.length}`); if (!n0) { c.setDoubts(w2.doubts.map((d) => ({ t, v, b: b + d.b, i: d.i }))); ed.setCursor({ t, v, b, i: 0 }); } n0++;
      if (song) void putToma({ id: `toma-${crypto.randomUUID()}`, song, t: Date.now(), bar: barIds(ed.score)[b] ?? 0, bars: w2.bars.length, track: ed.score.tracks[t].name, pcm: toPcm(l.x), sr: SR, offset: k.offset, bpm: k.bpm, secs: l.x.length / SR }).then(() => c.tomasChanged()).catch(() => { /* sin espacio: lo escrito quedó */ });
    });
    if (said.length) { say(`Escrito en ${said.join(" y ")}.`); out.replaceChildren(h("button", { class: "ghost", onclick: () => s.close() }, "Ver la partitura")); }
  };
  write.onclick = () => doWrite(false); writeAll.onclick = () => doWrite(true);
  // ---------- ventana ----------
  const opts = h("div", { class: "lab-opts" }), tabs = h("div"), after = h("div", { class: "lab-after" }), tools = h("div", { class: "inline lab-tools" }, playB, h("button", { class: "ghost", "aria-pressed": "false", onclick: (e: Event) => { clean = !clean; (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(clean)); quiet(); } }, "Como lo oye la app"), h("span", { class: "lab-zoom" }, h("button", { class: "ibtn", "aria-label": "Alejar", onclick: () => { zoom = Math.max(0.5, zoom / 1.6); paint(); } }, "−"), h("button", { class: "ibtn", "aria-label": "Acercar", onclick: () => { zoom = Math.min(8, zoom * 1.6); paint(); } }, "+")));
  nav.append(h("button", { class: "ibtn", "aria-label": "Nota anterior", onclick: () => { const l = lane(); if (l) pick(sel <= 0 ? shown(l).length - 1 : sel - 1, true); } }, icon("back", 18)), h("button", { class: "ibtn", "aria-label": "Nota siguiente", onclick: () => { const l = lane(); if (l) pick((sel + 1) % Math.max(1, shown(l).length), true); } }, h("span", { class: "lab-flip" }, icon("back", 18))), info);
  const setWhat = (v: What, redraw = true) => { what = v; P["cap:que"] = v; c.savePrefs(); const l = lane(); if (l) { l.what = v; l.cond = myCond(v) ?? fixCond(isDirect() ? PRESETS[1].set : {}, v); l.gone.clear(); l.tip = null; l.bass = false; void analyse(l); } draw(); if (redraw) drawOpts(); };
  const drawOpts = () => opts.replaceChildren(h("div", { class: "field" }, h("span", { class: "lbl" }, "Qué grabas"), seg<What>("Qué grabas", WHAT, lane()?.what ?? what, (v) => setWhat(v, false))),
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Entradas"), seg("Entradas", [["una", "Una"], ["dos", "Las dos, separadas"]], two ? "dos" : "una", (v) => { two = v === "dos"; P["lab:dos"] = two; c.savePrefs(); })), h("div", { class: "field" }, h("span", { class: "lbl" }, "Pulso"), seg("Pulso", [["l", "Toco libre"], ["c", `Con clic a ${Math.round(ed.tempoHere)}`]], free ? "l" : "c", (v) => { free = v === "l"; P["lab:libre"] = free; c.savePrefs(); })));
  const refresh = () => { const l = lane(); tabs.replaceChildren(...(lanes.length > 1 ? [seg("Entrada que ves", lanes.map((_, i) => [i, `Entrada ${i + 1}`] as [number, string]), cur, (v) => { quiet(); cur = v; sel = -1; refresh(); })] : [])); after.hidden = !l; write.textContent = `Escribir desde el compás ${ed.cursor.b + 1}`; draw(); drawOpts(); pick(-1); count(); };
  const old = h("div", { class: "hm-tomas" });
  const openToma = (x: Toma) => { quiet(); const w: What = lane()?.what ?? what; lanes = [{ x: fromPcm(x.pcm), what: w, cond: myCond(w) ?? baseCond(w), heard: [], gone: new Set(), sp: null, tip: null, before: null, bpm: x.bpm, offset: x.offset, free: false }]; cur = 0; last = { song, lanes }; const b = barOfId(ed.score, x.bar); if (b >= 0) ed.setCursor({ b, i: 0 }); refresh(); void analyse(lanes[0]); view.scrollIntoView({ block: "nearest" }); };
  if (song) void tomasOf(song).then((l) => { if (dead) return; const t = l.find((x) => x.id === tomaId); if (t) openToma(t); old.replaceChildren(...(l.length ? [h("h3", null, "Tomas de esta canción"), ...l.slice(0, 12).map((x) => h("button", { class: "ghost lab-toma", onclick: () => openToma(x) }, h("b", null, x.track || "Toma"), h("small", null, `${Math.round(x.secs)} s · ${new Date(x.t).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}`)))] : [])); }).catch(() => { /* sin tomas */ });
  const body = h("div", { class: "lab" }, h("div", { class: "lab-rec" }, recB, h("div", null, inputChip(s), levelBar({ compact: true, idle: "Al grabar, aquí ves si te oigo bien." }))), status, tabs, view, after, opts, box, old, h("p", { class: "note" }, "La toma se queda en este dispositivo. Cambiar las condiciones no la modifica."));
  after.append(tools, how, tip, nav, h("div", { class: "inline" }, write, writeAll), out);
  s.panel("Estudio de grabación", "full", body); refresh(); if (entrada().kind !== "mic" && P["lab:dos"] == null) two = false; requestAnimationFrame(paint); if (lane() && !lane()!.sp) void analyse(lane()!);
  const onSize = () => { if (!rec) paint(); }; addEventListener("resize", onSize); const offLost = onMicLost((w) => { c.toast(w, true); if (rec) void stop(); });
  onGone(body, () => { dead = true; quiet(); clearInterval(tick); rec?.stop(); rec = null; offLost(); removeEventListener("resize", onSize); });
}
