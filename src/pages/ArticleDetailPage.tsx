import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PublicLayout } from '../components/public/PublicLayout.tsx';
import { CornerBrackets } from '../components/public/ArmatrixFrames.tsx';
import { resolveAssetUrl } from '../components/public/SectionRenderer.tsx';
import { RichMarkdownLatex } from '../components/RichContent.tsx';
import { useSite } from '../contexts/SiteContext.tsx';

interface ArticleDetail {
  id: number;
  slug: string;
  title: string;
  contentType: string;
  excerpt: string;
  body: string;
  category: string;
  tags: string[];
  featuredImage: string;
  referencesList: string[];
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
}

export function ArticleDetailPage() {
  const { slug } = useParams();
  const { applyDynamicSeo } = useSite();
  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/public/articles/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ArticleDetail | null) => {
        setArticle(data);
        if (data) {
          applyDynamicSeo({
            title: data.seoTitle || data.title,
            description: data.seoDescription || data.excerpt,
          });
        }
      })
      .finally(() => setLoading(false));
  }, [slug, applyDynamicSeo]);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-5 sm:px-8 py-14 md:py-20 space-y-10">
        <Link
          to="/articles"
          className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-zinc-500 hover:text-amber-500 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Articles &amp; Field Notes</span>
        </Link>

        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-9 w-3/4 bg-zinc-300 dark:bg-zinc-900" />
            <div className="h-72 w-full bg-zinc-300 dark:bg-zinc-900" />
          </div>
        ) : !article ? (
          <div className="py-16 text-center space-y-2 border border-zinc-300 dark:border-zinc-800">
            <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-white">
              Article not found
            </h1>
            <p className="text-sm text-zinc-500">
              Private research notes and unpublished drafts are excluded from public routes.
            </p>
          </div>
        ) : (
          <article className="space-y-10">
            <header className="relative space-y-4 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-8 sm:p-10">
              <CornerBrackets size="xs" inset="inset-2.5" />
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-amber-600 dark:text-amber-400">
                <span>{article.category}</span>
                <span aria-hidden="true">·</span>
                <span>{article.contentType.replace('_', ' ')}</span>
                {article.publishedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                      {new Date(article.publishedAt).toLocaleDateString('en-US', { dateStyle: 'long' })}
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-medium tracking-[-0.025em] text-zinc-950 dark:text-white leading-[1.08]">
                {article.title}
              </h1>
              {article.excerpt && (
                <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {article.excerpt}
                </p>
              )}
              {article.tags.length > 0 && (
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  Keywords: {article.tags.join(' · ')}
                </p>
              )}
            </header>

            {article.featuredImage && (
              <div className="relative border border-zinc-300 dark:border-zinc-800 bg-[#050608] overflow-hidden">
                <img
                  src={resolveAssetUrl(article.featuredImage)}
                  alt={article.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[460px] object-cover"
                />
              </div>
            )}

            <div className="prose-container border-t border-zinc-300 dark:border-zinc-800 pt-8">
              <RichMarkdownLatex content={article.body} />
            </div>

            {article.referencesList.length > 0 && (
              <section className="pt-8 border-t border-zinc-300 dark:border-zinc-800 space-y-3">
                <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
                  References &amp; Citations
                </h2>
                <ol className="list-decimal pl-5 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                  {article.referencesList.map((ref, idx) => (
                    <li key={idx}>{ref}</li>
                  ))}
                </ol>
              </section>
            )}
          </article>
        )}
      </div>
    </PublicLayout>
  );
}
