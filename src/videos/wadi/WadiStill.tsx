// One still of the reference character, drawn with the skill's Pen API as a lit card, standing in OUR wadi set,
// through the skill's post chain (ink -> lens -> bloom + neutral tone map -> grade), lit by the skill's own golden
// preset with the sun frozen relative to the shot camera, under the skill's five-stop sky with fog = horizon colour.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, NOINK, noInkFallback } from "./ink";
import { LensBlur } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH } from "./grade";
import { Actor, Pool } from "./cast";
import { WADIMAN, bodyFront } from "./toon";
import { LIGHTS, LOOK } from "./lights";
import { untone } from "./shade";
import { buildWadi, type WadiParams } from "../../engine/sets/wadi";

const HERE: [number, number, number] = [-2.6, 0, 26.0];
const CAM: [number, number, number] = [-8.0, 5.6, 48.0];
const LOOK_AT: [number, number, number] = [-2.6, 4.4, 26.0];
const BODY_H = 9.0; // the wadi set is built around a ~9-stud figure; the card is 2.16 m tall at scale 1
const CARD_SCALE = BODY_H / 2.16;

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

/** soft radial blob texture for the contact shadow */
const blobTex = () => {
  const S = 128, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, "rgba(0,0,0,0.55)");
  grd.addColorStop(0.55, "rgba(0,0,0,0.28)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
};

const Inner: React.FC = () => {
  const { scene, camera } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const fx = useMemo(() => {
    // camera first: the sun is placed relative to the shot camera
    const focus = new THREE.Vector3(...LOOK_AT);
    cam.fov = 40;
    cam.position.set(...CAM);
    cam.lookAt(...LOOK_AT);
    cam.updateProjectionMatrix();
    cam.layers.enable(NOINK);

    // ---- our wadi set, adopted into a group so the skill's post chain owns the scene ----
    const root = new THREE.Group();
    const tmp = new THREE.Scene();
    buildWadi(tmp, { seed: 7, width: 17, dam: true, beacon: true, scatter: 1, textured: true, density: 2 } as WadiParams);
    for (const c of [...tmp.children]) root.add(c);
    scene.add(root);

    // ---- the skill's golden preset: sun frozen relative to the camera ----
    const L = LIGHTS.golden, K = LOOK.golden;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const sunDir = fwd.clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(L.az))
      .multiplyScalar(Math.cos(THREE.MathUtils.degToRad(L.el)));
    sunDir.y = Math.sin(THREE.MathUtils.degToRad(L.el));
    sunDir.normalize();

    scene.add(new THREE.HemisphereLight(L.sky, L.ground, L.hemiI));
    const key = new THREE.DirectionalLight(L.sunCol, L.sunI);
    key.position.copy(focus).addScaledVector(sunDir, 220);
    key.target.position.copy(focus);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const Rr = 30;
    Object.assign(key.shadow.camera, { left: -Rr, right: Rr, top: Rr, bottom: -Rr, near: 20, far: 480 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = L.bias;
    key.shadow.normalBias = L.normalBias * (Rr / 12);
    scene.add(key, key.target);

    // ---- the skill's sky shader, colours tone-map-inverted as world.ts does, and fog = horizon colour ----
    const skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    const su = skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const elv = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(elv[1], elv[2], elv[3], elv[4]);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), skyMat);
    sky.renderOrder = -1;
    sky.frustumCulled = false;
    sky.layers.set(NOINK);
    scene.add(sky);
    scene.fog = new THREE.Fog(new THREE.Color(K.sky.c[0]), L.fogNear, L.fogFar);
    scene.background = null;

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

    // ---- contact shadow: a tight blob under the soles plus a tail in the sun direction (golden, el 7) ----
    const tex = blobTex();
    const blobMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(...L.blob) });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.position.set(HERE[0], 0.03, HERE[2]);
    blob.scale.set(2.4, 1.5, 1);
    blob.renderOrder = 0.5;
    blob.layers.set(NOINK);
    scene.add(blob);
    const tailLen = BODY_H / Math.tan(THREE.MathUtils.degToRad(Math.max(4, L.el))) * 0.55;
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blobMat.clone());
    tail.rotation.x = -Math.PI / 2;
    tail.rotation.z = Math.atan2(sunDir.x, sunDir.z);
    tail.position.set(HERE[0] - sunDir.x * tailLen * 0.45, 0.028, HERE[2] - sunDir.z * tailLen * 0.45);
    tail.scale.set(1.7, tailLen, 1);
    tail.renderOrder = 0.4;
    tail.layers.set(NOINK);
    scene.add(tail);

    const ink = new InkPass(scene, cam);
    const lens = new LensBlur({ maxCoC: 24, nearScale: 1.2 });
    lens.cInf = 10;
    lens.focus = cam.position.distanceTo(focus);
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
  <AbsoluteFill style={{ background: "#ffd08a" }}>
    <ThreeCanvas
      width={1080} height={1920} shadows
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}
    >
      <Inner />
    </ThreeCanvas>
  </AbsoluteFill>
);
