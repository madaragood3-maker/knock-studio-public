// Animation clips as keyframe data (degrees, frames at 30 fps) and a seekable evaluator.
// Conventions: shoulderPitch 0 = arm down, 90 = forward, 180 = up; shoulderRoll 0 = against body, 90 = straight out;
// hipPitch + = leg forward; headYaw + = to the left of the character; headPitch + = down; torsoPitch + = lean forward.
// Timings measured on the reference (reconstruction report D, section 8); rig-space angles are estimates.
import { evalTrack, Key } from "../core/ease";
import { Registry } from "../core/registry";

export type Pose = Record<string, number>;
export type Clip = { loop?: boolean; period?: number; tracks: Record<string, Key[]> };

export const clips = new Registry<Clip>("clip");
const both = (name: string, keys: Key[]) => ({ ["L." + name]: keys, ["R." + name]: keys });

clips.add("rest", { tracks: {} });
clips.add("shrugOut", { tracks: both("shoulderRoll", [{ f: 0, v: 0 }, { f: 2, v: 40, ease: "backOut" }, { f: 3, v: 42 }, { f: 15, v: 35, ease: "settle" }]) });
clips.add("wave", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 3, v: 165, ease: "snap" }, { f: 26, v: 165 }, { f: 28, v: 0, ease: "snap" }],
    "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 3, v: 72, ease: "snap" }, { f: 8.75, v: 24, ease: "sine" }, { f: 14.5, v: 72, ease: "sine" }, { f: 20.25, v: 24, ease: "sine" }, { f: 26, v: 72, ease: "sine" }, { f: 28, v: 0, ease: "snap" }],
  },
});
clips.add("handUpQuick", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 2, v: 120, ease: "snap" }], "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 2, v: 15, ease: "snap" }] } });
clips.add("pointUp", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 2, v: 135, ease: "snap" }, { f: 3, v: 145, ease: "backOut" }, { f: 5, v: 140 }, { f: 18, v: 140 }, { f: 20, v: 0, ease: "snap" }],
    "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 3, v: 20, ease: "snap" }, { f: 18, v: 20 }, { f: 20, v: 0, ease: "snap" }],
  },
});
clips.add("armsUp", { tracks: { ...both("shoulderPitch", [{ f: 0, v: 0 }, { f: 2, v: 160, ease: "backOut" }]), ...both("shoulderRoll", [{ f: 0, v: 0 }, { f: 2, v: 20, ease: "snap" }]) } });
clips.add("castForward", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 7, v: 95, ease: "snap" }, { f: 9, v: 90 }], torsoPitch: [{ f: 0, v: 0 }, { f: 9, v: 0 }, { f: 11, v: -10, ease: "snap" }] } });
clips.add("castUpBoth", { tracks: { ...both("shoulderPitch", [{ f: 0, v: 0 }, { f: 4, v: 150, ease: "snap" }]), ...both("shoulderRoll", [{ f: 0, v: 0 }, { f: 4, v: 25, ease: "snap" }]) } });
clips.add("reachForward", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 3, v: 62, ease: "snap" }] } }); // arm held forward and down, as in S24
clips.add("presentPlate", { tracks: { "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 14, v: 80, ease: "smooth" }] } });
clips.add("cheerLoop", {
  loop: true, period: 12,
  tracks: {
    "L.shoulderPitch": [{ f: 0, v: 150 }, { f: 6, v: 175, ease: "sine" }, { f: 12, v: 150, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 175 }, { f: 6, v: 150, ease: "sine" }, { f: 12, v: 175, ease: "sine" }],
    ...both("shoulderRoll", [{ f: 0, v: 20 }]),
    rootY: [{ f: 0, v: 0 }, { f: 3, v: 0.15, ease: "sine" }, { f: 6, v: 0, ease: "sine" }, { f: 9, v: 0.15, ease: "sine" }, { f: 12, v: 0, ease: "sine" }],
  },
});
clips.add("walk", {
  loop: true, period: 20,
  tracks: {
    "L.shoulderPitch": [{ f: 0, v: -30 }, { f: 10, v: 30, ease: "sine" }, { f: 20, v: -30, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 30 }, { f: 10, v: -30, ease: "sine" }, { f: 20, v: 30, ease: "sine" }],
    "L.hipPitch": [{ f: 0, v: 35 }, { f: 10, v: -35, ease: "sine" }, { f: 20, v: 35, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -35 }, { f: 10, v: 35, ease: "sine" }, { f: 20, v: -35, ease: "sine" }],
  },
});
clips.add("runLeaning", {
  loop: true, period: 14,
  tracks: {
    torsoPitch: [{ f: 0, v: 28 }], ...both("shoulderPitch", [{ f: 0, v: -40 }]), headPitch: [{ f: 0, v: -25 }],
    "L.hipPitch": [{ f: 0, v: 55 }, { f: 7, v: -55, ease: "sine" }, { f: 14, v: 55, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -55 }, { f: 7, v: 55, ease: "sine" }, { f: 14, v: -55, ease: "sine" }],
  },
});

/** pose of a clip at local frame f (frames since the clip started). Pure and seekable. */
export const evalClip = (id: string, f: number): Pose => {
  const c = clips.get(id);
  const lf = c.loop && c.period ? ((f % c.period) + c.period) % c.period : f;
  const pose: Pose = {};
  for (const [name, keys] of Object.entries(c.tracks)) pose[name] = evalTrack(keys, lf);
  return pose;
};

// ---------------------------------------------------------------- stickman rig
// The stickman adds elbows and knees (elbowPitch, kneePitch, hipRoll, elbowRoll), so these clips animate limbs
// that bend. Every older clip still works: a channel it does not mention stays at rest, i.e. a straight limb.
clips.add("reachUp", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 6, v: 168, ease: "backOut" }, { f: 40, v: 166 }],
    "R.shoulderRoll": [{ f: 0, v: 0 }, { f: 6, v: 14, ease: "snap" }, { f: 40, v: 12 }],
    "R.elbowPitch": [{ f: 0, v: 0 }, { f: 6, v: 18, ease: "backOut" }, { f: 40, v: 14 }],
    "L.shoulderPitch": [{ f: 0, v: 0 }, { f: 10, v: 58, ease: "smooth" }],
    "L.elbowPitch": [{ f: 0, v: 0 }, { f: 10, v: 55, ease: "smooth" }],
    "L.kneePitch": [{ f: 0, v: 0 }, { f: 12, v: 46, ease: "smooth" }],
    "R.kneePitch": [{ f: 0, v: 0 }, { f: 12, v: 12, ease: "smooth" }],
    torsoPitch: [{ f: 0, v: 0 }, { f: 12, v: 8, ease: "smooth" }],
    headPitch: [{ f: 0, v: 0 }, { f: 10, v: -14, ease: "smooth" }],
  },
});
clips.add("gripHold", {
  loop: true, period: 48,
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 164 }, { f: 24, v: 170, ease: "sine" }, { f: 48, v: 164, ease: "sine" }],
    "R.shoulderRoll": [{ f: 0, v: 12 }],
    "R.elbowPitch": [{ f: 0, v: 16 }, { f: 24, v: 8, ease: "sine" }, { f: 48, v: 16, ease: "sine" }],
    "L.shoulderPitch": [{ f: 0, v: 70 }],
    "L.elbowPitch": [{ f: 0, v: 62 }],
    "L.kneePitch": [{ f: 0, v: 44 }],
    "R.kneePitch": [{ f: 0, v: 10 }],
    torsoPitch: [{ f: 0, v: 10 }],
    headPitch: [{ f: 0, v: -12 }],
  },
});
clips.add("tread", {
  loop: true, period: 40,
  tracks: {
    "L.shoulderPitch": [{ f: 0, v: 18 }, { f: 20, v: 30, ease: "sine" }, { f: 40, v: 18, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 30 }, { f: 20, v: 18, ease: "sine" }, { f: 40, v: 30, ease: "sine" }],
    ...both("shoulderRoll", [{ f: 0, v: 62 }]),
    ...both("elbowPitch", [{ f: 0, v: 28 }]),
    "L.kneePitch": [{ f: 0, v: 34 }, { f: 20, v: 46, ease: "sine" }, { f: 40, v: 34, ease: "sine" }],
    "R.kneePitch": [{ f: 0, v: 46 }, { f: 20, v: 34, ease: "sine" }, { f: 40, v: 46, ease: "sine" }],
    rootY: [{ f: 0, v: 0 }, { f: 10, v: -0.12, ease: "sine" }, { f: 20, v: 0, ease: "sine" }, { f: 30, v: -0.12, ease: "sine" }, { f: 40, v: 0, ease: "sine" }],
    torsoPitch: [{ f: 0, v: 6 }],
  },
});
clips.add("pushWall", {
  tracks: {
    ...both("shoulderPitch", [{ f: 0, v: 0 }, { f: 4, v: 82, ease: "snap" }]),
    ...both("elbowPitch", [{ f: 0, v: 0 }, { f: 4, v: 26, ease: "snap" }]),
    torsoPitch: [{ f: 0, v: 0 }, { f: 5, v: 16, ease: "snap" }, { f: 22, v: 14 }],
    ...both("kneePitch", [{ f: 0, v: 0 }, { f: 5, v: 14, ease: "snap" }]),
    headPitch: [{ f: 0, v: 0 }, { f: 5, v: 8, ease: "snap" }],
  },
});
clips.add("stingFlinch", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 120 }, { f: 3, v: 62, ease: "snap" }, { f: 12, v: 70 }],
    "R.elbowPitch": [{ f: 0, v: 10 }, { f: 3, v: 95, ease: "snap" }, { f: 12, v: 88 }],
    torsoPitch: [{ f: 0, v: 8 }, { f: 3, v: -12, ease: "snap" }, { f: 14, v: -6 }],
    headPitch: [{ f: 0, v: -10 }, { f: 3, v: 14, ease: "snap" }, { f: 14, v: 8 }],
    "L.elbowPitch": [{ f: 0, v: 40 }, { f: 4, v: 70, ease: "snap" }],
  },
});
clips.add("climbLoop", {
  loop: true, period: 36,
  tracks: {
    "L.shoulderPitch": [{ f: 0, v: 150 }, { f: 18, v: 118, ease: "sine" }, { f: 36, v: 150, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 118 }, { f: 18, v: 150, ease: "sine" }, { f: 36, v: 118, ease: "sine" }],
    ...both("shoulderRoll", [{ f: 0, v: 16 }]),
    "L.elbowPitch": [{ f: 0, v: 20 }, { f: 18, v: 46, ease: "sine" }, { f: 36, v: 20, ease: "sine" }],
    "R.elbowPitch": [{ f: 0, v: 46 }, { f: 18, v: 20, ease: "sine" }, { f: 36, v: 46, ease: "sine" }],
    "L.kneePitch": [{ f: 0, v: 20 }, { f: 18, v: 62, ease: "sine" }, { f: 36, v: 20, ease: "sine" }],
    "R.kneePitch": [{ f: 0, v: 62 }, { f: 18, v: 20, ease: "sine" }, { f: 36, v: 62, ease: "sine" }],
    "L.hipPitch": [{ f: 0, v: 18 }, { f: 18, v: 34, ease: "sine" }, { f: 36, v: 18, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: 34 }, { f: 18, v: 18, ease: "sine" }, { f: 36, v: 34, ease: "sine" }],
    torsoPitch: [{ f: 0, v: 12 }],
    headPitch: [{ f: 0, v: -16 }],
    rootY: [{ f: 0, v: 0 }, { f: 9, v: 0.18, ease: "sine" }, { f: 18, v: 0, ease: "sine" }, { f: 27, v: 0.18, ease: "sine" }, { f: 36, v: 0, ease: "sine" }],
  },
});
clips.add("scramble", {
  loop: true, period: 18,
  tracks: {
    "L.hipPitch": [{ f: 0, v: 42 }, { f: 9, v: -34, ease: "sine" }, { f: 18, v: 42, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -34 }, { f: 9, v: 42, ease: "sine" }, { f: 18, v: -34, ease: "sine" }],
    "L.kneePitch": [{ f: 0, v: 18 }, { f: 9, v: 70, ease: "sine" }, { f: 18, v: 18, ease: "sine" }],
    "R.kneePitch": [{ f: 0, v: 70 }, { f: 9, v: 18, ease: "sine" }, { f: 18, v: 70, ease: "sine" }],
    "L.shoulderPitch": [{ f: 0, v: 60 }, { f: 9, v: 20, ease: "sine" }, { f: 18, v: 60, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 20 }, { f: 9, v: 60, ease: "sine" }, { f: 18, v: 20, ease: "sine" }],
    ...both("elbowPitch", [{ f: 0, v: 55 }]),
    torsoPitch: [{ f: 0, v: 28 }],
    headPitch: [{ f: 0, v: 6 }],
  },
});

// ---- articulated cycles for the stickman2 rig: knees, ankles, wrists and a chest that counter-rotates.
// A walk is not a swing of two rods: the knee bends on the recovery leg, the ankle rolls off the toe, the arms
// counter-swing the legs, the hips roll over the planted foot and the chest turns against the hips.
clips.add("walkPro", {
  loop: true, period: 24,
  tracks: {
    "L.hipPitch": [{ f: 0, v: 32 }, { f: 6, v: 7, ease: "sine" }, { f: 12, v: -26, ease: "sine" }, { f: 18, v: 5, ease: "sine" }, { f: 24, v: 32, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -26 }, { f: 6, v: 5, ease: "sine" }, { f: 12, v: 32, ease: "sine" }, { f: 18, v: 7, ease: "sine" }, { f: 24, v: -26, ease: "sine" }],
    "L.kneePitch": [{ f: 0, v: 8 }, { f: 4, v: 2 }, { f: 9, v: 36, ease: "sine" }, { f: 14, v: 62, ease: "sine" }, { f: 19, v: 20, ease: "sine" }, { f: 24, v: 8 }],
    "R.kneePitch": [{ f: 0, v: 62 }, { f: 5, v: 20, ease: "sine" }, { f: 10, v: 8, ease: "sine" }, { f: 14, v: 2 }, { f: 19, v: 36, ease: "sine" }, { f: 24, v: 62 }],
    "L.anklePitch": [{ f: 0, v: -10 }, { f: 4, v: 4 }, { f: 10, v: 16, ease: "sine" }, { f: 16, v: 2 }, { f: 24, v: -10 }],
    "R.anklePitch": [{ f: 0, v: 16 }, { f: 6, v: 2 }, { f: 12, v: -10, ease: "sine" }, { f: 18, v: 4 }, { f: 24, v: 16 }],
    "L.shoulderPitch": [{ f: 0, v: -42 }, { f: 12, v: 46, ease: "sine" }, { f: 24, v: -42, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 46 }, { f: 12, v: -42, ease: "sine" }, { f: 24, v: 46, ease: "sine" }],
    "L.elbowPitch": [{ f: 0, v: 10 }, { f: 12, v: 40, ease: "sine" }, { f: 24, v: 10, ease: "sine" }],
    "R.elbowPitch": [{ f: 0, v: 40 }, { f: 12, v: 10, ease: "sine" }, { f: 24, v: 40, ease: "sine" }],
    "L.shoulderRoll": [{ f: 0, v: 7 }],
    "R.shoulderRoll": [{ f: 0, v: 7 }],
    "L.hipRoll": [{ f: 0, v: -3 }, { f: 6, v: -5 }, { f: 12, v: -3 }, { f: 18, v: 1 }, { f: 24, v: -3 }],
    "R.hipRoll": [{ f: 0, v: 3 }, { f: 6, v: -1 }, { f: 12, v: 3 }, { f: 18, v: 5 }, { f: 24, v: 3 }],
    chestYaw: [{ f: 0, v: 8 }, { f: 12, v: -8, ease: "sine" }, { f: 24, v: 8, ease: "sine" }],
    torsoPitch: [{ f: 0, v: 5 }],
    rootY: [{ f: 0, v: 0.0 }, { f: 6, v: 0.14, ease: "sine" }, { f: 12, v: 0.0, ease: "sine" }, { f: 18, v: 0.14, ease: "sine" }, { f: 24, v: 0.0, ease: "sine" }],
    headPitch: [{ f: 0, v: -2 }],
  },
});
clips.add("runPro", {
  loop: true, period: 16,
  tracks: {
    "L.hipPitch": [{ f: 0, v: 44 }, { f: 4, v: 10, ease: "sine" }, { f: 8, v: -30, ease: "sine" }, { f: 12, v: 6, ease: "sine" }, { f: 16, v: 44, ease: "sine" }],
    "R.hipPitch": [{ f: 0, v: -30 }, { f: 4, v: 6, ease: "sine" }, { f: 8, v: 44, ease: "sine" }, { f: 12, v: 10, ease: "sine" }, { f: 16, v: -30, ease: "sine" }],
    "L.kneePitch": [{ f: 0, v: 20 }, { f: 3, v: 12 }, { f: 7, v: 70, ease: "sine" }, { f: 10, v: 95, ease: "sine" }, { f: 13, v: 40, ease: "sine" }, { f: 16, v: 20 }],
    "R.kneePitch": [{ f: 0, v: 95 }, { f: 3, v: 40, ease: "sine" }, { f: 6, v: 20, ease: "sine" }, { f: 9, v: 12 }, { f: 13, v: 70, ease: "sine" }, { f: 16, v: 95 }],
    "L.anklePitch": [{ f: 0, v: -14 }, { f: 4, v: 10 }, { f: 9, v: 20 }, { f: 16, v: -14 }],
    "R.anklePitch": [{ f: 0, v: 20 }, { f: 6, v: -14 }, { f: 10, v: 10 }, { f: 16, v: 20 }],
    "L.shoulderPitch": [{ f: 0, v: -34 }, { f: 8, v: 46, ease: "sine" }, { f: 16, v: -34, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: 46 }, { f: 8, v: -34, ease: "sine" }, { f: 16, v: 46, ease: "sine" }],
    "L.elbowPitch": [{ f: 0, v: 70 }, { f: 8, v: 84, ease: "sine" }, { f: 16, v: 70, ease: "sine" }],
    "R.elbowPitch": [{ f: 0, v: 84 }, { f: 8, v: 70, ease: "sine" }, { f: 16, v: 84, ease: "sine" }],
    torsoPitch: [{ f: 0, v: 12 }],
    chestYaw: [{ f: 0, v: 9 }, { f: 8, v: -9, ease: "sine" }, { f: 16, v: 9, ease: "sine" }],
    headPitch: [{ f: 0, v: -8 }],
    rootY: [{ f: 0, v: 0.02 }, { f: 4, v: 0.22, ease: "sine" }, { f: 8, v: 0.02, ease: "sine" }, { f: 12, v: 0.22, ease: "sine" }, { f: 16, v: 0.02, ease: "sine" }],
  },
});
clips.add("idlePro", {
  loop: true, period: 96,
  tracks: {
    chestPitch: [{ f: 0, v: 0 }, { f: 24, v: -1.6, ease: "sine" }, { f: 48, v: 0, ease: "sine" }, { f: 72, v: 1.2, ease: "sine" }, { f: 96, v: 0, ease: "sine" }],
    torsoRoll: [{ f: 0, v: 0 }, { f: 30, v: 1.1, ease: "sine" }, { f: 60, v: 0, ease: "sine" }, { f: 90, v: -1.1, ease: "sine" }, { f: 96, v: 0 }],
    rootY: [{ f: 0, v: 0 }, { f: 24, v: 0.035, ease: "sine" }, { f: 48, v: 0, ease: "sine" }, { f: 72, v: 0.03, ease: "sine" }, { f: 96, v: 0, ease: "sine" }],
    "L.shoulderPitch": [{ f: 0, v: 2 }, { f: 48, v: -2, ease: "sine" }, { f: 96, v: 2, ease: "sine" }],
    "R.shoulderPitch": [{ f: 0, v: -2 }, { f: 48, v: 2, ease: "sine" }, { f: 96, v: -2, ease: "sine" }],
    "L.elbowPitch": [{ f: 0, v: 8 }],
    "R.elbowPitch": [{ f: 0, v: 8 }],
    headYaw: [{ f: 0, v: 0 }, { f: 30, v: 3, ease: "sine" }, { f: 66, v: -3, ease: "sine" }, { f: 96, v: 0, ease: "sine" }],
  },
});
clips.add("lookAroundPro", {
  tracks: {
    headYaw: [{ f: 0, v: 0 }, { f: 10, v: -26, ease: "smooth" }, { f: 24, v: -30 }, { f: 36, v: 22, ease: "smooth" }, { f: 50, v: 26 }, { f: 64, v: 0, ease: "smooth" }],
    headPitch: [{ f: 0, v: 0 }, { f: 12, v: -4 }, { f: 30, v: 3 }, { f: 46, v: -6 }, { f: 64, v: 0 }],
    neckYaw: [{ f: 0, v: 0 }, { f: 10, v: -10, ease: "smooth" }, { f: 36, v: 9, ease: "smooth" }, { f: 64, v: 0, ease: "smooth" }],
    chestYaw: [{ f: 0, v: 0 }, { f: 10, v: -6, ease: "smooth" }, { f: 36, v: 5, ease: "smooth" }, { f: 64, v: 0, ease: "smooth" }],
  },
});
clips.add("talkPro", {
  loop: true, period: 40,
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 18 }, { f: 10, v: 34, ease: "sine" }, { f: 20, v: 22, ease: "sine" }, { f: 30, v: 30, ease: "sine" }, { f: 40, v: 18, ease: "sine" }],
    "R.elbowPitch": [{ f: 0, v: 34 }, { f: 10, v: 52, ease: "sine" }, { f: 20, v: 38, ease: "sine" }, { f: 30, v: 48, ease: "sine" }, { f: 40, v: 34, ease: "sine" }],
    "L.shoulderPitch": [{ f: 0, v: 6 }, { f: 20, v: 14, ease: "sine" }, { f: 40, v: 6, ease: "sine" }],
    "L.elbowPitch": [{ f: 0, v: 14 }],
    chestYaw: [{ f: 0, v: 2 }, { f: 20, v: -2, ease: "sine" }, { f: 40, v: 2, ease: "sine" }],
    headPitch: [{ f: 0, v: 0 }, { f: 14, v: 2, ease: "sine" }, { f: 28, v: -1, ease: "sine" }, { f: 40, v: 0, ease: "sine" }],
  },
});
clips.add("pickUpPro", {
  tracks: {
    // a squat, not a bow: with a head this big a deep bow turns into a brown dome on camera
    // squat upright with the head up: a head this big hides the whole grab if he leans over it
    torsoPitch: [{ f: 0, v: 0 }, { f: 12, v: 11, ease: "smooth" }, { f: 22, v: 13 }, { f: 34, v: 0, ease: "smooth" }],
    "R.shoulderPitch": [{ f: 0, v: 0 }, { f: 12, v: 52, ease: "smooth" }, { f: 20, v: 50 }, { f: 26, v: 58, ease: "snap" }, { f: 34, v: 66, ease: "smooth" }],
    "R.elbowPitch": [{ f: 0, v: 10 }, { f: 12, v: 16 }, { f: 22, v: 18 }, { f: 26, v: 22, ease: "snap" }, { f: 34, v: 24 }],
    "L.hipPitch": [{ f: 0, v: 0 }, { f: 12, v: 34, ease: "smooth" }, { f: 22, v: 37 }, { f: 34, v: 0, ease: "smooth" }],
    "R.hipPitch": [{ f: 0, v: 0 }, { f: 12, v: 31, ease: "smooth" }, { f: 22, v: 34 }, { f: 34, v: 0, ease: "smooth" }],
    "L.kneePitch": [{ f: 0, v: 4 }, { f: 12, v: 60, ease: "smooth" }, { f: 22, v: 64 }, { f: 34, v: 4 }],
    "R.kneePitch": [{ f: 0, v: 4 }, { f: 12, v: 55, ease: "smooth" }, { f: 22, v: 58 }, { f: 34, v: 4 }],
    rootY: [{ f: 0, v: 0 }, { f: 14, v: -0.92, ease: "smooth" }, { f: 24, v: -0.98 }, { f: 34, v: 0, ease: "smooth" }],
    headPitch: [{ f: 0, v: 0 }, { f: 12, v: 5 }, { f: 22, v: 4 }, { f: 34, v: 0 }],
    // the fist closes on what it grabbed, then stays shut as he stands up
    "R.grip": [{ f: 0, v: 0 }, { f: 22, v: 0 }, { f: 27, v: 1, ease: "snap" }, { f: 34, v: 1 }],
  },
});

// the picked stone stays up where the camera can read it, and keeps a little life while he reacts
clips.add("holdStoneUp", {
  tracks: {
    "R.shoulderPitch": [{ f: 0, v: 58 }, { f: 8, v: 64, ease: "smooth" }, { f: 30, v: 60, ease: "sine" }, { f: 48, v: 63, ease: "sine" }],
    "R.elbowPitch": [{ f: 0, v: 34 }, { f: 8, v: 40, ease: "smooth" }, { f: 30, v: 34, ease: "sine" }, { f: 48, v: 37, ease: "sine" }],
    "R.grip": [{ f: 0, v: 1 }],
  },
});

// braced for the water: the body recoils and the head comes back, but the arms stay out front holding the stone.
// (arms raised in front of the face put the hands inside a head this size, so the reaction is in the torso.)
clips.add("braceBack", {
  tracks: {
    torsoPitch: [{ f: 0, v: -11 }, { f: 12, v: -7, ease: "sine" }, { f: 30, v: -9, ease: "sine" }],
    headPitch: [{ f: 0, v: 13 }, { f: 12, v: 8, ease: "sine" }, { f: 30, v: 10, ease: "sine" }],
    "L.shoulderRoll": [{ f: 0, v: 26 }, { f: 12, v: 20, ease: "sine" }],
    "L.shoulderPitch": [{ f: 0, v: 34 }, { f: 12, v: 28, ease: "sine" }],
    "L.elbowPitch": [{ f: 0, v: 54 }, { f: 12, v: 46, ease: "sine" }],
  },
});
