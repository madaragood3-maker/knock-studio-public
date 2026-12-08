// SET stairwell — the concrete stairs of the hotel, water climbing the shaft behind him.
// Two flights and a landing; a slit window high on the left wall throws cold light down the shaft.
import * as THREE from "three";
import { rng } from "../core/rng";
import type { Vfx } from "../vfx";
import { box, mat, texMat, type P } from "./tsunamiKit";

export type StairwellParams = P;

export const buildStairwell = (scene: THREE.Scene, params: StairwellParams, seed = 1) => {
  const p: P = { width: 16, depth: 46, height: 34, steps: 12, stepH: 1.15, stepD: 2.2, waterY0: -2, waterY1: 6, ...params };
  const r = rng(seed);
  const W = p.width as number, D = p.depth as number, H = p.height as number;
  const anchor = new THREE.Object3D();
  scene.add(anchor);
  // The blocky avatar is 5.2 studs tall (legs 2, torso 2, head 1.2); this set was laid out at courtyard size,
  // so the whole build goes through one root group scaled to a person. setScale is the number to read.
  const setScale = 0.5;
  const root = new THREE.Group();
  root.scale.setScalar(setScale);
  root.add(root);

  const wall = texMat(p.wallColor ?? "#9fa5a8", p.wallDark ?? "#6d7376", 3, seed + 1);
  const floorM = texMat(p.floorColor ?? "#7f8386", p.floorDark ?? "#565a5c", 5, seed + 2, 0.9);
  const rail = mat({ color: p.railColor ?? "#4a5054", roughness: 0.45, metalness: 0.55 });

  root.add(box(0.8, H, D, wall, -W / 2, H / 2, 0));       // left wall
  root.add(box(0.8, H, D, wall, W / 2, H / 2, 0));        // right wall
  root.add(box(W, H, 0.8, wall, 0, H / 2, -D / 2));       // back wall
  const landing = box(W, 1.2, 8, floorM, 0, -0.6, D / 2 - 4);
  root.add(landing);

  // flight 1 climbs away from the camera, flight 2 comes back over it
  const steps = p.steps as number, stepH = p.stepH as number, stepD = p.stepD as number;
  const z0 = D / 2 - 8;
  for (let i = 0; i < steps; i++) root.add(box(W - 2.4, stepH, stepD, floorM, 0, i * stepH + stepH / 2, z0 - i * stepD));
  const topY = steps * stepH;
  root.add(box(W - 2.4, 1.2, 7, floorM, 0, topY - 0.6, z0 - steps * stepD - 3.5));
  for (let i = 0; i < steps; i++) root.add(box(W - 2.4, stepH, stepD, floorM, 0, topY + i * stepH + stepH / 2, z0 - steps * stepD - 7 + i * stepD));
  // railings on the open side of each flight
  const post = (x: number, y: number, z: number) => root.add(box(0.35, 5.2, 0.35, rail, x, y + 2.6, z));
  for (let i = 0; i <= 4; i++) post(W / 2 - 1.6, i * stepH * 3, z0 - i * stepD * 3);
  for (let i = 0; i <= 4; i++) post(W / 2 - 1.6, topY + i * stepH * 3, z0 - steps * stepD - 7 + i * stepD * 3);
  root.add(box(0.3, 0.3, steps * stepD, rail, W / 2 - 1.6, topY * 0.55 + 4.4, z0 - steps * stepD / 2));

  // the slit window: a cold grey light, high, on the left
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color("#cfdbe4") }));
  slit.position.set(-W / 2 + 0.5, H - 7, -6); slit.rotation.y = Math.PI / 2; root.add(slit);
  const slitLight = new THREE.PointLight("#c8d8e6", 40, 40, 2);
  slitLight.position.set(-W / 2 + 2.5, H - 8, -6); root.add(slitLight);
  // a caged lamp over the landing
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), mat({ color: "#fff2d4", emissive: new THREE.Color("#ffe6b0"), emissiveIntensity: 1.8 }));
  bulb.position.set(0, H - 4, D / 2 - 6); root.add(bulb);
  root.add(new THREE.PointLight("#ffdca8", 26, 26, 2).translateY(H - 4).translateZ(D / 2 - 6));

  // debris on the steps and a handrail broken loose
  for (let i = 0; i < 6; i++) root.add(box(1 + r() * 2, 0.4 + r() * 0.8, 1 + r() * 1.6, mat({ color: "#6f6255", roughness: 0.95 }), -W / 2 + 2 + r() * (W - 4), r() * 1.2 + 0.4, z0 - r() * steps * stepD));

  // water climbing the shaft
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.6, D - 1.6, 1, 1),
    new THREE.MeshStandardMaterial({ color: p.waterColor ?? "#2f5560", roughness: 0.16, metalness: 0.15, transparent: true, opacity: 0.92 }));
  water.rotation.x = -Math.PI / 2; water.position.y = p.waterY0 ?? -2; root.add(water);
  const l0 = p.waterY0 ?? -2, l1 = p.waterY1 ?? 6, wf0 = p.riseF0 ?? 0, wf1 = p.riseF1 ?? 60;
  const updaters: Vfx[] = [{
    object: anchor,
    update(f: number) {
      const u = Math.min(1, Math.max(0, (f - wf0) / Math.max(1, wf1 - wf0)));
      const e = u * u * (3 - 2 * u);
      water.position.y = l0 + (l1 - l0) * e + Math.sin(f * 0.14) * 0.04;
    },
  }];
  return updaters;
};
