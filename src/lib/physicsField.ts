/**
 * Pure Langevin optical-trap particle & deformable potential surface engine.
 * Decoupled from DOM/Canvas so physics invariants can be unit-tested deterministically.
 */

export interface ParticleBead {
  id: number;
  x: number; // normalized [-1, 1]
  y: number; // normalized [-1, 1]
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  radius: number;
  accent: boolean; // amber vs luminous silver bead
  depth: number;
}

export interface OpticalTrapCursor {
  x: number;
  y: number;
  active: boolean;
}

export interface FieldSimulationState {
  particles: ParticleBead[];
  temperature: number; // base kT (0.2 - 3.0)
  meltBoost: number; // extra thermal energy decaying exponentially after click
  elapsed: number;
}

// 5x7 crisp pixel bitmap glyphs for uppercase letters & space
const GLYPHS: Record<string, string[]> = {
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  A: ['00100', '01010', '10001', '11111', '10001', '10001', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates deterministic particle equilibrium sites spelling `label` across normalized space.
 */
export function buildGlyphParticles(label: string, ambientCount = 44): ParticleBead[] {
  const text = label.toUpperCase().trim() || 'MEVIKASH';
  const colsPerChar = text.split('').map((ch) => (GLYPHS[ch] ? GLYPHS[ch][0].length : 3));
  const spacing = 1.6;
  const totalCols =
    colsPerChar.reduce((acc, w) => acc + w, 0) + Math.max(0, text.length - 1) * spacing;

  const spanX = 1.48; // occupies [-0.74, +0.74] horizontally
  const spanY = 0.36; // centered vertically slightly above midline
  const offsetY = -0.06;

  const beads: ParticleBead[] = [];
  let cursorCol = 0;
  let id = 0;

  for (let ci = 0; ci < text.length; ci++) {
    const ch = text[ci];
    const pattern = GLYPHS[ch] || GLYPHS[' '];
    const charW = pattern[0].length;

    for (let row = 0; row < pattern.length; row++) {
      for (let col = 0; col < charW; col++) {
        if (pattern[row][col] === '1') {
          // Place 2 clustered beads per active glyph pixel for rich scientific bead density
          for (let sub = 0; sub < 2; sub++) {
            const n1 = seededNoise(id * 3.17 + 1.1) - 0.5;
            const n2 = seededNoise(id * 7.31 + 2.9) - 0.5;
            const normX = ((cursorCol + col + n1 * 0.42) / totalCols - 0.5) * spanX;
            const normY = ((row + n2 * 0.42) / 6 - 0.5) * spanY + offsetY;
            beads.push({
              id,
              x: normX + n1 * 0.04,
              y: normY + n2 * 0.04,
              vx: 0,
              vy: 0,
              homeX: normX,
              homeY: normY,
              radius: 1.5 + seededNoise(id * 5.13) * 1.4,
              accent: id % 9 === 0,
              depth: 0.4 + seededNoise(id * 9.7) * 0.6,
            });
            id++;
          }
        }
      }
    }
    cursorCol += charW + spacing;
  }

  // Add subtle orbital/boundary ambient beads around the perimeter
  for (let i = 0; i < ambientCount; i++) {
    const angle = (i / ambientCount) * Math.PI * 2;
    const radX = 0.72 + seededNoise(i * 13.3 + 5) * 0.24;
    const radY = 0.48 + seededNoise(i * 19.7 + 3) * 0.36;
    const hx = Math.cos(angle) * radX;
    const hy = Math.sin(angle) * radY;
    beads.push({
      id: id++,
      x: hx,
      y: hy,
      vx: 0,
      vy: 0,
      homeX: hx,
      homeY: hy,
      radius: 1.1 + seededNoise(i * 4.3) * 1.2,
      accent: i % 7 === 0,
      depth: 0.2 + seededNoise(i * 6.1) * 0.5,
    });
  }

  return beads;
}

export function createFieldSimulation(label = 'VIKASH MEGHWAL', initialTemp = 1.2): FieldSimulationState {
  return {
    particles: buildGlyphParticles(label),
    temperature: initialTemp,
    meltBoost: 0,
    elapsed: 0,
  };
}

/**
 * Triggers a thermal melt impulse that scatters beads before they smoothly anneal back.
 */
export function triggerThermalMelt(state: FieldSimulationState, burstEnergy = 6.5): void {
  state.meltBoost = Math.min(10, state.meltBoost + burstEnergy);
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    const angle = seededNoise(i * 11.7 + state.elapsed * 17.3) * Math.PI * 2;
    const speed = 0.45 + seededNoise(i * 23.1 + state.elapsed) * 0.95;
    p.vx += Math.cos(angle) * speed;
    p.vy += Math.sin(angle) * speed;
  }
}

/**
 * Advances Langevin dynamics by dt seconds:
 *   dv = -gamma * v dt - grad V(r, t) dt + sqrt(2 * gamma * kT_eff) dW
 */
export function stepFieldSimulation(
  state: FieldSimulationState,
  cursor: OpticalTrapCursor,
  dt: number,
  randomFn: () => number = Math.random
): void {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  state.elapsed += safeDt;
  // Exponential annealing decay of melt burst
  state.meltBoost *= Math.exp(-safeDt * 1.35);
  if (state.meltBoost < 0.01) state.meltBoost = 0;

  const effTemp = Math.max(0.1, state.temperature + state.meltBoost);
  const gamma = 4.6;
  const springK = 14.5;
  const trapDepth = 0.22;
  const trapSigmaSq = 0.032; // sigma ~ 0.18 in normalized coords
  const noiseScale = Math.sqrt(2 * gamma * effTemp * safeDt) * 0.042;

  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];

    // Harmonic site restoring force: -k (r - r_site)
    let fx = -springK * (p.x - p.homeX);
    let fy = -springK * (p.y - p.homeY);

    // Gaussian optical trap attraction toward cursor: -grad(-A exp(-d^2 / sigma^2))
    if (cursor.active) {
      const dx = p.x - cursor.x;
      const dy = p.y - cursor.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < trapSigmaSq * 9) {
        const gauss = Math.exp(-d2 / trapSigmaSq);
        const factor = (2 * trapDepth * gauss) / trapSigmaSq;
        fx -= factor * dx;
        fy -= factor * dy;
      }
    }

    // Approximate Gaussian white noise via uniform sum
    const nx = (randomFn() + randomFn() - 1) * noiseScale;
    const ny = (randomFn() + randomFn() - 1) * noiseScale;

    p.vx += (-gamma * p.vx + fx) * safeDt + nx;
    p.vy += (-gamma * p.vy + fy) * safeDt + ny;

    // Velocity clamp for numerical stability
    const maxV = 3.2;
    if (p.vx > maxV) p.vx = maxV;
    else if (p.vx < -maxV) p.vx = -maxV;
    if (p.vy > maxV) p.vy = maxV;
    else if (p.vy < -maxV) p.vy = -maxV;

    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
  }
}

/**
 * Evaluates normalized potential surface depression V(x, y) for the 3D wireframe mesh.
 */
export function evaluatePotentialWell(
  gx: number,
  gy: number,
  cursor: OpticalTrapCursor,
  elapsed: number,
  meltBoost: number
): number {
  let depth = 0;

  // Ambient subtle thermal harmonic ripple
  depth += Math.sin(gx * 5.2 + elapsed * 0.9) * Math.cos(gy * 4.8 - elapsed * 0.7) * (0.012 + meltBoost * 0.004);

  // Central wordmark trough well
  if (Math.abs(gx) < 0.78 && Math.abs(gy + 0.06) < 0.24) {
    const cx = Math.cos(((gx / 0.78) * Math.PI) / 2);
    const cy = Math.cos((((gy + 0.06) / 0.24) * Math.PI) / 2);
    depth += cx * cy * 0.055;
  }

  // Deep localized optical trap depression under cursor
  if (cursor.active) {
    const dx = gx - cursor.x;
    const dy = gy - cursor.y;
    const d2 = dx * dx + dy * dy;
    depth += 0.19 * Math.exp(-d2 / 0.026);
  }

  return depth;
}

/**
 * Formats Armatrix-style architectural footer document date stamp: "DOC . MM . DD . YY"
 */
export function formatDocDateStamp(date: Date = new Date()): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `DOC . ${mm} . ${dd} . ${yy}`;
}

/**
 * Formats a live laboratory 24-hour digital clock readout: "HH:MM:SS"
 */
export function formatLiveClock(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}
