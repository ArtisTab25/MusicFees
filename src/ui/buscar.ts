// Orden de los resultados del buscador de comandos (sin DOM, para poder probarlo).
/** Sin acentos y en minúsculas. */
export const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Otras palabras con las que alguien pediría cada función. */
const OTRAS: [RegExp, string][] = [
  [/^(escribir tocando|grabate encima|tomas:|cuaderno de ideas|estudio de grabacion|capas en bucle)/, "grabar grabacion grabadora microfono voz"],
  [/^(practica del dia|tu avance|retos)/, "diario practicar estudiar ejercicios rutina"],
  [/^mezclador/, "pistas mezcla volumen balance faders"], [/^afinador/, "afinar cuerdas tono"],
  [/^leer hoja/, "escanear foto pdf captura importar"], [/^exportar/, "descargar imprimir guardar como mp3 pdf midi"],
  [/^instrumentos en 3d|^aprender/, "modelos manos guitarra piano bateria digitacion"], [/^deshacer/, "regresar error quitar"],
  [/^transponer|^cambiar de tono/, "subir bajar tono tonalidad"], [/^compartir/, "enviar mandar link invitar"],
  [/^avisar de una falla/, "error bug reporte problema truena no funciona"], [/^preferencias/, "ajustes configuracion opciones"], [/^respaldo/, "copia de seguridad backup"], [/^banco de sonidos/, "soundfont instrumentos timbre"],
  [/^gestos|^primer recorrido/, "ayuda tutorial como se usa toques"], [/^tempo$/, "velocidad bpm rapido lento"],
];
/** «grabar» también encuentra «graba» y «grabación». */
const raiz = (w: string) => (w.length > 4 ? w.replace(/(aciones|acion|ando|iendo|ador|adora|ar|er|ir|as|os|es|a|o|e|s)$/, "") : w);
/** Cada palabra escrita debe aparecer; pesa más el nombre que la explicación. */
export function rank(list: { name: string; sub: string; group: string }[], q: string): number[] {
  const ws = plain(q).split(/\s+/).filter(Boolean);
  return list.map((c, i) => {
    const n = plain(c.name), rest = plain(`${c.sub} ${c.group}`), more = OTRAS.find(([r]) => r.test(n))?.[1] ?? "";
    let pts = 0;
    for (const w of ws) {
      if (n.startsWith(w)) pts += 6; else if (n.includes(` ${w}`)) pts += 4; else if (n.includes(w)) pts += 2; else if (more.includes(w)) pts += 3; else if (rest.includes(w)) pts += 1;
      else { const r = raiz(w); if (r.length < 4 || r === w) return { i, pts: 0 }; if (n.includes(r)) pts += 1.5; else if (more.includes(r)) pts += 1; else if (rest.includes(r)) pts += 0.5; else return { i, pts: 0 }; }
    }
    return { i, pts: pts - n.length / 200 };
  }).filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).map((x) => x.i);
}
