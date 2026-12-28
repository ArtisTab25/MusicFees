// Transportar cifrados sin cargar nada más.
const ES: Record<string, string> = { Do: "C", Re: "D", Mi: "E", Fa: "F", Sol: "G", La: "A", Si: "B" }, SE = Object.fromEntries(Object.entries(ES).map(([a, b]) => [b, a])), LATIN = /^(Do|Re|Mi|Fa|Sol|La|Si)/;
const N = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"], P: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Transporta un cifrado: «Am7/G» un tono arriba → «Bm7/A». */
export function chordUp(name: string, semis: number, flats = false): string {
  if (LATIN.test(name)) { // en Do Re Mi se queda en Do Re Mi
    const al = (x: string, q: Record<string, string>, re: RegExp) => x.split("/").map((y) => y.replace(re, (m) => q[m] ?? m)).join("/");
    return al(chordUp(al(name, ES, /^(Do|Re|Mi|Fa|Sol|La|Si)/), semis, flats), SE, /^[A-G]/);
  }
  const up = (x: string) => x.replace(/^([A-G])([#b♯♭]?)/, (_, l: string, a: string) => { const pc = (((P[l] + (a === "#" || a === "♯" ? 1 : a ? -1 : 0) + semis) % 12) + 12) % 12; return flats ? ({ 1: "Db", 6: "Gb" } as Record<number, string>)[pc] ?? N[pc] : N[pc]; });
  return name.split("/").map(up).join("/");
}
