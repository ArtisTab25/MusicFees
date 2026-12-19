// Juntar dos ediciones de la misma canción por compases. Cuando alguien guardó en la nube mientras tú
// editabas, se compara cada compás de cada pista con cómo estaba (la base): si solo cambió de un lado se
// toma ese lado; si cambió igual de los dos, da lo mismo; si cambió distinto de los dos lados, ese compás
// «choca» y se decide (lo tuyo o lo de la nube). Lo que no se puede juntar con seguridad (compases
// agregados o quitados, pistas distintas, cambios de métrica o repeticiones en los dos lados) no se junta:
// queda el aviso de siempre.
import type * as at from "@coderline/alphatab";
import { applyOp, finishScore, fromJson, toJson, voiceAt, voiceIds, beatToClip, type Op } from "./model";

type Score = at.model.Score;
export interface MergeResult {
  ok: boolean;
  /** Por qué no se pudo (si !ok). */
  reason?: string;
  json?: string;
  /** Compases que se tomaron de la nube y que chocaban. */
  fromTheirs: number;
  conflicts: { t: number; b: number }[];
}

const barKey = (s: Score, t: number, b: number) => {
  const tr = s.tracks[t];
  return JSON.stringify(voiceIds(tr, b).map((v) => (voiceAt(tr, b, v)?.beats ?? []).map((x) => {
    const c = beatToClip(tr, x);
    return [c.dur, c.dots, c.tup, c.text ?? "", c.dyn ?? 0, x.chordId ?? "", c.notes];
  })));
};
const mbKey = (s: Score, b: number) => {
  const m = s.masterBars[b];
  return JSON.stringify([m.timeSignatureNumerator, m.timeSignatureDenominator, m.isRepeatStart, m.repeatCount, m.alternateEndings, m.section?.text ?? "", m.isDoubleBar, m.tempoAutomations.map((a) => [a.ratioPosition, a.value]), m.keySignature]);
};
const trackShape = (s: Score) => JSON.stringify(s.tracks.map((tr) => [tr.staves.length, tr.staves.map((st) => [st.tuning.join(), st.isPercussion])]));
const trackKey = (tr: at.model.Track) => JSON.stringify([tr.name, tr.playbackInfo.program, tr.playbackInfo.volume, tr.playbackInfo.balance, tr.playbackInfo.isMute, tr.playbackInfo.isSolo, tr.staves[0].capo]);

/** Junta `mine` y `theirs` (JSON) a partir de `base`. `prefer` decide los compases que chocan. */
export function merge3(base: string, mine: string, theirs: string, prefer: "mine" | "theirs" | null = null): MergeResult {
  const B = fromJson(base), M = fromJson(mine), T = fromJson(theirs);
  for (const s of [B, M, T]) finishScore(s);
  const no = (reason: string): MergeResult => ({ ok: false, reason, fromTheirs: 0, conflicts: [] });
  if (B.masterBars.length !== M.masterBars.length || B.masterBars.length !== T.masterBars.length) return no("se agregaron o quitaron compases");
  if (trackShape(B) !== trackShape(M) || trackShape(B) !== trackShape(T)) return no("se agregaron, quitaron o reafinaron pistas");
  for (let b = 0; b < B.masterBars.length; b++) {
    const kb = mbKey(B, b), km = mbKey(M, b), kt = mbKey(T, b);
    if (kt !== kb && km !== kt) return no("cambió la métrica, el tempo o las repeticiones del lado de la nube");
  }
  const ops: Op[] = [];
  const conflicts: { t: number; b: number }[] = [];
  let fromTheirs = 0;
  const takeTheirs = (t: number, b: number) => {
    const tr = T.tracks[t];
    const vs = new Set([...voiceIds(tr, b), ...voiceIds(M.tracks[t], b)]);
    for (const v of vs) {
      const voice = voiceAt(tr, b, v);
      ops.push({ k: "setVoice", t, b, v, beats: voice ? voice.beats.map((x) => beatToClip(tr, x)) : [] });
    }
  };
  for (let t = 0; t < B.tracks.length; t++) {
    for (let b = 0; b < B.masterBars.length; b++) {
      const kb = barKey(B, t, b), km = barKey(M, t, b), kt = barKey(T, t, b);
      if (kt === kb || kt === km) continue; // la nube no cambió este compás, o lo dejó igual que tú
      if (km === kb) { takeTheirs(t, b); continue; } // solo cambió en la nube
      conflicts.push({ t, b });
      if (prefer === "theirs") { takeTheirs(t, b); fromTheirs++; }
    }
    // Mezcla y nombre de la pista: lo que cambió de un lado.
    const tb = trackKey(B.tracks[t]), tm = trackKey(M.tracks[t]), tt = trackKey(T.tracks[t]);
    if (tt !== tb && tm === tb) {
      const tr = T.tracks[t];
      ops.push({ k: "trackProp", t, prop: "name", val: tr.name }, { k: "trackProp", t, prop: "volume", val: tr.playbackInfo.volume }, { k: "trackProp", t, prop: "balance", val: tr.playbackInfo.balance },
        { k: "trackProp", t, prop: "mute", val: tr.playbackInfo.isMute }, { k: "trackProp", t, prop: "solo", val: tr.playbackInfo.isSolo });
    }
  }
  if (conflicts.length && !prefer) return { ok: false, reason: "hay compases que cambiaron distinto en los dos lados", fromTheirs: 0, conflicts };
  let out = M;
  for (const op of ops) out = applyOp(out, op);
  // Métrica o tempo que cambió solo en la nube no llega aquí (se rechazó arriba); notas de la canción
  // (efectos, comentarios, datos de pistas): si solo cambiaron en la nube, se toman de la nube.
  if ((T.notices || "") !== (B.notices || "") && (M.notices || "") === (B.notices || "")) out.notices = T.notices;
  finishScore(out);
  return { ok: true, json: toJson(out), fromTheirs, conflicts };
}
