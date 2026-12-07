// The wadi: one desert valley used for the whole flood story. Five areas in one set:
//   the channel bed (where the water runs), the rock tower he climbs, the fallen trunk across the way,
//   the dry bank on the far side, and the dam wall upstream that the last shot reveals.
// Everything is procedural: rubble for the canyon walls and the rock, layered noise for the gravel and sand.
import * as THREE from "three";
import { fbmField } from "../tex/textures";
import { groundRelief, rubbleMaterial } from "../tex/relief";
import { hash01 } from "../core/rng";
import { rockSurface } from "../tex/pbr";

export type WadiParams = {
  seed: number;
  /** canyon wall distance from the channel centre */
  width: number;
  /** the dam upstream: a wall across the valley plus its warning beacon */
  dam: boolean;
  /** beacon on (the reveal) */
  beacon: boolean;
  /** a few dead bushes and stones scattered on the banks */
  scatter: number;
  /** wear the photographed CC0 rock set instead of the canvas noise (needs preloadTextures) */
  textured?: boolean;
};

export const WADI_DEFAULTS: WadiParams = { seed: 7, width: 17, dam: true, beacon: false, scatter: 1, textured: false };

const sandCanvas = (S: number, seed: number, light: string, dark: string, pebbles: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const a = new THREE.Color(light), b = new THREE.Color(dark);
  const n1 = fbmField(S, seed, 6, 4), n2 = fbmField(S, seed + 3, 48, 3);
  const img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const t = Math.min(1, Math.max(0, n1[i] * 0.65 + n2[i] * 0.35));
    img.data[i * 4] = (a.r + (b.r - a.r) * t) * 255;
    img.data[i * 4 + 1] = (a.g + (b.g - a.g) * t) * 255;
    img.data[i * 4 + 2] = (a.b + (b.b - a.b) * t) * 255;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // loose stones: small lit ellipses with a shadow side, denser than the noise so the bed reads as gravel
  for (let i = 0; i < pebbles; i++) {
    const x = hash01(i, seed) * S, y = hash01(i + 91, seed) * S, r = 1.2 + hash01(i + 17, seed) * 3.4;
    const tone = 0.35 + hash01(i + 41, seed) * 0.5;
    g.fillStyle = `rgba(${Math.round(30 + tone * 90)},${Math.round(26 + tone * 80)},${Math.round(22 + tone * 66)},0.85)`;
    g.beginPath();
    g.ellipse(x, y, r, r * (0.6 + hash01(i + 7, seed) * 0.5), hash01(i + 3, seed) * 3.14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = `rgba(255,238,214,${0.10 + tone * 0.12})`;
    g.beginPath();
    g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.55, r * 0.4, 0, 0, Math.PI * 2);
    g.fill();
  }
  return c;
};

/** a lumpy rock: an icosahedron pushed around by noise, flat-shaded so it reads as stone */
const rock = (r: number, seed: number, squash = 0.8) => {
  const geo = new THREE.IcosahedronGeometry(r, 3);
  const pos = geo.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 1 + (hash01(Math.round(v.x * 13 + v.y * 7 + v.z * 3 + seed), seed) - 0.5) * 0.34;
    v.multiplyScalar(k);
    v.y *= squash;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
};

export const buildWadi = (scene: THREE.Scene, p: WadiParams) => {
  const seed = p.seed;

  // ---- ground: gravel in the channel, sand on the banks
  const gravelMat = (p.textured ? rockSurface({ tint: "#cfae86", repeat: [22, 30], normal: 1.6, rough: 0.98 }) : null)
    ?? groundRelief(sandCanvas(512, seed, "#9c7f60", "#4a3524", 900), seed, { repeat: [26, 34], strength: 2.4, cells: 90 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 260), gravelMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 10);
  ground.receiveShadow = true;
  scene.add(ground);

  const sandMat = groundRelief(sandCanvas(512, seed + 5, "#c9a473", "#7a5334", 120), seed + 5, { repeat: [10, 16], strength: 1.1, cells: 40 });
  for (const sx of [-1, 1]) {
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(38, 260), sandMat);
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(sx * 26, 0.06, 10);
    bank.receiveShadow = true;
    scene.add(bank);
  }

  // ---- canyon walls: long rubble faces, warm orange, lit from above
  const wallMat = (p.textured ? rockSurface({ tint: "#c68a5f", repeat: [8, 3], normal: 3.0 }) : null)
    ?? rubbleMaterial({ seed: seed + 11, cells: 10, aspect: 2.4, light: "#c4744a", dark: "#7d3f28", mortar: "#4a241a", repeat: [7, 3], size: 512, strength: 3.4 }).material;
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(260, 26, 24, 6), wallMat);
    const pos = wall.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(y * 0.35 + i) * 0.6 + hash01(i, seed) * 0.5); // a little relief so the face is not a flat card
    }
    wall.geometry.computeVertexNormals();
    wall.position.set(sx * p.width, 8, 10);
    wall.rotation.y = sx * Math.PI / 2;
    wall.receiveShadow = true;
    wall.castShadow = true;
    scene.add(wall);
  }

  // ---- the rock tower he climbs: stacked lumps with a ledge halfway and a flat top
  const rockMat = (p.textured ? rockSurface({ tint: "#b8834f", repeat: [2, 2], normal: 2.6 }) : null)
    ?? rubbleMaterial({ seed: seed + 21, cells: 6, light: "#a9714c", dark: "#5f3a26", mortar: "#3a2018", repeat: [2, 2], size: 512, strength: 2.6 }).material;
  if (!p.textured) (rockMat as THREE.MeshStandardMaterial).flatShading = true;
  const tower = new THREE.Group();
  const lumps: [number, number, number, number][] = [
    // x, y, z, radius
    [0, 1.4, 0, 2.6], [0.5, 4.0, 0.3, 2.2], [-0.4, 6.2, -0.2, 1.9], [0.2, 8.2, 0.1, 1.6], [0, 9.4, 0, 1.15],
  ];
  lumps.forEach(([x, y, z, r], i) => {
    const m = new THREE.Mesh(rock(r, seed + i * 7), rockMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    tower.add(m);
  });
  // the ledge halfway up, where the shot of him reaching for the trunk happens
  const ledge = new THREE.Mesh(rock(1.5, seed + 91, 0.35), rockMat);
  ledge.position.set(-1.6, 5.0, 0.9);
  ledge.castShadow = true;
  tower.add(ledge);
  tower.position.set(6.5, 0, 9);
  scene.add(tower);

  // ---- the fallen trunk lying across the way, within reach of the ledge
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#4a3626", roughness: 0.95 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 9, 10), trunkMat);
  trunk.rotation.set(0.1, 0.35, Math.PI / 2 - 0.16);
  trunk.position.set(3.4, 5.6, 9.6);
  trunk.castShadow = true;
  scene.add(trunk);
  // thorns: short dark spikes along the trunk
  const thornMat = new THREE.MeshStandardMaterial({ color: "#2b2119", roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 5), thornMat);
    thorn.position.set(3.4 + (t - 0.5) * 8.4, 5.6 + Math.sin(t * 9) * 0.25 + 0.32, 9.6 + (t - 0.5) * 2.4);
    thorn.rotation.set(hash01(i, seed) * 1.2 - 0.6, 0, hash01(i + 5, seed) * 2 - 1);
    scene.add(thorn);
  }
  // a few dead branches off the trunk
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.6, 6), trunkMat);
    b.position.set(3.4 + (i - 1.5) * 1.9, 6.3, 9.6);
    b.rotation.set(0.4, 0, 0.7 - i * 0.35);
    b.castShadow = true;
    scene.add(b);
  }

  // ---- the dry bank on the far side: a raised sand shelf he ends on
  const bank = new THREE.Mesh(rock(6.5, seed + 31, 0.22), sandMat);
  bank.position.set(-11, 0.4, 20);
  bank.receiveShadow = true;
  scene.add(bank);

  // ---- the dam upstream: a wall across the valley with a spillway notch and a beacon on the parapet
  if (p.dam) {
    const damMat = (p.textured ? rockSurface({ tint: "#9a958c", repeat: [10, 2], normal: 2.2, rough: 0.95 }) : null)
      ?? new THREE.MeshStandardMaterial({ color: "#6d6a63", roughness: 0.9 });
    const dam = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(78, 16, 3), damMat);
    wall.position.y = 4;
    dam.add(wall);
    for (let i = 0; i < 5; i++) { // spillway bays: gaps cut by standing piers
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 9, 4.2), damMat);
      pier.position.set((i - 2) * 9, 7.5, 0);
      dam.add(pier);
    }
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(78, 1.1, 3.6), damMat);
    parapet.position.y = 12.4;
    dam.add(parapet);
    dam.position.set(0, 0, -62);
    dam.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    scene.add(dam);
    // the warning beacon: a lamp on the parapet that the reveal turns on
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: new THREE.Color("#ff9a3c"), emissiveIntensity: p.beacon ? 6 : 0.15, roughness: 0.4 }),
    );
    lamp.position.set(6, 13.6, -60.4);
    scene.add(lamp);
    if (p.beacon) {
      const light = new THREE.PointLight("#ffb066", 60, 70, 2);
      light.position.copy(lamp.position);
      scene.add(light);
    }
  }

  // ---- scatter: dead bushes and stones on the banks
  const bushMat = new THREE.MeshStandardMaterial({ color: "#5a4a30", roughness: 1, flatShading: true });
  for (let i = 0; i < Math.round(18 * p.scatter); i++) {
    const sx = hash01(i, seed + 3) > 0.5 ? 1 : -1;
    const bush = new THREE.Mesh(rock(0.5 + hash01(i + 2, seed) * 0.7, seed + i, 0.7), bushMat);
    bush.position.set(sx * (p.width - 4 - hash01(i + 9, seed) * 9), 0.15, -40 + hash01(i + 4, seed) * 100);
    bush.castShadow = true;
    scene.add(bush);
  }
};
