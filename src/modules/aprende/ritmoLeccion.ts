// La lección con ritmo: entrada de un compás, clic, y al final dice si vas adelantado, atrasado o parejo, nota por nota.
import { h } from "../../ui/dom";
import { ctx } from "../../band/synth";
import { getLatency } from "../../player/latency";
import { openTaps } from "../../practice/metroPlayer";
import { addToma, align, feel, feelText, marco, median, PRONTO, subAt, type Marco } from "../../practice/pulso";
import { beat } from "../../diario/diario";
import { bajar, linea } from "../../compose/oido";
import type { Lick } from "./lecciones";

/** Un golpe cualquiera: cuenta para el tiempo, no para la nota. */
export const ANY = -1;
export interface RitmoCtx {
  prefs: Record<string, unknown>; savePrefs: () => void; perc: boolean;
  /** Enseña el paso que sigue. */ show: (s: Lick | null) => void;
  /** ¿Lo tocado es de ese paso? */ same: (s: Lick, midis: number[]) => boolean;
  /** Terminó: porcentaje de notas bien y a tiempo. */ done: (pct: number) => void;
  /** Al empezar y al parar. */ onRun: (on: boolean) => void;
}
export const TEMPOS = [50, 60, 70, 80, 90, 100, 110, 120, 140, 160];
export class Ritmo {
  readonly el = h("div", { class: "rit" });
  private steps: Lick[] = []; private m: Marco = marco([{ groups: [1, 1, 1, 1], den: 4 }]); bpm = 70; running = false; private zero = 0; private got: { t: number; midis: number[] }[] = []; private timers: number[] = []; private raf = 0; private stopMic: (() => void) | null = null; private srcs: OscillatorNode[] = []; private rec: { t: number; b: Float32Array }[] = []; private turn = 0;
  private strip = h("div", { class: "rit-tira", role: "img", "aria-label": "Las notas y tus golpes" }); private head = h("i", { class: "rit-aguja" }); private say = h("p", { class: "rit-dice", role: "status" });
  private go = h("button", { class: "sbtn rit-go", onclick: () => (this.running ? this.stop() : void this.start()) }, "Empezar"); private pad = h("button", { class: "sbtn rit-pad" }, "Marcar el ritmo aquí");
  private tempo = h("output", null); private phones = h("input", { type: "checkbox" }) as HTMLInputElement; private phonesL = h("label", { class: "check", hidden: true }, this.phones, " Traigo audífonos: que el clic siga sonando"); mic = false;
  constructor(private c: RitmoCtx) {
    const nudge = (d: number) => { const i = TEMPOS.indexOf(this.bpm), n = i < 0 ? TEMPOS.reduce((a, b) => (Math.abs(b - this.bpm) < Math.abs(a - this.bpm) ? b : a)) : TEMPOS[Math.max(0, Math.min(TEMPOS.length - 1, i + d))]; this.setBpm(n); this.c.prefs["learn:ritmo"] = n; this.c.savePrefs(); };
    this.phones.checked = c.prefs["learn:audif"] === true; this.phones.onchange = () => { c.prefs["learn:audif"] = this.phones.checked; c.savePrefs(); };
    this.pad.addEventListener("pointerdown", (e) => { e.preventDefault(); this.hit([ANY], e.timeStamp); });
    this.pad.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); this.hit([ANY], e.timeStamp); } });
    this.el.append(h("div", { class: "rit-tempo" }, h("button", { class: "sbtn", "aria-label": "Más lento", onclick: () => nudge(-1) }, "−"), this.tempo, h("button", { class: "sbtn", "aria-label": "Más rápido", onclick: () => nudge(1) }, "+"), this.go), this.strip, this.say, this.phonesL, this.pad); this.setBpm(this.bpm); (this.el as unknown as { __ritmo: Ritmo }).__ritmo = this;
  }
  setBpm(n: number) { this.stop(); this.bpm = n; this.tempo.textContent = `${n} por minuto`; }
  /** `bars`: los compases que cubren los pasos; sin eso, 4/4 hasta que alcance. */
  load(steps: Lick[], o: { bars?: { groups: number[]; den: number }[]; bpm?: number } = {}) {
    this.stop(); this.steps = steps.filter((s) => s.at !== undefined); const last = this.steps[this.steps.length - 1]?.at ?? 0; this.m = marco(o.bars?.length ? o.bars : Array.from({ length: Math.floor(last / 4) + 1 }, () => ({ groups: [1, 1, 1, 1], den: 4 })));
    this.setBpm(o.bpm ?? Number(this.c.prefs["learn:ritmo"] ?? 70)); this.say.textContent = this.steps.length < 4 ? "Hacen falta al menos cuatro notas para medir el ritmo." : "Primero suena un compás de entrada; luego tocas con el clic."; this.say.className = "rit-dice"; this.go.toggleAttribute("disabled", this.steps.length < 4); this.draw(); this.c.show(this.steps[0] ?? null);
  }
  private ms(q: number) { return this.zero + (q * 60000) / this.bpm; }
  /** Retraso del clic hasta el oído (ms): el medido por ti o el que reporta el equipo. */
  private out(ac: AudioContext) { return getLatency() || ((ac.outputLatency || ac.baseLatency || 0) * 1000); }
  async start() {
    if (this.running || this.steps.length < 4) return; const ac = ctx(), my = ++this.turn; this.running = true; this.got = []; this.go.textContent = "Parar"; this.say.textContent = "Prepárate…"; this.say.className = "rit-dice"; this.draw(); this.c.onRun(true);
    if (ac.state !== "running") await ac.resume().catch(() => undefined);
    if (this.mic) try {
      this.rec = []; const t = await openTaps(ac, (at) => { if (this.turn === my && this.c.perc) this.hit([ANY], when(at)); }, true, (at, b) => { if (this.turn === my && !this.c.perc) this.rec.push({ t: when(at), b }); });
      const when = (at: number) => performance.now() + (at - ac.currentTime - (getLatency() ? 0 : t.mic.info.lag)) * 1000;
      this.stopMic = () => { t.node.disconnect(); t.mic.close(); };
    } catch { if (this.turn === my) { this.stop(); this.mark("No pude usar el micrófono: revisa el permiso.", "bad"); } return; }
    if (this.turn !== my || !this.running) { this.stopMic?.(); this.stopMic = null; return; }
    const q = 60 / this.bpm, t0 = ac.currentTime + 0.25, start = t0 + this.m.entryLen * q; this.zero = performance.now() + (start - ac.currentTime) * 1000 + this.out(ac);
    for (const k of this.m.entry) this.click(ac, t0 + k.at * q, k.lv); if (!this.mic || this.phones.checked) for (const k of this.m.clicks) this.click(ac, start + k.at * q, k.lv);
    this.timers.push(window.setTimeout(() => { this.say.textContent = "Ahora."; }, this.zero - performance.now() - 60));
    this.steps.forEach((s, i) => { const nx = this.steps[i + 1]; if (nx) this.timers.push(window.setTimeout(() => this.c.show(nx), this.ms((s.at! + nx.at!) / 2) - performance.now())); });
    const end = this.steps[this.steps.length - 1].at! + 0.9; this.timers.push(window.setTimeout(() => void this.finish(), this.ms(end) - performance.now() + 200)); this.c.show(this.steps[0]);
    const W = this.span(), move = () => { if (!this.running) return; const x = (performance.now() - this.zero) / (60000 / this.bpm); this.head.style.left = `${Math.max(0, Math.min(100, ((x + 0.5) / W) * 100))}%`; this.raf = requestAnimationFrame(move); }; this.head.hidden = false; move();
  }
  private click(ac: AudioContext, at: number, lv: number) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = [1175, 1480, 1760][lv]; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime([0.18, 0.24, 0.3][lv], at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045); o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + 0.06); this.srcs.push(o); }
  /** Algo sonó: `t` en el reloj de performance. */
  hit(midis: number[], t = performance.now()) { if (!this.running) return; beat("leccion"); this.got.push({ t, midis }); this.pad.classList.add("on"); setTimeout(() => this.pad.classList.remove("on"), 90); }
  stop() { this.turn++; this.timers.forEach(clearTimeout); this.timers = []; cancelAnimationFrame(this.raf); this.stopMic?.(); this.stopMic = null; for (const o of this.srcs) { try { o.stop(); o.disconnect(); } catch { /* ya paró */ } } this.srcs = []; this.head.hidden = true; const was = this.running; this.running = false; this.go.textContent = "Empezar"; if (was) { this.say.textContent = ""; this.c.onRun(false); } }
  private mark(t: string, cls: string) { this.say.textContent = t; this.say.className = `rit-dice ${cls}`; }
  private span() { return (this.steps[this.steps.length - 1]?.at ?? 0) + 1; }
  private draw(each: { d: number | null; good: boolean }[] = []) {
    const W = this.span(), x = (q: number) => `${((q + 0.5) / W) * 100}%`; this.strip.replaceChildren(h("i", { class: "rit-linea" }), ...this.m.clicks.filter((k) => k.at <= W - 0.5).map((k) => { const e = h("i", { class: `rit-pulso l${k.lv}` }); e.style.left = x(k.at); return e; }),
      ...this.steps.map((s, i) => { const r = each[i], e = h("b", { class: `rit-nota${!r ? "" : r.d === null ? " falta" : !r.good ? " otra" : Math.abs(r.d) <= OK ? " bien" : " corrida"}` }); e.style.left = x(s.at!); if (r?.d) e.style.top = `${50 + Math.max(-38, Math.min(38, (r.d / 120) * 38))}%`; return e; }), this.head);
  }
  /** Con micrófono se lee la toma completa al final: en vivo, las notas pegadas no se distinguen bien. */
  private async heard(): Promise<{ t: number; midis: number[] }[]> {
    const r = this.rec, sr = ctx().sampleRate; this.rec = []; if (!r.length) return []; const N = r[0].b.length, x = new Float32Array(r.length * N); r.forEach((q, i) => x.set(q.b, i * N));
    // La hora de cada bloque tiembla un poco: vale la típica.
    const zero = median(r.map((q, i) => q.t - ((i * N) / sr) * 1000)), from = this.zero - 60000 / this.bpm / 2, l = await linea(await bajar(x, sr), 16000); return l.map((n) => ({ t: zero + n.t * 1000 + PRONTO, midis: [Math.round(n.midi)] })).filter((n) => n.t > from);
  }
  private async finish() {
    const S = this.steps, exp = S.map((s) => this.ms(s.at!)), live = this.mic && !this.c.perc; let got = this.got.slice().sort((a, b) => a.t - b.t); this.stop();
    if (live) { const my = this.turn; this.mark("Escuchando tu toma…", ""); try { got = await this.heard(); } catch { got = []; } if (my !== this.turn) return; }
    // La ventana es menos de la mitad del hueco más corto: así un golpe no se confunde con la nota de al lado.
    const gap = Math.min(...exp.slice(1).map((t, i) => t - exp[i])), tol = Math.max(70, Math.min(260, gap * 0.45)), any = (g: number) => got[g].midis[0] === ANY;
    const to = align(exp, got.map((g) => g.t), tol, (e, g) => any(g) || this.c.same(S[e], got[g].midis)), each = to.map((g, i) => ({ d: g < 0 ? null : got[g].t - exp[i], good: g >= 0 && (any(g) || this.c.same(S[i], got[g].midis)) }));
    const devs = each.flatMap((x, i) => (x.d === null ? [] : [{ t: exp[i], d: x.d }])), p = feel(devs), bad = each.filter((x) => x.d !== null && !x.good).length, miss = each.filter((x) => x.d === null).length, extra = got.length - devs.length, ok = each.filter((x) => x.good && Math.abs(x.d!) <= OK).length;
    this.draw(each); if (!got.length) { this.mark("No oí ninguna nota. Prueba otra vez.", "bad"); this.c.show(S[0]); return; }
    const known = each.filter((x) => x.good).length >= Math.max(4, S.length * 0.4);
    if (known) addToma(each.flatMap((x, i) => (x.d === null ? [] : [{ sub: subAt(this.m, S[i].at!), d: x.d }])), this.bpm);
    const more = [`${ok} de ${S.length} a tiempo`, bad ? `${bad} con otra nota` : "", miss ? `faltaron ${miss}` : "", extra > 0 ? `${extra} de más` : ""].filter(Boolean).join(" · ");
    this.mark(`${known ? feelText(p) : "Reconocí pocas notas de la lección para juzgar tu tiempo."} ${more}.`, known && p.feel === "parejo" && ok >= S.length * 0.8 ? "ok" : ""); this.strip.setAttribute("aria-label", `Tus golpes: ${more}. Arriba de la línea vas antes; abajo, después.`); this.c.show(S[0]); if (known) this.c.done(Math.round((100 * ok) / S.length));
  }
  setMic(on: boolean) { this.stop(); this.mic = on; this.phonesL.hidden = !on; }
}
/** Hasta aquí se cuenta «a tiempo» (ms). */
const OK = 50;
