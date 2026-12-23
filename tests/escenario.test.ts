import { test } from "node:test";
import assert from "node:assert/strict";
import { barCount, barsOf, chartFromSong, chordsIn, meterAt, parseChart, parseChord, playOrder, route, SAMPLE, transposeChart, transposeChord, transposeKey, transposeText } from "../src/modules/escenario/chart";
import { bassShapes, guitarShapes, pianoShapes } from "../src/modules/escenario/shapes";
import { clampSemis, fromFile, toFile } from "../src/modules/escenario/store";

test("escenario: el ejemplo se lee sin errores", () => {
  const c = parseChart(SAMPLE);
  assert.deepEqual(c.errors, []);
  assert.equal(c.meta.title, "Cumbia de ejemplo");
  assert.equal(c.meta.tempo, 96);
  assert.deepEqual(c.sections.map((s) => s.name), ["IN", "A", "Puente", "Final"]);
  assert.equal(c.sections[0].notes.length, 1);
});

test("escenario: barras, repeticiones, casillas, multicompás y marcas", () => {
  const c = parseChart(`[A] ||: G / D7 / | % | 1. C :|| 2. D7 G || r16 "Marimba" | @segno 3/4 q=140 Em |
> uno | dos`);
  const b = barsOf(c.sections[0]);
  assert.equal(b.length, 6);
  assert.ok(b[0].repStart);
  assert.deepEqual(b[0].items.map((i) => i.k), ["chord", "slash", "chord", "slash"]);
  assert.ok(b[1].same);
  assert.deepEqual(b[2].volta, [1]);
  assert.equal(b[2].repEnd, 2);
  assert.deepEqual(b[3].volta, [2]);
  assert.ok(b[3].double);
  assert.equal(b[4].rest, 16);
  assert.equal(b[4].text, "Marimba");
  assert.deepEqual(b[5].marks, ["segno"]);
  assert.equal(b[5].meter, "3/4");
  assert.equal(b[5].tempo, 140);
  assert.equal(b[0].lyric, "uno");
  assert.equal(b[1].lyric, "dos");
  assert.equal(barCount(c.sections[0]), 5 + 16);
  assert.deepEqual(meterAt(c, 0, 5), { meter: "3/4", tempo: 140 });
});

test("escenario: repetición con ×3 y ruta de la pieza", () => {
  const c = parseChart(`[IN] G | D |
[A] ||: C | G :|| x3
[B] Em | @dsalcoda D7 ||`);
  assert.equal(barsOf(c.sections[1])[1].repEnd, 3);
  assert.deepEqual(route(c).map((r) => r.label + (r.times > 1 ? "×" + r.times : "")), ["IN", "A×3", "B", "D.S. al 𝄌"]);
});

test("escenario: lo que no entiende queda señalado con su renglón", () => {
  const c = parseChart("Título: X\n[A] G | Hola | @nada |");
  assert.equal(c.errors.length, 2);
  assert.equal(c.errors[0].line, 2);
});

test("escenario: acordes en inglés y en Do Re Mi, alias y bajo", () => {
  const t = (n: string) => { const c = parseChord(n)!; return [c.root, c.type.k, c.bass]; };
  assert.deepEqual(t("Bbm7"), [10, "m7", null]);
  assert.deepEqual(t("F#m7b5"), [6, "m7♭5", null]);
  assert.deepEqual(t("Solm7"), [7, "m7", null]);
  assert.deepEqual(t("Fa#"), [6, "", null]);
  assert.deepEqual(t("CΔ7"), [0, "maj7", null]);
  assert.deepEqual(t("G/B"), [7, "", 11]);
  assert.deepEqual(t("D7sus4"), [2, "7sus4", null]);
  assert.deepEqual(t("A-7"), [9, "m7", null]);
  assert.deepEqual(t("E7(13)"), [4, "7(13)", null]);
  assert.equal(parseChord("Hola"), null);
});

test("escenario: figuras para guitarra, bajo y piano", () => {
  const g = parseChord("G")!;
  const gs = guitarShapes(g, "en");
  assert.ok(gs.length >= 3);
  assert.ok(gs.every((s) => s.svg.startsWith("<svg") && s.notes.length >= 3));
  const b = bassShapes(parseChord("D/F#")!, "en");
  assert.ok(b.length >= 2);
  assert.equal(b[0].notes[0] % 12, 6, "el bajo toca la nota de /F#");
  const p = pianoShapes(parseChord("Cmaj7")!, "es");
  assert.equal(p.length, 4);
  assert.deepEqual(p[0].notes.slice(1).map((n) => n % 12), [0, 4, 7, 11]);
  assert.deepEqual(p[1].notes.slice(1).map((n) => n % 12), [4, 7, 11, 0]);
});

test("escenario: hoja desde una canción analizada", () => {
  const txt = chartFromSong({ title: "Prueba", artist: "", tempo: 120, meter: "4/4", key: "G", bars: 8,
    chords: [[0, 0, "G"], [1, 0, "G"], [2, 0, "C"], [2, 0.5, "D7"], [3, 0, "G"], [4, 0, "Em"], [6, 0, "Am"]],
    sections: [{ b0: 0, b1: 3, name: "A" }, { b0: 4, b1: 7, name: "B" }] });
  const c = parseChart(txt);
  assert.deepEqual(c.errors, []);
  assert.equal(c.meta.key, "G");
  const a = barsOf(c.sections[0]), b = barsOf(c.sections[1]);
  assert.ok(a[1].same, "G repetido → %");
  assert.deepEqual(a[2].items.filter((i) => i.k === "chord").map((i) => (i as { name: string }).name), ["C", "D7"]);
  assert.ok(b[1].same, "compás vacío tras Em → %");
  assert.deepEqual(chordsIn(c), ["G", "C", "D7", "Em", "Am"]);
});

test("escenario: copia .mfhoja de ida y vuelta, y texto plano", () => {
  const d = { id: "x", text: SAMPLE, notes: "<b>ojo</b>", shapes: { G: 1 }, title: "t", t: 1 };
  const back = fromFile(toFile(d));
  assert.equal(back.text, SAMPLE);
  assert.deepEqual(back.shapes, { G: 1 });
  assert.equal(fromFile("[A] G | C |").text, "[A] G | C |");
  assert.throws(() => fromFile('{"kind":"otra"}'));
});

test("escenario: subir y bajar de tono con nombres de músico", () => {
  assert.equal(transposeKey("Mi mayor", 1), "Fa mayor");
  assert.equal(transposeKey("Am", 1), "Bbm");
  assert.equal(transposeKey("La menor", -2), "Sol menor");
  assert.equal(transposeChord("Am", 1, { pc: 10, minor: true }), "Bbm");
  assert.equal(transposeChord("E7", 2, { pc: 6, minor: false }), "F#7");
  assert.equal(transposeChord("G/B", 2, { pc: 9, minor: false }), "A/C#");
  assert.equal(transposeChord("Solm7", 3, { pc: 10, minor: true }), "Sibm7");
  const c = transposeChart(parseChart("Tono: Mi mayor\n[A] E | Am / B7 / | % |"), 1);
  assert.equal(c.meta.key, "Fa mayor");
  assert.deepEqual(chordsIn(c), ["F", "Bbm", "C7"]);
  const t = transposeText("Título: X\nTono: E\n[Parte A] E | B7 \"corte\" | r4 | 1. A :||\n> la letra | E", 2);
  assert.match(t, /Tono: F#/);
  assert.match(t, /\[Parte A\] F# \| C#7 "corte" \| r4 \| 1\. B :\|\|/);
  assert.match(t, /> la letra \| E/, "la letra no cambia");
  assert.deepEqual([clampSemis(7), clampSemis(-7), clampSemis(12), clampSemis(3)], [-5, 5, 0, 3]);
});

test("escenario: recorrido para reproducir con repeticiones, casillas y D.S. al Coda", () => {
  const c = parseChart(`Compás: 4/4
[IN] G | D :||
[A] ||: @segno C | 1. D :|| 2. E |
[B] @tocoda F | @dsalcoda G |
[Coda] @coda A ||`);
  const seq = playOrder(c).map((p) => barsOf(c.sections[p.si])[p.bi].items.map((i) => (i as { name?: string }).name).join(""));
  assert.deepEqual(seq, ["G", "D", "G", "D", "C", "D", "C", "E", "F", "G", "C", "E", "F", "A"]);
  const p = playOrder(parseChart("Compás: 6/8\nTempo: 90\n[A] G / D / | r4 |"));
  assert.equal(p[0].beats, 3);
  assert.deepEqual(p[0].chords, [{ at: 0, name: "G", el: 0 }, { at: 1.5, name: "D", el: 1 }]);
  assert.deepEqual(p[1].chords, [], "en el multicompás no suena el acorde");
  const held = playOrder(parseChart("[A] G | / | % | N.C. | / |"));
  assert.deepEqual(held.map((x) => x.chords.map((c) => `${c.name}${c.el}`).join(",")), ["G0", "G-1", "G-1", "", ""], "cada compás suena con su acorde; N.C. calla");
  assert.equal(p[1].beats, 12);
});

test("escenario: golpes, silencios y sostener dentro del compás", () => {
  const c = parseChart("Compás: 4/4\n[A] G! _ D7! ~ | Am _ _ _ |");
  const b = barsOf(c.sections[0]);
  assert.deepEqual(c.errors, []);
  assert.deepEqual(b[0].items.map((i) => i.k + ((i as { hit?: boolean }).hit ? "!" : "")), ["chord!", "rest", "chord!", "hold"]);
  const p = playOrder(c);
  assert.deepEqual(p[0].chords, [{ at: 0, name: "G", el: 0, hit: true }, { at: 2, name: "D7", el: 1, hit: true }]);
  assert.match(transposeText("[A] G! _ D7! ~ |", 2), /\[A\] A! _ E7! ~ \|/);
});

test("escenario: PDF vectorial que se reabre editable", async () => {
  const { chartPdf, chartFromPdfSubject } = await import("../src/modules/escenario/pdf");
  const d = { id: "x", text: SAMPLE, notes: "", shapes: {}, title: "Cumbia de ejemplo", t: 1, transpose: 1 };
  const blob = await chartPdf(transposeChart(parseChart(SAMPLE), 1), d, toFile(d), "Entrada con acordeón", "MusicFees · Tono Ab");
  const raw = Buffer.from(await blob.arrayBuffer()).toString("latin1");
  assert.ok(raw.startsWith("%PDF"));
  const subj = /\/Subject \((MFHOJA1:[^)]*)\)/.exec(raw)?.[1];
  assert.ok(subj, "lleva la hoja en el PDF");
  const back = fromFile(chartFromPdfSubject(subj)!);
  assert.equal(back.text, SAMPLE);
  assert.equal(back.transpose, 1);
  assert.equal(chartFromPdfSubject("otro PDF"), null);
});

test("escenario: anotaciones a mano se validan y viajan en la copia", async () => {
  const { validInk } = await import("../src/modules/escenario/ink");
  const good = { s: 0, b: 2, c: "#d62828", w: 55, p: [0.1, 0.2, 0.5, 0.6] };
  assert.deepEqual(validInk([good, { s: 0, b: 1, c: "red", w: 8, p: [0, 0, 1, 1] }, { s: 0, b: 1, c: "#000000", w: 8, p: [0, 0] }, null]), [good]);
  const d = { id: "x", text: SAMPLE, notes: "", shapes: {}, title: "t", t: 1, ink: [{ ...good, a: true }] };
  assert.deepEqual(fromFile(toFile(d)).ink, [{ ...good, a: true }]);
});

test("escenario: sincronía con la nube (gana lo más reciente, los borrados viajan)", async () => {
  await import("fake-indexeddb/auto");
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  const st = await import("../src/modules/escenario/store");
  const cloud = new Map<string, { kind: "chart" | "setlist"; id: string; data: unknown; t: number; deleted: boolean }>();
  st.setRemote({ pull: async () => [...cloud.values()], push: async (rows) => { for (const r of rows) cloud.set(`${r.kind}:${r.id}`, structuredClone(r)); } });
  const a = await st.putChart({ id: st.newChartId(), text: "Título: Local\n[A] G |", notes: "", shapes: {} });
  const remoteId = st.newChartId();
  cloud.set(`chart:${remoteId}`, { kind: "chart", id: remoteId, data: { text: "Título: De la nube\n[A] C |", notes: "<script>x</script><b>ok</b>", shapes: {} }, t: Date.now() + 5, deleted: false });
  let r = await st.syncNow();
  assert.equal(r.down, 1);
  assert.ok(cloud.has(`chart:${a.id}`), "la hoja local subió");
  const got = await st.getChart(remoteId);
  assert.equal(got?.title, "De la nube");
  assert.ok(!/<script/i.test(got?.notes ?? ""), "lo que llega de la nube se limpia");
  // Otro dispositivo la cambió después: gana la nube. Y una borrada aquí se borra allá.
  cloud.set(`chart:${a.id}`, { ...cloud.get(`chart:${a.id}`)!, data: { text: "Título: Local editada\n[A] D |", notes: "", shapes: {} }, t: Date.now() + 100 });
  await st.deleteChart(remoteId);
  await st.flush();
  r = await st.syncNow();
  assert.equal((await st.getChart(a.id))?.title, "Local editada");
  assert.equal(cloud.get(`chart:${remoteId}`)?.deleted, true);
  assert.equal(await st.getChart(remoteId), undefined, "la lápida no la revive");
  // Historial de tocadas
  const l = { id: "rep-" + crypto.randomUUID(), name: "Boda", date: "2026-12-19", items: [a.id], t: 1 };
  await st.putSetlist(l);
  await st.markPlayed(l.id); await st.markPlayed(l.id);
  assert.equal((await st.setlists()).find((x) => x.id === l.id)?.played?.length, 1, "una vez por tocada");
  st.setRemote(null);
});

test("escenario: cifra con letra (acordes encima) → hoja", async () => {
  const { lyricSheetToChart, isChordLine } = await import("../src/modules/escenario/chart");
  assert.ok(isChordLine("   C        G     Am   F"));
  assert.ok(!isChordLine("La vida es un carnaval"));
  assert.ok(isChordLine("Sol  Re7  Do"));
  const src = `Cielito lindo

Intro:
C  G7  C

Verso
C              G7
De la sierra morena
                     C
cielito lindo vienen bajando
Coro:
| C / G7 / | C |`;
  const r = lyricSheetToChart(src.split("\n"));
  const c = parseChart(r.text);
  assert.deepEqual(c.errors, []);
  assert.equal(c.meta.title, "Cielito lindo");
  assert.deepEqual(c.sections.map((s) => s.name), ["Intro", "Verso", "Coro"]);
  const verso = barsOf(c.sections[1]);
  assert.deepEqual(verso.map((b) => b.items.map((i) => (i as { name?: string }).name).join("")), ["C", "G7", "C"]);
  assert.equal(verso[0].lyric, "De la sierra");
  assert.equal(verso[1].lyric, "morena");
  assert.equal(verso[2].lyric, "cielito lindo vienen bajando");
  assert.equal(barsOf(c.sections[2]).length, 2);
});

test("escenario: título vacío no toma el renglón de abajo", async () => {
  const { titleFromText } = await import("../src/modules/escenario/store");
  assert.equal(titleFromText("Título: \nTono: G"), "Hoja sin título");
  assert.equal(titleFromText("Titulo:  El Tigre\n"), "El Tigre");
});

test("escenario: las anotaciones a mano salen en el PDF, sobre su compás", async () => {
  const { chartPdf, inkSegments } = await import("../src/modules/escenario/pdf");
  const box = { x: 100, y: 200, w: 60 };
  const seg = inkSegments({ s: 0, b: 0, c: "#d62828", w: 50, a: true, p: [0, 0, 0.5, 0.25, 1, 0.5] }, box);
  assert.deepEqual(seg.pts, [[100, 200], [130, 215], [160, 230]]);
  assert.equal(seg.width, 3);
  assert.ok(seg.head && seg.head[0][0] === 160 && seg.head[0][1] === 230);
  const ink = [{ s: 1, b: 1, c: "#1d4ed8", w: 55, p: [0.1, 0.2, 0.9, 0.2] }];
  const d = { id: "x", text: SAMPLE, notes: "", shapes: {}, title: "t", t: 1, ink };
  const raw = Buffer.from(await (await chartPdf(parseChart(SAMPLE), d, toFile(d), "", "")).arrayBuffer()).toString("latin1");
  const plainRaw = Buffer.from(await (await chartPdf(parseChart(SAMPLE), { ...d, ink: [] }, toFile(d), "", "")).arrayBuffer()).toString("latin1");
  assert.ok(raw.length > plainRaw.length, "el PDF con tinta trae trazos de más");
});

test("respaldo automático: uno por semana, se quedan 4, y se recupera una sola canción u hoja", async () => {
  await import("fake-indexeddb/auto");
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
  const vault = await import("../src/collab/vault");
  const st = await import("../src/modules/escenario/store");
  const ab = await import("../src/collab/autobackup");
  await vault.putDocAt("local-1", JSON.stringify({ title: "Mi rola" }), 1000);
  const hoja = await st.putChart({ id: st.newChartId(), text: "Título: Cumbia\n[A] G |", notes: "", shapes: {} });
  const day = 24 * 3600_000, t0 = Date.UTC(2026, 11, 1);
  assert.equal(await ab.maybeSnap(t0), true);
  assert.equal(await ab.maybeSnap(t0 + 3 * day), false, "no repite antes de una semana");
  for (let w = 1; w <= 5; w++) assert.equal(await ab.maybeSnap(t0 + w * 7 * day), true);
  const list = await ab.snaps();
  assert.equal(list.length, 4, "se quedan los 4 más recientes");
  assert.equal(list[0].t, t0 + 35 * day);
  const items = await ab.snapItems(list[0].id);
  const song = items.find((i) => i.kind === "song" && i.id === "local-1")!, chart = items.find((i) => i.kind === "chart" && i.id === hoja.id)!;
  assert.ok(song && chart);
  // La canción todavía existe: vuelve como versión, la de ahora no se toca.
  await vault.putDocAt("local-1", JSON.stringify({ title: "Mi rola editada" }), 2000);
  assert.match(await ab.restoreItem(list[0].id, song), /Versiones/);
  assert.equal(JSON.parse((await vault.getDoc("local-1"))!).title, "Mi rola editada");
  assert.equal((await vault.versions("local-1")).at(0)?.json, JSON.stringify({ title: "Mi rola" }));
  // Si ya no existe, vuelve a la biblioteca tal cual.
  await vault.delDoc("local-1");
  assert.match(await ab.restoreItem(list[0].id, song), /volvió a la Biblioteca/);
  assert.equal(JSON.parse((await vault.getDoc("local-1"))!).title, "Mi rola");
  // La hoja vuelve como copia.
  await ab.restoreItem(list[0].id, chart);
  assert.ok((await st.charts()).some((c) => c.id !== hoja.id && /Cumbia \(respaldo del/.test(c.title)));
});

test("congelar por partes: la parte de una pista se guarda en 16 bits y se resta de la mezcla", async () => {
  await import("fake-indexeddb/auto");
  const fp = await import("../src/player/freezeParts");
  const a = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 7) * 0.5);
  const b = Float32Array.from({ length: 1200 }, (_, i) => Math.cos(i / 5) * 0.3);
  const mix = new Float32Array(1200); mix.set(a); for (let i = 0; i < b.length; i++) mix[i] += b[i];
  await fp.putPart("cancion", 0, a); await fp.putPart("cancion", 2, b); await fp.putPart("otra", 0, a);
  fp.addPart(mix, (await fp.getPart("cancion", 0))!, -1);
  const err = Math.max(...b.map((v, i) => Math.abs(mix[i] - v)));
  assert.ok(err < 1e-4, `queda solo la otra pista (error ${err})`);
  assert.equal(fp.toInt16(Float32Array.of(2, -2, 0.5))[0], 32767);
  await fp.clearParts("cancion");
  assert.equal(await fp.getPart("cancion", 2), undefined);
  assert.ok(await fp.getPart("otra", 0), "las de otra canción siguen");
});
