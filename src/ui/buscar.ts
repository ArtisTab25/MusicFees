// Orden de los resultados del buscador de comandos (sin DOM, para poder probarlo).
/** Sin acentos y en minúsculas. */
export const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Cada palabra escrita debe aparecer; pesa más el nombre que la explicación. */
export function rank(list: { name: string; sub: string; group: string }[], q: string): number[] {
  const ws = plain(q).split(/\s+/).filter(Boolean);
  return list.map((c, i) => {
    const n = plain(c.name), rest = plain(`${c.sub} ${c.group}`);
    let pts = 0;
    for (const w of ws) {
      if (n.startsWith(w)) pts += 6; else if (n.includes(` ${w}`)) pts += 4; else if (n.includes(w)) pts += 2; else if (rest.includes(w)) pts += 1; else return { i, pts: 0 };
    }
    return { i, pts: pts - n.length / 200 };
  }).filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).map((x) => x.i);
}
