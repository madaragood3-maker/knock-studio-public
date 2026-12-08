// Shared helpers for the tsunami sets (hotelWindow, stairwell, rooftopDoor, innerRoom, floodedStreet).
// Kept apart from sets/hotel.ts so that set stays exactly as it is. A set builds scenery; a shot drives the camera.
import * as THREE from "three";
import { noiseCanvas, toTexture } from "../tex/textures";

export type P = Record<string, any>;

export const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

export const texMat = (color: string, dark: string, rep: number, seed: number, rough = 0.85) =>
  mat({ map: toTexture(noiseCanvas({ size: 512, seed, dark, light: color, baseCells: 6, octaves: 4, contrast: 1.15, grain: 0.35 }), [rep, rep]), roughness: rough });

export const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  b.castShadow = true;
  b.receiveShadow = true;
  return b;
};

/** a sea: a wide plane with a slow swell driven per frame */
export const seaSurface = (w: number, d: number, color: string, z: number, y: number) => {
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

/** the wall of water: a wide box with a foam crest that slides in from the sea */
export const waveWall = (p: P) => {
  const g = new THREE.Group();
  const m = mat({ color: p.waveColor ?? "#2f6f7a", roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.9 });
  const W = p.waveWidth ?? 220, H = p.waveHeight ?? 90;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, 18), m);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat({ color: "#e8f2f4", roughness: 0.5, transparent: true, opacity: 0.85 }));
  crest.scale.set(W / 2, 6, 9);
  crest.position.y = H / 2;
  // a white lip of foam at the foot of the wall, so it reads as water and not a painted slab
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W, 2.4, 22), mat({ color: "#eaf6f7", roughness: 0.6, transparent: true, opacity: 0.75 }));
  lip.position.set(0, -H / 2 + 1.2, 6);
  g.add(body, crest, lip);
  g.position.set(0, H / 2 - 20, p.waveZ0 ?? -320);
  return g;
};

/** the far sky, a flat colour plane behind everything */
export const skyPlane = (color: string, y: number, z: number, w = 1400, h = 520) => {
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), fog: false }));
  sky.position.set(0, y, z);
  return sky;
};

/** a row of city blocks standing in water (or on the shore) */
export const cityBlocks = (n: number, m: THREE.Material, o: { x0: number; x1: number; z0: number; z1: number; baseY: number; seed: number; hMin?: number; hMax?: number }) => {
  let s = o.seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const bw = 6 + r() * 12, bh = (o.hMin ?? 10) + r() * (o.hMax ?? 34) - (o.hMin ?? 10), bd = 6 + r() * 12;
    out.push(box(bw, bh, bd, m, o.x0 + r() * (o.x1 - o.x0), o.baseY + bh / 2, o.z0 + r() * (o.z1 - o.z0)));
  }
  return out;
};
