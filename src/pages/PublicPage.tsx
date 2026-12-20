import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import type { PageSection } from '../db/schema.ts';
import {
  type SiteBootstrapData,
  dismissInitialBootLoader,
  useSite,
} from '../contexts/SiteContext.tsx';
import { PublicLayout } from '../components/public/PublicLayout.tsx';
import { MeVikashLoader } from '../components/public/MeVikashLoader.tsx';
import {
  ScrollChapterRail,
  type ChapterItem,
} from '../components/public/ArmatrixFrames.tsx';
import {
  type PublicCollections,
  SectionRenderer,
  resolveAssetUrl,
} from '../components/public/SectionRenderer.tsx';

interface PublishedPageResponse {
  id: number;
  slug: string;
  title: string;
  description: string;
  layoutType: string;
  isIndexable: boolean;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  sections: PageSection[];
  publishedAt: string | null;
}

interface PageBundleResponse {
  bootstrap: SiteBootstrapData;
  page: PublishedPageResponse | null;
  collections: PublicCollections;
}

interface CachedPageEntry {
  page: PublishedPageResponse;
  collections: PublicCollections;
}

const EMPTY_COLLECTIONS: PublicCollections = {
  publications: [],
  research: [],
  articles: [],
  timeline: [],
  calendar: [],
};

const PAGE_VIDEO_MAP: Record<string, string> = {
  research: '/media/ambient-stm-scan.mp4',
  publications: '/media/ambient-lattice-beam.mp4',
  portfolio: '/media/ambient-lorenz-field.mp4',
  about: '/media/ambient-lattice-beam.mp4',
  timeline: '/media/ambient-lorenz-field.mp4',
};

const memoryPageCache = new Map<string, CachedPageEntry>();

function readCachedPage(slug: string): CachedPageEntry | null {
  const mem = memoryPageCache.get(slug);
  if (mem) return mem;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`mevikash_page_v1_${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPageEntry;
    if (parsed?.page?.slug) {
      memoryPageCache.set(slug, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

function writeCachedPage(slug: string, entry: CachedPageEntry): void {
  memoryPageCache.set(slug, entry);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`mevikash_page_v1_${slug}`, JSON.stringify(entry));
  } catch {
    // Ignore quota issues
  }
}

export function PublicPage({ forcedSlug }: { forcedSlug?: string }) {
  const params = useParams();
  const slug = forcedSlug || params.slug || 'home';
  const { applyBootstrapData, applyDynamicSeo } = useSite();

  const initialCache = readCachedPage(slug);
  const [page, setPage] = useState<PublishedPageResponse | null>(initialCache?.page || null);
  const [collections, setCollections] = useState<PublicCollections>(
    initialCache?.collections || EMPTY_COLLECTIONS
  );
  const [loading, setLoading] = useState(initialCache === null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [slug]);

  useEffect(() => {
    let active = true;
    const cached = readCachedPage(slug);
    if (cached) {
      setPage(cached.page);
      setCollections(cached.collections);
      setLoading(false);
      setNotFound(false);
      applyDynamicSeo({
        title: cached.page.seoTitle || cached.page.title,
        description: cached.page.seoDescription || cached.page.description,
        canonicalUrl: cached.page.canonicalUrl || undefined,
        noIndex: !cached.page.isIndexable,
      });
      dismissInitialBootLoader();
    } else {
      setLoading(true);
      setNotFound(false);
    }

    fetch(`/api/public/bundle/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Failed to load page bundle');
        return (await r.json()) as PageBundleResponse;
      })
      .then((bundle) => {
        if (!active) return;
        if (bundle.bootstrap) {
          applyBootstrapData(bundle.bootstrap);
        }
        if (!bundle.page) {
          setNotFound(true);
          setPage(null);
        } else {
          setNotFound(false);
          setPage(bundle.page);
          const nextCollections = bundle.collections || EMPTY_COLLECTIONS;
          setCollections(nextCollections);
          writeCachedPage(slug, { page: bundle.page, collections: nextCollections });
          applyDynamicSeo({
            title: bundle.page.seoTitle || bundle.page.title,
            description: bundle.page.seoDescription || bundle.page.description,
            canonicalUrl: bundle.page.canonicalUrl || undefined,
            noIndex: !bundle.page.isIndexable,
          });
        }
      })
      .catch(() => {
        if (active && !cached) setNotFound(true);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          dismissInitialBootLoader();
        }
      });

    return () => {
      active = false;
    };
  }, [slug, applyBootstrapData, applyDynamicSeo]);

  const isHome = slug === 'home';

  const chapters: ChapterItem[] = useMemo(() => {
    if (!page?.sections) return [];
    return page.sections
      .filter((s) => s.visible)
      .map((s, idx) => ({
        id: s.id,
        index: String(idx).padStart(2, '0'),
        label: s.name.split(' ').slice(0, 2).join(' '),
      }));
  }, [page?.sections]);

  const headerVideo = PAGE_VIDEO_MAP[slug] || '/media/ambient-lattice-beam.mp4';

  return (
    <PublicLayout>
      {loading ? (
        <MeVikashLoader compact label={`Loading /${slug}`} />
      ) : notFound || !page ? (
        <div className="mx-auto max-w-xl px-4 py-28 text-center space-y-5">
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-amber-500">
            HTTP 404 · ARCHIVE NOT FOUND
          </p>
          <h1 className="font-display text-3xl font-semibold text-zinc-950 dark:text-white">
            This page is unpublished or does not exist
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Draft pages remain strictly hidden from the public website until explicitly published from the Admin Studio.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono uppercase tracking-[0.16em] rounded border border-amber-500 text-amber-500 hover:bg-amber-500 hover:text-black transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Home</span>
          </Link>
        </div>
      ) : (
        <>
          {!isHome && (
            <div className="relative overflow-hidden border-b border-zinc-800 bg-[var(--bg-canvas)] text-white">
              <video
                src={resolveAssetUrl(headerVideo)}
                autoPlay
                muted
                loop
                playsInline
                preload="none"
                className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-[var(--bg-canvas)]/95 via-[var(--bg-canvas)]/80 to-[var(--bg-canvas)]/88"
                aria-hidden="true"
              />

              <div className="relative z-10 mx-auto max-w-[1280px] px-6 sm:px-10 py-16 md:py-24 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="space-y-3 max-w-3xl">
                  <p className="text-xs font-mono tracking-[0.2em] text-amber-400">
                    meVikash · /{page.slug} · {page.layoutType.toUpperCase()}
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl md:text-[56px] font-medium tracking-[-0.03em] leading-[1.04] text-white">
                    {page.title}
                  </h1>
                  {page.description && (
                    <p className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-2xl">
                      {page.description}
                    </p>
                  )}
                </div>

                {page.slug === 'cv' && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-[0.16em] rounded border border-amber-500/80 text-amber-400 hover:bg-amber-500 hover:text-black transition-colors whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / Save PDF</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <ScrollChapterRail chapters={chapters} />
          <SectionRenderer sections={page.sections || []} collections={collections} />
        </>
      )}
    </PublicLayout>
  );
}
