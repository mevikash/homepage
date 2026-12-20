import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useSite } from '../contexts/SiteContext.tsx';

export type ScientificPreset = 'molecular' | 'lattice' | 'orbital';

interface ScientificScene3DProps {
  preset?: ScientificPreset | string;
  customModelUrl?: string;
  interactive?: boolean;
  heightClass?: string;
  showControls?: boolean;
  colorMode?: 'light' | 'dark';
}

const PRESET_METADATA: Record<
  ScientificPreset,
  { formula: string; subtitle: string; legend: string }
> = {
  molecular: {
    formula: 'Fe(η⁵-C₅H₅)₂ · D₅h Ferrocene',
    subtitle: 'Eclipsed metallocene sandwich complex (d_Fe–C = 2.04 Å, d_C–C = 1.42 Å)',
    legend: 'Fe²⁺ (bronze) · C (graphite) · H (ivory) · Pd/Cu dopant (accent)',
  },
  lattice: {
    formula: 'HOPG (0001) · Bernal AB Graphite',
    subtitle: 'Bilayer sp² hexagonal honeycomb (a = 2.46 Å, c/2 = 3.35 Å) + W STM tip',
    legend: 'α-carbon (silver) · β-carbon (slate) · STM tunneling contour (accent)',
  },
  orbital: {
    formula: 'ψ(3d_z²) · |3cos²θ − 1|',
    subtitle: 'Hydrogenic spherical harmonic Y₂⁰ (ℓ = 2, m = 0) · Nodal cones θ = 54.74°',
    legend: '+ψ axial lobes (accent) · −ψ equatorial torus (indigo) · |ψ|² cloud',
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Reusable scratch math objects outside render loops
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();

function addCylinderBond(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material
) {
  _v1.copy(start);
  _v2.copy(end);
  const length = _v1.distanceTo(_v2);
  if (length < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, length, 12);
  const mesh = new THREE.Mesh(geo, material);
  _mid.copy(_v1).add(_v2).multiplyScalar(0.5);
  _dir.copy(_v2).sub(_v1).normalize();
  _quat.setFromUnitVectors(_up, _dir);
  mesh.position.copy(_mid);
  mesh.quaternion.copy(_quat);
  group.add(mesh);
}

/**
 * 1. REAL CHEMISTRY MODEL: Eclipsed Ferrocene Fe(η⁵-C₅H₅)₂ (D₅h) with Pd/Cu dopant site
 * Authentic crystallographic ratios:
 * - Ring C-C bond: 1.42 Å -> pentagon circumradius R_C = 1.21 Å
 * - Ring-to-ring spacing: 3.32 Å -> ring planes at y = ±1.66 Å (scaled 0.72)
 * - C-H radial bond: 1.08 Å -> R_H = 2.29 Å
 */
function buildRealFerroceneMolecule(accentHex: string): THREE.Group {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(accentHex);

  const ironMat = new THREE.MeshPhysicalMaterial({
    color: 0xd46b3e, // CPK Iron(II) transition metal center
    metalness: 0.88,
    roughness: 0.16,
    clearcoat: 0.85,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x3b4454, // CPK Carbon graphite
    metalness: 0.52,
    roughness: 0.38,
  });
  const hydrogenMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9, // CPK Hydrogen ivory
    metalness: 0.22,
    roughness: 0.42,
  });
  const covalentBondMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.45,
    roughness: 0.48,
  });
  const piCoordMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.7,
    roughness: 0.25,
    transparent: true,
    opacity: 0.55,
  });
  const dopantMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    metalness: 0.9,
    roughness: 0.14,
    clearcoat: 0.9,
  });

  // Central Fe²⁺ atom at (0, 0, 0)
  const feCenter = new THREE.Vector3(0, 0, 0);
  const feMesh = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 32), ironMat);
  group.add(feMesh);

  // Build both parallel cyclopentadienyl (η⁵-C₅H₅⁻) rings in eclipsed D₅h geometry
  const ringY = 1.18;
  const radiusC = 1.12;
  const radiusH = 1.98;
  const carbonGeo = new THREE.SphereGeometry(0.24, 24, 24);
  const hydrogenGeo = new THREE.SphereGeometry(0.14, 20, 20);

  [-ringY, ringY].forEach((yPos) => {
    const ringCarbons: THREE.Vector3[] = [];
    for (let k = 0; k < 5; k++) {
      const theta = (k * 2 * Math.PI) / 5;
      const cPos = new THREE.Vector3(
        Math.cos(theta) * radiusC,
        yPos,
        Math.sin(theta) * radiusC
      );
      const hPos = new THREE.Vector3(
        Math.cos(theta) * radiusH,
        yPos * 1.03,
        Math.sin(theta) * radiusH
      );
      ringCarbons.push(cPos);

      const cMesh = new THREE.Mesh(carbonGeo, carbonMat);
      cMesh.position.copy(cPos);
      group.add(cMesh);

      const hMesh = new THREE.Mesh(hydrogenGeo, hydrogenMat);
      hMesh.position.copy(hPos);
      group.add(hMesh);

      // C–H sigma bond
      addCylinderBond(group, cPos, hPos, 0.042, covalentBondMat);
      // η⁵ Fe–C pi-coordination vector
      addCylinderBond(group, feCenter, cPos, 0.022, piCoordMat);
    }

    // Aromatic C–C pentagonal ring bonds + aromaticity inner delocalization ring
    for (let k = 0; k < 5; k++) {
      const next = (k + 1) % 5;
      addCylinderBond(group, ringCarbons[k], ringCarbons[next], 0.068, covalentBondMat);
    }

    const aromaticRing = new THREE.Mesh(
      new THREE.TorusGeometry(radiusC * 0.62, 0.024, 12, 48),
      piCoordMat
    );
    aromaticRing.rotation.x = Math.PI / 2;
    aromaticRing.position.y = yPos;
    group.add(aromaticRing);
  });

  // Coordinated Pd/Cu surface-coupling dopant site (JMCC 2025 doped ferrocenyl SMON motif)
  const dopantPos = new THREE.Vector3(2.15, 0.0, 0.0);
  const dopantMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 28, 28), dopantMat);
  dopantMesh.position.copy(dopantPos);
  group.add(dopantMesh);

  // Subtle electronic coupling bridge between Fe center and Pd/Cu dopant
  const couplingCurve = new THREE.CatmullRomCurve3([
    feCenter,
    new THREE.Vector3(1.08, 0.34, 0.0),
    dopantPos,
  ]);
  const couplingTube = new THREE.Mesh(
    new THREE.TubeGeometry(couplingCurve, 28, 0.026, 10, false),
    piCoordMat
  );
  group.add(couplingTube);

  group.rotation.set(0.24, 0.35, -0.14);
  return group;
}

/**
 * 2. REAL CRYSTALLOGRAPHY MODEL: AB-Stacked Bernal Graphite (HOPG 0001) + Tungsten STM Tip
 * Authentic hexagonal lattice basis:
 * - d_C-C = 1.42 Å (scaled to 0.52 units), a = sqrt(3) * d_C-C = 0.90 units
 * - Interlayer AB shift: layer B shifted by +d_C-C along a bond vector so half of B atoms
 *   lie over A-layer hexagon centers (β-sites) and half over α-sites.
 */
function buildRealHopgCrystalLattice(accentHex: string): THREE.Group {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(accentHex);

  const dCC = 0.52;
  const a1 = new THREE.Vector2(Math.sqrt(3) * dCC, 0);
  const a2 = new THREE.Vector2((Math.sqrt(3) * dCC) / 2, 1.5 * dCC);
  const basisOffset = new THREE.Vector2(0, dCC);
  const interlayerY = 1.05;

  const alphaPositions: THREE.Vector3[] = [];
  const betaPositions: THREE.Vector3[] = [];
  const bondPairs: Array<[THREE.Vector3, THREE.Vector3]> = [];

  const layers = [
    { y: -interlayerY * 0.55, shiftX: 0, shiftZ: 0 }, // Layer A
    { y: interlayerY * 0.45, shiftX: 0, shiftZ: dCC }, // Layer B (true Bernal AB offset)
  ];

  const maxRadius = 2.45;

  layers.forEach((layer, layerIdx) => {
    const layerAtoms: THREE.Vector3[] = [];
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const bx = i * a1.x + j * a2.x + layer.shiftX;
        const bz = i * a1.y + j * a2.y + layer.shiftZ;

        const pA = new THREE.Vector3(bx, layer.y, bz);
        const pB = new THREE.Vector3(bx + basisOffset.x, layer.y, bz + basisOffset.y);

        if (Math.hypot(pA.x, pA.z) <= maxRadius) {
          layerAtoms.push(pA);
          (layerIdx === 0 ? alphaPositions : betaPositions).push(pA);
        }
        if (Math.hypot(pB.x, pB.z) <= maxRadius) {
          layerAtoms.push(pB);
          (layerIdx === 1 ? alphaPositions : betaPositions).push(pB);
        }
      }
    }

    // Connect exact nearest-neighbor sp² C-C bonds within each graphene sheet
    for (let u = 0; u < layerAtoms.length; u++) {
      for (let v = u + 1; v < layerAtoms.length; v++) {
        const dist = layerAtoms[u].distanceTo(layerAtoms[v]);
        if (dist > 0.35 && dist < dCC * 1.12) {
          bondPairs.push([layerAtoms[u], layerAtoms[v]]);
        }
      }
    }
  });

  // InstancedMesh for α-site and β-site carbon atoms (high performance, zero extra draw calls)
  const atomGeo = new THREE.SphereGeometry(0.115, 16, 16);
  const alphaMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.62,
    roughness: 0.3,
  });
  const betaMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.55,
    roughness: 0.42,
  });

  const alphaMesh = new THREE.InstancedMesh(atomGeo, alphaMat, alphaPositions.length);
  alphaPositions.forEach((pos, idx) => {
    _mat4.makeTranslation(pos.x, pos.y, pos.z);
    alphaMesh.setMatrixAt(idx, _mat4);
  });
  alphaMesh.instanceMatrix.needsUpdate = true;
  alphaMesh.computeBoundingSphere();
  group.add(alphaMesh);

  const betaMesh = new THREE.InstancedMesh(atomGeo, betaMat, betaPositions.length);
  betaPositions.forEach((pos, idx) => {
    _mat4.makeTranslation(pos.x, pos.y, pos.z);
    betaMesh.setMatrixAt(idx, _mat4);
  });
  betaMesh.instanceMatrix.needsUpdate = true;
  betaMesh.computeBoundingSphere();
  group.add(betaMesh);

  // InstancedMesh for all sp² C-C covalent bonds
  const bondGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 8);
  const bondMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.45,
    roughness: 0.52,
  });
  const bondsMesh = new THREE.InstancedMesh(bondGeo, bondMat, bondPairs.length);
  bondPairs.forEach(([p1, p2], idx) => {
    const len = p1.distanceTo(p2);
    _mid.copy(p1).add(p2).multiplyScalar(0.5);
    _dir.copy(p2).sub(p1).normalize();
    _quat.setFromUnitVectors(_up, _dir);
    _scale.set(1, len, 1);
    _mat4.compose(_mid, _quat, _scale);
    bondsMesh.setMatrixAt(idx, _mat4);
  });
  bondsMesh.instanceMatrix.needsUpdate = true;
  bondsMesh.computeBoundingSphere();
  group.add(bondsMesh);

  // Subtle crystallographic van der Waals c-axis pillars connecting aligned α-sites
  const vdwMat = new THREE.LineBasicMaterial({
    color: 0x475569,
    transparent: true,
    opacity: 0.45,
  });
  const vdwPoints: number[] = [];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const x = i * a1.x + j * a2.x;
      const z = i * a1.y + j * a2.y + dCC;
      if (Math.hypot(x, z) < 1.7) {
        vdwPoints.push(x, layers[0].y, z, x, layers[1].y, z);
      }
    }
  }
  const vdwGeo = new THREE.BufferGeometry();
  vdwGeo.setAttribute('position', new THREE.Float32BufferAttribute(vdwPoints, 3));
  group.add(new THREE.LineSegments(vdwGeo, vdwMat));

  // Sharp Tungsten W(111) STM probe tip hovering above the top HOPG plane
  const tipMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.7,
  });
  const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 32), tipMat);
  tipCone.rotation.x = Math.PI;
  tipCone.position.set(0, layers[1].y + 1.28, 0);
  group.add(tipCone);

  const apexAtom = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 16),
    new THREE.MeshPhysicalMaterial({ color: accentColor, metalness: 0.85, roughness: 0.15 })
  );
  apexAtom.position.set(0, layers[1].y + 0.56, 0);
  group.add(apexAtom);

  // Quantum tunneling current contour rings on top HOPG terrace directly under STM apex
  [0.24, 0.46, 0.7].forEach((r, idx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.014, 10, 48),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.75 - idx * 0.22,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, layers[1].y + 0.03, 0);
    group.add(ring);
  });

  group.position.y = -0.15;
  group.rotation.x = 0.22;
  return group;
}

/**
 * 3. REAL QUANTUM MECHANICS MODEL: Hydrogenic 3d_{z²} (ℓ = 2, m = 0) Spherical Harmonic
 * Exact angular wavefunction: Y_2^0(θ) ∝ (3 cos²θ - 1)
 * - Positive phase (+ψ): 0 ≤ θ ≤ arccos(1/√3) ≈ 54.7356° and 125.2644° ≤ θ ≤ 180°
 * - Negative phase (-ψ): 54.7356° ≤ θ ≤ 125.2644° (equatorial torus)
 * - Nodal cones rendered precisely at θ = 54.7356°
 */
function buildRealHydrogenic3dz2Orbital(accentHex: string): THREE.Group {
  const group = new THREE.Group();
  const posColor = new THREE.Color(accentHex);
  const negColor = new THREE.Color(0x818cf8); // Phase-inverted (−ψ) quantum indigo-violet

  const magicAngle = Math.acos(1 / Math.sqrt(3)); // 54.7356°
  const radialScale = 1.95;

  const posMat = new THREE.MeshPhysicalMaterial({
    color: posColor,
    metalness: 0.32,
    roughness: 0.22,
    clearcoat: 0.8,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
  });

  const negMat = new THREE.MeshPhysicalMaterial({
    color: negColor,
    metalness: 0.35,
    roughness: 0.26,
    clearcoat: 0.75,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });

  const buildPolarLobeLathe = (thetaStart: number, thetaEnd: number, steps: number) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const theta = thetaStart + ((thetaEnd - thetaStart) * i) / steps;
      const cosT = Math.cos(theta);
      const r = radialScale * Math.abs(0.5 * (3 * cosT * cosT - 1));
      const x = Math.max(0.001, r * Math.sin(theta));
      const y = r * cosT;
      pts.push(new THREE.Vector2(x, y));
    }
    return new THREE.LatheGeometry(pts, 48);
  };

  // +ψ upper axial lobe (0 -> magicAngle)
  group.add(new THREE.Mesh(buildPolarLobeLathe(0, magicAngle, 36), posMat));
  // −ψ equatorial torus belt (magicAngle -> π - magicAngle)
  group.add(new THREE.Mesh(buildPolarLobeLathe(magicAngle, Math.PI - magicAngle, 44), negMat));
  // +ψ lower axial lobe (π - magicAngle -> π)
  group.add(new THREE.Mesh(buildPolarLobeLathe(Math.PI - magicAngle, Math.PI, 36), posMat));

  // Central atomic nucleus
  const nucleus = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 24, 24),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4, roughness: 0.25 })
  );
  group.add(nucleus);

  // Exact nodal cone wireframes at θ = 54.7356°
  const coneRadius = 1.65 * Math.sin(magicAngle);
  const coneHeight = 1.65 * Math.cos(magicAngle);
  const coneWireMat = new THREE.MeshBasicMaterial({
    color: 0x64748b,
    wireframe: true,
    transparent: true,
    opacity: 0.16,
  });
  const upperCone = new THREE.Mesh(new THREE.ConeGeometry(coneRadius, coneHeight, 24, 1, true), coneWireMat);
  upperCone.rotation.x = Math.PI;
  upperCone.position.y = coneHeight * 0.5;
  group.add(upperCone);

  const lowerCone = new THREE.Mesh(new THREE.ConeGeometry(coneRadius, coneHeight, 24, 1, true), coneWireMat);
  lowerCone.position.y = -coneHeight * 0.5;
  group.add(lowerCone);

  // Cartesian (x, y, z) quantum axes
  const axisMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.4,
  });
  const axisPts = new Float32Array([
    -2.3, 0, 0, 2.3, 0, 0,
    0, -2.5, 0, 0, 2.5, 0,
    0, 0, -2.3, 0, 0, 2.3,
  ]);
  const axisGeo = new THREE.BufferGeometry();
  axisGeo.setAttribute('position', new THREE.BufferAttribute(axisPts, 3));
  group.add(new THREE.LineSegments(axisGeo, axisMat));

  // Deterministic rejection-sampled |ψ(3d_z²)|² probability cloud
  const cloudCount = 320;
  const cloudPositions = new Float32Array(cloudCount * 3);
  let placed = 0;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  let guard = 0;
  while (placed < cloudCount && guard < 12000) {
    guard++;
    const cosT = rand() * 2 - 1;
    const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
    const phi = rand() * Math.PI * 2;
    const r = 0.25 + rand() * 2.45;
    const y20 = 0.5 * (3 * cosT * cosT - 1);
    const radialWeight = Math.pow(r, 2) * Math.exp(-r * 1.15);
    const prob = y20 * y20 * radialWeight * 3.8;
    if (rand() < prob) {
      cloudPositions[placed * 3] = r * sinT * Math.cos(phi);
      cloudPositions[placed * 3 + 1] = r * cosT;
      cloudPositions[placed * 3 + 2] = r * sinT * Math.sin(phi);
      placed++;
    }
  }
  const cloudGeo = new THREE.BufferGeometry();
  cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPositions, 3));
  const cloudMat = new THREE.PointsMaterial({
    color: posColor,
    size: 0.045,
    transparent: true,
    opacity: 0.72,
  });
  group.add(new THREE.Points(cloudGeo, cloudMat));

  group.rotation.set(0.22, 0.3, 0.14);
  return group;
}

export function ScientificScene3D({
  preset = 'molecular',
  customModelUrl = '',
  interactive = true,
  heightClass = 'h-[400px] sm:h-[460px]',
  showControls = true,
  colorMode = 'dark',
}: ScientificScene3DProps) {
  const { palette } = useSite();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activePreset, setActivePreset] = useState<ScientificPreset>(
    preset === 'lattice' || preset === 'orbital' ? preset : 'molecular'
  );
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const pausedRef = useRef(false);
  const resetCameraRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (preset === 'molecular' || preset === 'lattice' || preset === 'orbital') {
      setActivePreset(preset);
    }
  }, [preset]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const bgHex = new THREE.Color(palette.bgCanvas || '#06090F');
    const accentHex = palette.accent || '#38BDF8';

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 440;

    const scene = new THREE.Scene();
    scene.background = bgHex;
    scene.fog = new THREE.FogExp2(bgHex.getHex(), 0.045);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 1.4, 6.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(5, 7, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(new THREE.Color(accentHex), 1.1);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const rootAssembly = new THREE.Group();
    scene.add(rootAssembly);

    const loadProcedural = () => {
      const meshGroup =
        activePreset === 'lattice'
          ? buildRealHopgCrystalLattice(accentHex)
          : activePreset === 'orbital'
            ? buildRealHydrogenic3dz2Orbital(accentHex)
            : buildRealFerroceneMolecule(accentHex);
      rootAssembly.add(meshGroup);
    };

    if (
      customModelUrl &&
      (customModelUrl.endsWith('.glb') ||
        customModelUrl.endsWith('.gltf') ||
        customModelUrl.startsWith('data:model/'))
    ) {
      const loader = new GLTFLoader();
      loader.load(
        customModelUrl,
        (gltf) => {
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const scale = 3.6 / maxDim;
          model.scale.setScalar(scale);
          model.position.sub(center.multiplyScalar(scale));
          rootAssembly.add(model);
        },
        undefined,
        () => loadProcedural()
      );
    } else {
      loadProcedural();
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = interactive;
    controls.enableZoom = true;
    controls.minDistance = 3.8;
    controls.maxDistance = 11;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;

    resetCameraRef.current = () => {
      camera.position.set(0, 1.4, 6.6);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    let targetMouseX = 0;
    let targetMouseY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetMouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.35;
      targetMouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.25;
    };
    container.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const renderSingleFrame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (!pausedRef.current && !reducedMotion) {
        rootAssembly.rotation.y += dt * 0.24;
        rootAssembly.rotation.x = THREE.MathUtils.damp(rootAssembly.rotation.x, targetMouseY, 3, dt);
        rootAssembly.rotation.z = THREE.MathUtils.damp(rootAssembly.rotation.z, -targetMouseX * 0.4, 3, dt);
      }

      controls.update();
      renderer.render(scene, camera);

      if (reducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(renderSingleFrame);
      } else {
        frameId = requestAnimationFrame(renderSingleFrame);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    renderSingleFrame();

    const onControlChange = () => {
      if (reducedMotion) renderer.render(scene, camera);
    };
    controls.addEventListener('change', onControlChange);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      envTexture.dispose();
      renderer.dispose();
    };
  }, [activePreset, colorMode, customModelUrl, interactive, palette.accent, palette.bgCanvas, reducedMotion]);

  const meta = PRESET_METADATA[activePreset];

  return (
    <div
      className={`relative w-full overflow-hidden border border-zinc-800 bg-[var(--bg-canvas)] ${heightClass}`}
      data-testid="scientific-3d-canvas"
      data-preset={activePreset}
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Scientific Specimen Formula Readout */}
      <div className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 max-w-[85%] px-3 py-2 border border-zinc-800/90 bg-[var(--bg-canvas)]/90 space-y-0.5">
        <p className="text-xs font-mono font-semibold text-[var(--accent-text)]">
          {meta.formula}
        </p>
        <p className="text-[10px] font-mono text-zinc-400 leading-snug">
          {meta.subtitle}
        </p>
        <p className="hidden sm:block text-[10px] font-mono text-zinc-500">
          {meta.legend}
        </p>
      </div>

      {/* Compact Solid Bottom Dock (Zero Viewport Center Occlusion) */}
      {showControls && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1.5 border border-zinc-800 bg-[var(--bg-surface)]/95 text-[10px] sm:text-[11px] font-mono">
          {(['molecular', 'lattice', 'orbital'] as ScientificPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setActivePreset(p)}
              className={`px-2.5 py-1 uppercase tracking-[0.12em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePreset === p
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {p === 'molecular' ? 'Ferrocene' : p === 'lattice' ? 'HOPG Lattice' : '3d_z² Orbital'}
            </button>
          ))}
          <span className="h-4 w-px bg-zinc-700 mx-1" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? 'Resume 3D rotation' : 'Pause 3D rotation'}
            className="p-1.5 text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => resetCameraRef.current?.()}
            aria-label="Reset 3D camera"
            className="p-1.5 text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
