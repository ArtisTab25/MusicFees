// Proceso aparte para lo pesado de oír una toma.
import { run, type Job } from "./oir";
const me = self as unknown as { onmessage: (e: MessageEvent<{ id: number; j: Job }>) => void; postMessage(m: unknown, t?: Transferable[]): void };
me.onmessage = (e) => {
  const { id, j } = e.data;
  try { const r = run(j, (p) => me.postMessage({ id, p })); me.postMessage({ id, r }, r instanceof Float32Array ? [r.buffer] : []); }
  catch (err) { me.postMessage({ id, err: (err as Error).message }); }
};
