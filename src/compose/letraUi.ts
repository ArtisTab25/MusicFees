// Ventana del Letrista: editor de letras con conteo de sílabas métricas, rima por verso, rimas del diccionario,
// comparación con las notas de la melodía y versiones de la letra lado a lado.
import "./compose.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { addVerses, loadVerses, saveVerses, versesFor } from "../crear/versos";
import { meter, scheme, syllabify, stressIndex, lastWord, Rhymes, fitToNotes, lyricsText } from "./letra";

interface Saved { text: string; versions: { t: number; label: string; text: string }[] }
const key = (id: string) => `mf:letra:${id}`;
function load(id: string): Saved { try { const v = JSON.parse(localStorage.getItem(key(id)) || "null"); if (v?.text !== undefined) return v; } catch { /* nada */ } return { text: "", versions: [] }; }
function save(id: string, s: Saved) { try { localStorage.setItem(key(id), JSON.stringify(s)); } catch { /* sin espacio */ } }

let dict: Promise<Rhymes> | null = null;
function rhymes(): Promise<Rhymes> {
  dict ??= fetch(`${import.meta.env.BASE_URL}dict/es.txt`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then((t) => new Rhymes(t.split("\n")));
  dict.catch(() => { dict = null; });
  return dict;
}

export function letraSheet(s: Sheets) {
  const c = s.c, ed = c.ed, id = c.songId ?? "sin-cancion";
  let st = load(id);
  if (!st.text) {
    // Si la pista ya tiene letra bajo las notas, se empieza con ella.
    const syl: string[] = [];
    for (const bar of ed.track.staves[0].bars) for (const b of bar.voices[0].beats) if (b.lyrics?.[0]) syl.push(b.lyrics[0]);
    st.text = syl.join(" ").replace(/-\s+/g, "").replace(/‿/g, " ");
  }
  const ta = h("textarea", { id: "lt-text", rows: 12, spellcheck: "true", placeholder: "[Verso]\nEscribe aquí, un verso por renglón.\n[Coro]\n…" }, st.text) as HTMLTextAreaElement;
  const rows = h("div", { class: "lt-rows", role: "list" });
  const side = h("div", { class: "lt-side", "aria-live": "polite" }, h("p", { class: "note" }, "Toca un verso para ver cómo se separan sus sílabas, dónde cae el acento y qué palabras riman con él."));
  const melodyPhrases = (): boolean[][] => {
    // Frases de la pista actual: se cortan en silencios de un tiempo o más.
    const out: boolean[][] = []; let cur: boolean[] = [];
    for (const bar of ed.track.staves[0].bars) for (const b of bar.voices[0].beats) {
      if (b.isRest || !b.notes.length) { if (b.playbackDuration >= 960 && cur.length) { out.push(cur); cur = []; } continue; }
      if (b.notes.every((n) => n.isTieDestination)) continue;
      cur.push(b.playbackStart % 960 === 0);
    }
    if (cur.length) out.push(cur);
    return out;
  };
  let selLine = -1;
  const showLine = async (i: number) => {
    selLine = i;
    const lines = ta.value.split("\n"), line = lines[i] ?? "";
    const w = lastWord(line);
    if (!w) { side.replaceChildren(h("p", { class: "note" }, "Toca un verso para ver sus sílabas y rimas.")); return; }
    const m = meter(line);
    const words = m.words.map((x) => { const sy = syllabify(x), si = stressIndex(x); return h("span", { class: "lt-word" }, ...sy.map((p, k) => (k === si ? h("b", null, p) : p)).flatMap((p, k) => (k ? ["·", p] : [p]))); });
    side.replaceChildren(
      h("p", { class: "lt-split" }, ...words.flatMap((x, k) => (k ? [" ", x] : [x]))),
      h("p", { class: "note" }, `${m.count} sílabas métricas · final ${m.end} · acentos en ${m.stresses.join(", ")}`),
      h("p", { class: "note" }, "Buscando rimas…"));
    // Del banco: versos de la misma medida que rimen con este. Van en el renglón que sigue.
    const bank = versesFor(loadVerses(), { count: m.count, rhymeWith: line, not: lines }).slice(0, 6);
    const own = h("div", { class: "lt-rhymes" }, h("span", { class: "lbl" }, bank.length ? "De tu banco, para seguir" : "Tu banco"), ...bank.map((f) => h("button", { title: `${f.n} sílabas${f.rhyme ? `, rima ${f.rhyme}` : ""}`, onclick: () => { const ls = ta.value.split("\n"); ls.splice(i + 1, 0, f.v.text); ta.value = ls.join("\n"); persist(); draw(); void showLine(i + 1); } }, `${f.v.text} · ${f.n}${f.rhyme ? `, ${f.rhyme}` : ""}`)),
      h("button", { class: "ghost", onclick: () => { const r = addVerses(loadVerses(), line); c.toast(!r.added ? "Ya estaba en tu banco." : saveVerses(r.list) ? "Verso guardado en tu banco." : "No hay espacio para guardar."); } }, "Guardar este verso"));
    side.insertBefore(own, side.lastElementChild);
    try {
      const r = await rhymes();
      if (selLine !== i) return;
      const syl = syllabify(w).length;
      const chipRow = (label: string, list: string[]) => h("div", { class: "lt-rhymes" }, h("span", { class: "lbl" }, label),
        ...(list.length ? list.map((x) => h("button", { title: "Usar al final del verso", onclick: () => {
          const ls = ta.value.split("\n"), k = ls[i].toLowerCase().lastIndexOf(w);
          if (k >= 0) ls[i] = ls[i].slice(0, k) + x + ls[i].slice(k + w.length);
          ta.value = ls.join("\n"); persist(); draw(); void showLine(i);
        } }, x)) : [h("span", { class: "note" }, "Nada en el diccionario.")]));
      side.lastElementChild?.remove();
      side.append(chipRow(`Consonantes con «${w}»`, r.find(w, "cons", 30, syl)), chipRow("Asonantes", r.find(w, "ason", 30, syl)));
    } catch { side.lastElementChild?.replaceWith(h("p", { class: "note" }, "No pude abrir el diccionario de rimas. Revisa tu conexión la primera vez.")); }
  };
  const draw = () => {
    const lines = ta.value.split("\n"), sch = scheme(lines.map((l) => (/^\s*\[.*\]\s*$/.test(l) ? "" : l)));
    const verses = lines.filter((l) => l.trim() && !/^\s*\[.*\]\s*$/.test(l)).length;
    // Solo se compara si la pista tiene frases de canto (separadas por silencios), no un riff corrido.
    const all = melodyPhrases(), phrases = all.length >= Math.min(verses, 2) && all.every((p) => p.length <= 40) ? all : [];
    let verse = 0;
    rows.replaceChildren(...lines.map((l, i) => {
      if (/^\s*\[.*\]\s*$/.test(l)) return h("div", { class: "lt-row head", role: "listitem" }, l.replace(/[[\]]/g, "").trim());
      if (!l.trim()) return h("div", { class: "lt-row empty", role: "listitem" }, " ");
      const m = meter(l), ph = phrases[verse++];
      const fit = ph ? fitToNotes(l, ph) : null;
      const fitTxt = !fit ? "" : fit.diff === 0 ? `${fit.notes} notas ✓` : fit.diff > 0 ? `sobra${fit.diff > 1 ? "n" : ""} ${fit.diff} (${fit.notes} notas)` : `falta${fit.diff < -1 ? "n" : ""} ${-fit.diff} (${fit.notes} notas)`;
      return h("button", { class: `lt-row${i === selLine ? " on" : ""}${fit && fit.diff ? " off" : ""}`, role: "listitem", onclick: () => void showLine(i) },
        h("span", { class: "lt-n" }, String(m.count)), h("span", { class: "lt-r" }, sch[i]), h("span", { class: "lt-t" }, l),
        fit ? h("span", { class: "lt-fit" }, fitTxt + (fit.weakAccents.length ? ` · acento débil en ${fit.weakAccents.join(", ")}` : "")) : "");
    }));
  };
  let t = 0;
  const persist = () => { st.text = ta.value; save(id, st); };
  ta.addEventListener("input", () => { clearTimeout(t); t = window.setTimeout(() => { persist(); draw(); }, 250); });
  ta.addEventListener("click", () => { const i = ta.value.slice(0, ta.selectionStart).split("\n").length - 1; void showLine(i); draw(); });
  const verBox = h("div", { class: "lt-vers" });
  const drawVers = () => verBox.replaceChildren(...(st.versions.length ? st.versions.slice().reverse().map((v) => h("details", { class: "lt-ver" },
    h("summary", null, `${v.label} · ${new Date(v.t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}`),
    h("div", { class: "lt-cmp" }, h("pre", null, v.text), h("pre", null, ta.value)),
    h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => { if (confirm("¿Volver a esta versión de la letra? La actual queda guardada como versión.")) { st.versions.push({ t: Date.now(), label: "Antes de volver", text: ta.value }); ta.value = v.text; persist(); draw(); drawVers(); } } }, "Volver a esta"),
      h("button", { class: "ghost danger", onclick: () => { st.versions = st.versions.filter((x) => x !== v); save(id, st); drawVers(); } }, "Borrar"))))
    : [h("p", { class: "note" }, "Guarda versiones para comparar dos letras lado a lado.")]));
  const saveVer = h("button", { class: "ghost", onclick: () => { const l = prompt("Nombre de la versión", `Versión ${st.versions.length + 1}`); if (l === null) return; st.versions.push({ t: Date.now(), label: l.trim() || `Versión ${st.versions.length + 1}`, text: ta.value }); save(id, st); drawVers(); c.toast("Versión de la letra guardada."); } }, "Guardar versión");
  const toScore = h("button", { class: "primary", onclick: () => {
    const text = lyricsText(ta.value.split("\n"));
    if (!text.trim()) { c.toast("Escribe primero la letra."); return; }
    if (!confirm(`¿Poner la letra bajo las notas de «${ed.track.name}»? Reemplaza la letra que tenga y se puede deshacer.`)) return;
    ed.commit([{ k: "lyrics", t: ed.cursor.t, text }]); c.toast("Letra puesta bajo las notas: una sílaba por nota, con la sinalefa unida (‿).");
  } }, `Poner bajo las notas de «${ed.track.name}»`);
  draw(); drawVers();
  s.panel("Letrista", "dock",
    h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => void s.crear("ensayo") }, "Ensayar cantando"), h("button", { class: "ghost", onclick: () => void s.crear("versos") }, "Banco de versos")),
    h("p", { class: "note" }, "Un verso por renglón; [Verso], [Coro] o [Puente] marcan secciones. El número es de sílabas métricas (con sinalefa y la regla del final). La letra indica la rima: mayúscula consonante, minúscula asonante. Si la pista tiene melodía, cada verso se compara con su frase."),
    h("label", { class: "field libfield", for: "lt-text" }, h("span", null, `Letra de «${ed.score.title || "la canción"}»`), ta),
    rows, side,
    h("div", { class: "inline" }, toScore, saveVer),
    h("div", { class: "sec" }, h("h3", null, "Versiones de la letra"), verBox));
  let track = ed.cursor.t;
  s.onCursor(() => { if (ed.cursor.t !== track) { track = ed.cursor.t; clearTimeout(t); persist(); letraSheet(s); } });
}
