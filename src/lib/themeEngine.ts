export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface AdaptivePaletteInput {
  accentColor?: string;
  backgroundDark?: string;
  backgroundLight?: string;
  defaultMode?: 'dark' | 'light';
}

export interface AdaptivePaletteTokens {
  mode: 'dark' | 'light';
  accent: string;
  accentText: string;
  accentHover: string;
  accentFg: string;
  accentSoft: string;
  accentBorder: string;
  accentGlow: string;
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  contrastAccentOnCanvas: number;
  contrastFgOnAccent: number;
}

export interface CuratedScientificPalette {
  id: string;
  name: string;
  subtitle: string;
  accentColor: string;
  backgroundDark: string;
  defaultMode: 'dark' | 'light';
}

export const DEFAULT_SCIENTIFIC_ACCENT = '#38BDF8';
export const DEFAULT_SCIENTIFIC_BG = '#06090F';

export const CURATED_SCIENTIFIC_PALETTES: CuratedScientificPalette[] = [
  {
    id: 'cryo-cyan',
    name: 'Cryo Cyan Precision',
    subtitle: 'Calibrated steel-blue on deep UHV obsidian',
    accentColor: '#38BDF8',
    backgroundDark: '#06090F',
    defaultMode: 'dark',
  },
  {
    id: 'emerald-laser',
    name: 'Emerald Spectroscopy',
    subtitle: 'Optical laser emerald on carbon slate',
    accentColor: '#10B981',
    backgroundDark: '#060B0A',
    defaultMode: 'dark',
  },
  {
    id: 'cobalt-sapphire',
    name: 'Cobalt Sapphire',
    subtitle: 'Deep academic sapphire on midnight obsidian',
    accentColor: '#60A5FA',
    backgroundDark: '#060811',
    defaultMode: 'dark',
  },
  {
    id: 'quantum-violet',
    name: 'Quantum Violet',
    subtitle: 'Ultraviolet harmonic accent on dark graphite',
    accentColor: '#A78BFA',
    backgroundDark: '#08070F',
    defaultMode: 'dark',
  },
  {
    id: 'titanium-silver',
    name: 'Titanium Monochrome',
    subtitle: 'Instrument platinum-silver on matte charcoal',
    accentColor: '#CBD5E1',
    backgroundDark: '#07080B',
    defaultMode: 'dark',
  },
  {
    id: 'crimson-optics',
    name: 'Helium-Neon Crimson',
    subtitle: '632.8 nm He-Ne laser accent on obsidian',
    accentColor: '#FB7185',
    backgroundDark: '#0B0609',
    defaultMode: 'dark',
  },
];

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function normalizeHex(input: string | undefined, fallback: string): string {
  const raw = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1];
    const g = raw[2];
    const b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function hexToRgb(hex: string): RgbColor {
  const clean = normalizeHex(hex, DEFAULT_SCIENTIFIC_ACCENT).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

export function relativeLuminance(rgb: RgbColor): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function pickBestContrastForeground(bgHex: string): string {
  const darkText = '#05080D';
  const lightText = '#FFFFFF';
  return contrastRatio(bgHex, darkText) >= contrastRatio(bgHex, lightText) ? darkText : lightText;
}

/**
 * Ensures the accent text color achieves at least 4.5:1 WCAG AA contrast
 * against the active canvas background by gently lifting/deepening luminance.
 */
export function ensureReadableAccentText(accentHex: string, canvasHex: string, isDarkCanvas: boolean): string {
  let candidate = normalizeHex(accentHex, DEFAULT_SCIENTIFIC_ACCENT);
  const target = isDarkCanvas ? '#FFFFFF' : '#05080D';
  for (let step = 0; step < 12; step++) {
    if (contrastRatio(candidate, canvasHex) >= 4.6) {
      return candidate;
    }
    candidate = mixHex(candidate, target, 0.14);
  }
  return candidate;
}

export function computeAdaptivePalette(input: AdaptivePaletteInput): AdaptivePaletteTokens {
  const mode: 'dark' | 'light' = input.defaultMode === 'light' ? 'light' : 'dark';
  const accent = normalizeHex(input.accentColor, DEFAULT_SCIENTIFIC_ACCENT);
  const rawCanvas =
    mode === 'dark'
      ? normalizeHex(input.backgroundDark, DEFAULT_SCIENTIFIC_BG)
      : normalizeHex(input.backgroundLight, '#F6F8FB');

  // Subtle <5% hue-harmonized structural surfaces
  const bgCanvas = rawCanvas;
  const bgSurface =
    mode === 'dark'
      ? mixHex(mixHex(bgCanvas, '#FFFFFF', 0.032), accent, 0.025)
      : mixHex(mixHex(bgCanvas, '#000000', 0.022), accent, 0.02);
  const bgElevated =
    mode === 'dark'
      ? mixHex(mixHex(bgCanvas, '#FFFFFF', 0.06), accent, 0.035)
      : '#FFFFFF';
  const borderSubtle =
    mode === 'dark'
      ? mixHex(mixHex(bgCanvas, '#FFFFFF', 0.14), accent, 0.06)
      : mixHex(mixHex(bgCanvas, '#000000', 0.12), accent, 0.05);

  const accentText = ensureReadableAccentText(accent, bgCanvas, mode === 'dark');
  const accentHover =
    mode === 'dark' ? mixHex(accent, '#FFFFFF', 0.18) : mixHex(accent, '#000000', 0.16);
  const accentFg = pickBestContrastForeground(accent);

  const { r, g, b } = hexToRgb(accent);
  const accentSoft = `rgba(${r}, ${g}, ${b}, ${mode === 'dark' ? '0.13' : '0.10'})`;
  const accentBorder = `rgba(${r}, ${g}, ${b}, ${mode === 'dark' ? '0.52' : '0.45'})`;
  const accentGlow = `rgba(${r}, ${g}, ${b}, ${mode === 'dark' ? '0.09' : '0.06'})`;

  return {
    mode,
    accent,
    accentText,
    accentHover,
    accentFg,
    accentSoft,
    accentBorder,
    accentGlow,
    bgCanvas,
    bgSurface,
    bgElevated,
    borderSubtle,
    textPrimary: mode === 'dark' ? '#F4F6FA' : '#0B1220',
    textSecondary: mode === 'dark' ? '#CBD5E1' : '#334155',
    textMuted: mode === 'dark' ? '#94A3B8' : '#64748B',
    contrastAccentOnCanvas: contrastRatio(accentText, bgCanvas),
    contrastFgOnAccent: contrastRatio(accentFg, accent),
  };
}

export function applyPaletteToDocument(tokens: AdaptivePaletteTokens): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--accent-color', tokens.accent);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-text', tokens.accentText);
  root.style.setProperty('--accent-hover', tokens.accentHover);
  root.style.setProperty('--accent-fg', tokens.accentFg);
  root.style.setProperty('--accent-soft', tokens.accentSoft);
  root.style.setProperty('--accent-border', tokens.accentBorder);
  root.style.setProperty('--accent-glow', tokens.accentGlow);
  root.style.setProperty('--bg-canvas', tokens.bgCanvas);
  root.style.setProperty('--bg-surface', tokens.bgSurface);
  root.style.setProperty('--bg-elevated', tokens.bgElevated);
  root.style.setProperty('--border-subtle', tokens.borderSubtle);
  root.style.setProperty('--text-primary', tokens.textPrimary);
  root.style.setProperty('--text-secondary', tokens.textSecondary);
  root.style.setProperty('--text-muted', tokens.textMuted);
}

export const THEME_CACHE_KEY = 'mevikash_theme_cache_v1';

export interface CachedThemePayload {
  themeId: number | null;
  themeName: string;
  palette: AdaptivePaletteTokens;
  pageMaxWidth: string;
  updatedAt?: number;
}

export function persistThemeCache(payload: CachedThemePayload): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(payload));
    (window as unknown as { __MEVIKASH_THEME__?: CachedThemePayload }).__MEVIKASH_THEME__ = payload;
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function readInitialThemeCache(): CachedThemePayload | null {
  if (typeof window === 'undefined') return null;
  const ssrInjected = (window as unknown as { __MEVIKASH_THEME__?: CachedThemePayload }).__MEVIKASH_THEME__;
  if (ssrInjected?.palette?.accent) {
    return ssrInjected;
  }
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedThemePayload;
    return parsed?.palette?.accent ? parsed : null;
  } catch {
    return null;
  }
}

