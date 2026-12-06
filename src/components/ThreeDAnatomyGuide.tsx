import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Camera, RotateCcw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface ThreeDAnatomyGuideProps {
  onCaptureReferenceBlob: (blob: Blob) => void;
  onToast: (msg: string) => void;
}

export interface Pose3DState {
  headYaw: number;
  headPitch: number;
  torsoBend: number;
  lShoulderRaise: number;
  rShoulderRaise: number;
  lElbowBend: number;
  rElbowBend: number;
  lHipLift: number;
  rHipLift: number;
  lKneeBend: number;
  rKneeBend: number;
}

const POSE_PRESETS_3D: { id: string; labelSw: string; labelEn: string; pose: Pose3DState }[] = [
  {
    id: 'stand',
    labelSw: 'Simama',
    labelEn: 'Stand',
    pose: {
      headYaw: 0,
      headPitch: 0,
      torsoBend: 0,
      lShoulderRaise: 12,
      rShoulderRaise: 12,
      lElbowBend: 18,
      rElbowBend: 18,
      lHipLift: 0,
      rHipLift: 0,
      lKneeBend: 4,
      rKneeBend: 4,
    },
  },
  {
    id: 'wave',
    labelSw: 'Punga Mkono',
    labelEn: 'Wave',
    pose: {
      headYaw: 12,
      headPitch: -6,
      torsoBend: -4,
      lShoulderRaise: 15,
      rShoulderRaise: 142,
      lElbowBend: 24,
      rElbowBend: 42,
      lHipLift: 4,
      rHipLift: -4,
      lKneeBend: 8,
      rKneeBend: 6,
    },
  },
  {
    id: 'run',
    labelSw: 'Kimbia',
    labelEn: 'Run',
    pose: {
      headYaw: 0,
      headPitch: 8,
      torsoBend: 18,
      lShoulderRaise: -38,
      rShoulderRaise: 58,
      lElbowBend: 82,
      rElbowBend: 78,
      lHipLift: 58,
      rHipLift: -32,
      lKneeBend: 74,
      rKneeBend: 48,
    },
  },
  {
    id: 'jump',
    labelSw: 'Ruka Juu',
    labelEn: 'Action Jump',
    pose: {
      headYaw: -8,
      headPitch: -12,
      torsoBend: 10,
      lShoulderRaise: 125,
      rShoulderRaise: 118,
      lElbowBend: 35,
      rElbowBend: 30,
      lHipLift: 74,
      rHipLift: 28,
      lKneeBend: 92,
      rKneeBend: 55,
    },
  },
  {
    id: 'sit',
    labelSw: 'Kaa Chini',
    labelEn: 'Sit',
    pose: {
      headYaw: 6,
      headPitch: 4,
      torsoBend: -8,
      lShoulderRaise: 22,
      rShoulderRaise: 22,
      lElbowBend: 62,
      rElbowBend: 62,
      lHipLift: 85,
      rHipLift: 85,
      lKneeBend: 88,
      rKneeBend: 88,
    },
  },
];

export const ThreeDAnatomyGuide: React.FC<ThreeDAnatomyGuideProps> = ({
  onCaptureReferenceBlob,
  onToast,
}) => {
  const { tr } = useLanguage();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [pose, setPose] = useState<Pose3DState>(POSE_PRESETS_3D[0].pose);
  const [capturing, setCapturing] = useState(false);

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    requestRender: () => void;
    bones: {
      pelvisGroup: THREE.Group;
      torsoGroup: THREE.Group;
      headGroup: THREE.Group;
      lShoulderPivot: THREE.Group;
      lElbowPivot: THREE.Group;
      rShoulderPivot: THREE.Group;
      rElbowPivot: THREE.Group;
      lHipPivot: THREE.Group;
      lKneePivot: THREE.Group;
      rHipPivot: THREE.Group;
      rKneePivot: THREE.Group;
    };
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(260, container.clientWidth || 340);
    const height = Math.max(240, container.clientHeight || 290);

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    const dbg = probeGl ? probeGl.getExtension('WEBGL_debug_renderer_info') : null;
    const glRendererName =
      probeGl && dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer/i.test(glRendererName);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E2E8F0');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.65;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 40);
    camera.position.set(0, 1.45, 3.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.02, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.update();

    // Three-point warm/cool studio illumination
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.5);
    keyLight.position.set(2.4, 4.2, 3.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0004;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.1);
    rimLight.position.set(-2.5, 2.6, -2.8);
    scene.add(rimLight);

    // Subtle ground stage disc + grid lines so artist reads floor contact & perspective
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floorDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.04, 40), floorMat);
    floorDisc.position.y = -0.02;
    floorDisc.receiveShadow = !isSoftwareGl;
    scene.add(floorDisc);

    const grid = new THREE.GridHelper(3.4, 10, 0x94a3b8, 0xcbd5e1);
    grid.position.y = 0.002;
    scene.add(grid);

    // Clay / Artist Mannequin Materials
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xe6be9a,
      roughness: 0.62,
      metalness: 0.04,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.35,
      metalness: 0.15,
    });
    const guideLineMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.1,
    });

    const disposables: (THREE.BufferGeometry | THREE.Material)[] = [
      floorMat,
      woodMat,
      jointMat,
      guideLineMat,
    ];
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };

    const makeSphere = (r: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(regGeo(new THREE.SphereGeometry(r, 18, 14)), mat);
      m.castShadow = !isSoftwareGl;
      return m;
    };

    const makeLimbCapsule = (radius: number, len: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(regGeo(new THREE.CapsuleGeometry(radius, len, 8, 14)), mat);
      m.castShadow = !isSoftwareGl;
      return m;
    };

    // Hierarchical Articulated Mannequin Skeleton anchored near Pelvis (y ~ 0.98)
    const mannequinRoot = new THREE.Group();
    scene.add(mannequinRoot);

    const pelvisGroup = new THREE.Group();
    pelvisGroup.position.set(0, 0.98, 0);
    mannequinRoot.add(pelvisGroup);

    const pelvisMesh = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.145, 0.135, 0.16, 18)), woodMat);
    pelvisMesh.castShadow = !isSoftwareGl;
    pelvisGroup.add(pelvisMesh);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.09, 0);
    pelvisGroup.add(torsoGroup);

    const abdomen = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.165, 0.125, 0.24, 18)), woodMat);
    abdomen.position.y = 0.14;
    abdomen.castShadow = !isSoftwareGl;
    torsoGroup.add(abdomen);

    const chest = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.195, 0.16, 0.24, 18)), woodMat);
    chest.position.y = 0.36;
    chest.scale.set(1.12, 1, 0.72);
    chest.castShadow = !isSoftwareGl;
    torsoGroup.add(chest);

    // Center Spine vertical line on front chest for clear rotation cue
    const chestLine = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.014, 0.26, 0.02)), guideLineMat);
    chestLine.position.set(0, 0.35, 0.145);
    torsoGroup.add(chestLine);

    // Neck + Head Group with Loomi-style Center Face Crosshair & Nose Block
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.54, 0);
    torsoGroup.add(headGroup);

    const neck = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.055, 0.062, 0.11, 14)), woodMat);
    neck.position.y = 0.04;
    headGroup.add(neck);

    const skull = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.145, 20, 16)), woodMat);
    skull.position.y = 0.21;
    skull.scale.set(0.92, 1.15, 0.96);
    skull.castShadow = !isSoftwareGl;
    headGroup.add(skull);

    // Eye brow ridge & nose direction block so artist always sees exact head orientation
    const nose = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.024, 0.065, 10)), guideLineMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.2, 0.155);
    headGroup.add(nose);

    const browBand = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.22, 0.014, 0.03)), guideLineMat);
    browBand.position.set(0, 0.23, 0.13);
    headGroup.add(browBand);

    // Arms (L/R Shoulder -> Upper Arm -> Elbow -> Forearm -> Palm)
    const buildArm = (side: -1 | 1) => {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(side * 0.245, 0.44, 0);
      torsoGroup.add(shoulderPivot);

      shoulderPivot.add(makeSphere(0.054, jointMat));

      const upperArm = makeLimbCapsule(0.044, 0.22, woodMat);
      upperArm.position.y = -0.15;
      shoulderPivot.add(upperArm);

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -0.3, 0);
      shoulderPivot.add(elbowPivot);

      elbowPivot.add(makeSphere(0.044, jointMat));

      const forearm = makeLimbCapsule(0.036, 0.2, woodMat);
      forearm.position.y = -0.13;
      elbowPivot.add(forearm);

      const wristSphere = makeSphere(0.034, jointMat);
      wristSphere.position.y = -0.26;
      elbowPivot.add(wristSphere);

      const handBox = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.068, 0.095, 0.032)), woodMat);
      handBox.position.y = -0.32;
      handBox.castShadow = !isSoftwareGl;
      elbowPivot.add(handBox);

      return { shoulderPivot, elbowPivot };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // Legs (L/R Hip -> Thigh -> Knee -> Shin -> Foot)
    const buildLeg = (side: -1 | 1) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.105, -0.06, 0);
      pelvisGroup.add(hipPivot);

      hipPivot.add(makeSphere(0.058, jointMat));

      const thigh = makeLimbCapsule(0.058, 0.3, woodMat);
      thigh.position.y = -0.21;
      hipPivot.add(thigh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.43, 0);
      hipPivot.add(kneePivot);

      kneePivot.add(makeSphere(0.048, jointMat));

      const shin = makeLimbCapsule(0.044, 0.3, woodMat);
      shin.position.y = -0.21;
      kneePivot.add(shin);

      const foot = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.095, 0.065, 0.2)), woodMat);
      foot.position.set(0, -0.44, 0.045);
      foot.castShadow = !isSoftwareGl;
      kneePivot.add(foot);

      return { hipPivot, kneePivot };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    let renderQueued = false;
    let disposed = false;
    const renderScene = () => {
      renderQueued = false;
      if (disposed) return;
      if (controls.enableDamping) controls.update();
      renderer.render(scene, camera);
    };
    const requestRender = () => {
      if (disposed || renderQueued) return;
      renderQueued = true;
      requestAnimationFrame(renderScene);
    };

    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('change', onControlChange);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.round(entry.contentRect.width));
        const h = Math.max(220, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    ro.observe(container);

    sceneRefs.current = {
      renderer,
      scene,
      camera,
      controls,
      requestRender,
      bones: {
        pelvisGroup,
        torsoGroup,
        headGroup,
        lShoulderPivot: leftArm.shoulderPivot,
        lElbowPivot: leftArm.elbowPivot,
        rShoulderPivot: rightArm.shoulderPivot,
        rElbowPivot: rightArm.elbowPivot,
        lHipPivot: leftLeg.hipPivot,
        lKneePivot: leftLeg.kneePivot,
        rHipPivot: rightLeg.hipPivot,
        rKneePivot: rightLeg.kneePivot,
      },
    };

    requestRender();

    return () => {
      disposed = true;
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      container.innerHTML = '';
      sceneRefs.current = null;
    };
  }, []);

  // Apply Pose3DState sliders to hierarchical Three.js bones
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { bones, requestRender } = refs;
    const deg = (d: number) => (d * Math.PI) / 180;

    bones.torsoGroup.rotation.x = deg(pose.torsoBend);
    bones.headGroup.rotation.y = deg(pose.headYaw);
    bones.headGroup.rotation.x = deg(pose.headPitch);

    bones.lShoulderPivot.rotation.z = deg(-10 - pose.lShoulderRaise * 0.72);
    bones.lShoulderPivot.rotation.x = deg(-pose.lShoulderRaise * 0.45);
    bones.lElbowPivot.rotation.x = deg(-pose.lElbowBend);

    bones.rShoulderPivot.rotation.z = deg(10 + pose.rShoulderRaise * 0.72);
    bones.rShoulderPivot.rotation.x = deg(-pose.rShoulderRaise * 0.45);
    bones.rElbowPivot.rotation.x = deg(-pose.rElbowBend);

    bones.lHipPivot.rotation.x = deg(-pose.lHipLift);
    bones.lKneePivot.rotation.x = deg(pose.lKneeBend);

    bones.rHipPivot.rotation.x = deg(-pose.rHipLift);
    bones.rKneePivot.rotation.x = deg(pose.rKneeBend);

    // Lower pelvis nicely when sitting/jumping so feet sit cleanly on floor
    const hipRad = deg(Math.max(pose.lHipLift, pose.rHipLift));
    bones.pelvisGroup.position.y = Math.max(0.56, 0.98 - Math.sin(hipRad) * 0.34);

    requestRender();
  }, [pose]);

  const snapCameraAngle = useCallback((view: 'front' | 'side' | 'back' | 'top34') => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { camera, controls, requestRender } = refs;
    controls.target.set(0, 1.0, 0);
    if (view === 'front') camera.position.set(0, 1.4, 3.85);
    else if (view === 'side') camera.position.set(3.85, 1.38, 0.15);
    else if (view === 'back') camera.position.set(0, 1.4, -3.85);
    else camera.position.set(2.4, 2.35, 2.8);
    controls.update();
    requestRender();
  }, []);

  const handleCapturePoseTo2D = () => {
    const refs = sceneRefs.current;
    if (!refs || capturing) return;
    setCapturing(true);
    try {
      refs.renderer.render(refs.scene, refs.camera);
      refs.renderer.domElement.toBlob(
        (blob) => {
          setCapturing(false);
          if (!blob) {
            onToast(tr('Imeshindwa kunasa mkao wa 3D.', 'Failed to capture 3D pose.'));
            return;
          }
          onCaptureReferenceBlob(blob);
        },
        'image/png',
        1
      );
    } catch {
      setCapturing(false);
      onToast(tr('Imeshindwa kunasa mkao wa 3D.', 'Failed to capture 3D pose.'));
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-extrabold text-slate-900">
            {tr('Mwongozo wa Mwili 3D (Zungusha 360°)', '3D Anatomy Guide (360° Rotate)')}
          </h4>
          <p className="text-[11px] text-slate-600">
            {tr(
              'Zungusha kwa kidole/kipanya, badili mkao, kisha tuma kwenye karatasi ya 2D ufuatizie.',
              'Drag to orbit 360°, pose limbs, then project below your 2D canvas to trace.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setPose(POSE_PRESETS_3D[0].pose);
            snapCameraAngle('front');
          }}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{tr('Weka Sawa', 'Reset')}</span>
        </button>
      </div>

      {/* Isolated WebGL Viewport Canvas (Zero backdrop-blur overlays above canvas) */}
      <div
        ref={mountRef}
        className="h-[270px] w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-200 touch-none"
      />

      {/* Camera View Buttons */}
      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { id: 'front', label: tr('Mbele', 'Front') },
            { id: 'side', label: tr('Pembeni', 'Side') },
            { id: 'back', label: tr('Nyuma', 'Back') },
            { id: 'top34', label: tr('3/4 Juu', '3/4 Top') },
          ] as const
        ).map((cam) => (
          <button
            key={cam.id}
            type="button"
            onClick={() => snapCameraAngle(cam.id)}
            className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
          >
            {cam.label}
          </button>
        ))}
      </div>

      {/* Pose Presets */}
      <div className="flex flex-wrap gap-1.5">
        {POSE_PRESETS_3D.map((pr) => (
          <button
            key={pr.id}
            type="button"
            onClick={() => setPose(pr.pose)}
            className="min-h-[34px] rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
          >
            {tr(pr.labelSw, pr.labelEn)}
          </button>
        ))}
      </div>

      {/* Individual Limb & Head Joint Controls */}
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px]">
        <label className="font-semibold text-slate-700">
          {tr('Geuza Kichwa', 'Head Turn')} ({pose.headYaw}°)
          <input
            type="range"
            min={-65}
            max={65}
            value={pose.headYaw}
            onChange={(e) => setPose((p) => ({ ...p, headYaw: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Inamisha Kiuno', 'Torso Bend')} ({pose.torsoBend}°)
          <input
            type="range"
            min={-30}
            max={55}
            value={pose.torsoBend}
            onChange={(e) => setPose((p) => ({ ...p, torsoBend: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Bega Kushoto', 'L Shoulder')} ({pose.lShoulderRaise}°)
          <input
            type="range"
            min={-55}
            max={155}
            value={pose.lShoulderRaise}
            onChange={(e) => setPose((p) => ({ ...p, lShoulderRaise: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Bega Kulia', 'R Shoulder')} ({pose.rShoulderRaise}°)
          <input
            type="range"
            min={-55}
            max={155}
            value={pose.rShoulderRaise}
            onChange={(e) => setPose((p) => ({ ...p, rShoulderRaise: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Kiwiko Kushoto', 'L Elbow')} ({pose.lElbowBend}°)
          <input
            type="range"
            min={0}
            max={135}
            value={pose.lElbowBend}
            onChange={(e) => setPose((p) => ({ ...p, lElbowBend: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Kiwiko Kulia', 'R Elbow')} ({pose.rElbowBend}°)
          <input
            type="range"
            min={0}
            max={135}
            value={pose.rElbowBend}
            onChange={(e) => setPose((p) => ({ ...p, rElbowBend: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Goti Kushoto', 'L Knee')} ({pose.lKneeBend}°)
          <input
            type="range"
            min={0}
            max={125}
            value={pose.lKneeBend}
            onChange={(e) => setPose((p) => ({ ...p, lKneeBend: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
        <label className="font-semibold text-slate-700">
          {tr('Goti Kulia', 'R Knee')} ({pose.rKneeBend}°)
          <input
            type="range"
            min={0}
            max={125}
            value={pose.rKneeBend}
            onChange={(e) => setPose((p) => ({ ...p, rKneeBend: Number(e.target.value) }))}
            className="mt-0.5 w-full accent-[#0E2640]"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={capturing}
        onClick={handleCapturePoseTo2D}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0E2640] px-4 text-xs font-extrabold text-white hover:bg-[#163A5F] disabled:opacity-60"
      >
        <Camera className="h-4 w-4 text-amber-300" />
        <span>
          {capturing
            ? tr('Inanasa Mkao...', 'Capturing Pose...')
            : tr('Tuma Mkao huu Kama Rejea 2D (Fuatizia)', 'Send 3D Pose to 2D Canvas (Trace)')}
        </span>
      </button>
    </div>
  );
};
