# MusicFees

Tablaturas y partituras multipista, al estilo Guitar Pro, pensadas para el teléfono, con sonido real y edición en dúo en vivo.

**Versión 4.15.0** · web (funciona en el navegador del teléfono y se puede instalar como app).

## Qué hace

- **Partitura y tablatura profesional** con [alphaTab](https://alphatab.net): duraciones de redonda a semifusa, puntillos, tresillos, ligaduras, repeticiones, casillas, secciones, cambios de compás, tempo y armadura.
- **Multipista**: 80 instrumentos y kits (guitarras, bajos, requinto, bajo sexto, vihuela, guitarrón, teclados, cuerdas, vientos, sintes, batería estándar, de jazz, electrónica, TR-808 y percusión latina), con afinaciones y capo.
- **22 plantillas por estilo**: classic rock, hard rock, post punk, grunge, shoegaze, indie, math rock, jazz, bossa nova, funk, disco, pop de los 80, pop actual, house, techno, hip hop, bolero, corrido clásico, corrido tumbado, mariachi, oldies y barroco.
- **Sonido**: dos bancos a elegir en menú → Sonido → Banco de sonidos: **MuseScore General** (38 MB, el predeterminado, mucho más realista) y **GeneralUser GS** (8 MB, ligero). Mezclador por pista (volumen, paneo, silencio y solo), metrónomo, cuenta inicial, bucle y velocidad.
- **Teclado propio en pantalla** (predeterminado en el celular): trastes 0–9, avanzar, retroceder, siguiente compás, borrar, silencio, deshacer y duraciones. También se puede escribir con el teclado del teléfono o con uno físico; ver la tabla de atajos abajo.
- **Paletas tipo Guitar Pro** sobre el teclado: compás, nota y dinámica, efectos y texto.
- **Selección, copiar, cortar, pegar y transponer**: tiempos sueltos o compases completos, también de guitarra a piano o entre canciones (las notas conservan su altura real y se reacomodan en las cuerdas del destino). Transponer ±½ tono u octava en la selección o en toda la pista.
- **Biblioteca de acordes** con posiciones calculadas para guitarra y voicings para teclados.
- **Letra** bajo las notas, por sílabas.
- **Exportar**: Guitar Pro (.gp), MIDI, PDF, MP3 y WAV (mezcla completa o un archivo por pista).
- **Importar**: Guitar Pro 3 a 8 (.gp3, .gp4, .gp5, .gpx, .gp) y MusicXML.
- **Dúo en vivo**: comparte un enlace y edita la misma hoja al mismo tiempo. Se ve el cursor de la otra persona y sus cambios aparecen al instante.

## Cuentas y biblioteca (0.4)

1. En Supabase → SQL Editor, ejecuta una vez `supabase/migrations/002_cuentas.sql` (después de 001).
2. Abre la app: la primera vez pide **crear la cuenta de administrador**.
3. Menú → Archivo → Biblioteca → **Usuarios**: crea las cuentas (por ejemplo `USUARIO 1` / `12345`). Desde ahí también se cambian contraseñas y se borran cuentas.
4. Cada cuenta ve sus canciones en cualquier dispositivo. «Usar sin cuenta» guarda solo en el dispositivo. Los enlaces del dúo siguen funcionando sin cuenta.

Las cuentas son propias de MusicFees (usuario y contraseña, sin correo); las contraseñas se guardan con bcrypt y las tablas solo se tocan a través de funciones.

En el artefacto de Claude la biblioteca usa la cuenta de Claude de cada persona (no hay contraseñas).

## Tempo

El botón **♩ = …** de la barra de reproducción (siempre visible) abre el editor de tempo: «Desde aquí» (desde el tiempo del cursor), «Solo este compás» (después vuelve el anterior), «Tempo inicial», cambio gradual (accelerando o ritardando repartido tiempo por tiempo hasta el compás que digas), tap tempo y la lista de cambios de la canción. También está en la paleta de compás y en menú → Sonido → Tempo.

## Motor de estudio: efectos, pedales y masterizado

Menú → Sonido → Activar efectos (o Masterizado). Usa spessasynth (Apache-2.0) para sonar con salida separada por canal y **Tone.js** (MIT) para las cadenas:

- **Por pista** (Ajustes → Pista → Efectos): amplificador con distorsión y gabinete, EQ de 3 bandas, compresor, chorus, delay y reverb, con presets por género, más hasta **4 pedales** en serie: phaser, trémolo, auto-wah, filtro barrido, vibrato, delay ping-pong, octavador/pitch, ensanchador estéreo, auto-pan, saturación armónica y reverb de resorte.
- **Masterizado** (menú → Sonido → Masterizado): EQ, compresión «pegamento», ancho estéreo, volumen final, limitador y recorte suave con techo de −0.8 dB, con medidor de nivel y presets (natural, rock, cálido, brillante, acústico, radio).
- **Exportar MP3/WAV con efectos y masterizado**: cada pista se procesa por su cadena fuera de tiempo real y la mezcla pasa por el master. Tarda más que la exportación en seco.

- **Plugins de terceros (WAM 2.0)**: hasta 3 por pista (Ajustes → Pista → Efectos → Plugins). **Biblioteca de plugins** (Biblioteca → Plugins de efectos, o el botón junto a los plugins de la pista): 30 plugins probados en MusicFees, por categoría (distorsión y amplis, dinámica, modulación, filtros y EQ, delay, reverb, afinación), cada uno con su dirección pública para copiarla y usarla aquí o en cualquier anfitrión WAM 2.0, y un botón para agregarlo a la pista actual. Tres viven en el repositorio (burns-audio, MIT); los otros 27 se copian al compilar desde el paquete npm `wam-community` 0.4.9 (`scripts/wam.mjs`, que además corrige una carpeta que le falta al paquete). La APK no los trae: los carga del sitio publicado la primera vez (necesita internet). En el artefacto de Claude van 25 (sin DistoMachine ni Microverb, por el límite de archivos). Autores y licencias en `public/wam/NOTICE.txt`: varios son GPL (Guitarix, Kapitonov), revísalo si algún día la app se distribuye con licencia cerrada. También se puede cargar cualquier otro WAM 2.0 por URL (su servidor debe permitir CORS).
- **Metrónomo y cuenta inicial** funcionan con el motor de estudio, siguiendo los cambios de tempo y compás y las repeticiones. Al exportar, el metrónomo se suma limpio después del masterizado (no pasa por los efectos).

Todo se guarda con la canción.

## Versión 4.15.0

Lista para más gente.

- **Ayuda en cada ventana**: el botón «?» muestra qué hacer en dos o tres renglones y un ejemplo con música, sin salir de donde estás (`src/ui/ayuda.ts`).
- **Accesibilidad revisada en 90 funciones** con axe-core (WCAG 2.1 A y AA) a 320 px de ancho, que equivale a la letra al 400 %. Corregido: el botón «Más herramientas» quedaba fuera de la pantalla, controles cuyo nombre leído no era el escrito, un dibujo sin descripción, pestañas mal marcadas y ventanas largas que no se podían recorrer con el teclado. Es revisión automática: falta que la use alguien con lector de pantalla.
- **Avisar de una falla** (Ayuda): si algo truena, se anota en el aparato el mensaje, la ventana, la versión y el navegador. Nunca tu música, letra, nombre ni correo. Ves el texto completo y solo sale si tú lo mandas.
- **Paquete para Google Play**: el .aab se compila con `MF_TIENDA=1`, sin plugins GPL ni de licencia desconocida. La web y el APK siguen con todos. Ficha, permisos y pasos en `docs/TIENDA.md`.

## Versión 4.14.0

Nada se pierde.

- **Dúo que se recupera** (`src/collab/duo.ts`): antes, si se cortaba la señal, lo escrito sin conexión se perdía al volver. Ahora cada quien recuerda la última canción que los dos tenían igual y al volver se juntan por compases. Si los dos cambiaron el mismo compás, queda el mismo en ambos lados y lo otro se guarda en Archivo → Versiones. También vale si cierras la app sin señal, y una huella corrige mensajes perdidos.
- **Respaldo completo**: incluye las grabaciones de práctica con pistas separadas (se puede quitar la casilla si pesan) y lo que el lector aprendió de tu letra.
- **Copia fuera de la app** (Respaldo): eliges una vez un archivo en Drive, en otra nube o en una carpeta que se sincroniza, y se actualiza sola, como mucho una vez al día. En Android y en Chrome o Edge de computadora.

Probado con dos navegadores y una nube de prueba. Falta probarlo entre dos aparatos de verdad, y la copia en un teléfono.

## Versión 4.13.0

Percusión y manos.

- **Sonidos propios** de cajón, djembé, tambora y jarana (308 KB, `public/soundfont/propios.sf3`). Se suman al banco elegido y suenan igual en los dos motores, al exportar y en los modelos 3D. Los tres primeros son pistas nuevas con sus golpes por su nombre.
  - El cajón son grabaciones de un cajón flamenco. No encontré djembé, tambora ni jarana grabados con licencia libre: el djembé sale de darbuka y quinto afinados a su registro; la tambora, de tumba, tom y aro; la jarana, de guitarra española en órdenes dobles. Todo CC0; se arma con `scripts/sonidos/arma.py`.
- **Kits corregidos**: una batería nueva sonaba con la TR-808 aunque eligieras otro kit, porque alphaTab deja escrito el sonido 25. También se corrige en las canciones guardadas.
- **Manos que faltaban** en arpa (una a cada lado de las cuerdas), armónica y flauta de pan.
- **Otra digitación por nota**: si♭ con palanca en flauta, bis y una y una en saxofón, una y una y cromática en clarinete, fa de horquilla en oboe, los dos lados del corno. «Elegir la más cómoda» cambia solo los pasajes rápidos y se deshace de un toque.

## Versión 4.12.0

Tocar a tiempo.

- **Lecciones con ritmo**: en cualquier lección, «Con ritmo» da un compás de entrada y dice si vas adelantado, atrasado, parejo, disparejo, acelerando o frenando, nota por nota. Se toca en el modelo, por MIDI, por micrófono o marcando el ritmo con el dedo.
- **Tu mapa de ritmo** (Practicar): en qué partes del tiempo te adelantas o te atrasas, según tus tomas y lecciones. Se compara contigo mismo, así que el retraso del teléfono no cuenta.
- **Pasajes en pasos**: un pasaje difícil se parte en pedazos lentos que se van uniendo hasta tocarlo completo a su velocidad.
- **Acento por grupos en el metrónomo sencillo**: 6/8, 7/8 y compases por grupos, sin el motor de estudio.
- El metrónomo que escucha ya distingue notas pegadas: oía 30 % de los ataques de bajo y guitarra ligados, ahora 96 %.

Medida: 36 tomas armadas con muestras reales de bajo y guitarra, 45 ms antes, a tiempo o 45 ms después; las 36 se juzgan bien. Falta probarlo con tomas de una persona. En el oído, el micrófono sin audífonos calla el clic después de la entrada.

## Versión 4.11.0

Escuchar mejor. Medido con 61 fragmentos de grabaciones reales y con instrumentos grabados de licencia libre.

- Batería: una red propia de 65 KB, en el equipo. En 13 canciones que no la entrenaron, el ride pasó de 1 a 16 %, el hi-hat cerrado de 49 a 62 % y la caja de 38 a 44 %; el bombo queda igual.
- Compases de 5/4, 7/8, 6/8 y 12/8 al transcribir una canción completa. En 61 fragmentos reales en 4/4 no se equivocó ninguna vez; los irregulares se probaron solo con piezas armadas.
- «Un instrumento», con guitarra: marca notas muertas (×) y palm mute. Prefiere callar a marcar de más: encuentra 2 de cada 3 muertas y 4 de cada 10 palm mutes.

## Versión 4.9.0

Escribir más rápido y nombrar acordes.

- El teclado propone el nombre del acorde que acabas de escribir («+ Am»): un toque y queda, con su diagrama, en cualquier afinación. También sale junto a la nota y al mantener presionado. Tecla Q.
- Tarjeta del acorde: nombres posibles, los que ya usas en la canción y teclas propias. En un tiempo vacío escribe también las notas.
- Nombrar toda la pista o la selección, y nombrar solo al ir escribiendo.
- En el 3D, «Acorde»: dibujas el acorde en el mástil o el teclado, sale su nombre y se escribe con un toque. La tarjeta del acorde también se toca.
- Insertar antes o después, silencio en un toque, partir en dos o en tresillo y juntar. Teclas O, W, Z, / e Y.
- Corregido: deshacer, copiar, completar el compás, transponer o rasguear borraba nombres de acordes, rasgueos y letra.
- Lector de pantalla: al escribir dice dónde está el cursor, qué notas hay y qué acorde es.

## Versión 4.8.0

- **Leer hojas escritas a mano.** Foto o PDF de una hoja de pentagrama con los acordes arriba → compases, acordes, «igual al anterior», repeticiones con sus veces, casillas, compases de espera, segno y coda. Funciona con papel curvo, chueco o con sombra. Todo en el equipo.
- **Revisión sobre la foto:** cada compás queda debajo de su lugar en la hoja; lo dudoso sale en ámbar y se corrige tocando los acordes que ya usa la canción.
- **Aprende de lo que corriges**, solo en ese equipo, y se puede olvidar.
- Pasa a composición (los acordes suenan, también nota por nota) con su hoja en vivo ligada.
- Todavía no lee las notas ni los ritmos dentro del pentagrama, ni los apuntes escritos («Voz», «A la voz»).

Lector de hojas a mano: `src/leer/mano/`. La red (200 KB, `red.bin`) es propia; se entrena con `scripts/letra/` usando tipografías manuscritas libres y renglones reales que no están en el repositorio.

## Versión 4.7.3

- **Piano en la guitarra, arreglado.** Cada pista pide dos canales MIDI y solo hay 16: desde la octava pista daban la vuelta y dos instrumentos caían en el mismo. Ahora se reparten sin chocar (también al exportar MIDI) y las canciones ya guardadas se corrigen al abrirlas.
- **El sonido no se corta** cuando la pantalla está ocupada: va directo del hilo que lo genera a la salida, con más reserva.
- **El 3D ya no se hace lento con el tiempo.** Cada gesto a mitad de un cuadro abría otro ciclo de dibujo y se iban juntando; ahora hay uno solo.
- **Cámara quieta:** se mueve la mano, no la cámara. Solo se reacomoda si la mano está por salirse del cuadro.
- Trastes altos: el cuerno del cuerpo ya no tapa la mano y el antebrazo entra por fuera.
- Paso a paso: el compás de arriba y el cursor van con el 3D, y al dar Reproducir no suenan de golpe las notas anteriores.

## Versión 4.7.2

- Las manos tienen articulación en la muñeca: el doblez cae ahí y el antebrazo va recto hasta el codo. Manga ovalada, con pliegues.

## Versión 4.7.1: el 3D ya no se va poniendo pesado

- Corregido: cada 3D que se cerraba seguía escuchando al editor, y cada cambio de instrumento dejaba texturas en la tarjeta gráfica.
- Los programas gráficos ya no se compilan de nuevo con cada nota; las sombras se calculan solo si algo se mueve.
- «Calidad: automática» mide los cuadros y baja sola: menos puntos, sin sombras, sin barniz. Lo recuerda una semana.
- Al arrastrar la tira se pinta una vez por cuadro. Si el sistema le quita la memoria al dibujo, se arma de nuevo solo.
- La partitura que queda fuera de la pantalla no se calcula.
- Mano que pulsa: muñeca continua hacia el codo, púa entre pulgar e índice, y los demás dedos recogidos.

## Versión 4.7.0: la app a tu mano (fase 38)

- **Tu barra:** eliges las seis acciones que salen al mantener presionada la partitura (Ajustes → Elegir tu barra).
- **3D limpio mientras suena:** en el tamaño chico se esconden leyenda, pasos y botones, y el instrumento ocupa ese lugar. Un toque los regresa tres segundos.
- **Paletas que se deslizan:** de compás a duración, efectos y texto sin cerrar.
- **Dos dedos deshacen, tres rehacen** (se apaga en Preferencias).
- **Inicio que se acomoda:** después de seis usos sube lo que más usas; lo demás queda en «Más». Se puede dejar fijo. Se guarda solo en el aparato.
- **Mantener presionado** también en la biblioteca, en las hojas de Tocar en vivo y en el 3D.

## Versión 4.6.1

- Corregido: la ventana de pistas (mezclador) salía deformada en la 4.6.0.
- El buscador entiende otras palabras («grabar», «diario», «imprimir») y ya no toma una palabra cualquiera como acorde. El afinador está en el buscador y en Practicar.
- Las pistas de gestos se quitan al abrir una ventana; el tempo del metrónomo cabe en su renglón.

## Versión 4.6.0: gestos, menú junto al dedo y ejecución de la mano (fase 37)
- **Mantener presionado en la partitura** (o clic derecho): salen ahí las herramientas de esa nota, ese compás, esa pista y los ajustes. **Mantener y arrastrar** selecciona.
- **«Atrás» se queda en la app:** cierra lo de encima (menú, selección, paleta, 3D, ventana) antes de ir a Inicio, y en Inicio pide un segundo toque para salir. En el APK ya no depende del historial del navegador.
- **Gestos a la vista:** un dedo animado enseña cada gesto una sola vez, y Ayuda → Gestos los reúne. Deslizar el nombre de la pista cambia de pista.
- **Controles del 3D por grupos** (Instrumento, Vista, Mano, Practicar, Más).
- **Ejecución de la mano:** sale antes de la nota y llega a tiempo, los dedos libres esperan sobre su siguiente cuerda, y se ven bends (con los dedos de atrás ayudando), vibrato, slides, notas muertas, palm mute y tapping. La cuerda se dobla donde se pisa.
- Corregido: «Tablatura» y «Partitura» no se leían cuando estaban encendidos; «Tracks» ahora es «Pistas».
- Código: `src/ui/{aqui,pistas,nav}.ts`, `src/modules/aprende/gestos.ts`. Pruebas: `tests/gestos.test.ts` y `tests/e2e/gestos.mjs`.

## Versión 4.5.0: modelos 3D rediseñados (fase 36)
- **Guitarras y bajo nuevos:** eléctrica de tres micrófonos, de un corte con tapa curva y de dos cuernos, bajo de micrófono partido y acústica. Orillas redondeadas, golpeador en capas, polos y tornillos, puentes con selletas, perillas estriadas, incrustaciones, mástil en C y clavijero con las cuerdas enrolladas en su poste. Siluetas y clavijeros propios, sin marcas.
- **Batería completa:** cascos con aros, tensores y casquillos, bombo con aro de madera, garras y salida de aire, platillos torneados, atriles de trípode con jirafa, pedales y banco.
- **Siete acabados** para guitarras, bajo y batería (Controles → Acabado); cada modelo recuerda el suyo.
- **Luz de estudio y sombras:** los reflejos vienen de cajas de luz y los dedos dejan sombra en el diapasón. Calidad automática (si el equipo va lento, apaga las sombras), alta o ligera.
- **Mano:** yemas y nudillos con color, y muñeca y manga completas.
- Código: `src/modules/aprende/{guitarras,bateria3d,acabados,piezas,luz}.ts`. Pruebas: `tests/modelos3d.test.ts` y `tests/e2e/modelos.mjs`.

## Versión 4.4.0: leer dentro del 3D (fase 35)
- **La tablatura en la escena:** en Aprender, al ampliar, una tira avanza con la música sobre el instrumento. Se cambia a partitura, acordes o nada; en batería lleva un renglón por pieza. Lleva los dedos, ligados, slides, bends, vibrato, muertas, palm mute y tapping, y respeta las repeticiones.
- **Se toca:** un toque en un número lleva ahí y suena; arrastrarla adelanta o regresa. En guitarra y bajo también puede ir **junto al mástil**, dentro del dibujo 3D (Controles → «Leer: junto al mástil»).
- **Sobre el instrumento:** la cuerda que suena se enciende lo que dura la nota, los cuatro golpes que siguen se ven tenues con su traste y una estela marca el salto. Con la tablatura a la vista, los círculos de colores ya no tapan los dedos.
- **Mástil en diagonal** para la pantalla vertical, y una cámara que solo se mueve cuando la mano cambia de lugar.
- **Acorde a la vista** con su diagrama (estimado si la canción no trae acordes escritos) y escalas «donde está la mano».
- **Piano:** las notas caen hacia su tecla, con un color por mano.
- **Corregido:** después de editar, el cursor y el 3D seguían los tiempos de la canción vieja y avanzaban de compás en compás. Además, el 3D ya sigue una pista que no está dibujada en la partitura.
- **Varias percusiones en la misma canción:** compartían un solo canal MIDI, así que con «Solo» en las congas callaba todo (y el volumen y el kit de una pisaban a los de la otra). En el motor de estudio cada una lleva ya su canal, su kit, su mezcla y sus efectos; en el sintetizador ligero cada una se calla o suena por su cuenta, pero siguen compartiendo volumen y kit.
- **Propiedades de la pista** dice por qué no se oye (silencio, «Solo» de otra, volumen en cero, o que empieza más adelante) con el botón que lo arregla, sugiere el kit según lo que toca, y ofrece «Percusión latina» en la lista.
- **Acentos de los Guitar Pro viejos** («Percusi�n»): se leen bien al importar, y en las canciones ya guardadas se ofrece la corrección.
- Código: `src/modules/aprende/{tira,pintar,atril,extras}.ts`, `src/player/canales.ts`, `src/score/kits.ts`. Pruebas: `tests/fase35.test.ts`, `tests/percusion.test.ts`, `tests/e2e/atril.mjs` y `tests/e2e/kits.mjs`.

## Versión 4.3.0: leer hojas y tablaturas (fase 34)
- **«Leer hoja o tablatura»** (inicio, menú, «Abrir archivo» y Tocar en vivo): capturas, fotos de texto impreso, PDF con texto, PDF escaneado o texto pegado, con letra, acordes y tablaturas de guiones. Varias capturas de la misma canción se juntan y se quitan los renglones encimados.
- **Revisión junto al original:** cada renglón sale con su recorte; lo dudoso va en ámbar y se cambia el texto o qué es (título, sección, acordes, letra, tablatura, nota, no usar).
- **Pasa a composición con su hoja en vivo ligada:** los acordes suenan, la letra va bajo su compás y cada tablatura queda en su pista (bajo o guitarra) con su afinación, ligados, slides, bends, vibrato y muertas.
- **«Marcar el ritmo»:** una tablatura de texto no dice el ritmo. La app lo propone por el espacio entre números, lo deja en ámbar, y se corrige tocándolo con el dedo o con el instrumento; los trastes no cambian.
- **Privado:** se lee en el equipo (Tesseract, Apache-2.0; 9 MB que se bajan la primera vez y van dentro del APK). Ninguna imagen sale del dispositivo.
- **Límites:** las hojas escritas a mano y el pentagrama fotografiado se detectan y se avisa; llegan en la 4.4 y la 4.5. Los compases se reparten por acorde (medio, uno o dos), porque una hoja de letra no los marca.
- Código: `src/leer/`, `scripts/ocr.mjs`. Pruebas: `tests/fase34.test.ts` y `tests/e2e/leer.mjs`, con canciones inventadas que la prueba dibuja.

## Versión 4.2.0: canciones más ligeras (fase 33, primera entrega)
- **Archivos de 7 a 8 veces más chicos:** la canción guarda solo lo que se aparta del valor de fábrica de alphaTab. Las tres muestras reales pasan de 5.9–7.0 MB a 0.7–0.9 MB. Aplica al dispositivo, la nube, las versiones, el respaldo y el dúo.
- **Guardar traba menos:** en una canción de 200 compases y 8 pistas, de 249 a 79 ms por guardado (servidor de pruebas).
- **Compatibilidad:** las canciones viejas se abren igual y se aligeran al volver a guardarse. Una versión anterior de la app también abre las nuevas, porque alphaTab rellena lo que falta. Las pruebas comparan campo por campo.
- Código: `toJson`, `slimList` y `defaults` en `src/score/model.ts`.

## Versión 4.1.0: pendientes cerrados (fase 32)
- **Frases en el PDF:** la tablatura, el pentagrama o el ritmo que va bajo los acordes de una hoja ligada sale en «Exportar a PDF», en trazos vectoriales. Los renglones con música llevan de 2 a 4 compases para que se lean en papel.
- **Qué voces suenan** (menú de la pista): callar una voz, o una mano del piano, sin borrarla. Vale en vivo y en el audio exportado; el MIDI y el Guitar Pro llevan todo.
- **Acento por grupos:** con el motor de estudio, el metrónomo y la cuenta inicial marcan dónde empieza cada grupo (6/8, 7/8 como 3+2+2). El sintetizador sencillo de alphaTab suena siempre igual y no permite acentos.
- **Ligaduras de expresión y grupos:** copiar, pegar o reescribir un compás ya no pierde las ligaduras que empiezan y acaban en él, ni cambia la duración de los grupos de 9 o de proporción especial. «Desarrollar» y «Arreglar» aceptan quintillos de un tiempo.
- **Corregido:** seleccionar con Shift + flecha dejaba fuera el tiempo donde estaba el cursor.
- Código: `src/player/{voces,tiempos}.ts`, `src/modules/escenario/frasePdf.ts`, `tupRatio` y `ClipBeat.slur` en `src/score/model.ts`. Pruebas: `tests/fase32.test.ts` y `tests/e2e/pulido.mjs`.

## Versión 4.0.0: compartir y banda (fase 31, cierre del plan 4)
- **Página de la canción** (Compartir): un enlace privado de solo lectura con reproductor, tablatura, letra que se ilumina y secciones. Empieza apagada; se prende y se apaga cuando quieras. Pide no salir en buscadores y no deja la canción guardada en el equipo de quien la abre. Quien tiene el enlace recibe la canción completa, con sus comentarios.
- **Clip de video:** el instrumento en 3D (uno o dos), la tablatura que corre y la letra, vertical, cuadrado u horizontal, hasta 90 segundos. Se arma cuadro por cuadro con el sonido del motor de estudio y sale en MP4 (H.264; AAC donde el equipo lo tiene, si no Opus).
- **Dos instrumentos juntos:** dos pistas en 3D al mismo tiempo, sonando o golpe por golpe.
- **Escena de la banda:** todos los instrumentos en un escenario según tu mezcla; se enciende el que toca, y al tocar uno pasa al frente en 3D.

## Versión 3.13.0: colaborar y estudiar (fase 31, primera entrega)
- **Notas de voz en un compás** (Comentarios): hasta 30 segundos. Viajan dentro de la canción y por el dúo; pesan unos 4 KB por segundo y no van en los archivos .gp que exportas.
- **Versiones a color** (Versiones → «Ver a color»): la de antes y la de ahora lado a lado, pista por pista. Entiende compases que entraron o salieron, marca qué tiempos cambiaron y puede dejar un compás como estaba.
- **Enlace de práctica:** comparte un pasaje con su velocidad y, si está abierto el instrumento en 3D, con su ángulo. Es un enlace de solo ver, que se quita en Compartir.
- **Guía hablada** (Aprender): dice dedo, cuerda y traste. Paso a paso dice el golpe que ves; mientras suena, el que viene. En Android usa la voz del teléfono.
- **Proyecto de disco:** canciones en orden, avance de cada una, meta, pendientes, duración total y avisos de tono y tempo entre canciones.

## Versión 3.12.0: sonido (fase 30)
- **Mezcla en un cuarto** (Sonido): cada instrumento es una ficha que arrastras alrededor de ti; más cerca suena más, a los lados se abre. Se oye al moverla, late con su nivel y también se mueve con flechas o con dos barras. «Acomodar como banda» da un punto de partida.
- **Cambios dibujados:** traza con el dedo volumen, paneo, reverb, delay, chorus o un filtro a lo largo de la canción. Cada trazo cambia solo su tramo; hay formas hechas y punto exacto. Los cambios siguen a su música cuando agregas o quitas compases, y se repiten en cada vuelta.
- **Pedalera:** los efectos de la pista como pedales con perillas. Se ordenan arrastrando, se apagan con el pie sin quitarlos y pueden ir antes o después del amplificador.
- **Lo que oyes es lo que exportas:** MP3, WAV y congelar usan ahora el mismo sintetizador, la misma cadena y los mismos pedales que el motor de estudio en vivo. Medido con dos pistas: la diferencia típica bajó de unos 6 a 11 dB a menos de 0.2 dB.
- **Arreglo:** sin motor de estudio, silenciar o poner en solo una pista bajaba el volumen de todas dos veces.

## Versión 3.11.0: en vivo (fase 29)
- **Escenario animado:** la hoja se desliza sola, pareja y a la par de lo que suena; si hay que regresar por una repetición, espera y brinca justo a tiempo. Si la mueves tú, te deja y vuelve a seguir a los 2,5 s. Una tira dice la sección, el compás y los tiempos, anuncia la sección que viene dos compases antes y cuenta hacia atrás para entrar juntos. Se apaga en ⋯ → «Hoja que se desliza sola»; con «menos movimiento» avanza por renglones.
- **Pedales y control MIDI** (⋯ en el escenario, o «Pedales» en el repertorio): pedales Bluetooth de pasar página, pedaleras y controles MIDI, y teclados. Cada pisada, corta o larga, puede pasar página, cambiar de sección o de pieza, tocar o parar, cambiar el sonido, la banda o el tempo, grabar el ensayo, marcarlo o guardar una idea. Se guarda para todas las tocadas o solo en un repertorio. También: el cambio de programa abre la pieza con ese número.
- **Cambiar de sección sonando** espera a que termine el compás. El sonido, la banda y el tempo cambian desde el pedal sin parar.

## Versión 3.10.0: practicar (fase 28)

- **Práctica del día:** rutina de 5, 15 o 30 minutos que se arma con tus pasajes flojos (de todas tus canciones), el tema de oído que más fallas y golpes de tus propios ritmos. Una barra lleva el tiempo de cada paso. Lo que ya dominas vuelve a la semana. Sin pasajes marcados, usa el tramo con más notas de la canción abierta.
- **Tu avance:** minutos por semana y por actividad, velocidad a la que te salió limpio y pasajes dominados. Cuenta solo cuando practicas; oír una canción no suma y una pausa larga tampoco.
- **Retos de 3 minutos:** oído relámpago, repetir un ritmo de tu canción golpeando la pantalla y encontrar notas en el diapasón con tu afinación. Puntos, racha y récord.
- **Por dentro:** «Grábate encima» y el ensayo de letra usan el mismo grabador que las tomas, que ya no se confunde cuando el reproductor regresa al principio.
- **Límites:** «Me salió» lo dices tú; solo «Espera» en Aprender lo comprueba. En el reto de ritmo se descuenta el retraso parejo de la bocina, así que no mide si vas todo adelantado.
- **Pruebas:** `tests/fase28.test.ts` y `tests/e2e/practicar.mjs`.

## Versión 3.9.0: grabar y transcribir (fase 27)

- **Tu afinación en la partitura:** mientras tocas con la canción, una línea sobre las notas dice si vas arriba, abajo o en otra nota, y una raya ámbar si entraste tarde. Si casi todo va corrido igual, te dice que afines el instrumento.
- **La mejor toma por compás:** grabas varias (o tres seguidas), cada compás recibe un puntaje contra lo escrito, eliges de cuál sale cada uno y quedan unidas con un corte en el punto más callado y un cruce corto. Las originales se conservan.
- **Revisar mi toma:** de duda en duda, oyes tu toma y lo escrito, y confirmas, cambias o quitas con un toque.
- **Sesiones** (en «Entrada de sonido»): guarda entrada, canal, filtros, nivel, condiciones y retraso de cada instrumento, y los vuelve a poner.
- **Practicar con la grabación:** separa el audio en pistas (o usa las que ya traes), callas la tuya y tocas encima, de 40 a 110 % sin cambiar de tono y con repetición de un tramo. Se guardan las tres últimas en el aparato.
- **Corregido:** «Grábate encima» y el ensayo de letra no contaban lo que tarda en arrancar la grabación (de 20 a 440 ms según la vez) y marcaban adelantado sin serlo. Una toma de una sola nota grave repetida se tomaba por zumbido y no se escribía.
- **Límites:** la afinación oye una nota a la vez. La revisión propone, no decide. La separación deja un resto del instrumento callado y suena en un canal; en teléfono tarda varios minutos.
- **Pruebas:** `tests/fase27.test.ts` y `tests/e2e/grabar.mjs`.

## Versión 3.8.0: crear (fase 26)

- **Taller armónico en una ventana corta:** el círculo de quintas con los acordes de tu tono y, encendidos, los que siguen bien. Tocas y suenan; los arrastras a la fila de bloques, los acomodas, les cambias la duración y los escribes en la canción con un solo «Deshacer».
- **Tablero de arreglo** (antes «Densidad»): tocas un cuadro y ese instrumento entra o calla en esa sección. Lo callado regresa nota por nota; lo que nunca tocó ahí se toma de otra sección o de la Banda virtual.
- **Copiar la forma de otra canción tuya:** quién toca en cada parte, no sus notas. Eliges qué cambios aplicar.
- **Ensayar la letra:** la letra avanza con la melodía, te grabas y cada sílaba queda marcada a tiempo, tarde, antes o no oída.
- **Banco de versos:** guarda versos sueltos con su medida y su rima; el Letrista ofrece los que caben después de cada renglón.
- **Ritmos:** cuadrícula para dibujar batería, bajo y rasgueo (abajo, arriba, apagado), con verso y coro. Tu ritmo queda como un estilo más de la Banda, En vivo y los arreglos.
- **Ritmos de la región:** son jarocho, huapango, zapateado y tamborileros. **Son propuestas escritas por la app, no transcripciones:** salen con la etiqueta «propuesta» hasta que se les da el visto bueno de oído. De fuente solo está la figura «café con pan» (corcheas 1, 2, 3 y 5; guía de Smithsonian Folkways).
- **Piano en 3D con las dos manos:** cada golpe se reparte entre las manos para que ninguna abra más de una octava, también cuando todo viene en un solo pentagrama. Lo que cabe cómodo en una mano se queda en una. Lo que ni con las dos se alcanza queda marcado sin dedo.
- **Límites:** el ensayo oye cuándo empieza cada sílaba, no si la afinaste, y dos vocales seguidas en la misma nota pueden oírse como una. Los ritmos propios y de la región solo están escritos para su compás; en otro sale un ritmo sencillo y la app lo avisa.
- **Pruebas:** `tests/fase26.test.ts` y `tests/e2e/crear.mjs`.

## Versión 3.7.0: el 3D en las demás herramientas (fase 25)

El visor se abre encima de siete ventanas, en el compás que toca, y al cerrarlo todo queda donde estaba.

- **Acordes:** «3D» en cada posición; dos formas lado a lado y cuánto se mueve la mano de una a otra. En guitarra, bajo, piano y las cuerdas de la región.
- **Ideas y Taller armónico:** la postura del acorde propuesto y cuánto cambia la mano desde el anterior. En una progresión elige la forma más cercana.
- **Adaptar a otro instrumento:** el original y la adaptada, golpe por golpe, antes de escribir nada.
- **Revisor:** señala el dedo que no llega y pone al lado el arreglo.
- **Grábate encima:** la nota que iba y, en rojo, la que tocaste.
- **Oído:** intervalos, acordes y melodías se contestan tocando el instrumento.
- **Hoja en vivo:** la postura del compás o del acorde, sin volver a dibujar la hoja.
- Corregido: la biblioteca de acordes proponía formas imposibles (una cuerda al aire bajo la cejilla) y no ofrecía el Fa, el Fa♯m ni el Si menor de siempre; la vista previa de un acorde sonaba una octava abajo; la galería abierta desde Inicio salía sin estilos.

## Versión 3.6.0: digitación y técnica (fase 24)

Todo está en Aprender (botón 3D) → Controles.

- **Digitación:** las otras formas de tocar la nota que se ve: otra cuerda y otro dedo en guitarra y bajo, dedos en el piano, cuerda y dedo en los arcos, pistones, posiciones de la vara, hoyos de la armónica y botones del acordeón. Lo que eliges se guarda con la canción, sale en la partitura (guitarra, bajo y piano) y se deshace como cualquier cambio. Los dedos que ya traía un archivo de Guitar Pro ahora se respetan.
- **Mano derecha:** púa, dedos (p-i-m-a) o rasgueo, según lo escrito; si no hay nada escrito, la costumbre. Se ve la mano pulsando («Otra mano» la acerca) y se dice con palabras.
- **Manos en los demás:** maderas, metales, acordeones, melódica, láminas y la mano del arco. Arpa, armónica y flauta de pan siguen sin manos.
- **Esfuerzo:** pinta en la partitura los compases con más saltos, estiramientos, cejillas y velocidad, y dice por cuáles empezar. Es una guía propia, no mide la dificultad musical.
- **Mi mano:** con el largo de tu mano y tu alcance en el traste 5 y en el piano, el dibujo toma tu tamaño y la app no propone lo que no alcanzas.
- **Revisión de músico:** quien toca el instrumento recorre cada postura una vez, la aprueba o la corrige y firma. El visto bueno va con la canción y avisa si las notas cambiaron después. La app no comprueba la identidad de quien firma.
- Editar una nota con Aprender abierto ya no vuelve a construir el instrumento, y los dedos se recalculan aunque el tiempo ya existiera.

## Versión 3.5.0: tócalo y aprende (fase 23)

- **El modelo 3D se toca.** En Aprender, tocar una cuerda en un traste, una tecla, una llave o un tambor la hace sonar y dice qué nota es. En los vientos se aprietan las llaves o pistones y luego «Soplar»; «Más agudo» y «Más grave» cambian la nota con las mismas llaves. La armónica sopla o aspira y el acordeón de botones cierra o abre.
- **Y se escribe, si quieres.** «Al tocar: escribe notas» deja cada nota en la partitura desde el cursor, con su cuerda y su traste si el modelo tiene la afinación de la pista; «escribe acordes» junta los toques hasta «Siguiente». «Deshacer» quita el último toque completo.
- **Galería de instrumentos** (Inicio → Instrumentos, menú → Practicar, o Aprender → Controles): 57 modelos con imagen, familia, registro, muestra de sonido y buscador. Cada uno se abre para tocarlo.
- **Lecciones:** ves un paso, lo repites y cada cuatro pasos los tocas de memoria. Si te equivocas dice qué tocaste, qué iba y cuánto te faltó. Se responde tocando el modelo, por micrófono (una nota a la vez) o por MIDI. Hay primeras notas, escala, tres melodías de dominio público, ritmos para percusión, y los siguientes 24 golpes de tu propia pista. No se mide el tiempo.
- Sin canción abierta el sonido es propio (cuerda pulsada Karplus-Strong y suma de armónicos): sirve de guía, no imita al instrumento real.
- El doble toque para regresar el ángulo ahora va fuera del instrumento (encima, son dos notas); «Centrar» sigue igual.
- En el teléfono el dibujo de Aprender ya no se encoge por debajo de lo que se puede tocar con el dedo.
- Límites: el arpa escribe la nota natural de la cuerda (sin pedales) y en la batería el hi-hat se toca cerrado.

## Versión 3.4.0: interfaz viva (fase 22)

- **Movimiento** (`src/ui/mov.ts`, Web Animations del navegador, sin librerías): las ventanas del teléfono se arrastran a tres alturas y se cierran deslizando; partes y pistas se mueven y las demás abren lugar; la nota escrita late; la portada vuela a la partitura. Todo dura 320 ms o menos (la celebración, menos de un segundo), se apaga con «Menos movimiento» y se simplifica solo si el equipo baja de 30 cuadros.
- **Mapa de la canción** (`mapa.ts`): tira con las partes a escala; se toca para ir y se arrastra para cambiar el orden (o Alt + flechas).
- **Acciones junto a la nota** (`notabar.ts`): duración, puntillo, medio tono, técnicas, borrar y 3D. Se quitan en Preferencias.
- **Historial de cambios** (`historial.ts`, `editor/describir.ts`): cada paso con nombre y lugar; se ve cómo estaba la canción antes de regresar.
- **Biblioteca con portadas** (`portada.ts`): el dibujo sale de la melodía; muestra tono estimado, tempo, duración y qué le falta, y ordena por cualquiera.
- **Primer recorrido** (`recorrido.ts`): tres caminos con una canción de práctica; avanza cuando la persona hace el paso.
- Arreglo: al saltar a un compás lejano en pausa, la partitura se quedaba en el lugar anterior.
- Pruebas: `tests/fase22.test.ts` y `tests/e2e/interfaz.mjs`.

## Versión 3.3.0: mano nueva y laboratorio de instrumentos (fase 21)

- **Mano nueva**: malla de partida de MakeHuman (CC0), recortada y con huesos propios (`scripts/mano/armar.py`): nudillos, palma, uñas, puño y cuatro tonos de piel. La palma y los dedos se resuelven juntos (`mano.ts`): la mano se acomoda al acorde, los dedos no se enciman ni atraviesan el mástil y las articulaciones quedan en su rango. Al cambiar de acorde se despega y vuelve a caer.
- **Digitación**: un dedo por nota, cejilla solo cuando toca (también la chica, de dos o tres cuerdas) y en el piano nunca se repite un dedo.
- **Laboratorio** (Aprender → Controles → Laboratorio): notas, acordes y escalas en cualquier instrumento sin canción, con cuadrícula de qué pasa, qué falla y qué falta ver. La percusión se revisa a ojo.
- **Revisar pista**: mide todas las posturas de la pista y lleva a las que tienen algo que ver. Mide si la yema llega (5 mm) y si los dedos se enciman; no juzga si la digitación es la más cómoda.
- **Esto está mal**: guarda foto del dibujo, notas, dedos, ángulo y comentario en el equipo (hasta 30) y, con cuenta y si la persona quiere, en la nube. Necesita `supabase/migrations/012_reportes.sql`; sin ella el reporte queda en el equipo.
- Aviso de privacidad 1.4: se explica qué lleva un reporte.
- Pruebas: `tests/fase21.test.ts`, `tests/e2e/laboratorio.mjs` y una más en `tests/sql/enlaces.mjs`.

## Versión 3.2.0: visor 3D libre (fase 20)
- **Cámara con gestos** (`src/modules/aprende/orbita.ts`): un dedo gira, dos acercan y mueven, doble toque o «Centrar» regresa. Ratón, rueda y teclado (flechas, + − 0). Lo que gira el usuario se suma a la cámara automática, que sigue acompañando a la mano.
- **Paso a paso**: golpe anterior y siguiente con su sonido, barra para ir a cualquier golpe y velocidad desde 10 % (la mano también va despacio).
- **Cualquier instrumento en cualquier pista** (`registro.ts`): vientos, acordeones, arcos y láminas sobre una tablatura; cuerdas con trastes sobre una pista de partitura, con la digitación calculada. Si la música no cabe, se muestra a otra octava y se avisa. La elección se guarda por pista.
- **Botón 3D** junto a reproducir y en cada pista. «Ampliar» usa toda la pantalla; «Atrás» o Escape la reduce.
- **Camino** de cada dedo al golpe siguiente, **transparencia** de la mano o del instrumento y hasta 4 **ángulos guardados** por instrumento.
- Pruebas: `tests/fase20.test.ts` y `tests/e2e/visor.mjs`.

## Versión 3.1.0: más instrumentos en 3D y dúo con canal privado
- **Vientos nuevos con su digitación**: oboe, corno inglés y fagot (tablas públicas del Woodwind Fingering Guide), charcheta (saxor en mi♭, con lo que lee) y sousafón.
- **Acordeón de botones** (31 botones, Fa, Sol, Mi o La): dice botón, hilera y si vas cerrando o abriendo, y decide el fuelle viendo toda la melodía. Los primeros botones de cada hilera cambian según la marca. También acordeón de teclas y melódica.
- **Cuerdas con su propio cuerpo**: guitarra clásica, requinto, bajo sexto, vihuela, guitarrón, jarana, tres, cuatro venezolano y puertorriqueño, charango, ukulele, mandolina y banjo. Sale de la afinación de la pista o se elige a mano; vista «Completa». Las medidas son aproximadas.
- **Percusión elegida a mano**: cajón, djembé, tabla, tambora, tarola, platillos de mano y pandeiro, con el golpe grave y el agudo en su zona. El sonido es el más parecido de General MIDI: no hay muestras propias.
- El nombre de la pista distingue los que comparten sonido («Charcheta», «Sousafón», «Acordeón de botones», «Cajón»).
- **Canal del dúo privado** (`supabase/migrations/011_canal_privado.sql`): la nube revisa al entrar que la llave sea la vigente. Hay que aplicar la migración **antes** de publicar la app, y los dos del dúo necesitan la 3.1. Al final se apaga «Allow public access» en Supabase → Realtime → Settings.
- Pruebas: `tests/instrumentos31.test.ts`, y casos nuevos en `tests/sql/enlaces.mjs` y `tests/e2e/instrumentos.mjs`.

## Versión 3.0.0: música viva (fase 19)

- **Buscar tarareando** (Archivo, y dentro de «Buscar en toda la biblioteca»): compara tu tarareo, o tu selección, con las melodías de tus canciones y del Cuaderno, en cualquier tono y velocidad. Índice en este dispositivo (`mf-lineas`); no sube audio.
- **Banda que te sigue** (Crear): la Banda virtual acelera, frena y espera. Por notas (seguidor de partitura con varias hipótesis a la vez) o solo por pulso; micrófono, cable o MIDI. Respeta repeticiones y casillas.
- **Pídelo con palabras** (Crear, o escribe la frase en Ctrl + K): traduce «haz el coro más triste» a cambios concretos con su porqué; tú apruebas y se deshace de un toque. Es un vocabulario propio, no una IA ni un servicio externo.
- Código: `src/viva/` y `src/band/cancion.ts` (lo comparte la Banda virtual). Pruebas: `tests/fase19.test.ts` y `tests/e2e/viva.mjs`.
- Medido con ejecuciones simuladas: la banda queda a unos 12 ms de quien toca (mediana) con 4 % de notas falladas; al frenar mucho o callar, el error sube mientras se reacomoda.
- Límites: el tarareo busca en lo guardado en el dispositivo, no en lo que solo está en la nube; con la bocina abierta el micrófono puede oír a la banda.

## Versión 2.11.0: aprender más instrumentos (fase 18)

- **Aprender muestra el instrumento de verdad** (antes, vientos y arcos salían como piano): flauta, flautín, flauta dulce, clarinete, saxofones soprano, alto, tenor y barítono, flauta de pan, armónica, trompeta, trombón, corno, tuba, violín, viola, chelo, contrabajo, arpa, marimba, vibráfono, xilófono, carillón y percusión de mano. Todo hecho con código (`vientos.ts`, `arcos.ts`, `percusion3d.ts`), sin modelos descargados.
- **Digitación** (`digitacion.ts`): llaves de maderas según las tablas básicas del Woodwind Fingering Guide; pistones y vara calculados desde los armónicos; en arcos, cuerda, dedo y posición con los menos cambios posibles. Se dice también con palabras, con la nota que lee el músico.
- **Arcos, aire y articulación** (menú → Crear): propone dirección del arco, respiros y ligaduras con su porqué; se ponen y se quitan de una vez (op `slur`; el respiro es el texto `’`). No cambia notas. Código en `src/arreglo/articular.ts`. MusicXML los exporta.
- **Partes transpositoras**: Exportar → Partes para la banda escribe cada parte en el tono en que se lee (trompeta en si♭, sax alto en mi♭, corno en fa…), con armadura y cifrados; la canción no se mueve (`src/export/partes.ts`).
- 2.11.1: láminas y flauta de pan comparten textura (abrían lento) y al cerrar Aprender se suelta la memoria gráfica.
- Límites: la distancia entre posiciones de la vara y las medidas de los modelos son aproximadas; una sola digitación básica por nota (con la alternativa más común cuando la hay).
- Pruebas: `tests/fase18.test.ts` y `tests/e2e/instrumentos.mjs`.

## Versión 2.10.0: desarrollar y arreglar (fase 17)

- **Desarrollar** (menú → Crear): formas de tu motivo sin salir del tono, tres continuaciones de la frase, y copiar el groove (acentos, swing y ritmo) de otra pista o de una grabación del Cuaderno.
- **Arreglar**: grupo (cuerdas, metales, maderas, coro, mariachi, trío), adaptar a otro instrumento con tres niveles, mapa de densidad, radar de tensión que se dibuja, transiciones por género y versiones de un pasaje (op `branch`, etiqueta `MFBR1`).
- **Arreglado:** violines, violas, chelos, ensambles de cuerda y bajos de sintetizador se trataban por dentro como tablatura; en los agudos se perdían notas. Las canciones guardadas se corrigen al abrirse y conservan sus alturas (`dropGhostStrings`).
- Código: `src/arreglo/`. Pruebas: `tests/fase17.test.ts` y `tests/e2e/arreglar.mjs`.

## Versión 2.9.2: Estudio de grabación

- Menú → Capturar → «Estudio de grabación», y «Ver el espectro y ajustar» en cada toma. El espectro se mueve mientras grabas; después las notas detectadas salen encuadradas, se tocan para ver qué son y se quitan.
- **Condiciones** (`src/compose/lab.ts`): siete listas (cable limpio, cuarto con ruido, amplificador, voz, punteo rápido…) y ajuste a mano de registro, notas suaves, separación, nota más corta, ruido y cortes. Se pueden dejar fijas por tipo de toma (`cap:cond`).
- **Dos entradas a la vez** con una interfaz estéreo: cada una con su espectro, sus condiciones y su pista.
- Pruebas: `tests/estudio.test.ts` y `tests/e2e/estudio.mjs`.

## Versión 2.9.1: entrada de sonido y grabación sin trabas

- **Entrada de sonido** (menú → Capturar, y en cada ventana de grabar): micrófono, instrumento directo o mezcladora; aparato, canal, búfer, zumbido de 50 o 60 Hz, corte de graves, monitoreo, y lo que de verdad abrió el sistema. Con guía para conectar.
- **Android:** captura propia (`EntradaPlugin.java`, `AudioRecord` con aparato preferido y sin procesar). Hay teléfonos donde el navegador enseña la interfaz USB pero graba con el micrófono interno.
- **Sin trabas:** el análisis de la toma corre en `src/compose/oido.worker.ts`, y la grabación entrega bloques de 2048 muestras en vez de 128. Si el equipo pierde sonido, se rellena para no correr el ritmo y se avisa.
- **Notas de una sola voz** (`src/compose/notas.ts`): varias alturas candidatas y el camino completo más creíble (Viterbi), con ataques por cambio de espectro. Sustituye a `pitchTrack` y `segmentNotes`. El transcriptor lo usa en «Un instrumento» si toca una nota a la vez.
- La grabación del transcriptor ya no pasa por un códec de voz.
- Pruebas: `tests/entrada.test.ts` y `tests/e2e/entrada.mjs`.

## Versión 2.9.0: ideas en las dos hojas (fase 16)
- **Ideas** (menú → Crear, o el buscador): de 3 a 5 opciones para el siguiente acorde, con su grado y su porqué. Salen de lo que ya escribiste, de tus otras hojas y de 15 géneros que se pueden mezclar de dos en dos. Si hay melodía en ese compás, la respetan.
- **Cambiar:** otros acordes para el mismo lugar que no pelean con la melodía.
- **¿Por qué suena así?:** grado, función, préstamos, dominantes secundarias y cadencias en palabras simples.
- **Modular:** tres caminos (directo, suave y dramático) a cualquier tono, que se escuchan y se escriben.
- **Revisar:** notas que chocan con el acorde, cruces con el bajo, posiciones imposibles y notas fuera del rango del instrumento, con su arreglo.
- **Acorde fantasma:** apagado al empezar. Encendido, el siguiente acorde sale en gris sobre el compás y Tab o un toque lo escribe.
- **En Tocar en vivo:** pestaña «Ideas» al tocar un compás, en el tono en que se ve la hoja.
- El análisis ya no es una foto: tono, acordes y choques se recalculan cuando cambia la canción. Si no hay acordes escritos, los deduce de las notas.
- Arreglado: «Fadd9» y «Faug» se leían como «Fa» y letras sueltas.
- Límites: son reglas y progresiones típicas, no una IA; los perfiles de género esperan la corrección de tu oído.
- Código: `src/ideas/{armonia,vivo,ideasUi}.ts`. Pruebas: `tests/fase16.test.ts` y `tests/e2e/ideas.mjs`.

## Versión 2.8.0: percusión y ritmo (fase 15)
- **Boca y palmas a batería:** en «Escribir tocando» → Percusión, «bum, tss, ka» queda escrito como bombo, hi-hat y caja. También desde Tocar en vivo.
- **Enséñale tu percusión:** tocas ocho veces cada golpe y la app aprende a distinguirlos; avisa si dos se confunden. Guarda números, no audio, y entra en el respaldo .zip.
- **Percusionista en la Banda virtual:** congas, bongó, timbales, güiro, maracas, claves, cencerro y pandero, cada uno en su pista, según el estilo, la sección y la clave. Estilo nuevo: salsa / son. En Tocar en vivo: ⋯ → «Percusionista en la banda».
- **Guía de clave** (Crear): dice si va en 3-2 o 2-3, la enseña bajo el compás y señala lo que la cruza.
- **Métricas sin límite:** cada compás guarda su agrupación (7/8 en 2+2+3, 3+2+2…). La siguen el barrado, la Banda en cualquier compás, el metrónomo y el análisis, que ya no convierte 6/8 en 3/4 ni 7/8 en 4/4.
- **Micrófono, corregido con tomas reales de guitarra:** el zumbido del cuarto ya no se escribe como notas graves, el pulso no se va al más rápido, y al tocar sin clic se sigue el pulso aunque se estire.
- Límites: la detección de compás desde un audio sigue entre 3/4 y 4/4; el metrónomo del reproductor no marca la agrupación (el de Practicar, sí); cajón, tambora y djembé se escriben con el sonido más parecido del banco.
- Código: `src/score/metrica.ts`, `src/band/{percu,claveUi}.ts`, `src/compose/{golpes,golpesUi}.ts`, `src/compose/captura.ts` (`findTempo`, `steady`, `overNoise`, `dehum`). Pruebas: `tests/fase15.test.ts` y `tests/e2e/percusion.mjs`.

## Versión 2.7.0: una canción, dos vistas (fase 14)
- **La hoja en vivo sale de la canción y la sigue.** Un acorde cambiado en una se ve en la otra. Los acordes escritos mandan sobre el análisis; se conservan repeticiones, casillas, saltos, cambios de compás y de tempo.
- **Toca un compás** en la hoja para cambiar sus acordes, su letra o su rótulo, **grabar ahí una frase** (melodía, acordes, bajo, ritmo o solo cifrado) o mostrar lo que toca una pista en tablatura, pentagrama o ritmo. Desde el editor: menú → Crear → «Mostrar en Tocar en vivo».
- **Bandeja:** «● Idea» graba aunque el candado esté puesto. Nada entra a la canción hasta que lo escribes.
- **Hojas que ya existían:** se ligan una por una, viendo en qué compases son distintas y eligiendo cuál se queda. Letra, rótulos, golpes, multicompases, notas y trazos se conservan, y se puede regresar a la hoja de antes.
- **Tocada:** agregar canciones directo al repertorio, fijar las hojas para que no cambien, dejar canciones completas sin internet, y una hoja por músico con su parte escrita.
- **Ensayos:** se graban con marcas de pieza y sección y comentarios con su momento. El audio se queda en el dispositivo y entra en el respaldo .zip, igual que la bandeja.
- Tocando, con candado o grabando, la hoja no se mueve sola: avisa y tú decides.
- Límite: la forma de una hoja ligada se cambia en la canción.
- Código: `src/modules/escenario/{live,link,ligadas,frase,bandeja}.ts`, `src/compose/escribir.ts`. Pruebas: `tests/fase14.test.ts` y `tests/e2e/envivo.mjs`.

## Versión 2.6.0: escuchar y escribir (fase 13)

- **Escribir tocando** (micrófono de la barra o Ctrl + B): melodía, acordes, bajo, ritmo o solo cifrado. En compases vacíos se escribe solo; donde ya hay música, pregunta. Con el tempo de la canción o detectando pulso y compás, y con botones para cambiar compás, pulso, finura y octava sin volver a tocar.
- **Ritmo más natural:** tresillos y shuffle, dinámica y acentos por la fuerza con que tocas, y corrección si toda la toma va corrida respecto al clic. Lo dudoso queda en ámbar.
- **Capas en bucle:** vueltas de 2, 4 u 8 compases; cada capa suena en la siguiente vuelta y se escribe en su pista.
- **Lo que acabo de tocar:** con la escucha encendida, recupera los últimos 15, 30 o 60 segundos.
- **Corregir tocando:** selecciona compases y tócalos otra vez.
- **Tomas pegadas a su compás**, solo en el dispositivo y en el respaldo (24 por canción).
- **Nivelador de entrada** en todo lo que escucha, con prueba de 5 segundos y sensibilidad por instrumento y micrófono.
- **Acordes sin límite:** se escriben («C7(b9,#11)», «D/C7»), se arman por tensiones o se nombran por sus notas; la app explica cada nota y su escala.
- Código: `src/compose/captura.ts`, `cifrar.ts`, `capturaUi.ts`, `looper.ts`, `poly.ts`, `tomas.ts`; `src/audio/`; `src/score/chordName.ts`; `src/ui/acordes.ts`. Pruebas en `tests/fase13.test.ts`.

## Versión 2.5.0: orden y base (fase 12)

- **Micrófono en la barra de reproducción:** un toque empieza a grabar desde el cursor y otro lo detiene; la frase se escribe en la pista. Oye del bajo de 5 cuerdas al violín agudo, sin volumen automático. El clic suena solo en la entrada, salvo que digas que usas audífonos.
- **Ventanas junto a la partitura:** Escribir cantando, Taller armónico, Letrista, Segunda voz, Ritmo y Análisis se abren a la derecha (computadora) o abajo (teléfono) y siguen al cursor.
- **Buscar una función** (lupa o Ctrl + K): cualquier función del menú, más «7/8», «120 bpm», «compás 12» o «Am7». Comentarios pasa a Ctrl + G.
- **Un lugar por función:** el menú separa Ideas y Editar; Deshacer sale una vez; Más herramientas toma el lugar del teclado. En la computadora la paleta se desplaza sola y ya no empuja la partitura ni las pistas fuera de la ventana.
- **Acordes compuestos** (7(13), maj9#11, 6/9, D/C7) completos; el Taller recuerda la tonalidad de cada canción; cada compás tiene identidad propia (`MFID1`).
- **Seguridad:** enlaces que vencen, llave del dúo que cambia al vencer (`supabase/migrations/010_enlaces_que_vencen.sql`), verificación en dos pasos para administrar cuentas, respaldo con las canciones de la nube, y modelos y bancos comprobados por huella al compilar.
- **Pruebas:** `npm run test:sql` (migraciones en PGlite), `tests/e2e/nube.mjs` (cuenta y enlaces con un servidor simulado) y micrófono, Taller, buscador y transcriptor en `tests/e2e/humo.mjs`.

## Versión 2.3.1: pulido después del plan 2

- **Abre más rápido**: el cliente de la nube (Supabase, unos 220 kB) ya no viene en el código de arranque. Se carga solo si hay una sesión guardada, si vuelves de entrar con Google o cuando usas la nube (entrar, abrir o guardar en tu cuenta). El archivo principal bajó de 505 kB a 282 kB, y con el CPU del teléfono simulado (×4) el Inicio aparece en unos 1.5 s (antes 1.8 s) y la partitura en unos 2.0 s (antes 2.4 s). Quien usa la app sin cuenta ya no lo descarga nunca.
- **Ventanas en el teléfono**: en metrónomo, pasajes, rango y las de componer, la etiqueta de cada grupo de botones va arriba y los botones usan todo el ancho (antes quedaban apretados en una columna). Las casillas quedan en la misma línea que su texto (Exportar, Cuaderno, Metrónomo).
- **Letrista**: el panel de la derecha ya no aparece vacío; dice qué hace antes de tocar un verso.
- Revisión de las 17 ventanas nuevas (fases 8 a 11) a 375 y 1280 px: sin desbordes horizontales, sin botones de menos de 32 px, sin campos sin etiqueta y sin errores.

## Versión 2.3.0: entrenar (fase 11) — plan 2 completo

- **Oído** (Inicio → «Entrenar el oído», o menú → Practicar): intervalos (subiendo, bajando o juntos), tipos de acorde, progresiones, dictado rítmico y dictado melódico, en tres niveles. Subes de nivel con 8 de las últimas 10 bien, y lo que más fallas sale más seguido.
  - Las progresiones salen de tus canciones y de tus hojas del Escenario: «suenan G – C – D: ¿qué acorde sigue?».
  - El dictado melódico usa frases de la pista abierta, y puedes contestar tocando (micrófono o MIDI).
- **Grábate encima** (menú → Practicar): suena la canción desde el compás del cursor (4, 8, 16 o 32 compases, o la selección) y tú tocas o cantas encima. Al terminar ves:
  - un porcentaje y el desvío promedio;
  - compás por compás, si te adelantaste o atrasaste (en ms), qué nota tocaste en vez de cuál y qué faltó o sobró.
  - Los compases flojos se pueden mandar a Pasajes difíciles. Se descuenta la latencia calibrada, y la octava no importa si cantas.
- El **respaldo .zip** ahora lleva también las ideas del Cuaderno (con su audio).

## Versión 2.2.0: componer y banda (fase 10)

- **Banda virtual**: batería, bajo y acompañamiento que siguen los acordes, en 11 estilos (rock, pop, balada, cumbia, corrido/norteño, bolero, reggae, funk, bossa, blues shuffle, vals/ranchera). El coro suena más lleno, entra con platillo y antes de cambiar de sección hay redoble.
  - En el **Escenario**: elige el sonido «Banda virtual» y el estilo en el menú para ensayar con una hoja. Suena sintetizada, sin bajar nada.
  - En el **editor**: menú → Componer → Banda virtual la escribe en pistas nuevas, nota por nota.
- **De hoja a canción**: menú del Escenario → «Pasar a canción con banda». Crea una canción con la forma (secciones), los compases, el tempo y los acordes de la hoja (con diagramas), más guitarra o piano, bajo y batería del estilo.
- **Taller armónico**:
  - Progresiones por tonalidad y estilo, con la función de cada acorde: tónica, subdominante, dominante o prestado. Incluye pop, balada, ii–V–I, bolero, corrido, norteño, blues de 12, cadencia andaluza, cumbia en menor y préstamos del modo menor.
  - Siguiente acorde después del que va antes del cursor: tres opciones (común, interesante y sorpresa), cada una con su porqué.
  - Tres armonías para tu melodía: sencilla, de la tonalidad y con color (séptimas y dominantes secundarias).
  - Todo se escucha, y se agrega como pista de acordes.
- **Letrista**:
  - Sílabas métricas en español, con sinalefa y la regla del final agudo o esdrújulo, y el acento de cada verso.
  - Esquema de rima: mayúscula consonante, minúscula asonante.
  - Rimas consonantes y asonantes de un diccionario de 147 mil palabras guardado en la app.
  - Compara cada verso con su frase de la melodía (sobran o faltan sílabas, acentos en tiempo débil).
  - Pone la letra bajo las notas con la sinalefa unida (‿) y guarda versiones de la letra para comparar lado a lado.
- **Segunda voz**: terceras arriba o abajo, o sextas abajo, siguiendo la escala de la tonalidad, o un contracanto que responde en los huecos con notas del acorde. Se agrega como pista nueva.
- **Comparar y fusionar versiones**: en Versiones, «Comparar» muestra qué compases cambian. Marcas los que quieres traer de esa versión y lo demás se queda como lo tienes.
- **Partes para la banda**: en Exportar, un PDF por pista con portada (título, instrumento, créditos y cejilla), juntos en un .zip. Con la canción en tu cuenta, también puedes copiar un enlace de solo lectura.

## Versión 2.1.0: componer, capturar ideas (fase 9)

- **Cuaderno de ideas** (Inicio → «Guardar una idea», o menú → Componer): un botón grande para grabar voz, silbido o instrumento. Cada idea se guarda con su tonalidad, su tempo (exacto si grabas con clic, aproximado si no, y lo puedes corregir) y sus notas. Tiene etiquetas (riff, coro, verso, letra, ritmo, melodía, puente), una nota o lugar, y se escucha en bucle. Se convierte en **canción nueva** (con su tempo y armadura), en **pista** de la canción abierta o en **hoja del Escenario** con acordes propuestos para la melodía. La vista **Tablero por tonalidad** junta las ideas que suenan bien juntas. Las ideas se guardan solo en este dispositivo.
- **Escribir cantando** (menú → Componer): eliges 2, 4, 8 o 16 compases, suena un compás de entrada con el tempo y el compás de la canción, cantas o tocas una nota a la vez y queda escrito desde el compás del cursor. El ritmo se ajusta a negras, corcheas o semicorcheas. Si hace falta, la melodía se sube o baja de octava para que quepa en el instrumento.
- **Ritmo: cuantizar, swing y humanizar** (menú → Estructura): cuantizar endereza lo transcrito a negras, corcheas, semicorcheas o tresillos. El swing cambia cómo se tocan las corcheas sin cambiar lo escrito. Humanizar varía la fuerza de cada golpe; el reproductor no permite correr el tiempo de cada nota.
- **Acordes de fácil a difícil**: cada posición dice si es fácil, media o difícil. Se pueden ordenar por dificultad o por traste, y «Usar en toda la pista» cambia el diagrama de ese acorde en toda la canción.
- **Rasgueo por sección**: el patrón se aplica al compás, a la sección donde estás o a toda la pista. Un compás sin acorde sigue con el del anterior, y puedes escribir tu propio patrón.
- **Plantillas de forma** al crear una canción: pop/rock, balada, corrido, cumbia, blues de 12, AABA. Las secciones quedan marcadas y la plantilla dice cuántos compases y cuánto dura al tempo del estilo.
- **Exportar a MusicXML**, para MuseScore, Sibelius, Finale o Dorico. Lleva notas, ritmo, ligaduras, armadura, compás, tempo, repeticiones y casillas, secciones, acordes con su tipo, letra, dinámicas, cuerda y traste, y técnicas de guitarra. Probado: al volver a leerlo se recuperan todas las notas de las tres muestras. El MIDI ya lleva los cambios de sonido y el WAV puede salir por pista.

## Versión 2.0.0: practicar (fase 8) y cierre del diseño (fase 7)

**Practicar** (menú → Practicar):
- **Metrónomo y entrenador** (Ctrl + J): compases mixtos (7/8, 3+2+2/8…), subdivisiones, polirritmos (3 contra 4…), botón Marcar, y un tempo que sube solo cada tantos compases hasta la meta. Con el micrófono te dice si vas adelantado o atrasado (en milisegundos, ya descontada la latencia calibrada), y si quieres solo sube con compases bien tocados.
- **Pasajes difíciles** (Ctrl + P): marcas compases con una nota («la cejilla del puente»), los repasas en bucle empezando al 60–100 % y suben 5 % cada vez que te salen. Los compases que más fallas en Aprender con «Espera» aparecen como sugeridos.
- **Tu rango, tu tono y tu cejilla**: mides tu nota más grave y más aguda cantando (o las eliges). Te dice cuántas notas de la melodía te quedan fuera, los tonos que te quedan mejor y con qué cejilla tocar formas fáciles. Puedes cambiar el tono de toda la canción en un solo paso de deshacer.
- **Mapa de escalas en Aprender**: sobre el diapasón o el teclado se ven las notas de la escala que funciona con el acorde que suena (pentatónica, o el modo según la tonalidad). La raíz va en latón y las notas del acorde en claro. Si la canción no tiene cifrados, el acorde se deduce de lo que suena.
- **Buscar en toda la biblioteca**: canciones y hojas del Escenario por título, letra, sección o acorde. «Fa#m» encuentra también las que dicen «F#m».
- **Versiones con nombre**: filtro «Solo con nombre» y «Comparar» (qué compases cambian respecto de lo actual).
- **Repertorio con tiempos**: cada pieza muestra cuánto dura con su tempo de hoy, y el repertorio su total con la pausa que elijas entre piezas.
- **Pedal Bluetooth**: «Configurar pedal» aprende las teclas de tu pedal; también sirven los botones de pista de los audífonos.

**Diseño (fase 7, cierre):**
- **Atajos editables**: en Atajos de teclado tocas una tecla y pulsas la nueva. Si ya estaba ocupada, las dos acciones intercambian teclas. Las teclas de uso fijo no se pueden reasignar, y hay un botón para volver a los atajos de fábrica.
- **Computadora**: la paleta puede ser un riel de iconos de 64 px. Al pasar el ratón o con el foco, cada icono muestra su nombre y su atajo. El botón Paleta recorre completa, solo iconos y oculta.
- **Modo tocar en el teléfono**: un botón en la barra esconde las herramientas y el teclado, y la partitura ocupa casi toda la pantalla.
- **Escenario con una mano**: barra grande para el pulgar (página atrás, tocar, página adelante), del lado que elijas, y deslizar a los lados para pasar de página. Opción de alto contraste para tocar bajo luces fuertes.
- **Manos 3D con uñas** y piel más cálida, más la opción «Mano chica».
- **Biblioteca**: las listas son filas planas, sin tarjetas dentro de tarjetas, y los botones de la ruta del Escenario son más grandes.

## Versión 1.9.0: diseño «Atril» (fase 7, primer bloque)

- **Paleta Atril**: madera caoba para las herramientas, papel claro para la hoja, verde solo para la acción principal y latón para lo que está sonando. Lo seleccionado se invierte (fondo hueso, letra grafito), así se distingue sin depender del color.
- **Tipografía**: Atkinson Hyperlegible Next en toda la interfaz (legible con poca luz y a distancia) y Petaluma Script, con trazo de mano, para los cifrados del Escenario. Las dos vienen dentro de la app, sin internet.
- **Inicio nuevo**: «Seguir donde te quedaste» con vista previa de tu partitura, pista y compás, y botones Continuar y Escuchar; debajo, qué vas a hacer, tu música y ajustes. Barra inferior fija: Inicio, Biblioteca, En vivo, Aprender.
- **Teléfono**: una sola barra arriba (volver, canción y pista, guardado, pistas, ajustes, menú) y herramientas más compactas. La partitura pasa de ocupar 46 % a cerca de 52 % de la pantalla.
- **Escenario**: el compás que suena se marca en latón y los acordes se ven escritos a mano.
- **Aprender**: en el teléfono los controles se guardan en «Controles»; queda a la vista la pista, reproducir y cerrar, y el diapasón gana espacio.
- **Biblioteca**: buscador con etiqueta y altura cómoda para el dedo.
- Movimiento corto (120, 200 y 320 ms) que respeta «reducir movimiento» del sistema.

## Versión 1.8.2: fase 6 cerrada

- **Congelar por partes:** el audio de cada pista congelada se guarda aparte en el dispositivo (16 bits); en memoria solo queda la mezcla. Si editas una pista, solo esa vuelve a sonar en vivo y las demás siguen congeladas; al congelar otra vez solo se calcula la que faltaba (en una canción de prueba: 7,2 s → 1,9 s). Cambiar compases, métrica o tempo sigue descongelando todo.
- **Pedales ligeros al congelar en el teléfono:** phaser y autofiltro con el vaivén programado en escalones de 25 ms en lugar de muestra por muestra (60 s de audio: 2,7 s → 0,8 s). Al exportar se usa la versión completa.
- **Conflictos por compás en la nube:** si alguien guardó mientras editabas y cambiaron compases distintos, se juntan solos (tu versión de antes queda en Versiones). Si los dos cambiaron el mismo compás, el aviso ofrece juntar y elegir qué queda en los que chocan. Compases agregados o quitados, pistas distintas o cambios de métrica del otro lado siguen con el aviso de siempre.
- **Arranque medido** en cada prueba de humo (hasta ver Inicio). Con el procesador frenado ×4: Inicio en 1,4 s y partitura lista en 1,6 s.

## Versión 1.8.1: escribir sin esperas

Medido en «XD» (4 pistas, 119 compases) con el procesador frenado ×4 para parecerse a un teléfono:

- **De la tecla al dibujo: 330 → 141 ms.** alphaTab dibuja en el mismo hilo: con hilo aparte, cada tecla copiaba la canción entera para mandarla, y eso costaba más que dibujar el renglón que cambió. Abrir la canción también bajó (1,8 → 1,5 s).
- **Deshacer por compases:** escribir notas, duraciones y efectos guarda en el historial solo los compases que cambian, en lugar de pasar la canción entera a JSON después de cada tecla (unos 850 ms en un teléfono). Un traste de dos cifras se deshace de un golpe. Los cambios grandes (compases, pistas) siguen guardando la canción completa.
- **Guardado al dejar de escribir:** se guarda 1,5 s después de la última tecla, en un momento libre, y al salir de la app. El hilo principal queda libre mientras escribes.
- Arreglo: un error del reproductor cuando se pausaba antes de que terminara de cargar el audio.

## Versión 1.8.0: fase 6 del plan 2, primera entrega

- **Buscar y reemplazar** (menú Editar o Ctrl + H): acordes (entiende «F#m» y «Fa#m» como el mismo), trastes (en una cuerda o en todas), notas («Do» en cualquier octava o «Sol4»), efectos (cambiar uno por otro o quitarlo) y textos, en una pista o en toda la canción. Dice cuántas coincidencias hay antes de cambiar y se deshace en un paso.
- **Respaldo automático:** uno por semana dentro del dispositivo (se quedan 4). Desde Respaldo se ve qué trae cada uno y se recupera una sola canción (queda en Versiones; la de ahora no se toca) o una sola hoja (como copia). Se puede apagar.
- **Latencia del audio** (Preferencias → Audio): prueba de 16 clics. Con el número, Tocar en vivo ilumina el compás cuando el acorde se oye, también con audífonos Bluetooth.
- **Tocar sin mirar** (Preferencias → Accesibilidad): vibración en cada tiempo, más fuerte en el primero, en el editor y en Tocar en vivo; y anuncio del compás y la sección para lectores de pantalla.
- **Las anotaciones ✏️ salen en el PDF** del Escenario, cada trazo sobre su compás.
- Arreglo: cambiar las notas de un compás ya no rompe una ligadura que sigue en el compás siguiente.

## Versión 1.7.5: manos 3D anatómicas

- **Modelo real de mano** (WebXR Input Profiles, MIT, 94 KB por mano) con 25 articulaciones. La postura de cada dedo se resuelve con cinemática inversa: la yema llega a su tecla o cuerda dentro de los límites de cada articulación, y la última falange sigue a la anterior como en una mano de verdad. Un dedo nunca mide más de lo que mide.
- **Digitación sin estiramientos imposibles.** La posición de la mano se decide con las notas que se tocan ahora; las ligadas que quedan fuera de alcance se sueltan, y una nota que una mano no alcanza (más de 5 trastes) se marca con «·» sin dedo.

## Versión 1.7.4: teclados bien reconocidos, manos nuevas y afinador

- **Teclados escritos como guitarra.** Guitar Pro a veces guarda un sintetizador o un piano eléctrico como pista de cuerdas (con afinación y tablatura). Aprender ahora reconoce el teclado por su sonido y lo muestra como piano; el selector de modelo tiene «Piano / teclado» para forzarlo. En el menú de la pista aparece «Pasar a teclado», que la convierte a partitura de piano (dos manos si el instrumento las usa) sin cambiar el sonido; se deshace con Deshacer.
- **Manos rehechas.** Cada dedo es un solo tubo liso que se adelgaza hacia la yema, nacen de una fila de nudillos unida al dorso y sale el antebrazo. Los dedos libres quedan relajados y casi paralelos.
- **Afinador** cromático con el micrófono, en Escenario y en Aprender (La4 ajustable).
- **De Escenario a Aprender:** las hojas hechas desde una canción tienen «Practicar en Aprender».
- Vite 7.3.8 y dependencias de desarrollo actualizadas.

## Versión 1.7.3: mano 3D animada

- **Mano izquierda en el mástil** (`src/modules/aprende/hand.ts`): dorso, cuatro dedos de tres falanges con articulaciones y uñas, y pulgar detrás del mástil. Los dedos vienen del lado de las cuerdas agudas, uno por traste desde la posición del índice; el que toca baja a su cuerda y traste, los demás quedan levantados listos; en cejilla el índice se acuesta sobre las cuerdas. Al cambiar de posición la mano se desliza (se interpola cuadro a cuadro).
- **Manos de piano**: derecha e izquierda con cinco dedos; el pulgar se acomoda para que cada dedo caiga en su tecla, y el dedo que toca baja a la tecla (blanca o negra).
- Botón **Mano** para mostrarla u ocultarla. Es semitransparente para que se sigan viendo los puntos y las cuerdas.

## Versión 1.7.2: guitarra eléctrica, bajo eléctrico de 24 trastes y modelos 3D más reales

- **Tres instrumentos de cuerda**, elegidos solos por el sonido de la pista (o en «Modelo»): **guitarra acústica** (cuerpo de ocho con boca, roseta, golpeador, puente de palo de rosa con clavijas, clavijero 3 + 3), **guitarra eléctrica** (cuerpo de doble corte con sunburst, golpeador, tres micrófonos con polos, puente con selletas, perillas, diapasón de arce con puntos negros, clavijero 6 en línea) y **bajo eléctrico** (cuerpo grande azul, dos micrófonos, clavijero 4 en línea, **24 trastes** por omisión). «Trastes» elige 20, 21, 22 o 24.
- **Más reales** (`src/modules/aprende/models.ts`): luz de estudio con reflejos (barniz, cromo y trastes brillan), maderas con veta dibujada por código, cuerdas entorchadas las graves y lisas las agudas, trastes redondeados, cejuela de hueso, mástil redondo, fondo en degradado. Piano con teclas redondeadas de marfil y ébano y mueble negro brillante; batería con cascos lacados, aros y tensores cromados, platillos de bronce con surcos, atriles y alfombra.
- Todo sigue hecho con código: no se descargan modelos ni hay licencias de terceros.

## Versión 1.7.1: Aprender v2 — técnicas, batería, modo espera y progreso

- **Técnicas en el mástil**: junto al punto sale su marca — `PM` palm mute, `×` nota muerta, `◇` armónico, `↑½`/`↑1` bend (el punto se corre como la cuerda estirada), `/` slide, `h`/`p` ligados, `~` vibrato.
- **Batería**: kit en 3D (bombo, caja, hi-hat, dos toms, tom de piso, crash, ride y percusión); cada golpe ilumina y hace rebotar su pieza (notas GM y articulaciones de Guitar Pro).
- **Modo espera** («Espera»): la partitura se detiene en cada golpe de tu pista hasta que lo tocas, por **MIDI** (acordes completos) o por el **micrófono** (una nota a la vez, con YIN). Tu pista se silencia para que la toques tú; las demás siguen sonando. Dice qué tocar y, si fallas, qué oyó.
- **Progreso por compás**: en el modo espera, cada compás anota si salió limpio (todo al primer intento) y a qué velocidad; se ve «X/119 compases limpios a 100 %» y un botón «Repasar» que pone en bucle el tramo que más cuesta. Se guarda por canción y pista en el dispositivo.
- Pendiente de la fase 5: la mano 3D animada y el reconocedor de acordes escritos a mano (este espera las hojas de Brayand para medirse).

## Versión 1.7.0: Aprender (instrumento en 3D)

Inicio → **Aprender** (o menú → Vista → «Aprender: instrumento en 3D») pone el instrumento en 3D junto a la partitura: arriba en el teléfono, a la derecha en la computadora. Módulo aparte (`src/modules/aprende/`, Three.js 0.187, MIT) que se baja solo al abrirlo.

- **Guitarra y bajo hechos con código** según la afinación de la pista (cuántas cuerdas, qué notas, 22 o 20 trastes): diapasón que se ensancha, trastes con la escala real, marcas, números de traste, cuerdas más gruesas las graves. **Piano de 88 teclas** con mano derecha (azul) e izquierda (verde); con sistema de dos pentagramas, cada pentagrama es una mano.
- **Mientras suena** (pulso de alphaTab, `activeBeatsChanged`): punto en cuerda y traste con el número de dedo y un color por dedo (1 índice azul, 2 medio verde, 3 anular naranja, 4 meñique rojo, 0 al aire gris); la nota siguiente se ve transparente; la cuerda que suena vibra y se ilumina; cejilla como barra; flecha de rasgueo en acordes. Sin reproducir, muestra el golpe donde está el cursor.
- **Dedos calculados** (`fingers.ts`): para cuerdas, la posición de la mano que menos estira y menos salta en toda la pista (programación dinámica), con cejilla cuando el índice pisa varias cuerdas; para piano, dedos 1–5 por mano según el orden y la posición. Pruebas con Do y Fa con cejilla, pentatónica en el traste 5 y escalas de piano.
- **Vistas**: «Como tablatura» (agudas arriba, como se lee la tab), «Como lo ves tú» (graves arriba, desde donde tocas) y «Diapasón» (de cerca, sigue a la mano); en teléfono angosto se ve el tramo del mástil donde va la mano. Piano: «Teclado entero» o «Sigue la mano». **Zurdo** en espejo.
- **Práctica**: velocidad de 25 % a 150 % y «Subir sola» (+5 % cada vuelta del bucle de la selección, hasta 100 %). Se dibuja solo cuando algo se mueve, con tope de 30 cuadros por segundo en teléfono.
- La batería y la mano animada llegan en la fase 5.

## Versión 1.6.5: cifras de otros lados y calcar fotos

- **Cifras con acordes sobre la letra** (Cifra Club, Ultimate Guitar, WhatsApp, bloc de notas): al pegarlas en el editor se ofrece convertirlas; también al abrir un .txt. Cada acorde queda como un compás (o lo que marquen las barras «|»), la letra se reparte bajo su acorde cortando en la palabra donde cae, y «Intro», «Verso», «Coro», «Puente»… se vuelven secciones. `lyricSheetToChart` en chart.ts; un acorde solo cuenta si se ve como acorde («Coro», «Amor», «Dame» no).
- **PDF de otros programas**: si no lo hizo MusicFees, se leen sus renglones de texto con pdf.js (columnas por el ancho mediano de letra) y se convierte igual. Los PDF escaneados o fotos no traen texto: para eso está calcar.
- **Calcar desde una foto** (primera versión): en el editor, «📷 Calcar desde una foto de tu hoja a mano» deja la foto arriba (acercar, alejar, cambiar, quitar) mientras escribes la hoja. La foto se reduce a 1600 px (JPEG) y viaja con la hoja, la copia y la nube. El reconocimiento automático de lo escrito a mano se medirá con tus hojas antes de prometerlo.
- Arreglo: una hoja con «Título:» vacío tomaba el renglón de abajo como título.

## Versión 1.6.4: conteo 4·3·2·1, acordes que suenan y hojas en la nube

- **Conteo de entrada** antes de reproducir, con número grande en pantalla (4, 3, 2, 1 en 4/4; 3, 2, 1 en 3/4; 2, 1 en 6/8 a la negra con puntillo) y clic. Se activa o desactiva con el botón «4·3·2·1» de la segunda fila (también en el menú ⋯).
- **Se escucha el acorde de cada compás**: rasgueo con la figura de guitarra elegida más la fundamental grave. En compases con «/», «%» o «~» sigue sonando el acorde anterior; «N.C.» y los multicompases callan; los golpes `G!` suenan cortos. El sonido por omisión ahora es «Clic y acordes».
- **Hojas y repertorios en la nube** (migración 007, tabla `mf_stage`, solo su dueño la ve): con sesión iniciada, Tocar en vivo sincroniza al abrir y sube cada cambio; gana lo guardado más recientemente (también en la base: un dispositivo atrasado no pisa lo nuevo) y los borrados viajan como lápidas. Sin sesión todo sigue en el dispositivo. Límite 3000 por cuenta.
- **Historial de tocadas**: cada repertorio anota cuándo se tocó (una vez cada 3 horas) y lo muestra en su pantalla.

## Versión 1.6.3: anotar a mano sobre la hoja

- **✏️ Anotar** en el escenario: trazos con el dedo o el ratón en rojo, azul, verde o ámbar, fino o grueso, y flechas. Con lápiz (stylus) se dibuja siempre, sin activar nada. Deshacer, Borrar todo y Listo.
- Cada trazo queda pegado al compás donde empezó (`src/modules/escenario/ink.ts`): sigue en su lugar al cambiar el tamaño de letra, girar el teléfono o subir de tono. Se ven también en la vista de la hoja, viajan en «Enviar copia» y en el respaldo. Todavía no salen en el PDF.

## Versión 1.6.2: tempo en vivo, golpes y cortes, PDF que se reabre

- **Tempo de hoy** en el escenario (botón ♩ en la segunda fila, junto a Tono y el candado): −5, −1, +1, +5, **Marcar** (toca 3 o más veces al pulso y toma la mediana) y Original. Se guarda con la hoja, mueve en la misma proporción los cambios de tempo de adentro y lo usan el reproductor y el contador de multicompás. El botón se pone ámbar cuando no es el tempo de la hoja.
- **Golpes y cortes dentro del compás**: `G!` golpe (acento corto, en rojo con «>»), `_` un tiempo de silencio (𝄽), `~` sostener. El reproductor da el golpe y calla en los silencios. Botones en el editor y renglón nuevo en la ayuda.
- **Exportar a PDF vectorial** (fase 3): líneas y texto, nítido a cualquier tamaño, con el tono y tempo de hoy, notas, ruta, casillas, repeticiones y letra. Lleva la hoja guardada dentro: «Abrir archivo» con ese PDF la recupera editable (con tono y tempo). «Imprimir» sigue en el menú.
- **Abrir archivo** acepta también Guitar Pro (.gp3–.gp, .gpx), MusicXML y alphaTex: escribe la hoja con sus acordes y secciones sin agregar la canción a la biblioteca.

## Versión 1.6.1: Tocar en vivo, lo que pidió la primera prueba

- **Hoja más ordenada**: cada renglón es una banda con línea arriba y abajo y espacio entre renglones (las barras ya no se juntan en columnas); compases alternados en dos tonos de papel; en un compás con varios acordes, cada acorde va en su cajita y el tamaño se calcula para que quepan sin encimarse.
- **Reproducir (▶)**: el compás y el acorde que suenan se marcan en amarillo, a tempo, con un compás de entrada; respeta repeticiones, casillas, D.S./D.C., al Coda y Fine; los compases compuestos (6/8…) van a la negra con puntillo. Empieza en el primer compás que se ve. La hoja sigue al cursor, pero si la deslizas tú, se queda donde la dejaste unos segundos. Sonido: clic, acordes (rasgueo con la figura elegida), los dos o nada. Con «Encadenar: sí» pasa sola a la siguiente pieza.
- **Candado que ya no encierra**: Atrás, reproducir, tono y el menú siempre funcionan. El candado solo evita que un roce abra figuras o multicompases; con él, la orilla de la hoja pasa página. Se quita tocándolo dos veces.
- **Botón Atrás del teléfono y del navegador** (`src/ui/nav.ts`): regresa a la pantalla anterior en toda la app (figuras → hoja → lista → Inicio; ventanas; editor → Inicio). En Inicio, Atrás sale (en Android la app se minimiza).
- **Tono**: −1, −½, +½, +1 y «Original», en la hoja y en el escenario; escribe los acordes como en la tonalidad nueva (Fa, Si♭… con bemoles; Mi, Si… con sostenidos) y muestra «Mi mayor → Fa mayor». Se guarda con la hoja y viaja en la copia. En el editor, «Dejar así en el texto» reescribe los acordes.
- **De la biblioteca a Tocar en vivo**: botón 🎤 en cada canción de Mis canciones, y «Desde una canción de mi biblioteca» dentro de Tocar en vivo. Si la canción no tiene acordes, la hoja trae sus secciones y compases para llenarlos. La hoja queda independiente para editarla a tu gusto.
- Modo noche (hoja en negativo) en el menú ⋯ del escenario.

## Versión 1.6.0: Tocar en vivo (Escenario v1)

Inicio tiene ahora tres caminos: **Componer**, **Tocar en vivo** y **Aprender** (este llega en la fase 4). Tocar en vivo es un módulo aparte (`src/modules/escenario/`) que se carga solo al abrirlo.

- **Hojas de cifrado escritas como texto** (se copian y se mandan tal cual): `Título:`, `Tono:`, `Tempo:`, `Compás:`, `Encadenar: sí`; `[IN] G / D7 / | % | D7 :|| x2`; casillas `1.` `2.`; multicompás `r16 "Marimba"`; marcas `@segno @coda @fine @ds @dsalcoda @dc…`; cambios `3/4` y `q=140`; texto `"corte"`; letra `> uno | dos`; notas de sección `! Entra el bajo`. Acordes en inglés o en Do Re Mi («Solm7», «Fa#»), con alias (Δ, ø, °, -7, sus, add9…). Lo que no entiende se señala con su renglón. Ayuda dentro del editor.
- **Editor con vista en vivo**: botones de símbolos, Enter en un renglón de compases avanza al siguiente compás y un segundo Enter abre renglón. Notas para en vivo con negritas, cursivas, listas y color (se limpian al guardar).
- **Dibujo propio** (HTML, no alphaTab): acordes grandes que se ajustan al ancho del compás, barras de ritmo, %, repeticiones, casillas, multicompás, secciones en recuadro, segno/coda, letra. Así se evitan las 4 fallas que alphaTab tenía con estas hojas (multicompás que se tragaba acordes, acordes chicos, rótulos encimados y un compás por renglón en el teléfono).
- **Tocar un acorde** muestra sus figuras de guitarra (calculadas), bajo (raíz, quinta y octava, respeta `/bajo`) y piano (fundamental e inversiones), suenan al tocarlas, y la figura de guitarra elegida queda en la hoja.
- **Ruta de la pieza** arriba (IN ×2 → A → … → D.S. al Coda) que marca la sección en la que vas.
- **Escenario con candado**: pantalla encendida, letra más grande o más chica, pedal Bluetooth o teclado (flechas, AvPág, espacio) y toques en la orilla para pasar página y pieza; el candado se quita con pulsación larga. Tocar un multicompás cuenta los compases a tempo (con clic opcional, 6/8 a la negra con puntillo) y avisa 4 antes.
- **Repertorios**: lista ordenada de hojas con fecha; se toca de corrido con la siguiente pieza asomada al final; «Dejar listo sin internet» pide al navegador no borrar los datos y revisa que la app abra sin conexión.
- **Puente desde una canción**: «Desde la canción abierta» escribe la hoja con los acordes y secciones del análisis (o los acordes escritos en la partitura).
- **Enviar copia** (.mfhoja; quien la recibe tiene su copia independiente), **Exportar a PDF** (imprimir), duplicar y borrar. Las hojas y repertorios viajan en el respaldo .zip.
- Pruebas: 8 de lectura de hojas, acordes, figuras, puente y copias; la prueba de humo en Chrome abre el ejemplo, toca un acorde y verifica que la hoja vuelve con el respaldo.

## Versión 1.5.5: piano en dos pentagramas y fin de la fase 1

- **Sistema de piano**: Piano, Piano brillante, Rhodes y Piano FM nacen con dos pentagramas (Sol arriba, Fa abajo). Botones **Der. / Izq.** para escribir en cada mano (el teclado en pantalla baja a la octava 2 en la izquierda); tocar una nota del pentagrama de abajo lleva ahí el cursor. Menú de la pista: «Sistema de piano (dos pentagramas)» parte una pista de teclado existente por el Do central, y «Juntar en un pentagrama» lo deshace. Por dentro, la mano izquierda son las voces 5–8 de la pista (`voiceAt`, `voiceIds`, `VOICES_PER_STAFF` en `model.ts`), así deshacer, copiar y pegar, compases, el dúo y Guitar Pro funcionan igual (prueba nueva).
- **«Percusión latina» que aparecía sola**: en Ajustes, el selector de sonido de la batería tenía dos opciones con el mismo programa (0) y el navegador marcaba la última; toda batería estándar se veía como «Percusión latina». Ahora hay una opción por programa (las piezas latinas siguen en cualquier kit).
- **Transcriptor con sensibilidad alta**: sobre fuentes separadas, arriba de 60 la sensibilidad sube mucho más despacio (con 80 la guitarra separada llegaba a triplicar sus notas con ruido). Hasta 60, la mezcla sin separar y la batería no cambian.

## Versión 1.5.4: política de seguridad de contenido y acciones fijadas

- **CSP** en la web y la app de Android (no en el artefacto de Claude; `vite.config.ts`): solo código de la propia app y WebAssembly de los modelos; conexiones solo a la app, a Supabase y a la web publicada. Un script incrustado o una conexión a otro sitio se bloquean (comprobado).
- La **prueba de humo** ahora también reproduce con el sintetizador y con el motor de estudio, y falla si la CSP bloquea cualquier cosa.
- **Acciones de GitHub fijadas por commit** (S9): `checkout`, `setup-node`, `setup-java`, `setup-python`, `upload-artifact`, `upload-pages-artifact` y `deploy-pages` con su SHA y la versión en comentario.
- Regla para los módulos nuevos (Escenario, Aprende): cada uno en `src/modules/<módulo>/`, cargado con `import()` al abrirlo, para no hacer más pesado el arranque (hoy: alphaTab 1,2 MB + interfaz 446 KB; PDF, efectos, exportar y transcripción ya se cargan al usarse).

## Versión 1.5.3: dúo en vivo cerrado, llave de firma nueva y avisos de conexión

- **Canal en vivo con llave** (`supabase/migrations/006_canal_en_vivo.sql`, aplicada): el canal del dúo se llama `mf-song-<id>-<llave>`; la llave la da la base solo a quien tiene acceso y cambia al quitar un enlace o al reclamar una canción. Antes, con solo saber el id se podía entrar al dúo.
- **Lo que llega del dúo se revisa** antes de aplicarlo (`src/collab/guard.ts`: tipo de operación conocido, números razonables, tamaños con tope); si algo no aplica, se recarga la canción de la nube en vez de dejarla a medias.
- **Llave de firma**: los APK se firman con la llave privada de GitHub Secrets (comprobado: huella SHA-256 F4:60:7A…5E:BA). La llave vieja (pública) se quitó del repositorio; sin los secretos la compilación se detiene con un aviso. El .aab usa la misma llave si no hay llave de subida para Play.
- **Sin conexión**: la barra dice «Sin conexión · se guarda en este dispositivo» y, al volver la red, se sube lo pendiente.
- **Primera visita**: la recarga única del service worker espera a que dejes de escribir y guarda antes (probado: las notas escritas durante la carga se conservan).

## Versión 1.5.2: «Ajustes» y escritura más ligera

- El botón «Sets» ahora se llama **Ajustes** (ventana, textos y ayuda). «Tablatura» y «Partitura» usan el verde de la app en vez del azul viejo.
- **La tecla responde antes**: con «RelaF ed 6» (5 pistas, 106 compases) cada tecla bloqueaba la página 50–90 ms; ahora 6–24 ms. El dibujo de varias teclas en el mismo cuadro de pantalla se hace una sola vez (`Engine.flushRender`), y tocar o poner bucle lo hace al momento si quedaba pendiente.
- **Guardar congela menos**: la canción se pasa a JSON sin la función de reemplazo de alphaTab (mismo texto exacto, comprobado en las pruebas con las plantillas y las tres muestras): 30–45 % menos tiempo en Node y 26 % menos en el navegador.

## Versión 1.5.1: tipografías propias, prueba de humo antes de publicar y administración más segura (fase 1, primer bloque)

- **Tipografías dentro de la app** (Barlow, Barlow Condensed, JetBrains Mono y Noto Music, licencia OFL, vía Fontsource): ya no se piden a Google Fonts; se ven igual sin internet y la app no avisa a Google cada vez que abre. Agregadas a Licencias.
- **Prueba de humo en Chrome** (`tests/e2e/humo.mjs`) dentro del workflow de Pages: a 390 y 1366 px abre la app, escribe tres notas, guarda, recarga, descarga un respaldo y lo restaura en un navegador vacío. Si algo falla, no se publica.
- **Errores de audio al escribir**: alphaTab 1.8.4 arrancaba o paraba dos veces la misma fuente de audio cuando cada nota suena al escribirla (ya pasaba en 1.4.6); se ignoran esos dos errores inofensivos del navegador.
- **mf-admin**: contraseñas de al menos 10 caracteres, responde solo a la web y a la app (no a cualquier sitio), no manda errores internos a la app y deja registro de cada acción de administrador. Hay que volver a publicar la función en Supabase.
- **Migración 005 corregida antes de aplicarla**: la cuota de 120 MB mide el espacio real en disco (Postgres comprime: 207 MB de texto ocupan 9 MB) y el tamaño máximo por canción sube de 8 a 20 MB de texto (ya había canciones de 12 MB que no se podían guardar con la función de guardado). Aplicada en la base el 17 dic 2026.

## Versión 1.5.0: respaldo completo, enlaces que se pueden quitar y guardado sin pisar cambios (fase 0 del plan)

- **Respaldo (.zip)** en Archivo → Respaldo y en la Biblioteca: todas las canciones del dispositivo, versiones, papelera, carpetas, etiquetas y preferencias en un archivo. Restaurar no borra nada: si una canción está en los dos lados se queda la guardada más recientemente. Zip propio sin dependencias (`src/collab/zip.ts`, deflate del navegador, CRC comprobado).
- **Enlaces del dúo con llave** (`supabase/migrations/005_enlaces_revocables.sql`): el enlace ahora es `#/s/<canción>/<llave>`. El dueño elige «Editar contigo» o «Solo ver y escuchar» y puede **quitar** cualquier enlace en Compartir. Sin llave, una canción con dueño ya no se abre ni se sobrescribe. Las canciones viejas sin dueño siguen abriéndose con su enlace.
- **Guardado sin pisar cambios**: la nube compara la versión que abriste; si alguien guardó antes, la app pregunta: abrir la de la nube (la tuya queda en Versiones), guardar la tuya como canción nueva o reemplazar. En el dúo, el anfitrión avisa cada versión guardada para que el relevo no choque.
- **Crear en la nube pide cuenta**, con tope de 300 canciones y 120 MB por cuenta (canciones + versiones), para no llenar el plan gratis de Supabase. Sin cuenta todo se guarda en el dispositivo.
- **APK**: versión real en Android (la de `package.json` más el número de compilación); llave de firma desde GitHub Secrets (`MF_KEYSTORE_B64`, `MF_KEYSTORE_PASSWORD`); sin esos secretos se usa todavía la llave vieja del repositorio, solo para la transición. Sin copia automática de datos a la nube de Google (`allowBackup=false`).
- La versión que se muestra en Inicio y en Acerca de sale de `package.json`. dompurify actualizado (aviso de seguridad de jspdf).
- La app 1.4.x sigue funcionando con la base migrada (abre y guarda; ya no crea canciones sin cuenta), y 1.5.0 funciona con una base sin la migración 005 (enlaces sin llave, como antes).

## Versión 1.4.6: claves y transposición según cada instrumento

- Batería y percusión: clave neutra (antes salía clave de sol); las canciones ya guardadas se corrigen al abrirlas.
- Bajo eléctrico, bajo de 5, tololoche y guitarrón: la partitura sobre la tablatura va en clave de Fa (escrita una octava arriba de como suena, como se acostumbra).
- Viola: clave de Do en 3.ª.
- Ukulele y mandolina se escriben como suenan (antes una octava arriba, como la guitarra); guitarra, requinto, vihuela, bajo sexto y banjo siguen escritos una octava arriba.

## Versión 1.4.5: cualquier kit acepta batería y percusión latina

- En una batería normal se pueden escribir congas, bongós, timbales, güiro, maracas, claves, shaker, triángulo…; y en «Percusión latina», bombo, caja, hi-hat, toms y platillos. La pieza que el kit no tenía se agrega a la pista al usarla (también desde un teclado o pad MIDI).
- En la barra de batería: las piezas básicas del kit y las que ya usa la canción a la vista; todas con «Más piezas».

## Versión 1.4.4: la batería ya no sale en silencios

- Causa (encontrada con los datos de una transcripción real desde el teléfono): con el kit «Percusión latina» la pista no tenía bombo, caja, hi-hat ni platillos, y las notas que no tenían pieza en el kit se descartaban: 1400 golpes → 0 en la partitura, solo silencios con el ritmo. Ahora, si el kit no tiene una pieza, se agrega la pieza GM (con su línea y cabeza del pentagrama de percusión) en vez de perder la nota. Vale también al pegar entre kits distintos.
- No dependía de la sensibilidad.

## Versión 1.4.3: la transcripción ya no se pierde

- **Se guarda en cuanto termina:** si «Crear la canción» falla por memoria o el teléfono cierra la página, en Transcribir audio aparece «Última transcripción → Abrir resultado» para crearla sin volver a esperar.
- En el teléfono se suelta el audio decodificado (cientos de MB en una canción completa) antes de armar la partitura.
- **Comprobación al crear:** si una parte con notas (p. ej. la batería) llega a la partitura casi vacía, la app lo avisa y guarda el detalle; «Descargar datos de la transcripción» entrega un .json con el que se puede reproducir exactamente la falla.

## Versión 1.4.2: auditoría de uso real, bucle de la selección y escritorio tipo Guitar Pro

- **Reproducir la selección:** con compases o notas seleccionados, ▶ toca solo esa parte y se detiene al final. Con **⟲ Repetir** (nuevo botón junto a ▶, o Ctrl + L) la repite en bucle, para estudiar por compases. Sin selección suena toda la canción. La pantalla del transporte muestra «⟲ 3–5» mientras haya una parte elegida.
- **Teléfono:** una sola fila de herramientas (deshacer, rehacer, teclado y las cuatro paletas); lo demás en **⋯ Más herramientas**, con rótulos Escritura / Vista / Reproducción. Botones de al menos 40×44 px. Los avisos salen sobre las herramientas, ya no encima del título.
- **Paletas:** Esc las cierra y la partitura deja espacio para ver la nota que la paleta taparía.
- **Escritorio:** la paleta lateral se oculta o muestra con «Paleta» (la hoja se agranda) y las **pistas quedan acopladas abajo** como en Guitar Pro 7: nombre, silencio, solo, volumen, paneo y opciones; «Tracks» las muestra u oculta y «Mezclador» abre el panel completo.
- Un solo color de marca (lo elegido en verde), selector de archivos en español, «Solo en esta computadora» en PC, sin «Guardado» repetido, crédito de alphaTab discreto, cursor de edición más visible y «Congelar todas menos…» oculto cuando solo hay una pista.
- Arreglo: al agrandar la zona de la partitura alphaTab 1.8.4 fallaba al redibujar (error «topEffects»); ahora se redibuja completo.

## Versión 1.4.1: botón «Atrás» en todas las ventanas

- Cada ventana que abres desde otra trae **‹ Atrás** arriba a la izquierda (con el nombre de la ventana anterior en PC): regresa a donde estabas, con su contenido actualizado, en vez de cerrar todo.
- **Esc** también regresa un paso; la **X** cierra todo de golpe.
- Funciona en menú → módulos (Sonido y estudio → Masterizado → atrás), pistas → opciones de pista, sets → biblioteca de plugins, inicio → preferencias, etc.

## Versión 1.4.0: escritorio estilo Guitar Pro, logo nuevo y examen con grabaciones reales

- **Escritorio (≥ 1024 px):** distribución tipo Guitar Pro 7. Barra superior con la marca, el transporte y una «pantalla LCD» verde al centro (pista, compás, tiempo, tempo); Tracks y Sets a la derecha; herramientas como paleta fija a la izquierda (Escritura, Vista y edición, Reproducción); la partitura como hoja sobre un escritorio gris; Tracks y Sets como paneles laterales que no tapan la hoja. En el teléfono, la misma distribución de siempre.
- **Logo** redibujado en vector (nota con ondas, verde y crema); íconos de app, favicon y lanzador de Android.
- **Android 15+:** la app se dibuja debajo de la barra de estado; ahora toma el alto real de la barra (env() o las variables que inyecta Capacitor) para que la parte superior de las ventanas no quede tapada.
- **Examen con grabaciones reales** (46 canciones de bandas, tablaturas alineadas nota por nota): la app acierta 18,7 % de las notas de guitarra/teclado y 34,7 % del bajo (contra 33–37 % y 51–70 % en audio exportado de Guitar Pro). El modelo de notas afinado en la 1.3.8 con audio de Guitar Pro **empeoraba** con grabaciones reales (18,7 → 17,2 %), así que se vuelve al Basic Pitch original. MuScriptor small (no incluido; licencia no comercial) da 30,1 % de notas, 41,1 % de bajo y 61,7 % de duraciones correctas en las mismas grabaciones.

## Versión 1.3.10: plugins sin internet

- **Sonido y estudio → Plugins sin internet:** descarga de una vez todos los plugins (520 archivos, 49 MB) al almacén de la app; después funcionan sin conexión. Los que ya se usaron con internet también quedan guardados solos. Probado sin red en el navegador: los 520 archivos se sirven y los 27 módulos de plugin cargan.
- Arreglo en el service worker: lo guardado se busca sin importar el encabezado `Vary` (sin esto, los módulos JavaScript importados sin red podían no encontrarse aunque estuvieran guardados).
- En la app de Android los plugins de la comunidad todavía se cargan del sitio publicado (necesitan internet).

## Versión 1.3.9: transcribir sin internet de verdad

- **Arreglo:** sin conexión no se podía transcribir aunque la app abriera. El service worker dejaba fuera todo lo que está en `models/`, incluido el modelo de notas (Basic Pitch) y su motor WebAssembly, que no forman parte de los paquetes descargables. Ahora, al instalarse, guarda la app completa (`precache.json`: código, fuente musical, modelo de notas y motor) y los modelos chicos se guardan también al usarse. Probado en el navegador sin red: abre, «Rápida» transcribe y «Fiel» transcribe (después de haber bajado una vez sus modelos de separación con internet).
- Para que se active, abre la app una vez con internet (se instala el service worker nuevo y guarda todo).

## Versión 1.3.8: modelo de notas afinado con tus partituras y tablaturas desde PDF

- **Reconocedor de notas afinado para guitarra, piano y «lo demás» separados.** Las capas finales de Basic Pitch (decisión de nota y de ataque, 9 003 parámetros) se entrenaron con las pistas separadas de 39 obras de Brayand y sus partituras, ancladas a los pesos originales. Medido en las 9 obras que el modelo no vio (dos ventanas): notas acertadas 33,1 → 34,2 % y 32,3 → 34,2 %, duración correcta 47,7 → 52,8 % y 42,6 → 47,3 %, notas largas partidas 70 → 56 % y 71 → 55 %. Costo: más notas repetidas juntadas (14 → 26 % y 14 → 21 %) y raíz de acordes −1,3 / +0,2. Bajo, batería, voz y «Rápida» siguen con el modelo original (en la mezcla el afinado empeora, así que no se usa ahí). Pesa 0,7 MB más.
- **Importar tablaturas en PDF** (Importar archivo → .pdf): en los PDF exportados por un programa (Guitar Pro, MuseScore, TuxGuitar…) los números de la tablatura son texto, así que se leen exactos con pdf.js, sin reconocimiento de imagen: cuerdas, trastes, compases, acordes, ligaduras y notas muertas. Medido con PDFs generados desde 8 obras: 85–100 % de lo leído es correcto y se encuentra el 79–99 %. El ritmo se estima por el espaciado y queda aproximado. Los escaneos y fotos todavía no.
- **Alineación fina del corpus:** las partituras se ajustan al audio nota por nota (ataques escritos sobre un ataque real 38 → 64 %). Con la regla corregida, la misma app mide bajo 34,9 → 51,1 % y notas 28,3 → 37,0 % en las 39 obras: buena parte del error que se culpaba al transcriptor era desfase de la medición.
- Medido y **no publicado:** segundo entrenamiento de Demucs con Slakh (igual que el original en 39 obras reales); afinar todo Basic Pitch y no solo las capas finales (mejor en la validación por cuadros, peor en la transcripción completa: notas 33 → 29 %).

## Versión 1.3.7: pistas importadas con varios instrumentos y corpus de medición más grande

- **«Trae varios»** en las pistas ya separadas (Moises, BandLab, UVR…) y la opción «Varios instrumentos mezclados»: varias guitarras o teclados se reparten en pistas (ritmo/punteo, acordes/melodía); voz con coros o mezclas se reparten por timbre; de una pista mezclada solo se toma el instrumento que no vino aparte. Medido (piano dentro de «lo demás»): sin la casilla el teclado desaparecía; con ella vuelve como pista propia con la misma calidad de notas que si viniera separado (33,6 % contra 32,9 %).
- **Corpus de Brayand alineado:** 49 pares partitura–audio (de 51 .gp y 61 audios), con un mapa tiempo-partitura → tiempo-audio por DTW (croma y ataques), así las obras con otro tempo (Answer ×0,94, erer ×1,04…), con final distinto o que cubren solo una parte no se descartan. 39 obras nuevas entran al evaluador.
- **Validación de la 1.3.6 en las 39 obras nuevas:** la sensibilidad 0,7× en fuentes separadas no empeora nada y mejora lo sostenido (notas largas partidas 71 → 62 %, duración correcta 46,6 → 50,7 %).
- Medido y **no activado** (no gana todavía): técnicas de guitarra por curva de afinación (bends, vibrato, slides, ligados, palm mute), unión de notas sostenidas por energía, ajustes del reconocedor de acordes (±1 punto contra los acordes escritos).

## Versión 1.3.6: Fiel con menos notas de más y pulso con red neuronal (opcional)

- **Fiel escribe menos notas fantasma.** Sobre las fuentes separadas, el modelo de notas oía también los restos de la separación y escribía notas de más; por eso «Rápida» a veces sonaba más limpia aunque acierta mucho menos (bajo 38 % contra 71 %, notas en la pista correcta 6 % contra 80 %). Ahora la sensibilidad sobre fuentes separadas es 0,7 × la elegida, y lo que se coló de una fuente a otra (misma nota, mismo momento) queda solo donde suena más fuerte. Medido con las partituras de Brayand: notas acertadas 33,6 → 35,5 % y 29,4 → 31,8 % (fragmentos no vistos), reparto 79,9 → 81,0 % y 75,0 → 75,9 %.
- **Pulso y compás con Beat This!** (CPJKU, MIT; casilla «experimental» en Calidad, descarga 41 MB una vez). Marca mejor los pulsos (+2 y +6 puntos), pero en canciones no vistas pone peor el inicio del compás (−10) y en shuffle cuenta 1,5 veces el tempo. Por eso no está activado de fábrica. El espectrograma que necesita lo calcula MusicFees (igual al original con diferencia de 0,00004) y los pesos van en float16 (41 MB en vez de 82, mismo resultado).
- **Kit de entrenamiento** más robusto: solo canciones completas de Slakh y sin caerse por pistas más cortas que la mezcla.

## Versión 1.3.5: separación más rápida, varios núcleos, sin internet y kit para entrenar

- **Ya no se queda en «Preparando la separación en 6 fuentes»**: Demucs separa en trozos de 3,9 s (antes 7,8 s), que gastan la mitad de memoria (≈1,6 GB en vez de 2,9 GB) con la misma calidad medida en las partituras de Brayand. Los teléfonos usan Demucs solo si declaran 6 GB de memoria o más; si la separación deja de avanzar 3 minutos, la app cambia sola a MDX-Net y lo recuerda.
- **Varios núcleos**: un service worker activa el aislamiento del navegador (COOP/COEP), que permite que el separador use hasta 6 núcleos (todos menos uno). Medido en esta computadora de 2 núcleos con 24 s de audio: Fiel 202 s con 1 núcleo → 133 s con 2.
- **Fiel (rápida)**: la misma separación en 6 fuentes con menos solapamiento entre trozos y la batería de Demucs (sin el segundo separador): 76 s para los mismos 24 s, 29 MB menos de descarga. Lee un poco peor el hi-hat y la caja.
- **Sin internet**: tras la primera visita y la primera descarga de modelos, la app abre y transcribe fuera de línea.
- **Kit para entrenar el separador con Slakh2100** (CC BY 4.0) en Kaggle gratis: `scripts/train/` (ver su README). Probado solo con datos de prueba; los pesos actuales siguen siendo los originales de Demucs hasta que unos entrenados demuestren mejora con partituras reales.

## Versión 1.3.4: dile qué instrumentos hay, usa pistas ya separadas y cambia cualquier pista de instrumento

- **Qué instrumentos tiene la grabación** (Transcribir audio, opcional): voz, batería y bajo (sí/no), cuántas guitarras (0–3), teclados (0–2) y vientos, cuerdas o sinte con melodía (0–3). No se inventan partes que no existen y las notas se reparten entre las pistas indicadas: con 2 guitarras sale «Guitarra 1 (ritmo)» y «Guitarra 2 (punteo)»; con 3, el ritmo se divide en grave y agudo. Medido con las partituras de Brayand (indicación tomada de cada .gp): notas en la pista correcta 77 → 80 % y, en fragmentos no vistos, 68 → 75 %.
- **¿Ya tienes las pistas separadas?** Sube las de Moises, BandLab Splitter, Ultimate Vocal Remover u otra app (voz, batería, bajo, guitarra, piano, lo demás; el tipo se adivina por el nombre del archivo y se puede corregir). MusicFees transcribe cada una con su papel, sin volver a separar: 20 s de 4 pistas en 12 s.
- **Cambiar instrumento** (mantén presionada la pista): cualquier pista a cualquier instrumento, aunque sea de otro tipo — una guitarra a piano para oírla y leerla como teclado, o un piano o una voz a guitarra o bajo para verla en tablatura. Las notas se conservan; al pasar a cuerdas se elige la afinación que mejor acomoda la parte, lo que no cabe se mueve de octava y la digitación sale del algoritmo del transcriptor. Opción para conservar el sonido y solo cambiar cómo se escribe. En Sets → Pista, las pistas sin tablatura tienen «Ver en tablatura de guitarra» y «De bajo».
- **Tablatura de texto**: la batería, con el número General MIDI de cada pieza en cada golpe (36 bombo, 38 caja, 42 hi-hat…); piano, voz y demás como tab de teclado (letras por octava). Se puede copiar o bajar como .txt.

## Versión 1.3.3: separación en 6 fuentes (guitarra y piano aparte)

- **Modo «Fiel» con Demucs v4** (`htdemucs_6s`, Meta, MIT): voz, bajo, guitarra, piano y lo demás salen de Demucs; la batería, del modelo MDX-Net (lee mejor bombo, caja y hi-hat). Las notas de guitarra salen de la pista de guitarra y las de teclado de la de piano, en vez de adivinarse por timbre; de «lo demás» queda la línea principal (vientos, cuerdas, sinte).
- Medido con las partituras de Brayand (promedio de 9 canciones; en paréntesis, fragmentos que no se usaron para ajustar): notas en la pista del instrumento correcto 66 → 77 % (64 → 68 %), bajo 69 → 71 % (62 → 65 %); batería igual; notas de guitarras y teclados encimados igual (~30–35 %).
- La red se exporta a ONNX sin la STFT (`scripts/export-demucs.py`, desde el paquete oficial de PyPI y el checkpoint oficial comprobado por su huella); la STFT, la ISTFT y los trozos con solape están en `src/transcribe/demucs.ts` (igual a PyTorch: 60 dB). Los pesos se bajan en float16 (55 MB, los mismos del checkpoint) y se pasan a float32 en el dispositivo. GitHub Actions lo exporta antes de compilar.
- Descarga: ~109 MB una vez (antes ~106). Necesita ~2,8 GB de memoria en el pico (el doble que MDX-Net): se usa en computadoras y en teléfonos que informan 6 GB o más; en los demás sigue la separación con los tres modelos MDX-Net. Es ~20 % más lenta.

## Versión 1.3.2: importar MIDI (mitad en la computadora, mitad en la app)

- **Transcribir audio → «¿Ya tienes un MIDI?»**: importa un .mid hecho en otro lado — por ejemplo con [NeuralNote](https://github.com/DamRsn/NeuralNote) v2 en tu computadora, que es gratis y usa MuScriptor, el modelo abierto de transcripción más preciso hoy (pesos CC BY-NC 4.0: uso no comercial, en tu equipo). MusicFees pone cada pista del MIDI con su instrumento (por su programa General MIDI y su nombre), en tablatura con la digitación más cómoda, con tonalidad, acordes, secciones y análisis. Si el MIDI no trae un tempo que coincida con las notas (lo normal al transcribir sin cuantizar), el pulso se calcula con los ataques; si lo trae, se respeta también su compás (3/4, 6/8).
- Cada parte guarda su propio nombre e instrumento (antes, dos partes del mismo papel compartían instrumento).
- Probado: separador de 6 fuentes Demucs v4 `htdemucs_6s` (MIT, 55 MB; guitarra y piano aparte) contra las partituras de Brayand. En fragmentos no vistos: bajo 62 → 67 %, notas en la pista correcta 64 → 67 % (77 % en los fragmentos de calibración), pero hi-hat 59 → 51 % y caja 63 → 57 %, y las notas polifónicas igual (~30 %). El código para usarlo ya está en el transcriptor (`stems.guitar`/`stems.keys`); falta llevar el modelo al navegador (ONNX, como hace demucs.onnx) para activarlo.

## Versión 1.3.1: calibrada con partituras reales

Medido nota por nota contra 10 canciones de Brayand (cada .gp con su mp3 exportado), en fragmentos de 90 s y, para comprobar que no se ajustó de más, en otros fragmentos de 60 s que no se usaron para calibrar (tolerancia de 50 ms y la altura exacta):

| Medida (promedio de 9 canciones) | 1.3 | 1.3.1 | 1.3.1 en fragmentos no vistos |
|---|---|---|---|
| Bajo (F) | 23 % | 69 % | 62 % (1.3: 22 %) |
| Notas en la pista del instrumento correcto | 44 % | 66 % | 64 % (1.3: 40 %) |
| Tempo correcto | 89 % | 100 % | 89 % |
| Bombo / caja / hi-hat (F) | 88 / 76 / 66 % | 89 / 74 / 66 % | 78 / 63 / 59 % |
| Raíz del acorde | 72 % | 72 % | 65 % |

- **Bajo:** nuevo seguidor en dos capas. Los ataques se buscan con ventanas cortas y en la banda aguda (el clic de la púa), y también donde la vibración se vuelve periódica otra vez al pulsar de nuevo la cuerda: así ya no se funden las notas repetidas y las notas empiezan donde suenan (antes llegaban ~80 ms tarde). La altura sale de YIN con un umbral estricto y la mediana de cada nota.
- **Guitarra contra teclado:** se suma el brillo (los teclados medidos suenan más redondos: armónicos agudos 0,12 contra 0,43 en guitarras) y el teclado necesita evidencia clara; antes la mitad de las guitarras caían en «Teclado».
- **Tempo al doble:** si la caja cae siempre en el mismo tiempo de cada cuatro, el pulso real es la mitad (salvo ritmos a medio tiempo muy lentos).
- **Compás:** con batería y bajo separados también se mira qué se repite cada 3 o cada 4 tiempos.
- Límites que siguen: el ride casi siempre sale como hi-hat; las notas de guitarras y teclados encimados aciertan ~35 %; vientos y cuerdas (sax, trompeta, violín) caen en la pista de guitarra; el 3/4 de «Monet» sale en 4/4.

## Versión 1.3: transcripción «Fiel» con separación de fuentes

- **Calidad «Fiel»** (predeterminada en Transcribir audio): antes de transcribir, la mezcla se separa en **voz, batería, bajo y lo demás** con los modelos MDX-Net de KUIELab (Music Demixing Challenge 2021, MIT; versión ONNX de Ultimate Vocal Remover), ejecutados en el dispositivo con **ONNX Runtime Web** (WebGPU si el navegador lo tiene; si no, WebAssembly). Los modelos (~106 MB con el motor) se bajan una vez y quedan guardados. «Rápida» sigue disponible.
  - Cada fuente se transcribe por separado: la **voz** como línea de una sola nota (solo donde realmente se canta), el **bajo** igual, y **lo demás** se reparte entre **línea principal** (solo, riff, melodía de sinte), **guitarra** y **teclado** según el timbre (cómo se apaga la nota, brillo, ataque) y si el acorde se puede tocar en una guitarra. Cada parte sugiere su instrumento (eléctrica limpia, overdrive o distorsión; piano, Rhodes, órgano o pad).
  - **Batería pieza por pieza** sobre la batería separada: bombo, caja, **toms** (de piso, medio y agudo, agrupados por su altura), hi-hat cerrado y abierto, **crash** y **ride**.
  - **Acordes** con la guitarra/teclado y el bajo ya separados (mucho más limpios), escritos **en todas las pistas**, con diagrama en las guitarras de afinación estándar.
  - **Rejilla rítmica por pista**: corcheas, semicorcheas o tresillos según lo que toca cada instrumento (los acordes ya no se llenan de semicorcheas por imprecisiones de milisegundos).
  - **Digitación**: se queda en una posición de la mano y evita trastes altos sueltos.
- Pruebas con las pistas propias de Brayand (separadas y analizadas) y 26 pruebas automáticas.
- Tiempo: la separación es lo más pesado. En una computadora, unos 18 s por cada 12 s de audio y por modelo con WebAssembly; en el teléfono, más. Para canciones completas en el celular conviene un fragmento (30–60 s) o la calidad «Rápida».

## Versión 1.2: transcripción, análisis y menú por módulos

- **Transcribir audio** (Inicio o menú → Análisis y transcripción): una canción, una pista o una grabación del micrófono se convierte en una canción de MusicFees con una pista por parte (melodía, acordes, bajo y batería), cada una con su instrumento, en tablatura y partitura. Incluye tempo, compás, tonalidad (armadura), acordes con diagrama, secciones con nombre (Intro, Verso, Coro, Puente…) y un análisis guardado con la canción. Los compases dudosos quedan marcados con 💬. Todo se procesa en el dispositivo; el audio no se sube.
  - Notas: modelo **Basic Pitch** de Spotify (Apache-2.0) con TensorFlow.js en un worker, acelerado con **WebAssembly SIMD** (~10× más rápido que JavaScript puro; medido 3 s contra 33 s para 20 s de audio en computadora). WebGL y CPU quedan de respaldo.
  - **Algoritmos propios** (`src/transcribe/`): tempo por autocorrelación con preferencia por tempos comunes y tiempos por programación dinámica; compás (3 o 4) y primer tiempo fuerte por acentos (bajo, cambios de armonía y golpe); batería por separación armónico/percusiva (filtros de mediana) y clasificación de cada golpe por bandas; quita armónicos fantasma y saltos de octava; reparte bajo, melodía y acordes; tonalidad con perfiles de Krumhansl-Kessler; acordes con plantillas + bajo + tonalidad suavizados con Viterbi (cambian sobre todo al inicio del compás) e inversiones; limpieza de la pista de acordes guiada por la armonía; estructura por autosimilitud y novedad ajustada a frases de 4 compases; cuantización por tiempo (semicorcheas o tresillos, lo que mejor encaje); **digitación óptima por Viterbi** (apertura de mano, saltos, cuerdas al aire) y elección de afinación (Drop D, Re, Drop C) cuando hay notas graves.
  - Para el teléfono: recorte por segundos (un fragmento tarda mucho menos) y sensibilidad ajustable.
- **Analizar esta canción**: tonalidad, acordes con su grado (I, vi, IV, V…), forma y **contrapunto** entre dos pistas (movimiento contrario/oblicuo/directo/paralelo, quintas y octavas paralelas, disonancias en tiempo fuerte y su resolución). Puede escribir los acordes (con diagrama en guitarra), marcar las secciones, poner la armadura y guardar el análisis con la canción. Sirve también con tus archivos de Guitar Pro.
- **Menú por módulos**: Archivo, Componer, Estructura, Pistas, Sonido y estudio, Análisis y transcripción, Colaborar, Vista y ayuda. Están todas las funciones de antes, agrupadas.
- **Renovación visual**: superficies con profundidad, radios y espacios consistentes, tarjetas de módulo, reportes legibles. Alto contraste y botones grandes siguen funcionando.
- **Fluidez**: el transcriptor y TensorFlow.js se cargan solo al usarlos (el arranque no creció); la franja de cuerdas/teclas ya no se reconstruye en cada tecla si no cambió.
- **Android**: permiso de micrófono para grabar. **Avisos legales 1.2**: audio procesado en el dispositivo, transcripciones y derechos de autor, licencia del modelo (se vuelven a aceptar una vez).

## Versión 1.1

- **Guardar**: botón visible (✓ Guardado / 💾 Guardar / ⚠) y Ctrl + S. Las canciones del dispositivo ahora van en IndexedDB comprimidas; antes, en localStorage (~5 MB en total), las canciones grandes fallaban al guardarse sin avisar.
- **Inicio**: menú principal fuera de la hoja (continuar, mis canciones, nueva, importar, preferencias, ayuda, avisos, cuenta). Cerrar sesión saca de la canción y regresa al ingreso.
- **Voces 1–4**: cada voz es una «hoja» encimada en la misma pista. La que editas se ve normal y las demás en gris; los botones marcan con un punto las que tienen notas, y en una voz vacía el cursor aparece al inicio del compás.
- **Cualquier sonido en cualquier pista**: una tablatura de bajo puede sonar a piano (los 128 sonidos del banco); lo escrito no cambia.
- **Cambios dentro de la pista**: desde cualquier compás, otro sonido u otra cadena de efectos (Ajustes → «Cambios desde el compás»). Se ven como etiquetas en la partitura, suenan en el motor de estudio y se respetan al exportar.
- **Congelar pistas** (Tracks → Fluidez): cada pista se procesa una vez con sus efectos y se toca como audio. Medido con 10 pistas de RelaF con cadenas completas: hilo de audio de 42 % a 3 % de un núcleo. Congelar tarda (unos 30 s por pista pesada en computadora; varios minutos en un teléfono). Editar una pista congelada la regresa a sonar en vivo.
- **Avisos legales completos** (`src/legal.json` → app, `legal.html` y `privacidad.html`) y aceptación la primera vez.

## Versión 1.0 (fases 3, 7, 8 y 9)

- **Zoom con pellizco** en la partitura (Ctrl + rueda en computadora): lo que está bajo los dedos se queda en su lugar. Botón **▶** para desplegar todas las herramientas en el teléfono.
- **Pistas**: fusionar dos pistas (cada una en su voz), separar voces en pistas, dividir por altura (graves en clave de Fa) y exportar solo una pista.
- **Exportar una parte**: toda la canción, una pista o unos compases/una sección (Secciones → Exportar).
- **Biblioteca**: búsqueda, carpetas y etiquetas (🏷 en cada canción).
- **Comentarios por compás** (💬) que siguen a su compás y se ven como globitos sobre la partitura.
- **Modo propuesta** (Menú → Dúo → Propuestas): editar sin guardar ni mandar al dúo, enviar la propuesta, y aplicarla o rechazarla.
- **Versiones en la nube**: las de nombre siempre y una automática por hora (requiere la migración 004).
- **Accesibilidad**: botones grandes, alto contraste, menos movimiento, foco visible, lo activo marcado también con forma, ventanas con Esc/Tab y atajos de teclado completos (F1).
- **Lanzamiento**: pantalla de licencias, privacidad y términos (también en `privacidad.html`), «Borrar mi cuenta», entrar con Google dentro del APK y paquete `.aab` para Google Play.

### Pendiente de configurar (una vez)

1. Supabase → SQL Editor: ejecuta `supabase/migrations/004_biblioteca_y_versiones.sql` (carpetas, etiquetas y versiones en la nube; sin ella todo eso funciona solo en el dispositivo).
2. Supabase → Authentication → URL Configuration → Redirect URLs: agrega `io.github.artistab25.musicfees://auth` (regreso de Google al APK).
3. Google Play: crea tu llave de subida privada (`keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`) y guárdala en GitHub → Settings → Secrets → Actions como `MF_UPLOAD_KEYSTORE_B64` (el archivo en base64), `MF_UPLOAD_PASSWORD` y `MF_UPLOAD_ALIAS`. Sin ellos, el `.aab` sale firmado con la llave pública del repositorio y sirve solo para probar.
4. Ficha de Play: política de privacidad `https://artistab25.github.io/MusicFees/privacidad.html`.

## Novedades 0.10 (fases 4 a 6)

- **Escritura activa**: Repetir el tiempo anterior, Completar el compás, diapasón táctil (también para zurdos), patrones de rasgueo (pop, balada, cumbia, corrido, vals, reggae, funk…) e instrumento MIDI por USB/Bluetooth.
- **Secciones** (Menú → Sección → Secciones de la canción): ir a cada parte, tocarla en bucle, seleccionarla, duplicarla, moverla antes o después, renombrarla o borrarla, siempre en todas las pistas y con deshacer.
- **Obra completa** desde la barra de selección: doble tiempo, mitad de tiempo, cambio de métrica en un rango (reacomoda las notas: parte y liga lo que cruza la barra, agrega o quita compases) y técnica aplicada a toda la selección (palm mute, staccato, acentos, ligados…).
- **Bucle** de la selección o de una sección, en el sonido básico y en el motor de estudio.
- **Modo ahorro** (Vista → Preferencias): audio ligero, sin animar el cursor ni resaltar notas mientras suena, desplazamiento por página.
- Correcciones: los compases nuevos traen las mismas voces que sus vecinos (las canciones de Guitar Pro tienen hasta 4 y alphaTab fallaba al dibujar); se descarta el mapa de posiciones viejo si se edita mientras se dibuja; «compases» bien escrito.

## Novedades 0.9

- **Baterías**: el kit elegido (cuarto, power, jazz, escobillas, electrónica, 808) ahora suena; alphaTab forzaba siempre el estándar. Teclado de batería agrupado por pieza.
- **Audio fluido con efectos**: filtros nativos, chorus y delay compartidos, pedales de modulación a ritmo de control, efectos internos del sintetizador apagados y calidad ligera automática en teléfonos (Vista → Preferencias). Hilo de audio con todos los efectos en 4 pistas: 41 % → ~22 % de un núcleo de computadora.
- **Cuentas** con Supabase Auth: correo y contraseña, Google (web) y administración de cuentas para administradores (función `mf-admin`). Requiere aplicar `supabase/migrations/003_supabase_auth.sql` y activar Google en Supabase (ver abajo).
- **Guardado**: indicador (● Sin guardar / ✓ Guardado), guardado al salir de la app, recuperación de cambios que no subieron a la nube, versiones automáticas cada 10 min (Archivo → Versiones) y papelera de 30 días.
- **Menú de pista** (mantén presionada una pista o toca ⋯): duplicar con o sin notas, transponer, cambiar afinación conservando el sonido, capo, color, bloquear, mover y copiar a otra canción.

### Activar cuentas y Google

1. Supabase → SQL Editor: ejecuta `supabase/migrations/003_supabase_auth.sql` (te hace administrador a axel@musicfees.app).
2. Supabase → Authentication → URL Configuration: Site URL `https://artistab25.github.io/MusicFees/` y agrégala también en Redirect URLs.
3. Google Cloud Console → APIs y servicios → Pantalla de consentimiento (Externa) → Credenciales → ID de cliente OAuth (Aplicación web) con URI de redirección `https://kxtjvycttkvunltojdht.supabase.co/auth/v1/callback`.
4. Supabase → Authentication → Sign In / Providers → Google: activa y pega el ID y el secreto.

## Rendimiento (0.8)

Medido con Chromium en computadora (un teléfono es de 3 a 5 veces más lento):

| Situación | 0.7 | 0.8 |
| --- | --- | --- |
| Motor de estudio en pausa | 38 % de un núcleo | 3 % |
| Motor de estudio tocando | 55 % | 28 % |
| Tecla a partitura dibujada (CPU frenada 4×) | ~820 ms | ~350 ms |

- En pausa el audio del motor de estudio se suspende a los 3 s (antes seguía calculando todos los efectos en silencio).
- Se cierra el contexto de audio que Tone.js crea al importarse y que quedaba corriendo.
- Cada pista solo procesa las etapas de efectos que usa; sin masterizar no se procesan EQ, compresor ni ancho.
- La canción se pasa a JSON una vez por estado, en un momento libre (antes, 2 o 3 veces por tecla). Al escribir seguido, esos cambios se deshacen juntos.
- Se redibuja desde el renglón del compás editado.
- Los plugins de una pista se cargan en fila (antes podían duplicarse).
- Arreglos: lo escrito no sonaba hasta reabrir la canción (alphaTab solo regenera el MIDI si cambia la canción; ahora se regenera al darle play). Los efectos guardados no llegaban al motor tras editar o deshacer. Los plugins tienen controles propios con deslizadores grandes para el dedo.

## Bancos de sonido y APK

- GeneralUser GS viene incluido y carga en segundos.
- MuseScore General (38 MB) se descarga desde menú → Sonido → Banco de sonidos y queda guardado en el dispositivo.
- La APK no lo incluye: se compila con `MF_APK=1` y la app lo descarga del sitio publicado.
- **La Action que descomprime el zip no puede tocar `.github/`.** Para compilar la APK en GitHub, crea a mano `.github/workflows/android.yml` (Add file → Create new file) con el contenido de ese archivo en este proyecto. Cada compilación queda en Releases → «apk».

## Artefacto de Claude

`npm run build:artifact` arma `dist-artifact/` (MuseScore en tres partes de menos de 15 MB, archivos binarios con extensión .ogg) y `dist-artifact/files.json` con el mapa para publicar.

## Atajos de teclado

| Tecla | Acción |
|---|---|
| 0 – 9 | Traste en la cuerda elegida (dos dígitos seguidos = 10 a 24) |
| Espacio | Siguiente tiempo (lo crea si el compás tiene lugar) |
| Borrar ⌫ | Quita la nota; si el tiempo está vacío, lo elimina |
| Enter | Siguiente compás |
| Z | Silencio |
| K / J | Cuerda más aguda / más grave |
| R B N C S F | Redonda, blanca, negra, corchea, semicorchea, fusa |
| `.` / `,` | Puntillo / tresillo |
| `+` / `-` | Dinámica más fuerte / más suave desde ese punto |
| `<` / `>` | Crescendo / decrescendo |
| A / ! | Acento / acento fuerte |
| H D E V | Ligado, deslizar, bend, vibrato |
| P L X G | Palm mute, dejar sonar, nota muerta, nota fantasma |
| T M I U | Tapping, armónico, staccato, ligadura con la nota anterior |
| Mayús + ← → / Mayús + clic | Seleccionar tiempos (en el celular: mantener el dedo sobre un tiempo, o ⬚ en el teclado) |
| Ctrl + C / X / V | Copiar, cortar (deja silencios) y pegar; funciona entre pistas y entre canciones |
| Ctrl + A | Seleccionar toda la pista |
| Esc | Quitar la selección |

En las pistas de teclado se toca la franja de piano y los números 1 2 4 8 6 3 cambian la duración. En las de batería se tocan las piezas del kit.

## Poner en marcha

```bash
npm install
npm run dev      # servidor local
npm test         # pruebas del modelo (plantillas, edición, exportación)
npm run build    # versión de producción en dist/ (antes descarga y adapta MuseScore_General)
```

### Bancos de sonido

`npm run build` corre primero `scripts/soundfonts.mjs`. MuseScore_General pesa ~40 MB y GitHub no deja subir archivos de más de 25 MB desde el navegador, así que no vive en el repositorio: el script lo descarga del servidor oficial de MuseScore (`ftp.osuosl.org`), lo adapta a alphaTab y escribe `public/soundfont/banks.json`. Si la descarga falla, la app se publica igual, solo con GeneralUser GS.

La adaptación corrige cuatro cosas que en alphaTab dejaban el piano mudo o casi mudo: pares estéreo (alphaTab solo toca mono), la atenuación al estilo FluidSynth (40 %), los moduladores de velocidad que abren el filtro del piano y la atenuación de zonas globales, que alphaTab suma. Para probar con un archivo propio: `node scripts/soundfonts.mjs ruta/MuseScore_General.sf3`.

### Base de datos (una sola vez)

1. Abre tu proyecto en [Supabase](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Pega el contenido de `supabase/migrations/001_musicfees.sql` y pulsa **Run**.

Sin este paso la app funciona igual, pero guarda solo en el teléfono y no hay dúo en vivo.

La URL y la *anon key* van en `src/config.ts`; también se pueden pasar como `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. La anon key es pública por diseño. La tabla no se puede leer directamente: todo pasa por funciones que piden el id exacto de la canción.

### Publicar

Al hacer push a `main`, el workflow `.github/workflows/pages.yml` prueba, compila y publica en GitHub Pages. Actívalo una vez en **Settings → Pages → Source: GitHub Actions**.

## Arquitectura

- `src/score/model.ts`: el modelo es el `Score` de alphaTab. Cada cambio es una operación serializable (`Op`), que se aplica igual en el teléfono propio y en el del dúo.
- `src/editor/`: el cursor, el historial (deshacer y rehacer) y la entrada de teclado. En Android se lee lo que inserta el teclado en un campo oculto con un texto centinela, porque `keydown` llega como "Unidentified".
- `src/collab/cloud.ts`: Supabase RPC para guardar, y Realtime (broadcast y presencia) para las operaciones y los cursores. Mientras los dos están conectados, guarda en la base el "anfitrión".
- `src/transcribe/`: transcriptor y análisis musical. Todo es puro (sin DOM) salvo `build.ts` y `ui.ts`; el trabajo pesado corre en `worker.ts`. Pruebas en `tests/transcribe.test.ts`.
- `src/export/exporters.ts`: GP7 (`Gp7Exporter`), MIDI, PDF (render en canvas paginado entre sistemas) y audio (`exportAudio` de alphaTab + LAME).

## Licencias de terceros

Basic Pitch de Spotify (Apache-2.0, `public/models/basic-pitch`) · TensorFlow.js (Apache-2.0) · MDX-Net de KUIELab (MIT; se descargan al compilar con `scripts/models.mjs`) · ONNX Runtime Web (MIT) · alphaTab (MPL-2.0) · malla de mano de MakeHuman (CC0) · Bravura (SIL OFL 1.1) · GeneralUser GS v1.471 de S. Christian Collins (uso libre, incluso comercial; ver `public/soundfont/GeneralUser-GS-LICENSE.txt`) · supabase-js (MIT) · jsPDF (MIT) · lamejs (LGPL-3.0) · Tone.js (MIT) · spessasynth_lib (Apache-2.0) · @webaudiomodules/sdk (MIT) · plugins WAM de burns-audio (MIT) · Three.js (MIT).
