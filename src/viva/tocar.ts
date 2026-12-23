// Hace sonar la banda siguiendo a un `Follower`: cada 25 ms programa lo que cae en los próximos 120 ms.
import type { Hit } from "../band/band";
import { ctx, playBar, type Mix } from "../band/synth";
import { getLatency } from "../player/latency";
import type { Follower } from "./seguir";

export interface Timed { q: number; h: Hit }
const AHEAD = 0.12;
export class BandPlayer {
  private timer = 0; private done = 0; private a = ctx();
  constructor(private f: Follower, private hits: Timed[], private mix: Mix, private tick: (q: number, waiting: boolean) => void, start = 0) { this.done = start - 0.001; }
  start() { this.timer = window.setInterval(() => this.step(), 25); }
  stop() { clearInterval(this.timer); }
  private step() {
    // El sonido sale tarde (bocina, Bluetooth): se programa antes para que lo oigas a tiempo.
    const out = (this.a.outputLatency || this.a.baseLatency || 0) + getLatency() / 1000, now = this.a.currentTime, p0 = this.f.at(now + out), p1 = this.f.at(now + out + AHEAD);
    if (this.done - p1 > 0.4) this.done = p0 - 0.001; // te esperó y volviste atrás: retoma desde ahí
    if (p1 > this.done && p1 > p0) {
      const q = (AHEAD / (p1 - p0)); for (const x of this.hits) { if (x.q <= this.done) continue; if (x.q > p1) break; if (x.q < p0 - 0.3) continue; playBar([{ ...x.h, t: 0 }], Math.max(now, now + (x.q - p0) * q), Math.min(2, q), this.mix); }
      this.done = p1;
    }
    this.tick(p0, this.f.waiting);
  }
}
