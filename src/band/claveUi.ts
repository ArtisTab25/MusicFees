// Guía de clave: dice si la canción va en 3-2 o en 2-3, la enseña bajo el compás donde estás y señala lo que la cruza.
import "../compose/compose.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { seg } from "../compose/ui";
import { kindOf, type Op } from "../score/model";
import { CLAVE, findClave, percHits, type ClaveKind } from "./percu";
import { percPart, type Hit } from "./band";
import { rebuild } from "../compose/hum";

export function claveSheet(s: Sheets) {
  const { ed } = s.c, P = s.c.prefs as Record<string, unknown>;
  let kind = (P["clave:tipo"] as ClaveKind | "auto") ?? "auto", dir: "auto" | "32" | "23" = "auto", src = kindOf(ed.track) === "drums" ? -1 : ed.cursor.t;
  const mbs = () => ed.score.masterBars, is44 = (b: number) => mbs()[b].timeSignatureNumerator === 4 && mbs()[b].timeSignatureDenominator === 4;
  const hits = (b: number) => { const by = new Map<number, number>(); for (const tr of src < 0 ? ed.score.tracks : [ed.score.tracks[src] ?? ed.track]) for (const v of tr.staves[0].bars[b]?.voices ?? []) for (const bt of v.beats) if (bt.notes.length && !bt.notes.every((n) => n.isTieDestination)) { const t = bt.playbackStart / 960; by.set(t, Math.max(by.get(t) ?? 0, Math.min(1.5, 0.5 + bt.playbackDuration / 960))); } return [...by].map(([t, w]) => ({ t, w })); };
  const says = h("p", { class: "cl-says", role: "status" }), strip = h("div", { class: "cl-strip" }), cross = h("div", { class: "inline" }), track = h("select", { id: "cl-track", onchange: () => { src = Number(track.value); draw(); } }) as HTMLSelectElement;
  track.append(h("option", { value: -1, selected: src < 0 }, "Toda la canción"), ...ed.score.tracks.map((t) => h("option", { value: t.index, selected: t.index === src }, t.name)));
  const guess = () => findClave(mbs().map((_, b) => (is44(b) ? hits(b) : null)), { ...(kind !== "auto" ? { kind } : {}), ...(dir !== "auto" ? { threeFirst: dir === "32" } : {}) });
  const draw = () => {
    const g = guess(), k = g?.kind ?? "son", first = g?.threeFirst ?? true, all = mbs().filter((_, b) => !is44(b)).length;
    says.textContent = !g ? "Hacen falta al menos dos compases de 4/4 con notas." : dir !== "auto" ? `Clave de ${k} ${first ? "3-2" : "2-3"}, la que elegiste.` : g.conf < 0.18 ? `No se siente una clave clara. La más cercana es ${k} ${first ? "3-2" : "2-3"}.` : `Va en clave de ${k} ${first ? "3-2" : "2-3"}${g.conf < 0.4 ? ", aunque no muy marcada" : ""}.${all ? ` ${all} compases no son de 4/4 y no cuentan.` : ""}`;
    const a = ed.cursor.b - (ed.cursor.b % 2);
    strip.replaceChildren(...[a, a + 1].filter((b) => b < mbs().length).map((b) => {
      const three = (b % 2 === 0) === first, on = is44(b) ? hits(b).map((x) => Math.round(x.t * 2)) : [];
      return h("div", { class: `cl-bar${b === ed.cursor.b ? " here" : ""}`, role: "img", "aria-label": `Compás ${b + 1}, lado de ${three ? "tres" : "dos"}` }, h("small", null, `${b + 1} · ${three ? "tres" : "dos"}`), h("div", null, ...Array.from({ length: 8 }, (_, i) => h("i", { class: `${CLAVE[k][three ? "three" : "two"].includes(i) ? "c" : ""}${on.includes(i) ? " n" : ""}` }))));
    }));
    cross.replaceChildren(...(g?.cross.length ? [h("span", { class: "lbl" }, "Cruzan la clave:"), ...g.cross.slice(0, 12).map((b) => h("button", { class: "ghost", onclick: () => ed.setCursor({ b, i: 0 }) }, `Compás ${b + 1}`)), g.cross.length > 12 ? h("small", null, `y ${g.cross.length - 12} más`) : null].filter((x): x is HTMLElement => !!x) : []));
  };
  const write = () => {
    const g = guess(); const k = g?.kind ?? "son", first = g?.threeFirst ?? true, t = ed.score.tracks.length, ops: Op[] = [{ k: "trackAdd", preset: "latin", name: `Clave de ${k} ${first ? "3-2" : "2-3"}` } as Op];
    mbs().forEach((m, b) => { const hs: Hit[] = is44(b) ? percHits("claves", { meter: "4/4", groups: [1, 1, 1, 1], chorus: false, index: b, fill: false, clave: k, threeFirst: first, style: "salsa" }).map((x) => ({ ...x, inst: "perc", who: "claves" })) : []; ops.push({ k: "setVoice", t, b, v: 0, beats: rebuild(percPart(hs, "claves"), [Math.round(m.calculateDuration())], 240)[0] } as Op); });
    ed.commit(ops); s.c.toast("Clave escrita en su pista. Deshacer la quita."); draw();
  };
  draw();
  s.panel("Guía de clave", "dock", h("div", { class: "hm" }, says, strip, h("p", { class: "note" }, "Latón: la clave. Punto: donde ataca tu música."), cross,
    h("div", { class: "field" }, h("label", { for: "cl-track" }, "Escuchar a"), track),
    seg("Clave", [["auto", "Automática"], ["son", "Son"], ["rumba", "Rumba"], ["bossa", "Bossa"]], kind, (v) => { kind = v; P["clave:tipo"] = v; s.c.savePrefs(); draw(); }), seg("Sentido", [["auto", "Automático"], ["32", "3-2"], ["23", "2-3"]], dir, (v) => { dir = v; draw(); }),
    h("div", { class: "inline" }, h("button", { class: "primary", onclick: write }, "Escribir la clave en una pista"))));
  s.onCursor(draw);
}
