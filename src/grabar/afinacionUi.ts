// Tu afinación en la partitura: mientras suena la canción, una línea sobre las notas dice si vas arriba, abajo o tarde.
import "../compose/compose.css"; import "./grabar.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { levelBar } from "../audio/nivelUi";
import { inputChip } from "../audio/entradaUi";
import { yinHz } from "../modules/aprende/listen";
import { midiName } from "../score/chords";
import { kindOf } from "../score/model";
import { drift, off, perNote, verdict, type Frame, type Target, type Tuned } from "./afinacion";
import { barsText, gone, over, passage, type Over } from "./sobre";

const NS = "http://www.w3.org/2000/svg", COL = { bien: "#24701f", arriba: "#c2362b", abajo: "#2f6fd0", otra: "#7a3db8", callada: "#8a8178" } as const, TXT = { bien: "Afinada", arriba: "Arriba", abajo: "Abajo", otra: "Otra nota", callada: "No te oí" } as const;
export function afinacionSheet(s: Sheets) {
  const c = s.c, { ed, engine } = c, P = c.prefs as Record<string, unknown>, t = ed.cursor.t, v = ed.cursor.v; if (kindOf(ed.track) === "drums") { c.toast("Ponte en la pista de la melodía, no en la batería."); return; }
  const { a, z, name } = passage(c), mbs = ed.score.masterBars, ns: Target[] = []; let tol = Number(P["af:tol"] ?? 20), oct = P["af:oct"] !== false;
  for (let b = a; b <= z; b++) (ed.track.staves[0].bars[b]?.voices[v]?.beats ?? []).forEach((x, i) => { if (x.isRest || !x.notes.length || x.notes.every((n) => n.isDead)) return; const st = mbs[b].start + x.playbackStart, e = st + x.playbackDuration, l = ns[ns.length - 1]; if (l && x.notes.every((n) => n.isTieDestination)) { l.e = e; return; } ns.push({ s: st, e, p: Math.max(...x.notes.map((n) => n.realValue)), b, i, v }); });
  const status = h("p", { class: "note", role: "status" }), result = h("div", { class: "gr-res" }), now = h("div", { class: "af-now", "aria-hidden": "true" }, h("b", null, "—"), h("span", { class: "af-dial" }, h("i")), h("small", null, "")), rec = h("button", { class: "rec", disabled: !ns.length }, icon("mic", 22), "Tocar y medir");
  status.textContent = ns.length ? `«${ed.track.name}», ${barsText(a, z)}${name ? ` (${name})` : ""}. Una nota a la vez. Usa audífonos.` : "Aquí no hay notas que comparar. Ponte en una pista con melodía.";
  let fr: Frame[] = [], O: Over | null = null, busy = false, raf = 0, sum: Tuned[] = [];
  /** La línea: alto = afinación. Verde dentro del margen, rojo arriba, azul abajo. */
  const draw = () => c.setOverlay(!fr.length && !sum.length ? null : (at) => {
    const out: Element[] = [], rows = new Map<number, { n: Target; x0: number; x1: number; y: number }[]>();
    ns.forEach((n, i) => { const p = at(t, n.b, n.v, n.i); if (!p) return; const q = ns[i + 1], r = q ? at(t, q.b, q.v, q.i) : null, x1 = r && Math.abs(r.y - p.y) < 4 ? r.x : p.x + Math.max(26, p.w + 18), l = rows.get(Math.round(p.y)) ?? []; l.push({ n, x0: p.x, x1, y: p.y }); rows.set(Math.round(p.y), l); });
    const H = 40; for (const l of rows.values()) {
      const L = Math.min(...l.map((x) => x.x0)) - 6, R = Math.max(...l.map((x) => x.x1)) + 6, svg = document.createElementNS(NS, "svg"), mk = (k: string, o: Record<string, string | number>) => { const e = document.createElementNS(NS, k); for (const [q, w] of Object.entries(o)) e.setAttribute(q, String(w)); svg.append(e); return e; }, Y = (d: number) => H / 2 - Math.max(-1, Math.min(1, d)) * (H / 2 - 3);
      svg.setAttribute("width", String(R - L)); svg.setAttribute("height", String(H)); svg.setAttribute("style", `left:${L}px;top:${l[0].y - H - 2}px`); mk("rect", { x: 0, y: Y(tol / 100), width: R - L, height: Y(-tol / 100) - Y(tol / 100), fill: "rgba(36,112,31,.14)" }); mk("line", { x1: 0, x2: R - L, y1: H / 2, y2: H / 2, stroke: "rgba(36,112,31,.6)", "stroke-dasharray": "3 4" });
      for (const x of l) { let d = "", last = -1, col = ""; const flush = () => { if (d) mk("path", { d, fill: "none", stroke: col, "stroke-width": 2.6, "stroke-linecap": "round", "stroke-linejoin": "round" }); d = ""; };
        for (const f of fr) { if (f.k < x.n.s || f.k >= x.n.e || f.m === null) continue; const o = off(f.m, x.n.p, oct), cc = Math.abs(o) >= 0.8 ? COL.otra : o > tol / 100 ? COL.arriba : o < -tol / 100 ? COL.abajo : COL.bien, X = x.x0 - L + ((f.k - x.n.s) / (x.n.e - x.n.s)) * (x.x1 - x.x0 - 3), y = Y(o); if (cc !== col || f.k - last > 240) { const p = d && f.k - last <= 240 ? d.split(/(?=[ML])/).pop()!.slice(1) : ""; flush(); col = cc; d = p ? `M${p}` : ""; } d += `${d ? "L" : "M"}${X.toFixed(1)} ${y.toFixed(1)}`; last = f.k; } flush();
        const u = sum.find((q) => q.n === x.n); if (u && u.late > 90) { const X = x.x0 - L + (Math.min(u.late, x.n.e - x.n.s) / (x.n.e - x.n.s)) * (x.x1 - x.x0); mk("line", { x1: x.x0 - L, x2: X, y1: H - 2, y2: H - 2, stroke: "#d98a00", "stroke-width": 3 }); } }
      out.push(svg);
    } return out; });
  const paint = () => {
    const cnt = (k: keyof typeof TXT) => sum.filter((x) => verdict(x, tol) === k).length, d = drift(sum), late = sum.filter((x) => x.late > 90 && x.cents !== null).length, bad = sum.filter((x) => ["arriba", "abajo", "otra"].includes(verdict(x, tol))).sort((x, y) => Math.abs(y.cents!) - Math.abs(x.cents!)).slice(0, 6);
    result.replaceChildren(h("p", null, `${cnt("bien")} de ${sum.length} notas afinadas.${late ? ` ${late} ${late === 1 ? "entró" : "entraron"} tarde.` : ""}${cnt("callada") ? ` ${cnt("callada")} no las oí.` : ""}`), ...(d ? [h("p", { class: "gr-tip" }, `Casi todo va ${Math.abs(d)} cents ${d > 0 ? "arriba" : "abajo"}: afina el instrumento antes de corregir los dedos.`)] : []),
      h("div", { class: "gr-key" }, ...(["bien", "arriba", "abajo", "otra"] as const).map((k) => h("span", { style: `--k:${COL[k]}` }, TXT[k])), h("span", { style: "--k:#d98a00" }, "Tarde")),
      ...bad.map((x) => h("button", { class: "ar-mark", onclick: () => ed.setCursor({ t, b: x.n.b, v: x.n.v, i: x.n.i }) }, h("b", null, `${midiName(x.n.p, "es")}, compás ${x.n.b + 1}`), h("span", null, verdict(x, tol) === "otra" ? `Sonó ${midiName(x.n.p + Math.round(x.cents! / 100), "es")}.` : `${Math.abs(x.cents!)} cents ${x.cents! > 0 ? "arriba" : "abajo"}.`))));
  };
  const finish = async () => { const o = O; if (!o) return; O = null; cancelAnimationFrame(raf); rec.replaceChildren(icon("mic", 22), "Otra vez"); rec.classList.remove("on"); now.querySelector("b")!.textContent = "—"; await o.stop(); if (!root.isConnected) return; const last = Math.max(0, ...fr.map((f) => f.k)), done = ns.filter((n) => n.s < last); if (fr.filter((f) => f.m !== null).length < 4) { status.textContent = "Casi no te oí. Revisa la barra de nivel y vuelve a intentar."; return; } sum = perNote(done, fr, oct); status.textContent = "Listo. La línea se queda sobre las notas hasta que cierres."; draw(); paint(); };
  rec.onclick = async () => {
    if (O) { void finish(); return; } if (busy) return; busy = true; fr = []; sum = []; result.replaceChildren(); c.setOverlay(null); const o = await over(c, a, z, { end: () => void finish() }); busy = false; if (!o) return; if (!root.isConnected) { o.cancel(); return; } O = o; rec.replaceChildren(icon("close", 22), "Detener"); rec.classList.add("on"); status.textContent = "Toca o canta con la canción…";
    const mic = o.rec.mic!, an = mic.ac.createAnalyser(), buf = new Float32Array(4096), sr = mic.ac.sampleRate, dial = now.querySelector("i") as HTMLElement, lab = now.querySelector("b")!, sm = now.querySelector("small")!; an.fftSize = 4096; mic.out.connect(an); let i = 0, drawn = 0;
    const loop = () => {
      if (O !== o) return; raf = requestAnimationFrame(loop); if (++i % 2) return; const mid = o.tick(); if (mid < 0 || (fr.length && mid < fr[fr.length - 1].k - 960)) return; an.getFloatTimeDomainData(buf);
      const n = ns.find((q) => mid >= q.s && mid < q.e), half = n && n.p < 45 ? buf : buf.subarray(2048), hz = yinHz(half, sr, 0.15, n ? Math.max(28, 440 * 2 ** ((n.p - 69 - 14) / 12)) : 50, 2200), m = hz ? 69 + 12 * Math.log2(hz / 440) : null; // la altura corresponde al centro de lo que se analiza
      const k = mid - ((half.length / 2 / sr) * ed.tempoHere * engine.speed * 960) / 60; fr.push({ k, m }); lab.textContent = m === null ? "—" : midiName(Math.round(m), "es"); if (m !== null && n) { const d = off(m, n.p, oct); dial.style.left = `${(50 + Math.max(-1, Math.min(1, d * 1.6)) * 46).toFixed(1)}%`; dial.style.background = Math.abs(d) >= 0.8 ? COL.otra : d > tol / 100 ? COL.arriba : d < -tol / 100 ? COL.abajo : COL.bien; sm.textContent = Math.abs(d) >= 0.8 ? `va ${midiName(n.p, "es")}` : `${d > 0 ? "+" : "−"}${Math.abs(Math.round(d * 100))} cents`; }
      if (performance.now() - drawn > 140) { drawn = performance.now(); draw(); }
    }; loop();
  };
  const seg = h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué tan estricto" }, ...([[35, "Suelto"], [20, "Normal"], [10, "Estricto"]] as [number, string][]).map(([k, l]) => h("button", { "aria-pressed": k === tol, onclick: (e: Event) => { tol = k; P["af:tol"] = k; c.savePrefs(); seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); draw(); if (sum.length) paint(); } }, l)));
  const root = h("div", { class: "gr" }, status, h("div", { class: "gr-acts" }, rec), now, levelBar({ idle: "Al tocar, aquí ves si te oigo bien." }), result, h("div", { class: "field" }, h("span", { class: "lbl" }, "Margen"), seg), h("label", { class: "inline" }, h("input", { type: "checkbox", checked: oct, onchange: (e: Event) => { oct = (e.target as HTMLInputElement).checked; P["af:oct"] = oct; c.savePrefs(); if (sum.length) { sum = perNote(sum.map((x) => x.n), fr, oct); paint(); } draw(); } }), "La octava no importa (para cantar)"), inputChip(s));
  s.panel("Tu afinación", "dock", root); gone(root, () => { cancelAnimationFrame(raf); O?.cancel(); O = null; c.setOverlay(null); });
}
