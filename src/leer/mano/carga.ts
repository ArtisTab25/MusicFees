// Los pesos del lector, servidos por la app (200 KB). Se cargan la primera vez que hacen falta.
import { abrirRed, type Red } from "./red";
let red: Promise<Red> | null = null;
export const cargarRed = (): Promise<Red> => (red ??= import("./red.bin?url").then(async (m) => { const r = await fetch(m.default); if (!r.ok) throw new Error("no se pudo cargar el lector"); return abrirRed(await r.arrayBuffer()); }).catch((e) => { red = null; throw e; }));
