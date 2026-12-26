// Ventana «Entrada de sonido»: cómo conectas, por qué aparato y canal, qué llega de verdad, y los ajustes técnicos. Todo se
// ve en vivo: tocas y cada canal se mueve.
import "./nivel.css";
import { h, icon , mientrasViva } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { currentMic, micError, onMicLost, openMic, type Mic } from "./mic";
import { entrada, KIND_NAME, PRESET, problems, setEntrada, type Channel, type Entrada, type Kind } from "./entrada";
import { hasNative, nativeDevices } from "./nativa";
import { levelBar } from "./nivelUi";
import { sesionesBox } from "../grabar/sesionesUi";
import { yinHz, hzToMidi } from "../modules/aprende/listen";
import { midiName } from "../score/chords";
import { getLatency } from "../player/latency";

const subs = new Set<() => void>();
const summary = () => { const e = entrada(); return `${KIND_NAME[e.kind]}${e.label ? ` · ${e.label}` : e.kind === "mic" ? "" : " · la que dé el sistema"}${e.channel !== "auto" ? ` · canal ${e.channel}` : ""}`; };
/** Botón que dice por dónde entra el sonido y abre los ajustes. */
export function inputChip(s: Sheets): HTMLElement {
  const txt = h("span"), b = h("button", { class: "ghost en-chip", type: "button", onclick: () => entradaSheet(s) }, icon("mic", 18), txt), draw = () => { txt.textContent = `Entrada: ${summary()}`; }; draw();
  let seen = false; mientrasViva((f) => { subs.add(f); return () => { subs.delete(f); }; }, b, () => { if (seen && !b.isConnected) return false; seen = b.isConnected; draw(); }); return b;
}
interface Dev { id: string; label: string; ext: boolean }
/** Entradas disponibles: las que ve la app de Android por su cuenta y las del navegador. */
async function devices(): Promise<Dev[]> {
  const nat = (await nativeDevices()).map((d) => ({ id: `n:${d.id}`, label: `${d.name}${d.channels > 1 ? ` (${d.channels} canales)` : ""}`, ext: d.type !== "interno" }));
  if (nat.length) return nat;
  const l = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => [])) ?? [];
  return l.filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications" && d.label).map((d) => ({ id: d.deviceId, label: d.label, ext: !/built|internal|integrad|phone|default/i.test(d.label) }));
}
/** Guías de aparatos concretos: salen si el nombre de la entrada coincide, o al elegir «directo». */
const MODELS: { re: RegExp; t: string; l: string[] }[] = [
  { re: /umc\s?-?202|u-?phoria/i, t: "Behringer UMC202HD", l: ["Guitarra o bajo: cable de 6.3 mm a la entrada 1 o 2, con el botón de esa entrada en «INST». Teclado o mezcladora: en «LINE».", "Sube «GAIN» hasta que «SIG» prenda siempre y «CLIP» nunca. Si «CLIP» prende con la ganancia abajo, aprieta «PAD».", "«DIRECT MONITOR» encendido para oírte sin retraso; deja en cero «Oírte por la app».", "Los +48 V son solo para micrófonos de condensador: apágalos con guitarra y bajo.", "Al teléfono: adaptador OTG y, si se apaga sola, un hub USB con su propia corriente. En Windows instala el controlador de behringer.com; en Mac no hace falta.", "Dos músicos a la vez: en el Estudio de grabación elige «Las dos entradas» y cada una queda en su pista."] },
];
const GUIDE: Record<Kind, { t: string; l: string[] }[]> = {
  mic: [{ t: "Con el micrófono del teléfono", l: ["Ponlo a 20 o 30 cm del instrumento, apuntando a la boca, no al brazo.", "Para bajo, acércalo a la bocina del amplificador: el micrófono del teléfono casi no oye los graves de lejos.", "Usa audífonos si quieres oír el clic mientras grabas."] }],
  directo: [
    { t: "Interfaz USB (lo más fiel)", l: ["Instrumento → entrada «INST» o «Hi-Z» de la interfaz → cable USB → computadora, o adaptador OTG → teléfono.", "La interfaz debe ser compatible sin controladores («class compliant»). Si no enciende, el teléfono no le da corriente: conéctala a un hub USB con su propia alimentación.", "Sube la ganancia de la interfaz hasta que lo más fuerte llegue a verde, sin rojo."] },
    { t: "Adaptador para la entrada de audífonos", l: ["Usa un adaptador para guitarra de cuatro contactos (TRRS), de los que traen entrada de 6.3 mm.", "Un cable normal de guitarra a audífonos no sirve: el teléfono no lo reconoce como entrada."] },
    { t: "Pastilla piezo o acústica", l: ["Suena más clara con un preamplificador o la entrada Hi-Z; si no, llega delgada y sin graves."] },
  ],
  mezcla: [
    { t: "Mezcladora con USB", l: ["Cable USB de la mezcladora a la computadora, o con adaptador OTG al teléfono. Aparece en la lista de entradas.", "Casi todas mandan la mezcla estéreo: para transcribir un solo instrumento, baja los demás o mándalo todo a un lado con el paneo y elige ese canal aquí."] },
    { t: "Mezcladora sin USB", l: ["Salida «REC OUT», «TAPE OUT» o «AUX» → entrada de línea de una interfaz USB.", "Nunca conectes la salida para bocinas de un amplificador («SPEAKER»): puede quemar la entrada.", "La salida de línea es mucho más fuerte que un micrófono: al teléfono directo llega saturada. Usa una interfaz o un atenuador."] },
  ],
};
export function entradaSheet(s: Sheets) {
  let mic: Mic | null = null, own = false, raf = 0, dead = false, token = 0, lostMsg = "";
  const body = h("div", { class: "en" }), warn = h("div", { class: "en-warn", role: "status" }), spec = h("dl", { class: "en-spec" }), heard = h("b", { class: "en-note" }, "—"), status = h("p", { class: "note", "aria-live": "polite" });
  const bars = [0, 1].map((i) => { const f = h("i"); return { el: h("div", { class: "en-ch" }, h("span", null, `Canal ${i + 1}`), h("div", { class: "nv-bar" }, f)), f }; });
  const set = (p: Partial<Entrada>, reopen = true) => { setEntrada(p); for (const f of subs) f(); if (reopen) void start(); draw(); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; if (own) mic?.close(); mic = null; own = false; };
  const facts = () => {
    if (!mic) { spec.replaceChildren(); warn.replaceChildren(); return; }
    const i = mic.info, ms = (v: number) => `${Math.round(v * 1000)} ms`, row = (a: string, b: string) => [h("dt", null, a), h("dd", null, b)];
    spec.replaceChildren(...row("Aparato", mic.device), ...row("Canales", String(i.channels)), ...row("Muestreo", `${(i.rate / 1000).toFixed(1)} kHz`), ...row("Tarda en entrar", ms(i.lag)), ...row("Ajuste medido", getLatency() ? `${getLatency()} ms` : "sin medir"), ...row("Captura", i.native ? "propia de la app" : "del navegador"));
    const l = problems(entrada(), { label: mic.device, channels: i.channels, lost: 0, secs: 0, wrong: i.wrong }); if (lostMsg) l.unshift(lostMsg);
    warn.replaceChildren(...l.map((x) => h("p", null, x)));
  };
  const loop = () => {
    let k = 0, last = "", same = 0; const an = mic!.ac.createAnalyser(), buf = new Float32Array(4096); an.fftSize = 4096; mic!.out.connect(an); const me = mic!;
    const tick = () => {
      if (dead || mic !== me) return; if (!body.isConnected) { finish(); return; }
      const p = me.peaks(); bars.forEach((b, i) => { b.el.hidden = i >= p.length; b.f.style.transform = `scaleX(${Math.max(0, Math.min(1, 1 + (20 * Math.log10(Math.max(1e-6, p[i] ?? 0))) / 54)).toFixed(3)})`; b.f.dataset.hot = String((p[i] ?? 0) > 0.95); });
      if (++k % 8 === 0) { an.getFloatTimeDomainData(buf); const hz = yinHz(buf, me.ac.sampleRate, 0.12, 28, 1400), n = hz ? midiName(Math.round(hzToMidi(hz)), "es") : ""; same = n === last ? same + 1 : 0; last = n; if (n && same >= 1) heard.textContent = n; }
      raf = requestAnimationFrame(tick);
    }; tick();
  };
  const start = async () => {
    const me = ++token; stop(); status.textContent = "Abriendo la entrada…";
    try { const m = await openMic(); if (dead || me !== token) { m.close(); return; } mic = m; own = true; status.textContent = "Toca algo: cada canal se mueve y abajo sale la nota que oigo."; void fill(); facts(); loop(); draw(); }
    catch (e) { if (me === token) { status.textContent = micError(e); facts(); } }
  };
  const sel = h("select", { id: "en-dev", onchange: () => { lostMsg = ""; const d = list.find((x) => x.id === sel.value); set({ device: sel.value, label: d?.label ?? "" }); } }) as HTMLSelectElement; let list: Dev[] = [];
  const fill = async () => {
    list = await devices(); const e = entrada(), here = list.some((d) => d.id === e.device);
    sel.replaceChildren(h("option", { value: "" }, "La que dé el sistema"), ...(e.device && !here ? [h("option", { value: e.device }, `${e.label || "La que elegiste"} (desconectada)`)] : []), ...list.map((d) => h("option", { value: d.id }, d.label))); sel.value = e.device;
    // Recién conectada una interfaz y aún en «la del sistema»: se propone, no se cambia sola.
    const x = list.find((d) => d.ext); offer.hidden = !(e.kind !== "mic" && !e.device && x); offer.textContent = x ? `Usar «${x.label}»` : ""; offer.onclick = () => { if (x) { lostMsg = ""; set({ device: x.id, label: x.label }); } };
  };
  const offer = h("button", { class: "primary", hidden: true }) as HTMLButtonElement;
  const pick = <T extends string | number>(label: string, opts: [T, string][], cur: T, on: (v: T) => void) => h("div", { class: "field" }, h("span", { class: "lbl" }, label), h("div", { class: "menu-tabs", role: "group", "aria-label": label }, ...opts.map(([v, l]) => h("button", { "aria-pressed": v === cur, onclick: () => on(v) }, l))));
  const top = h("div"), tech = h("div", { class: "en-tech" }), guide = h("div");
  const mon = h("input", { type: "range", min: 0, max: 1, step: 0.05, "aria-label": "Volumen para oírte" }) as HTMLInputElement;
  mon.oninput = () => { setEntrada({ monitor: Number(mon.value) }); mic?.setMonitor(Number(mon.value)); };
  const draw = () => {
    const e = entrada(), was = document.activeElement as HTMLElement | null, grp = was?.closest?.('[role="group"]')?.getAttribute("aria-label"), say = was?.textContent;
    top.replaceChildren(pick<Kind>("Cómo conectas", [["mic", "Micrófono"], ["directo", "Instrumento directo"], ["mezcla", "Mezcladora"]], e.kind, (v) => set({ kind: v, ...PRESET[v], ...(v === "mic" && list.find((d) => d.id === e.device)?.ext ? { device: "", label: "" } : {}) })));
    chan.replaceChildren(pick<Channel>("Canal", [["auto", "Los dos juntos"], [1, "Canal 1 (izq.)"], [2, "Canal 2 (der.)"]], e.channel, (v) => set({ channel: v }))); chan.hidden = (mic?.info.channels ?? 2) < 2 && e.channel === "auto";
    if (document.activeElement !== mon) mon.value = String(e.monitor);
    tech.replaceChildren(
      pick("Búfer", [["corto", "Corto"], ["medio", "Medio"], ["largo", "Largo"]], e.buffer, (v) => set({ buffer: v as Entrada["buffer"] })), h("p", { class: "note" }, "Corto responde antes. Largo aguanta mejor si el teléfono se traba al grabar."),
      pick("Quitar zumbido de la corriente", [[0, "No"], [60, "60 Hz (México)"], [50, "50 Hz"]], e.hum, (v) => set({ hum: v })),
      pick("Cortar graves", [[0, "No"], [40, "40 Hz"], [80, "80 Hz"], [120, "120 Hz"]], e.hp, (v) => set({ hp: v })), h("p", { class: "note" }, "Para bajo déjalo en «No»: su nota más grave está en 41 Hz, o en 31 Hz si es de cinco cuerdas."),
      h("div", { class: "field" }, h("label", null, "Oírte por la app"), mon), h("p", { class: "note" }, "Solo con audífonos: con la bocina hace un chillido. Se oye con un pequeño retraso; si tu interfaz tiene monitoreo directo, usa ese."),
      h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => s.latencySheet() }, "Medir la latencia")));
    const mine = e.kind === "mic" ? [] : MODELS.filter((m) => m.re.test(`${e.label} ${mic?.device ?? ""}`)), rest = e.kind === "directo" && !mine.length ? MODELS : [];
    guide.replaceChildren(...[...mine, ...GUIDE[e.kind], ...rest].map((g) => h("div", { class: "en-g" }, h("h4", null, g.t), h("ul", null, ...g.l.map((x) => h("li", null, x))))));
    // Al redibujar, el foco se queda en el botón que se tocó (teclado y lector de pantalla).
    if (grp && was && !was.isConnected) [...body.querySelectorAll<HTMLElement>(`[aria-label="${grp}"] button`)].find((b) => b.textContent === say)?.focus({ preventScroll: true });
  };
  const chan = h("div");
  const ses = sesionesBox(s.c, () => { lostMsg = ""; for (const f of subs) f(); void start(); draw(); });
  body.append(ses, top, h("div", { class: "field" }, h("label", { for: "en-dev" }, "Entrada"), sel), h("div", { class: "inline" }, offer, h("button", { class: "ghost", onclick: () => { lostMsg = ""; void start(); } }, "Buscar de nuevo")), warn, chan,
    h("div", { class: "en-box" }, status, ...bars.map((b) => b.el), h("p", { class: "en-hear" }, "Oigo: ", heard), levelBar()),
    h("details", { class: "nv-more" }, h("summary", null, "Ajustes técnicos"), tech), h("details", { class: "nv-more" }, h("summary", null, "Lo que abrió el sistema"), spec),
    h("details", { class: "nv-more", open: true }, h("summary", null, "Cómo conectarlo"), guide),
    h("p", { class: "note" }, hasNative() ? "El sonido se procesa en tu dispositivo." : "El sonido se procesa en tu dispositivo. En Android, si el navegador insiste en usar el micrófono del teléfono, usa la app: ahí la conexión USB se pide directo al sistema."));
  const plug = () => { void fill(); }, offLost = onMicLost((w) => { lostMsg = `${w} Vuelve a conectarla y toca «Buscar de nuevo».`; stop(); facts(); status.textContent = "La entrada está cerrada."; warn.replaceChildren(h("p", null, lostMsg)); void fill(); });
  const finish = () => { if (dead) return; dead = true; stop(); offLost(); navigator.mediaDevices?.removeEventListener?.("devicechange", plug); for (const f of subs) f(); };
  navigator.mediaDevices?.addEventListener?.("devicechange", plug);
  draw(); s.panel("Entrada de sonido", "full", body);
  const mo = new MutationObserver(() => { if (!body.isConnected) { mo.disconnect(); finish(); } }); mo.observe(document.body, { childList: true, subtree: true });
  void fill(); if (!currentMic()) void start(); else status.textContent = "Se está usando la entrada. Deténla para cambiarla.";
}
