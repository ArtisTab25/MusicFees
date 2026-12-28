import test from "node:test"; import assert from "node:assert/strict";
import { Duo, juntar, type DuoEnv } from "../src/collab/duo"; import { huella } from "../src/score/merge"; import { applyOp, createSong, finishScore, fromJson, toJson, type Op } from "../src/score/model";

const nota = (b: number, fret: number, i = 0): Op => ({ k: "fret", t: 0, b, v: 0, i, str: 3, fret } as Op);
const con = (json: string, ...ops: Op[]) => { let s = fromJson(json); for (const o of ops) s = applyOp(s, o); finishScore(s); return toJson(s); };
const frets = (json: string) => fromJson(json).tracks[0].staves[0].bars.map((b) => b.voices[0].beats.flatMap((x) => x.notes.map((n) => n.fret)).join());
const base0 = toJson(createSong("blank_gtr", 6));

/** Una nube de mentira: entrega con retraso, y a cada quien se le puede cortar la señal. */
class Red {
  q: (() => void)[] = []; on = new Map<string, boolean>(); n = new Map<string, Nodo>();
  bcast(from: string, f: (n: Nodo) => void) { for (const [k, n] of this.n) if (k !== from) this.q.push(() => { if (this.on.get(k)) f(n); }); }
  async corre() { for (let i = 0; i < 400; i++) { await Promise.resolve(); await Promise.resolve(); const f = this.q.shift(); if (!f) { await new Promise((r) => setTimeout(r)); if (!this.q.length) return; continue; } f(); } throw new Error("no se calma"); }
}
class Nodo {
  json: string; versiones: string[] = []; dice: string[] = []; duo: Duo;
  constructor(readonly k: string, private r: Red, json: string) {
    this.json = json; r.n.set(k, this); r.on.set(k, true); const yo = this;
    const env: DuoEnv = { me: k, json: () => yo.json, put: (j) => { yo.json = j; }, others: () => [...r.n.keys()].filter((x) => x !== k && r.on.get(x)), keep: (j) => { yo.versiones.push(j); }, say: (m) => { yo.dice.push(m); }, joined: () => {},
      send: (ev, p) => { if (!r.on.get(k)) return; r.bcast(k, (n) => { if (ev === "hello") { if (!p.only || p.only === n.k) n.duo.hello(p.from as string); } else if (ev === "copy") { if (p.to === n.k) n.duo.copy(p.from as string, p.json as string, !!p.joined); } else n.duo.checked(p.from as string, p.h as string, true); }); } };
    this.duo = new Duo(env); this.duo.base = json;
  }
  /** `pierde`: la nube nunca confirma aunque parezca haber señal (el corte todavía no se nota). */
  edita(op: Op, pierde = false) { this.json = con(this.json, op); if (!this.r.on.get(this.k)) { this.duo.out(null); return; } if (pierde) { this.duo.out(Promise.resolve(false)); return; } this.duo.out(Promise.resolve(true)); this.r.bcast(this.k, (n) => { n.json = con(n.json, op); }); }
  corta() { this.r.on.set(this.k, false); } vuelve() { this.r.on.set(this.k, true); this.duo.joined(); }
}
const par = () => { const r = new Red(); return { r, a: new Nodo("a", r, base0), b: new Nodo("b", r, base0) }; };
const iguales = (a: Nodo, b: Nodo) => assert.equal(huella(a.json), huella(b.json));

test("dúo: con señal todo llega; sin cambios al volver, no pasa nada", async () => {
  const { r, a, b } = par(); a.edita(nota(0, 3)); b.edita(nota(1, 5)); await r.corre(); iguales(a, b); assert.deepEqual(frets(a.json).slice(0, 2), ["3", "5"]); b.corta(); b.vuelve(); await r.corre(); iguales(a, b); assert.equal(b.versiones.length, 0);
});
for (const quien of ["a", "b"] as const) test(`dúo: se corta la señal de «${quien}», los dos escriben compases distintos y al volver queda todo en los dos`, async () => {
  const { r, a, b } = par(); a.edita(nota(0, 3)); await r.corre(); for (const n of [a, b]) n.duo.common(n.json); const x = quien === "a" ? a : b, y = x === a ? b : a;
  x.corta(); x.edita(nota(2, 7)); x.edita(nota(3, 8)); y.edita(nota(4, 9)); y.edita(nota(5, 10)); await r.corre(); assert.notEqual(huella(a.json), huella(b.json)); x.vuelve(); await r.corre(); iguales(a, b); assert.deepEqual(frets(a.json), ["3", "", "7", "8", "9", "10"]); assert.ok(x.dice.some((m) => /junté/.test(m))); assert.equal(a.duo.dirty || b.duo.dirty, false);
});
test("dúo: el mismo compás cambiado en los dos lados queda igual en ambos y nada se borra", async () => {
  for (const q of ["a", "b"] as const) { const { r, a, b } = par(), x = q === "a" ? a : b, y = x === a ? b : a; x.corta(); x.edita(nota(2, 7)); x.edita(nota(3, 1)); y.edita(nota(2, 12)); await r.corre(); x.vuelve(); await r.corre(); iguales(a, b); assert.equal(frets(a.json)[2], q === "a" ? "7" : "12", "gana la llave menor"); assert.equal(frets(a.json)[3], "1"); if (q === "b") assert.ok(b.versiones.some((v) => frets(v)[2] === "7"), "lo que perdió está en Versiones"); }
});
test("dúo: se cae la nube para los dos y vuelven a la vez", async () => {
  const { r, a, b } = par(); a.corta(); b.corta(); a.edita(nota(0, 1)); b.edita(nota(1, 2)); a.edita(nota(3, 5)); b.edita(nota(3, 6)); r.on.set("a", true); r.on.set("b", true); a.duo.joined(); b.duo.joined(); await r.corre(); a.duo.check(); b.duo.check(); await r.corre(); iguales(a, b); assert.deepEqual(frets(a.json).slice(0, 4), ["1", "2", "", "5"]); assert.ok(b.versiones.some((v) => frets(v)[3] === "6"));
});
test("dúo: un cambio que la nube nunca confirmó también se recupera", async () => {
  const { r, a, b } = par(); b.edita(nota(1, 9), true); await r.corre(); assert.equal(b.duo.dirty, true); b.corta(); b.vuelve(); await r.corre(); iguales(a, b); assert.equal(frets(a.json)[1], "9");
});
test("dúo: un mensaje perdido sin que nadie lo note se corrige con la huella", async () => {
  const { r, a, b } = par(); a.json = con(a.json, nota(4, 4)); a.duo.check(); await r.corre(); iguales(a, b); assert.equal(frets(b.json)[4], "4");
});
test("dúo: uno agrega compases y el otro escribe; si no se puede juntar, no se pierde ninguna de las dos", async () => {
  const { r, a, b } = par(); b.corta(); b.edita({ k: "barIns", at: 6 } as Op); b.edita(nota(6, 2)); await r.corre(); b.vuelve(); await r.corre(); iguales(a, b); assert.equal(fromJson(a.json).masterBars.length, 7, "solo uno cambió: queda completo");
  const c = par(); c.b.corta(); c.b.edita({ k: "barIns", at: 6 } as Op); c.a.edita(nota(0, 11)); await c.r.corre(); c.b.vuelve(); await c.r.corre(); iguales(c.a, c.b); assert.ok(c.b.versiones.some((v) => fromJson(v).masterBars.length === 7)); assert.ok(c.b.dice.some((m) => /Versiones/.test(m)));
});
test("dúo: mientras llega la copia junta, lo recién escrito no se pierde", async () => {
  const { r, a, b } = par(); b.corta(); b.edita(nota(1, 3)); b.vuelve(); r.q.shift()!(); a.json = con(a.json, nota(5, 6)); await r.corre(); a.duo.check(); b.duo.check(); await r.corre(); iguales(a, b); assert.deepEqual([frets(a.json)[1], frets(a.json)[5]], ["3", "6"]);
});
test("juntar: volumen y nombre cambiados en los dos lados dan lo mismo desde cada lado", () => {
  const A = con(base0, { k: "trackProp", t: 0, prop: "volume", val: 4 } as Op, nota(0, 1)), B = con(base0, { k: "trackProp", t: 0, prop: "volume", val: 9 } as Op, nota(1, 1)); assert.equal(huella(juntar(base0, A, B, true).json), huella(juntar(base0, B, A, false).json));
  assert.equal(juntar(null, A, B, false).whole, true);
});
