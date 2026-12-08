// The vector 2D stickman as a camera-facing card: the character is drawn as flat vector shapes on a canvas
// every frame (ink lines, flat fills, its own drawn light) and stands in the 3D set as one plane that turns
// to the camera. Vector characters in a 3D world: the ink lives in the drawing, the world keeps its own look.
//
// Same public surface as Avatar/Stickman2/ToonMan so every existing clip drives it:
//   root, setPose(pose), setExpression(name, opts), handAnchor(side), faceCamera(camera)
// Pose channels are the shared ones (degrees): L/R.shoulderPitch, L/R.shoulderRoll, L/R.elbowPitch,
// L/R.hipPitch, L/R.kneePitch, torsoPitch, headPitch, headYaw, headRoll, rootY.
import * as THREE from "three";
import type { CharacterDef } from "../../schema/cast";
import type { Pose } from "../anim/clips";
import type { FaceOpts, Mouth } from "./faces";

const D2R = Math.PI / 180;
const INK = "#14161c";
const WHITE = "#f7f6f2";
const GOLD = "#c99733";
const PX = 130; // canvas pixels per stud
const CW = 700, CH = 1420; // canvas size
const GROUND_Y = 1310; // canvas y of the character's feet

type View = "front" | "34" | "side" | "back";
type Pt = [number, number];

/** canvas point for a stud point (x to the character's left, y up from the feet) */
const C = (x: number, y: number): Pt => [CW / 2 + x * PX, GROUND_Y - y * PX];

export class Card2D {
  readonly root = new THREE.Group();
  private pivot = new THREE.Group(); // turns to the camera
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private plane: THREE.Mesh;
  private mat!: THREE.MeshBasicMaterial;
  private pose: Pose = {};
  private expr = "neutralTalk";
  private opts: FaceOpts = {};
  private view: View = "front";
  private dir = 1;
  private lastKey = "";
  private readonly height = 10.4;

  constructor(readonly def: CharacterDef, expression = "neutralTalk") {
    this.expr = expression;
    this.canvas = document.createElement("canvas");
    this.canvas.width = CW;
    this.canvas.height = CH;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("card2d: no 2d context");
    this.ctx = ctx;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color("#fff4e4"), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
    const mat = this.mat;
    const w = (this.height * CW) / CH;
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(w, this.height), mat);
    this.plane.position.y = this.height / 2;
    this.pivot.add(this.plane);
    this.root.add(this.pivot);
    this.redraw();
  }

  /** the plane turns to the camera and the drawing picks the matching view (front, 3/4, side, back) */
  faceCamera(cam: THREE.Camera) {
    const p = this.root.position;
    const camAngle = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
    let rel = camAngle - this.root.rotation.y;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    this.pivot.rotation.y = rel;
    const a = Math.abs(rel) / D2R;
    const view: View = a < 32 ? "front" : a < 78 ? "34" : a < 128 ? "side" : "back";
    const dir = rel >= 0 ? 1 : -1;
    if (view !== this.view || dir !== this.dir) {
      this.view = view;
      this.dir = dir;
      this.redraw();
    }
  }

  /** take the scene's key light colour, so the drawing sits in the same light as the set */
  setTint(hex: string, k = 0.16) {
    const c = new THREE.Color("#fff4e4").lerp(new THREE.Color(hex), k);
    this.mat.color.copy(c);
  }

  setExpression(name: string, opts?: FaceOpts) {
    this.expr = name;
    this.opts = opts ?? {};
    this.redraw();
  }

  setPose(p: Pose) {
    this.pose = p;
    this.redraw();
  }

  /** attachment point at the end of an arm (held props, hand VFX) */
  handAnchor(s: "L" | "R") {
    const a = new THREE.Object3D();
    a.position.set((s === "L" ? 1 : -1) * 0.95, 7.3 - 2.9, 0.1);
    this.root.add(a);
    return a;
  }

  // ---------------------------------------------------------------- drawing
  private redraw() {
    const key = JSON.stringify([this.pose, this.expr, this.opts, this.view, this.dir]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.draw();
    this.tex.needsUpdate = true;
  }

  private draw() {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, CW, CH);
    g.lineJoin = "round";
    g.lineCap = "round";

    const v = (k: string) => this.pose[k] ?? 0;
    const side = this.view === "side", back = this.view === "back", q34 = this.view === "34";
    const turn = this.dir;
    const flat = side || back || q34;

    const ink = (w: number) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };

    // ---- legs (back leg first so the near leg overlaps it)
    const hipY = 4.35, thigh = 2.15, shin = 2.05;
    const legDraw = (s: "L" | "R", depth: number) => {
      const sx = s === "L" ? 1 : -1;
      const hip: Pt = C(sx * 0.34, hipY);
      const swing = v(`${s}.hipPitch`) * D2R; // forward = toward the facing side
      const kneeBend = v(`${s}.kneePitch`) * D2R;
      const splay = v(`${s}.hipRoll`) * D2R;
      const lf = flat ? Math.cos(splay) : 1;
      // in a side view the hip swing is the visible angle; in front/back it only foreshortens
      const a1 = flat ? swing * turn : 0;
      const kx = hip[0] + Math.sin(a1 + splay * (flat ? 0 : sx)) * thigh * PX * lf;
      const ky = hip[1] + Math.cos(a1) * thigh * PX;
      const a2 = a1 - kneeBend;
      const fx = kx + Math.sin(a2) * shin * PX;
      const fy = ky + Math.cos(a2) * shin * PX;
      g.strokeStyle = INK; g.lineWidth = 0.21 * PX;
      g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(kx, ky); g.lineTo(fx, fy); ink(0.21 * PX);
      // shoe
      g.fillStyle = INK;
      g.beginPath();
      g.ellipse(fx + 0.12 * PX * (flat ? turn : sx * 0.2), fy + 0.06 * PX, 0.34 * PX, 0.13 * PX, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = depth;
    };
    legDraw("R", 0.75);
    legDraw("L", 1);

    // ---- torso: gold waistcoat over a white shirt
    const torsoLean = v("torsoPitch") * D2R;
    const bodyTop = 7.35, bodyBot = 4.3;
    const bw = 0.9; // half width at the shoulders
    g.save();
    g.translate(...C(0, bodyBot));
    g.rotate(-torsoLean * (flat ? turn : 0));
    g.translate(0, -(bodyTop - bodyBot) * PX);
    const H = (bodyTop - bodyBot) * PX;
    const wTop = bw * PX, wBot = 0.72 * PX;
    // shirt under the waistcoat
    g.fillStyle = WHITE;
    g.beginPath();
    g.moveTo(-wTop, 0); g.lineTo(wTop, 0); g.lineTo(wBot, H); g.lineTo(-wBot, H); g.closePath(); g.fill();
    // waistcoat
    g.fillStyle = GOLD;
    g.beginPath();
    g.moveTo(-wTop, 0.1 * PX); g.lineTo(wTop, 0.1 * PX);
    g.lineTo(wBot, H - 0.1 * PX); g.lineTo(-wBot, H - 0.1 * PX); g.closePath();
    g.fill(); ink(0.055 * PX);
    // lapels and buttons on the front only
    if (!back) {
      g.strokeStyle = INK; g.lineWidth = 0.04 * PX;
      g.beginPath(); g.moveTo(-0.12 * PX, 0.15 * PX); g.lineTo(0, 0.75 * PX); g.lineTo(0.12 * PX, 0.15 * PX); g.stroke();
      g.fillStyle = WHITE;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, (0.95 + i * 0.42) * PX, 0.055 * PX, 0, Math.PI * 2); g.fill(); }
      // cravat
      g.fillStyle = INK;
      g.beginPath(); g.ellipse(0, 0.12 * PX, 0.13 * PX, 0.1 * PX, 0, 0, Math.PI * 2); g.fill();
    } else {
      // back view: a collar band and the waistcoat's centre seam, so the back is not a blank shape
      g.strokeStyle = INK; g.lineWidth = 0.045 * PX;
      g.beginPath(); g.moveTo(-wTop * 0.9, 0.22 * PX); g.quadraticCurveTo(0, 0.34 * PX, wTop * 0.9, 0.22 * PX); g.stroke();
      g.beginPath(); g.moveTo(0, 0.34 * PX); g.lineTo(0, H - 0.12 * PX); g.stroke();
    }
    g.restore();

    // ---- arms
    const armDraw = (s: "L" | "R", backArm: boolean) => {
      const sx = s === "L" ? 1 : -1;
      const sh: Pt = C(sx * (flat ? 0.2 : 0.78), 7.25);
      const pitch = v(`${s}.shoulderPitch`) * D2R;
      const roll = v(`${s}.shoulderRoll`) * D2R;
      const elbow = v(`${s}.elbowPitch`) * D2R;
      const upper = 1.55, fore = 1.45;
      // side and 3/4 views read the forward swing; front and back read the outward roll
      const a1 = flat ? -pitch * turn : roll * sx;
      const lenU = upper * PX * (flat ? Math.max(0.25, Math.cos(roll)) : Math.max(0.25, Math.cos(pitch)));
      const ex = sh[0] + Math.sin(a1) * lenU;
      const ey = sh[1] + Math.cos(a1) * lenU;
      const a2 = a1 + elbow * (s === "L" ? 1 : -1) * (flat ? 1 : -1);
      const hx = ex + Math.sin(a2) * fore * PX;
      const hy = ey + Math.cos(a2) * fore * PX;
      g.strokeStyle = INK; g.lineWidth = 0.19 * PX;
      g.beginPath(); g.moveTo(sh[0], sh[1]); g.lineTo(ex, ey); g.lineTo(hx, hy); ink(0.19 * PX);
      // glove
      g.fillStyle = WHITE; g.strokeStyle = INK;
      g.beginPath(); g.arc(hx, hy, 0.2 * PX, 0, Math.PI * 2); g.fill(); ink(0.045 * PX);
      if (backArm) { g.globalAlpha = 0.8; }
    };
    if (side) {
      // in a profile the far arm is hidden by the body; drawing both reads as a bar across the chest
      armDraw(turn > 0 ? "L" : "R", false);
    } else {
      armDraw("R", true);
      armDraw("L", false);
    }

    // ---- head
    const hy = 8.75;
    const headRx = 1.16, headRy = 1.42;
    const hp = C(0, hy);
    g.fillStyle = WHITE;
    g.beginPath(); g.ellipse(hp[0], hp[1], headRx * PX, headRy * PX, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = INK; g.lineWidth = 0.06 * PX; g.stroke();

    // face, only when we can see it
    if (side) {
      // profile: the eye, brow and mouth sit toward the side he faces, with a nose on the silhouette
      const face = faceOf(this.expr, this.opts);
      const blink = this.opts.blink;
      const ex = hp[0] + turn * 0.42 * headRx * PX, ey = hp[1] - 0.12 * PX;
      const eyeW = 0.26 * PX, eyeH = 0.36 * PX;
      g.fillStyle = WHITE; g.strokeStyle = INK; g.lineWidth = 0.05 * PX;
      if (blink) {
        g.beginPath(); g.moveTo(ex - eyeW, ey); g.quadraticCurveTo(ex, ey + 0.09 * PX, ex + eyeW, ey); g.stroke();
      } else {
        g.beginPath(); g.ellipse(ex, ey, eyeW, eyeH * face.eyeOpen, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = INK;
        g.beginPath(); g.arc(ex + turn * 0.08 * PX, ey, 0.15 * PX, 0, Math.PI * 2); g.fill();
      }
      // brow, tilted toward the facing side
      g.strokeStyle = INK; g.lineWidth = 0.12 * PX;
      const bx = ex + turn * 0.04 * PX, by = ey - 0.44 * PX;
      g.beginPath(); g.moveTo(bx - 0.24 * PX, by + face.brow * PX * turn); g.lineTo(bx + 0.26 * PX, by - face.brow * PX * turn); g.stroke();
      // nose: a small bump on the silhouette
      g.beginPath();
      g.moveTo(hp[0] + turn * 0.93 * headRx * PX, hp[1] - 0.12 * PX);
      g.quadraticCurveTo(hp[0] + turn * 1.06 * headRx * PX, hp[1] + 0.08 * PX, hp[0] + turn * 0.9 * headRx * PX, hp[1] + 0.2 * PX);
      g.lineWidth = 0.05 * PX; g.stroke();
      // mouth
      const mx = hp[0] + turn * 0.66 * headRx * PX, my = hp[1] + 0.52 * PX;
      g.fillStyle = INK;
      if (face.mouth === "line") {
        g.lineWidth = 0.07 * PX; g.beginPath(); g.moveTo(mx - 0.16 * PX, my); g.lineTo(mx + 0.16 * PX, my); g.stroke();
      } else if (face.mouth === "frown") {
        g.lineWidth = 0.07 * PX; g.beginPath(); g.moveTo(mx - 0.16 * PX, my + 0.04 * PX); g.quadraticCurveTo(mx, my - 0.1 * PX, mx + 0.16 * PX, my + 0.04 * PX); g.stroke();
      } else if (face.mouth === "o") {
        g.beginPath(); g.ellipse(mx, my, 0.11 * PX, 0.14 * PX, 0, 0, Math.PI * 2); g.fill();
      } else if (face.mouth === "wide") {
        g.beginPath(); g.ellipse(mx, my, 0.22 * PX, 0.16 * PX, 0, 0, Math.PI * 2); g.fill();
      } else {
        g.beginPath(); g.ellipse(mx, my, 0.09 * PX, 0.1 * PX, 0, 0, Math.PI * 2); g.fill();
      }
    }
    if (!back && !side) {
      const fx = (x: number) => hp[0] + x * PX;
      const fy = (y: number) => hp[1] - y * PX;
      const face = faceOf(this.expr, this.opts);
      const lookX = (this.opts.look?.[0] ?? 0) * 2.2;
      const blink = this.opts.blink;
      // eyes
      const eyeW = 0.34 * PX, eyeH = 0.44 * PX;
      for (const s of [-1, 1]) {
        const ex = fx(s * 0.46);
        const ey = fy(0.18);
        g.fillStyle = WHITE; g.strokeStyle = INK; g.lineWidth = 0.05 * PX;
        if (blink) {
          g.beginPath(); g.moveTo(ex - eyeW, ey); g.quadraticCurveTo(ex, ey + 0.1 * PX, ex + eyeW, ey); g.stroke();
        } else {
          g.beginPath(); g.ellipse(ex, ey, eyeW, eyeH * face.eyeOpen, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = INK;
          g.beginPath(); g.arc(ex + lookX * PX * 0.1, ey + 0.02 * PX, 0.17 * PX, 0, Math.PI * 2); g.fill();
        }
        // brow
        g.strokeStyle = INK; g.lineWidth = 0.12 * PX;
        const bx = ex, by = fy(0.62);
        const tilt = face.brow * s * (side ? 0 : 1) * -1;
        g.beginPath();
        g.moveTo(bx - 0.28 * PX, by + tilt * PX);
        g.lineTo(bx + 0.28 * PX, by - tilt * PX);
        g.stroke();
      }
      // mouth
      const mx = fx(0), my = fy(-0.52);
      g.fillStyle = INK; g.strokeStyle = INK;
      if (face.mouth === "line") {
        g.lineWidth = 0.07 * PX;
        g.beginPath(); g.moveTo(mx - 0.2 * PX, my); g.lineTo(mx + 0.2 * PX, my); g.stroke();
      } else if (face.mouth === "o") {
        g.beginPath(); g.ellipse(mx, my, 0.14 * PX, 0.17 * PX, 0, 0, Math.PI * 2); g.fill();
      } else if (face.mouth === "wide") {
        g.beginPath(); g.ellipse(mx, my, 0.3 * PX, 0.2 * PX, 0, 0, Math.PI * 2); g.fill();
      } else if (face.mouth === "frown") {
        g.lineWidth = 0.07 * PX;
        g.beginPath(); g.moveTo(mx - 0.2 * PX, my + 0.06 * PX); g.quadraticCurveTo(mx, my - 0.12 * PX, mx + 0.2 * PX, my + 0.06 * PX); g.stroke();
      } else {
        g.beginPath(); g.ellipse(mx, my, 0.11 * PX, 0.12 * PX, 0, 0, Math.PI * 2); g.fill();
      }
    }

    // ---- bowler, over the head and the top of the brows
    g.fillStyle = INK;
    g.beginPath(); g.ellipse(hp[0], hp[1] - 1.42 * PX, 1.05 * PX, 0.14 * PX, 0, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(hp[0] - 0.86 * PX, hp[1] - 1.45 * PX);
    g.quadraticCurveTo(hp[0] - 0.9 * PX, hp[1] - 2.2 * PX, hp[0], hp[1] - 2.22 * PX);
    g.quadraticCurveTo(hp[0] + 0.9 * PX, hp[1] - 2.2 * PX, hp[0] + 0.86 * PX, hp[1] - 1.45 * PX);
    g.closePath(); g.fill();

    // ---- the drawn light: a soft shade down the side away from the key
    const grd = g.createLinearGradient(CW * 0.42, 0, CW, 0);
    grd.addColorStop(0, "rgba(0,0,0,0)");
    grd.addColorStop(1, "rgba(30,22,40,0.20)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = grd;
    g.fillRect(0, 0, CW, CH);
    g.globalCompositeOperation = "source-over";
  }
}

type Face = { eyeOpen: number; brow: number; mouth: "line" | "o" | "wide" | "frown" | "small" };
const MOUTH_MAP: Record<string, Face["mouth"]> = {
  smallD: "small", bigD: "wide", flat: "line", frown: "frown", o: "o", scream: "o", grit: "line", teethGrid: "line", zigzag: "line",
};

/** a small expression table: eyes, brows and mouth, matching the engine's expression names */
function faceOf(name: string, o: FaceOpts): Face {
  const base: Record<string, Face> = {
    neutralTalk: { eyeOpen: 1, brow: 0, mouth: "small" },
    worried: { eyeOpen: 1, brow: 0.14, mouth: "frown" },
    nervous: { eyeOpen: 0.85, brow: 0.2, mouth: "line" },
    angryTalk: { eyeOpen: 0.8, brow: -0.2, mouth: "small" },
    angry: { eyeOpen: 0.8, brow: -0.22, mouth: "frown" },
    smug: { eyeOpen: 0.45, brow: 0.06, mouth: "line" },
    laugh: { eyeOpen: 0, brow: 0.1, mouth: "wide" },
    bigHappy: { eyeOpen: 1, brow: 0.1, mouth: "wide" },
    surprised: { eyeOpen: 1.15, brow: 0.16, mouth: "o" },
    sad: { eyeOpen: 0.9, brow: 0.22, mouth: "frown" },
    hollowShock: { eyeOpen: 1.25, brow: 0.18, mouth: "o" },
    angryFrown: { eyeOpen: 0.75, brow: -0.24, mouth: "frown" },
    deadpan: { eyeOpen: 0.6, brow: 0, mouth: "line" },
    blank: { eyeOpen: 1, brow: 0, mouth: "line" },
    disgust: { eyeOpen: 0.7, brow: -0.12, mouth: "frown" },
    grittedAngry: { eyeOpen: 0.7, brow: -0.26, mouth: "line" },
    happyArcs: { eyeOpen: 0, brow: 0.12, mouth: "wide" },
    eyesClosedTalk: { eyeOpen: 0, brow: 0.04, mouth: "small" },
    dotSmile: { eyeOpen: 1, brow: 0.06, mouth: "small" },
    mouthSmall: { eyeOpen: 1, brow: 0, mouth: "small" },
  };
  const f = { ...(base[name] ?? base.neutralTalk) };
  const m = o.mouth as Mouth | undefined;
  if (m && MOUTH_MAP[m]) f.mouth = MOUTH_MAP[m];
  return f;
}
