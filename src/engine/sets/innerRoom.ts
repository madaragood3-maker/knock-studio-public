// SET innerRoom — a windowless concrete room on a floor of the hotel. The door leaks, the water seeps under it
// and stops at a mark already painted on the wall: the line the water reached the last time. That mark is the point
// of the set, so it is built as its own strip of geometry at exactly the height the water stops (params.markY).
import * as THREE from "three";
import { rng } from "../core/rng";
import type { Vfx } from "../vfx";
import { box, mat, texMat, type P } from "./tsunamiKit";

export type InnerRoomParams = P;

export const buildInnerRoom = (scene: THREE.Scene, params: InnerRoomParams, seed = 1) => {
  const p: P = { width: 26, depth: 24, height: 17, markY: 7.2, level0: 0.05, ...params };
  const r = rng(seed);
  const W = p.width as number, D = p.depth as number, H = p.height as number;
  const anchor = new THREE.Object3D();
  scene.add(anchor);
  // The blocky avatar is 5.2 studs tall (legs 2, torso 2, head 1.2); this set was laid out at courtyard size,
  // so the whole build goes through one root group scaled to a person. setScale is the number to read.
  const setScale = 0.66;
  const root = new THREE.Group();
  root.scale.setScalar(setScale);
  root.add(root);
  const markY = p.markY as number;

  const wall = texMat(p.wallColor ?? "#9aa0a4", p.wallDark ?? "#6f767b", 3, seed + 5);
  const floorM = mat({ color: p.floorColor ?? "#7d7f80", roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat({ color: "#8b9094", roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; root.add(ceiling);
  root.add(box(0.7, H, D, wall, -W / 2, H / 2, 0));
  root.add(box(0.7, H, D, wall, W / 2, H / 2, 0));
  root.add(box(W, H, 0.7, wall, 0, H / 2, -D / 2));
  root.add(box(W, H, 0.7, wall, 0, H / 2, D / 2));

  // the door on the back wall: steel, and a finger of daylight under it (that is where the water comes in)
  const doorM = mat({ color: p.doorColor ?? "#5f6a70", roughness: 0.6, metalness: 0.3 });
  root.add(box(5.2, 9, 0.5, doorM, -3, 4.5, -D / 2 + 0.6));
  root.add(box(5.6, 0.4, 0.7, mat({ color: "#4b5358", metalness: 0.4, roughness: 0.5 }), -3, 9.1, -D / 2 + 0.6));
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.35), new THREE.MeshBasicMaterial({ color: new THREE.Color("#cfd8de") }));
  gap.position.set(-3, 0.18, -D / 2 + 0.9); root.add(gap);

  // pipes along the ceiling, a dead bulb, debris
  const pipeM = mat({ color: "#8e9a8c", roughness: 0.5, metalness: 0.4 });
  for (const z of [-4, 2]) root.add(box(W - 2, 0.6, 0.6, pipeM, 0, H - 1.6, z));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), mat({ color: "#fff4d8", emissive: new THREE.Color("#ffe9b0"), emissiveIntensity: p.lightOn === false ? 0 : 2.2 }));
  bulb.position.set(0, H - 1.4, 0); root.add(bulb);
  const bulbLight = new THREE.PointLight("#ffe3ad", p.lightOn === false ? 0 : 55, 40, 2);
  bulbLight.position.set(0, H - 2, 0); root.add(bulbLight);
  for (let i = 0; i < 9; i++) root.add(box(1 + r() * 2.4, 0.5 + r() * 1.2, 1 + r() * 2, mat({ color: "#6b5f52", roughness: 0.95 }), -W / 2 + 2 + r() * (W - 4), 0.4, -D / 2 + 2 + r() * (D - 4)));

  // THE MARK: the waterline the water reached before, on the left wall and the back wall.
  // a damp band below it, a red tape line exactly at it, and a second older mark lower down
  const dampM = mat({ color: "#4c565a", roughness: 0.95, transparent: true, opacity: 0.55 });
  const dampL = new THREE.Mesh(new THREE.PlaneGeometry(D - 1.2, markY), dampM);
  dampL.rotation.y = Math.PI / 2; dampL.position.set(-W / 2 + 0.42, markY / 2, 0); root.add(dampL);
  const dampB = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.2, markY), dampM);
  dampB.position.set(0, markY / 2, -D / 2 + 0.42); root.add(dampB);
  const tapeM = mat({ color: p.markColor ?? "#c8452f", roughness: 0.7, emissive: new THREE.Color("#5a1a10"), emissiveIntensity: 0.5 });
  const tapeL = box(0.12, 0.42, D - 1.4, tapeM, -W / 2 + 0.55, markY, 0); root.add(tapeL);
  const tapeB = box(W - 1.4, 0.42, 0.12, tapeM, 0, markY, -D / 2 + 0.55); root.add(tapeB);
  // the older, lower mark: the water has been here before
  const oldY = markY * 0.45;
  root.add(box(W - 1.4, 0.3, 0.1, mat({ color: "#8a8378", roughness: 0.9 }), 0, oldY, -D / 2 + 0.5));

  // the water: rises from the door and stops dead at the mark
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.4, D - 1.4, 1, 1),
    new THREE.MeshStandardMaterial({ color: p.waterColor ?? "#33565e", roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.9 }));
  water.rotation.x = -Math.PI / 2; water.position.y = p.level0 ?? 0.05; root.add(water);
  // the tongue of water creeping out from under the door before the level lifts
  const tongue = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1, 1, 1), new THREE.MeshStandardMaterial({ color: p.waterColor ?? "#33565e", roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.85 }));
  tongue.rotation.x = -Math.PI / 2; tongue.position.set(-3, 0.06, -D / 2 + 1.2); root.add(tongue);

  const l0 = p.level0 ?? 0.05, wf0 = p.riseF0 ?? 0, wf1 = p.riseF1 ?? 90;
  const updaters: Vfx[] = [{
    object: anchor,
    update(f: number) {
      const u = Math.min(1, Math.max(0, (f - wf0) / Math.max(1, wf1 - wf0)));
      const e = u * u * (3 - 2 * u);
      water.position.y = l0 + (markY - l0) * e + Math.sin(f * 0.12) * 0.03;
      tongue.scale.y = 0.4 + Math.min(1, u * 3) * 4.2;
      tongue.position.z = -D / 2 + 1.2 + tongue.scale.y * 0.5;
    },
  }];
  return updaters;
};
