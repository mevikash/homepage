import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ThemeConfig } from '../db/schema.ts';
import {
  DEFAULT_SCIENTIFIC_ACCENT,
  DEFAULT_SCIENTIFIC_BG,
  applyPaletteToDocument,
  computeAdaptivePalette,
  persistThemeCache,
  readInitialThemeCache,
  type AdaptivePaletteInput,
  type AdaptivePaletteTokens,
} from '../lib/themeEngine.ts';

export interface PublicNavItem {
  id: number;
  label: string;
  slug: string;
  url: string;
  parentId: number | null;
  location: string;
  sortOrder: number;
  isVisible: boolean;
  openInNewTab: boolean;
}

export interface PublicSocialAccount {
  id: number;
  platform: string;
  label: string;
  url: string;
  icon: string;
  sortOrder: number;
}

export interface PublicPageSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  layoutType: string;
  isIndexable: boolean;
  seoTitle: string;
  seoDescription: string;
  ogImage: string;
  canonicalUrl: string;
  publishedAt: string | null;
}

export interface SiteBootstrapData {
  settings: {
    profile?: Record<string, string>;
    identity?: Record<string, string | boolean>;
    hero3d?: Record<string, string | boolean>;
  };
  navigation: PublicNavItem[];
  socials: PublicSocialAccount[];
  theme: { id: number; name: string; config: ThemeConfig } | null;
  pages: PublicPageSummary[];
  liveCounts: {
    publishedPages: number;
    publications: number;
    researchProjects: number;
    articles: number;
  };
}

interface SiteContextValue {
  site: SiteBootstrapData | null;
  loading: boolean;
  error: string | null;
  colorMode: 'light' | 'dark';
  palette: AdaptivePaletteTokens;
  toggleColorMode: () => void;
  setColorMode: (mode: 'light' | 'dark') => void;
  previewPalette: (input: AdaptivePaletteInput) => AdaptivePaletteTokens;
  applyBootstrapData: (data: SiteBootstrapData) => void;
  refreshSite: () => Promise<void>;
  applyDynamicSeo: (meta: {
    title?: string;
    description?: string;
    canonicalUrl?: string;
    noIndex?: boolean;
  }) => void;
}

const BOOTSTRAP_CACHE_KEY = 'mevikash_bootstrap_cache_v1';

const SiteContext = createContext<SiteContextValue | null>(null);

function getInitialPalette(): AdaptivePaletteTokens {
  const cached = readInitialThemeCache();
  if (cached?.palette?.accent) {
    return cached.palette;
  }
  return computeAdaptivePalette({
    accentColor: DEFAULT_SCIENTIFIC_ACCENT,
    backgroundDark: DEFAULT_SCIENTIFIC_BG,
    defaultMode: 'dark',
  });
}

function getInitialBootstrap(): SiteBootstrapData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BOOTSTRAP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SiteBootstrapData;
    return parsed?.settings ? parsed : null;
  } catch {
    return null;
  }
}

export function dismissInitialBootLoader(): void {
  if (typeof window === 'undefined') return;
  const fn = (window as unknown as { __dismissMeVikashLoader__?: () => void }).__dismissMeVikashLoader__;
  if (typeof fn === 'function') fn();
}

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [site, setSite] = useState<SiteBootstrapData | null>(() => getInitialBootstrap());
  const [loading, setLoading] = useState(() => getInitialBootstrap() === null);
  const [error, setError] = useState<string | null>(null);
  const [colorMode, setColorModeState] = useState<'light' | 'dark'>(() => getInitialPalette().mode);
  const [palette, setPalette] = useState<AdaptivePaletteTokens>(() => getInitialPalette());

  const applyColorModeClass = useCallback((mode: 'light' | 'dark') => {
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, []);

  const setColorMode = useCallback(
    (mode: 'light' | 'dark') => {
      setColorModeState(mode);
      applyColorModeClass(mode);
    },
    [applyColorModeClass]
  );

  const toggleColorMode = useCallback(() => {
    setColorModeState('dark');
    applyColorModeClass('dark');
  }, [applyColorModeClass]);

  const previewPalette = useCallback(
    (input: AdaptivePaletteInput): AdaptivePaletteTokens => {
      const next = computeAdaptivePalette(input);
      setPalette(next);
      applyPaletteToDocument(next);
      setColorMode(next.mode);
      return next;
    },
    [setColorMode]
  );

  const applyThemeTokens = useCallback(
    (theme: SiteBootstrapData['theme']) => {
      const cfg = theme?.config;
      const root = document.documentElement;
      const nextPalette = computeAdaptivePalette({
        accentColor: cfg?.accentColor || DEFAULT_SCIENTIFIC_ACCENT,
        backgroundDark: cfg?.backgroundDark || DEFAULT_SCIENTIFIC_BG,
        backgroundLight: cfg?.backgroundLight || '#F6F8FB',
        defaultMode: cfg?.defaultMode === 'light' ? 'light' : 'dark',
      });
      const pageMaxWidth = cfg?.pageWidth || '1360px';
      setPalette(nextPalette);
      applyPaletteToDocument(nextPalette);
      setColorMode(nextPalette.mode);
      root.style.setProperty('--page-max-width', pageMaxWidth);

      persistThemeCache({
        themeId: theme?.id ?? null,
        themeName: theme?.name || 'Custom Theme',
        palette: nextPalette,
        pageMaxWidth,
        updatedAt: Date.now(),
      });
    },
    [setColorMode]
  );

  const applyFavicon = useCallback((faviconUrl?: string) => {
    if (!faviconUrl) return;
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = faviconUrl;
  }, []);

  const applyBootstrapData = useCallback(
    (data: SiteBootstrapData) => {
      setError(null);
      setSite(data);
      applyThemeTokens(data.theme);
      if (data.settings?.identity?.faviconUrl) {
        applyFavicon(String(data.settings.identity.faviconUrl));
      }
      setLoading(false);
      try {
        window.localStorage.setItem(BOOTSTRAP_CACHE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage quota issues
      }
    },
    [applyFavicon, applyThemeTokens]
  );

  const siteRef = React.useRef<SiteBootstrapData | null>(null);
  siteRef.current = site;

  const applyDynamicSeo = useCallback(
    (meta: { title?: string; description?: string; canonicalUrl?: string; noIndex?: boolean }) => {
      const identity = siteRef.current?.settings?.identity;
      const siteTitle = String(identity?.siteTitle || 'meVikash — Vikash Meghwal');
      const finalTitle = !meta.title
        ? siteTitle
        : meta.title.includes(siteTitle)
        ? meta.title
        : `${meta.title} — ${siteTitle}`;
      document.title = finalTitle;

      const desc = meta.description || String(identity?.siteDescription || '');
      const setMetaTag = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
        let el = document.querySelector<HTMLMetaElement>(selector);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute(attr, key);
          document.head.appendChild(el);
        }
        el.content = content;
      };

      if (desc) {
        setMetaTag('meta[name="description"]', 'name', 'description', desc);
        setMetaTag('meta[property="og:description"]', 'property', 'og:description', desc);
        setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', desc);
      }
      setMetaTag('meta[property="og:title"]', 'property', 'og:title', finalTitle);
      setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', finalTitle);

      const allowIndexing = identity?.allowSearchIndexing !== false && !meta.noIndex;
      setMetaTag('meta[name="robots"]', 'name', 'robots', allowIndexing ? 'index, follow' : 'noindex, nofollow');

      const canonical = meta.canonicalUrl || `${window.location.origin}${window.location.pathname}`;
      let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = canonical;
    },
    []
  );

  const refreshSite = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/public/bootstrap');
      if (!res.ok) {
        throw new Error('Failed to load site configuration');
      }
      const data = (await res.json()) as SiteBootstrapData;
      applyBootstrapData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load website configuration.');
      setLoading(false);
    }
  }, [applyBootstrapData]);

  useEffect(() => {
    const initial = readInitialThemeCache();
    if (initial?.palette) {
      applyPaletteToDocument(initial.palette);
      applyColorModeClass(initial.palette.mode);
      if (initial.pageMaxWidth) {
        document.documentElement.style.setProperty('--page-max-width', initial.pageMaxWidth);
      }
    }
    // PublicPage loads /api/public/bundle/:slug which calls applyBootstrapData in ONE request.
    // On non-PublicPage routes (e.g. /admin, /private-vault, /articles/*), fetch bootstrap directly.
    const path = window.location.pathname;
    if (
      path.startsWith('/admin') ||
      path.startsWith('/private-vault') ||
      path.startsWith('/articles/')
    ) {
      void refreshSite().finally(() => {
        dismissInitialBootLoader();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SiteContext.Provider
      value={{
        site,
        loading,
        error,
        colorMode,
        palette,
        toggleColorMode,
        setColorMode,
        previewPalette,
        applyBootstrapData,
        refreshSite,
        applyDynamicSeo,
      }}
    >
      {children}
    </SiteContext.Provider>
  );
}

export function useSite(): SiteContextValue {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('useSite must be used inside SiteProvider');
  return ctx;
}
