// Toon man: the reference video's character, built to its own spec rather than to a generic stickman.
// White egg head with a black bowler, two big white oval eyes with black pupils set close and high, thick
// black brows, a thin black mouth, a short gold waistcoat with a watch chain over a white shirt and a black
// cravat, thin white sleeves with white gloves, thin black stick legs with black shoes, and a cane.
// Everything is flat toon shading, so the character reads as drawn while the desert around him stays photographic.
//
// It keeps stickman2's skeleton (hips -> spine -> chest -> neck -> head, shoulder/elbow/wrist and
// hip/knee/ankle chains) so every existing clip drives it unchanged.
// Units are studs, feet at y = 0, facing +Z, "L" = the character's left = +X.
import * as THREE from "three";
import type { CharacterDef } from "../../schema/cast";
import type { Pose } from "../anim/clips";
import { EXPRESSIONS, type FaceOpts, type FaceSpec, type Mouth, type Eyes, type Brows } from "./faces";

const d2r = Math.PI / 180;

// ---- proportions: the head is about half the figure, the body a short block on thin sticks
const ANKLE_Y = 0.2;
const SHIN = 0.9, THIGH = 0.95;
const HIP_Y = ANKLE_Y + SHIN + THIGH;
const TORSO_H = 1.28;
const SHOULDER_Y = HIP_Y + TORSO_H - 0.08;
const HEAD_R = 1.25;
const NECK_H = 0.12;
const UPPER_ARM = 0.6, FORE_ARM = 0.55;
const ARM_R = 0.055, LEG_R = 0.048;
const BROW_Y = 0.46;
const FIG_SCALE = 1.6; // the wadi set is framed around a ~9-stud figure

const WHITE = "#fbfbfa";
const INK = "#14161c";
const GOLD = "#c99733";

/** flat toon shading: no specular, no environment, four hard steps of light.
 *  The steps are deliberately capped well below 1: the wadi key is 5.4 strong, so a full-brightness lit step
 *  clips a white head to paper and the face disappears. */
const gradientMap = (() => {
  let t: THREE.Texture | null = null;
  return () => {
    if (t) return t;
    const steps = new Uint8Array([30, 70, 100, 118]);
    const tex = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    t = tex;
    return t;
  };
})();
const toon = (color: string) => new THREE.MeshToonMaterial({ color, gradientMap: gradientMap() });

/** a segment whose pivot is at its top, so a joint rotation swings it like a bone */
const bone = (len: number, r = ARM_R) => {
  const g = new THREE.CylinderGeometry(r, r, len, 10, 1, false);
  g.translate(0, -len / 2, 0);
  return g;
};

export class ToonMan {
  readonly root = new THREE.Group();
  private lean = new THREE.Group();
  private chest = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private shoulder: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private elbow: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private wrist: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private hip: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private knee: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private ankle: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private eye: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private pupil: Record<"L" | "R", THREE.Mesh> = { L: null as unknown as THREE.Mesh, R: null as unknown as THREE.Mesh };
  private sclera: Record<"L" | "R", THREE.Mesh> = { L: null as unknown as THREE.Mesh, R: null as unknown as THREE.Mesh };
  private brow: Record<"L" | "R", THREE.Mesh> = { L: null as unknown as THREE.Mesh, R: null as unknown as THREE.Mesh };
  private mouth: THREE.Mesh;
  private palm: Record<"L" | "R", THREE.Mesh> = { L: null as unknown as THREE.Mesh, R: null as unknown as THREE.Mesh };
  private thumb: Record<"L" | "R", THREE.Mesh> = { L: null as unknown as THREE.Mesh, R: null as unknown as THREE.Mesh };
  private lastFace = "";

  constructor(readonly def: CharacterDef, expression = "neutralTalk") {
    const vestMat = toon(def.outfit.torso.color ?? GOLD);
    const shirtMat = toon("#f4f2ee");
    const sleeveMat = toon("#f7f6f2");
    const gloveMat = toon(WHITE);
    const legMat = toon(INK);
    const shoeMat = toon(def.outfit.legs.shoes ?? INK);
    const headMat = toon("#efeeea");
    const hatMat = toon(INK);
    const inkMat = toon(INK);
    const eyeMat = toon("#d7d5ce");
    const shadow = <T extends THREE.Mesh>(m: T) => { m.castShadow = true; m.receiveShadow = true; return m; };

    this.root.scale.setScalar(FIG_SCALE);
    this.root.add(this.lean);

    // ---- torso: a short gold waistcoat over a white shirt, with a collar and a black cravat
    const chestGeo = new THREE.CylinderGeometry(0.44, 0.4, TORSO_H, 20, 1, false);
    chestGeo.scale(1.18, 1, 0.74);
    const chestMesh = shadow(new THREE.Mesh(chestGeo, vestMat));
    chestMesh.position.y = HIP_Y + TORSO_H / 2;
    this.lean.add(chestMesh);
    // the shirt shows above the waistcoat and at the neck
    const shirt = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.42, 18), shirtMat));
    shirt.position.y = SHOULDER_Y + 0.02;
    this.lean.add(shirt);
    // shoulders: rounded caps so the silhouette is a garment, not a cylinder
    for (const sx of [-1, 1]) {
      const cap = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), vestMat));
      cap.position.set(sx * 0.4, SHOULDER_Y - 0.05, 0);
      cap.scale.set(1, 0.82, 0.86);
      this.lean.add(cap);
    }
    // waistcoat hem
    const hem = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.4, 0.16, 20), vestMat));
    hem.position.y = HIP_Y + 0.06;
    this.lean.add(hem);
    // cravat: a black knot with two short tails
    const knot = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), inkMat));
    knot.scale.set(1, 0.9, 0.8);
    knot.position.set(0, SHOULDER_Y + 0.06, 0.3);
    this.lean.add(knot);
    for (const sx of [-1, 1]) {
      const tail = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.26, 5, 8), inkMat));
      tail.position.set(sx * 0.06, SHOULDER_Y - 0.14, 0.24);
      tail.rotation.z = sx * 0.22;
      this.lean.add(tail);
    }
    // watch chain: a gold arc across the waistcoat
    const chain = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 24, Math.PI * 0.85), toon(GOLD)));
    chain.position.set(0, HIP_Y + 0.62, 0.3);
    chain.rotation.z = Math.PI * 0.08;
    this.lean.add(chain);
    // waistcoat buttons
    for (let i = 0; i < 2; i++) {
      const b = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), toon("#8a651f")));
      b.position.set(0, HIP_Y + 0.72 - i * 0.24, 0.31);
      this.lean.add(b);
    }

    // ---- head: a tall white egg with the reference's face
    this.lean.add(this.chest);
    this.chest.position.y = HIP_Y + TORSO_H;
    this.chest.add(this.neck);
    this.neck.position.y = NECK_H;
    this.neck.add(this.head);
    this.head.position.y = HEAD_R * 0.9;
    const headGeo = new THREE.SphereGeometry(HEAD_R, 40, 30);
    headGeo.scale(1, 1.22, 0.9);
    const headMesh = shadow(new THREE.Mesh(headGeo, headMat));
    this.head.add(headMesh);

    for (const side of ["L", "R"] as const) {
      const sx = side === "L" ? 1 : -1;
      // big oval eyes, set close together and high on the face
      this.eye[side].position.set(sx * 0.4, 0.02, HEAD_R * 0.88);
      this.head.add(this.eye[side]);
      // ink rim: a slightly larger dark oval behind the sclera, so the eye reads as a drawn shape
      const rim = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.305, 20, 16), inkMat));
      rim.scale.set(1, 1.22, 0.38);
      rim.position.z = -0.03;
      this.eye[side].add(rim);
      const sc = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 16), eyeMat));
      sc.scale.set(1, 1.22, 0.42);
      this.sclera[side] = sc;
      this.eye[side].add(sc);
      const pu = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), inkMat));
      pu.position.z = 0.12;
      this.pupil[side] = pu;
      this.eye[side].add(pu);
      // thick black brow bars
      const br = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 10), inkMat));
      br.rotation.z = Math.PI / 2;
      br.position.set(sx * 0.42, BROW_Y, HEAD_R * 0.83);
      this.brow[side] = br;
      this.head.add(br);
    }
    // mouth: a thin black line, swapped per expression like the other rigs
    this.mouth = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), inkMat));
    this.mouth.position.set(0, -0.34, HEAD_R * 0.9);
    this.head.add(this.mouth);

    // ---- black bowler: a small round crown with a narrow brim, sitting on top of the head
    const crown = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R * 0.78, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.46), hatMat);
    crown.position.y = HEAD_R * 0.68;
    crown.scale.set(1, 0.95, 1);
    crown.rotation.x = -0.06;
    this.head.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(HEAD_R * 0.86, HEAD_R * 0.86, 0.07, 34), hatMat);
    brim.position.y = HEAD_R * 0.74;
    brim.scale.set(1, 1, 0.94);
    brim.rotation.x = -0.06;
    this.head.add(brim);
    const band = new THREE.Mesh(new THREE.TorusGeometry(HEAD_R * 0.79, 0.045, 8, 30), hatMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = HEAD_R * 0.78;
    this.head.add(band);

    // ---- arms: thin white sleeves, white gloves
    for (const side of ["L", "R"] as const) {
      const sx = side === "L" ? 1 : -1;
      this.shoulder[side].position.set(sx * 0.42, SHOULDER_Y, 0);
      this.lean.add(this.shoulder[side]);
      const upper = shadow(new THREE.Mesh(bone(UPPER_ARM), sleeveMat));
      this.shoulder[side].add(upper);
      const elbowBall = shadow(new THREE.Mesh(new THREE.SphereGeometry(ARM_R * 1.15, 10, 8), sleeveMat));
      elbowBall.position.y = -UPPER_ARM;
      this.shoulder[side].add(elbowBall);
      this.elbow[side].position.y = -UPPER_ARM;
      this.shoulder[side].add(this.elbow[side]);
      const fore = shadow(new THREE.Mesh(bone(FORE_ARM), sleeveMat));
      this.elbow[side].add(fore);
      this.wrist[side].position.y = -FORE_ARM;
      this.elbow[side].add(this.wrist[side]);
      const palm = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), gloveMat));
      palm.scale.set(0.9, 1.1, 0.8);
      palm.position.y = -0.1;
      this.wrist[side].add(palm);
      this.palm[side] = palm;
      const thumb = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 5, 8), gloveMat));
      thumb.position.set(-sx * 0.1, -0.08, 0.05);
      thumb.rotation.z = sx * 0.7;
      this.wrist[side].add(thumb);
      this.thumb[side] = thumb;
    }
    // the cane, hanging from the right hand
    const cane = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 2.3, 10), inkMat));
    cane.position.set(0.06, -1.15, 0.16);
    cane.rotation.set(0.16, 0, -0.1);
    this.wrist.R.add(cane);
    const knob = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), toon("#8a651f")));
    knob.position.set(0.02, 0.02, 0.02);
    this.wrist.R.add(knob);

    // ---- legs: thin black sticks with black shoes
    for (const side of ["L", "R"] as const) {
      const sx = side === "L" ? 1 : -1;
      this.hip[side].position.set(sx * 0.16, HIP_Y, 0);
      this.lean.add(this.hip[side]);
      const thigh = shadow(new THREE.Mesh(bone(THIGH, LEG_R), legMat));
      this.hip[side].add(thigh);
      const kneeBall = shadow(new THREE.Mesh(new THREE.SphereGeometry(LEG_R * 1.2, 10, 8), legMat));
      kneeBall.position.y = -THIGH;
      this.hip[side].add(kneeBall);
      this.knee[side].position.y = -THIGH;
      this.hip[side].add(this.knee[side]);
      const shin = shadow(new THREE.Mesh(bone(SHIN, LEG_R), legMat));
      this.knee[side].add(shin);
      this.ankle[side].position.y = -SHIN;
      this.knee[side].add(this.ankle[side]);
      const shoe = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.46), shoeMat));
      shoe.position.set(0, -ANKLE_Y + 0.07, 0.1);
      this.ankle[side].add(shoe);
      const toe = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), shoeMat));
      toe.scale.set(1, 0.8, 1.2);
      toe.position.set(0, -ANKLE_Y + 0.07, 0.3);
      this.ankle[side].add(toe);
    }

    this.setExpression(expression);
  }

  handAnchor(side: "L" | "R") {
    const a = new THREE.Group();
    this.wrist[side].add(a);
    return a;
  }

  headAnchor() {
    return this.head;
  }

  // ---- pose: the same channels stickman2 consumes, so every clip drives this rig too
  setPose(p: Pose) {
    const g = (k: string, d = 0) => (p[k] ?? d) * d2r;
    this.lean.rotation.x = g("torsoPitch");
    this.lean.rotation.z = g("torsoRoll");
    this.lean.position.y = p.rootY ?? 0;
    this.chest.rotation.y = g("chestYaw");
    this.chest.rotation.x = g("chestPitch");
    this.neck.rotation.y = g("neckYaw");
    this.head.rotation.y = g("headYaw");
    this.head.rotation.x = g("headPitch");
    this.head.rotation.z = g("headRoll");
    for (const s of ["L", "R"] as const) {
      this.shoulder[s].rotation.set(-g(s + ".shoulderPitch"), 0, (s === "L" ? -1 : 1) * g(s + ".shoulderRoll"));
      this.elbow[s].rotation.x = -g(s + ".elbowPitch");
      this.elbow[s].rotation.z = (s === "L" ? -1 : 1) * g(s + ".elbowRoll");
      this.wrist[s].rotation.x = -g(s + ".wristPitch");
      this.hip[s].rotation.set(-g(s + ".hipPitch"), 0, (s === "L" ? -1 : 1) * g(s + ".hipRoll"));
      this.knee[s].rotation.x = g(s + ".kneePitch");
      this.ankle[s].rotation.x = g(s + ".anklePitch");
      const grip = Math.min(1, Math.max(0, p[s + ".grip"] ?? 0));
      this.palm[s].scale.set(0.9 + grip * 0.2, 1.1 - grip * 0.22, 0.8 + grip * 0.15);
      this.thumb[s].rotation.z = (s === "L" ? 1 : -1) * (0.7 - grip * 0.9);
    }
  }

  // ---- face
  setExpression(name: string, opts?: FaceOpts) {
    const spec: FaceSpec = EXPRESSIONS[name] ?? EXPRESSIONS.neutralTalk;
    const key = name + JSON.stringify(opts ?? {});
    if (key === this.lastFace) return;
    this.lastFace = key;
    const mouth = (opts?.mouth ?? spec.mouth) as Mouth;
    const eyes = (opts?.blink ? "closedWavy" : spec.eyes) as Eyes;
    const brows = spec.brows as Brows | undefined;
    const look = opts?.look ?? spec.look ?? [0, 0];

    const eyeOpen = eyes === "open" || eyes === "hollow" || eyes === "dots" || eyes === "halfLid";
    const eyeH = eyes === "halfLid" ? 0.55 : eyes === "hollow" ? 1.3 : 1;
    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      this.sclera[s].scale.set(eyes === "dots" ? 0.7 : 1, eyeOpen ? 1.22 * eyeH : 0.1, 0.42);
      this.pupil[s].visible = eyeOpen;
      this.pupil[s].scale.setScalar(eyes === "hollow" ? 0.5 : 1);
      this.pupil[s].position.set(look[0] * 1.4 * sx, -look[1] * 1.4, 0.1);
      const angry = brows === "angry", worried = brows === "worried", oneArch = brows === "oneArch";
      const tilt = angry ? 0.42 : worried ? -0.34 : oneArch ? (s === "R" ? 0.3 : 0) : 0;
      const lift = worried ? 0.06 : angry ? -0.03 : oneArch && s === "R" ? 0.08 : 0;
      this.brow[s].visible = brows !== "none";
      this.brow[s].rotation.z = Math.PI / 2 + sx * tilt;
      this.brow[s].position.y = BROW_Y + lift;
    }
    const M: Record<string, [number, number, number, number]> = {
      dash: [0.26, 0.03, 0.05, -0.34], frown: [0.26, 0.06, 0.08, -0.3], smileU: [0.3, 0.09, 0.1, -0.3],
      wideU: [0.38, 0.16, 0.12, -0.5], smallD: [0.22, 0.035, 0.06, -0.36], bigD: [0.32, 0.26, 0.16, -0.3],
      o: [0.16, 0.16, 0.12, -0.36], scream: [0.32, 0.36, 0.16, -0.3], grit: [0.32, 0.07, 0.08, -0.5],
      teethGrid: [0.32, 0.12, 0.08, -0.5], smirk: [0.26, 0.05, 0.08, -0.3], zigzag: [0.28, 0.12, 0.1, -0.5],
      wavy: [0.28, 0.08, 0.1, -0.5],
    };
    const [w, h, d, y] = M[mouth] ?? M.smallD;
    this.mouth.scale.set(w / 0.2, h / 0.2, d / 0.2);
    this.mouth.position.y = y;
  }
}
