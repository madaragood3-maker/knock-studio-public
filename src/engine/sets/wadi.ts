// The wadi: one desert valley used for the whole flood story. Five areas in one set:
//   the channel bed (where the water runs), the rock tower he climbs, the fallen trunk across the way,
//   the dry bank on the far side, and the dam wall upstream that the last shot reveals.
// Everything is procedural: rubble for the canyon walls and the rock, layered noise for the gravel and sand.
import * as THREE from "three";
import { fbmField } from "../tex/textures";
import { groundRelief, rubbleMaterial } from "../tex/relief";
import { hash01, rng } from "../core/rng";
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
  /** how busy the valley is: 1 = the story set, 2 = dense with props and debris */
  density?: number;
};

export const WADI_DEFAULTS: WadiParams = { seed: 7, width: 17, dam: true, beacon: false, scatter: 1, textured: false, density: 1 };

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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 260, 60, 80), gravelMat);
  {
    // a shallow channel: flat under the path, rising into the banks, so the bed is not a table top
    const pos = ground.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const out = Math.min(1, Math.max(0, (Math.abs(x) - 7) / 14));
      const h = (0.55 * out * out + 0.18 * out) * (0.7 + 0.6 * hash01(Math.round(x * 3) + Math.round(y * 3) * 97, seed + 61));
      pos.setZ(i, h);
    }
    ground.geometry.computeVertexNormals();
  }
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
  const trunkGroup = new THREE.Group();
  trunkGroup.position.set(0, -5.15, 0);
  scene.add(trunkGroup);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 9, 10), trunkMat);
  trunk.rotation.set(0.1, 0.35, Math.PI / 2 - 0.16);
  trunk.position.set(3.4, 5.6, 9.6);
  trunk.castShadow = true;
  trunkGroup.add(trunk);
  // thorns: short dark spikes along the trunk
  const thornMat = new THREE.MeshStandardMaterial({ color: "#2b2119", roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 5), thornMat);
    thorn.position.set(3.4 + (t - 0.5) * 8.4, 5.6 + Math.sin(t * 9) * 0.25 + 0.32, 9.6 + (t - 0.5) * 2.4);
    thorn.rotation.set(hash01(i, seed) * 1.2 - 0.6, 0, hash01(i + 5, seed) * 2 - 1);
    trunkGroup.add(thorn);
  }
  // a few dead branches off the trunk
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.6, 6), trunkMat);
    b.position.set(3.4 + (i - 1.5) * 1.9, 6.3, 9.6);
    b.rotation.set(0.4, 0, 0.7 - i * 0.35);
    b.castShadow = true;
    trunkGroup.add(b);
  }

  // ---- the dry bank on the far side: a raised sand shelf he ends on
  // this shelf is six and a half studs across: parked at -11,20 its flank sat two studs from the walk lens
  // and filled the bottom corner of the frame, so it moves out to the side of the camera path
  const bank = new THREE.Mesh(rock(6.5, seed + 31, 0.22), sandMat);
  bank.position.set(-13.8, 0.4, 15.5);
  bank.receiveShadow = true;
  scene.add(bank);

  // ---- the dam upstream: a wall across the valley with a spillway notch and a beacon on the parapet
  if (p.dam) {
    const damMat = (p.textured ? rockSurface({ tint: "#9a958c", repeat: [10, 2], normal: 2.2, rough: 0.95 }) : null)
      ?? new THREE.MeshStandardMaterial({ color: "#6d6a63", roughness: 0.9 });
    const dam = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: "#5c6166", roughness: 0.55, metalness: 0.6 });
    const rail = new THREE.MeshStandardMaterial({ color: "#8d9299", roughness: 0.5, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(78, 17, 6), damMat);
    body.position.set(0, 4.5, 0);
    dam.add(body);
    const slope = new THREE.Mesh(new THREE.BoxGeometry(78, 19, 5), damMat);
    slope.position.set(0, 4, 4.2);
    slope.rotation.x = -0.16;
    dam.add(slope);
    for (let i = -4; i <= 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 15, 7.5), damMat);
      b.position.set(i * 8.6, 5.5, 5.4);
      b.rotation.x = -0.16;
      dam.add(b);
    }
    const crest = new THREE.Mesh(new THREE.BoxGeometry(80, 0.9, 6.4), damMat);
    crest.position.set(0, 13.2, 0);
    dam.add(crest);
    for (const zz of [-3.1, 3.1]) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(80, 0.5, 0.5), damMat);
      kerb.position.set(0, 13.8, zz);
      dam.add(kerb);
      for (let i = -13; i <= 13; i++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 6), rail);
        post.position.set(i * 3, 14.9, zz);
        dam.add(post);
      }
      for (const yy of [14.3, 15.6]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 78, 6), rail);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, yy, zz);
        dam.add(bar);
      }
    }
    for (let i = -1; i <= 1; i++) {
      const x = i * 9.4;
      const bay = new THREE.Mesh(new THREE.BoxGeometry(7.6, 9.6, 7.2), new THREE.MeshStandardMaterial({ color: "#2f3338", roughness: 0.9 }));
      bay.position.set(x, 7.4, 0.4);
      dam.add(bay);
      for (const sx of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 10.4, 8.2), steel);
        frame.position.set(x + sx * 4.1, 7.4, 0.4);
        dam.add(frame);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.8, 8.2), steel);
      top.position.set(x, 12.7, 0.4);
      dam.add(top);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.4, 0.7), steel);
      leaf.position.set(x, 11.4, 4.0);
      dam.add(leaf);
      for (const sx of [-1, 1]) {
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 5), rail);
        chain.position.set(x + sx * 2.4, 12.0, 4.0);
        dam.add(chain);
      }
    }
    for (let i = 0; i < 12; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.1), damMat);
      step.position.set(-30, 1.4 + i * 1.05, 6.6 - i * 0.42);
      dam.add(step);
    }
    const house = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.4, 4.2), new THREE.MeshStandardMaterial({ color: "#b7ac97", roughness: 0.9 }));
    house.position.set(24, 15.4, 0);
    dam.add(house);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.4, 4.8), steel);
    roof.position.set(24, 17.2, 0);
    dam.add(roof);
    // water stains down the face: a dam wall reads as a dam when it is marked by the water it holds back
    const stainMat = new THREE.MeshBasicMaterial({ color: "#4a4038", transparent: true, opacity: 0.22, depthWrite: false });
    const sr = rng(seed + 91);
    for (let i = 0; i < 22; i++) {
      const w = 0.6 + sr() * 2.6, h = 2.5 + sr() * 9;
      const st = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stainMat);
      st.position.set(-37 + i * 3.4 + sr() * 1.6, 13.5 - h * 0.5, 3.02);
      dam.add(st);
    }
    // penstocks: fat pipes running down the face with a valve wheel, so the wall has machinery on it
    for (const [px, pr] of [[-20.5, 0.95], [-17.2, 0.7], [14.6, 0.8]] as [number, number][]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 11.4, 12), steel);
      pipe.position.set(px, 7.6, 3.1);
      dam.add(pipe);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 6, 14), rail);
      wheel.position.set(px, 5.2, 3.9);
      dam.add(wheel);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), rail);
      stem.rotation.x = Math.PI / 2;
      stem.position.set(px, 5.2, 3.5);
      dam.add(stem);
    }
    // construction joints and a waterline: a flat grey face reads as a painted wall without them
    const jointMat = new THREE.MeshStandardMaterial({ color: "#6f6b62", roughness: 0.95 });
    for (const jy of [2.4, 5.0, 7.6, 10.2, 12.4]) {
      const joint = new THREE.Mesh(new THREE.BoxGeometry(78, 0.2, 0.14), jointMat);
      joint.position.set(0, jy, 3.05);
      dam.add(joint);
    }
    const waterline = new THREE.Mesh(new THREE.BoxGeometry(78, 1.5, 0.1), new THREE.MeshStandardMaterial({ color: "#4d4238", roughness: 1 }));
    waterline.position.set(0, 0.85, 3.06);
    dam.add(waterline);
    // spillway: a chute down the face with a live sheet of water in it, so the wall is doing a job
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.7, 12.4, 5.6), damMat);
      wing.position.set(15.5 + sx * 2.7, 6.6, 4.6);
      wing.rotation.x = -0.17;
      dam.add(wing);
    }
    const sheetMat = new THREE.MeshStandardMaterial({
      color: "#cfe6e8", transparent: true, opacity: 0.6, roughness: 0.14, metalness: 0.15,
      emissive: new THREE.Color("#9cc6cb"), emissiveIntensity: 0.22, side: THREE.DoubleSide,
    });
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 12.6, 8, 16), sheetMat);
    spill.position.set(15.5, 6.6, 5.0);
    spill.rotation.x = -0.17;
    dam.add(spill);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 24), new THREE.MeshStandardMaterial({ color: "#dff0f1", transparent: true, opacity: 0.55, roughness: 0.2 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(15.5, 0.14, 7.2);
    dam.add(pool);
    // lamps along the crest: scale cues, and they read as a lit line at this hour
    const lampGlass = new THREE.MeshStandardMaterial({ color: "#ffe6bc", emissive: new THREE.Color("#ffb85e"), emissiveIntensity: 1.6, roughness: 0.4 });
    for (let i = -4; i <= 4; i++) {
      const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.0, 6), rail);
      post2.position.set(i * 8.6, 15.2, 2.6);
      dam.add(post2);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), lampGlass);
      head.position.set(i * 8.6, 16.8, 2.6);
      dam.add(head);
    }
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

  // ---- props: the valley is not an empty plane. Debris, a stranded vehicle, a sign, barrels, boulders, a culvert.
  const D = Math.max(0, p.density ?? 1);
  if (D > 0) {
    const rust = new THREE.MeshStandardMaterial({ color: "#8a4a2a", roughness: 0.85, metalness: 0.25 });
    const paint = new THREE.MeshStandardMaterial({ color: "#3f6b78", roughness: 0.6, metalness: 0.3 });
    const metal = new THREE.MeshStandardMaterial({ color: "#8d9299", roughness: 0.5, metalness: 0.55 });
    const stoneMat = (p.textured ? rockSurface({ tint: "#a98b68", repeat: [2, 2], normal: 1.8 }) : null)
      ?? new THREE.MeshStandardMaterial({ color: "#7d6650", roughness: 1, flatShading: true });

    // keep the camera positions of the story shots clear: a boulder parked in front of a lens fills the frame
    // a radius this size is measured to the boulder's centre, so it has to be wider than the rock itself:
    // at 6 a three-stud boulder still parked its face in the bottom corner of the walk shot
    const keepOut: [number, number, number][] = [
      [10.3, 20.5, 11], [-2.5, 30.0, 9], [2.2, 34.0, 8], [5.4, 34.6, 9],
      [-5.4, 26.5, 12], [-4.6, 24.6, 12], [-3.6, 26.2, 8],
    ];
    const clear = (x: number, z: number) => keepOut.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr);
    for (let i = 0; i < Math.round(10 * D); i++) {
      const sxs = hash01(i + 1, seed + 7) > 0.5 ? 1 : -1;
      const r = 0.8 + hash01(i + 5, seed) * 2.4;
      const b = new THREE.Mesh(rock(r, seed + i * 3, 0.75), stoneMat);
      b.position.set(sxs * (6 + hash01(i + 11, seed) * (p.width - 9)), r * 0.45, -30 + hash01(i + 13, seed) * 90);
      if (!clear(b.position.x, b.position.z)) continue;
      b.rotation.y = hash01(i + 17, seed) * 6.28;
      b.castShadow = true; b.receiveShadow = true;
      scene.add(b);
    }
    // dry scrub: low dark clumps that give the sand scale and break up the empty middle ground
    const bushMat = new THREE.MeshStandardMaterial({ color: "#5c5a35", roughness: 1, flatShading: true });
    const br = rng(seed + 33);
    for (let i = 0; i < Math.round(16 * D); i++) {
      const sx = br() > 0.5 ? 1 : -1, rad = 0.28 + br() * 0.5;
      const clump = new THREE.Group();
      const lobes = 2 + Math.floor(br() * 3);
      for (let j = 0; j < lobes; j++) {
        const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(rad * (0.7 + br() * 0.6), 0), bushMat);
        lobe.position.set((br() - 0.5) * rad * 2.2, rad * (0.5 + br() * 0.4), (br() - 0.5) * rad * 2.2);
        lobe.scale.y = 0.7;
        lobe.castShadow = true;
        clump.add(lobe);
      }
      clump.position.set(sx * (4 + br() * (p.width - 8)), 0.05, -26 + br() * 84);
      scene.add(clump);
    }
    // telegraph poles marching along the track: a line that gives the wadi depth
    const poleMat = new THREE.MeshStandardMaterial({ color: "#a08a6e", roughness: 1 });
    for (let i = 0; i < 7; i++) {
      const px = 13.5 + (i % 2 ? 0.4 : -0.3), pz = -18 + i * 9.5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 8.4, 7), poleMat);
      pole.position.set(px, 4.2, pz);
      pole.castShadow = true;
      scene.add(pole);
      for (const yy of [7.4, 6.6]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.12), poleMat);
        arm.position.set(px, yy, pz);
        scene.add(arm);
      }
    }
    const drift = new THREE.MeshStandardMaterial({ color: "#b9a488", roughness: 1 });
    for (let i = 0; i < Math.round(5 * D); i++) {
      const sxs = hash01(i + 21, seed) > 0.5 ? 1 : -1;
      const len = 2.4 + hash01(i + 23, seed) * 3.4;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, len, 7), drift);
      log.rotation.set(Math.PI / 2 + (hash01(i + 29, seed) - 0.5) * 0.4, hash01(i + 31, seed) * 6.28, 0);
      log.position.set(sxs * (5 + hash01(i + 37, seed) * (p.width - 12)), 0.22, -20 + hash01(i + 41, seed) * 80);
      log.castShadow = true;
      scene.add(log);
    }
    for (let i = 0; i < Math.round(3 * D); i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 16), i % 2 ? rust : paint);
      const tipped = i === 2;
      b.position.set(-13.2 + i * 1.9, tipped ? 0.55 : 0.75, 19 + i * 1.5);
      if (tipped) b.rotation.z = Math.PI / 2;
      b.castShadow = true;
      scene.add(b);
      if (!tipped) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.05, 6, 18), metal);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(b.position.x, 1.0, b.position.z);
        scene.add(ring);
      }
    }
    const truck = new THREE.Group();
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 5.2), paint); bed.position.y = 1.15; truck.add(bed);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 2.3), paint); cab.position.set(0, 1.95, -0.7); truck.add(cab);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.6, 2.1), new THREE.MeshStandardMaterial({ color: "#1a2a33", roughness: 0.25, metalness: 0.2 }));
    glass.position.set(0, 2.05, -0.7); truck.add(glass);
    const tyre = new THREE.MeshStandardMaterial({ color: "#1b1d20", roughness: 0.9 });
    for (const [wx, wz] of [[-1.25, 1.5], [1.25, 1.5], [-1.25, -1.5], [1.25, -1.5]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.42, 14), tyre);
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.62, wz); truck.add(w);
    }
    truck.position.set(-8.4, 0, 16);
    truck.rotation.y = 0.5;
    truck.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    scene.add(truck);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), metal);
    post.position.set(4.6, 1.6, 30);
    post.rotation.z = 0.08;
    post.castShadow = true;
    scene.add(post);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.08), new THREE.MeshStandardMaterial({ color: "#e0b23c", roughness: 0.6 }));
    panel.position.set(4.7, 3.0, 30);
    panel.rotation.z = 0.08;
    panel.castShadow = true;
    scene.add(panel);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.1), new THREE.MeshStandardMaterial({ color: "#231f1a", roughness: 0.8 }));
    band.position.set(4.7, 3.0, 29.96);
    band.rotation.z = 0.08;
    scene.add(band);

    const culvert = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3.2, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: "#9a958c", roughness: 0.95, side: THREE.DoubleSide }));
    culvert.rotation.set(Math.PI / 2, 0, 0.2);
    culvert.position.set(11.5, 1.4, 8);
    culvert.castShadow = true;
    scene.add(culvert);
  }
};
