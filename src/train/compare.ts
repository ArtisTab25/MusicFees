// Grábate encima y compárate (función 12 del plan 2): tu toma contra las notas de la pista, compás por compás.
// Se compara en milisegundos de la canción: cada nota esperada busca el ataque tuyo más cercano.

export interface Expected { t: number; midi: number; bar: number }
export interface Played { t: number; midi: number }
export interface BarReport { bar: number; notes: number; hit: number; wrong: { want: number; got: number }[]; missed: number; meanMs: number; extra: number; /** nota por nota: qué se oyó (null = nada) y cuánto tarde (ms) */ each: { i: number; got: number | null; late: number }[] }
export interface TakeReport { bars: BarReport[]; score: number; meanMs: number; hit: number; total: number }

/**
 * `tol`: ventana de tiempo para contar un ataque como esa nota (ms). `octaves`: si la octava no importa (voz).
 * Un ataque se usa una sola vez. Lo que tocaste sin nota esperada cerca cuenta como «de más».
 */
export function compareTake(exp: Expected[], got: Played[], tol = 120, octaves = true): TakeReport {
  const used = new Set<number>();
  const by = new Map<number, BarReport>();
  const devs: number[] = [];
  const same = (a: number, b: number) => (octaves ? ((Math.round(a) - Math.round(b)) % 12 + 12) % 12 === 0 : Math.round(a) === Math.round(b));
  for (const [i, e] of exp.entries()) {
    const r = by.get(e.bar) ?? { bar: e.bar, notes: 0, hit: 0, wrong: [], missed: 0, meanMs: 0, extra: 0, each: [] };
    r.notes++;
    let best = -1, bd = Infinity;
    got.forEach((g, k) => { const d = Math.abs(g.t - e.t); if (!used.has(k) && d <= tol && d < bd) { bd = d; best = k; } });
    r.each.push({ i, got: best < 0 ? null : got[best].midi ? Math.round(got[best].midi) : e.midi, late: best < 0 ? 0 : got[best].t - e.t });
    if (best < 0) r.missed++;
    else {
      used.add(best);
      const g = got[best], dev = g.t - e.t;
      r.meanMs += dev; devs.push(dev);
      if (g.midi && !same(g.midi, e.midi)) r.wrong.push({ want: e.midi, got: Math.round(g.midi) });
      else r.hit++;
    }
    by.set(e.bar, r);
  }
  // Ataques de más, asignados al compás de la nota esperada más cercana.
  got.forEach((g, i) => {
    if (used.has(i) || !exp.length) return;
    const near = exp.reduce((a, b) => (Math.abs(b.t - g.t) < Math.abs(a.t - g.t) ? b : a));
    const r = by.get(near.bar); if (r) r.extra++;
  });
  const bars = [...by.values()].sort((a, b) => a.bar - b.bar).map((r) => ({ ...r, meanMs: r.hit + r.wrong.length ? Math.round(r.meanMs / (r.hit + r.wrong.length)) : 0 }));
  const total = exp.length, hit = bars.reduce((s, r) => s + r.hit, 0);
  const meanMs = devs.length ? Math.round(devs.reduce((a, b) => a + b, 0) / devs.length) : 0;
  const extra = bars.reduce((s, r) => s + r.extra, 0);
  return { bars, hit, total, meanMs, score: total ? Math.max(0, Math.round(((hit - extra * 0.25) / total) * 100)) : 0 };
}

/** Frase corta para un compás: «adelantado 40 ms · tocaste Fa (va Mi) · faltó 1 nota». */
export function barText(r: BarReport, name: (m: number) => string): string {
  const parts: string[] = [];
  if (Math.abs(r.meanMs) >= 30) parts.push(r.meanMs > 0 ? `atrasado ${r.meanMs} ms` : `adelantado ${-r.meanMs} ms`);
  for (const w of r.wrong.slice(0, 2)) parts.push(`tocaste ${name(w.got)} (va ${name(w.want)})`);
  if (r.wrong.length > 2) parts.push(`y ${r.wrong.length - 2} nota${r.wrong.length > 3 ? "s" : ""} más distinta${r.wrong.length > 3 ? "s" : ""}`);
  if (r.missed) parts.push(`faltó${r.missed > 1 ? "ron" : ""} ${r.missed} nota${r.missed > 1 ? "s" : ""}`);
  if (r.extra) parts.push(`${r.extra} de más`);
  return parts.length ? parts.join(" · ") : "bien";
}

/** Altura (MIDI) cerca de un ataque: mediana de YIN en 40–160 ms después (cuando la nota ya se asentó). */
export function pitchNear(x: Float32Array, sr: number, t: number, yin: (b: Float32Array, sr: number) => number): number {
  const out: number[] = [];
  for (let d = 0.04; d <= 0.16; d += 0.03) {
    const i = Math.round((t + d) * sr), w = Math.min(2048, Math.round(sr / 20));
    if (i < 0 || i + w > x.length) continue;
    const hz = yin(x.subarray(i, i + w), sr);
    if (hz) out.push(69 + 12 * Math.log2(hz / 440));
  }
  out.sort((a, b) => a - b);
  return out.length ? out[out.length >> 1] : 0;
}
