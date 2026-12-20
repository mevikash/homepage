import crypto from 'node:crypto';
import { asc, desc, eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  articles,
  calendarEvents,
  mediaAssets,
  navigationItems,
  pages,
  portfolioProjects,
  publications,
  researchProjects,
  siteSettings,
  socialAccounts,
  themes,
  timelineRecords,
  type ThemeConfig,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import {
  DEFAULT_SCIENTIFIC_ACCENT,
  DEFAULT_SCIENTIFIC_BG,
  computeAdaptivePalette,
  type AdaptivePaletteTokens,
} from '../lib/themeEngine.ts';

const CACHE_TTL_MS = 30_000;
const SCHEDULED_CHECK_INTERVAL_MS = 30_000;
const MAX_MEDIA_CACHE_ENTRIES = 16;

interface CacheEntry<T> {
  value: T;
  etag: string;
  expiresAt: number;
}

export interface MediaBinaryEntry {
  buffer: Buffer;
  mimeType: string;
  etag: string;
}

export interface CachedThemeInjection {
  themeId: number | null;
  themeName: string;
  palette: AdaptivePaletteTokens;
  pageMaxWidth: string;
  cssBlock: string;
  safeJsonScript: string;
}

let lastScheduledCheckAt = 0;
let bootstrapCache: CacheEntry<Record<string, unknown>> | null = null;
let themeInjectionCache: CacheEntry<CachedThemeInjection> | null = null;
const collectionCache = new Map<string, CacheEntry<unknown>>();
const pageCache = new Map<string, CacheEntry<unknown>>();
const mediaCache = new Map<number, MediaBinaryEntry>();

function makeEtag(payload: string): string {
  return `"${crypto.createHash('sha1').update(payload).digest('hex').slice(0, 16)}"`;
}

export function shouldRunScheduledPromotion(): boolean {
  const now = Date.now();
  if (now - lastScheduledCheckAt < SCHEDULED_CHECK_INTERVAL_MS) {
    return false;
  }
  lastScheduledCheckAt = now;
  return true;
}

export function invalidatePublicCache(): void {
  bootstrapCache = null;
  themeInjectionCache = null;
  collectionCache.clear();
  pageCache.clear();
  mediaCache.clear();
  lastScheduledCheckAt = 0;
}

function safeJsonForInlineScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildThemeCssBlock(palette: AdaptivePaletteTokens, pageMaxWidth: string): string {
  return `:root{--accent-color:${palette.accent};--accent:${palette.accent};--accent-text:${palette.accentText};--accent-hover:${palette.accentHover};--accent-fg:${palette.accentFg};--accent-soft:${palette.accentSoft};--accent-border:${palette.accentBorder};--accent-glow:${palette.accentGlow};--bg-canvas:${palette.bgCanvas};--bg-surface:${palette.bgSurface};--bg-elevated:${palette.bgElevated};--border-subtle:${palette.borderSubtle};--text-primary:${palette.textPrimary};--text-secondary:${palette.textSecondary};--text-muted:${palette.textMuted};--page-max-width:${pageMaxWidth};color-scheme:${palette.mode};}html,body{background-color:${palette.bgCanvas};color:${palette.textPrimary};}`;
}

/**
 * Replaces multi-megabyte inline data: URIs inside public settings payloads with
 * fast binary media endpoint URLs so /api/public/bootstrap stays ~2 KB.
 */
async function sanitizeSettingsMediaUrls(
  settingsMap: Record<string, Record<string, unknown>>
): Promise<void> {
  const targets: Array<{ key: string; field: string; role: string }> = [
    { key: 'profile', field: 'portraitUrl', role: 'profile' },
    { key: 'identity', field: 'logoUrl', role: 'logo' },
    { key: 'identity', field: 'faviconUrl', role: 'favicon' },
    { key: 'hero3d', field: 'customModelUrl', role: 'model3d' },
  ];

  const needsLookup = targets.some((t) => {
    const val = settingsMap[t.key]?.[t.field];
    return typeof val === 'string' && val.startsWith('data:');
  });
  if (!needsLookup) return;

  const assets = await db
    .select({
      id: mediaAssets.id,
      assetRole: mediaAssets.assetRole,
      createdAt: mediaAssets.createdAt,
      url: mediaAssets.url,
    })
    .from(mediaAssets);

  for (const t of targets) {
    const raw = settingsMap[t.key]?.[t.field];
    if (typeof raw !== 'string' || !raw.startsWith('data:')) continue;
    const match =
      assets.find((a) => a.url === raw) || assets.find((a) => a.assetRole === t.role);
    if (match) {
      const version = match.createdAt ? new Date(match.createdAt).getTime() : 1;
      settingsMap[t.key] = {
        ...settingsMap[t.key],
        [t.field]: `/api/public/media/${match.id}?v=${version}`,
      };
    } else {
      settingsMap[t.key] = {
        ...settingsMap[t.key],
        [t.field]: `/api/public/setting-media/${t.key}/${t.field}`,
      };
    }
  }
}

export function buildThemeInjection(
  themeRow: { id: number; name: string; config: ThemeConfig } | null
): CachedThemeInjection {
  const cfg = themeRow?.config;
  const palette = computeAdaptivePalette({
    accentColor: cfg?.accentColor || DEFAULT_SCIENTIFIC_ACCENT,
    backgroundDark: cfg?.backgroundDark || DEFAULT_SCIENTIFIC_BG,
    backgroundLight: cfg?.backgroundLight || '#F6F8FB',
    defaultMode: cfg?.defaultMode === 'light' ? 'light' : 'dark',
  });
  const pageMaxWidth = cfg?.pageWidth || '1360px';
  const cssBlock = buildThemeCssBlock(palette, pageMaxWidth);
  const payload = {
    themeId: themeRow?.id ?? null,
    themeName: themeRow?.name || 'Cryo Cyan Precision',
    config: cfg || null,
    palette,
    pageMaxWidth,
    updatedAt: Date.now(),
  };
  return {
    themeId: payload.themeId,
    themeName: payload.themeName,
    palette,
    pageMaxWidth,
    cssBlock,
    safeJsonScript: safeJsonForInlineScript(payload),
  };
}

export async function getCachedThemeInjection(): Promise<CachedThemeInjection> {
  const now = Date.now();
  if (themeInjectionCache && themeInjectionCache.expiresAt > now) {
    return themeInjectionCache.value;
  }

  try {
    await ensureDatabaseSeeded();
    const activeThemes = await db
      .select({ id: themes.id, name: themes.name, config: themes.config })
      .from(themes)
      .where(eq(themes.isActive, true))
      .limit(1);

    const injection = buildThemeInjection(activeThemes[0] || null);
    themeInjectionCache = {
      value: injection,
      etag: makeEtag(injection.cssBlock),
      expiresAt: now + CACHE_TTL_MS,
    };
    return injection;
  } catch (err) {
    console.error('Theme HTML injection lookup failed:', err);
    return buildThemeInjection(null);
  }
}

export async function injectThemeIntoHtml(html: string): Promise<string> {
  const injection = await getCachedThemeInjection();
  const tag = `<style id="mevikash-ssr-theme">${injection.cssBlock}</style><script id="mevikash-ssr-theme-data">window.__MEVIKASH_THEME__=${injection.safeJsonScript};</script>`;
  if (html.includes('<!--MEVIKASH_THEME_INJECT-->')) {
    return html.replace('<!--MEVIKASH_THEME_INJECT-->', tag);
  }
  return html.replace('</head>', `${tag}</head>`);
}

export async function getCachedBootstrap(): Promise<{
  data: Record<string, unknown>;
  etag: string;
}> {
  const now = Date.now();
  if (bootstrapCache && bootstrapCache.expiresAt > now) {
    return { data: bootstrapCache.value, etag: bootstrapCache.etag };
  }

  await ensureDatabaseSeeded();

  const [
    settingsRows,
    navRows,
    socialRows,
    activeThemes,
    pubPages,
    pubPublications,
    pubResearch,
    pubArticles,
  ] = await Promise.all([
    db
      .select({ key: siteSettings.key, value: siteSettings.value })
      .from(siteSettings),
    db
      .select()
      .from(navigationItems)
      .where(eq(navigationItems.isVisible, true))
      .orderBy(asc(navigationItems.sortOrder), asc(navigationItems.id)),
    db
      .select()
      .from(socialAccounts)
      .where(eq(socialAccounts.isVisible, true))
      .orderBy(asc(socialAccounts.sortOrder), asc(socialAccounts.id)),
    db.select().from(themes).where(eq(themes.isActive, true)).limit(1),
    db
      .select({
        id: pages.id,
        slug: pages.slug,
        title: pages.title,
        description: pages.description,
        layoutType: pages.layoutType,
        isIndexable: pages.isIndexable,
        seoTitle: pages.seoTitle,
        seoDescription: pages.seoDescription,
        ogImage: pages.ogImage,
        canonicalUrl: pages.canonicalUrl,
        publishedAt: pages.publishedAt,
      })
      .from(pages)
      .where(eq(pages.status, 'published'))
      .orderBy(asc(pages.id)),
    db.select({ id: publications.id }).from(publications).where(eq(publications.status, 'published')),
    db
      .select({ id: researchProjects.id })
      .from(researchProjects)
      .where(eq(researchProjects.publishStatus, 'published')),
    db
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public'))),
  ]);

  const settingsMap: Record<string, Record<string, unknown>> = {};
  for (const row of settingsRows) {
    if (['profile', 'identity', 'hero3d'].includes(row.key)) {
      settingsMap[row.key] = { ...row.value };
    }
  }
  await sanitizeSettingsMediaUrls(settingsMap);

  const activeTheme = activeThemes[0]
    ? { id: activeThemes[0].id, name: activeThemes[0].name, config: activeThemes[0].config }
    : null;

  const data = {
    settings: settingsMap,
    navigation: navRows,
    socials: socialRows,
    theme: activeTheme,
    pages: pubPages,
    liveCounts: {
      publishedPages: pubPages.length,
      publications: pubPublications.length,
      researchProjects: pubResearch.length,
      articles: pubArticles.length,
    },
  };

  const etag = makeEtag(JSON.stringify(data));
  bootstrapCache = { value: data, etag, expiresAt: now + CACHE_TTL_MS };

  const injection = buildThemeInjection(activeTheme);
  themeInjectionCache = {
    value: injection,
    etag: makeEtag(injection.cssBlock),
    expiresAt: now + CACHE_TTL_MS,
  };

  return { data, etag };
}

export async function getCachedPage(slug: string): Promise<{
  data: unknown | null;
  etag: string;
}> {
  const now = Date.now();
  const cached = pageCache.get(slug);
  if (cached && cached.expiresAt > now) {
    return { data: cached.value, etag: cached.etag };
  }

  await ensureDatabaseSeeded();
  const [page] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.slug, slug), eq(pages.status, 'published')))
    .limit(1);

  if (!page) {
    return { data: null, etag: '' };
  }

  const data = {
    id: page.id,
    slug: page.slug,
    title: page.title,
    description: page.description,
    layoutType: page.layoutType,
    isIndexable: page.isIndexable,
    seoTitle: page.seoTitle,
    seoDescription: page.seoDescription,
    ogImage: page.ogImage,
    canonicalUrl: page.canonicalUrl,
    sections: page.publishedSections,
    publishedAt: page.publishedAt,
  };

  const etag = makeEtag(JSON.stringify(data));
  pageCache.set(slug, { value: data, etag, expiresAt: now + CACHE_TTL_MS });
  return { data, etag };
}

export async function getCachedCollection<T = unknown>(
  key: 'publications' | 'research' | 'portfolio' | 'articles' | 'timeline' | 'calendar'
): Promise<{ data: T; etag: string }> {
  const now = Date.now();
  const cached = collectionCache.get(key);
  if (cached && cached.expiresAt > now) {
    return { data: cached.value as T, etag: cached.etag };
  }

  await ensureDatabaseSeeded();
  let rows: unknown = [];

  if (key === 'publications') {
    rows = await db
      .select()
      .from(publications)
      .where(eq(publications.status, 'published'))
      .orderBy(desc(publications.year), desc(publications.featured), desc(publications.id));
  } else if (key === 'research') {
    rows = await db
      .select()
      .from(researchProjects)
      .where(eq(researchProjects.publishStatus, 'published'))
      .orderBy(desc(researchProjects.featured), desc(researchProjects.id));
  } else if (key === 'portfolio') {
    rows = await db
      .select()
      .from(portfolioProjects)
      .where(eq(portfolioProjects.status, 'published'))
      .orderBy(desc(portfolioProjects.featured), desc(portfolioProjects.id));
  } else if (key === 'articles') {
    rows = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        contentType: articles.contentType,
        excerpt: articles.excerpt,
        category: articles.category,
        tags: articles.tags,
        featuredImage: articles.featuredImage,
        publishedAt: articles.publishedAt,
      })
      .from(articles)
      .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public')))
      .orderBy(desc(articles.publishedAt), desc(articles.id));
  } else if (key === 'timeline') {
    rows = await db
      .select()
      .from(timelineRecords)
      .where(eq(timelineRecords.isPublic, true))
      .orderBy(asc(timelineRecords.sortOrder), desc(timelineRecords.id));
  } else if (key === 'calendar') {
    rows = await db
      .select()
      .from(calendarEvents)
      .where(eq(calendarEvents.visibility, 'public'))
      .orderBy(asc(calendarEvents.startDate));
  }

  const etag = makeEtag(JSON.stringify(rows));
  collectionCache.set(key, { value: rows, etag, expiresAt: now + CACHE_TTL_MS });
  return { data: rows as T, etag };
}

export function decodeDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  if (!dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(5, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.endsWith(';base64');
  const mimeType = (isBase64 ? header.slice(0, -7) : header).trim() || 'application/octet-stream';
  const buffer = isBase64 ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'utf8');
  return { mimeType, buffer };
}

export async function getCachedMediaBinary(id: number): Promise<MediaBinaryEntry | { redirectUrl: string } | null> {
  const cached = mediaCache.get(id);
  if (cached) return cached;

  const [asset] = await db
    .select({
      id: mediaAssets.id,
      mimeType: mediaAssets.mimeType,
      url: mediaAssets.url,
    })
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);

  if (!asset) return null;

  if (!asset.url.startsWith('data:')) {
    return { redirectUrl: asset.url };
  }

  const decoded = decodeDataUrl(asset.url);
  if (!decoded) return null;

  const entry: MediaBinaryEntry = {
    buffer: decoded.buffer,
    mimeType: decoded.mimeType || asset.mimeType || 'application/octet-stream',
    etag: `"media-${id}-${crypto.createHash('sha1').update(decoded.buffer).digest('hex').slice(0, 12)}"`,
  };

  if (mediaCache.size >= MAX_MEDIA_CACHE_ENTRIES) {
    const oldestKey = mediaCache.keys().next().value;
    if (oldestKey !== undefined) mediaCache.delete(oldestKey);
  }
  mediaCache.set(id, entry);
  return entry;
}
