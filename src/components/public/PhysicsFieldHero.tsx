import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowDown, ArrowRight, Download } from 'lucide-react';
import { resolveAssetUrl } from './SectionRenderer.tsx';

interface PhysicsFieldHeroProps {
  fullName: string;
  academicTitle: string;
  university: string;
  department: string;
  shortBio: string;
  specialization?: string;
  portraitUrl: string;
  cvUrl: string;
  backgroundVideoUrl?: string;
}

const DEFAULT_CRYO_BACKDROP =
  '/src/assets/images/mevikash_cryo_lab_backdrop_1796725959537.jpg';

/**
 * Evaluates a normalized Tersoff-Hamann differential conductance (dI/dV)/(I/V)
 * spectrum with HOMO (-0.82 eV), Fermi-level dopant state (+0.18 eV), and
 * LUMO (+0.96 eV) Lorentzian resonances for ferrocenyl molecular monolayers.
 */
function evaluateNormalizedSts(energyEv: number): number {
  const lorentz = (e: number, center: number, gamma: number, weight: number) =>
    (weight * gamma * gamma) / ((e - center) * (e - center) + gamma * gamma);
  return (
    0.16 +
    lorentz(energyEv, -0.82, 0.24, 0.78) +
    lorentz(energyEv, 0.18, 0.18, 0.44) +
    lorentz(energyEv, 0.96, 0.26, 0.86)
  );
}

export function PhysicsFieldHero({
  fullName,
  academicTitle,
  university,
  department,
  shortBio,
  portraitUrl,
  cvUrl,
}: PhysicsFieldHeroProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Clean serious landing backdrop by default; optional real STS conductance curve overlay
  const [showStsOverlay, setShowStsOverlay] = useState(false);
  // Real STM sample bias voltage (V_b) initialized to 0.50 V (replaces kT 1.2)
  const [biasVoltage, setBiasVoltage] = useState(0.5);

  const handleScrollDown = () => {
    const nextSection = document.querySelector<HTMLElement>('[data-testid="ambient-video-band"]');
    if (nextSection) {
      nextSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const heroHeight = containerRef.current?.offsetHeight || window.innerHeight;
    window.scrollTo({ top: heroHeight, behavior: 'smooth' });
  };

  const conciseManifesto = shortBio.split('. ')[0].endsWith('.')
    ? shortBio.split('. ')[0]
    : `${shortBio.split('. ')[0]}.`;

  const stsData = useMemo(() => {
    const samples: Array<{ e: number; val: number; x: number; y: number }> = [];
    const count = 80;
    for (let i = 0; i <= count; i++) {
      const e = -1.5 + (i / count) * 3.0;
      const val = evaluateNormalizedSts(e);
      const x = (i / count) * 1000;
      const y = 210 - Math.min(1.15, val) * 155;
      samples.push({ e, val, x, y });
    }
    const pathD = samples
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
    const areaD = `${pathD} L1000,220 L0,220 Z`;
    const activeVal = evaluateNormalizedSts(biasVoltage);
    const markerX = ((biasVoltage + 1.5) / 3.0) * 1000;
    const markerY = 210 - Math.min(1.15, activeVal) * 155;
    return { pathD, areaD, activeVal, markerX, markerY };
  }, [biasVoltage]);

  return (
    <div
      ref={containerRef}
      data-testid="physics-field-hero"
      data-sts-overlay={showStsOverlay ? 'visible' : 'hidden'}
      data-bias-v={biasVoltage.toFixed(2)}
      className="relative w-full min-h-[580px] sm:min-h-[620px] lg:min-h-[calc(100vh-4rem)] max-h-[860px] overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between border-b border-zinc-900"
    >
      {/* Clean Serious UHV Surface Science Laboratory Backdrop Image */}
      <img
        src={resolveAssetUrl(DEFAULT_CRYO_BACKDROP)}
        alt="Ultra-high vacuum surface science and scanning tunneling microscopy research laboratory"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 38%, var(--accent-glow), rgba(6, 9, 15, 0.80) 68%)',
        }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/45 to-[var(--bg-canvas)]/82"
        aria-hidden="true"
      />

      {/* Optional Real Tersoff-Hamann STS Differential Conductance Overlay (Hidden by Default) */}
      {showStsOverlay && (
        <div
          data-testid="sts-spectrum-overlay"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-24 top-20 flex items-center justify-center px-6 sm:px-12 opacity-85"
        >
          <svg
            viewBox="0 0 1000 225"
            className="w-full max-w-[1160px] h-48 sm:h-64 overflow-visible"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="stsAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {/* Fermi level vertical reference line (E = 0 eV) */}
            <line
              x1="500"
              y1="10"
              x2="500"
              y2="215"
              stroke="rgba(148,163,184,0.35)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
            <line
              x1="0"
              y1="210"
              x2="1000"
              y2="210"
              stroke="rgba(148,163,184,0.28)"
              strokeWidth="1"
            />
            <path d={stsData.areaD} fill="url(#stsAreaFill)" />
            <path
              d={stsData.pathD}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
            />
            {/* Active bias cursor */}
            <line
              x1={stsData.markerX}
              y1="15"
              x2={stsData.markerX}
              y2="210"
              stroke="var(--accent)"
              strokeOpacity="0.65"
              strokeWidth="1.2"
            />
            <circle
              cx={stsData.markerX}
              cy={stsData.markerY}
              r="5"
              fill="var(--accent)"
              stroke="#06090F"
              strokeWidth="2"
            />
            <text
              x="508"
              y="26"
              fill="rgba(203,213,225,0.72)"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              E_F (0.00 eV)
            </text>
            <text
              x="220"
              y="44"
              fill="rgba(203,213,225,0.65)"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
            >
              HOMO (-0.82 eV)
            </text>
            <text
              x="790"
              y="44"
              fill="rgba(203,213,225,0.65)"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
            >
              LUMO (+0.96 eV)
            </text>
          </svg>
        </div>
      )}

      {/* Top Subtle Institutional Strip (Uniform across Desktop, Tablet & Mobile) */}
      <div className="relative z-10 mx-auto w-full max-w-[1360px] px-5 sm:px-8 pt-5 sm:pt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono tracking-[0.16em] uppercase text-zinc-400 min-w-0">
          <span className="text-[var(--accent-text)] shrink-0">00 · meVikash</span>
          <span aria-hidden="true" className="shrink-0">/</span>
          <span className="truncate">{department}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowStsOverlay((v) => !v)}
          data-testid="sts-overlay-toggle"
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.14em] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showStsOverlay
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
              : 'border-[var(--accent-border)] bg-[var(--bg-canvas)]/85 text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>{showStsOverlay ? 'Hide STS Curve' : 'STS Spectrum'}</span>
        </button>
      </div>

      {/* Centered Editorial Identity & Actions (Consistent Proportions Across All Viewports) */}
      <div className="relative z-10 mx-auto w-full max-w-[1040px] px-5 sm:px-8 py-8 sm:py-10 flex-1 flex flex-col items-center justify-center text-center space-y-5">
        <div className="inline-flex items-center justify-center gap-3 max-w-full">
          <img
            src={resolveAssetUrl(portraitUrl)}
            alt={fullName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover object-top border border-[var(--accent-border)] shrink-0"
          />
          <p className="text-[10px] sm:text-xs font-mono tracking-[0.18em] uppercase text-zinc-300 text-left sm:text-center">
            {academicTitle}{' '}
            <span className="text-[var(--accent-text)] mx-1">·</span>{' '}
            {university}
          </p>
        </div>

        <h1 className="font-display text-[clamp(2.35rem,6vw,4.85rem)] font-semibold tracking-[-0.03em] leading-[1.02] text-white">
          {fullName}
        </h1>

        <p className="font-display text-[clamp(1.05rem,2.1vw,1.45rem)] font-normal tracking-[-0.01em] text-zinc-200 leading-relaxed max-w-2xl">
          {conciseManifesto}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
          <Link
            to="/research"
            className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-[11px] sm:text-xs font-mono uppercase tracking-[0.15em] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <span>Explore Research</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            to={cvUrl || '/cv'}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[11px] sm:text-xs font-mono uppercase tracking-[0.15em] border border-zinc-700 bg-[var(--bg-canvas)]/85 text-zinc-100 hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Curriculum Vitae</span>
          </Link>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[11px] sm:text-xs font-mono uppercase tracking-[0.15em] border border-zinc-800 bg-[var(--bg-canvas)]/85 text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <span>Get In Touch</span>
          </Link>
        </div>
      </div>

      {/* Bottom Tri-Column Scientific Calibration Bar (Consistent Across Devices) */}
      <div className="relative z-10 mx-auto w-full max-w-[1360px] px-5 sm:px-8 pb-5 sm:pb-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-3 pt-3.5 border-t border-zinc-800/80">
          {/* Left: Tersoff-Hamann STM Tunneling Relation (Replaces dv = -gamma v dt) */}
          <div className="text-[10px] sm:text-[11px] font-mono leading-relaxed text-zinc-400 text-center sm:text-left">
            <p className="text-zinc-200">
              I(V) ∝ ∫<sub>0</sub><sup>eV</sup> ρ<sub>s</sub>(E<sub>F</sub> + ε) · T(ε, V, z) dε
            </p>
            <p className="text-[10px] text-zinc-500">
              Tersoff–Hamann STS · (dI/dV)/(I/V) ={' '}
              <span className="text-[var(--accent-text)] tabular-nums">
                {stsData.activeVal.toFixed(2)}
              </span>{' '}
              arb. units
            </p>
          </div>

          {/* Center: Working Scroll Button */}
          <div className="flex justify-center order-last sm:order-none">
            <button
              type="button"
              onClick={handleScrollDown}
              aria-label="Scroll to next section"
              data-testid="hero-scroll-btn"
              className="group inline-flex flex-col items-center justify-center gap-1 px-4 py-1 text-[10px] font-mono tracking-[0.26em] uppercase text-zinc-400 hover:text-[var(--accent-text)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <span>Scroll</span>
              <ArrowDown className="w-3.5 h-3.5 text-[var(--accent-text)] group-hover:translate-y-1 transition-transform duration-200" />
            </button>
          </div>

          {/* Right: Calibrated STM Bias Voltage Slider (Replaces kT 1.2) */}
          <div className="flex items-center justify-center sm:justify-end gap-2.5">
            <label
              htmlFor="hero-bias-slider"
              className="text-[11px] font-mono text-zinc-400 whitespace-nowrap"
            >
              V<sub>bias</sub>
            </label>
            <input
              id="hero-bias-slider"
              type="range"
              min={-1.5}
              max={1.5}
              step={0.05}
              value={biasVoltage}
              onChange={(e) => {
                setBiasVoltage(Number(e.target.value));
                if (!showStsOverlay) setShowStsOverlay(true);
              }}
              aria-label="STM sample bias voltage slider"
              className="w-28 sm:w-32 cursor-pointer"
              style={{ accentColor: 'var(--accent)' }}
            />
            <span className="text-[11px] font-mono tabular-nums text-[var(--accent-text)] w-14 text-right whitespace-nowrap">
              {biasVoltage >= 0 ? `+${biasVoltage.toFixed(2)}` : biasVoltage.toFixed(2)} V
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
