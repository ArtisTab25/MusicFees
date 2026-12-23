// MusicXML 4.0 (partwise) para abrir en MuseScore, Sibelius, Finale, Dorico o Guitar Pro con lo esencial:
// notas, silencios, puntillos, tresillos, ligaduras, armadura, compás, tempo, repeticiones y casillas, ensayos
// (secciones), acordes con su tipo, letra, dinámicas y técnicas de guitarra (cuerda y traste, ligados, slide,
// bend, vibrato, palm mute, nota muerta, armónico, staccato, acento). alphaTab no trae exportador de MusicXML.
import type * as at from "@coderline/alphatab";

type Score = at.model.Score; type Track = at.model.Track; type Beat = at.model.Beat; type Note = at.model.Note;
const DIV = 960; // divisiones por negra (los ticks de alphaTab)
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const STEPS: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];
const STEPS_FLAT: [string, number][] = [["C", 0], ["D", -1], ["D", 0], ["E", -1], ["E", 0], ["F", 0], ["G", -1], ["G", 0], ["A", -1], ["A", 0], ["B", -1], ["B", 0]];
const TYPE: Record<number, string> = { 1: "whole", 2: "half", 4: "quarter", 8: "eighth", 16: "16th", 32: "32nd", 64: "64th" };
const DYN = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"];

function pitchXml(m: number, flats: boolean) {
  const [step, alter] = (flats ? STEPS_FLAT : STEPS)[((m % 12) + 12) % 12];
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${Math.floor(m / 12) - 1}</octave></pitch>`;
}
/** Batería GM → posición en el pentagrama y cabeza de nota (como la escribe Guitar Pro). */
function drumXml(midi: number): { step: string; oct: number; head?: string } {
  const map: Record<number, [string, number, string?]> = {
    35: ["F", 4], 36: ["F", 4], 38: ["C", 5], 40: ["C", 5], 37: ["C", 5, "x"], 42: ["G", 5, "x"], 44: ["D", 4, "x"], 46: ["G", 5, "circle-x"],
    41: ["A", 4], 43: ["A", 4], 45: ["D", 5], 47: ["D", 5], 48: ["E", 5], 50: ["E", 5], 49: ["A", 5, "x"], 57: ["A", 5, "x"], 51: ["F", 5, "x"], 59: ["F", 5, "x"], 53: ["F", 5, "diamond"], 55: ["B", 5, "x"], 52: ["B", 5, "x"],
  };
  const r = map[midi] ?? ["E", 5, "x"];
  return { step: r[0], oct: r[1], head: r[2] };
}
const CHORD_KIND: [RegExp, string, string][] = [
  [/^(maj7|M7|Δ7?)$/, "major-seventh", "maj7"], [/^(m7b5|ø7?)$/, "half-diminished", "m7b5"], [/^(dim7|°7)$/, "diminished-seventh", "dim7"],
  [/^(m7|-7|min7)$/, "minor-seventh", "m7"], [/^(mMaj7|mM7)$/, "major-minor", "mMaj7"], [/^7$/, "dominant", "7"], [/^9$/, "dominant-ninth", "9"],
  [/^(m9)$/, "minor-ninth", "m9"], [/^(maj9)$/, "major-ninth", "maj9"], [/^(6)$/, "major-sixth", "6"], [/^(m6)$/, "minor-sixth", "m6"],
  [/^(dim|°)$/, "diminished", "dim"], [/^(aug|\+)$/, "augmented", "aug"], [/^(sus4|sus)$/, "suspended-fourth", "sus4"], [/^sus2$/, "suspended-second", "sus2"],
  [/^5$/, "power", "5"], [/^(m|-|min)$/, "minor", "m"], [/^$/, "major", ""],
];
function harmonyXml(name: string): string {
  const m = /^([A-G])([#b♯♭]?)(.*?)(?:\/([A-G])([#b♯♭]?))?$/.exec(name.trim());
  if (!m) return `<harmony><root><root-step>C</root-step></root><kind text="${esc(name)}">none</kind></harmony>`;
  const alter = (a: string) => (a === "#" || a === "♯" ? 1 : a === "b" || a === "♭" ? -1 : 0);
  const kind = CHORD_KIND.find(([re]) => re.test(m[3])) ?? [null, "other", m[3]];
  const ra = alter(m[2]);
  return `<harmony><root><root-step>${m[1]}</root-step>${ra ? `<root-alter>${ra}</root-alter>` : ""}</root><kind text="${esc(kind[2])}">${kind[1]}</kind>` +
    (m[4] ? `<bass><bass-step>${m[4]}</bass-step>${alter(m[5]) ? `<bass-alter>${alter(m[5])}</bass-alter>` : ""}</bass>` : "") + "</harmony>";
}

function noteXml(tr: Track, b: Beat, n: Note | null, chord: boolean, flats: boolean, voice: number, staffNo: number): string {
  const st = tr.staves[0], drums = st.isPercussion, dur = Math.round(b.playbackDuration);
  const out: string[] = ["<note>"];
  if (chord) out.push("<chord/>");
  if (!n) out.push("<rest/>");
  else if (drums) {
    const art = tr.percussionArticulations[n.percussionArticulation];
    const d = drumXml(art?.outputMidiNumber ?? n.percussionArticulation);
    out.push(`<unpitched><display-step>${d.step}</display-step><display-octave>${d.oct}</display-octave></unpitched>`);
  } else out.push(pitchXml(n.realValue, flats));
  out.push(`<duration>${dur}</duration>`);
  const tieStart = n && n.tieDestination != null, tieStop = n?.isTieDestination;
  if (tieStop) out.push('<tie type="stop"/>');
  if (tieStart) out.push('<tie type="start"/>');
  out.push(`<voice>${voice}</voice>`);
  const base = Number(b.duration);
  out.push(`<type>${TYPE[base] ?? "quarter"}</type>`);
  for (let i = 0; i < b.dots; i++) out.push("<dot/>");
  if (b.tupletNumerator > 1) out.push(`<time-modification><actual-notes>${b.tupletNumerator}</actual-notes><normal-notes>${b.tupletDenominator}</normal-notes></time-modification>`);
  if (n && drums) { const art = tr.percussionArticulations[n.percussionArticulation]; const hd = drumXml(art?.outputMidiNumber ?? 0).head; if (hd) out.push(`<notehead>${hd}</notehead>`); }
  else if (n?.isDead) out.push("<notehead>x</notehead>");
  if (staffNo > 1) out.push(`<staff>${staffNo}</staff>`);
  const nots: string[] = [], tech: string[] = [], arts: string[] = [], orn: string[] = [];
  if (tieStop) nots.push('<tied type="stop"/>');
  if (tieStart) nots.push('<tied type="start"/>');
  if (!chord && b.tupletNumerator > 1) {
    const idx = b.voice.beats.indexOf(b), prev = b.voice.beats[idx - 1], next = b.voice.beats[idx + 1];
    if (!prev || prev.tupletNumerator !== b.tupletNumerator || (b.tupletGroup && prev.tupletGroup !== b.tupletGroup)) nots.push('<tuplet type="start"/>');
    if (!next || next.tupletNumerator !== b.tupletNumerator || (b.tupletGroup && next.tupletGroup !== b.tupletGroup)) nots.push('<tuplet type="stop"/>');
  }
  if (n) {
    if (!drums && n.string > 0 && st.isStringed && st.showTablature) tech.push(`<string>${st.tuning.length - n.string + 1}</string><fret>${n.fret}</fret>`);
    if (n.isHammerPullOrigin && n.hammerPullDestination) tech.push(n.hammerPullDestination.realValue >= n.realValue ? '<hammer-on type="start">H</hammer-on>' : '<pull-off type="start">P</pull-off>');
    if (n.isHammerPullDestination && n.hammerPullOrigin) tech.push(n.realValue >= n.hammerPullOrigin.realValue ? '<hammer-on type="stop"/>' : '<pull-off type="stop"/>');
    if (Number(n.harmonicType) > 0) tech.push("<harmonic><natural/></harmonic>");
    if (n.hasBend && n.bendPoints?.length) { const top = Math.max(...n.bendPoints.map((p) => p.value)); if (top > 0) tech.push(`<bend><bend-alter>${(top / 2).toFixed(1).replace(/\.0$/, "")}</bend-alter></bend>`); }
    if (n.isStaccato) arts.push("<staccato/>");
    if (Number(n.accentuated) === 1) arts.push("<accent/>");
    if (Number(n.accentuated) === 2) arts.push("<strong-accent/>");
    if (Number(n.vibrato) > 0) orn.push("<wavy-line type=\"start\"/>");
    if (Number(n.slideOutType) > 0 && n.slideTarget) nots.push('<slide type="start" line-type="solid"/>');
    if (n.slideOrigin) nots.push('<slide type="stop" line-type="solid"/>');
    if (n.slurOrigin) nots.push('<slur type="stop"/>');
    if (n.slurDestination) nots.push('<slur type="start"/>');
    if (!chord && !st.isStringed && Number(b.pickStroke) > 0) tech.push(Number(b.pickStroke) === 2 ? "<down-bow/>" : "<up-bow/>");
    if (!chord && b.nextBeat?.text === "’") arts.push('<breath-mark/>');
  }
  if (tech.length) nots.push(`<technical>${tech.join("")}</technical>`);
  if (arts.length) nots.push(`<articulations>${arts.join("")}</articulations>`);
  if (orn.length) nots.push(`<ornaments>${orn.join("")}</ornaments>`);
  if (nots.length) out.push(`<notations>${nots.join("")}</notations>`);
  if (!chord && b.lyrics?.[0]) out.push(`<lyric number="1"><syllabic>single</syllabic><text>${esc(b.lyrics[0])}</text></lyric>`);
  out.push("</note>");
  return out.join("");
}

/** Score → texto MusicXML. `tracks`: cuáles (índices); todas por omisión. */
export function toMusicXml(score: Score, tracks?: number[]): string {
  const sel = (tracks ?? score.tracks.map((t) => t.index)).map((i) => score.tracks[i]).filter(Boolean);
  const parts: string[] = [], list: string[] = [];
  sel.forEach((tr, pi) => {
    const id = `P${pi + 1}`, st0 = tr.staves[0], drums = st0.isPercussion;
    list.push(`<score-part id="${id}"><part-name>${esc(tr.name || `Pista ${pi + 1}`)}</part-name><score-instrument id="${id}-I1"><instrument-name>${esc(tr.name || "")}</instrument-name></score-instrument>` +
      `<midi-instrument id="${id}-I1"><midi-channel>${(tr.playbackInfo.primaryChannel % 16) + 1}</midi-channel><midi-program>${tr.playbackInfo.program + 1}</midi-program><volume>${Math.round((tr.playbackInfo.volume / 16) * 100)}</volume><pan>${Math.round(((tr.playbackInfo.balance - 8) / 8) * 90)}</pan></midi-instrument></score-part>`);
    const staves = tr.staves.length;
    const measures: string[] = [];
    let lastKey = 99, lastTs = "", lastDyn = -1;
    score.masterBars.forEach((mb, bi) => {
      const m: string[] = [`<measure number="${bi + 1}">`];
      const attrs: string[] = [];
      if (bi === 0) attrs.push(`<divisions>${DIV}</divisions>`);
      const key = Number(st0.bars[bi]?.keySignature ?? mb.keySignature ?? 0), ks = Number(mb.keySignatureType) === 1 ? "minor" : "major";
      if (key !== lastKey && !drums) { attrs.push(`<key><fifths>${key}</fifths><mode>${ks}</mode></key>`); lastKey = key; }
      const ts = `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}`;
      if (ts !== lastTs) { attrs.push(`<time><beats>${mb.timeSignatureNumerator}</beats><beat-type>${mb.timeSignatureDenominator}</beat-type></time>`); lastTs = ts; }
      if (bi === 0) {
        if (staves > 1) attrs.push(`<staves>${staves}</staves>`);
        tr.staves.forEach((st, si) => {
          const n = staves > 1 ? ` number="${si + 1}"` : "";
          if (st.isPercussion) attrs.push(`<clef${n}><sign>percussion</sign></clef>`);
          else {
            const cl = Number(st.bars[0]?.clef ?? 4);
            const sign = cl === 3 ? ["F", 4] : cl === 1 ? ["C", 3] : cl === 2 ? ["C", 4] : ["G", 2];
            const oct = st.displayTranspositionPitch === -12 ? "<clef-octave-change>-1</clef-octave-change>" : "";
            attrs.push(`<clef${n}><sign>${sign[0]}</sign><line>${sign[1]}</line>${oct}</clef>`);
          }
          if (st.isStringed && st.showTablature && !st.isPercussion && st.tuning.length) {
attrs.push(`<staff-details${n}><staff-lines>5</staff-lines>${st.capo ? `<capo>${st.capo}</capo>` : ""}</staff-details>`);
          }
        });
      }
      if (mb.isRepeatStart) m.push('<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>');
      if (mb.alternateEndings) {
        const nums = [...Array(8).keys()].filter((k) => mb.alternateEndings & (1 << k)).map((k) => k + 1).join(",");
        m.push(`<barline location="left"><ending number="${nums}" type="start">${nums}.</ending></barline>`);
      }
      if (attrs.length) m.push(`<attributes>${attrs.join("")}</attributes>`);
      if (pi === 0) {
        if (mb.section) m.push(`<direction placement="above"><direction-type><rehearsal>${esc(mb.section.text || mb.section.marker)}</rehearsal></direction-type></direction>`);
        for (const a of mb.tempoAutomations) m.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(a.value)}</per-minute></metronome></direction-type><sound tempo="${Math.round(a.value)}"/></direction>`);
      }
      const flats = key < 0;
      let voiceNo = 0, written = 0;
      const barLen = Math.round(mb.calculateDuration());
      tr.staves.forEach((st, si) => {
        const bar = st.bars[bi];
        if (!bar) return;
        bar.voices.forEach((v) => {
          if (v.isEmpty && voiceNo > 0) return;
          voiceNo++;
          if (written) m.push(`<backup><duration>${written}</duration></backup>`);
          written = 0;
          const chordMap = st.chords;
          for (const b of v.beats) {
            if (b.chordId && chordMap?.get(b.chordId)) m.push(harmonyXml(chordMap.get(b.chordId)!.name));
            const dyn = Number(b.dynamics);
            if (b.notes.length && dyn !== lastDyn && !st.isPercussion) { m.push(`<direction placement="below"><direction-type><dynamics><${DYN[dyn] ?? "mf"}/></dynamics></direction-type></direction>`); lastDyn = dyn; }
            if (b.isRest || !b.notes.length) m.push(noteXml(tr, b, null, false, flats, voiceNo, si + 1));
            else b.notes.forEach((n, k) => m.push(noteXml(tr, b, n, k > 0, flats, voiceNo, si + 1)));
            written += Math.round(b.playbackDuration);
          }
          if (written < barLen && v.beats.length) { m.push(`<forward><duration>${barLen - written}</duration></forward>`); written = barLen; }
        });
      });
      const right: string[] = [];
      if (mb.alternateEndings) { const nums = [...Array(8).keys()].filter((k) => mb.alternateEndings & (1 << k)).map((k) => k + 1).join(","); right.push(`<ending number="${nums}" type="${mb.repeatCount ? "stop" : "discontinue"}"/>`); }
      if (mb.repeatCount) right.push(`<bar-style>light-heavy</bar-style><repeat direction="backward" times="${mb.repeatCount}"/>`);
      else if (bi === score.masterBars.length - 1) right.push("<bar-style>light-heavy</bar-style>");
      if (right.length) m.push(`<barline location="right">${right.filter((x) => x.startsWith("<bar-style")).join("")}${right.filter((x) => x.startsWith("<ending")).join("")}${right.filter((x) => x.startsWith("<repeat")).join("")}</barline>`);
      m.push("</measure>");
      measures.push(m.join(""));
    });
    parts.push(`<part id="${id}">${measures.join("\n")}</part>`);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${esc(score.title || "Sin título")}</work-title></work><identification>${score.artist ? `<creator type="composer">${esc(score.artist)}</creator>` : ""}<encoding><software>MusicFees</software></encoding></identification>
<part-list>${list.join("")}</part-list>
${parts.join("\n")}
</score-partwise>
`;
}
