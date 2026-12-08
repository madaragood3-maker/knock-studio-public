// SET rooftopDoor — the roof slab, the parapet, and the stair door that will not open.
// Beyond the parapet: the drowned city, the water, a rescue boat, and the next wave on the horizon.
import * as THREE from "three";
import type { Vfx } from "../vfx";
import { box, cityBlocks, mat, seaSurface, skyPlane, texMat, waveWall, type P } from "./tsunamiKit";

export type RooftopDoorParams = P;

export const buildRooftopDoor = (scene: THREE.Scene, params: RooftopDoorParams, seed = 1) => {
  const p: P = { width: 40, depth: 34, waterY: -26, ...params };
  const anchor = new THREE.Object3D();
  scene.add(anchor);
  // The blocky avatar is 5.2 studs tall (legs 2, torso 2, head 1.2); this set was laid out at courtyard size,
  // so the whole build goes through one root group scaled to a person. setScale is the number to read.
  const setScale = 0.66;
  const root = new THREE.Group();
  root.scale.setScalar(setScale);
  root.add(root);
  const W = p.width as number, D = p.depth as number;
  const slab = texMat(p.floorColor ?? "#9a938a", p.floorDark ?? "#6d675f", 4, seed + 6);
  root.add(box(W, 1.4, D, slab, 0, -0.7, 0));
  const par = mat({ color: p.parapetColor ?? "#b9b2a6", roughness: 0.9 });
  root.add(box(W, 3.2, 1, par, 0, 1.6, -D / 2 + 0.5));
  root.add(box(1, 3.2, D, par, -W / 2 + 0.5, 1.6, 0));
  root.add(box(1, 3.2, D, par, W / 2 - 0.5, 1.6, 0));

  // the stair house, and the door jammed in its frame
  const house = texMat(p.houseColor ?? "#a8a49c", p.houseDark ?? "#77736c", 3, seed + 8);
  root.add(box(14, 12, 9, house, -6, 6, -D / 2 + 5.5));
  const doorM = mat({ color: p.doorColor ?? "#5b6a70", roughness: 0.55, metalness: 0.45 });
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-6 + 3.6, 4.5, -D / 2 + 10.1);
  const door = box(6.4, 9, 0.5, doorM, -3.2, 0, 0);
  doorPivot.add(door);
  doorPivot.rotation.y = (p.doorOpenDeg ?? 9) * Math.PI / 180; // ajar, wedged on its own frame
  root.add(doorPivot);
  root.add(box(7.2, 0.5, 1.2, mat({ color: "#4d565b", metalness: 0.4, roughness: 0.6 }), -6, 9.2, -D / 2 + 10.1)); // lintel
  root.add(box(0.35, 0.35, 1.6, mat({ color: "#c9c2b0", metalness: 0.7, roughness: 0.3 }), -6 - 2.2, 4.6, -D / 2 + 10.5)); // handle
  // the wedge of a chock jammed under it, and a pipe run on the house wall
  root.add(box(1.6, 0.6, 1.2, mat({ color: "#6b5a44", roughness: 0.9 }), -6 + 2.4, 0.3, -D / 2 + 10.6));
  root.add(box(9, 0.5, 0.5, mat({ color: "#8e9a8c", roughness: 0.5, metalness: 0.4 }), -6, 11.4, -D / 2 + 1.4));
  // a vent stack and a water tank, so the roof is a place and not a plane
  root.add(box(2.2, 5, 2.2, mat({ color: "#8b9094", roughness: 0.85 }), 11, 2.5, -8));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 6, 18), mat({ color: "#7d858a", roughness: 0.7, metalness: 0.2 }));
  tank.position.set(12, 4.4, 6); root.add(tank);

  // beyond the parapet
  const water = seaSurface(900, 900, p.waterColor ?? "#2c5560", -260, p.waterY ?? -26);
  root.add(water.mesh);
  const cityM = texMat(p.cityColor ?? "#8d8579", p.cityDark ?? "#5b544a", 4, seed + 7);
  for (const b of cityBlocks(44, cityM, { x0: -240, x1: 240, z0: -430, z1: -120, baseY: (p.waterY ?? -26) - 4, seed: seed + 21 })) root.add(b);
  const boat = new THREE.Group();
  boat.add(box(9, 2.4, 4, mat({ color: "#d8dde0", roughness: 0.5 }), 0, 0.6, 0));
  boat.add(box(4, 2.2, 3, mat({ color: "#3f6f86", roughness: 0.5 }), -1, 2.6, 0));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), mat({ color: "#fff6d0", emissive: new THREE.Color("#fff0a8"), emissiveIntensity: 3 }));
  beacon.position.set(1.5, 2.6, 0); boat.add(beacon);
  boat.position.set(p.boatX ?? 40, p.waterY ?? -26, p.boatZ ?? -90);
  root.add(boat);
  const wave = waveWall({ ...p, waveWidth: 460, waveHeight: 64, waveZ0: p.waveZ ?? -420 });
  root.add(wave);
  root.add(skyPlane(p.skyColor ?? "#a9bcc6", 170, -620));

  const updaters: Vfx[] = [{
    object: anchor,
    update(f: number) {
      water.update(f / 30, 0.6);
      boat.position.y = (p.waterY ?? -26) + Math.sin(f * 0.09) * 0.6;
      boat.rotation.z = Math.sin(f * 0.07) * 0.03;
      const u = Math.min(1, Math.max(0, (f - (p.waveF0 ?? 0)) / Math.max(1, (p.waveF1 ?? 200) - (p.waveF0 ?? 0))));
      wave.position.z = (p.waveZ ?? -420) + u * 90;
      wave.visible = p.wave !== false;
      beacon.material.emissiveIntensity = 1.5 + Math.abs(Math.sin(f * 0.15)) * 3;
    },
  }];
  return updaters;
};
