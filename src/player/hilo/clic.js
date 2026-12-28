// Clic por grupos en el sintetizador de alphaTab (va en su hilo, junto con worker.js). alphaTab da todos los clics iguales;
// aquí el primero del compás suena agudo y el inicio de cada grupo (3+3, 2+2+3) a media altura. Los niveles los manda engine.ts.
const NIVEL = new Map();
self.__mfClic = (s, m, key) => {
  const n = NIVEL.get(Math.round(m.event.tick)) ?? 0, c = s._metronomeChannel;
  s.channelSetPitchRange(c, 12); s.channelSetPitchWheel(c, 8192 + Math.round((8191 * [0, 4, 7][n]) / 12));
  s.channelNoteOff(c, key); s.channelNoteOn(c, key, [80, 100, 118][n] / 127);
};
self.addEventListener("message", (e) => {
  if (e.data?.cmd !== "mf.clic") return;
  e.stopImmediatePropagation(); NIVEL.clear(); const t = e.data.t; for (let i = 0; i < t.length; i += 2) NIVEL.set(t[i], t[i + 1]);
});
