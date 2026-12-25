// Mezcla en un cuarto (función 98): los instrumentos se arrastran alrededor de quien escucha.
import { h, icon } from "../ui/dom"; import type { Sheets } from "../ui/sheets"; import { kindOf, type Op } from "../score/model"; import { still } from "../ui/mov";
import { bandSeats, roleOf, seatText, spread, toSeat, toSpot, type Seat } from "./cuarto"; import { colorOf, meter, needStudio, playBtn } from "./comun";
const NS = "http://www.w3.org/2000/svg", SIZE = 58;
export function cuartoSheet(s: Sheets) {
  const { ed, engine } = s.c, root = h("div", { class: "gr so" }), room = h("div", { class: "cu-room" }), say = h("p", { class: "cu-say", role: "status" }), side = h("div", { class: "cu-side" }); let sel = ed.cursor.t, drag = -1, live: Seat | null = null, chips: HTMLElement[] = [], pts: SVGLineElement[] = [];
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("aria-hidden", "true"); const seat = (i: number): Seat => (i === drag && live ? live : { vol: ed.score.tracks[i].playbackInfo.volume, pan: ed.score.tracks[i].playbackInfo.balance });
  const save = (l: { t: number; s: Seat }[]) => { const o: Op[] = []; for (const { t, s: x } of l) { const p = ed.score.tracks[t].playbackInfo; if (p.volume !== x.vol) o.push({ k: "trackProp", t, prop: "volume", val: x.vol }); if (p.balance !== x.pan) o.push({ k: "trackProp", t, prop: "balance", val: x.pan }); engine.previewMix(ed.score.tracks[t], x.vol, x.pan); } if (o.length) ed.commit(o); };
  const place = () => {
    const w = room.clientWidth, hh = room.clientHeight; if (!w) return; const true_ = ed.score.tracks.map((_, i) => toSpot(seat(i))), q = spread(true_, w, hh, SIZE + 4, drag); svg.setAttribute("viewBox", `0 0 ${w} ${hh}`);
    chips.forEach((c, i) => { const p = ed.score.tracks[i].playbackInfo, st = seat(i), quiet = p.isMute || st.vol === 0; c.style.transform = `translate(${q[i].x - SIZE / 2}px, ${q[i].y - SIZE / 2}px) scale(${(0.82 + (st.vol / 16) * 0.26).toFixed(3)})`; c.classList.toggle("quiet", quiet); c.classList.toggle("on", i === sel); c.setAttribute("aria-label", `${ed.score.tracks[i].name}: ${seatText(st)}${p.isMute ? ", silenciada" : ""}. Muévela con las flechas.`); c.setAttribute("aria-pressed", String(i === sel)); const l = pts[i], tx = true_[i].x * w, ty = true_[i].y * hh, far = Math.hypot(tx - q[i].x, ty - q[i].y) > 8; for (const [k, v] of [["x1", tx], ["y1", ty], ["x2", q[i].x], ["y2", q[i].y]] as const) l.setAttribute(k, String(v)); l.style.display = far ? "" : "none"; });
  };
  const drawSide = () => {
    if (!ed.score.tracks[sel]) sel = 0; const tr = ed.score.tracks[sel], p = tr.playbackInfo, now = seat(sel), rng = (key: "vol" | "pan", label: string) => { const r = h("input", { type: "range", min: 0, max: 16, value: now[key], id: `cu-${key}` }) as HTMLInputElement; r.oninput = () => { drag = sel; live = { ...seat(sel), [key]: Number(r.value) }; engine.previewMix(tr, live.vol, live.pan); place(); say.textContent = `${tr.name}: ${seatText(live)}`; }; r.onchange = () => { const x = live ?? now; drag = -1; live = null; save([{ t: sel, s: x }]); place(); }; return h("label", { class: "cu-r", for: `cu-${key}` }, h("span", null, label), r); };
    const flag = (prop: "mute" | "solo", name: string, on: boolean) => h("button", { class: "ghost", "aria-pressed": on, onclick: () => { ed.commit([{ k: "trackProp", t: sel, prop, val: !on }]); engine.syncMix(ed.score); drawSide(); place(); } }, name);
    side.replaceChildren(h("b", null, tr.name), rng("vol", "Cerca"), rng("pan", "Lado"), h("div", { class: "gr-acts" }, flag("mute", "Silenciar", p.isMute), flag("solo", "Solo", p.isSolo)));
  };
  const pick = (i: number) => { sel = i; drawSide(); place(); say.textContent = `${ed.score.tracks[i].name}: ${seatText(seat(i))}`; };
  const build = () => {
    pts = ed.score.tracks.map((_, i) => { const l = document.createElementNS(NS, "line"); l.setAttribute("stroke", colorOf(s, i)); return l; }); svg.replaceChildren(...pts);
    chips = ed.score.tracks.map((tr, i) => {
      const k = kindOf(tr), b = h("button", { class: "cu-chip", "data-t": i, style: `--c:${colorOf(s, i)}` }, h("span", { class: "vu" }), icon(k === "drums" ? "drum" : k === "notation" ? "piano" : "guitar", 24), h("small", null, tr.name));
      b.onpointerdown = (e) => {
        if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId); const r = room.getBoundingClientRect(), me = b.getBoundingClientRect(), ox = e.clientX - (me.left + me.width / 2), oy = e.clientY - (me.top + me.height / 2), x0 = e.clientX, y0 = e.clientY; let on = false;
        b.onpointermove = (m) => { if (!on && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return; if (!on) { on = true; sel = i; drag = i; room.classList.add("moving"); } const was = live; live = toSeat((m.clientX - ox - r.left) / r.width, (m.clientY - oy - r.top) / r.height); if (was?.vol !== live.vol || was.pan !== live.pan) { engine.previewMix(tr, live.vol, live.pan); say.textContent = `${tr.name}: ${seatText(live)}`; } place(); };
        b.onpointerup = b.onpointercancel = (u) => { b.onpointermove = b.onpointerup = b.onpointercancel = null; room.classList.remove("moving"); const x = live; drag = -1; live = null; if (on && x && u.type === "pointerup") save([{ t: i, s: x }]); else if (on) engine.previewMix(tr, tr.playbackInfo.volume, tr.playbackInfo.balance); pick(i); };
      };
      b.onclick = (e) => { if (!e.detail) pick(i); }; b.onfocus = () => { if (sel !== i && drag < 0) pick(i); };
      b.onkeydown = (e) => { const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const st = seat(i); save([{ t: i, s: { vol: Math.max(0, Math.min(16, st.vol + d[0])), pan: Math.max(0, Math.min(16, st.pan + d[1])) } }]); pick(i); };
      return b;
    }); room.replaceChildren(svg, h("div", { class: "cu-you", "aria-hidden": "true" }, "Tú"), ...chips);
  };
  const band = h("button", { class: "ghost", onclick: () => { const l = bandSeats(ed.score.tracks.map((t) => roleOf(t.playbackInfo.program, kindOf(t) === "drums", t.name))); save(l.map((x, t) => ({ t, s: x }))); drawSide(); place(); say.textContent = "Acomodados como banda. Deshacer los regresa."; } }, "Acomodar como banda");
  build(); drawSide(); const need = needStudio(s, "Con el motor de estudio oyes los movimientos al momento. Sin él, el lado se oye al volver a tocar.", () => cuartoSheet(s));
  root.append(h("p", null, "Arrastra cada instrumento. Más cerca de ti suena más; a los lados se abre."), h("div", { class: "cu-wrap" }, h("div", null, room, say), h("div", { class: "cu-panel" }, side, h("div", { class: "gr-acts" }, playBtn(s, root), band), need)));
  s.panel("Mezcla en un cuarto", "full", root); place(); const ro = new ResizeObserver(place); ro.observe(room);
  const vu = chips.map((c) => c.querySelector<HTMLElement>(".vu")!); let n = ed.rev; meter(s, root, (lv) => { if (!still()) vu.forEach((v, i) => { v.style.transform = `scale(${(1 + lv(i) * 0.7).toFixed(3)})`; v.style.opacity = String(Math.min(0.9, 0.15 + lv(i))); }); if (ed.rev !== n && drag < 0) { n = ed.rev; if (ed.score.tracks.length !== chips.length) build(); drawSide(); place(); } });
}
