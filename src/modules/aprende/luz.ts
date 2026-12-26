// Estudio de fotografía para los reflejos: cuarto oscuro con cajas de luz. El cromo necesita ver negro y blanco para parecer cromo.
import * as THREE from "three";
export function estudioLuz(): THREE.Scene {
  const s = new THREE.Scene(), room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x24262c, side: THREE.BackSide })); s.add(room);
  const box = (w: number, h: number, k: number, tint: number, p: [number, number, number]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  box(12, 9, 0.3, 0xf2f4ff, [0, 5.9, 0.01]); box(9, 3.2, 7, 0xfff4e4, [-1.5, 5.6, -3.6]); box(6, 1.1, 6, 0xffffff, [2, 5.6, 3.4]); box(2, 7, 5, 0xffead0, [-9, 1.5, 2]); box(1.6, 7, 4.5, 0xcfe2ff, [9, 1.5, -1]); box(8, 1.4, 2.6, 0xe6efff, [0, 1.8, 9.4]); box(14, 14, 0.62, 0x8a7a68, [0, -5.8, 0.01]);
  return s;
}
