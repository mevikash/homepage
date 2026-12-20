import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pause, Play, VolumeX } from 'lucide-react';
import { resolveAssetUrl } from './SectionRenderer.tsx';

/**
 * Architectural 6px registration corner brackets dynamically colored via active theme accent.
 */
export function CornerBrackets({
  size = 'sm',
  inset = 'inset-3',
}: {
  size?: 'xs' | 'sm';
  inset?: string;
  tone?: 'amber' | 'cyan';
}) {
  const dim = size === 'xs' ? 'w-1.5 h-1.5' : 'w-2 h-2';
  return (
    <div className={`pointer-events-none absolute ${inset} z-10`} aria-hidden="true">
      <span className={`absolute top-0 left-0 ${dim} bg-[var(--accent)]`} />
      <span className={`absolute top-0 right-0 ${dim} bg-[var(--accent)]`} />
      <span className={`absolute bottom-0 left-0 ${dim} bg-[var(--accent)]`} />
      <span className={`absolute bottom-0 right-0 ${dim} bg-[var(--accent)]`} />
    </div>
  );
}

/**
 * Smooth opacity-only scroll reveal frame (avoids transform containing-block traps).
 */
export function ScrollRevealFrame({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;

    const rect = el.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.96) {
      setVisible(false);
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className={`transition-opacity duration-500 ${
        visible ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export interface ChapterItem {
  id: string;
  index: string;
  label: string;
}

/**
 * Fixed right-edge vertical scroll chapter index rail.
 */
export function ScrollChapterRail({ chapters }: { chapters: ChapterItem[] }) {
  const [activeId, setActiveId] = useState<string>(chapters[0]?.id || '');

  useEffect(() => {
    if (chapters.length === 0) return;

    const updateActive = () => {
      const marker = window.scrollY + window.innerHeight * 0.35;
      let current = chapters[0].id;
      for (const ch of chapters) {
        const el = document.querySelector<HTMLElement>(`[data-section-id="${ch.id}"]`);
        if (el && el.offsetTop <= marker) {
          current = ch.id;
        }
      }
      setActiveId(current);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    return () => window.removeEventListener('scroll', updateActive);
  }, [chapters]);

  if (chapters.length < 2) return null;

  return (
    <aside
      aria-label="Page section index"
      className="hidden xl:flex fixed right-3 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5 select-none"
    >
      {chapters.map((ch) => {
        const isActive = activeId === ch.id;
        return (
          <button
            key={ch.id}
            type="button"
            title={`${ch.index} — ${ch.label}`}
            onClick={() => {
              const target = document.querySelector<HTMLElement>(`[data-section-id="${ch.id}"]`);
              target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="group flex items-center gap-2 py-0.5 text-right focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <span
              className={`px-2 py-0.5 text-[10px] font-mono tracking-[0.16em] uppercase transition-all duration-200 bg-[var(--bg-canvas)]/90 border border-zinc-800 ${
                isActive
                  ? 'opacity-0 group-hover:opacity-100 2xl:opacity-100 text-[var(--accent-text)] font-semibold'
                  : 'opacity-0 group-hover:opacity-100 text-zinc-300'
              }`}
            >
              {ch.index} — {ch.label}
            </span>
            <span
              className={`text-[9px] font-mono tabular-nums ${
                isActive ? 'text-[var(--accent-text)] font-semibold' : 'text-zinc-500'
              }`}
            >
              {ch.index}
            </span>
            <span
              className={`h-px transition-all duration-300 ${
                isActive
                  ? 'w-5 bg-[var(--accent)]'
                  : 'w-2.5 bg-zinc-600 group-hover:w-4 group-hover:bg-zinc-300'
              }`}
            />
          </button>
        );
      })}
    </aside>
  );
}

export interface MotionReel {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  videoUrl: string;
  posterUrl: string;
  metric: string;
}

export const DEFAULT_MOTION_REELS: MotionReel[] = [
  {
    id: 'lattice-beam',
    index: '01',
    title: 'Atomic Access. Redefined.',
    subtitle:
      'Probing ferrocenyl molecular monolayers, palladium/copper doping states, and electronic band-gap tunability on HOPG substrates at sub-nanometer precision.',
    videoUrl: '/media/ambient-lattice-beam.mp4',
    posterUrl: '/src/assets/images/mevikash_cryo_lab_backdrop_1796725959537.jpg',
    metric: 'STM · C-AFM · 0.1 Å Z-Resolution',
  },
  {
    id: 'stm-scan',
    index: '02',
    title: 'Tunneling Spectroscopy In Motion.',
    subtitle:
      'Bridging Tersoff–Hamann quantum tunneling formalism with raw current-voltage (I–V) sweeps to map local electronic density of states.',
    videoUrl: '/media/ambient-stm-scan.mp4',
    posterUrl: '/src/assets/images/mevikash_ferrocenyl_monolayer_1796637938074.jpg',
    metric: 'Tersoff–Hamann · dI/dV Spectroscopy',
  },
  {
    id: 'lorenz-field',
    index: '03',
    title: 'Computational Dynamics & Solvers.',
    subtitle:
      'High-throughput Fortran, Python, and WebGL simulations spanning 3D Lorenz chaotic trajectories, 2D Ising phase transitions, and solvation energetics.',
    videoUrl: '/media/ambient-lorenz-field.mp4',
    posterUrl: '/src/assets/images/mevikash_attractor_spin_field_1796637939706.jpg',
    metric: 'RK4 · Monte Carlo Ising · DFT',
  },
];

/**
 * Disciplined, compact ambient laboratory motion stage with adaptive theme tokens.
 */
export function AmbientVideoBand({
  customVideoUrl,
  headingOverride,
  subtitleOverride,
}: {
  customVideoUrl?: string;
  headingOverride?: string;
  subtitleOverride?: string;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const reels = DEFAULT_MOTION_REELS.map((reel, idx) =>
    idx === 0 && customVideoUrl ? { ...reel, videoUrl: customVideoUrl } : reel
  );
  const activeReel = reels[activeIdx] || reels[0];

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  }, [playing, activeIdx]);

  return (
    <div
      className="relative w-full min-h-[440px] lg:min-h-[490px] overflow-hidden bg-[var(--bg-canvas)] text-white border-y border-zinc-900"
      data-testid="ambient-video-band"
    >
      <video
        key={activeReel.videoUrl}
        ref={videoRef}
        src={resolveAssetUrl(activeReel.videoUrl)}
        poster={resolveAssetUrl(activeReel.posterUrl)}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        className="absolute inset-0 w-full h-full object-cover opacity-55 transition-opacity duration-700"
      />

      <div
        className="absolute inset-0 bg-gradient-to-r from-[var(--bg-canvas)]/94 via-[var(--bg-canvas)]/65 to-[var(--bg-canvas)]/84"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[var(--bg-canvas)] via-transparent to-[var(--bg-canvas)]/65"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8 py-12 lg:py-16 min-h-[440px] lg:min-h-[490px] flex flex-col justify-between gap-8">
        {/* Top Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-2.5 text-[11px] font-mono tracking-[0.16em] uppercase text-zinc-400">
            <span className="text-[var(--accent-text)]">01 · LABORATORY MOTION STAGE</span>
            <span aria-hidden="true">/</span>
            <span className="text-zinc-300">{activeReel.metric}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-mono text-zinc-400 mr-1">
              <VolumeX className="w-3.5 h-3.5" />
              <span>AMBIENT LOOP</span>
            </span>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause background video' : 'Play background video'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.14em] border border-zinc-700 bg-[var(--bg-canvas)]/85 text-zinc-200 hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors cursor-pointer"
            >
              {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
          </div>
        </div>

        {/* Center-Left Editorial Headline & Right Reel Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-end">
          <div className="md:col-span-7 space-y-4">
            <h2 className="font-display text-[clamp(1.85rem,4vw,3.15rem)] font-medium tracking-[-0.03em] leading-[1.06] text-white">
              {activeIdx === 0 && headingOverride ? headingOverride : activeReel.title}
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl font-normal">
              {activeIdx === 0 && subtitleOverride ? subtitleOverride : activeReel.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                to="/research"
                className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-mono uppercase tracking-[0.15em] border border-[var(--accent-border)] bg-[var(--bg-canvas)]/80 text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>How It Works</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-4 py-2 text-[11px] font-mono uppercase tracking-[0.15em] border border-zinc-700 bg-[var(--bg-canvas)]/80 text-zinc-200 hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Get In Touch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="md:col-span-5 grid grid-cols-1 gap-2">
            {reels.map((reel, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={reel.id}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setPlaying(true);
                  }}
                  className={`relative text-left px-3.5 py-3 border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--bg-surface)]/95 text-white'
                      : 'border-zinc-800/90 bg-[var(--bg-canvas)]/75 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-mono tracking-[0.14em] uppercase truncate">
                      <span className={selected ? 'text-[var(--accent-text)]' : 'text-zinc-500'}>
                        {reel.index}
                      </span>{' '}
                      · {reel.title.replace(/\.$/, '')}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500 whitespace-nowrap shrink-0">
                      {selected ? 'PLAYING' : 'SELECT'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
