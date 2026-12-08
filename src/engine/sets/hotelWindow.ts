// SET hotelWindow — a hotel room high up, one full-width window onto the sea and the city below.
// The shot drives the story: the sea drains away (ships left on the seabed), then the wave comes past the glass.
// Camera lives on the +Z side of the room.
import * as THREE from "three";
import { rng } from "../core/rng";
import type { Vfx } from "../vfx";
import { box, cityBlocks, mat, seaSurface, skyPlane, texMat, waveWall, type P } from "./tsunamiKit";

export type HotelWindowParams = P;

export const buildHotelWindow = (scene: THREE.Scene, params: HotelWindowParams, seed = 1) => {
  const p: P = { width: 34, depth: 30, height: 18, winW: 26, winY0: 4.2, winY1: 13.4, ...params };
  const r = rng(seed);
  const W = p.width as number, D = p.depth as number, H = p.height as number;
  const anchor = new THREE.Object3D();
  scene.add(anchor);

  const wall = texMat(p.wallColor ?? "#c9d0d6", p.wallDark ?? "#98a1a9", 3, seed + 1);
  const floorM = texMat(p.floorColor ?? "#8a6a4e", p.floorDark ?? "#5d4633", 6, seed + 2, 0.7);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat({ color: p.ceilingColor ?? "#e6e9ec", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; scene.add(ceiling);
  scene.add(box(0.6, H, D, wall, -W / 2, H / 2, 0));
  scene.add(box(0.6, H, D, wall, W / 2, H / 2, 0));

  // the window wall: the opening is the whole sea view, so the wave can never be hidden behind a frame
  const winW = p.winW as number, winY0 = p.winY0 as number, winY1 = p.winY1 as number;
  const side = (W - winW) / 2;
  scene.add(box(side, H, 0.6, wall, -(winW / 2 + side / 2), H / 2, -D / 2));
  scene.add(box(side, H, 0.6, wall, winW / 2 + side / 2, H / 2, -D / 2));
  scene.add(box(winW, winY0, 0.6, wall, 0, winY0 / 2, -D / 2));
  scene.add(box(winW, H - winY1, 0.6, wall, 0, (H + winY1) / 2, -D / 2));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winY1 - winY0),
    new THREE.MeshStandardMaterial({ color: "#cfe3ea", transparent: true, opacity: 0.07, depthWrite: false, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide }));
  glass.position.set(0, (winY0 + winY1) / 2, -D / 2 + 0.1); scene.add(glass);
  const frameM = mat({ color: p.frameColor ?? "#2f3438", roughness: 0.5, metalness: 0.3 });
  for (let i = 0; i <= 3; i++) scene.add(box(0.3, winY1 - winY0, 0.4, frameM, -winW / 2 + (winW / 3) * i, (winY0 + winY1) / 2, -D / 2 + 0.15));
  scene.add(box(winW, 0.3, 0.4, frameM, 0, winY0, -D / 2 + 0.15));
  scene.add(box(winW, 0.3, 0.4, frameM, 0, winY1, -D / 2 + 0.15));
  // a sill deep enough to put a hand on
  scene.add(box(winW + 1.2, 0.5, 2.2, texMat("#d8d2c6", "#a89e90", 2, seed + 9), 0, winY0 - 0.2, -D / 2 + 1.2));

  // the way out: a door on the right wall (the stairs are behind it)
  scene.add(box(0.3, 9, 4.6, mat({ color: p.doorColor ?? "#6b4b34", roughness: 0.7 }), W / 2 - 0.35, 4.5, p.doorZ ?? 7));
  scene.add(box(0.12, 0.9, 0.25, mat({ color: "#c9c2b0", metalness: 0.6, roughness: 0.35 }), W / 2 - 0.6, 4.6, (p.doorZ ?? 7) - 1.7));

  // furniture: bed, nightstand, lamp, curtains
  const cloth = texMat(p.bedColor ?? "#e6e2da", p.bedDark ?? "#b9b2a6", 2, seed + 3, 0.95);
  scene.add(box(9, 2.4, 13.4, mat({ color: p.bedFrame ?? "#3b3f45", roughness: 0.8 }), -W / 2 + 7, 0.9, 3));
  scene.add(box(9, 1.4, 13, cloth, -W / 2 + 7, 2.0, 3));
  scene.add(box(3.4, 1.6, 3.4, mat({ color: p.tableColor ?? "#5b4634", roughness: 0.6 }), -W / 2 + 12.5, 0.8, -3.5));
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 14), mat({ color: "#f2e6c8", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 1.4 }));
  lamp.position.set(-W / 2 + 12.5, 2.9, -3.5); scene.add(lamp);
  const lampLight = new THREE.PointLight("#ffcf96", 80, 46, 2);
  lampLight.position.set(-W / 2 + 12.5, 3.6, -3.5); scene.add(lampLight);
  const winFill = new THREE.DirectionalLight("#cfe0ee", 1.6);
  winFill.position.set(0, 9, -D / 2 - 12); winFill.target.position.set(0, 4, 4);
  scene.add(winFill, winFill.target);
  const curtain = mat({ color: p.curtainColor ?? "#6f7f8c", roughness: 1, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(3.2, winY1 - winY0 + 1.6, 8, 2), curtain);
    c.position.set(sx * (winW / 2 - 1.2), (winY0 + winY1) / 2 + 0.4, -D / 2 + 1.1); scene.add(c);
  }

  // outside: sea, ships, city strip, wave, sky
  const sea = seaSurface(700, 460, p.seaColor ?? "#3a6f83", -260, p.seaY ?? -4);
  scene.add(sea.mesh);
  const cityM = texMat(p.cityColor ?? "#8d8579", p.cityDark ?? "#5b544a", 4, seed + 4);
  for (const b of cityBlocks(26, cityM, { x0: -110, x1: 130, z0: -110, z1: -70, baseY: p.cityY ?? -3, seed: seed + 11 })) scene.add(b);
  const ships: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const s = box(9 + r() * 6, 1.6, 3 + r() * 2, mat({ color: "#3c4148", roughness: 0.7 }), -60 + i * 26, p.shipY ?? 0, -150 - r() * 60);
    ships.push(s); scene.add(s);
  }
  const wave = waveWall({ ...p });
  scene.add(wave);
  scene.add(skyPlane(p.skyColor ?? "#b8cdd8", 150, -520));

  const t0 = p.waveFrom ?? -320, t1 = p.waveTo ?? -70, f0 = p.waveF0 ?? 0, f1 = p.waveF1 ?? 120;
  const drainDepth = p.drainDepth ?? 18;
  const updaters: Vfx[] = [{
    object: anchor,
    update(f: number) {
      const t = f / 30;
      sea.update(t);
      const u = Math.min(1, Math.max(0, (f - f0) / Math.max(1, f1 - f0)));
      wave.position.z = t0 + (t1 - t0) * u * u;
      wave.visible = p.wave !== false;
      const drain = p.drain ? Math.min(1, Math.max(0, (f - (p.drainF0 ?? 0)) / Math.max(1, (p.drainF1 ?? 90) - (p.drainF0 ?? 0)))) : 0;
      sea.mesh.position.y = (p.seaY ?? -4) - drain * drainDepth;
      for (let i = 0; i < ships.length; i++) ships[i].position.y = (p.shipY ?? 0) - drain * drainDepth * 0.95;
    },
  }];
  return updaters;
};
