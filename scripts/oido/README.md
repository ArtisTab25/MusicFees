# El oído del transcriptor (4.11)

Entrena y mide `src/transcribe/bateria.bin` (red de la batería) y los pesos de `src/transcribe/apagadas.ts`.
Los sonidos, las canciones y sus títulos no van en el repositorio.

- Baterías CC0: virtuosity_drums, big-rusty-drums, unruly-drums. Sin archivo de licencia a la vista (solo entrenaron, sus sonidos no se publican): swirly-drums, SMDrums y the-open-source-drumkit. Guitarras y bajos CC0 de Karoryfer.
- `gen.py`/`gen2.py`: baterías armadas con esos golpes y variaciones. `mixes.py`: mezclas que pasan por el separador de la app.
- `ref.ts`: notas de un .gp en segundos. `lag.py`: las lleva al audio separado y anota qué canciones son de prueba.
- `net.py` y `ft.py`: entrenamiento. `exporta.py`: pesos a enteros de 8 bits.
- `met.py`: piezas en 3/4, 4/4, 5/4, 6/8, 7/8 y 12/8. `gtr.py`/`gt.py`: guitarra libre, apagada con la palma y muerta.

Medida (diciembre de 2026), F1 en 13 canciones de prueba que no entrenaron la red de medición, reglas → red:
bombo 57 → 56, caja 38 → 44, toms 6 → 21, hi-hat cerrado 49 → 62, hi-hat abierto 13 → 13, ride 1 → 16, crash 14 → 19.
La red publicada tiene la misma receta y además entrenó con esas canciones: sobre ellas ya no sirve para medir.
El umbral del ride se eligió con las canciones de entrenamiento (con las de prueba habría salido 28, pero eso sería hacer trampa).
«Aprende de tus correcciones» se midió ajustando con 3 canciones corregidas y probando en otra: −0.8 puntos en promedio. No se incluyó.
