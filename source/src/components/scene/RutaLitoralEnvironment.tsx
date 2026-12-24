import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Sky, Stars } from "@react-three/drei";
import * as THREE from "three";
import { getPerformanceProfile } from "@/utils/device";

interface RutaLitoralEnvironmentProps {
  isDriving: boolean;
  timeOfDay: "day" | "night";
}

const ROAD_LENGTH = 420;
const LOOP_HALF = 190;
const LOOP_SPAN = LOOP_HALF * 2;
const ROAD_CENTER_X = -1.95; // Right-hand lane centered at X=0 (directly under Crucero Black!)
const ROAD_WIDTH = 9.4;
const CRUISE_SPEED = 20; // ~72 km/h comfortable scenic cruising speed (m/s)

// Guardrail X coordinates (right guardrail at X=+3.75 leaves plenty of clear room for boarding at X=3.2!)
const GUARDRAIL_RIGHT_X = 3.75;
const GUARDRAIL_LEFT_X = -7.65;

// Deterministic PRNG so landscape layout is 100% consistent across renders/reloads
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth rolling Misiones / Litoral hill height outside the highway corridor */
function getTerrainHeight(x: number, z: number): number {
  const distFromEdge = x > 0 ? Math.max(0, x - 4.8) : Math.max(0, -8.7 - x);
  if (distFromEdge <= 0) return -0.04;
  const ramp = Math.min(1, distFromEdge / 18);
  const smoothRamp = ramp * ramp * (3 - 2 * ramp);
  const wave1 = Math.sin(z * 0.02 + x * 0.032) * 3.1;
  const wave2 = Math.cos(z * 0.047 - x * 0.042) * 1.6;
  const wave3 = Math.sin(z * 0.011 + 1.4) * 3.8;
  const baseSlope = Math.min(8.8, distFromEdge * 0.088);
  return (
    -0.04 +
    smoothRamp * (baseSlope + Math.max(0, wave1 + wave2 + wave3 + 3.0) * 0.62)
  );
}

/** Smooth, plump, organically sculpted Sims 4-style rounded foliage geometry (NO harsh faceted low-poly) */
function createOrganicCanopyGeometry(
  radius: number,
  widthSegs: number,
  heightSegs: number,
  amplitude: number,
  seedOffset: number
): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;

    // Gentle multi-harmonic puffiness like painterly layered foliage clusters
    const puff =
      1 +
      amplitude *
        (0.5 * Math.sin(nx * 3.4 + seedOffset) * Math.cos(nz * 3.2 - seedOffset) +
          0.35 * Math.sin((ny * 2.8 + nx * 2.1) + seedOffset * 1.7) +
          0.2 * Math.cos(nz * 4.5 + ny * 3.1));

    // Slightly flatter, grounded underside for lush canopy fullness
    const ySquash = ny < 0 ? 0.84 : 1.02;
    pos.setXYZ(i, v.x * puff, v.y * puff * ySquash, v.z * puff);
  }

  geom.computeVertexNormals();
  return geom;
}

/** W-Beam metallic highway guardrail cross-section extruded along Z */
function createGuardrailBeamGeometry(length: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Authentic corrugated W-beam profile (height ~0.31m, depth ~0.08m)
  shape.moveTo(0, -0.155);
  shape.lineTo(0.055, -0.125);
  shape.lineTo(0.055, -0.055);
  shape.lineTo(0.015, 0);
  shape.lineTo(0.055, 0.055);
  shape.lineTo(0.055, 0.125);
  shape.lineTo(0, 0.155);
  shape.lineTo(-0.014, 0.145);
  shape.lineTo(0.036, 0.115);
  shape.lineTo(0.036, 0.052);
  shape.lineTo(-0.004, 0);
  shape.lineTo(0.036, -0.052);
  shape.lineTo(0.036, -0.115);
  shape.lineTo(-0.014, -0.145);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  geom.translate(0, 0, -length / 2);
  geom.computeVertexNormals();
  return geom;
}

/** Procedural high-res weathered asphalt + subtle roughness + Argentine highway markings */
function createAsphaltTextures(size: number, anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d")!;

  // Warm charcoal asphalt base
  ctx.fillStyle = "#2b2f35";
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = "#d4d4d4";
  rctx.fillRect(0, 0, size, size);

  // Subtle longitudinal tire-track wear bands in both lanes
  const laneCenters = [size * 0.28, size * 0.72];
  for (const lc of laneCenters) {
    for (const offset of [-size * 0.075, size * 0.075]) {
      const grad = ctx.createLinearGradient(lc + offset - 40, 0, lc + offset + 40, 0);
      grad.addColorStop(0, "rgba(20,22,26,0)");
      grad.addColorStop(0.5, "rgba(20,22,26,0.24)");
      grad.addColorStop(1, "rgba(20,22,26,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(lc + offset - 40, 0, 80, size);

      const rgrad = rctx.createLinearGradient(lc + offset - 36, 0, lc + offset + 36, 0);
      rgrad.addColorStop(0, "rgba(165,165,165,0)");
      rgrad.addColorStop(0.5, "rgba(148,148,148,0.48)");
      rgrad.addColorStop(1, "rgba(165,165,165,0)");
      rctx.fillStyle = rgrad;
      rctx.fillRect(lc + offset - 36, 0, 72, size);
    }
  }

  // Fine mineral aggregate asphalt grain & subtle tar variation (scaled to texture resolution)
  const rand = mulberry32(4040);
  const grainCount = Math.round(28000 * (size / 1024) * (size / 1024));
  for (let i = 0; i < grainCount; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const shade = 30 + Math.floor(rand() * 34);
    const sz = 1 + rand() * 2.1;
    ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
    ctx.fillRect(px, py, sz, sz);

    const rShade = 190 + Math.floor(rand() * 58);
    rctx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rctx.fillRect(px, py, sz, sz);
  }

  // Subtle Misiones red-earth dust creeping onto outer asphalt edges
  const leftDust = ctx.createLinearGradient(0, 0, size * 0.075, 0);
  leftDust.addColorStop(0, "rgba(142,72,44,0.58)");
  leftDust.addColorStop(1, "rgba(142,72,44,0)");
  ctx.fillStyle = leftDust;
  ctx.fillRect(0, 0, size * 0.075, size);

  const rightDust = ctx.createLinearGradient(size * 0.925, 0, size, 0);
  rightDust.addColorStop(0, "rgba(142,72,44,0)");
  rightDust.addColorStop(1, "rgba(142,72,44,0.58)");
  ctx.fillStyle = rightDust;
  ctx.fillRect(size * 0.925, 0, size * 0.075, size);

  // Continuous solid white outer edge lines
  ctx.fillStyle = "rgba(240, 242, 245, 0.92)";
  ctx.fillRect(size * 0.082, 0, size * 0.017, size);
  ctx.fillRect(size * 0.901, 0, size * 0.017, size);

  // Dashed golden-yellow centerline
  ctx.fillStyle = "rgba(248, 198, 38, 0.95)";
  const dashCount = 2;
  const dashSpan = size / dashCount;
  for (let d = 0; d < dashCount; d++) {
    ctx.fillRect(size * 0.491, d * dashSpan + dashSpan * 0.14, size * 0.018, dashSpan * 0.46);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, ROAD_LENGTH / 14);
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, ROAD_LENGTH / 14);
  roughnessMap.anisotropy = Math.max(1, Math.min(8, anisotropy));

  return { map, roughnessMap };
}

/** Procedural Misiones red-earth / crushed gravel (ripio) shoulder blending into lush grass */
function createShoulderTextures(size: number, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bctx = bCanvas.getContext("2d")!;

  // Warm Misiones tierra colorada + ripio gravel gradient into rich green verge
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, "#914a2c");
  grad.addColorStop(0.28, "#8c4b2e");
  grad.addColorStop(0.5, "#7d5131");
  grad.addColorStop(0.72, "#516c30");
  grad.addColorStop(1.0, "#46682a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  const rand = mulberry32(7575);
  // Subtle compacted gravel wheel tracks along shoulder
  const trackGrad = ctx.createLinearGradient(size * 0.16, 0, size * 0.34, 0);
  trackGrad.addColorStop(0, "rgba(75,35,18,0)");
  trackGrad.addColorStop(0.5, "rgba(75,35,18,0.22)");
  trackGrad.addColorStop(1, "rgba(75,35,18,0)");
  ctx.fillStyle = trackGrad;
  ctx.fillRect(size * 0.16, 0, size * 0.18, size);

  // Fine ripio gravel pebbles + organic grass tufts (scaled to resolution)
  const pebbleCount = Math.round(22000 * (size / 1024) * (size / 1024));
  for (let i = 0; i < pebbleCount; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const gravelZone = px < size * 0.56 + (rand() - 0.5) * size * 0.14;
    if (gravelZone) {
      const pebble = rand() < 0.25;
      const r = pebble ? 145 + Math.floor(rand() * 45) : 112 + Math.floor(rand() * 46);
      const g = pebble ? 105 + Math.floor(rand() * 35) : 54 + Math.floor(rand() * 26);
      const b = pebble ? 82 + Math.floor(rand() * 30) : 30 + Math.floor(rand() * 18);
      const sz = pebble ? 2 + rand() * 3.5 : 1.5 + rand() * 2.8;
      ctx.fillStyle = `rgba(${r},${g},${b},0.62)`;
      ctx.fillRect(px, py, sz, sz * (0.7 + rand() * 0.6));

      const bv = pebble ? 185 + Math.floor(rand() * 60) : 95 + Math.floor(rand() * 60);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(px, py, sz, sz);
    } else {
      const gCol = 88 + Math.floor(rand() * 52);
      ctx.fillStyle = `rgba(${56 + Math.floor(rand() * 34)},${gCol},${32 + Math.floor(rand() * 20)},0.48)`;
      ctx.fillRect(px, py, 2 + rand() * 4, 2 + rand() * 5);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, ROAD_LENGTH / 11);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, ROAD_LENGTH / 11);
  bumpMap.anisotropy = Math.max(1, Math.min(8, anisotropy));

  return { map, bumpMap };
}

/** Painterly Sims 4-style multi-tone meadow grass texture (warm sunlit greens & soft botanical strokes) */
function createGrassTextures(size: number, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bctx = bCanvas.getContext("2d")!;

  // Warm lush neutral-green base (multiplied cleanly with vertex colors!)
  ctx.fillStyle = "#c8d8b2";
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  const rand = mulberry32(9090);

  // Soft painterly tonal meadow blotches (wrapped cleanly across edges for seamless tiling)
  const drawWrappedCircle = (
    targetCtx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rad: number,
    color: string
  ) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const x = cx + ox;
        const y = cy + oy;
        if (x + rad < 0 || x - rad > size || y + rad < 0 || y - rad > size) continue;
        const g = targetCtx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
        g.addColorStop(0, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        targetCtx.fillStyle = g;
        targetCtx.beginPath();
        targetCtx.arc(x, y, rad, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
  };

  for (let i = 0; i < 160; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 45 + rand() * 115;
    const warm = rand() < 0.52;
    const color = warm
      ? `rgba(${215 + Math.floor(rand() * 28)},${230 + Math.floor(rand() * 20)},${158 + Math.floor(rand() * 26)},0.22)`
      : `rgba(${132 + Math.floor(rand() * 34)},${178 + Math.floor(rand() * 34)},${118 + Math.floor(rand() * 24)},0.22)`;
    drawWrappedCircle(ctx, cx, cy, rad, color);
  }

  // Soft grass blade & clover micro-strokes for tactile Sims 4 warmth (scaled to resolution)
  const bladeCount = Math.round(18000 * (size / 1024) * (size / 1024));
  for (let i = 0; i < bladeCount; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const len = 4 + rand() * 8;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.7;
    const bright = rand() < 0.5;
    ctx.strokeStyle = bright
      ? `rgba(232,244,180,${0.18 + rand() * 0.18})`
      : `rgba(98,140,78,${0.18 + rand() * 0.18})`;
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
    ctx.stroke();

    const bv = bright ? 165 : 105;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(px, py, 2, 4);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 42);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 42);
  bumpMap.anisotropy = Math.max(1, Math.min(8, anisotropy));

  return { map, bumpMap };
}

/** Sculpted undulating Misiones / Litoral terrain with warm tonal grass + red-earth transitions */
function createSideTerrainGeometry(side: "left" | "right"): THREE.BufferGeometry {
  const width = 148;
  const length = ROAD_LENGTH;
  const segX = 34;
  const segZ = 84;
  const geom = new THREE.PlaneGeometry(width, length, segX, segZ);
  geom.rotateX(-Math.PI / 2);

  const xOffset = side === "right" ? 4.8 + width / 2 : -8.7 - width / 2;
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cDirt = new THREE.Color("#9e5230"); // Warm Misiones tierra colorada
  const cGrassSunlit = new THREE.Color("#739941"); // Lush sunlit Sims 4 meadow green
  const cGrassMid = new THREE.Color("#4f7d32"); // Rich vibrant mid green
  const cGrassDeep = new THREE.Color("#386127"); // Deep warm hillside green
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const localX = pos.getX(i);
    const z = pos.getZ(i);
    const worldX = localX + xOffset;
    const y = getTerrainHeight(worldX, z);
    pos.setXYZ(i, worldX, y, z);

    const distFromEdge =
      side === "right" ? Math.max(0, worldX - 4.8) : Math.max(0, -8.7 - worldX);
    const patchNoise =
      0.5 +
      0.5 * Math.sin(worldX * 0.065 + z * 0.05) * Math.cos(z * 0.038 - worldX * 0.025);
    const sunNoise = 0.5 + 0.5 * Math.sin(worldX * 0.03 - z * 0.045 + 1.2);

    if (distFromEdge < 4.5) {
      tmpColor.copy(cDirt).lerp(cGrassSunlit, Math.pow(distFromEdge / 4.5, 0.75));
    } else {
      tmpColor.copy(cGrassDeep).lerp(cGrassMid, patchNoise * 0.85);
      tmpColor.lerp(cGrassSunlit, sunNoise * 0.48);
      if (patchNoise > 0.84 && distFromEdge < 32) {
        tmpColor.lerp(cDirt, 0.24);
      }
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

interface TreeInstance {
  x: number;
  z: number;
  y: number;
  scaleY: number;
  scaleR: number;
  rotY: number;
  baseColor: THREE.Color;
  midColor: THREE.Color;
  topColor: THREE.Color;
}

interface BushInstance {
  x: number;
  z: number;
  y: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  color: THREE.Color;
  accentColor: THREE.Color;
}

interface PostInstance {
  x: number;
  z: number;
  rotY: number;
}

export function RutaLitoralEnvironment({
  isDriving,
  timeOfDay,
}: RutaLitoralEnvironmentProps) {
  const isNight = timeOfDay === "night";
  const profile = useMemo(() => getPerformanceProfile(), []);

  const asphaltRef = useRef<THREE.CanvasTexture | null>(null);
  const asphaltRoughRef = useRef<THREE.CanvasTexture | null>(null);
  const shoulderTexRef = useRef<THREE.CanvasTexture | null>(null);
  const shoulderBumpRef = useRef<THREE.CanvasTexture | null>(null);
  const grassMapRef = useRef<THREE.CanvasTexture | null>(null);
  const grassBumpRef = useRef<THREE.CanvasTexture | null>(null);

  const trunkMeshRef = useRef<THREE.InstancedMesh>(null);
  const canopyBaseRef = useRef<THREE.InstancedMesh>(null);
  const canopyMidRef = useRef<THREE.InstancedMesh>(null);
  const canopyTopRef = useRef<THREE.InstancedMesh>(null);
  const bushMainRef = useRef<THREE.InstancedMesh>(null);
  const bushTopRef = useRef<THREE.InstancedMesh>(null);
  const poleMeshRef = useRef<THREE.InstancedMesh>(null);
  const poleArmRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const lampGlowRef = useRef<THREE.InstancedMesh>(null);
  const lampConeRef = useRef<THREE.InstancedMesh>(null);
  const guardPostRef = useRef<THREE.InstancedMesh>(null);
  const guardReflectorRef = useRef<THREE.InstancedMesh>(null);

  const scrollOffsetRef = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // SpotLight targets for real forward-projecting CatEye headlights (Night mode)
  const leftHeadlightTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(-0.95, 0.0, -30);
    return obj;
  }, []);
  const rightHeadlightTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0.95, 0.0, -30);
    return obj;
  }, []);

  // Soft vertical-gradient alpha texture for smooth, edge-free volumetric headlight & streetlamp cones
  const { coneAlphaMap, haloMap } = useMemo(() => {
    const cCanvas = document.createElement("canvas");
    cCanvas.width = 64;
    cCanvas.height = 256;
    const cctx = cCanvas.getContext("2d")!;
    const grad = cctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "rgba(255,255,255,0.85)");
    grad.addColorStop(0.28, "rgba(255,255,255,0.42)");
    grad.addColorStop(0.7, "rgba(255,255,255,0.12)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    cctx.fillStyle = grad;
    cctx.fillRect(0, 0, 64, 256);
    const alphaTex = new THREE.CanvasTexture(cCanvas);

    const hCanvas = document.createElement("canvas");
    hCanvas.width = 128;
    hCanvas.height = 128;
    const hctx = hCanvas.getContext("2d")!;
    const rgrad = hctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    rgrad.addColorStop(0.0, "rgba(255,255,255,0.95)");
    rgrad.addColorStop(0.25, "rgba(225,240,255,0.55)");
    rgrad.addColorStop(0.6, "rgba(180,215,255,0.16)");
    rgrad.addColorStop(1.0, "rgba(180,215,255,0.0)");
    hctx.fillStyle = rgrad;
    hctx.fillRect(0, 0, 128, 128);
    const haloTex = new THREE.CanvasTexture(hCanvas);

    return { coneAlphaMap: alphaTex, haloMap: haloTex };
  }, []);

  useEffect(() => {
    return () => {
      coneAlphaMap.dispose();
      haloMap.dispose();
    };
  }, [coneAlphaMap, haloMap]);

  // Procedural textures & sculpted organic Sims 4 geometries (disposed cleanly on unmount)
  const {
    asphaltMap,
    asphaltRough,
    shoulderMap,
    shoulderBump,
    grassMap,
    grassBump,
    terrainRight,
    terrainLeft,
    canopyBaseGeom,
    canopyMidGeom,
    canopyTopGeom,
    bushGeom,
    guardBeamGeom,
  } = useMemo(() => {
    const { map, roughnessMap } = createAsphaltTextures(
      profile.roadTextureSize,
      profile.anisotropy
    );
    const shoulder = createShoulderTextures(
      profile.shoulderTextureSize,
      profile.anisotropy
    );
    const grass = createGrassTextures(
      profile.grassTextureSize,
      profile.anisotropy
    );
    const [wSeg, hSeg] = profile.canopySegs;
    return {
      asphaltMap: map,
      asphaltRough: roughnessMap,
      shoulderMap: shoulder.map,
      shoulderBump: shoulder.bumpMap,
      grassMap: grass.map,
      grassBump: grass.bumpMap,
      terrainRight: createSideTerrainGeometry("right"),
      terrainLeft: createSideTerrainGeometry("left"),
      canopyBaseGeom: createOrganicCanopyGeometry(1.0, wSeg + 2, hSeg + 1, 0.14, 0.5),
      canopyMidGeom: createOrganicCanopyGeometry(0.95, wSeg, hSeg, 0.16, 2.3),
      canopyTopGeom: createOrganicCanopyGeometry(0.82, wSeg, Math.max(5, hSeg - 1), 0.15, 4.1),
      bushGeom: createOrganicCanopyGeometry(0.85, wSeg, Math.max(5, hSeg - 1), 0.17, 6.2),
      guardBeamGeom: createGuardrailBeamGeometry(ROAD_LENGTH),
    };
  }, [profile]);

  useEffect(() => {
    asphaltRef.current = asphaltMap;
    asphaltRoughRef.current = asphaltRough;
    shoulderTexRef.current = shoulderMap;
    shoulderBumpRef.current = shoulderBump;
    grassMapRef.current = grassMap;
    grassBumpRef.current = grassBump;
    return () => {
      asphaltMap.dispose();
      asphaltRough.dispose();
      shoulderMap.dispose();
      shoulderBump.dispose();
      grassMap.dispose();
      grassBump.dispose();
      terrainRight.dispose();
      terrainLeft.dispose();
      canopyBaseGeom.dispose();
      canopyMidGeom.dispose();
      canopyTopGeom.dispose();
      bushGeom.dispose();
      guardBeamGeom.dispose();
    };
  }, [
    asphaltMap,
    asphaltRough,
    shoulderMap,
    shoulderBump,
    grassMap,
    grassBump,
    terrainRight,
    terrainLeft,
    canopyBaseGeom,
    canopyMidGeom,
    canopyTopGeom,
    bushGeom,
    guardBeamGeom,
  ]);

  // Precompute deterministic lush Sims 4 trees, shrubs, guardrails & highway light poles
  const { trees, bushes, poles, guardPosts } = useMemo(() => {
    const rand = mulberry32(20264040);

    // Rich, warm Sims 4 botanical palette (deep emerald underside -> vibrant olive/meadow mid -> sunlit crown)
    const greenFamilies: [string, string, string][] = [
      ["#2c5b24", "#447e2e", "#639e38"], // Vibrant subtropical emerald
      ["#346525", "#518a32", "#74ad3e"], // Sunlit warm meadow
      ["#265122", "#3a6e2b", "#558c34"], // Deep lush forest
      ["#3e6e27", "#619334", "#84b644"], // Warm spring olive
      ["#2d5e2b", "#46803b", "#64a14c"], // Fresh eucalyptus green
    ];

    // Occasional blooming Misiones Lapacho accent trees (warm golden-yellow & soft rose-pink)
    const lapachoFamilies: [string, string, string][] = [
      ["#b57f1e", "#dfa92e", "#f7cc54"], // Lapacho Amarillo
      ["#9d4368", "#ca668d", "#e892b2"], // Lapacho Rosado
    ];

    const treeList: TreeInstance[] = [];
    const totalTrees = profile.treeCount;
    for (let i = 0; i < totalTrees; i++) {
      const isRight = i % 2 === 0;
      const band = rand() < 0.56 ? 9.5 + rand() * 24 : 33.5 + rand() * 62;
      const x = isRight ? band : -3.9 - band;
      const z = (rand() * 2 - 1) * LOOP_HALF;
      const y = getTerrainHeight(x, z);
      const scaleY = 0.72 + rand() * 0.78;
      const scaleR = 0.72 + rand() * 0.65;

      const isLapacho = rand() < 0.085;
      const fam = isLapacho
        ? lapachoFamilies[Math.floor(rand() * lapachoFamilies.length)]
        : greenFamilies[Math.floor(rand() * greenFamilies.length)];

      const hueShift = (rand() - 0.5) * 0.025;
      const baseColor = new THREE.Color(fam[0]).offsetHSL(hueShift, 0.02, (rand() - 0.5) * 0.03);
      const midColor = new THREE.Color(fam[1]).offsetHSL(hueShift, 0.03, (rand() - 0.5) * 0.03);
      const topColor = new THREE.Color(fam[2]).offsetHSL(hueShift, 0.04, (rand() - 0.5) * 0.03);

      treeList.push({
        x,
        z,
        y,
        scaleY,
        scaleR,
        rotY: rand() * Math.PI * 2,
        baseColor,
        midColor,
        topColor,
      });
    }

    const bushList: BushInstance[] = [];
    const totalBushes = profile.bushCount;
    for (let i = 0; i < totalBushes; i++) {
      const isRight = i % 2 === 0;
      const dist = 5.1 + rand() * 28;
      const x = isRight ? dist : -3.9 - dist;
      const z = (rand() * 2 - 1) * LOOP_HALF;
      const y = getTerrainHeight(x, z);
      const base = 0.72 + rand() * 1.15;
      const fam = greenFamilies[Math.floor(rand() * greenFamilies.length)];
      const color = new THREE.Color(fam[1]).offsetHSL((rand() - 0.5) * 0.02, 0.03, 0.01);
      const accentColor =
        rand() < 0.16
          ? new THREE.Color("#e8c55a") // subtle sunlit flowering shrub crown
          : new THREE.Color(fam[2]).offsetHSL(0.01, 0.03, 0.02);

      bushList.push({
        x,
        z,
        y,
        sx: base * (0.95 + rand() * 0.45),
        sy: base * (0.58 + rand() * 0.34),
        sz: base * (0.95 + rand() * 0.45),
        rotY: rand() * Math.PI * 2,
        color,
        accentColor,
      });
    }

    // Highway light poles spaced cleanly every 32 m:
    // Right shoulder poles sit at Z = ..., -48, -16, +16, +48, ... so NO pole ever blocks the bus camera views!
    const poleList: PostInstance[] = [];
    for (let z = -176; z <= 176; z += 32) {
      poleList.push({ x: 4.35, z, rotY: Math.PI });
      poleList.push({ x: -8.25, z: z - 16, rotY: 0 });
    }

    // Galvanized steel guardrail posts every 3.5 m on both shoulders
    const gPostList: PostInstance[] = [];
    for (let z = -LOOP_HALF; z <= LOOP_HALF; z += 3.5) {
      gPostList.push({ x: GUARDRAIL_RIGHT_X + 0.07, z, rotY: 0 });
      gPostList.push({ x: GUARDRAIL_LEFT_X - 0.07, z, rotY: Math.PI });
    }

    return {
      trees: treeList,
      bushes: bushList,
      poles: poleList,
      guardPosts: gPostList,
    };
  }, [profile]);

  // Helper to update all InstancedMesh transforms for seamless 60 FPS driving scroll
  const applyInstanceTransforms = (offsetZ: number, applyColors: boolean) => {
    const wrapZ = (baseZ: number) => {
      let z = baseZ + offsetZ;
      if (z > LOOP_HALF) z -= LOOP_SPAN;
      if (z < -LOOP_HALF) z += LOOP_SPAN;
      return z;
    };

    const trunks = trunkMeshRef.current;
    const cBase = canopyBaseRef.current;
    const cMid = canopyMidRef.current;
    const cTop = canopyTopRef.current;
    if (trunks && cBase && cMid && cTop) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        const z = wrapZ(t.z);
        const y = isDriving ? getTerrainHeight(t.x, z) : t.y;
        const trunkH = 3.2 * t.scaleY;
        const cosR = Math.cos(t.rotY);
        const sinR = Math.sin(t.rotY);

        // Smooth tapered trunk
        dummy.position.set(t.x, y + trunkH * 0.5 - 0.2, z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scaleR * 0.92, t.scaleY, t.scaleR * 0.92);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        // Layer 1: Broad rounded lower-mid foliage crown
        dummy.position.set(t.x, y + trunkH + 0.95 * t.scaleY, z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(2.15 * t.scaleR, 1.55 * t.scaleY, 2.15 * t.scaleR);
        dummy.updateMatrix();
        cBase.setMatrixAt(i, dummy.matrix);

        // Layer 2: Offset side-mid lush foliage lobe
        dummy.position.set(
          t.x + cosR * 0.72 * t.scaleR,
          y + trunkH + 1.65 * t.scaleY,
          z + sinR * 0.72 * t.scaleR
        );
        dummy.rotation.set(0.08, t.rotY + 1.4, -0.06);
        dummy.scale.set(1.62 * t.scaleR, 1.32 * t.scaleY, 1.62 * t.scaleR);
        dummy.updateMatrix();
        cMid.setMatrixAt(i, dummy.matrix);

        // Layer 3: Sunlit rounded upper crown
        dummy.position.set(
          t.x - cosR * 0.42 * t.scaleR,
          y + trunkH + 2.35 * t.scaleY,
          z - sinR * 0.42 * t.scaleR
        );
        dummy.rotation.set(-0.05, t.rotY + 2.7, 0.05);
        dummy.scale.set(1.42 * t.scaleR, 1.22 * t.scaleY, 1.42 * t.scaleR);
        dummy.updateMatrix();
        cTop.setMatrixAt(i, dummy.matrix);

        if (applyColors) {
          cBase.setColorAt(i, t.baseColor);
          cMid.setColorAt(i, t.midColor);
          cTop.setColorAt(i, t.topColor);
        }
      }
      trunks.instanceMatrix.needsUpdate = true;
      cBase.instanceMatrix.needsUpdate = true;
      cMid.instanceMatrix.needsUpdate = true;
      cTop.instanceMatrix.needsUpdate = true;
      if (applyColors) {
        if (cBase.instanceColor) cBase.instanceColor.needsUpdate = true;
        if (cMid.instanceColor) cMid.instanceColor.needsUpdate = true;
        if (cTop.instanceColor) cTop.instanceColor.needsUpdate = true;
      }
    }

    const bushMain = bushMainRef.current;
    const bushTop = bushTopRef.current;
    if (bushMain && bushTop) {
      for (let i = 0; i < bushes.length; i++) {
        const b = bushes[i];
        const z = wrapZ(b.z);
        const y = isDriving ? getTerrainHeight(b.x, z) : b.y;
        const cosR = Math.cos(b.rotY);
        const sinR = Math.sin(b.rotY);

        dummy.position.set(b.x, y + b.sy * 0.42, z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        bushMain.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          b.x + cosR * b.sx * 0.36,
          y + b.sy * 0.62,
          z + sinR * b.sz * 0.36
        );
        dummy.rotation.set(0, b.rotY + 1.2, 0);
        dummy.scale.set(b.sx * 0.68, b.sy * 0.72, b.sz * 0.68);
        dummy.updateMatrix();
        bushTop.setMatrixAt(i, dummy.matrix);

        if (applyColors) {
          bushMain.setColorAt(i, b.color);
          bushTop.setColorAt(i, b.accentColor);
        }
      }
      bushMain.instanceMatrix.needsUpdate = true;
      bushTop.instanceMatrix.needsUpdate = true;
      if (applyColors) {
        if (bushMain.instanceColor) bushMain.instanceColor.needsUpdate = true;
        if (bushTop.instanceColor) bushTop.instanceColor.needsUpdate = true;
      }
    }

    const poleMesh = poleMeshRef.current;
    const armMesh = poleArmRef.current;
    const headMesh = lampHeadRef.current;
    const glowMesh = lampGlowRef.current;
    const coneMesh = lampConeRef.current;
    if (poleMesh && armMesh && headMesh && glowMesh) {
      for (let i = 0; i < poles.length; i++) {
        const p = poles[i];
        const z = wrapZ(p.z);
        const dir = p.x > 0 ? -1 : 1;

        // Vertical tapered steel pole
        dummy.position.set(p.x, 4.1, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleMesh.setMatrixAt(i, dummy.matrix);

        // Angled cobra-head outreach arm extending over shoulder
        dummy.position.set(p.x + dir * 0.85, 8.22, z);
        dummy.rotation.set(0, 0, dir * -1.32);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        armMesh.setMatrixAt(i, dummy.matrix);

        // Cobra-head metallic housing
        dummy.position.set(p.x + dir * 1.72, 8.46, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        headMesh.setMatrixAt(i, dummy.matrix);

        // Warm luminaire diffuser lens underneath housing
        dummy.position.set(p.x + dir * 1.72, 8.38, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        glowMesh.setMatrixAt(i, dummy.matrix);

        // Soft volumetric glow cone (visible in Night mode)
        if (coneMesh) {
          dummy.position.set(p.x + dir * 1.72, 4.55, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          coneMesh.setMatrixAt(i, dummy.matrix);
        }
      }
      poleMesh.instanceMatrix.needsUpdate = true;
      armMesh.instanceMatrix.needsUpdate = true;
      headMesh.instanceMatrix.needsUpdate = true;
      glowMesh.instanceMatrix.needsUpdate = true;
      if (coneMesh) coneMesh.instanceMatrix.needsUpdate = true;
    }

    // Galvanized guardrail I-posts + reflective tabs
    const gPost = guardPostRef.current;
    const gRefl = guardReflectorRef.current;
    if (gPost && gRefl) {
      for (let i = 0; i < guardPosts.length; i++) {
        const gp = guardPosts[i];
        const z = wrapZ(gp.z);
        dummy.position.set(gp.x, 0.36, z);
        dummy.rotation.set(0, gp.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        gPost.setMatrixAt(i, dummy.matrix);

        // Every 3rd post gets a bright reflective highway delineator tab
        if (i % 3 === 0) {
          const inset = gp.x > 0 ? -0.11 : 0.11;
          dummy.position.set(gp.x + inset, 0.64, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          gRefl.setMatrixAt(i, dummy.matrix);
        } else {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          gRefl.setMatrixAt(i, dummy.matrix);
        }
      }
      gPost.instanceMatrix.needsUpdate = true;
      gRefl.instanceMatrix.needsUpdate = true;
    }
  };

  // Initial placement on mount & when toggling night cones
  useEffect(() => {
    applyInstanceTransforms(scrollOffsetRef.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trees, bushes, poles, guardPosts, isNight]);

  // Smooth 60 FPS highway motion when "En ruta" is enabled
  useFrame((_, delta) => {
    if (!isDriving) return;
    const dt = Math.min(delta, 0.05);
    const step = CRUISE_SPEED * dt;
    scrollOffsetRef.current = (scrollOffsetRef.current + step) % LOOP_SPAN;

    if (asphaltRef.current) {
      asphaltRef.current.offset.y = (asphaltRef.current.offset.y + step / 14) % 1;
    }
    if (asphaltRoughRef.current) {
      asphaltRoughRef.current.offset.y = (asphaltRoughRef.current.offset.y + step / 14) % 1;
    }
    if (shoulderTexRef.current) {
      shoulderTexRef.current.offset.y = (shoulderTexRef.current.offset.y + step / 11) % 1;
    }
    if (shoulderBumpRef.current) {
      shoulderBumpRef.current.offset.y = (shoulderBumpRef.current.offset.y + step / 11) % 1;
    }
    if (grassMapRef.current) {
      grassMapRef.current.offset.y = (grassMapRef.current.offset.y + step / 10) % 1;
    }
    if (grassBumpRef.current) {
      grassBumpRef.current.offset.y = (grassBumpRef.current.offset.y + step / 10) % 1;
    }

    applyInstanceTransforms(scrollOffsetRef.current, false);
  });

  return (
    <>
      {/* =====================================================================
          SKY, ATMOSPHERE & REALISTIC LIGHTING — GOLDEN HOUR DAY vs. NIGHT
         ===================================================================== */}
      {isNight ? (
        <>
          <color attach="background" args={["#050a18"]} />
          <fog attach="fog" args={["#070e20", 32, 165]} />
          <Stars
            radius={180}
            depth={60}
            count={profile.starCount}
            factor={3.6}
            saturation={0.22}
            fade
            speed={0.35}
          />
          <Environment
            preset="night"
            frames={1}
            background={false}
            environmentIntensity={0.35}
          />

          {/* Soft nocturnal sky + asphalt bounce */}
          <hemisphereLight args={["#3c5ea6", "#131620", 0.44]} />

          {/* Cool silver moonlight casting subtle nocturnal silhouettes */}
          <directionalLight
            position={[-22, 20, -18]}
            intensity={0.68}
            color="#92baff"
            castShadow={profile.enableShadows}
            shadow-mapSize={[profile.shadowMapSize, profile.shadowMapSize]}
            shadow-camera-near={4}
            shadow-camera-far={68}
            shadow-camera-left={-13}
            shadow-camera-right={13}
            shadow-camera-top={13}
            shadow-camera-bottom={-13}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
          />

          {/* Warm amber highway streetlamp pools illuminating Crucero Black & asphalt */}
          <pointLight position={[2.6, 7.8, -14]} intensity={70} distance={32} decay={1.65} color="#ffc56e" />
          <pointLight position={[2.6, 7.8, 14]} intensity={62} distance={32} decay={1.65} color="#ffc56e" />
          <pointLight position={[-6.5, 7.8, 0]} intensity={52} distance={30} decay={1.65} color="#ffbe60" />

          {/* Real forward CatEye LED headlights (spotLights + subtle volumetric beams & halos) */}
          <primitive object={leftHeadlightTarget} />
          <primitive object={rightHeadlightTarget} />
          <spotLight
            position={[-0.92, 0.72, -6.96]}
            target={leftHeadlightTarget}
            angle={0.44}
            penumbra={0.68}
            intensity={155}
            distance={58}
            decay={1.55}
            color="#eef6ff"
            castShadow={!profile.isMobile}
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0004}
          />
          <spotLight
            position={[0.92, 0.72, -6.96]}
            target={rightHeadlightTarget}
            angle={0.44}
            penumbra={0.68}
            intensity={155}
            distance={58}
            decay={1.55}
            color="#eef6ff"
          />
          {/* Subtle forward headlight glow pools + soft gradient volumetric light cones */}
          <pointLight position={[0, 0.88, -11.5]} intensity={28} distance={26} decay={1.65} color="#e6f2ff" />
          <mesh position={[-0.92, 0.54, -13.6]} rotation={[Math.PI / 2 - 0.04, 0, 0]}>
            <coneGeometry args={[2.3, 13.0, 24, 1, true]} />
            <meshBasicMaterial
              color="#dceeff"
              alphaMap={coneAlphaMap}
              transparent
              opacity={0.14}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <mesh position={[0.92, 0.54, -13.6]} rotation={[Math.PI / 2 - 0.04, 0, 0]}>
            <coneGeometry args={[2.3, 13.0, 24, 1, true]} />
            <meshBasicMaterial
              color="#dceeff"
              alphaMap={coneAlphaMap}
              transparent
              opacity={0.14}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          {/* Soft feathered billboard lens halos (no hard geometry clipping) */}
          <sprite position={[-0.92, 0.72, -7.12]} scale={[1.05, 0.72, 1]}>
            <spriteMaterial
              map={haloMap}
              color="#f2f8ff"
              transparent
              opacity={0.65}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </sprite>
          <sprite position={[0.92, 0.72, -7.12]} scale={[1.05, 0.72, 1]}>
            <spriteMaterial
              map={haloMap}
              color="#f2f8ff"
              transparent
              opacity={0.65}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </sprite>
        </>
      ) : (
        <>
          {/* Golden Hour / Luminous Afternoon sky & warm atmospheric horizon */}
          <color attach="background" args={["#cfa989"]} />
          <fog attach="fog" args={["#e4cbb3", 68, 230]} />

          <Sky
            distance={450000}
            sunPosition={[92, 24, -84]}
            inclination={0.48}
            azimuth={0.21}
            turbidity={5.4}
            rayleigh={1.85}
            mieCoefficient={0.0052}
            mieDirectionalG={0.85}
          />

          <Environment
            preset="sunset"
            frames={1}
            background={false}
            environmentIntensity={0.65}
          />

          {/* Warm golden-hour sky + earthy ground hemisphere bounce */}
          <hemisphereLight args={["#ffeed6", "#5e5f46", 0.78]} />

          {/* Warm 3/4 front-right directional sun casting crisp, soft-edged shadows */}
          <directionalLight
            position={[22, 16, -24]}
            intensity={2.85}
            color="#ffd9a6"
            castShadow={profile.enableShadows}
            shadow-mapSize={[profile.shadowMapSize, profile.shadowMapSize]}
            shadow-camera-near={4}
            shadow-camera-far={68}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
          />

          {/* Cool twilight-blue opposite fill for sculpted bodywork contrast */}
          <directionalLight
            position={[-22, 13, 18]}
            intensity={0.62}
            color="#9bc4ff"
          />
        </>
      )}

      {/* Soft grounded ContactShadows underneath chassis & tires (skipped on low-end mobile GPUs) */}
      {profile.enableContactShadows && (
        <ContactShadows
          position={[0, 0.005, 0]}
          opacity={isNight ? 0.68 : 0.56}
          scale={22}
          blur={2.0}
          far={4.4}
          resolution={profile.contactShadowRes}
          frames={1}
          color={isNight ? "#020408" : "#0b0c10"}
        />
      )}

      {/* =====================================================================
          INTERIOR CRUCERO BLACK LIGHTING
          Piso Superior aisle X = -0.13 | Planta Baja inverted aisle X = +0.125
         ===================================================================== */}
      {/* Piso Superior warm ceiling aisle spots + signature cobalt-blue cove glow */}
      <pointLight
        position={[-0.13, 3.74, -4.8]}
        intensity={isNight ? 4.8 : 2.2}
        distance={7.0}
        decay={2}
        color="#ffdfa8"
      />
      <pointLight
        position={[-0.13, 3.74, -1.6]}
        intensity={isNight ? 4.4 : 2.0}
        distance={7.0}
        decay={2}
        color="#ffe2b3"
      />
      <pointLight
        position={[-0.13, 3.74, 1.6]}
        intensity={isNight ? 4.4 : 2.0}
        distance={7.0}
        decay={2}
        color="#ffe2b3"
      />
      <pointLight
        position={[-0.13, 3.74, 4.6]}
        intensity={isNight ? 4.6 : 2.1}
        distance={6.8}
        decay={2}
        color="#ffdfa8"
      />
      <pointLight
        position={[-0.13, 3.55, -2.8]}
        intensity={isNight ? 5.6 : 2.5}
        distance={9.2}
        decay={2}
        color="#2563eb"
      />
      <pointLight
        position={[-0.13, 3.55, 2.4]}
        intensity={isNight ? 5.6 : 2.5}
        distance={9.2}
        decay={2}
        color="#2563eb"
      />

      {/* Planta Baja warm aisle spots centered on INVERTED aisle X = +0.125 + L-staircase glow */}
      <pointLight
        position={[0.125, 1.94, -1.4]}
        intensity={isNight ? 4.6 : 2.3}
        distance={6.2}
        decay={2}
        color="#ffe0aa"
      />
      <pointLight
        position={[0.125, 1.94, 0.45]}
        intensity={isNight ? 4.6 : 2.3}
        distance={6.2}
        decay={2}
        color="#ffe0aa"
      />
      <pointLight
        position={[0.55, 1.85, -3.1]}
        intensity={isNight ? 4.4 : 2.1}
        distance={5.2}
        decay={2}
        color="#ffd790"
      />
      <pointLight
        position={[0.52, 2.45, -3.55]}
        intensity={isNight ? 4.8 : 2.3}
        distance={5.4}
        decay={2}
        color="#2563eb"
      />

      {/* =====================================================================
          420 m ASPHALT HIGHWAY WITH SUBTLE ROUGHNESS (Tires rest flush at Y = 0.0)
         ===================================================================== */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[ROAD_CENTER_X, -0.002, 0]}
        receiveShadow
      >
        <planeGeometry args={[ROAD_WIDTH, ROAD_LENGTH]} />
        <meshStandardMaterial
          map={asphaltMap}
          roughnessMap={asphaltRough}
          bumpMap={asphaltRough}
          bumpScale={0.012}
          roughness={isNight ? 0.72 : 0.84}
          metalness={isNight ? 0.08 : 0.04}
        />
      </mesh>

      {/* Right & Left Misiones red-earth / gravel roadside shoulders (banquinas) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[ROAD_CENTER_X + ROAD_WIDTH / 2 + 1.5, -0.012, 0]}
        receiveShadow
      >
        <planeGeometry args={[3.2, ROAD_LENGTH]} />
        <meshStandardMaterial
          map={shoulderMap}
          bumpMap={shoulderBump}
          bumpScale={0.025}
          roughness={0.94}
          metalness={0.0}
        />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[ROAD_CENTER_X - ROAD_WIDTH / 2 - 1.5, -0.012, 0]}
        scale={[-1, 1, 1]}
        receiveShadow
      >
        <planeGeometry args={[3.2, ROAD_LENGTH]} />
        <meshStandardMaterial
          map={shoulderMap}
          bumpMap={shoulderBump}
          bumpScale={0.025}
          roughness={0.94}
          metalness={0.0}
        />
      </mesh>

      {/* =====================================================================
          UNDULATING MISIONES / LITORAL TERRAIN WITH PAINTERLY TONAL GRASS
         ===================================================================== */}
      <mesh geometry={terrainRight} receiveShadow>
        <meshStandardMaterial
          vertexColors
          map={grassMap}
          bumpMap={grassBump}
          bumpScale={0.03}
          roughness={0.92}
          metalness={0.0}
        />
      </mesh>
      <mesh geometry={terrainLeft} receiveShadow>
        <meshStandardMaterial
          vertexColors
          map={grassMap}
          bumpMap={grassBump}
          bumpScale={0.03}
          roughness={0.92}
          metalness={0.0}
        />
      </mesh>

      {/* =====================================================================
          CONTINUOUS GALVANIZED METALLIC W-BEAM GUARDRAILS ON BOTH SHOULDERS
         ===================================================================== */}
      <mesh
        geometry={guardBeamGeom}
        position={[GUARDRAIL_RIGHT_X, 0.56, 0]}
        rotation={[0, Math.PI, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#b4bcc6" metalness={0.78} roughness={0.34} />
      </mesh>
      <mesh
        geometry={guardBeamGeom}
        position={[GUARDRAIL_LEFT_X, 0.56, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#b4bcc6" metalness={0.78} roughness={0.34} />
      </mesh>

      {/* Guardrail Steel Support Posts */}
      <instancedMesh
        ref={guardPostRef}
        args={[undefined, undefined, guardPosts.length]}
        castShadow
      >
        <boxGeometry args={[0.075, 0.76, 0.085]} />
        <meshStandardMaterial color="#7d8691" metalness={0.72} roughness={0.42} />
      </instancedMesh>

      {/* Reflective Amber Highway Tabs on Guardrails */}
      <instancedMesh
        ref={guardReflectorRef}
        args={[undefined, undefined, guardPosts.length]}
      >
        <boxGeometry args={[0.035, 0.11, 0.06]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={isNight ? 2.8 : 0.5}
          roughness={0.22}
          toneMapped={!isNight}
        />
      </instancedMesh>

      {/* =====================================================================
          SIMS 4-STYLE LUSH MULTI-LAYERED ROUNDED TREES & SHRUBS (60 FPS INSTANCED)
         ===================================================================== */}
      {/* Smooth Tapered Tree Trunks */}
      <instancedMesh
        ref={trunkMeshRef}
        args={[undefined, undefined, trees.length]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.15, 0.28, 3.4, 10]} />
        <meshStandardMaterial color="#593f2b" roughness={0.9} metalness={0.0} />
      </instancedMesh>

      {/* Layer 1: Broad Rounded Base Foliage Crown */}
      <instancedMesh
        ref={canopyBaseRef}
        args={[canopyBaseGeom, undefined, trees.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial roughness={0.82} metalness={0.0} />
      </instancedMesh>

      {/* Layer 2: Offset Mid-Crown Foliage Lobe */}
      <instancedMesh
        ref={canopyMidRef}
        args={[canopyMidGeom, undefined, trees.length]}
        castShadow={!profile.isMobile}
        receiveShadow
      >
        <meshStandardMaterial roughness={0.8} metalness={0.0} />
      </instancedMesh>

      {/* Layer 3: Sunlit Upper Crown Cap */}
      <instancedMesh
        ref={canopyTopRef}
        args={[canopyTopGeom, undefined, trees.length]}
        castShadow={!profile.isMobile}
        receiveShadow
      >
        <meshStandardMaterial roughness={0.78} metalness={0.0} />
      </instancedMesh>

      {/* Low Plump Rounded Shrubs & Bushes (2 soft lobes each) */}
      <instancedMesh
        ref={bushMainRef}
        args={[bushGeom, undefined, bushes.length]}
        castShadow={!profile.isMobile}
        receiveShadow
      >
        <meshStandardMaterial roughness={0.86} metalness={0.0} />
      </instancedMesh>
      <instancedMesh
        ref={bushTopRef}
        args={[bushGeom, undefined, bushes.length]}
        receiveShadow
      >
        <meshStandardMaterial roughness={0.84} metalness={0.0} />
      </instancedMesh>

      {/* =====================================================================
          CURVED COBRA-HEAD HIGHWAY LAMP POSTS (DAY & NIGHT READY)
         ===================================================================== */}
      {/* Vertical Tapered Steel Poles */}
      <instancedMesh
        ref={poleMeshRef}
        args={[undefined, undefined, poles.length]}
        castShadow
      >
        <cylinderGeometry args={[0.068, 0.125, 8.2, 12]} />
        <meshStandardMaterial color="#7d8794" metalness={0.72} roughness={0.36} />
      </instancedMesh>

      {/* Curved Outreach Arms */}
      <instancedMesh
        ref={poleArmRef}
        args={[undefined, undefined, poles.length]}
        castShadow
      >
        <cylinderGeometry args={[0.048, 0.062, 1.85, 10]} />
        <meshStandardMaterial color="#838d9a" metalness={0.72} roughness={0.36} />
      </instancedMesh>

      {/* Sculpted Cobra-Head Luminaire Housings */}
      <instancedMesh ref={lampHeadRef} args={[undefined, undefined, poles.length]}>
        <boxGeometry args={[0.72, 0.14, 0.34]} />
        <meshStandardMaterial color="#9aa3af" metalness={0.65} roughness={0.32} />
      </instancedMesh>

      {/* Luminaire Glowing Diffuser Panels */}
      <instancedMesh ref={lampGlowRef} args={[undefined, undefined, poles.length]}>
        <boxGeometry args={[0.56, 0.06, 0.24]} />
        <meshStandardMaterial
          color={isNight ? "#fff5d6" : "#dce2ea"}
          emissive="#ffbe55"
          emissiveIntensity={isNight ? 4.6 : 0.25}
          roughness={0.2}
          toneMapped={!isNight}
        />
      </instancedMesh>

      {/* Soft Gradient Additive Atmospheric Light Cones under Highway Lamps in Night Mode */}
      {isNight && (
        <instancedMesh ref={lampConeRef} args={[undefined, undefined, poles.length]}>
          <coneGeometry args={[3.6, 7.6, 20, 1, true]} />
          <meshBasicMaterial
            color="#ffcb6b"
            alphaMap={coneAlphaMap}
            transparent
            opacity={0.14}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </instancedMesh>
      )}
    </>
  );
}
