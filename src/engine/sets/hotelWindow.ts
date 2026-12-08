// SET hotelWindow — a hotel room high up, one full-width window onto the sea and the city below.
// Scale: the blocky avatar is 5.2 studs tall (legs 2, torso 2, head 1.2), so the room is built to a person,
// not to a courtyard: ceiling 7, window sill 2.6 (his hip), window head 5.9 (above his head).
// The shot drives the story: the sea drains away (ships left on the seabed), then the wave comes past the glass.
// Camera lives on the +Z side of the room.
import * as THREE from "three";
import { rng } from "../core/rng";
import type { Vfx } from "../vfx";
import { box, cityBlocks, mat, seaSurface, skyPlane, texMat, waveWall, type P } from "./tsunamiKit";

export type HotelWindowParams = P;

export const buildHotelWindow = (scene: THREE.Scene, params: HotelWindowParams, seed = 1) => {
  const p: P = { width: 13, depth: 11, height: 7, winW: 10, winY0: 2.6, winY1: 5.9, floorY: -20, ...params };
  const r = rng(seed);
  const W = p.width as number, D = p.depth as number, H = p.height as number;
  const anchor = new THREE.Object3D();
  scene.add(anchor);

  const wall = texMat(p.wallColor ?? "#cfd4d8", p.wallDark ?? "#a2a9ae", 3, seed + 1);
  const floorM = texMat(p.floorColor ?? "#9a7a5c", p.floorDark ?? "#6b503a", 6, seed + 2, 0.7);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat({ color: p.ceilingColor ?? "#eceef0", roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; scene.add(ceiling);
  scene.add(box(0.25, H, D, wall, -W / 2, H / 2, 0));
  scene.add(box(0.25, H, D, wall, W / 2, H / 2, 0));

  // the window wall
  const winW = p.winW as number, winY0 = p.winY0 as number, winY1 = p.winY1 as number;
  const side = (W - winW) / 2;
  scene.add(box(side, H, 0.25, wall, -(winW / 2 + side / 2), H / 2, -D / 2));
  scene.add(box(side, H, 0.25, wall, winW / 2 + side / 2, H / 2, -D / 2));
  scene.add(box(winW, winY0, 0.25, wall, 0, winY0 / 2, -D / 2));
  scene.add(box(winW, H - winY1, 0.25, wall, 0, (H + winY1) / 2, -D / 2));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winY1 - winY0),
    new THREE.MeshStandardMaterial({ color: "#d8ecf2", transparent: true, opacity: 0.06, depthWrite: false, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide }));
  glass.position.set(0, (winY0 + winY1) / 2, -D / 2 + 0.06); scene.add(glass);
  const frameM = mat({ color: p.frameColor ?? "#3a4046", roughness: 0.45, metalness: 0.4 });
  for (let i = 0; i <= 2; i++) scene.add(box(0.12, winY1 - winY0, 0.16, frameM, -winW / 2 + (winW / 2) * i, (winY0 + winY1) / 2, -D / 2 + 0.08));
  scene.add(box(winW, 0.12, 0.16, frameM, 0, winY0, -D / 2 + 0.08));
  scene.add(box(winW, 0.12, 0.16, frameM, 0, winY1, -D / 2 + 0.08));
  // a sill to put a hand on
  scene.add(box(winW + 0.5, 0.22, 0.9, texMat("#e0dacd", "#b0a798", 2, seed + 9), 0, winY0 - 0.11, -D / 2 + 0.45));

  // the way out: a door on the right wall (the stairs are behind it)
  scene.add(box(0.14, 3.6, 1.9, mat({ color: p.doorColor ?? "#7a5638", roughness: 0.7 }), W / 2 - 0.12, 1.8, p.doorZ ?? 2.4));
  scene.add(box(0.1, 0.12, 0.5, mat({ color: "#d8d0bc", metalness: 0.7, roughness: 0.3 }), W / 2 - 0.22, 1.9, (p.doorZ ?? 2.4) - 0.7));

  // furniture to a person: bed 2.6 x 4.4, nightstand, lamp, curtains at the window edges only
  const cloth = texMat(p.bedColor ?? "#eae5db", p.bedDark ?? "#bdb5a6", 2, seed + 3, 0.95);
  scene.add(box(2.8, 0.5, 4.6, mat({ color: p.bedFrame ?? "#463f38", roughness: 0.8 }), -W / 2 + 2.1, 0.25, 1.4));
  scene.add(box(2.6, 0.7, 4.4, cloth, -W / 2 + 2.1, 0.75, 1.4));
  scene.add(box(1.0, 0.5, 1.0, mat({ color: p.tableColor ?? "#6b5138", roughness: 0.6 }), -W / 2 + 1.2, 0.25, -1.6));
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.62, 14), mat({ color: "#f6ecd4", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 1.6 }));
  lamp.position.set(-W / 2 + 1.2, 1.05, -1.6); scene.add(lamp);
  const lampLight = new THREE.PointLight("#ffcf96", 9, 9, 2);
  lampLight.position.set(-W / 2 + 1.2, 1.3, -1.6); scene.add(lampLight);
  const winFill = new THREE.DirectionalLight("#dbe9f4", 2.2);
  winFill.position.set(0, 4.2, -D / 2 - 6); winFill.target.position.set(0, 2.4, 1.5);
  scene.add(winFill, winFill.target);
  const curtain = mat({ color: p.curtainColor ?? "#7f8e99", roughness: 1, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(0.9, winY1 - winY0 + 0.7, 6, 2), curtain);
    c.position.set(sx * (winW / 2 - 0.45), (winY0 + winY1) / 2 + 0.3, -D / 2 + 0.55); scene.add(c);
  }

  // outside: the drop to the street, the sea, the ships, the city roofs below the sill, the sky
  const floorY = p.floorY as number;
  const sea = seaSurface(320, 240, p.seaColor ?? "#3a6f83", -110, p.seaY ?? floorY + 1.2);
  scene.add(sea.mesh);
  const cityM = texMat(p.cityColor ?? "#8f887c", p.cityDark ?? "#5f584f", 4, seed + 4);
  for (const b of cityBlocks(26, cityM, { x0: -34, x1: 34, z0: -12, z1: -46, baseY: floorY, seed: seed + 11, hMin: 16, hMax: 26 })) scene.add(b);
  const ships: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const s = box(2.6 + r() * 1.4, 0.5, 0.9 + r() * 0.5, mat({ color: "#3c4148", roughness: 0.7 }), -14 + i * 9, floorY + 1.4, -52 - r() * 14);
    ships.push(s); scene.add(s);
  }
  const wave = waveWall({ ...p, waveWidth: 120, waveHeight: 34 });
  scene.add(wave);
  scene.add(skyPlane(p.skyColor ?? "#bfd4e2", 12, -150, 600, 200));

  const t0 = p.waveFrom ?? -160, t1 = p.waveTo ?? -12, f0 = p.waveF0 ?? 0, f1 = p.waveF1 ?? 120;
  const drainDepth = p.drainDepth ?? 5;
  const updaters: Vfx[] = [{
    object: anchor,
    update(f: number) {
      const t = f / 30;
      sea.update(t, 0.12);
      const u = Math.min(1, Math.max(0, (f - f0) / Math.max(1, f1 - f0)));
      wave.position.z = t0 + (t1 - t0) * u * u;
      wave.position.y = (p.waveHeight ?? 34) / 2 + floorY;
      wave.visible = p.wave !== false;
      const drain = p.drain ? Math.min(1, Math.max(0, (f - (p.drainF0 ?? 0)) / Math.max(1, (p.drainF1 ?? 90) - (p.drainF0 ?? 0)))) : 0;
      sea.mesh.position.y = (p.seaY ?? floorY + 1.2) - drain * drainDepth;
      for (let i = 0; i < ships.length; i++) ships[i].position.y = floorY + 1.4 - drain * drainDepth * 0.9;
    },
  }];
  return updaters;
};
