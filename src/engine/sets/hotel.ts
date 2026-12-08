// SET: hotel — one file, three places for the tsunami story.
//   mode "room"  : a hotel room with a full-width window onto the sea and the city below (the wave comes past it)
//   mode "inner" : a windowless concrete room on the floor, with a door, pipes and water that rises
//   mode "roof"  : the roof slab with a parapet, the drowned city below, the water and a rescue boat
// Coordinates are studs; the camera lives on the +Z side of the room unless a shot says otherwise.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, toTexture } from "../tex/textures";
import type { Vfx } from "../vfx";

type P = Record<string, any>;
export type HotelParams = P;

const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
const texMat = (color: string, dark: string, rep: number, seed: number, rough = 0.85) =>
  mat({ map: toTexture(noiseCanvas({ size: 512, seed, dark, light: color, baseCells: 6, octaves: 4, contrast: 1.15, grain: 0.35 }), [rep, rep]), roughness: rough });

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  b.castShadow = true;
  b.receiveShadow = true;
  return b;
};

/** a sea of water: a big plane with a slow swell driven per frame */
const seaSurface = (w: number, d: number, color: string, z: number, y: number) => {
  const geo = new THREE.PlaneGeometry(w, d, 40, 40);
  geo.rotateX(-Math.PI / 2);
  const base = geo.attributes.position.array.slice() as Float32Array;
  const m = mat({ color, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.94 });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(0, y, z);
  mesh.receiveShadow = true;
  const update = (t: number, amp = 0.35) => {
    const a = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      const x = base[i], zz = base[i + 2];
      a[i + 1] = Math.sin(x * 0.09 + t * 0.7) * amp + Math.cos(zz * 0.07 - t * 0.5) * amp * 0.8;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return { mesh, update };
};

/** the wall of water: a wide box that slides in from the sea */
const waveWall = (p: P) => {
  const g = new THREE.Group();
  const m = mat({ color: p.waveColor ?? "#2f6f7a", roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(p.waveWidth ?? 220, p.waveHeight ?? 90, 18), m);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat({ color: "#e8f2f4", roughness: 0.5, transparent: true, opacity: 0.85 }));
  crest.scale.set((p.waveWidth ?? 220) / 2, 6, 9);
  crest.position.y = (p.waveHeight ?? 90) / 2;
  g.add(body, crest);
  g.position.set(0, (p.waveHeight ?? 90) / 2 - 20, p.waveZ0 ?? -320);
  return g;
};

export const buildHotel = (scene: THREE.Scene, params: HotelParams, seed = 1) => {
  const p: P = { mode: "room", width: 34, depth: 30, height: 18, ...params };
  const r = rng(seed);
  const updaters: Vfx[] = [];
  const anchor = new THREE.Object3D();
  scene.add(anchor);
  const W = p.width as number, D = p.depth as number, H = p.height as number;

  if (p.mode === "room") {
    const wall = texMat(p.wallColor ?? "#cdd3d8", p.wallDark ?? "#9aa3ab", 3, seed + 1);
    const floorM = texMat(p.floorColor ?? "#8a6a4e", p.floorDark ?? "#5d4633", 6, seed + 2, 0.7);
    const ceil = mat({ color: p.ceilingColor ?? "#e8eaec", roughness: 0.95 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceil);
    ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; scene.add(ceiling);
    // side and back walls; the back wall carries the window opening
    scene.add(box(0.6, H, D, wall, -W / 2, H / 2, 0));
    scene.add(box(0.6, H, D, wall, W / 2, H / 2, 0));
    const winW = p.winWidth ?? 24, winY0 = p.winY0 ?? 4.5, winY1 = p.winY1 ?? 12.6;
    const side = (W - winW) / 2;
    scene.add(box(side, H, 0.6, wall, -(winW / 2 + side / 2), H / 2, -D / 2));
    scene.add(box(side, H, 0.6, wall, winW / 2 + side / 2, H / 2, -D / 2));
    scene.add(box(winW, winY0, 0.6, wall, 0, winY0 / 2, -D / 2));
    scene.add(box(winW, H - winY1, 0.6, wall, 0, (H + winY1) / 2, -D / 2));
    // glass and frame
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winY1 - winY0),
      new THREE.MeshStandardMaterial({ color: "#cfe3ea", transparent: true, opacity: 0.09, depthWrite: false, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide }));
    glass.position.set(0, (winY0 + winY1) / 2, -D / 2 + 0.1); scene.add(glass);
    const frameM = mat({ color: p.frameColor ?? "#2f3438", roughness: 0.5, metalness: 0.3 });
    for (let i = 0; i <= 3; i++) scene.add(box(0.35, winY1 - winY0, 0.4, frameM, -winW / 2 + (winW / 3) * i, (winY0 + winY1) / 2, -D / 2 + 0.15));
    scene.add(box(winW, 0.35, 0.4, frameM, 0, winY0, -D / 2 + 0.15));
    scene.add(box(winW, 0.35, 0.4, frameM, 0, winY1, -D / 2 + 0.15));
    // the way out: a door on the right wall
    const doorM = mat({ color: p.doorColor ?? "#6b4b34", roughness: 0.7 });
    scene.add(box(0.3, 9, 4.6, doorM, W / 2 - 0.35, 4.5, p.doorZ ?? 6));
    scene.add(box(0.12, 0.9, 0.25, mat({ color: "#c9c2b0", metalness: 0.6, roughness: 0.35 }), W / 2 - 0.6, 4.6, (p.doorZ ?? 6) - 1.7));
    // furniture: a bed, a side table, a lamp, curtains
    const cloth = texMat(p.bedColor ?? "#e6e2da", p.bedDark ?? "#b9b2a6", 2, seed + 3, 0.95);
    scene.add(box(9, 1.4, 13, cloth, -W / 2 + 7, 2.0, 2));
    scene.add(box(9.4, 2.4, 13.4, mat({ color: p.bedFrame ?? "#3b3f45", roughness: 0.8 }), -W / 2 + 7, 0.9, 2));
    scene.add(box(3.4, 1.6, 3.4, mat({ color: p.tableColor ?? "#5b4634", roughness: 0.6 }), -W / 2 + 12.5, 0.8, -3.5));
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 14), mat({ color: "#f2e6c8", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 1.4 }));
    lamp.position.set(-W / 2 + 12.5, 2.9, -3.5); scene.add(lamp);
    const lampLight = new THREE.PointLight("#ffcf96", 90, 46, 2);
    lampLight.position.set(-W / 2 + 12.5, 3.6, -3.5);
    scene.add(lampLight);
    const winFill = new THREE.DirectionalLight("#cfe0ee", 1.5);
    winFill.position.set(0, 9, -D / 2 - 12);
    winFill.target.position.set(0, 4, 4);
    scene.add(winFill, winFill.target);
    const curtain = mat({ color: p.curtainColor ?? "#6f7f8c", roughness: 1, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(3.2, winY1 - winY0 + 1.6, 8, 2), curtain);
      c.position.set(sx * (winW / 2 - 1.2), (winY0 + winY1) / 2 + 0.4, -D / 2 + 1.1); scene.add(c);
    }
    // outside: the sea, the ships, the city strip, the sky beyond
    const sea = seaSurface(700, 460, p.seaColor ?? "#3a6f83", -260, p.seaY ?? -4);
    scene.add(sea.mesh);
    const cityM = texMat(p.cityColor ?? "#8d8579", p.cityDark ?? "#5b544a", 4, seed + 4);
    for (let i = 0; i < 26; i++) {
      const bw = 5 + r() * 9, bh = 6 + r() * 16, bd = 5 + r() * 8;
      const b = box(bw, bh, bd, cityM, -110 + i * 9 + r() * 3, (p.cityY ?? -3) + bh / 2, -70 - r() * 40);
      scene.add(b);
    }
    const ships: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const s = box(9 + r() * 6, 1.6, 3 + r() * 2, mat({ color: "#3c4148", roughness: 0.7 }), -60 + i * 26, p.shipY ?? 0, -150 - r() * 60);
      ships.push(s); scene.add(s);
    }
    const wave = waveWall({ ...p });
    scene.add(wave);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1400, 500),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(p.skyColor ?? "#b8cdd8"), fog: false }));
    sky.position.set(0, 150, -520); scene.add(sky);

    const t0 = p.waveFrom ?? -320, t1 = p.waveTo ?? -60;
    const f0 = p.waveF0 ?? 0, f1 = p.waveF1 ?? 120;
    updaters.push({
      object: anchor,
      update(f) {
        const t = f / 30;
        sea.update(t);
        const u = Math.min(1, Math.max(0, (f - f0) / Math.max(1, f1 - f0)));
        wave.position.z = t0 + (t1 - t0) * u * u;
        wave.visible = p.wave !== false;
        // the sea drains away before the wave arrives
        const drain = p.drain ? Math.min(1, Math.max(0, (f - (p.drainF0 ?? 0)) / Math.max(1, (p.drainF1 ?? 90) - (p.drainF0 ?? 0)))) : 0;
        sea.mesh.position.y = (p.seaY ?? -4) - drain * (p.drainDepth ?? 18);
        for (let i = 0; i < ships.length; i++) ships[i].position.y = (p.shipY ?? 0) - drain * (p.drainDepth ?? 18) * 0.95;
      },
    });
  }

  if (p.mode === "inner") {
    const wall = texMat(p.wallColor ?? "#9aa0a4", p.wallDark ?? "#6f767b", 3, seed + 5);
    const floorM = mat({ color: p.floorColor ?? "#7d7f80", roughness: 0.9 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat({ color: "#8b9094", roughness: 1 }));
    ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; scene.add(ceiling);
    scene.add(box(0.7, H, D, wall, -W / 2, H / 2, 0));
    scene.add(box(0.7, H, D, wall, W / 2, H / 2, 0));
    scene.add(box(W, H, 0.7, wall, 0, H / 2, -D / 2));
    scene.add(box(W, H, 0.7, wall, 0, H / 2, D / 2));
    // the stuck exit door on the back wall, and the pipes along the ceiling
    scene.add(box(5.2, 9, 0.4, mat({ color: "#5f6a70", roughness: 0.6, metalness: 0.3 }), -3, 4.5, -D / 2 + 0.5));
    const pipeM = mat({ color: "#8e9a8c", roughness: 0.5, metalness: 0.4 });
    for (const z of [-4, 2]) scene.add(box(W - 2, 0.6, 0.6, pipeM, 0, H - 1.6, z));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), mat({ color: "#fff4d8", emissive: new THREE.Color("#ffe9b0"), emissiveIntensity: p.lightOn === false ? 0 : 2.2 }));
    bulb.position.set(0, H - 1.2, 0); scene.add(bulb);
    // debris
    for (let i = 0; i < 10; i++) scene.add(box(1 + r() * 2.4, 0.5 + r() * 1.2, 1 + r() * 2, mat({ color: "#6b5f52", roughness: 0.95 }), -W / 2 + 2 + r() * (W - 4), 0.4, -D / 2 + 2 + r() * (D - 4)));
    // the water inside, rising then stopping
    const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.4, D - 1.4, 1, 1),
      new THREE.MeshStandardMaterial({ color: p.waterColor ?? "#33565e", roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.9 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = p.level0 ?? 0.05;
    scene.add(water);
    const l0 = p.level0 ?? 0.05, l1 = p.level1 ?? 5.5, wf0 = p.riseF0 ?? 0, wf1 = p.riseF1 ?? 90;
    updaters.push({
      object: anchor,
      update(f) {
        const u = Math.min(1, Math.max(0, (f - wf0) / Math.max(1, wf1 - wf0)));
        water.position.y = l0 + (l1 - l0) * (u * u * (3 - 2 * u));
        water.position.y += Math.sin(f * 0.12) * 0.03;
      },
    });
  }

  if (p.mode === "roof") {
    const slab = texMat(p.floorColor ?? "#9a938a", p.floorDark ?? "#6d675f", 4, seed + 6);
    const roof = box(34, 1.4, 30, slab, 0, -0.7, 0);
    scene.add(roof);
    const par = mat({ color: p.parapetColor ?? "#b9b2a6", roughness: 0.9 });
    scene.add(box(34, 3.2, 1, par, 0, 1.6, -14.5));
    scene.add(box(1, 3.2, 30, par, -16.5, 1.6, 0));
    scene.add(box(1, 3.2, 30, par, 16.5, 1.6, 0));
    // the drowned city below: blocks standing in the water
    const water = seaSurface(900, 900, p.waterColor ?? "#2c5560", -260, p.waterY ?? -26);
    scene.add(water.mesh);
    const cityM = texMat(p.cityColor ?? "#8d8579", p.cityDark ?? "#5b544a", 4, seed + 7);
    for (let i = 0; i < 40; i++) {
      const bw = 6 + r() * 12, bh = 10 + r() * 34, bd = 6 + r() * 12;
      const x = -220 + r() * 440, z = -420 + r() * 300;
      const b = box(bw, bh, bd, cityM, x, (p.waterY ?? -26) + bh / 2 - 4, z);
      scene.add(b);
    }
    // a rescue boat with a light
    const boat = new THREE.Group();
    boat.add(box(9, 2.4, 4, mat({ color: "#d8dde0", roughness: 0.5 }), 0, 0.6, 0));
    boat.add(box(4, 2.2, 3, mat({ color: "#3f6f86", roughness: 0.5 }), -1, 2.6, 0));
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), mat({ color: "#fff6d0", emissive: new THREE.Color("#fff0a8"), emissiveIntensity: 3 }));
    beacon.position.set(1.5, 2.6, 0); boat.add(beacon);
    boat.position.set(p.boatX ?? 34, p.waterY ?? -26, p.boatZ ?? -70);
    scene.add(boat);
    // the second wave on the horizon
    const wave = waveWall({ ...p, waveWidth: 420, waveHeight: 60, waveZ0: p.waveZ ?? -420 });
    scene.add(wave);
    updaters.push({
      object: anchor,
      update(f) {
        water.update(f / 30, 0.6);
        boat.position.y = (p.waterY ?? -26) + Math.sin(f * 0.09) * 0.6;
        boat.rotation.z = Math.sin(f * 0.07) * 0.03;
        const u = Math.min(1, Math.max(0, (f - (p.waveF0 ?? 0)) / Math.max(1, (p.waveF1 ?? 200) - (p.waveF0 ?? 0))));
        wave.position.z = (p.waveZ ?? -420) + u * 90;
        wave.visible = p.wave !== false;
        beacon.material.emissiveIntensity = 1.5 + Math.abs(Math.sin(f * 0.15)) * 3;
      },
    });
  }

  return updaters;
};
