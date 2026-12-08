// One still of the reference character, drawn with the skill's Pen API as a lit card, standing in OUR wadi set,
// through the skill's post chain (ink -> lens -> bloom + neutral tone map -> grade).
// This is the first look check for the new direction: flat ink character, photographic set, ink pass on the world.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH } from "./grade";
import { Actor, Pool } from "./cast";
import { WADIMAN, bodyFront } from "./toon";
import { buildWadi, type WadiParams } from "../../engine/sets/wadi";

const HERE: [number, number, number] = [-2.6, 0, 26.0];
const BODY_H = 9.0; // the wadi set is built around a ~9-stud figure; the card is 2.16 m tall at scale 1
const CARD_SCALE = BODY_H / 2.16;

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const Inner: React.FC = () => {
  const { scene, camera } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const fx = useMemo(() => {
    // ---- our wadi set, adopted into a group so the skill's post chain owns the scene ----
    const root = new THREE.Group();
    const tmp = new THREE.Scene();
    buildWadi(tmp, { seed: 7, width: 17, dam: true, beacon: true, scatter: 1, textured: true, density: 2 } as WadiParams);
    for (const c of [...tmp.children]) root.add(c);
    scene.add(root);

    // ---- WADI_GOLD light rig, the numbers our shots already use ----
    const focus = new THREE.Vector3(...HERE).setY(4);
    scene.add(new THREE.HemisphereLight("#ffd7a4", "#a8794f", 1.9));
    const key = new THREE.DirectionalLight("#ffd9a6", 5.4);
    key.position.copy(focus).addScaledVector(new THREE.Vector3(-0.58, 0.6, 0.56).normalize(), 60);
    key.target.position.copy(focus);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 220 });
    key.shadow.bias = -0.0005;
    scene.add(key, key.target);

    // ---- the character: one Pen card, lit by the scene ----
    const pool = new Pool();
    const req = pool.req("wadiman", 600, 1000, 1, (p) => bodyFront(p, WADIMAN, { mode: "stand", expr: "neutral", seed: 3, light: 200 }));
    pool.flush();
    const actor = new Actor(root);
    actor.r = req;
    actor.bind();
    actor.mesh.visible = true;
    actor.mesh.position.set(...HERE);
    actor.mesh.scale.setScalar(CARD_SCALE);
    actor.mesh.rotation.y = 0;

    cam.fov = 40;
    cam.position.set(-8.0, 5.6, 48.0);
    cam.lookAt(HERE[0], 4.4, HERE[2]);
    cam.updateProjectionMatrix();

    const ink = new InkPass(scene, cam);
    const lens = new LensBlur({ maxCoC: 24, nearScale: 1.2 });
    lens.cInf = 10;
    lens.focus = cam.position.distanceTo(new THREE.Vector3(HERE[0], 4.4, HERE[2]));
    noInkFallback(root);
    return { root, ink, lens, bloom: makeBloom(), tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), grade: new GradeEffect(GRADES.golden, GRADE_STRENGTH.golden) };
  }, [scene, cam]);

  const post = useMemo(() => {
    const kids: React.ReactElement[] = [
      <primitive key="ink" object={fx.ink} dispose={null} />,
      <primitive key="pre" object={fx.lens.pre} dispose={null} />,
      <primitive key="main" object={fx.lens.main} dispose={null} />,
      <primitive key="bloom" object={fx.bloom} dispose={null} />,
      <primitive key="tone" object={fx.tone} dispose={null} />,
      <primitive key="grade" object={fx.grade} dispose={null} />,
    ];
    return <EffectComposer multisampling={4}>{kids}</EffectComposer>;
  }, [fx]);

  return (
    <>
      <primitive object={fx.root} dispose={null} />
      {post}
    </>
  );
};

export const WadiStill: React.FC = () => (
  <AbsoluteFill style={{ background: "#e9c9a1" }}>
    <ThreeCanvas
      width={1080} height={1920} shadows
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}
    >
      <Inner />
    </ThreeCanvas>
  </AbsoluteFill>
);
