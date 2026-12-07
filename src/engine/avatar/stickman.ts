// The stickman rig: the style of the stickman reference (round white head, drawn face, thin two-bone limbs,
// clothing on a small rounded torso). Same public surface as Avatar so the reel program can use either.
// Units are studs, feet at y = 0, facing +Z, "L" = the character's left = +X.
//   proportions measured on the reference: head diameter ~0.42 of the total height, limbs thin and black,
//   torso short and rounded, hands and feet as small black blobs.
import * as THREE from "three";
import type { CharacterDef } from "../../schema/cast";
import type { Pose } from "../anim/clips";
import { drawFace, EXPRESSIONS, faceKey, type FaceOpts, type FaceSpec } from "./faces";
import { buildHair } from "./hair";

const INK = "#141216";
const d2r = Math.PI / 180;

// ---- proportions (studs)
const HIP_Y = 1.95;      // top of the legs
const TORSO_H = 1.5;     // hip to shoulder line
const SHOULDER_Y = HIP_Y + TORSO_H - 0.1;
const HEAD_R = 1.25;
const HEAD_Y = HIP_Y + TORSO_H + HEAD_R - 0.08; // no neck: the head sits straight on the torso
const UPPER_ARM = 0.78, FORE_ARM = 0.72;
const THIGH = 0.98, SHIN = 0.95;
const LIMB_R = 0.105;

const limbMat = () => new THREE.MeshStandardMaterial({ color: INK, roughness: 0.55, metalness: 0 });
const skinMat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0 });

const cylinder = (len: number, r = LIMB_R) => {
  const g = new THREE.CylinderGeometry(r, r, len, 12, 1, false);
  g.translate(0, -len / 2, 0); // pivot at the top so a joint rotation swings the segment
  return g;
};

/** a black rim around a mesh: the same geometry, slightly larger, drawn from the inside */
const outline = (geo: THREE.BufferGeometry, grow = 0.045) => {
  const g = geo.clone();
  const pos = g.getAttribute("position");
  const n = g.getAttribute("normal");
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i,
      pos.getX(i) + n.getX(i) * grow,
      pos.getY(i) + n.getY(i) * grow,
      pos.getZ(i) + n.getZ(i) * grow);
  }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
};

const faceTexture = (name: string, opts?: FaceOpts) => {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const g = canvas.getContext("2d")!;
  const spec: FaceSpec = EXPRESSIONS[name] ?? EXPRESSIONS.neutralTalk;
  drawFace(g, S, spec, opts);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export class Stickman {
  readonly root = new THREE.Group();
  private lean = new THREE.Group();
  private head = new THREE.Group();
  private shoulder: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private elbow: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private hip: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private knee: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private faceMesh: THREE.Mesh;
  private faceMat: THREE.MeshBasicMaterial;
  private expression = "";

  constructor(readonly def: CharacterDef, expression = "neutralTalk") {
    const { skin, outfit } = def;
    this.root.add(this.lean);
    const shadow = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; return m; };

    // torso: a rounded block, slightly deeper than wide, carrying the clothing colour
    const torsoGeo = new THREE.CapsuleGeometry(0.44, TORSO_H - 0.5, 8, 20);
    torsoGeo.scale(1.15, 1, 0.82);
    const torso = shadow(new THREE.Mesh(torsoGeo, skinMat(outfit.torso.color)));
    torso.position.y = HIP_Y + TORSO_H / 2 - 0.02;
    this.lean.add(torso);
    const torsoRim = outline(torsoGeo, 0.05);
    torsoRim.position.copy(torso.position);
    this.lean.add(torsoRim);

    // shoulders: two rounded caps at the shoulder line so the torso reads as a garment, not a capsule
    const shoulderCap = new THREE.SphereGeometry(0.36, 16, 12);
    for (const sx of [-1, 1]) {
      const capM = shadow(new THREE.Mesh(shoulderCap, skinMat(outfit.torso.color)));
      capM.position.set(sx * 0.42, SHOULDER_Y - 0.02, 0);
      capM.scale.set(1.05, 0.92, 0.95);
      this.lean.add(capM);
    }
    // a collar and three buttons: cheap detail that reads as clothing at phone size
    const trim = new THREE.MeshStandardMaterial({ color: "#f2efe9", roughness: 0.6 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 20), trim);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, HIP_Y + TORSO_H - 0.16, 0.06);
    this.lean.add(collar);
    const buttonMat = new THREE.MeshStandardMaterial({ color: "#e8c15a", roughness: 0.45, metalness: 0.2 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), buttonMat);
      b.position.set(0, HIP_Y + 0.95 - i * 0.28, 0.4);
      this.lean.add(b);
    }

    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      // arms: shoulder -> upper arm -> elbow -> forearm -> hand
      this.shoulder[s].position.set(sx * 0.52, SHOULDER_Y, 0);
      this.shoulder[s].rotation.order = "ZXY";
      const upper = shadow(new THREE.Mesh(cylinder(UPPER_ARM), limbMat()));
      this.shoulder[s].add(upper);
      const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(LIMB_R * 1.05, 10, 8), limbMat());
      elbowBall.position.y = -UPPER_ARM;
      this.shoulder[s].add(elbowBall);
      this.elbow[s].position.y = -UPPER_ARM;
      const fore = shadow(new THREE.Mesh(cylinder(FORE_ARM), limbMat()));
      this.elbow[s].add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), limbMat());
      hand.position.y = -FORE_ARM - 0.06;
      hand.castShadow = true;
      this.elbow[s].add(hand);
      this.shoulder[s].add(this.elbow[s]);
      this.lean.add(this.shoulder[s]);

      // legs: hip -> thigh -> knee -> shin -> foot
      this.hip[s].position.set(sx * 0.26, HIP_Y, 0);
      const thigh = shadow(new THREE.Mesh(cylinder(THIGH, LIMB_R * 1.08), limbMat()));
      this.hip[s].add(thigh);
      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(LIMB_R * 1.1, 10, 8), limbMat());
      kneeBall.position.y = -THIGH;
      this.hip[s].add(kneeBall);
      this.knee[s].position.y = -THIGH;
      const shin = shadow(new THREE.Mesh(cylinder(SHIN, LIMB_R), limbMat()));
      this.knee[s].add(shin);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.52), limbMat());
      foot.position.set(0, -SHIN - 0.04, 0.13);
      foot.castShadow = true;
      this.knee[s].add(foot);
      this.hip[s].add(this.knee[s]);
      this.lean.add(this.hip[s]);
    }

    // head: a white ball with a black rim and a drawn face on a spherical patch
    this.head.position.set(0, HEAD_Y, 0);
    const headGeo = new THREE.SphereGeometry(HEAD_R, 40, 28);
    const headMesh = shadow(new THREE.Mesh(headGeo, skinMat(skin)));
    this.head.add(headMesh);
    this.head.add(outline(headGeo, 0.055));
    const half = 0.62, halfV = 0.66;
    const faceGeo = new THREE.SphereGeometry(HEAD_R + 0.012, 32, 24, Math.PI / 2 - half, half * 2, Math.PI / 2 - halfV, halfV * 2);
    this.faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    this.faceMesh = new THREE.Mesh(faceGeo, this.faceMat);
    this.faceMesh.renderOrder = 2;
    this.head.add(this.faceMesh);
    // buildHair is authored for the blocky head (radius 0.6, origin at the chin); the stickman head is
    // centred at the origin with radius HEAD_R, so the hair is scaled and dropped onto the skull.
    const hair = buildHair(def.hair.style, def.hair.color);
    const hs = HEAD_R / 0.57;
    hair.scale.setScalar(hs);
    hair.position.y = -HEAD_R;
    this.head.add(hair);
    this.lean.add(this.head);
    this.setExpression(expression);
  }

  /** hide everything but the head (used by the expression sheet) */
  showOnlyHead() {
    for (const c of this.lean.children) c.visible = c === this.head;
  }

  setExpression(name: string, opts?: FaceOpts) {
    const key = faceKey(name, opts);
    if (key === this.expression) return;
    this.expression = key;
    this.faceMat.map?.dispose();
    this.faceMat.map = faceTexture(name, opts);
    this.faceMat.needsUpdate = true;
  }

  /** apply a pose (degrees). Missing channels are 0 = rest. */
  setPose(p: Pose) {
    const v = (k: string) => p[k] ?? 0;
    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      const pitch = v(`${s}.shoulderPitch`), roll = v(`${s}.shoulderRoll`);
      this.shoulder[s].rotation.set(-pitch * d2r, 0, sx * roll * d2r * (Math.cos(pitch * d2r) >= 0 ? 1 : -1));
      this.elbow[s].rotation.x = -v(`${s}.elbowPitch`) * d2r;
      this.elbow[s].rotation.z = sx * v(`${s}.elbowRoll`) * d2r;
      this.hip[s].rotation.set(-v(`${s}.hipPitch`) * d2r, 0, sx * v(`${s}.hipRoll`) * d2r);
      this.knee[s].rotation.x = v(`${s}.kneePitch`) * d2r;
    }
    this.head.rotation.set(v("headPitch") * d2r, v("headYaw") * d2r, v("headRoll") * d2r, "YXZ");
    this.lean.rotation.x = v("torsoPitch") * d2r;
    this.lean.rotation.z = v("torsoRoll") * d2r;
    this.lean.position.y = v("rootY");
  }

  /** attachment point at the end of an arm (for held props and hand VFX) */
  handAnchor(s: "L" | "R") {
    const a = new THREE.Object3D();
    a.position.set(0, -FORE_ARM - 0.08, 0);
    this.elbow[s].add(a);
    return a;
  }
}
