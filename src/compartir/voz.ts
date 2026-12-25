// Notas de voz en un compás: cortas y ligeras, viajan dentro de la canción (y por el dúo) sin subir nada aparte.
import { openMic } from "../audio/mic";
export interface Voz { /** audio como data URL */ a: string; s: number }
export const VOZ_MAX = 30, VOZ_ROOM = 900_000; const ONE = 260_000;
/** Lo que llega de otro dispositivo se revisa: solo audio, de tamaño razonable. */
export const okVoz = (v: unknown): v is Voz => { const x = v as Voz; return !!x && typeof x.a === "string" && x.a.length <= ONE && /^data:audio\/(webm|mp4|ogg)(;codecs=[\w."-]{1,24})?;base64,[A-Za-z0-9+/]+=*$/.test(x.a) && Number.isFinite(x.s) && x.s > 0 && x.s <= VOZ_MAX + 2; };
export const vozRoom = (l: { voz?: unknown }[]) => VOZ_ROOM - l.reduce((n, c) => n + (okVoz(c.voz) ? c.voz.a.length : 0), 0);
export interface VozRec { secs: () => number; level: () => number; stop: () => Promise<Voz | null>; cancel: () => void }
export async function grabaVoz(onMax: () => void): Promise<VozRec> {
  const mic = await openMic(), type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported(x)), an = mic.ac.createAnalyser(), buf = new Float32Array(1024), chunks: Blob[] = []; an.fftSize = 1024; const tap = mic.ac.createMediaStreamSource(mic.stream); tap.connect(an);
  const rec = new MediaRecorder(mic.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24_000 }), t0 = performance.now(); let done = false; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); }; rec.start(1000); const secs = () => (performance.now() - t0) / 1000, max = setTimeout(onMax, VOZ_MAX * 1000), end = async () => { clearTimeout(max); if (!done) { done = true; await new Promise<void>((r) => { rec.onstop = () => r(); try { rec.stop(); } catch { r(); } }); tap.disconnect(); mic.close(); } };
  return { secs, level: () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.min(1, Math.sqrt(s / buf.length) * 6); }, cancel: () => void end(),
    stop: async () => { const s = Math.min(VOZ_MAX, secs()); await end(); const b = new Blob(chunks, { type: (rec.mimeType || type || "audio/webm").replace(/\s/g, "") }); if (s < 0.6 || !b.size) return null; const a = await new Promise<string>((r) => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(b); }), v = { a, s: Math.round(s * 10) / 10 }; return okVoz(v) ? v : null; } };
}
/** La canción sin sus notas de voz, para archivos que salen a otros programas. */
export const sinVoz = (notices: string) => notices.split("\n").map((l) => { if (!l.startsWith("MFCM1:")) return l; try { return "MFCM1:" + JSON.stringify((JSON.parse(l.slice(6)) as { voz?: unknown }[]).map(({ voz: _v, ...c }) => c)); } catch { return l; } }).join("\n");
