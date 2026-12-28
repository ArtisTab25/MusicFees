# MusicFees en Google Play

Lo que ya está hecho, lo que hay que pegar en Play Console y lo que solo puede hacer el dueño de la app.

## Listo

- Paquete `.aab` en cada compilación (artefacto `MusicFees-apk` de «Compilar APK»), con `targetSdkVersion 36`.
- Versión de tienda (`MF_TIENDA=1`): trae solo los plugins MIT, CC0 y STK. Si una canción usa otro, lo conserva y suena en la web.
- Aviso de privacidad y términos: `https://artistab25.github.io/musicfees/legal.html`.
- Borrar la cuenta desde la app: Biblioteca → Borrar mi cuenta.

## Ficha

**Nombre** (30 máx.): MusicFees: tablaturas en dúo

**Descripción corta** (80 máx.): Escribe tablaturas y partituras, óyelas y edítalas en dúo. Sin anuncios.

**Descripción completa**

Escribe tu música como la tocas: en tablatura, en partitura o en las dos.

ESCRIBE
• Guitarra, bajo, batería, piano, vientos y cuerdas, cada uno en su pista
• Técnicas: ligados, bends, slides, palm mute, armónicos
• Acordes con su diagrama, letra bajo las notas y secciones
• Abre y guarda Guitar Pro, MusicXML y PDF; exporta MP3, WAV y MIDI

ESCRIBAN JUNTOS
• Un enlace y tu dúo edita contigo al mismo tiempo
• Si se va la señal, al volver se junta lo de los dos

APRENDE Y PRACTICA
• Instrumentos en 3D con la mano y los dedos
• Pasajes difíciles, metrónomo que sube solo y grabación encima de la canción
• Te dice si vas antes o después del tiempo

TOCA EN VIVO
• Hojas con letra y acordes que avanzan contigo

Funciona sin internet y sin cuenta: tu música se queda en tu teléfono. Con cuenta, se guarda también en la nube.

**Categoría**: Música y audio. **Contacto**: el correo del dueño.

## Permisos

| Permiso | Para qué |
|---|---|
| Micrófono (`RECORD_AUDIO`) | Afinador, transcribir, grabar tomas y practicar. Solo mientras se usa. |
| Ajustes de audio (`MODIFY_AUDIO_SETTINGS`) | Elegir la entrada (interfaz USB, audífonos). |
| Internet | Cuenta, nube, dúo y descargas de sonidos. |
| Escribir archivos (Android 10 o menor) | Guardar lo exportado. |

## Seguridad de los datos

- **Se recopila** (solo con cuenta): correo, nombre o apodo, identificador de usuario; canciones, letras y comentarios que guardas en la nube. Uso: funciones de la app y administración de la cuenta.
- **Opcional**: reportes y avisos de fallas, cuando la persona los envía.
- **No se recopila**: audio del micrófono (se procesa en el teléfono), ubicación, contactos, datos de pago, analítica ni publicidad.
- **No se vende ni se comparte** con terceros para sus propios fines.
- Viaja cifrado (HTTPS). Se puede pedir el borrado desde la app; Play pide además una dirección web para pedirlo sin instalarla: falta decidir el correo de contacto y ponerlo en el aviso legal.

## Clasificación

Sin violencia, sexo, apuestas ni compras. Sí tiene contenido de usuarios compartido por enlace privado: hay que declararlo.

## Falta, y solo lo puede hacer el dueño

1. **Cuenta de desarrollador** (pago único de 25 dólares) y verificar su identidad.
2. **Prueba cerrada**: si la cuenta es personal y nueva, Google pide 12 personas inscritas 14 días seguidos antes de publicar para todos. Conviene invitar a unas 20.
3. **Llave de subida**: secretos `MF_UPLOAD_KEYSTORE_B64`, `MF_UPLOAD_PASSWORD` y `MF_UPLOAD_ALIAS` en GitHub.
4. **Plugins GPL**: dejarlos fuera de la tienda (así está) o publicar la app completa bajo GPL.
5. **Idioma**: la app solo está en español. La ficha puede salir así; en inglés habría que traducir la app.
6. **Correo de contacto** público.
