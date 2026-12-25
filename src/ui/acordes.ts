// Acordes sin límite: biblioteca con posiciones, texto libre, armado por tensiones, poliacordes, nombre por las
// notas escritas y explicación de cada nota.
import * as at from "@coderline/alphatab";
import type { Sheets } from "./sheets";
import { h } from "./dom";
import { kindOf, type Op } from "../score/model";
import { CHORDS, G6, NOTE_NAMES, byDifficulty, diagramSvg, keysVoicing, pcName, stackChords, voicingLevel, voicings, type ChordType, type NameSys, type Voicing } from "../score/chords";
import { explain, nameChord } from "../score/chordName";
import { parseChord, type ChordInfo } from "../modules/escenario/chart";

const groupBy = <T>(xs: T[], f: (x: T) => string) => xs.reduce((m, x) => { (m[f(x)] ??= []).push(x); return m; }, {} as Record<string, T[]>);
/** Una tensión bemol se llama con bemol: la ♭9 de C es D♭, no C♯. */
const spell = (pc: number, deg: string, sys: NameSys) => { const n = pcName(pc, sys); return deg.startsWith("♭") && n.includes("♯") ? `${pcName(pc + 1, sys)}♭` : n; };
const TENS: [number, string][] = [[10, "♭7"], [11, "7"], [1, "♭9"], [2, "9"], [3, "♯9"], [5, "11"], [6, "♯11"], [8, "♭13"], [9, "13"]];
/** Posiciones con el bajo pedido: con otra nota en el bajo se busca el mismo grupo de notas desde ella. */
function shapes(root: number, c: ChordType, bass: number | null): Voicing[] {
  if (bass == null || bass === root) return voicings(root, c);
  const mv = (x: number) => ((x + root - bass) % 12 + 12) % 12, iv = [...new Set([0, ...c.iv.map(mv)])];
  return voicings(bass, { ...c, k: `${c.k}/${bass}`, iv, opt: (c.opt ?? []).map(mv).filter((x) => x !== 0) });
}

export function chordsSheet(s: Sheets, rootStart = 9, typeStart = 1, written = "") {
  const { ed, engine } = s.c;
  const sys = (s.c.prefs.names as NameSys) ?? "en";
  let root = rootStart, type = typeStart, custom: ChordInfo | null = written ? parseChord(written) : null;
  if (custom) root = custom.root;
  const box = h("div");
  const pcSelect = (id: string, cur: number, on: (v: number) => void) => { const e = h("select", { id }, NOTE_NAMES[sys].map((n, i) => h("option", { value: i, selected: i === cur }, n))) as HTMLSelectElement; e.onchange = () => on(Number(e.value)); return e; };
  const upRoot = pcSelect("ac-up", 2, () => {}), upType = h("select", { "aria-label": "Tipo del acorde de encima" }, ["", "m", "7", "maj7", "m7", "aug", "dim"].map((k) => h("option", { value: k }, k || "mayor"))) as HTMLSelectElement;
  upRoot.setAttribute("aria-label", "Fundamental del acorde de encima");
  /** Busca el nombre que tiene ese conjunto de notas; si no hay uno común, lo nombra por sus tensiones. */
  const pickBy = (r: number, ivs: number[], b: number | null) => {
    const u = [...new Set(ivs.map((x) => ((x % 12) + 12) % 12))], n = nameChord(u.map((x, i) => (i ? 60 : 36) + r + x), 3).find((x) => x.root === r);
    const add = u.filter((x) => ![0, 3, 4, 7, 10, 11].includes(x)).map((x) => TENS.find(([iv]) => iv === x)?.[1] ?? "").filter(Boolean);
    const base = (u.includes(3) && !u.includes(4) ? "m" : "") + (u.includes(10) ? "7" : u.includes(11) ? "maj7" : "");
    custom = { root: r, type: n?.type ?? { g: "Compuestos", k: `${base}(${add.join(",")})`, n: "Armado por partes", iv: u, opt: u.length > 4 ? [7] : [], f: u.map((x) => explain(0, { g: "", k: "", n: "", iv: u, f: "" }).tones.find((q) => q.pc === x)?.deg ?? "").join(" ") }, bass: b, name: "" };
    draw();
  };
  const why = (r: number, t: ChordType) => { const e = explain(r, t); return h("details", { class: "ac-why" }, h("summary", null, "¿Qué es cada nota?"),
    h("ul", null, ...e.tones.map((x) => h("li", null, h("b", null, `${spell(x.pc, x.deg, sys)} · ${x.deg}`), ` ${x.what}${x.omit ? " (se puede omitir)" : ""}`))),
    h("p", null, `Escala: ${pcName(r, sys)} ${e.scale.name}: ${e.scale.pcs.map((p) => pcName(p, sys)).join(" ")}.`), h("p", { class: "note" }, e.use)); };
  let shown = "";
  const draw = () => {
    const c = custom?.type ?? CHORDS[type], bass = custom?.bass ?? null, kind = kindOf(ed.track);
    const name = pcName(root, sys) + c.k + (bass != null && bass !== root ? `/${pcName(bass, sys)}` : "");
    shown = name;
    const order = (s.c.prefs["chords:order"] as string) ?? "easy";
    const vs = order === "easy" ? byDifficulty(shapes(root, c, bass)) : shapes(root, c, bass);
    const orderEl = h("div", { class: "menu-tabs", role: "group", "aria-label": "Ordenar posiciones" }, ...([["easy", "De fácil a difícil"], ["pos", "Por traste"]] as [string, string][]).map(([k, l]) => h("button", { "aria-pressed": k === order, onclick: () => { s.c.prefs["chords:order"] = k; s.c.savePrefs(); draw(); } }, l)));
    const used = kind === "tab" && ed.track.staves[0].chords?.has(name);
    const useAll = (frets: number[]) => { ed.commit([{ k: "chordDef", t: ed.cursor.t, id: name, name, frets }]); s.c.toast(`El diagrama de ${name} cambió en toda la pista.`); };
    const rootsEl = h("div", { class: "roots" }, NOTE_NAMES[sys].map((n, i) => h("button", { "aria-pressed": i === root, onclick: () => { root = i; custom = null; draw(); } }, n)));
    const sel = h("select", { "aria-label": "Tipo de acorde" }, custom && !CHORDS.includes(custom.type) ? h("option", { value: "", selected: true }, "Compuesto") : null, Object.entries(groupBy(CHORDS.map((x, i) => ({ ...x, i })), (x) => x.g)).map(([g, xs]) => h("optgroup", { label: g }, xs.map((x) => h("option", { value: x.i, selected: x.i === type }, `${x.k || "(mayor)"} · ${x.n}`)))));
    sel.onchange = () => { type = Number(sel.value); custom = null; draw(); };
    const insert = (frets: number[] | null) => {
      const id = name;
      const ops: Op[] = [];
      if (kind === "tab" && ed.track.staves[0].tuning.join() === G6.join() && frets) ops.push({ k: "chordDef", t: ed.cursor.t, id, name, frets });
      ops.push({ k: "beatFx", ...ed.ref(), fx: "chord", val: ops.length ? id : null });
      if (frets && kind === "tab" && ed.stringCount === 6) frets.forEach((f, r) => ops.push(f >= 0 ? { k: "fret", ...ed.ref(), str: ed.stringOfRow(r), fret: f } : { k: "delNote", ...ed.ref(), str: ed.stringOfRow(r) }));
      if (kind === "notation") (bass != null && bass !== root ? [36 + bass, ...keysVoicing(root, c, 5, 4)] : keysVoicing(root, c, 6, 3)).forEach((m) => ops.push({ k: "pitch", ...ed.ref(), pitch: m, on: true }));
      if (!ops.some((o) => o.k !== "beatFx")) ops.push({ k: "beatFx", ...ed.ref(), fx: "text", val: name });
      ed.commit(ops);
      s.c.toast(`${name} en el compás ${ed.cursor.b + 1}.`);
    };
    const hear = (frets: number[]) => {
      const beat = ed.beat;
      if (!beat) return;
      const notes = frets.map((f, s) => (f >= 0 ? G6[s] + f : -1)).filter((m) => m > 0);
      // Vista previa con el piano de alphaTab: se toca el acorde como un tiempo temporal.
      const tmp = new at.model.Beat();
      for (const m of notes) { const n = new at.model.Note(); n.octave = Math.floor(m / 12); n.tone = m % 12; tmp.addNote(n); }
      tmp.voice = beat.voice; tmp.duration = at.model.Duration.Half;
      try { engine.playBeat(tmp); } catch { /* sin sonido aún */ }
    };
    /** La postura en el instrumento, con otra forma al lado para comparar. */
    const ver = async (frets?: number[]) => { try { (await import("../modules/aprende/posturaUi")).openForms3D({ prefs: s.c.prefs, savePrefs: s.c.savePrefs, track: ed.track, chord: { root, type: c, bass: bass !== root ? bass : null, name }, frets, insert: kind === "tab" && ed.stringCount === 6 ? insert : undefined }); } catch { s.c.toast("No se pudo abrir el visor: revisa tu conexión.", true); } };
    // Armar por partes: se suman o quitan tensiones al acorde que está a la vista.
    const parts = h("details", { class: "ac-parts", open: !!custom }, h("summary", null, "Armar por partes"),
      h("div", { class: "field" }, h("span", { class: "lbl" }, "Tensiones"), h("div", { class: "ac-tens", role: "group", "aria-label": "Tensiones" }, ...TENS.map(([iv, l]) => {
        const on = c.iv.some((x) => ((x % 12) + 12) % 12 === iv);
        return h("button", { "aria-pressed": on, onclick: () => { const ivs = on ? c.iv.filter((x) => ((x % 12) + 12) % 12 !== iv) : [...c.iv, iv]; pickBy(root, ivs, bass); } }, l);
      }))),
      h("div", { class: "field" }, h("label", { for: "ac-bass" }, "Bajo"), pcSelect("ac-bass", bass ?? root, (v) => { custom = { root, type: c, bass: v === root ? null : v, name }; draw(); })),
      h("div", { class: "field" }, h("span", { class: "lbl" }, "Otro acorde encima"), h("div", { class: "inline" }, upRoot, upType, h("button", { class: "ghost", onclick: () => {
        const t2 = parseChord(`${pcName(Number(upRoot.value))}${upType.value}/${pcName(root)}${c.k || "maj"}`), up = parseChord(`C${upType.value}`);
        if (t2?.type && t2.type.iv.length > 3) custom = t2; else if (up) custom = { root, type: stackChords(Number(upRoot.value), up.type, root, c), bass: null, name: "" };
        draw();
      } }, "Poner encima"))));
    box.replaceChildren(rootsEl, h("div", { class: "field" }, h("label", null, "Tipo"), sel),
      h("p", null, h("b", { style: "font-size:26px;font-family:var(--f-cond)" }, name), "  ", h("span", { class: "note" }, `${c.n} · ${c.f} · ${c.iv.map((x) => pcName(root + x, sys)).join(" ")}`)),
      why(root, c), parts, vs.length ? orderEl : "",
      vs.length ? h("div", { class: "voicings" }, vs.map((v) => { const lv = voicingLevel(v); return h("div", { class: "voicing", html: "" },
        h("span", { class: `vlevel ${lv.label === "Fácil" ? "e" : lv.label === "Media" ? "m" : "d"}` }, lv.label),
        h("div", { html: diagramSvg(v.frets, root, sys) }),
        h("div", { class: "acts" }, h("button", { onclick: () => hear(v.frets), "aria-label": `Escuchar ${name} (${lv.label.toLowerCase()})` }, "▶"), h("button", { "aria-label": `Ver ${name} en 3D (${lv.label.toLowerCase()})`, onclick: () => ver(v.frets) }, "3D"), h("button", { onclick: () => insert(v.frets) }, "Insertar")),
        used ? h("button", { class: "ghost small", onclick: () => useAll(v.frets) }, "Usar en toda la pista") : null); }))
        : h("p", { class: "note" }, "No hay una posición cómoda de guitarra con el bajo en la tónica; en teclados sí se puede insertar."),
      h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => void ver() }, "Ver en 3D"), h("button", { class: "ghost", onclick: () => insert(null) }, kind === "notation" ? "Insertar en teclado" : "Solo el nombre")),
      h("p", { class: "note" }, "«Insertar» escribe el acorde en el tiempo del cursor de la pista actual y pone su diagrama arriba de la partitura."));
  };
  const typed = h("input", { type: "text", id: "ac-txt", autocomplete: "off", autocapitalize: "off", spellcheck: "false", value: written, placeholder: "C7(b9,#11), 13sus4, D/C7, Fa#m7b5" }) as HTMLInputElement;
  const msg = h("p", { class: "note", role: "status" });
  typed.oninput = () => { const v = typed.value.trim(); if (!v) { msg.textContent = ""; return; } const x = parseChord(v[0].toUpperCase() + v.slice(1)); msg.textContent = x ? "" : `No entiendo «${v}».`; if (x) { custom = x; root = x.root; draw(); } };
  // Por sus notas: lo que está escrito en el tiempo del cursor.
  const here = h("div", { class: "ac-here" });
  const drawHere = () => {
    const ms = ed.beat && !ed.beat.isRest && kindOf(ed.track) !== "drums" ? ed.beat.notes.map((n) => n.realValue) : [];
    const names = ms.length > 1 ? nameChord(ms) : [];
    here.replaceChildren(...(names.length ? [h("span", null, `Lo escrito en el compás ${ed.cursor.b + 1}:`), ...names.map((n) => h("button", { class: "ghost", onclick: () => { custom = { root: n.root, type: n.type, bass: n.bass, name: "" }; root = n.root; draw(); } }, pcName(n.root, sys) + n.type.k + (n.bass != null ? `/${pcName(n.bass, sys)}` : "")))]
      : ms.length > 1 ? [h("span", null, `Las notas del compás ${ed.cursor.b + 1} no forman un acorde con nombre común.`)] : []));
  };
  draw(); drawHere();
  const nameSys = h("div", { class: "menu-tabs" }, (["en", "es"] as NameSys[]).map((k) => h("button", { "aria-pressed": k === sys, onclick: () => { s.c.prefs.names = k; s.c.savePrefs(); void s.chords(root, type, custom ? typed.value || shown : ""); } }, k === "en" ? "C D E" : "Do Re Mi")));
  s.panel("Acordes", "dock", h("label", { class: "field libfield", for: "ac-txt" }, h("span", null, "Escribe un acorde"), typed), msg, here, nameSys, box);
  s.onCursor(drawHere);
}
