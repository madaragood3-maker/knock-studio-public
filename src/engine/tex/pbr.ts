// Real surface textures for the procedural sets.
//
// The sets are geometry drawn in code; their materials were canvas noise. This puts a photographed, CC0 PBR set
// on top: albedo and roughness straight from the texture pack, and a normal map derived from the albedo's
// luminance so the rock catches the light with real surface relief. If the files are missing the sets fall back
// to their canvas materials, so nothing breaks.
import * as THREE from "three";

export type TexDef = { file: string; srgb?: boolean; licence: string; credit: string };

export const TEXTURES: Record<string, TexDef> = {
  rockDiff: { file: "tex/rocky_terrain_02_diff.jpg", srgb: true, licence: "CC0-1.0", credit: "Poly Haven, rocky_terrain_02" },
  rockRough: { file: "tex/rocky_terrain_02_rough.jpg", licence: "CC0-1.0", credit: "Poly Haven, rocky_terrain_02" },
};

const loaded = new Map<string, THREE.Texture>();
const normals = new Map<string, THREE.Texture>();
let pending: Promise<void> | null = null;

export const tex = (k: string) => loaded.get(k);
export const texturesReady = () => loaded.size === Object.keys(TEXTURES).length;

export const preloadTextures = (base: (p: string) => string): Promise<void> => {
  if (texturesReady()) return Promise.resolve();
  if (pending) return pending;
  const loader = new THREE.TextureLoader();
  pending = Promise.all(Object.entries(TEXTURES).map(([k, d]) =>
    loader.loadAsync(base(d.file)).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = d.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      loaded.set(k, t);
    }),
  )).then(() => undefined).catch(() => undefined); // a missing texture is not a failed render
  return pending;
};

/** a normal map built from the albedo's luminance: cheap, and enough to break up a flat rock face */
export const normalFromAlbedo = (key: string, strength = 2.4): THREE.Texture | null => {
  const hit = normals.get(key);
  if (hit) return hit;
  const src = loaded.get(key);
  if (!src || typeof document === "undefined") return null;
  const img = src.image as HTMLImageElement | HTMLCanvasElement;
  const W = Math.min(512, img.width || 512), H = Math.min(512, img.height || 512);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(img as CanvasImageSource, 0, 0, W, H);
  const data = g.getImageData(0, 0, W, H);
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = (data.data[i * 4] * 0.299 + data.data[i * 4 + 1] * 0.587 + data.data[i * 4 + 2] * 0.114) / 255;
  const out = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (xx: number, yy: number) => lum[((yy + H) % H) * W + ((xx + W) % W)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * W + x) * 4;
    out.data[i] = ((dx / len) * 0.5 + 0.5) * 255;
    out.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
    out.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
    out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  normals.set(key, t);
  return t;
};


// The photographed set is a mossy rock: its albedo averages a dark olive (79,78,27), so tinting it can never give a
// desert palette, it only makes olive darker. This lifts the albedo to a bright grey that keeps every bit of the
// surface detail, and lets the material's own colour do the tinting.
const neutrals = new Map<string, THREE.Texture>();
const neutralAlbedo = (key: string): THREE.Texture | null => {
  const hit = neutrals.get(key);
  if (hit) return hit;
  const src = loaded.get(key);
  if (!src || typeof document === "undefined") return null;
  const img = src.image as CanvasImageSource & { width?: number; height?: number };
  const W = Math.min(512, img.width || 512), H = Math.min(512, img.height || 512);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, W, H);
  const data = g.getImageData(0, 0, W, H);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const L = (data.data[o] * 0.299 + data.data[o + 1] * 0.587 + data.data[o + 2] * 0.114) / 255;
    const v = Math.max(0, Math.min(1, 0.10 + L * 1.95)) * 255;
    data.data[o] = data.data[o + 1] = data.data[o + 2] = v;
  }
  g.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  neutrals.set(key, t);
  return t;
};

const tiled = (t: THREE.Texture | undefined, rx: number, ry: number) => {
  if (!t) return null;
  const c = t.clone();
  c.needsUpdate = true;
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  return c;
};

/** a rock or ground material wearing the photographed set, tinted to the set's palette */
export const rockSurface = (opts: { tint?: string; repeat?: [number, number]; rough?: number; normal?: number } = {}) => {
  const [rx, ry] = opts.repeat ?? [4, 4];
  const map = tiled(neutralAlbedo("rockDiff") ?? tex("rockDiff"), rx, ry);
  const roughnessMap = tiled(tex("rockRough"), rx, ry);
  const normalMap = normalFromAlbedo("rockDiff", opts.normal ?? 2.2);
  const n = normalMap ? tiled(normalMap, rx, ry) : null;
  if (!map) return null;
  return new THREE.MeshStandardMaterial({
    map, roughnessMap: roughnessMap ?? undefined, normalMap: n ?? undefined,
    normalScale: new THREE.Vector2(opts.normal ?? 1, opts.normal ?? 1),
    color: new THREE.Color(opts.tint ?? "#ffffff"),
    roughness: opts.rough ?? 0.95, metalness: 0,
  });
};
