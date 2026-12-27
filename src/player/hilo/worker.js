// Va antes del código de alphaTab en su hilo del sintetizador (lo agrega vite.config.ts).
// El sonido va directo de este hilo a la salida, sin pasar por la pantalla. alphaTab lo mandaba por el hilo principal con
// unos 0,1 s de reserva: si el 3D o un dibujo tardaban más que eso, el sonido se cortaba.
let port = null;
const post = self.postMessage.bind(self);
self.postMessage = (m, ...r) => {
  const c = m?.cmd;
  if (port && (c === "alphaSynth.output.addSamples" || c === "alphaSynth.output.resetSamples")) { port.postMessage(m); return; }
  if (c === "alphaSynth.output.pause" || c === "alphaSynth.output.destroy") { port?.close(); port = null; }
  post(m, ...r);
};
self.addEventListener("message", (e) => {
  if (e.data?.cmd !== "mf.hilo") return;
  e.stopImmediatePropagation(); port?.close(); port = e.ports[0];
  const mine = port; port.onmessage = (x) => { if (port === mine) self.dispatchEvent(new MessageEvent("message", { data: x.data })); };
});
