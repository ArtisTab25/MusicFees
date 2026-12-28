// Ayuda dentro de cada ventana (función 127): tres renglones y un ejemplo, sin salir de lo que se hace.
import { h } from "./dom";
/** Por el título de la ventana. Qué se hace, en orden, y un ejemplo con música. */
const A: Record<string, [string[], string]> = {
  "Nueva canción": [["Escribe el título y elige una forma: ya trae sus secciones y compases.", "O deja «Libre» y elige cuántos compases quieres.", "Todo se puede cambiar después."], "La forma «Corrido»: intro, versos, instrumental y final."],
  "Biblioteca": [["Toca una canción para abrirla.", "Mantenla presionada para copiarla, moverla de carpeta o mandarla a la papelera.", "Arriba se busca por título, carpeta o etiqueta."], "Busca «vals» para ver solo las que etiquetaste así."],
  "Importar archivo": [["Elige un archivo de Guitar Pro, MusicXML o una tablatura en PDF.", "Se abre como canción nueva; la que tenías se queda en tu biblioteca."], "Un .gp5 que te pasaron se abre con sus pistas y afinaciones."],
  "Exportar": [["Elige el formato: PDF para imprimir, MP3 para mandar, Guitar Pro para abrirla en otro programa.", "Si solo quieres una parte, selecciona los compases antes."], "El PDF de solo el bajo, para dárselo a quien lo toca."],
  "Leer hoja o tablatura": [["Elige capturas, fotos, un PDF o pega el texto.", "Revisa lo marcado en ámbar: es lo que se leyó con duda.", "Al terminar queda como composición, ligada a su hoja en vivo."], "Una captura con acordes sobre la letra: salen los acordes en su compás."],
  "Transcribir audio": [["Elige el audio y qué quieres sacar.", "Deja la pantalla abierta mientras trabaja: una canción completa tarda varios minutos.", "Lo que sale es un borrador: revísalo contra el audio."], "Un requinto solo sale mucho mejor que una mezcla completa."],
  "Respaldo": [["«Descargar respaldo» guarda todo en un .zip.", "«Copia fuera de la app» lo hace sola en Drive o donde elijas.", "Restaurar no borra nada: se queda lo más reciente."], "Antes de cambiar de teléfono, descarga uno y ábrelo en el nuevo."],
  "Compartir con tu dúo": [["Crea un enlace: con el de editar escriben los dos; con el de ver, solo mira y escucha.", "Cada enlace se puede quitar cuando quieras.", "Si a alguien se le va la señal, al volver se junta lo de los dos."], "Tú escribes la guitarra y tu dúo el bajo, al mismo tiempo."],
  "Versiones": [["La app guarda una cada tanto; «Guardar versión» guarda la de ahora con nombre.", "«Comparar» te enseña qué compases cambiaron.", "Puedes traer solo los compases que marques."], "Guarda «antes de cambiar el coro» y prueba sin miedo."],
  "Tempo": [["Escribe el tempo o márcalo con el dedo.", "Un cambio vale desde el compás donde está el cursor."], "Empieza a 70 y desde el coro ponlo a 92."],
  "Cambiar métrica": [["Selecciona los compases, o deja el cursor en uno.", "Toca el compás nuevo: las notas se reacomodan solas.", "En los irregulares eliges también cómo se agrupan."], "7/8 agrupado 2+2+3: el clic marca así los acentos."],
  "Secciones": [["Ponle nombre a cada parte de la canción.", "Luego puedes moverlas, copiarlas o ir directo a ellas."], "Intro, estrofa, coro, puente, coro."],
  "Pistas": [["Toca una pista para escribir en ella.", "M la calla y S deja sola a esa pista.", "«Agregar» trae todos los instrumentos."], "Calla tu guitarra y toca encima de lo demás."],
  "Acordes": [["Escribe el acorde o elige uno de los que van con tu canción.", "Se pone en el tiempo donde está el cursor, con su diagrama."], "«Am7/G» o «Lam7/Sol»: se entiende de las dos formas."],
  "Metrónomo y entrenador": [["Pon el compás y el tempo, y toca «Empezar».", "Con el entrenador, el tempo sube solo.", "Con el micrófono te dice si vas adelantado o atrasado."], "Empieza en 70 y deja que suba hasta 100."],
  "Pasajes difíciles": [["Pon el cursor en el compás que no sale y toca «Marcar».", "«Repasar» lo repite lento; «En pasos» lo parte en pedazos y los va uniendo.", "Cada vez que digas «Me salió» sube un poco la velocidad."], "Los compases 12 y 13 del solo, primero al 60 %."],
  "Tu mapa de ritmo": [["Se llena solo con «Grábate encima» y las lecciones «Con ritmo».", "El punto dice si caes antes o después; la franja, cuánto te mueves."], "Si en la «y» sales 30 ms antes, practica el contratiempo lento."],
  "Grábate encima": [["Ponte audífonos y elige cuántos compases.", "Suena la canción y tú tocas o cantas encima.", "Compás por compás ves qué falló y si vas a tiempo."], "Ocho compases del bajo, y lo flojo se manda a «Pasajes difíciles»."],
  "Practicar con la grabación": [["Elige el audio original: la app separa los instrumentos.", "Baja el tuyo a cero y tócalo tú.", "Si va muy rápido, baja la velocidad: el tono no cambia."], "Calla el bajo de la grabación y toca tú esa parte."],
  "Oído": [["Arriba eliges qué entrenar.", "Escucha y toca tu respuesta; algunas se contestan en el instrumento.", "Con canciones abiertas, salen preguntas de tu propia música."], "¿Es una tercera mayor o una menor?"],
  "Tu rango, tu tono y tu cejilla": [["«Medir cantando» oye tu nota más grave y la más aguda; también puedes elegirlas.", "Elige la pista de la melodía.", "Te dice qué tonos te quedan mejor y qué cejilla usar."], "Tres notas te quedan muy altas: baja dos semitonos."],
  "Práctica del día": [["Elige 5, 15 o 30 minutos.", "Sigue los pasos en orden: salen de lo que te falla."], "Quince minutos: ritmo, dos pasajes flojos y oído."],
  "Escribir tocando": [["Elige qué vas a tocar: melodía, acordes, bajo, ritmo o cifrado.", "Graba con el clic en los audífonos.", "Revisa lo que salió antes de pasarlo a la canción."], "Tararea la melodía y queda escrita desde el compás del cursor."],
  "Cuaderno de ideas": [["Toca «Grabar idea» y canta, silba o toca.", "Se guarda en este aparato con su tono y su tempo.", "Ponle etiquetas para encontrarla después."], "Un riff de diez segundos que no quieres olvidar."],
  "Letrista": [["Escribe la letra por versos: cuenta las sílabas y marca la rima.", "Busca rimas de cada palabra.", "Al terminar, la letra se pone bajo las notas."], "Octosílabos con rima en los pares, como en un son."],
  "Taller armónico": [["Toca un acorde del mapa para oírlo.", "Arrástralo o agrégalo a tu progresión.", "O empieza con una conocida y cámbiala."], "I – V – vi – IV en Do: C, G, Am, F."],
  "Ideas": [["«Sigue» propone el acorde que viene, según lo que llevas escrito.", "«Oír» lo toca y «Escribir» lo pone en la canción.", "Las otras pestañas cambian, explican, modulan o revisan."], "Después de C y Am te propone Dm7, y te dice por qué."],
  "Pídelo con palabras": [["Escribe qué quieres cambiar y en qué parte.", "Toca «Ver cambios»: nada se escribe hasta que lo apruebas."], "«Quita la batería en el verso»."],
  "Pedalera": [["Activa el motor de estudio: con él suenan los pedales.", "Enciende un pedal y mueve sus perillas para oír el cambio."], "Compresor, luego distorsión, luego eco."],
  "Masterizado": [["Activa el motor de estudio.", "Es lo último: se aplica a la mezcla completa, no a una pista."], "Al final, cuando ya no vas a mover volúmenes."],
  "Banco de sonidos": [["El ligero carga en segundos; el grande suena más real y se descarga una vez.", "Cambiarlo no cambia tus canciones."], "En un teléfono con poco espacio, quédate con el ligero."],
  "Latencia del audio": [["Ponte los audífonos o la bocina que usas al tocar.", "Suenan 16 clics: toca el botón justo cuando oigas cada uno.", "Si cambias de audífonos, mídela otra vez."], "Con Bluetooth suele salir alta; con cable, baja."],
  "Entrada de sonido": [["Elige cómo conectas, la entrada y el canal.", "Toca algo: abajo sale la nota que oye.", "Si dice «Saturado», baja el volumen o aléjate."], "Una interfaz USB con la guitarra en el canal 1."],
  "Estudio de grabación": [["Graba una toma: abajo se ve lo grave y arriba lo agudo.", "Las notas que oye salen encuadradas.", "Cambia las condiciones: la toma no se modifica."], "Con «Cuarto con ruido» deja de inventar notas."],
  "Buscar en toda la biblioteca": [["Escribe un título, una palabra de la letra o un acorde.", "Toca un resultado para ir a ese compás."], "«Fa#m» encuentra las canciones que usan ese acorde."],
  "Buscar tarareando": [["Tararea unos segundos la melodía que buscas.", "Sale la lista de tus canciones, de la más parecida a la menos."], "Cinco notas del coro casi siempre bastan."],
  "Papelera": [["Lo borrado se queda aquí 30 días.", "Toca «Restaurar» y vuelve a tu biblioteca."], "Borraste un borrador ayer y sí tenía una buena idea."],
  "Historial de cambios": [["Cada renglón es algo que hiciste.", "Toca uno para ver cómo estaba; tú decides si regresas."], "Antes de haber borrado los compases 8 a 12."],
  "Buscar y reemplazar": [["Elige qué buscar: acordes, trastes, notas, efectos o textos.", "Revisa lo que encontró y cámbialo uno por uno o todo."], "Cambia todos los «G» por «G7»."],
  "Técnica en la selección": [["Selecciona unos compases antes de abrirla.", "Toca una técnica y se pone en todas esas notas."], "Palm mute en los cuatro compases del verso."],
  "Ritmo": [["Se aplica a la selección, o a toda la pista si no hay.", "Cuantizar endereza; swing y humanizar le quitan lo rígido."], "Tocaste las corcheas chuecas: cuantiza a corcheas."],
  "Clip de video": [["Elige la parte, el instrumento y el formato.", "Toca «Hacer el clip» y espera a que termine."], "Vertical, con el solo, para mandarlo por mensaje."],
  "Comentarios": [["Pon el cursor en un compás y escribe la nota.", "Tu dúo la ve ahí mismo y puede contestar."], "«Aquí entra más suave»."],
  "Patrones de rasgueo": [["Los compases necesitan un acorde escrito.", "Elige dónde aplicarlo: compás, sección o pista.", "Toca un patrón, o dibuja el tuyo abajo."], "D · D U · U D U: abajo, abajo, arriba, arriba, abajo, arriba."],
  "Letra": [["Escribe la letra: cada sílaba cae bajo una nota de esta pista.", "Pon «-» al final de una sílaba que continúa.", "Un «_» deja una nota sin sílaba."], "«can- ta- re- mos» ocupa cuatro notas."],
  "Mezcla en un cuarto": [["Arrastra cada instrumento a su lugar.", "A los lados cambia el balance; al fondo suena más lejos."], "La batería atrás y las guitarras a cada lado."],
  "Cambios dibujados": [["Elige pista y qué cambia: volumen, balance o efectos.", "Dibuja la línea con el dedo, compás por compás."], "El sintetizador entra poco a poco en la intro."],
  "Ensayar la letra": [["Ponte audífonos y toca «Grabarme»: la letra avanza con la canción.", "Al terminar ves qué sílabas cayeron antes o tarde.", "No juzga la afinación; para eso está «Tu afinación»."], "«Me» cayó 80 ms tarde en el compás 5."],
  "Banco de versos": [["Escribe un verso y guárdalo, aunque no tenga canción.", "Cuando escribas una letra, el Letrista te ofrece los que caben."], "Una línea que se te ocurrió en el camino."],
  "Ritmos": [["Toca «Oír» y di si suena bien.", "Con «Corregir» lo cambias golpe por golpe.", "«Usar en la Banda» lo toca con tus acordes."], "El zapateado, con el acento donde tú lo tocas."],
  "Banda que te sigue": [["Ponte audífonos o usa cable: si el micrófono oye a la banda, se confunde.", "Toca tu parte de la canción desde el compás del cursor.", "Si te callas te espera, y si te apuras te alcanza."], "Tú la guitarra que ya escribiste, y ella bajo y batería."],
  "Guía de clave": [["Necesita al menos dos compases de 4/4 con notas.", "En latón se ve la clave; los puntos son tus ataques.", "Puedes escribirla en una pista para tocar con ella."], "Tu montuno va con la 2-3 y no con la 3-2."],
  "Tomas": [["Ponte audífonos y graba el pasaje dos veces o más.", "De cada compás toca la toma que más te guste."], "La primera mitad de la toma 2 y el final de la 4."],
  "Tu afinación": [["Canta o toca encima de la partitura.", "Cada nota se pinta según qué tan alta o baja salió."], "La nota larga del coro queda 20 cents abajo."],
  "Revisar mi toma": [["Elige una toma guardada de esta canción.", "Se compara nota por nota con lo escrito."], "Tocaste bien todo menos el compás 6."],
  "Enséñale tu percusión": [["Ponle nombre a tu instrumento y a cada golpe.", "Elige cómo suena y graba ese golpe.", "Después, «Escribir tocando» reconoce los tuyos."], "«Palma» suena como caja, y «pecho», como bombo."],
  "Tu avance": [["Se llena solo cuando practicas en la app.", "Toca una semana para ver el detalle."], "Un pasaje queda dominado con tres vueltas limpias a su velocidad."],
  "Retos de 3 minutos": [["Elige un reto: dura tres minutos.", "Mientras más seguidos aciertes, más puntos."], "«¿Dónde está?»: encuentra la nota en el diapasón."],
  "Arreglar": [["Arriba eliges qué hacer: grupo, adaptar, tablero, tensión, aire o transiciones.", "Oye la propuesta antes de escribirla."], "Un redoble antes de cada coro, en «Transiciones»."],
  "Desarrollar": [["Arriba eliges: tu motivo, continuar la frase o copiar el groove.", "Oye la propuesta antes de escribirla."], "El motivo de dos compases, ahora como respuesta."],
  "Banda virtual": [["La canción necesita acordes escritos.", "Elige el estilo, las partes y la clave.", "«Agregar la banda» la deja escrita en pistas nuevas."], "Cumbia con güiro y congas para probar una letra."],
};
const D: [RegExp, [string[], string]][] = [
  [/^Letra · /, A["Letra"]],
  [/^Aprender: /, [["Con «Paso a paso» ves una nota, la repites y cada cuatro la tocas de memoria.", "Con «Con ritmo» hay un clic y te dice si vas antes o después.", "Puedes tocar el modelo, tu instrumento MIDI o usar el micrófono."], "El Himno a la alegría a 60 por minuto, y cuando salga parejo, a 80."]],
];
export const ayudaDe = (title: string) => A[title] ?? D.find(([r]) => r.test(title))?.[1] ?? null;
export const conAyuda = () => Object.keys(A);
/** El botón «?» y su recuadro. null si esa ventana no tiene ayuda escrita. */
export function ayuda(title: string): { btn: HTMLButtonElement; box: HTMLElement } | null {
  const a = ayudaDe(title); if (!a) return null; const id = `ay-${title.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase()}`;
  const box = h("div", { class: "ayuda", id, role: "region", "aria-label": `Ayuda: ${title}`, hidden: true, tabindex: "-1" }, h("ol", null, ...a[0].map((t) => h("li", null, t))), h("p", null, h("b", null, "Por ejemplo: "), a[1]));
  const btn = h("button", { class: "ibtn ay-btn", "aria-label": `Ayuda de ${title}`, "aria-expanded": "false", "aria-controls": id, title: "Cómo se usa", onclick: () => { box.hidden = !box.hidden; btn.setAttribute("aria-expanded", String(!box.hidden)); if (!box.isConnected) btn.closest(".card, dialog")?.querySelector(".body, .dlg-head ~ *")?.before(box); if (!box.hidden) { box.scrollIntoView({ block: "nearest" }); box.focus({ preventScroll: true }); } } }, "?") as HTMLButtonElement; return { btn, box };
}
