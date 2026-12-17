import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32, entryText, makeZip, readZip, textEntry } from "../src/collab/zip";

test("zip: crc32 conocido", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});
test("zip: ida y vuelta con texto grande, chico, acentos y carpetas", async () => {
  const big = JSON.stringify({ notas: Array.from({ length: 5000 }, (_, i) => ({ i, n: "Bbm7 ñ" })) });
  const z = await makeZip([textEntry("musicfees-respaldo.json", "{}"), textEntry("canciones/a.json", big), textEntry("ñandú.txt", "sí")]);
  assert.ok(z.length < big.length / 3, "comprime con deflate");
  const m = await readZip(z);
  assert.equal(entryText(m, "canciones/a.json"), big);
  assert.equal(entryText(m, "ñandú.txt"), "sí");
  assert.equal(entryText(m, "musicfees-respaldo.json"), "{}");
});
test("zip: detecta archivos dañados", async () => {
  const z = await makeZip([textEntry("a.txt", "x".repeat(500))]);
  const bad = z.slice(); bad[40] ^= 0xff;
  await assert.rejects(readZip(bad));
  await assert.rejects(readZip(new Uint8Array(100)), /no es un \.zip/);
});
