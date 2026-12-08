// SET floodedStreet — the street from above: buildings on both sides, cars stopped where the water took them,
// everything standing in water that has already arrived. A second wave sits on the horizon behind the roofs.
import * as THREE from "three";
import { rng } from "../core/rng";
import type { Vfx } from "../vfx";
import { box, mat, seaSurface, skyPlane, texMat, waveWall, type P } from "./tsunamiKit";

export type FloodedStreetParams = P;

export const buildFloodedStreet = (scene: THREE.Scene, params: FloodedStreetParams, seed = 1) => {
  const p: P = { length: 260, width: 46, waterY: 3.6, ...params };
  const r = rng(seed);
  const anchor = new THREE.Object3D();
  scene.add(anchor);
  // The blocky avatar is 5.2 studs tall (legs 2, torso 2, head 1.2); this set was laid out at courtyard size,
  // so the whole build goes through one root group scaled to a person. setScale is the number to read.
  const setScale = 0.45;
  const root = new THREE.Group();
  root.scale.setScalar(setScale);
  root.add(root);
  const L = p.length as number, Wd = p.width as number, wy = p.waterY as number;

  const roadM = texMat(p.roadColor ?? "#5b5f63", p.roadDark ?? "#3c4043", 8, seed + 1, 0.95);
  root.add(box(Wd, 1, L, roadM, 0, 0, 0));
  const kerbM = mat({ color: p.kerbColor ?? "#9a978f", roughness: 0.9 });
  for (const sx of [-1, 1]) root.add(box(2, 1.6, L, kerbM, sx * (Wd / 2 + 1), 0.8, 0));
  for (let z = -L / 2 + 8; z < L / 2; z += 16) root.add(box(0.6, 0.1, 6, mat({ color: "#cfc9b4", roughness: 0.9 }), 0, 0.55, z));

  const wallM = texMat(p.wallColor ?? "#a8a096", p.wallDark ?? "#78716a", 3, seed + 2);
  const winM = mat({ color: "#2f3a40", roughness: 0.4, metalness: 0.2, emissive: new THREE.Color("#101a20"), emissiveIntensity: 0.6 });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const h = 30 + r() * 60, d = 22 + r() * 10, x = sx * (Wd / 2 + 3 + d / 2), z = -L / 2 + 14 + i * 26 + r() * 4;
      root.add(box(d, h, 20 + r() * 6, wallM, x, h / 2, z));
      for (let f = 0; f < Math.floor(h / 12); f++) for (let c = 0; c < 3; c++) {
        root.add(box(0.3, 3.2, 3.4, winM, x - sx * (d / 2), 8 + f * 12, z - 6 + c * 6));
      }
    }
  }
  const carCols = ["#8c3a32", "#2f4d6b", "#c9c2b0", "#3f5a4a", "#6b6f73"];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const c = carCols[Math.floor(r() * carCols.length)];
    g.add(box(5.4, 2.6, 11, mat({ color: c, roughness: 0.45, metalness: 0.25 }), 0, 1.3, 0));
    g.add(box(4.8, 2.2, 5.4, mat({ color: "#1d2429", roughness: 0.3, metalness: 0.1 }), 0, 3.4, -0.4));
    for (const [wx, wz] of [[-2.6, -3.4], [2.6, -3.4], [-2.6, 3.6], [2.6, 3.6]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.9, 12), mat({ color: "#191c1e", roughness: 0.9 }));
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.9, wz); g.add(w);
    }
    g.position.set(-Wd / 2 + 6 + r() * (Wd - 12), wy - 1.4 + r() * 1.2, -L / 2 + 20 + i * 26 + r() * 10);
    g.rotation.y = r() * 0.5 - 0.25; g.rotation.z = (r() - 0.5) * 0.18;
    root.add(g);
  }
  const post = box(0.9, 22, 0.9, mat({ color: "#4f565a", metalness: 0.5, roughness: 0.5 }), Wd / 2 - 3, 11, -20);
  post.rotation.z = 0.22; root.add(post);
  for (let i = 0; i < 14; i++) root.add(box(1 + r() * 3, 0.4 + r() * 0.7, 1 + r() * 3, mat({ color: "#6b5f52", roughness: 0.95 }), -Wd / 2 + r() * Wd, wy + 0.2, -L / 2 + r() * L));

  const water = seaSurface(900, L + 300, p.waterColor ?? "#2f5b66", -60, wy);
  root.add(water.mesh);
  const wave = waveWall({ ...p, waveWidth: 520, waveHeight: 78, waveZ0: p.waveZ ?? -420 });
  root.add(wave);
  root.add(skyPlane(p.skyColor ?? "#a9bcc6", 190, -640));

  const updaters: Vfx[] = [{
    object: anchor,
    update(f: number) {
      water.update(f / 30, 0.5);
      const u = Math.min(1, Math.max(0, (f - (p.waveF0 ?? 0)) / Math.max(1, (p.waveF1 ?? 200) - (p.waveF0 ?? 0))));
      wave.position.z = (p.waveZ ?? -420) + u * 70;
      wave.visible = p.wave !== false;
    },
  }];
  return updaters;
};
