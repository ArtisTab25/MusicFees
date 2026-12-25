// Cuando todavía no hay nada: un dibujo que se mueve una vez y enseña el primer paso, con una frase y un botón.
import { h } from "./dom";
const S = `stroke="currentColor" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"`, staff = [0, 1, 2, 3, 4].map((i) => `<path d="M12 ${34 + i * 9}H148" ${S} opacity=".35"/>`).join("");
const ART = {
  notas: `${staff}<g class="v-cae"><ellipse cx="60" cy="61" rx="8" ry="6" fill="#D9A441"/><path d="M68 60V28" ${S}/></g><g class="v-cae v2"><ellipse cx="102" cy="52" rx="8" ry="6" fill="#D9A441"/><path d="M110 51V20" ${S}/></g>`,
  partes: `<g class="v-junta"><rect x="14" y="38" width="38" height="30" rx="6" fill="#8a5a34"/><rect x="58" y="38" width="46" height="30" rx="6" fill="#4f6f45"/><rect x="110" y="38" width="36" height="30" rx="6" fill="#8c4438"/></g><path d="M80 82v-8m0 0-5 5m5-5 5 5" ${S}/>`,
  voz: `<g class="v-cae"><path d="M34 24h92a8 8 0 0 1 8 8v30a8 8 0 0 1-8 8H70L54 84V70H34a8 8 0 0 1-8-8V32a8 8 0 0 1 8-8z" ${S}/><path d="M46 42h68M46 54h42" ${S} opacity=".5"/></g>`,
  pasos: `<path d="M24 74h28V56h28V38h28V22h28" ${S} class="v-traza"/><circle cx="136" cy="22" r="6" fill="#D9A441" class="v-cae v2"/>`,
  caja: `<path d="M42 40h76l-6 40H48z" ${S}/><path d="M36 32h88M68 32v-8h24v8" ${S} class="v-cae"/>`,
};
export function vacio(art: keyof typeof ART, title: string, text: string, btn?: HTMLElement | null) {
  const d = h("div", { class: "vacio-art", "aria-hidden": "true" }); d.innerHTML = `<svg viewBox="0 0 160 96">${ART[art]}</svg>`;
  return h("div", { class: "vacio" }, d, h("b", null, title), h("p", null, text), btn ?? null);
}
