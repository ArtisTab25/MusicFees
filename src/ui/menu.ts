// Menú por módulos y buscador de comandos. Las funciones se definen una sola vez (`menuItems`) y salen en los dos.
import { Capacitor } from "@capacitor/core";
import type { Sheets } from "./sheets";
import { h } from "./dom";
import { plain, rank } from "./buscar";
import { APP_VERSION } from "../config";
import { analysisOf } from "../score/model";
import { PRESETS } from "../score/instruments";
import { isChordName } from "../modules/escenario/chart";
import { ordered } from "../score/clip";
import { keymap, label as keyLabel } from "../editor/keymap";
import { offlinePluginsAvailable, savedVersion } from "../player/offlinePlugins";

/** Cada función de la app: botón con su nombre y su explicación, por grupo. */
function menuItems(s: Sheets): Record<string, HTMLElement[]> {
  const { ed, engine } = s.c;
  const item = (label: string, sub: string, fn: () => void) => h("button", { onclick: () => fn() }, label, sub ? h("small", null, sub) : null);
  const close = (fn: () => void) => () => { s.close(); fn(); };
  const items: Record<string, HTMLElement[]> = {
    Archivo: [
      item("Inicio", "Menú principal: canciones, cuenta, ajustes", () => s.home()),
      item("Guardar", "Ahora mismo (también se guarda solo)", close(() => s.c.saveNow())),
      item("Nueva canción", "Por estilo: rock, bossa, corrido…", () => s.newSong()),
      item("Biblioteca", "Tus canciones y pistas de muestra", () => s.library()),
      item("Importar archivo", "Guitar Pro (.gp, .gp5, .gpx), MusicXML, tablatura en PDF", () => s.importDialog()),
      item("Leer hoja o tablatura", "Captura, foto o PDF con letra y acordes, o tablatura de texto", () => void s.leer()),
      item("Compartir con tu dúo", "Enlace para editar juntos", () => s.share()),
      item("Exportar", "MP3, WAV, Guitar Pro, MusicXML, MIDI, PDF", () => s.exportDialog()),
      item("Versiones", "Historial automático y versiones con nombre", () => s.versionsSheet()),
      item("Buscar en toda la biblioteca", "Canciones, hojas, letras y acordes («Fa#m»)", () => void s.practice("search")),
      item("Buscar tarareando", "Encuentra una melodía de tus canciones o del Cuaderno", () => void s.viva("tararear")),
      item("Papelera", "Canciones borradas (30 días)", () => s.trashSheet()),
      item("Respaldo", "Todo lo de este dispositivo en un .zip, y restaurarlo", () => s.backupSheet()),
    ],
    Editar: [
      item("Historial de cambios", "Ve cómo estaba antes de regresar", () => s.historySheet()),
      item("Deshacer", "", close(() => ed.undo())), item("Rehacer", "", close(() => ed.redo())),
      item("Vaciar tiempo", "Z", close(() => ed.clearBeat())), item("Borrar tiempo", "⌫ en tiempo vacío", close(() => ed.deleteBeat())),
      item("Insertar tiempo", "Espacio al final del compás", close(() => ed.advance())),
      item("Seleccionar", "O mantén el dedo y arrastra sobre la partitura", close(() => ed.toggleSelecting(true))),
      item("Seleccionar compás", "Compases completos desde el cursor", close(() => ed.selectBars())),
      item("Seleccionar toda la pista", "Ctrl + A", close(() => ed.selectBars(true))),
      item("Compases en todas las pistas", "Para copiar, duplicar o borrar partes de la canción", close(() => { ed.selectBars(); ed.toggleAllTracks(); })),
      item("Pegar insertando", "Abre compases nuevos en el cursor", close(() => s.c.toast(ed.paste(true)))),
      item("Duplicar compases", "Repite la selección justo después", close(() => s.c.toast(ed.duplicate()))),
      item("Borrar compases", "De toda la canción", close(() => s.c.toast(ed.deleteBars()))),
      item("Copiar", ed.sel ? "La selección" : "El tiempo del cursor", close(() => s.c.toast(ed.copySel()))),
      item("Cortar", "Deja silencios en su lugar", close(() => s.c.toast(ed.cutSel()))),
      item("Pegar", ed.clip ? `${ed.clip.whole ? `${ed.clip.bars.length} compás(es)` : "Tiempos"} de ${ed.clip.from}` : "El portapapeles está vacío", close(() => s.c.toast(ed.paste()))),
      item("Buscar y reemplazar", "Acordes, trastes, notas, efectos o textos · Ctrl + H", () => s.findSheet()),
      item("Transponer +½ tono", ed.sel ? "La selección" : "Toda la pista", close(() => s.c.toast(ed.transpose(1)))),
      item("Transponer −½ tono", ed.sel ? "La selección" : "Toda la pista", close(() => s.c.toast(ed.transpose(-1)))),
      item("Subir una octava", ed.sel ? "La selección" : "Toda la pista", close(() => s.c.toast(ed.transpose(12)))),
      item("Bajar una octava", ed.sel ? "La selección" : "Toda la pista", close(() => s.c.toast(ed.transpose(-12)))),
    ],
    Pista: [
      item("Agregar pista", "Elige instrumento", () => s.tracks()),
      item("Propiedades de la pista", "Afinación, capo, sonido", () => s.sets("track")),
      item("Siguiente pista", "", close(() => ed.selectTrack((ed.cursor.t + 1) % ed.score.tracks.length))),
      item(ed.viewAll ? "Ver solo esta pista" : "Ver todas las pistas", "", close(() => { ed.viewAll = !ed.viewAll; ed.rerender(); })),
    ],
    Compás: [
      item("Insertar después", "", close(() => ed.insertBar(true))), item("Insertar antes", "", close(() => ed.insertBar(false))),
      item("Borrar compás", "", close(() => ed.deleteBar())),
      ...["3/4", "4/4", "6/8", "12/8"].map((t) => item(`Compás ${t}`, "Desde este compás", close(() => ed.barProp("ts", t)))),
      item("Inicio de repetición", "", close(() => ed.barProp("repeatOpen", !ed.masterBar.isRepeatStart))),
      item("Fin de repetición", "×2", close(() => ed.barProp("repeatClose", ed.masterBar.repeatCount ? 0 : 2))),
    ],
    Nota: [
      ...([["Redonda", 1], ["Blanca", 2], ["Negra", 4], ["Corchea", 8], ["Semicorchea", 16], ["Fusa", 32]] as [string, number][]).map(([n, d]) => item(n, "", close(() => ed.setDuration(d)))),
      item("Puntillo", ".", close(() => ed.toggleDot())), item("Tresillo", ",", close(() => ed.toggleTuplet(3))),
    ],
    Sección: [
      item("Secciones de la canción", "Ir, bucle, duplicar, mover, borrar", () => s.sectionsSheet()),
      item("Doble tiempo", "Selección o compás: todo dura la mitad", close(() => s.c.toast(ed.scaleTime(0.5)))),
      item("Mitad de tiempo", "Selección o compás: todo dura el doble", close(() => s.c.toast(ed.scaleTime(2)))),
      item("Cambiar métrica", "Reacomoda las notas de un rango", () => s.meterSheet()),
      item("Técnica en la selección", "Palm mute, staccato, acento…", () => s.techSheet()),
      item("Ritmo: cuantizar, swing y humanizar", ed.sel ? "En la selección" : "En toda la pista", () => s.rhythmSheet()),
      ...["Intro", "Verso", "Pre-coro", "Coro", "Puente", "Solo", "Outro"].map((n) => item(n, "Marca desde este compás", close(() => {
        const letter = String.fromCharCode(65 + ed.score.masterBars.filter((m, i) => m.section && i < ed.cursor.b).length);
        ed.barProp("section", `${letter}|${n}`);
      }))),
    ],
    Dúo: [
      item("Compartir con tu dúo", "Enlace para editar juntos", () => s.share()),
      item("Página de la canción", "Enlace privado con reproductor, tablatura y letra; se prende y se apaga", () => void s.share("view")),
      item("Clip de video", "El instrumento en 3D, la tablatura que corre y la letra, para mandar o subir", () => void s.escena("clip")),
      item("Proyecto de disco", "Canciones en orden, qué le falta a cada una, meta y pendientes", () => void s.discos()),
      item("Comentarios", `${ed.comments.filter((c) => !c.done).length} pendientes · en el compás ${ed.cursor.b + 1}`, () => s.commentsSheet()),
      item(ed.proposal ? "Tu propuesta" : "Propuestas", ed.proposal ? `${ed.proposalSize} cambios sin enviar` : `${ed.proposals.length} pendientes · proponer cambios`, () => s.proposalsSheet()),
    ],
    Herramientas: [
      item("Nombrar acordes", "Pone el nombre a los acordes escritos en la pista o en la selección", () => s.c.toast(s.c.ed.nombrarTodos())),
      item("Acordes", "Escríbelo, ármalo por tensiones o búscalo; te explica cada nota", () => void s.chords()),
      item("Patrones de rasgueo", "Reparte el acorde con un ritmo", () => s.strumSheet()),
      item("Instrumento MIDI", "Escribe tocando un teclado o guitarra MIDI", close(() => void s.midiToggle())),
      item("Letra", "Sílabas bajo las notas", () => s.lyrics()),
      item("Atajos de teclado", "Todo lo que puedes escribir", () => s.help()),
    ],
    Sonido: [
      item(engine.metronome > 0 ? "Apagar metrónomo" : "Encender metrónomo", "", close(() => (engine.metronome = engine.metronome > 0 ? 0 : 1))),
      item(engine.countIn > 0 ? "Quitar cuenta inicial" : "Cuenta inicial", "Un compás antes de tocar", close(() => (engine.countIn = engine.countIn > 0 ? 0 : 1))),
      item("Qué voces suenan", "Callar una voz o una mano para practicar contra la otra", () => s.voicesOf(ed.cursor.t)),
      item(engine.loop ? "Quitar bucle" : "Bucle", engine.loopRange ? `Compases ${engine.loopRange.s + 1}–${engine.loopRange.e + 1}` : "Toda la canción", close(() => (engine.loop = !engine.loop))),
      item("Bucle de la selección", ed.sel ? "Los compases seleccionados" : `El compás ${ed.cursor.b + 1}`, close(() => {
        const t = ed.sel ? ordered(ed.sel) : null;
        const r = { s: t ? t.s.b : ed.cursor.b, e: t ? t.e.b : ed.cursor.b };
        engine.loopBars(r); if (!engine.playing) engine.playPause();
        s.c.toast(`Bucle: compás ${r.s + 1}${r.e > r.s ? `–${r.e + 1}` : ""}.`);
      })),
      item("Bucle por sección", "Elige Verso, Coro…", () => s.sectionsSheet()),
      item("Tempo", "Por compás, gradual, tap", () => s.tempo()),
      item("Masterizado", "EQ, compresión, ancho, volumen final", () => s.mastering()),
      item("Banco de sonidos", s.c.bank.name, () => s.banks()),
      ...(offlinePluginsAvailable(Capacitor.isNativePlatform()) ? [item("Plugins sin internet", savedVersion() ? "Guardados en este equipo ✓" : "Descargarlos todos para usarlos sin conexión", () => void s.offlinePlugins())] : []),
      item(engine.fx ? "Apagar motor de estudio" : "Activar efectos", engine.fx ? "Vuelve al sonido básico" : "Distorsión, pedales, EQ, reverb por pista", close(() => s.c.setFx(!engine.fx))),
      item("Mezclador", "Volumen, paneo, solo", () => s.tracks()),
      item("Mezcla en un cuarto", "Arrastra cada instrumento: cerca suena más, a los lados se abre", () => void s.sonido("cuarto")),
      item("Cambios dibujados", "Traza volumen, paneo o efecto a lo largo de la canción", () => void s.sonido("cambios")),
      item("Pedalera", "Tus efectos como pedales con perillas", () => void s.sonido("pedalera")),
    ],
    Vista: [
      item("Preferencias del editor", "Sonido al escribir, vista, calidad de audio", () => s.prefsSheet()),
      item("Barra compacta", "Más espacio para la partitura", close(() => document.body.classList.toggle("compact"))),
      item(ed.viewAll ? "Ver solo esta pista" : "Ver todas las pistas", "", close(() => { ed.viewAll = !ed.viewAll; ed.rerender(); })),
    ],
    Ayuda: [
      item("Gestos", "Qué se toca, se arrastra y se mantiene presionado", () => s.gestos()),
      item("Primer recorrido", "Tres minutos con una canción de práctica", () => s.tourSheet()),
      item("Atajos de teclado", "", () => s.help()),
      item("Avisar de una falla", "Ves lo que se manda antes de mandarlo", () => void s.fallas()),
      item("Acerca de MusicFees", `Versión ${APP_VERSION}`, () => s.about()),
      item("Licencias", "Programas y recursos de terceros", () => s.about("licencias")),
      item("Avisos legales", "Términos, privacidad, derechos de autor", () => s.about("avisos")),
    ],
  };
  items["Crear"] = [
    item("Pídelo con palabras", "«Haz el coro más triste»: te propongo cambios y tú apruebas", () => void s.viva("pedir")),
    item("Ideas: siguiente acorde", "Según lo que llevas escrito y los géneros que elijas", () => void s.ideas("sigue")),
    item("¿Por qué suena así?", `Explica el acorde del compás ${ed.cursor.b + 1}`, () => void s.ideas("porque")),
    item("Cambiar de tono", "Tres caminos para modular, que se escuchan", () => void s.ideas("modula")),
    item("Revisor de choques", "Notas que pelean con el acorde, cruces y pasajes incómodos, con arreglo", () => void s.ideas("revisa")),
    item("Desarrollar tu motivo", "Espejo, secuencia, estirado, adornado: tu idea, sin salir del tono", () => void s.desarrollar("motivo")),
    item("Continuar la frase", "Tres finales: pregunta, respuesta y sorpresa", () => void s.desarrollar("seguir")),
    item("Copiar el groove", "Los acentos, el swing y el ritmo de otra pista o de una grabación", () => void s.desarrollar("groove")),
    item("Arreglar para grupo", "Cuerdas, metales, maderas, coro, mariachi o trío", () => void s.arreglar("grupo")),
    item("Adaptar a otro instrumento", "Con tres niveles de dificultad", () => void s.arreglar("adaptar")),
    item("Tablero de arreglo", "Toca un cuadro y ese instrumento entra o calla en esa sección; mapa de densidad", () => void s.arreglar("densidad")),
    item("Radar de tensión", "Dibuja la curva que quieres y te digo cómo llegar", () => void s.arreglar("tension")),
    item("Arcos, aire y articulación", "Hacia dónde va el arco, dónde respirar y qué ligar", () => void s.arreglar("articular")),
    item("Transiciones", "Redoble, corte, subida o bajo que camina entre secciones", () => void s.arreglar("transicion")),
    item("Versiones de un pasaje", "Dos coros vivos a la vez: oye A contra B y elige", () => void s.arreglar("versiones")),
    item("Mostrar en Tocar en vivo", ed.sel ? "Los compases seleccionados, en la hoja de esta canción" : `El compás ${ed.cursor.b + 1}, en la hoja de esta canción`, close(() => void s.mostrarEnVivo())),
    item("Taller armónico", "Mapa de acordes y tu progresión en bloques", () => void s.compose("taller")),
    item("Letrista", "Sílabas, rimas y la letra contra la melodía", () => void s.compose("letra")),
    item("Ensayar la letra", "La letra avanza con la melodía, te grabas y ves qué sílaba no cae", () => void s.crear("ensayo")),
    item("Banco de versos", "Versos sueltos con su medida y su rima, listos para usar", () => void s.crear("versos")),
    item("Ritmos: dibuja el tuyo", "Batería, bajo y rasgueo en cuadrícula; son jarocho, huapango, zapateado y tamborileros", () => void s.crear("ritmos")),
    item("Banda virtual", "Batería, bajo, acompañamiento y percusionista que siguen tus acordes", () => void s.bandSheet()),
    item("Banda que te sigue", "Acelera, frena y te espera mientras tocas", () => void s.viva("seguir")),
    item("Guía de clave", "¿Va en 3-2 o en 2-3? Y qué frases la cruzan", () => void s.percusion("clave")),
    item("Segunda voz", ed.sel ? "Terceras, sextas o contracanto para la selección" : `Terceras, sextas o contracanto para «${ed.track.name}»`, () => void s.secondVoice()),
  ];
  items["Capturar"] = [
    item("Estudio de grabación", "Ve el espectro de tu toma y cambia las condiciones hasta que quede bien", () => void s.estudio()),
    item("Entrada de sonido", "Micrófono, instrumento directo, interfaz USB o mezcladora", () => void s.entrada()),
    item("Tomas: la mejor de cada compás", "Grabas varias sobre la canción, eliges por compás y quedan unidas", () => void s.grabar("tomas")),
    item("Tu afinación en la partitura", "Una línea sobre las notas: arriba, abajo o tarde, mientras tocas", () => void s.grabar("afinacion")),
    item("Revisar mi toma", "De duda en duda: oyes la toma, lo escrito, y confirmas o corriges", () => void s.grabar("revisar")),
    item("Cuaderno de ideas", "Graba una idea: se guarda con su tonalidad, tempo y notas", () => void s.compose("cuaderno")),
    item("Escribir tocando", `Toca o canta y queda escrito desde el compás ${ed.cursor.b + 1}: melodía, acordes, bajo, ritmo o cifrado`, () => void s.compose("hum")),
      item("Boca y palmas a batería", "Bum, tss, ka: queda escrito como bombo, hi-hat y caja", () => { s.c.prefs["cap:modo"] = "toma"; s.c.prefs["cap:que"] = "percu"; void s.compose("hum"); }),
      item("Enséñale tu percusión", "Toca ocho veces cada golpe y la app reconoce tu instrumento", () => void s.percusion("golpes")),
      item("Capas en bucle", "Graba vueltas de 2, 4 u 8 compases; cada una queda en su pista", () => { s.c.prefs["cap:modo"] = "capas"; void s.compose("hum"); }),
      item("Lo que acabo de tocar", "Con la escucha encendida, recupera hasta el último minuto", () => { s.c.prefs["cap:modo"] = "escucha"; void s.compose("hum"); }),
      item("Marcar el ritmo", ed.sel ? "Con el dedo o tocando, a las notas seleccionadas" : "Con el dedo o tocando, a las notas del compás del cursor", () => void s.ritmo()),
      item("Corregir tocando", ed.sel ? "Vuelve a tocar los compases seleccionados" : "Vuelve a tocar el compás del cursor", () => { if (!ed.sel) ed.selectBars(); s.close(); void s.compose("hum"); }),
  ];
  items["Practicar"] = [
    item("Dos instrumentos juntos", "Dos pistas en 3D al mismo tiempo", () => void s.escena("dos")),
    item("Escena de la banda", "Todos en un escenario; se enciende el que toca", () => void s.escena("banda")),
    item("Enlace de práctica", "Comparte este pasaje, su velocidad y el ángulo del instrumento", () => void s.c.practiceLink()),
    item("Práctica del día", "Rutina de 5, 15 o 30 minutos con tus pasajes flojos, ritmo y oído", () => void s.diario("rutina")),
    item("Tu avance", "Minutos, velocidad lograda y pasajes dominados, semana por semana", () => void s.diario("avance")),
    item("Retos de 3 minutos", "Juegos cortos de oído, ritmo y diapasón con tus canciones", () => void s.diario("retos")),
    item("Practicar con la grabación", "Calla tu instrumento en el audio original y tócalo tú, más lento si quieres", () => void s.grabar("practica")),
    item("Afinador", "Con el micrófono, cuerda por cuerda", close(() => void import("../modules/aprende/tuner").then(({ openTuner }) => openTuner({ latin: s.c.prefs.names === "es", toast: s.c.toast, nav: true })))),
    item("Metrónomo y entrenador", `Compases mixtos, polirritmos y tempo que sube solo · ${keyLabel(keymap.key("app.metro"))}`, () => void s.practice("metro")),
    item("Pasajes difíciles", `Marca, anota y repasa en bucle · ${keyLabel(keymap.key("app.passages"))}`, () => void s.practice("passages")),
    item("Tu mapa de ritmo", "En qué partes del tiempo te adelantas o te atrasas, según tus tomas y lecciones", () => void s.practice("mapa")),
    item("Tu rango, tu tono y tu cejilla", "Mide tu voz y busca el tono cómodo", () => void s.practice("vocal")),
    item("Aprender: instrumento en 3D", "Con mapa de escalas para improvisar", close(() => s.c.learn())),
    item("Instrumentos en 3D", "Todos los modelos: míralos, óyelos, tócalos y toma una lección", close(() => s.c.gallery())),
    item("Grábate encima", `Toca sobre la canción y mira compás por compás cómo vas (desde el compás ${ed.cursor.b + 1})`, () => void s.train("toma")),
    item("Oído", "Intervalos, acordes, progresiones y dictados con tus canciones", () => void s.train("oido")),
  ];
  items["Análisis"] = [
    item("Transcribir audio", "Canción, pista o grabación → pistas con tablatura", () => void s.transcribe()),
    item("Analizar esta canción", "Tonalidad, acordes, estructura y contrapunto", () => void s.analysis()),
    item("Último análisis", analysisOf(ed.score) ? "Guardado con la canción" : "Todavía no hay", () => void s.lastAnalysis()),
  ];
  return items;
}

/** Los módulos y sus grupos (las claves de `menuItems`). Cada función vive en un solo lugar. */
const MODULES: { id: string; icon: string; name: string; sub: string; groups: [string, string][] }[] = [
  { id: "Archivo", icon: "▤", name: "Archivo", sub: "Guardar, biblioteca, importar y exportar", groups: [["", "Archivo"]] },
  { id: "Ideas", icon: "✦", name: "Ideas", sub: "Grabar, armonizar, letra, banda y segunda voz", groups: [["Capturar", "Capturar"], ["Crear", "Crear"]] },
  { id: "Editar", icon: "✎", name: "Editar", sub: "Notas, duraciones, copiar y herramientas de escritura", groups: [["Editar", "Editar"], ["Nota", "Nota"], ["Herramientas de escritura", "Herramientas"]] },
  { id: "Estructura", icon: "§", name: "Estructura", sub: "Compases, repeticiones y secciones", groups: [["Compás", "Compás"], ["Secciones", "Sección"]] },
  { id: "Pistas", icon: "≡", name: "Pistas", sub: "Agregar, propiedades y vista", groups: [["", "Pista"]] },
  { id: "Sonido", icon: "♫", name: "Sonido y estudio", sub: "Tempo, efectos, masterizado, bancos", groups: [["", "Sonido"]] },
  { id: "Practicar", icon: "◷", name: "Practicar", sub: "Metrónomo, pasajes, grábate encima, oído y escalas", groups: [["", "Practicar"]] },
  { id: "Análisis", icon: "◉", name: "Análisis y transcripción", sub: "Audio a pistas, armonía, forma y contrapunto", groups: [["", "Análisis"]] },
  { id: "Dúo", icon: "⇄", name: "Colaborar", sub: "Dúo en vivo, comentarios y propuestas", groups: [["", "Dúo"]] },
  { id: "Vista", icon: "⚙", name: "Vista y ayuda", sub: "Preferencias, atajos y avisos", groups: [["Vista", "Vista"], ["Ayuda", "Ayuda"]] },
];

export function menuSheet(s: Sheets, section = "") {
  const body = s.panel("MusicFees", "full");
  const items = menuItems(s);
  // Compatibilidad: abrir por el nombre de un grupo antiguo lleva a su módulo.
  const mod = MODULES.find((m) => m.id === section || m.groups.some(([, k]) => k === section));
  if (!mod) {
    body.append(h("div", { class: "modgrid" }, MODULES.map((m) => h("button", { class: `modcard${m.id === "Análisis" ? " accent" : ""}`, onclick: () => s.menu(m.id) },
      h("span", { class: "mi", "aria-hidden": "true" }, m.icon), h("span", null, h("b", null, m.name), h("small", null, m.sub))))));
    body.append(h("p", { class: "note center" }, "Toca un módulo, o busca cualquier función con la lupa (Ctrl + K)."));
    return;
  }
  body.append(h("nav", { class: "modnav", "aria-label": "Módulos" },
    h("button", { class: "back", onclick: () => s.menu(), "aria-label": "Todos los módulos" }, "‹ Módulos"),
    ...MODULES.map((m) => h("button", { "aria-pressed": m === mod, onclick: () => s.menu(m.id), title: m.name }, h("span", { "aria-hidden": "true" }, m.icon), " ", m.name.split(" ")[0]))));
  for (const [title, key] of mod.groups) {
    const list = items[key] ?? [];
    body.append(h("div", { class: "sec" }, title ? h("h3", null, title) : null, h("div", { class: "menu-grid" }, list)));
  }
}

// ---------------------------------------------------------------- buscador de comandos
interface Cmd { id: string; name: string; sub: string; group: string; run: () => void }

/** Lo que se entiende al escribirlo, sin buscarlo en el menú: «7/8», «120 bpm», «compás 12», «Dm7b5». */
function typed(s: Sheets, q: string): Cmd[] {
  const { ed } = s.c, out: Cmd[] = [], here = `Desde el compás ${ed.cursor.b + 1}`;
  const add = (name: string, sub: string, run: () => void) => out.push({ id: "", name, sub, group: "Escribiste", run });
  let m = q.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
  if (m && +m[1] >= 1 && +m[1] <= 32 && [1, 2, 4, 8, 16, 32].includes(+m[2])) { const ts = `${+m[1]}/${+m[2]}`; add(`Cambiar el compás a ${ts}`, here, () => { s.close(); ed.barProp("ts", ts); }); }
  m = q.match(/^(?:tempo\s*)?(\d{2,3})(\s*bpm)?$/i);
  if (m && +m[1] >= 20 && +m[1] <= 400) { const v = +m[1]; add(`Tempo a ${v} bpm`, here, () => { s.close(); ed.setTempo(v, "from"); s.c.toast(`♩ = ${v} desde el compás ${ed.cursor.b + 1}.`); }); }
  m = q.match(/^(?:compas|ir a|ir al compas)?\s*(\d{1,3})$/);
  if (m && +m[1] >= 1 && +m[1] <= ed.score.masterBars.length) { const b = +m[1] - 1; add(`Ir al compás ${b + 1}`, `De ${ed.score.masterBars.length}`, () => { s.close(); ed.setCursor({ b, i: 0 }); }); }
  return out;
}
/** Todo lo que se puede buscar: el menú completo más las pistas, las secciones y los instrumentos. */
function allCommands(s: Sheets): Cmd[] {
  const { ed } = s.c, items = menuItems(s), out: Cmd[] = [];
  for (const m of MODULES) for (const [t, k] of m.groups) for (const b of items[k] ?? []) {
    const name = b.firstChild?.textContent ?? "";
    out.push({ id: `${k}:${name}`, name, sub: b.querySelector("small")?.textContent ?? "", group: t && t !== m.name ? `${m.name} › ${t}` : m.name, run: () => b.click() });
  }
  ed.score.tracks.forEach((t, i) => out.push({ id: "", name: `Pista ${i + 1}: ${t.name}`, sub: "Ir a esta pista", group: "Pistas", run: () => { s.close(); ed.selectTrack(i); } }));
  ed.score.masterBars.forEach((mb, b) => { const n = mb.section?.text || mb.section?.marker; if (n) out.push({ id: "", name: `Sección ${n}`, sub: `Ir al compás ${b + 1}`, group: "Secciones", run: () => { s.close(); ed.setCursor({ b, i: 0 }); } }); });
  for (const p of PRESETS) out.push({ id: `preset:${p.id}`, name: `Agregar ${p.name}`, sub: "Pista nueva", group: p.group, run: () => { s.close(); ed.commit([{ k: "trackAdd", preset: p.id, name: p.name }]); s.c.toast(`Pista «${p.name}» agregada. Deshacer la quita.`); } });
  return out;
}
export function commandSheet(s: Sheets) {
  const P = s.c.prefs as Record<string, unknown>;
  const all = allCommands(s);
  const recent = () => ((P["cmd:recent"] as string[]) ?? []).map((id) => all.find((c) => c.id === id)).filter((c): c is Cmd => !!c);
  const input = h("input", { type: "search", id: "cmd-q", autocomplete: "off", placeholder: "metrónomo, 7/8, 120 bpm, Dm7b5", role: "combobox", "aria-controls": "cmd-list", "aria-expanded": "true" }) as HTMLInputElement;
  const list = h("div", { class: "cmdlist", id: "cmd-list", role: "listbox", "aria-label": "Resultados" });
  let shown: Cmd[] = [], at = 0;
  const run = (c: Cmd) => {
    if (c.id) { P["cmd:recent"] = [c.id, ...((P["cmd:recent"] as string[]) ?? []).filter((x) => x !== c.id)].slice(0, 8); s.c.savePrefs(); }
    c.run();
  };
  const mark = () => { [...list.querySelectorAll("button")].forEach((b, i) => { b.setAttribute("aria-selected", String(i === at)); b.id = `cmd-${i}`; }); input.setAttribute("aria-activedescendant", shown.length ? `cmd-${at}` : ""); list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); };
  const draw = () => {
    const q = input.value.trim(); at = 0;
    if (!q) {
      const r = recent(), base = ["Capturar:Escribir tocando", "Crear:Taller armónico", "Practicar:Metrónomo y entrenador", "Archivo:Exportar", "Pista:Agregar pista"].map((id) => all.find((c) => c.id === id)).filter((c): c is Cmd => !!c && !r.includes(c));
      shown = [...r, ...base].slice(0, 9);
    } else {
      const chord = isChordName(q[0].toUpperCase() + q.slice(1)); // «Grabar» o «Diario» empiezan con nota, pero no son acordes
      shown = [...typed(s, plain(q)), ...rank(all, q).slice(0, 30).map((i) => all[i])];
      if (chord) {
        const c: Cmd = { id: "", name: `Acorde ${q[0].toUpperCase()}${q.slice(1)}`, sub: "Ver sus formas y escribirlo", group: "Escribiste", run: () => void s.chords(9, 1, q[0].toUpperCase() + q.slice(1)) };
        // «A», «Mi» o «Re» también son palabras: el acorde va primero solo si trae algo más que la raíz.
        if (q.length > 1 && /[\dmb#+°ø]/i.test(q.slice(1)) && !shown.length) shown.unshift(c); else shown.push(c);
      }
    }
    // Una frase completa («haz el coro más triste») se entiende como un pedido.
    if (q.split(/\s+/).length > 1) shown[/^(haz|hazlo|hazla|que|quita|agrega|ponle|sube|baja|repite|calla|mas|menos)\b/.test(plain(q)) ? "unshift" : "push"]({ id: "", name: `Pídelo: «${q}»`, sub: "Te propongo cambios y tú apruebas", group: "Escribiste", run: () => void s.viva("pedir", q) });
    list.replaceChildren(...(shown.length ? shown.map((c, i) => h("button", { role: "option", tabindex: -1, onclick: () => run(c), onpointermove: () => { if (at !== i) { at = i; mark(); } } }, h("span", null, h("b", null, c.name), c.sub ? h("small", null, c.sub) : null), h("small", { class: "grp" }, c.group)))
      : [h("p", { class: "note" }, `No encontré «${q}». Prueba con otra palabra, un compás (7/8), un tempo (120 bpm) o un acorde (Am7).`)]));
    mark();
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    // Al ejecutar se cierra la ventana: sin esto, el mismo Enter le llegaría a la partitura.
    if (e.key === "Enter") e.stopPropagation();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (shown.length) { at = (at + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; mark(); } }
    else if (e.key === "Enter" && shown[at]) { e.preventDefault(); run(shown[at]); }
  });
  draw();
  s.panel("Buscar una función", "full", h("label", { class: "field libfield", for: "cmd-q" }, h("span", null, "¿Qué quieres hacer?"), input), list);
  input.focus();
}
