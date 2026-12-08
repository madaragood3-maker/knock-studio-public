// Stickman, second rig: the stickman identity (thin limbs, big round head, minimal design) rebuilt as a proper
// armature with a modelled face, hands, shoes and clothing, so it can carry a performance at phone size.
//
// It is a real skeleton: hips -> spine -> chest -> neck -> head, plus shoulder/elbow/wrist and hip/knee/ankle
// chains, each joint an Object3D driven by the same pose channels the engine's clips already emit. The face is
// geometry, not a decal: sclera, pupils, brows, nose and a mouth that reshapes. Everything is a pure function of
// the pose dict, so a frame renders identically every time.
//
// Units are studs, feet at y = 0, facing +Z, "L" = the character's left = +X.
import * as THREE from "three";
import type { CharacterDef } from "../../schema/cast";
import type { Pose } from "../anim/clips";
import { EXPRESSIONS, type FaceOpts, type FaceSpec, type Mouth, type Eyes, type Brows } from "./faces";

const d2r = Math.PI / 180;

// ---- proportions (studs). Stickman identity: head is about 0.34 of the height, limbs are thin rods.
const ANKLE_Y = 0.22;
const SHIN = 1.05, THIGH = 1.1;
const HIP_Y = ANKLE_Y + SHIN + THIGH;
const TORSO_H = 1.55;
const SHOULDER_Y = HIP_Y + TORSO_H - 0.12;
const HEAD_R = 1.12;
const NECK_H = 0.16;
const HEAD_Y = SHOULDER_Y + NECK_H + HEAD_R * 0.86;
const UPPER_ARM = 0.86, FORE_ARM = 0.8;
const LIMB_R = 0.088;

const mat = (color: string, rough = 0.55, metal = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

/** woven cloth: a small tiling normal map so the coat catches light like fabric instead of moulded plastic */
const clothNormal = (() => {
  let cached: THREE.Texture | null = null;
  return () => {
    if (cached) return cached;
    const S = 128, c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / S) * Math.PI * 2 * 6, v = (y / S) * Math.PI * 2 * 6;
      const dx = Math.cos(u) * 0.4 + Math.sin(v * 2) * 0.1;
      const dy = Math.cos(v) * 0.4 + Math.sin(u * 2) * 0.1;
      const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.colorSpace = THREE.NoColorSpace;
    cached = t;
    return t;
  };
})();

/** a segment whose pivot is at its top, so a joint rotation swings it like a bone */
const bone = (len: number, r = LIMB_R, taper = 0.86) => {
  const g = new THREE.CylinderGeometry(r * taper, r, len, 14, 1, false);
  g.translate(0, -len / 2, 0);
  return g;
};

export type Stick2Colors = {
  body: string;
  accent: string;
  shoe: string;
  eye: string;
  pupil: string;
  mouth: string;
  skin: string;
};

const DEFAULT_COLORS: Stick2Colors = {
  body: "#1d2b40",     // the reference's dark navy
  accent: "#ff7a1a",   // the reference's orange
  shoe: "#12161f",
  eye: "#fdfdff",
  pupil: "#0b0e14",
  mouth: "#5b332b",
  skin: "#cfa87e",     // the reference's pale head, not the coat colour: a dark ball cannot carry a face
};

export class Stickman2 {
  readonly root = new THREE.Group();
  private lean = new THREE.Group();          // torso pitch / lean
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
  private colors: Stick2Colors;
  private lastFace = "";

  constructor(readonly def: CharacterDef, expression = "neutralTalk") {
    this.colors = {
      ...DEFAULT_COLORS,
      body: def.outfit.torso.color ?? DEFAULT_COLORS.body,
      accent: (def.outfit.torso.kind === "coat" ? def.outfit.torso.trim : undefined) ?? DEFAULT_COLORS.accent,
      shoe: def.outfit.legs.shoes ?? DEFAULT_COLORS.shoe,
      skin: def.skin ?? DEFAULT_COLORS.skin,
    };
    const bodyMat = mat(this.colors.body, 0.62);
    bodyMat.normalMap = clothNormal();
    bodyMat.normalScale = new THREE.Vector2(0.32, 0.32);
    const accentMat = mat(this.colors.accent, 0.42, 0.05);
    const shoeMat = mat(this.colors.shoe, 0.44, 0.04);
    const skinMat = mat(this.colors.skin, 0.86);
    const shadow = <T extends THREE.Mesh>(m: T) => { m.castShadow = true; m.receiveShadow = true; return m; };

    this.root.add(this.lean);

    // ---- torso: a tapered chest block with a collar, lapels, a belt and a coat hem
    const chestGeo = new THREE.CylinderGeometry(0.46, 0.4, TORSO_H, 18, 1, false);
    chestGeo.scale(1.22, 1, 0.78);
    const chestMesh = shadow(new THREE.Mesh(chestGeo, bodyMat));
    chestMesh.position.y = HIP_Y + TORSO_H / 2;
    this.lean.add(chestMesh);
    // shoulders: rounded caps so the silhouette reads as a garment, not a cylinder
    for (const sx of [-1, 1]) {
      const cap = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), bodyMat));
      cap.position.set(sx * 0.44, SHOULDER_Y - 0.04, 0);
      cap.scale.set(1, 0.86, 0.9);
      this.lean.add(cap);
    }
    // collar: an orange band around the neck line
    const collar = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.075, 10, 24), accentMat));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, SHOULDER_Y + 0.06, 0);
    this.lean.add(collar);
    // belt
    const belt = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 22), accentMat));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = HIP_Y + 0.12;
    this.lean.add(belt);
    // coat hem: a short skirt of cloth below the belt, open at the front
    const hemMat = bodyMat.clone();
    hemMat.side = THREE.DoubleSide;
    const hem = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.5, 18, 1, true), hemMat));
    hem.position.y = HIP_Y - 0.16;
    this.lean.add(hem);
    // buttons down the chest
    for (let i = 0; i < 3; i++) {
      const b = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), accentMat));
      b.position.set(0, HIP_Y + 0.95 - i * 0.36, 0.42);
      this.lean.add(b);
    }

    // ---- head: a sphere with a real face on the front
    this.lean.add(this.chest);
    this.chest.position.y = HIP_Y + TORSO_H;
    this.chest.add(this.neck);
    this.neck.position.y = NECK_H;
    this.neck.add(this.head);
    this.head.position.y = HEAD_R * 0.86;
    const headMesh = shadow(new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 40, 28), skinMat));
    this.head.add(headMesh);
    // a slightly flattened face plate in the head's own colour, so the eyes sit on a surface, not in air
    const plate = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R * 1.005, 32, 24, Math.PI * 0.5 - 0.7, 1.4, Math.PI * 0.5 - 0.72, 1.1), skinMat);
    this.head.add(plate);

    const eyeWhiteMat = mat(this.colors.eye, 0.35);
    const pupilMat = mat(this.colors.pupil, 0.3);
    const mouthMat = mat(this.colors.mouth, 0.35);
    for (const side of ["L", "R"] as const) {
      const sx = side === "L" ? 1 : -1;
      this.eye[side].position.set(sx * 0.36, 0.12, HEAD_R * 0.93);
      this.head.add(this.eye[side]);
      const sc = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), eyeWhiteMat));
      sc.scale.set(1, 1.15, 0.5);
      this.sclera[side] = sc;
      this.eye[side].add(sc);
      const pu = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), pupilMat));
      pu.position.z = 0.06;
      this.pupil[side] = pu;
      this.eye[side].add(pu);
      const br = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 6, 10), mat(this.colors.eye, 0.5)));
      br.rotation.z = Math.PI / 2;
      br.position.set(sx * 0.36, 0.4, HEAD_R * 0.9);
      this.brow[side] = br;
      this.head.add(br);
    }
    // nose: a small wedge
    const nose = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 8), skinMat));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, -0.06, HEAD_R * 0.99);
    this.head.add(nose);
    // mouth: one mesh whose shape is swapped per expression
    this.mouth = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), mouthMat));
    this.mouth.position.set(0, -0.44, HEAD_R * 0.9);
    this.head.add(this.mouth);
    // a flat cap, the way the reference's characters are dressed. buildHair is authored for a 0.57 head and a
    // scaled copy wraps this one like a bob that covers the eyes, so the head wears a cap in the same colour.
    // The crown clears the skull (a 1.02 shell z-fights the head) and stops above the brows so the face stays open.
    if (def.hair?.style) {
      const hatMat = mat(def.hair.color ?? "#2b2f3a", 0.72);
      const theta = Math.PI * 0.34;
      const crownR = HEAD_R * 1.06;
      const crown = shadow(new THREE.Mesh(new THREE.SphereGeometry(crownR, 40, 22, 0, Math.PI * 2, 0, theta), hatMat));
      crown.position.y = HEAD_R * 0.05;
      crown.rotation.x = -0.08;
      this.head.add(crown);
      const rimY = crownR * Math.cos(theta) + HEAD_R * 0.05;
      const band = shadow(new THREE.Mesh(new THREE.TorusGeometry(crownR * Math.sin(theta) * 1.0, 0.055, 8, 40), hatMat));
      band.rotation.x = Math.PI / 2;
      band.position.y = rimY;
      this.head.add(band);
      const brim = shadow(new THREE.Mesh(new THREE.SphereGeometry(HEAD_R * 0.55, 28, 12), hatMat));
      brim.scale.set(0.64, 0.09, 1.3);
      brim.position.set(0, rimY + 0.02, HEAD_R * 0.98);
      brim.rotation.x = -0.1;
      this.head.add(brim);
    }

    // ---- arms: shoulder -> elbow -> wrist -> hand, with orange cuffs and mitts
    for (const side of ["L", "R"] as const) {
      const sx = side === "L" ? 1 : -1;
      this.shoulder[side].position.set(sx * 0.5, SHOULDER_Y, 0);
      this.lean.add(this.shoulder[side]);
      const upper = shadow(new THREE.Mesh(bone(UPPER_ARM), bodyMat));
      this.shoulder[side].add(upper);
      const elbowBall = shadow(new THREE.Mesh(new THREE.SphereGeometry(LIMB_R * 1.25, 12, 10), bodyMat));
      elbowBall.position.y = -UPPER_ARM;
      this.shoulder[side].add(elbowBall);
      this.elbow[side].position.y = -UPPER_ARM;
      this.shoulder[side].add(this.elbow[side]);
      const fore = shadow(new THREE.Mesh(bone(FORE_ARM), bodyMat));
      this.elbow[side].add(fore);
      const cuff = shadow(new THREE.Mesh(new THREE.CylinderGeometry(LIMB_R * 1.5, LIMB_R * 1.5, 0.16, 14), accentMat));
      cuff.position.y = -FORE_ARM + 0.1;
      this.elbow[side].add(cuff);
      this.wrist[side].position.y = -FORE_ARM;
      this.elbow[side].add(this.wrist[side]);
      // hand: a mitt with a thumb, not a blob
      const palm = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), accentMat));
      palm.scale.set(0.85, 1.1, 0.7);
      palm.position.y = -0.14;
      this.wrist[side].add(palm);
      this.palm[side] = palm;
      const thumb = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 5, 8), accentMat));
      thumb.position.set(-sx * 0.13, -0.12, 0.06);
      thumb.rotation.z = sx * 0.7;
      this.wrist[side].add(thumb);
      this.thumb[side] = thumb;
    }

    // ---- legs: hip -> knee -> ankle -> shoe
    for (const side of ["L", "R"] as const) {
      const sx = side === "L" ? 1 : -1;
      this.hip[side].position.set(sx * 0.24, HIP_Y, 0);
      this.lean.add(this.hip[side]);
      const thigh = shadow(new THREE.Mesh(bone(THIGH, LIMB_R * 1.05), bodyMat));
      this.hip[side].add(thigh);
      const kneeBall = shadow(new THREE.Mesh(new THREE.SphereGeometry(LIMB_R * 1.3, 12, 10), bodyMat));
      kneeBall.position.y = -THIGH;
      this.hip[side].add(kneeBall);
      this.knee[side].position.y = -THIGH;
      this.hip[side].add(this.knee[side]);
      const shin = shadow(new THREE.Mesh(bone(SHIN, LIMB_R * 0.95), bodyMat));
      this.knee[side].add(shin);
      this.ankle[side].position.y = -SHIN;
      this.knee[side].add(this.ankle[side]);
      // shoe: a rounded wedge pointing forward, with an orange sole line
      const shoe = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.56), shoeMat));
      shoe.position.set(0, -ANKLE_Y + 0.1, 0.12);
      this.ankle[side].add(shoe);
      const sole = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.58), accentMat));
      sole.position.set(0, -ANKLE_Y + 0.02, 0.12);
      this.ankle[side].add(sole);
    }

    this.setExpression(expression);
  }

  handAnchor(side: "L" | "R") {
    const a = new THREE.Group();
    this.wrist[side].add(a);
    return a;
  }

  /** the head's world-space forward point, used to aim a camera or place a caption anchor */
  headAnchor() {
    return this.head;
  }

  // ---- pose ---------------------------------------------------------------------------------------------------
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
      // grip: 0 = open mitt, 1 = closed fist around a held object
      const grip = Math.min(1, Math.max(0, p[s + ".grip"] ?? 0));
      this.palm[s].scale.set(0.85 + grip * 0.22, 1.1 - grip * 0.24, 0.7 + grip * 0.16);
      this.thumb[s].rotation.z = (s === "L" ? 1 : -1) * (0.7 - grip * 0.9);
    }
  }

  // ---- face ---------------------------------------------------------------------------------------------------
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
      this.sclera[s].scale.set(eyes === "dots" ? 0.7 : 1, eyeOpen ? 1.15 * eyeH : 0.12, 0.5);
      // a hollow stare keeps a pin-prick pupil: blank ovals read as eyeless, not shocked
      this.pupil[s].visible = eyeOpen;
      this.pupil[s].scale.setScalar(eyes === "hollow" ? 0.5 : 1);
      this.pupil[s].position.set(look[0] * 1.6 * sx, -look[1] * 1.6, 0.06);
      // brows: angry tips the inner ends down, worried tips them up, oneArch lifts one side
      const angry = brows === "angry", worried = brows === "worried", oneArch = brows === "oneArch";
      const tilt = angry ? 0.42 : worried ? -0.34 : oneArch ? (s === "R" ? 0.3 : 0) : 0;
      const lift = worried ? 0.06 : angry ? -0.03 : oneArch && s === "R" ? 0.08 : 0;
      this.brow[s].visible = brows !== "none";
      this.brow[s].rotation.z = Math.PI / 2 + sx * tilt;
      this.brow[s].position.y = 0.4 + lift;
    }
    // mouths: a scaled sphere reads as a closed line, a small or wide opening, or a frown
    const M: Record<string, [number, number, number, number]> = {   // [w, h, d, y]
      dash: [0.22, 0.03, 0.06, -0.44], frown: [0.2, 0.06, 0.08, -0.4], smileU: [0.26, 0.1, 0.1, -0.42],
      wideU: [0.34, 0.16, 0.12, -0.44], smallD: [0.18, 0.14, 0.12, -0.44], bigD: [0.3, 0.26, 0.16, -0.46],
      o: [0.16, 0.18, 0.14, -0.44], scream: [0.3, 0.36, 0.16, -0.48], grit: [0.3, 0.07, 0.08, -0.44],
      teethGrid: [0.3, 0.12, 0.08, -0.44], smirk: [0.24, 0.05, 0.08, -0.42], zigzag: [0.26, 0.12, 0.1, -0.44],
      wavy: [0.26, 0.08, 0.1, -0.44],
    };
    const [w, h, d, y] = M[mouth] ?? M.smallD;
    this.mouth.scale.set(w / 0.2, h / 0.2, d / 0.2);
    this.mouth.position.y = y;
  }
}
