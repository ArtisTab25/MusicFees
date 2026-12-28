// El atril de la escena: la tira (tablatura, partitura o acordes) que avanza con la música y se toca. Va fija arriba, como
// lienzo propio (nítida y barata), o dentro de la escena junto al mástil, como textura del mismo dibujo.
import { h } from "../../ui/dom";
import { actual, armar, cerca, forma, Reloj, type Cel, type Tira } from "./tira";
import { ancho } from "./tira";
import { aTick, diagrama, pintar, type Lectura, type Pinta } from "./pintar";
import type { Stage3D } from "./scene";

export { armar };
export type Sitio = "arriba" | "mastil";
export interface AtrilOpts { stage: Stage3D; host: HTMLElement; /** tocar un golpe: saltar ahí */ seek: (c: Cel, preview: boolean) => void; /** tocar la tarjeta del acorde */ card?: () => void; /** se empezó a arrastrar */ grab: () => void; /** mientras suena, llegó a otro golpe */ beat: (c: Cel) => void; /** nombre de un acorde por sus notas */ name: (pitches: number[]) => string; /** dice cómo se llama lo que se ve */ say: () => string }

export class Atril {
  readonly el = h("canvas", { class: "atril", role: "img", "aria-label": "Tablatura en la escena", hidden: true }) as HTMLCanvasElement;
  readonly card = h("canvas", { class: "atril-acorde", role: "img", hidden: true }) as HTMLCanvasElement;
  private off = document.createElement("canvas"); private tira: Tira | null = null; private how: Lectura | "no" = "no"; private sitio: Sitio = "arriba"; private look: Partial<Pinta> = {};
  private clock = new Reloj(); private raf = 0; private last = 0; private seen: Cel | null = null; private drag: { px: number; pos: number; cel: Cel | null } | null = null; private inScene = false; private cardKey = ""; private strings = 0; private cardOn = false; private lastForm: { name: string; frets: number[] } | null = null;
  private ro = new ResizeObserver(() => this.fit());
  constructor(private o: AtrilOpts) {
    this.ro.observe(o.host);
    const at = (e: PointerEvent) => e.clientX - this.el.getBoundingClientRect().left; let id = -1, moved = 0, x0 = 0;
    this.el.addEventListener("pointerdown", (e) => { if (id >= 0) return; id = e.pointerId; moved = 0; x0 = e.clientX; try { this.el.setPointerCapture(id); } catch { /* sintético */ } this.start(at(e)); });
    this.el.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; moved = Math.max(moved, Math.abs(e.clientX - x0)); if (moved >= 6) this.move(at(e)); });
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; if (moved < 6 && e.type !== "pointercancel") this.tap(at(e)); else this.end(); }; this.el.addEventListener("pointerup", up); this.el.addEventListener("pointercancel", up);
    o.stage.onSheet = (k, x) => { const px = x * this.W; if (k === "down") this.start(px); else if (k === "move") this.move(px); else if (k === "tap") this.tap(px); else this.end(); };
  }
  /** Ancho con el que se dibuja (en píxeles de la pantalla o, en la escena, del lienzo). */
  private get W() { return this.inScene ? 560 : this.el.clientWidth; }
  private get H() { return this.inScene ? 196 : this.el.clientHeight; }
  get on() { return this.how !== "no" && !!this.tira; }
  get pos() { return this.clock.en(performance.now()); }
  get data() { return this.tira; }

  set(t: Tira | null, how: Lectura | "no", sitio: Sitio, look: Partial<Pinta>, strings: number, card: boolean) {
    this.tira = t; this.how = how; this.sitio = sitio; this.look = look; this.strings = strings; this.cardOn = card; this.cardKey = ""; this.lastForm = null; this.fit();
  }
  /** Acomoda tamaños y dónde va. */
  fit() {
    const on = this.on; this.inScene = on && this.sitio === "mastil" && this.o.stage.setSheet(this.scene()); if (!on || !this.inScene) this.o.stage.setSheet(null);
    { const see = on && !this.inScene; this.el.hidden = !see; if (see && !this.el.isConnected) this.o.host.append(this.el); else if (!see) this.el.remove(); } this.el.style.maxHeight = this.how === "tab" && this.tira ? `${64 + 26 * Math.max(2, this.tira.lines.length - 1)}px` : ""; const H = Math.max(1, this.o.host.clientHeight); this.o.stage.setPad(on && !this.inScene ? Math.min(0.62, (this.el.offsetTop + this.el.offsetHeight) / H) : 0);
    if (on && !this.inScene) { const r = Math.min(2, devicePixelRatio || 1), w = Math.round(this.el.clientWidth * r), hh = Math.round(this.el.clientHeight * r); if (this.el.width !== w) this.el.width = w; if (this.el.height !== hh) this.el.height = hh; } this.draw();
  }
  private scene() { this.off.width = 1120; this.off.height = 392; return this.off; }

  // ---------- el tiempo ----------
  fija(t: number) { if (this.drag) return; this.clock.fija(t, performance.now()); this.draw(); }
  aviso(t: number, seek: boolean) { this.clock.aviso(t, performance.now(), seek); if (!this.raf) this.loop(); }
  para() { this.clock.para(); cancelAnimationFrame(this.raf); this.raf = 0; }
  private loop = () => {
    this.raf = 0; if (!this.clock.corre) return; const now = performance.now(); if (now - this.last >= (innerWidth < 900 ? 31 : 15)) { this.last = now; const t = this.tira, c = t && t.cels[actual(t.cels, this.pos)]; if (c && c !== this.seen) { this.seen = c; this.o.beat(c); } this.draw(); } this.raf = requestAnimationFrame(this.loop);
  };
  /** Pinta donde va la música ahora. */
  draw() {
    const pos = this.drag?.pos ?? this.pos; this.o.stage.rainAt(pos); const t = this.tira; this.drawCard(pos); if (!t || this.how === "no") return;
    const c = this.inScene ? this.off : this.el, w = this.W, hh = this.H; if (w < 20 || hh < 20) return; const g = c.getContext("2d")!; g.setTransform(c.width / w, 0, 0, c.height / hh, 0, 0); pintar(g, t, { w, h: hh, pos, how: this.how, ...this.look }); if (this.inScene) this.o.stage.sheetChanged();
    const i = actual(t.bars, pos), l = `${this.o.say()}, compás ${t.bars[Math.max(0, i)]?.n ?? 1}`; if (this.el.getAttribute("aria-label") !== l) this.el.setAttribute("aria-label", l);
  }
  /** El acorde que suena, con su diagrama: el escrito en la canción o, si no hay, el que forman las notas. */
  private drawCard(pos: number) {
    const t = this.tira; if (!t || !this.cardOn || this.how === "chords") return this.noCard();
    const c = t.chords[actual(t.chords, pos)], cel = t.cels[actual(t.cels, pos)], f = cel && this.strings ? forma(cel.notes, this.strings) : undefined, name = this.look.guess ? (f && cel ? this.o.name(cel.notes.filter((m) => !m.dead).map((m) => m.pitch)) : this.lastForm?.name ?? "") : c?.name ?? ""; if (f && name) this.lastForm = { name, frets: f };
    const frets = f ?? (this.lastForm?.name === name ? this.lastForm.frets : c?.frets); if (!name || !frets) return this.noCard();
    const key = `${name}|${frets}`; if (key === this.cardKey) return; this.cardKey = key; this.card.hidden = false; if (!this.card.isConnected) { this.o.host.append(this.card); if (!this.card.onclick) this.tapCard(); } const r = Math.min(3, devicePixelRatio || 1), w = 96, hh = 124; this.card.width = w * r; this.card.height = hh * r; const g = this.card.getContext("2d")!; g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = "rgba(34,27,24,.82)"; g.beginPath(); g.roundRect(0.5, 0.5, w - 1, hh - 1, 12); g.fill(); g.strokeStyle = "#57493e"; g.stroke(); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f0bb55"; let s = 23; const F = (q: number) => `400 ${q}px "Petaluma Script", "Atkinson Hyperlegible Next", serif`; g.font = F(s); const tw = g.measureText(name).width; if (tw > w - 14) { s *= (w - 14) / tw; g.font = F(s); } g.fillText(name, w / 2, 18); diagrama(g, frets, 20, 50, 50, 64, "#b9ab9c", "#f1e9df"); this.card.setAttribute("aria-label", `Acorde ${name}: ${frets.map((v) => (v < 0 ? "no suena" : v)).join(", ")}`);
  }

  /** La tarjeta del acorde también se toca: abre el armador para nombrarlo o cambiarlo. */
  private tapCard() { const f = this.o.card; if (!f) return; const k = this.card; k.setAttribute("role", "button"); k.tabIndex = 0; k.classList.add("toca"); k.title = "Nombrar o cambiar este acorde"; k.onclick = f; k.onpointerdown = (e) => e.stopPropagation(); k.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); f(); } }; }
  private noCard() { this.card.hidden = true; this.card.remove(); this.cardKey = ""; }

  // ---------- tocar y arrastrar ----------
  private start(px: number) { this.drag = { px, pos: this.pos, cel: null }; }
  private near(tick: number) { const t = this.tira; if (!t?.cels.length) return null; const i = Math.max(0, actual(t.cels, tick)), a = t.cels[i], b = t.cels.find((c, k) => k > i && c.t > a.t); return b && Math.abs(b.t - tick) < Math.abs(a.t - tick) ? b : a; }
  private move(px: number) {
    const d = this.drag, t = this.tira; if (!d || !t) return; if (!d.cel) this.o.grab(); d.pos = Math.max(0, Math.min(t.end - 1, d.pos - ((px - d.px) / ancho(t)) * 960)); d.px = px; const c = this.near(d.pos); if (c) d.cel = c; if (!this.pend) this.pend = requestAnimationFrame(this.paso);
  }
  /** Al arrastrar llegan más avisos que cuadros: se pinta una vez por cuadro, y la mano del 3D se acomoda unas ocho veces por segundo. */
  private pend = 0; private told: Cel | null = null; private toldT = 0;
  private paso = () => { this.pend = 0; const d = this.drag; if (!d) return; const now = performance.now(); if (d.cel && d.cel !== this.told) { if (now - this.toldT > 120) { this.toldT = now; this.told = d.cel; this.o.seek(d.cel, true); } else this.pend = requestAnimationFrame(this.paso); } if (d.pos !== this.shownPos) { this.shownPos = d.pos; this.draw(); } };
  private shownPos = -1;
  private tap(px: number) { const d = this.drag; this.drag = null; if (!d || !this.tira) return; const c = this.near(aTick(this.tira, this.W, d.pos, px)); if (c) this.o.seek(c, false); }
  private end() { const c = this.drag?.cel; this.drag = null; this.told = null; this.shownPos = -1; if (c) this.o.seek(c, false); this.draw(); }
  /** Lleva la tira al golpe que se ve (paso a paso o al mover el cursor). */
  a(b: Cel["b"]) { if (!this.tira) return null; const c = cerca(this.tira, b, this.pos); if (c && !this.clock.corre) this.fija(c.t); return c; }
  dispose() { this.para(); cancelAnimationFrame(this.pend); this.ro.disconnect(); this.o.stage.onSheet = null; this.el.remove(); this.card.remove(); }
}
