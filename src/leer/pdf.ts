// Texto de un PDF → renglones con sus columnas, para que cada acorde quede sobre su letra.
type It = { str?: string; transform?: number[]; width?: number; height?: number };
export interface PRow { text: string; size: number }
export function pdfRows(items: It[]): PRow[] {
  const l = items.filter((i) => i.str?.trim() && i.transform).map((i) => ({ str: i.str!, x: i.transform![4], y: i.transform![5], w: i.width ?? 0, h: i.height || Math.abs(i.transform![3]) || 10 })); if (!l.length) return [];
  const rows: (typeof l)[] = []; for (const it of l.sort((a, b) => b.y - a.y || a.x - b.x)) { const r = rows.find((q) => Math.abs(q[0].y - it.y) < 3); if (r) r.push(it); else rows.push([it]); }
  // Ancho de una letra: la mediana, para que un título grande no mueva las columnas del texto.
  const per = l.filter((i) => i.str.trim().length > 1 && i.w > 0).map((i) => i.w / i.str.length).sort((a, b) => a - b), cw = per[Math.floor(per.length / 2)] || 5, x0 = Math.min(...l.map((i) => i.x));
  return rows.map((r) => { let s = ""; for (const it of r.sort((a, b) => a.x - b.x)) { s = s.padEnd(Math.max(s.length, Math.round((it.x - x0) / cw))) + it.str; } return { text: s, size: Math.max(...r.map((i) => i.h)) }; });
}
