import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { PageBlock, PageSection } from '../../db/schema.ts';
import { useSite } from '../../contexts/SiteContext.tsx';
import { formatCitation, sanitizeHref } from '../../lib/domain.ts';
import { RichMarkdownLatex, SanitizedHtmlBlock } from '../RichContent.tsx';
import { MeVikashLoader } from './MeVikashLoader.tsx';
import {
  AmbientVideoBand,
  CornerBrackets,
  ScrollRevealFrame,
} from './ArmatrixFrames.tsx';
import { PhysicsFieldHero } from './PhysicsFieldHero.tsx';

const ScientificScene3D = lazy(() =>
  import('../ScientificScene3D.tsx').then((m) => ({ default: m.ScientificScene3D }))
);

export interface PublicCollections {
  publications: Array<{
    id: number;
    title: string;
    authors: string[];
    journal: string;
    abstract: string;
    year: number;
    doi: string;
    volume: string;
    issue: string;
    pages: string;
    keywords: string[];
    publicationType: string;
    pdfUrl: string;
    externalUrl: string;
    bibtex: string;
    featured: boolean;
  }>;
  research: Array<{
    id: number;
    slug: string;
    title: string;
    summary: string;
    description: string;
    objectives: string[];
    methodology: string;
    computationalMethods: string;
    softwareStack: string[];
    collaborators: Array<{ name: string; institution: string; role: string }>;
    coverImage: string;
    model3dUrl: string;
    scenePreset: string;
    projectStatus: string;
    startDate: string;
    endDate: string;
    featured: boolean;
  }>;
  articles: Array<{
    id: number;
    slug: string;
    title: string;
    contentType: string;
    excerpt: string;
    body: string;
    category: string;
    tags: string[];
    featuredImage: string;
    publishedAt: string | null;
  }>;
  timeline: Array<{
    id: number;
    recordType: string;
    title: string;
    organization: string;
    location: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    description: string;
    highlights: string[];
  }>;
  calendar: Array<{
    id: number;
    title: string;
    description: string;
    startDate: string;
    endDate: string;
    location: string;
    category: string;
    externalUrl: string;
  }>;
}

export function resolveAssetUrl(src: string): string {
  const trimmed = (src || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  if (trimmed.startsWith('/')) {
    return base ? `${base}${trimmed}` : trimmed;
  }
  return base ? `${base}/${trimmed}` : `/${trimmed}`;
}

function ResilientImage({
  src,
  alt,
  className = '',
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const resolvedSrc = resolveAssetUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-200 to-zinc-300/70 dark:from-zinc-900 dark:to-[#050608] border border-zinc-300 dark:border-zinc-800 text-zinc-500 p-6 ${className}`}
      >
        <FileText className="w-7 h-7 mb-2 opacity-60" />
        <span className="text-xs font-mono text-center">{alt || 'Visual asset'}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function ContactFormWidget({
  heading,
  subtitle,
}: {
  heading: string;
  subtitle: string;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('research_collaboration');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (subject.trim().length < 3) {
      setError('Please enter a subject.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please enter a message of at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, category, message, website }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Submission failed.');
      }
      setSuccessMsg(data.message || 'Your message has been delivered to Vikash Meghwal.');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-6 sm:p-8 space-y-5"
      noValidate
    >
      <CornerBrackets size="xs" inset="inset-2" />
      <div>
        <h3 className="font-display text-xl font-medium text-zinc-950 dark:text-white">{heading}</h3>
        {subtitle && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">{subtitle}</p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="px-3.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300"
        >
          {successMsg}
        </div>
      )}

      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website-trap">Website</label>
        <input
          id="contact-website-trap"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="contact-name" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400 mb-1.5">
            Full Name
          </label>
          <input
            id="contact-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dr. A. Sharma"
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400 mb-1.5">
            Email Address
          </label>
          <input
            id="contact-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="researcher@utexas.edu"
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="contact-category" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400 mb-1.5">
            Inquiry Category
          </label>
          <select
            id="contact-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
          >
            <option value="research_collaboration">Research Collaboration</option>
            <option value="speaking">Seminar / Keynote Invitation</option>
            <option value="advising">STM / AFM / DFT Instrumentation</option>
            <option value="media">Peer Review / Editorial</option>
            <option value="general">General Correspondence</option>
          </select>
        </div>
        <div>
          <label htmlFor="contact-subject" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400 mb-1.5">
            Subject
          </label>
          <input
            id="contact-subject"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="STM spectroscopy / molecular film inquiry"
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400 mb-1.5">
          Message
        </label>
        <textarea
          id="contact-message"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Outline your inquiry, timeline, or collaboration details..."
          className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono font-medium uppercase tracking-[0.16em] rounded border border-amber-500 bg-amber-500 text-[var(--accent-fg)] hover:bg-amber-400 disabled:opacity-60 transition-colors"
      >
        <span>{submitting ? 'Submitting Inquiry...' : 'Send Academic Inquiry'}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </form>
  );
}

function PublicationListWidget({
  publications,
  featuredOnly,
  limit,
}: {
  publications: PublicCollections['publications'];
  featuredOnly: boolean;
  limit: number;
}) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [citationStyle, setCitationStyle] = useState<'APA' | 'IEEE' | 'Chicago'>('APA');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return publications
      .filter((p) => (!featuredOnly || p.featured))
      .filter((p) => typeFilter === 'all' || p.publicationType === typeFilter)
      .filter((p) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.journal.toLowerCase().includes(q) ||
          p.authors.join(' ').toLowerCase().includes(q) ||
          String(p.year).includes(q)
        );
      })
      .slice(0, limit);
  }, [featuredOnly, limit, publications, query, typeFilter]);

  const handleCopyBibtex = async (id: number, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleExportAllBib = () => {
    const content = filtered.map((p) => p.bibtex).filter(Boolean).join('\n\n');
    const blob = new Blob([content], { type: 'application/x-bibtex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mevikash-publications.bib';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {!featuredOnly && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-5 border-b border-zinc-300 dark:border-zinc-800">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Filter publications"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, author, journal, year..."
              className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F]">
              {(['all', 'journal', 'conference', 'preprint'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 text-[11px] font-mono uppercase tracking-[0.12em] transition-colors ${
                    typeFilter === t
                      ? 'bg-amber-500 text-[var(--accent-fg)] font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              aria-label="Citation format"
              value={citationStyle}
              onChange={(e) => setCitationStyle(e.target.value as 'APA' | 'IEEE' | 'Chicago')}
              className="px-2.5 py-1.5 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] text-zinc-800 dark:text-zinc-200"
            >
              <option value="APA">APA Citation</option>
              <option value="IEEE">IEEE Citation</option>
              <option value="Chicago">Chicago Citation</option>
            </select>

            <button
              type="button"
              onClick={handleExportAllBib}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-[0.12em] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-amber-500 hover:text-amber-500 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .bib</span>
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm font-mono text-zinc-500 border border-dashed border-zinc-300 dark:border-zinc-800">
          No published records match this filter yet. Add or import BibTeX publications from Admin Studio.
        </div>
      ) : (
        <div className="divide-y divide-zinc-300/80 dark:divide-zinc-800/90 border-y border-zinc-300/80 dark:border-zinc-800/90">
          {filtered.map((pub, idx) => (
            <article key={pub.id} className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-2 text-xs font-mono tabular-nums space-y-1">
                <p className="text-amber-600 dark:text-amber-400 font-semibold">
                  {String(idx + 1).padStart(2, '0')} · {pub.year}
                </p>
                <p className="uppercase tracking-[0.12em] text-zinc-500">
                  {pub.publicationType.replace('_', ' ')}
                </p>
              </div>

              <div className="md:col-span-10 space-y-2.5">
                {pub.journal && (
                  <p className="text-xs font-mono uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
                    {pub.journal}
                    {pub.volume ? ` · Vol. ${pub.volume}` : ''}
                    {pub.pages ? `, pp. ${pub.pages}` : ''}
                  </p>
                )}

                <h3 className="font-display text-lg md:text-xl font-medium text-zinc-950 dark:text-white leading-snug">
                  {pub.title}
                </h3>

                <p className="text-sm text-zinc-700 dark:text-zinc-300">
                  {pub.authors.join(', ')}
                </p>

                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono leading-relaxed">
                  {formatCitation(pub, citationStyle)}
                </p>

                <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-mono uppercase tracking-[0.12em]">
                  {pub.abstract && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(expandedId === pub.id ? null : pub.id)}
                      className="text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      {expandedId === pub.id ? 'Hide Abstract' : 'Abstract & BibTeX'}
                    </button>
                  )}
                  {pub.doi && (
                    <a
                      href={sanitizeHref(`https://doi.org/${pub.doi.replace(/^https?:\/\/doi\.org\//i, '')}`)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-amber-500"
                    >
                      <span>DOI: {pub.doi}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {pub.pdfUrl && (
                    <a
                      href={sanitizeHref(pub.pdfUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-amber-500"
                    >
                      <Download className="w-3 h-3" />
                      <span>PDF</span>
                    </a>
                  )}
                  {pub.bibtex && (
                    <button
                      type="button"
                      onClick={() => handleCopyBibtex(pub.id, pub.bibtex)}
                      className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-amber-500"
                    >
                      {copiedId === pub.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === pub.id ? 'Copied' : 'Copy BibTeX'}</span>
                    </button>
                  )}
                </div>

                {expandedId === pub.id && (
                  <div className="mt-4 pt-4 border-t border-zinc-300 dark:border-zinc-800 space-y-3">
                    {pub.abstract && (
                      <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {pub.abstract}
                      </p>
                    )}
                    {pub.bibtex && (
                      <pre className="p-4 bg-[#050608] border border-zinc-800 text-zinc-200 text-xs font-mono overflow-x-auto">
                        <code>{pub.bibtex}</code>
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function CalendarWidget({
  events,
  defaultView,
}: {
  events: PublicCollections['calendar'];
  defaultView: string;
}) {
  const [view, setView] = useState<'month' | 'week' | 'day' | 'agenda'>(
    defaultView === 'month' || defaultView === 'week' || defaultView === 'day' ? defaultView : 'agenda'
  );
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filtered = useMemo(
    () => events.filter((ev) => selectedCategory === 'all' || ev.category === selectedCategory),
    [events, selectedCategory]
  );

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F]">
          {(['month', 'week', 'day', 'agenda'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1 text-[11px] font-mono uppercase tracking-[0.12em] transition-colors ${
                view === v
                  ? 'bg-amber-500 text-[var(--accent-fg)] font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter calendar category"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-1.5 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] text-zinc-800 dark:text-zinc-200"
        >
          <option value="all">All Categories</option>
          <option value="conference">Conferences</option>
          <option value="seminar">Seminars</option>
          <option value="deadline">Deadlines</option>
          <option value="talk">Talks</option>
          <option value="milestone">Research Milestones</option>
        </select>
      </div>

      {view === 'month' ? (
        <div className="border border-zinc-300 dark:border-zinc-800 overflow-hidden bg-white dark:bg-[#090B0F]">
          <div className="px-4 py-3 border-b border-zinc-300 dark:border-zinc-800 flex items-center justify-between">
            <span className="font-display font-medium text-sm text-zinc-950 dark:text-white">
              {now.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </span>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              {filtered.length} public events
            </span>
          </div>
          <div className="grid grid-cols-7 text-center text-xs font-mono text-zinc-500 border-b border-zinc-300 dark:border-zinc-800 py-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-zinc-200 dark:divide-zinc-800">
            {Array.from({ length: firstWeekday }).map((_, idx) => (
              <div key={`empty-${idx}`} className="min-h-20 bg-zinc-100/50 dark:bg-zinc-950/30" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dayEvents = filtered.filter((ev) => {
                const d = new Date(ev.startDate);
                return d.getFullYear() === year && d.getMonth() === month && d.getDate() === dayNum;
              });
              return (
                <div key={dayNum} className="min-h-20 p-1.5 text-left">
                  <div className="text-xs font-mono text-zinc-500 tabular-nums mb-1">{dayNum}</div>
                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="text-[11px] leading-tight px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 truncate"
                        title={ev.title}
                      >
                        {ev.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-zinc-300/80 dark:divide-zinc-800 border-y border-zinc-300/80 dark:border-zinc-800">
          {filtered.length === 0 ? (
            <p className="py-8 text-sm text-zinc-500 text-center font-mono">
              No public events scheduled for this view.
            </p>
          ) : (
            filtered.map((ev) => (
              <div key={ev.id} className="py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <span>{new Date(ev.startDate).toLocaleDateString('en-US', { dateStyle: 'medium' })}</span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase">{ev.category}</span>
                  </div>
                  <h4 className="font-display text-base font-medium text-zinc-950 dark:text-white">{ev.title}</h4>
                  {ev.description && (
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">{ev.description}</p>
                  )}
                </div>
                {ev.location && (
                  <div className="inline-flex items-center gap-1 text-xs font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{ev.location}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function ScientificChartBlock({
  title,
  xLabel,
  yLabel,
  points,
}: {
  title: string;
  xLabel: string;
  yLabel: string;
  points: Array<{ x: number; y: number }>;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safePoints = points.length > 1 ? points : [{ x: 0, y: 0 }, { x: 1, y: 1 }];
  const minX = Math.min(...safePoints.map((p) => p.x));
  const maxX = Math.max(...safePoints.map((p) => p.x)) || 1;
  const minY = Math.min(...safePoints.map((p) => p.y));
  const maxY = Math.max(...safePoints.map((p) => p.y)) || 1;

  const W = 560;
  const H = 220;
  const pad = 36;

  const toSvg = (p: { x: number; y: number }) => ({
    sx: pad + ((p.x - minX) / (maxX - minX || 1)) * (W - pad * 2),
    sy: H - pad - ((p.y - minY) / (maxY - minY || 1)) * (H - pad * 2),
  });

  const pathD = safePoints
    .map((p, i) => {
      const { sx, sy } = toSvg(p);
      return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="relative border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-6 space-y-3">
      <CornerBrackets size="xs" inset="inset-2" />
      <div className="flex items-center justify-between gap-4">
        <h4 className="font-mono text-xs uppercase tracking-[0.14em] text-zinc-800 dark:text-zinc-200">{title}</h4>
        {hoverIdx !== null && (
          <span className="text-xs font-mono text-amber-600 dark:text-amber-400 tabular-nums">
            ({safePoints[hoverIdx].x.toFixed(2)}, {safePoints[hoverIdx].y.toFixed(3)})
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 overflow-visible">
        <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} className="stroke-zinc-300 dark:stroke-zinc-700" strokeWidth="1" />
        <line x1={pad} y1={pad} x2={pad} y2={H - pad} className="stroke-zinc-300 dark:stroke-zinc-700" strokeWidth="1" />
        <path d={pathD} fill="none" className="stroke-amber-500" strokeWidth="2" />
        {safePoints.map((p, i) => {
          const { sx, sy } = toSvg(p);
          return (
            <circle
              key={i}
              cx={sx}
              cy={sy}
              r={hoverIdx === i ? 5 : 3.5}
              className="fill-amber-500 cursor-crosshair"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          );
        })}
        <text x={W / 2} y={H - 6} textAnchor="middle" className="fill-zinc-500 text-[11px] font-mono">
          {xLabel}
        </text>
        <text x={12} y={H / 2} textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`} className="fill-zinc-500 text-[11px] font-mono">
          {yLabel}
        </text>
      </svg>
    </div>
  );
}

export function SectionRenderer({
  sections,
  collections,
  previewMode = false,
}: {
  sections: PageSection[];
  collections: PublicCollections;
  previewMode?: boolean;
}) {
  const { site } = useSite();
  const [selectedProject, setSelectedProject] = useState<PublicCollections['research'][number] | null>(null);

  useEffect(() => {
    if (!selectedProject) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProject(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedProject]);

  const profile = site?.settings?.profile || {};
  const hero3dSettings = site?.settings?.hero3d || {};
  const socials = site?.socials || [];
  const liveCounts = site?.liveCounts || {
    publishedPages: 0,
    publications: collections.publications.length,
    researchProjects: collections.research.length,
    articles: collections.articles.length,
  };

  const renderBlock = (block: PageBlock) => {
    if (!block.visible) return null;
    const p = block.props || {};
    const alignClass =
      block.style?.alignment === 'center'
        ? 'text-center mx-auto'
        : block.style?.alignment === 'right'
          ? 'text-right ml-auto'
          : 'text-left';

    switch (block.type) {
      case 'hero_3d': {
        const sceneEnabled = hero3dSettings.enabled !== false;
        const scenePreset = String(p.scenePreset || hero3dSettings.preset || 'molecular');
        const customModelUrl = String(hero3dSettings.customModelUrl || '');
        const backgroundVideoUrl = String(
          hero3dSettings.backgroundVideoUrl || '/media/ambient-lattice-beam.mp4'
        );
        const portraitSrc = String(
          profile.portraitUrl || '/src/assets/images/vikash_researcher_portrait_1796628949597.jpg'
        );

        return (
          <div className="w-full">
            {/* 1. Bin Lian x Armatrix Interactive Physics-Field Full-Viewport Hero */}
            <PhysicsFieldHero
              fullName={String(profile.fullName || 'Vikash Meghwal')}
              academicTitle={String(
                profile.academicTitle || 'Ph.D. Researcher · Materials Science & Engineering'
              )}
              university={String(
                profile.university || 'Texas Materials Institute · UT Austin'
              )}
              department={String(
                profile.department || 'Materials Science, Surface Physics & Computational Chemistry'
              )}
              shortBio={String(
                profile.shortBio ||
                  'Probing atomic matter with fields — and building high-throughput scientific instruments and software that decode it.'
              )}
              specialization={String(profile.specialization || '')}
              portraitUrl={portraitSrc}
              cvUrl={sanitizeHref(String(profile.cvUrl || '/cv'))}
              backgroundVideoUrl={backgroundVideoUrl}
            />

            {/* 2. Armatrix Static-Overlay Over Dynamic Looping Video Band */}
            <AmbientVideoBand
              customVideoUrl={backgroundVideoUrl}
              headingOverride={String(p.videoHeadline || 'Atomic Access. Redefined.')}
              subtitleOverride={String(
                p.videoSubtitle ||
                  'Combining ultra-high-vacuum scanning probe microscopy (STM/C-AFM), ferrocenyl molecular engineering, and Fortran/Python physics solvers into reproducible scientific systems.'
              )}
            />

            {/* 3. Unified Adaptive Obsidian Architectural Specifications Band + Real Scientific 3D Model */}
            <div className="w-full bg-[var(--bg-surface)] text-zinc-100 border-b border-zinc-800/90 py-12 sm:py-16">
              <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10 space-y-8">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-5">
                  <div className="space-y-1.5">
                    <p className="text-[11px] sm:text-xs font-mono tracking-[0.2em] uppercase text-amber-400">
                      02 · EXPERIMENTAL &amp; COMPUTATIONAL SPECIFICATIONS
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-medium tracking-[-0.025em] text-white">
                      Instrumentation, Spectroscopy &amp; Live Record
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-400 max-w-md">
                    Interdisciplinary research pipeline spanning IIT Kanpur (BS-MS Chemical Science) to UT Austin (Ph.D. Materials Science &amp; Engineering).
                  </p>
                </div>

                {/* 4 Crisp Adaptive Spec Cards — unified multi-column framing across mobile, tablet & desktop */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                  {[
                    {
                      idx: '01',
                      category: 'SCANNING PROBE',
                      value: 'STM · C-AFM',
                      desc: 'Tersoff–Hamann I–V tunneling extraction & conductive AFM on HOPG monolayers',
                      stat: `${liveCounts.researchProjects} Active Programs`,
                      href: '/research',
                    },
                    {
                      idx: '02',
                      category: 'SURFACE SCIENCE',
                      value: 'Pd & Cu SMONs',
                      desc: 'Band-gap tunability in ferrocenyl ultra-thin films (FcC3, FcC5, TCPBA)',
                      stat: `${liveCounts.publications} Peer-Reviewed`,
                      href: '/publications',
                    },
                    {
                      idx: '03',
                      category: 'COMPUTATION',
                      value: 'DFT · Fortran',
                      desc: 'RK4 Lorenz attractors, 2D Ising phase transitions, & quadrature solvers',
                      stat: `${liveCounts.articles} Field Notes`,
                      href: '/articles',
                    },
                    {
                      idx: '04',
                      category: 'ENGINEERING',
                      value: 'Full-Stack Lab',
                      desc: 'React, TypeScript, Node.js, Electron, Flutter/Dart scientific software',
                      stat: `${liveCounts.publishedPages} Site Routes`,
                      href: '/about',
                    },
                  ].map((spec) => (
                    <Link
                      key={spec.idx}
                      to={spec.href}
                      className="group relative bg-[var(--bg-elevated)] border border-zinc-800 hover:border-amber-500/80 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all duration-300"
                    >
                      <CornerBrackets size="xs" inset="inset-2" />
                      <div className="space-y-2">
                        <div className="text-[10px] sm:text-[11px] font-mono tracking-[0.16em] text-zinc-500">
                          <p className="text-amber-400 font-semibold">{spec.idx}</p>
                          <p className="mt-0.5">{spec.category}</p>
                        </div>
                        <p className="font-display text-lg sm:text-2xl font-semibold text-white group-hover:text-amber-400 transition-colors">
                          {spec.value}
                        </p>
                        <p className="text-[11px] sm:text-xs text-zinc-400 leading-relaxed">{spec.desc}</p>
                      </div>
                      <p className="pt-2.5 border-t border-zinc-800 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-300 tabular-nums flex items-center justify-between">
                        <span className="truncate">{spec.stat}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      </p>
                    </Link>
                  ))}
                </div>

                {/* Real Chemistry & Scientific 3D Exhibit (Ferrocene / Bernal HOPG / 3d_z² Orbital) */}
                {sceneEnabled && (
                  <div className="relative border border-zinc-800 bg-[var(--bg-canvas)] overflow-hidden">
                    <Suspense fallback={<MeVikashLoader compact label="Loading 3D Scientific Model" />}>
                      <ScientificScene3D
                        preset={scenePreset}
                        customModelUrl={customModelUrl}
                        colorMode="dark"
                        heightClass="h-[390px] sm:h-[450px]"
                      />
                    </Suspense>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'heading': {
        const level = String(p.level || 'h2');
        const kicker = String(p.kicker || '');
        const text = String(p.text || '');
        return (
          <div className={`space-y-2 ${alignClass}`}>
            {kicker && (
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
                {kicker}
              </p>
            )}
            {level === 'h1' ? (
              <h1 className="font-display text-3xl md:text-5xl font-medium tracking-[-0.025em] text-zinc-950 dark:text-white">
                {text}
              </h1>
            ) : level === 'h3' ? (
              <h3 className="font-display text-xl font-medium text-zinc-950 dark:text-zinc-100">
                {text}
              </h3>
            ) : (
              <h2 className="font-display text-3xl md:text-4xl font-medium tracking-[-0.025em] text-zinc-950 dark:text-white">
                {text}
              </h2>
            )}
          </div>
        );
      }

      case 'paragraph':
        return (
          <p className={`text-base text-zinc-700 dark:text-zinc-300 leading-relaxed max-w-3xl ${alignClass}`}>
            {String(p.text || '')}
          </p>
        );

      case 'rich_text':
        return <RichMarkdownLatex content={String(p.markdown || '')} />;

      case 'image':
        return (
          <figure className="space-y-3">
            <div className="relative border border-zinc-300 dark:border-zinc-800 bg-[#050608] overflow-hidden">
              <CornerBrackets size="xs" inset="inset-2.5" />
              <ResilientImage
                src={String(p.src || '')}
                alt={String(p.alt || '')}
                className="w-full max-h-[520px] object-cover"
              />
            </div>
            {p.caption ? (
              <figcaption className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                {String(p.caption)}
              </figcaption>
            ) : null}
          </figure>
        );

      case 'image_gallery': {
        const items = Array.isArray(p.items)
          ? (p.items as Array<{ src: string; alt: string; caption?: string }>)
          : [];
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {items.map((item, idx) => (
              <figure key={idx} className="space-y-2.5">
                <div className="relative border border-zinc-300 dark:border-zinc-800 bg-[#050608] overflow-hidden">
                  <ResilientImage
                    src={item.src}
                    alt={item.alt}
                    className="w-full h-72 object-cover hover:scale-[1.03] transition-transform duration-500"
                  />
                </div>
                {item.caption && (
                  <figcaption className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {item.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        );
      }

      case 'video': {
        const url = String(p.url || '/media/ambient-stm-scan.mp4');
        const caption = typeof p.caption === 'string' ? p.caption : '';
        const autoLoop = p.autoLoop !== false;
        return (
          <div className="relative border border-zinc-300 dark:border-zinc-800 bg-[#050608] text-white p-5 sm:p-6 space-y-4">
            <CornerBrackets size="xs" inset="inset-2.5" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400">
                {String(p.title || 'Laboratory Motion Reel')}
              </h4>
              {caption ? (
                <span className="text-xs font-mono text-zinc-400">{caption}</span>
              ) : null}
            </div>
            {url && sanitizeHref(url) !== '#' ? (
              <video
                controls
                autoPlay={autoLoop}
                muted={autoLoop}
                loop={autoLoop}
                playsInline
                className="w-full aspect-video object-cover bg-black border border-zinc-800"
                src={resolveAssetUrl(url)}
              />
            ) : (
              <p className="text-sm text-zinc-400">
                Attach a hosted MP4/WebM video URL from Admin Studio &gt; Media Library.
              </p>
            )}
          </div>
        );
      }

      case 'model_3d':
        return (
          <div className="space-y-3">
            {p.title ? (
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-medium text-zinc-950 dark:text-white">
                  {String(p.title)}
                </h3>
                {p.caption ? (
                  <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">{String(p.caption)}</p>
                ) : null}
              </div>
            ) : null}
            <Suspense fallback={<MeVikashLoader compact label="Loading 3D Scientific Model" />}>
              <ScientificScene3D
                preset={String(p.preset || 'molecular')}
                customModelUrl={String(p.modelUrl || '')}
                colorMode="dark"
                heightClass="h-[400px] md:h-[480px]"
              />
            </Suspense>
          </div>
        );

      case 'button': {
        const href = sanitizeHref(String(p.href || '/'));
        const variant = String(p.variant || 'primary');
        const cls =
          variant === 'secondary'
            ? 'border border-zinc-400 dark:border-zinc-700 text-zinc-900 dark:text-zinc-200 hover:border-amber-500 hover:text-amber-500'
            : 'border border-amber-500 bg-amber-500 text-[var(--accent-fg)] hover:bg-amber-400';
        return (
          <div className={alignClass}>
            <Link
              to={href}
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono font-medium uppercase tracking-[0.16em] rounded transition-colors whitespace-nowrap ${cls}`}
            >
              <span>{String(p.text || 'Learn More')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        );
      }

      case 'cards': {
        const items = Array.isArray(p.items)
          ? (p.items as Array<{ title: string; meta?: string; body: string }>)
          : [];
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="relative border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-6 space-y-2.5 hover:border-amber-500/70 transition-colors"
              >
                <CornerBrackets size="xs" inset="inset-2" />
                {item.meta && (
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">
                    {item.meta}
                  </p>
                )}
                <h3 className="font-display text-lg font-medium text-zinc-950 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        );
      }

      case 'statistics':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Published Routes', value: liveCounts.publishedPages },
                { label: 'Peer-Reviewed Papers', value: liveCounts.publications },
                { label: 'Research Programs', value: liveCounts.researchProjects },
                { label: 'Field Notes & Essays', value: liveCounts.articles },
              ].map((m) => (
                <div
                  key={m.label}
                  className="relative border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-6"
                >
                  <CornerBrackets size="xs" inset="inset-2" />
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                    {m.label}
                  </p>
                  <p className="text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-2">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>
            {p.caption ? (
              <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">{String(p.caption)}</p>
            ) : null}
          </div>
        );

      case 'project_gallery': {
        const featuredOnly = Boolean(p.featuredOnly);
        const limit = Number(p.limit) || 6;
        const projects = collections.research
          .filter((r) => !featuredOnly || r.featured)
          .slice(0, limit);

        return (
          <div className="space-y-6">
            {projects.length === 0 ? (
              <p className="text-sm font-mono text-zinc-500 py-6">No published research projects yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {projects.map((proj, idx) => (
                  <article
                    key={proj.id}
                    className="group relative border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] overflow-hidden flex flex-col hover:border-amber-500/70 transition-colors"
                  >
                    {proj.coverImage && (
                      <div className="relative overflow-hidden border-b border-zinc-300 dark:border-zinc-800 aspect-[16/10] bg-[#050608]">
                        <ResilientImage
                          src={proj.coverImage}
                          alt={proj.title}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                        />
                        <div className="absolute top-3 left-3 px-2 py-0.5 bg-[#050608]/85 border border-zinc-800 text-[10px] font-mono tracking-[0.16em] uppercase text-amber-400">
                          {String(idx + 1).padStart(2, '0')} · {proj.projectStatus}
                        </div>
                      </div>
                    )}
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                      <div className="space-y-2.5">
                        {proj.startDate && (
                          <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums uppercase tracking-[0.12em]">
                            {proj.startDate} — {proj.endDate || 'Present'}
                          </p>
                        )}
                        <h3 className="font-display text-xl font-medium text-zinc-950 dark:text-white leading-snug">
                          {proj.title}
                        </h3>
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {proj.summary}
                        </p>
                      </div>
                      <div className="pt-3 flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800/80">
                        <span className="text-[11px] font-mono text-zinc-500 truncate">
                          {proj.softwareStack.slice(0, 4).join(' · ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedProject(proj)}
                          className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap ml-3"
                        >
                          <span>Inspect</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {selectedProject &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={selectedProject.title}
                  data-testid="project-inspect-modal"
                  className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
                  onClick={() => setSelectedProject(null)}
                >
                  <div
                    className="relative w-full max-w-3xl max-h-[86vh] overflow-y-auto border border-zinc-700 bg-[#080B10] text-zinc-100 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CornerBrackets size="xs" inset="inset-2" />
                    {selectedProject.coverImage && (
                      <div className="relative h-48 sm:h-56 w-full overflow-hidden border-b border-zinc-800 bg-[#050608]">
                        <ResilientImage
                          src={selectedProject.coverImage}
                          alt={selectedProject.title}
                          className="w-full h-full object-cover opacity-85"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#080B10] via-transparent to-transparent" />
                      </div>
                    )}
                    <div className="p-6 sm:p-8 space-y-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-mono uppercase tracking-[0.16em] text-amber-400">
                            {selectedProject.projectStatus} · {selectedProject.startDate} — {selectedProject.endDate || 'Present'}
                          </p>
                          <h3 className="font-display text-2xl font-medium text-white mt-1">
                            {selectedProject.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedProject(null)}
                          aria-label="Close project details"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-[0.12em] border border-zinc-700 text-zinc-200 hover:border-amber-500 hover:text-amber-400 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Close</span>
                        </button>
                      </div>

                      <p className="text-sm text-zinc-300 leading-relaxed">
                        {selectedProject.description || selectedProject.summary}
                      </p>

                      {selectedProject.objectives.length > 0 && (
                        <div>
                          <h4 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-400 mb-2">
                            Research Objectives
                          </h4>
                          <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-300">
                            {selectedProject.objectives.map((obj, idx) => (
                              <li key={idx}>{obj}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {selectedProject.methodology && (
                        <div>
                          <h4 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-400 mb-1.5">
                            Methodology &amp; Computation
                          </h4>
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {selectedProject.methodology} {selectedProject.computationalMethods}
                          </p>
                        </div>
                      )}

                      {selectedProject.softwareStack.length > 0 && (
                        <div>
                          <h4 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-400 mb-1.5">
                            Instrumentation &amp; Stack
                          </h4>
                          <p className="text-xs font-mono text-zinc-300">
                            {selectedProject.softwareStack.join(' · ')}
                          </p>
                        </div>
                      )}

                      {selectedProject.collaborators.length > 0 && (
                        <div>
                          <h4 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-400 mb-1.5">
                            Mentors &amp; Collaborators
                          </h4>
                          <p className="text-sm text-zinc-300">
                            {selectedProject.collaborators
                              .map((c) => `${c.name} (${c.institution}, ${c.role})`)
                              .join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>,
                document.body
              )}
          </div>
        );
      }

      case 'publication_list':
        return (
          <PublicationListWidget
            publications={collections.publications}
            featuredOnly={Boolean(p.featuredOnly)}
            limit={Number(p.limit) || 20}
          />
        );

      case 'timeline': {
        const filterType = String(p.filterType || 'all');
        const limit = Number(p.limit) || 20;
        const records = collections.timeline
          .filter((r) => filterType === 'all' || r.recordType === filterType)
          .slice(0, limit);

        return (
          <div className="divide-y divide-zinc-300/80 dark:divide-zinc-800/90 border-y border-zinc-300/80 dark:border-zinc-800/90">
            {records.length === 0 ? (
              <p className="py-6 text-sm font-mono text-zinc-500">
                No timeline records added for this category yet.
              </p>
            ) : (
              records.map((rec) => (
                <div key={rec.id} className="py-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6">
                  <div className="md:col-span-3 text-xs font-mono tabular-nums pt-0.5 space-y-1">
                    <div className="text-amber-600 dark:text-amber-400 font-medium">
                      {rec.startDate} — {rec.isCurrent ? 'Present' : rec.endDate}
                    </div>
                    <div className="uppercase tracking-[0.14em] text-zinc-500">{rec.recordType}</div>
                  </div>
                  <div className="md:col-span-9 space-y-1.5">
                    <h3 className="font-display text-lg font-medium text-zinc-950 dark:text-white">
                      {rec.title}
                    </h3>
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      {rec.organization}
                      {rec.location ? ` · ${rec.location}` : ''}
                    </p>
                    {rec.description && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {rec.description}
                      </p>
                    )}
                    {rec.highlights.length > 0 && (
                      <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 pt-1">
                        {rec.highlights.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        );
      }

      case 'news_feed': {
        const allowedTypes = Array.isArray(p.contentTypes) ? (p.contentTypes as string[]) : null;
        const limit = Number(p.limit) || 6;
        const items = collections.articles
          .filter((a) => !allowedTypes || allowedTypes.length === 0 || allowedTypes.includes(a.contentType))
          .slice(0, limit);

        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {items.length === 0 ? (
              <p className="text-sm font-mono text-zinc-500 col-span-full py-6">
                No published entries in this section yet.
              </p>
            ) : (
              items.map((art) => (
                <article
                  key={art.id}
                  className="group border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] overflow-hidden flex flex-col hover:border-amber-500/70 transition-colors"
                >
                  {art.featuredImage && (
                    <div className="overflow-hidden border-b border-zinc-300 dark:border-zinc-800 aspect-[16/10] bg-[#050608]">
                      <ResilientImage
                        src={art.featuredImage}
                        alt={art.title}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                      />
                    </div>
                  )}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">
                        {art.category} · {art.contentType.replace('_', ' ')}
                      </p>
                      <h3 className="font-display text-lg font-medium text-zinc-950 dark:text-white leading-snug">
                        <Link
                          to={`/articles/${art.slug}`}
                          className="hover:text-amber-500 transition-colors"
                        >
                          {art.title}
                        </Link>
                      </h3>
                      <p className="text-sm text-zinc-600 dark:text-zinc-300 line-clamp-3 leading-relaxed">
                        {art.excerpt}
                      </p>
                    </div>
                    <Link
                      to={`/articles/${art.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Read Entry</span>
                    </Link>
                  </div>
                </article>
              ))
            )}
          </div>
        );
      }

      case 'table': {
        const headers = Array.isArray(p.headers) ? (p.headers as string[]) : [];
        const rows = Array.isArray(p.rows) ? (p.rows as string[][]) : [];
        return (
          <div className="overflow-x-auto border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-[#0D1016]">
                  {headers.map((h, i) => (
                    <th key={i} className="px-4 py-3 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                {rows.map((row, ri) => (
                  <tr key={ri} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-3 text-zinc-800 dark:text-zinc-300 tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      case 'chart':
        return (
          <ScientificChartBlock
            title={String(p.title || 'Dataset Visualization')}
            xLabel={String(p.xLabel || 'X')}
            yLabel={String(p.yLabel || 'Y')}
            points={Array.isArray(p.points) ? (p.points as Array<{ x: number; y: number }>) : []}
          />
        );

      case 'code_block':
        return (
          <div className="border border-zinc-800 bg-[#050608] text-zinc-100 overflow-hidden">
            <div className="px-4 py-2 border-b border-zinc-800 text-[11px] font-mono text-amber-400 flex items-center justify-between">
              <span>{String(p.filename || 'snippet')}</span>
              <span className="uppercase text-zinc-400">{String(p.language || 'text')}</span>
            </div>
            <pre className="p-4 text-xs md:text-sm font-mono overflow-x-auto leading-relaxed">
              <code>{String(p.code || '')}</code>
            </pre>
          </div>
        );

      case 'download_links': {
        const items = Array.isArray(p.items)
          ? (p.items as Array<{ title: string; url: string; format?: string }>)
          : [];
        return (
          <div className="divide-y divide-zinc-300 dark:divide-zinc-800 border-y border-zinc-300 dark:border-zinc-800">
            {items.map((item, idx) => (
              <div key={idx} className="py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-display text-base font-medium text-zinc-950 dark:text-white">{item.title}</p>
                  {item.format && (
                    <p className="text-xs font-mono text-zinc-500">{item.format}</p>
                  )}
                </div>
                <Link
                  to={sanitizeHref(item.url)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-[0.14em] border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:border-amber-500 hover:text-amber-500 whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Open</span>
                </Link>
              </div>
            ))}
          </div>
        );
      }

      case 'social_icons':
        return (
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-xl font-medium text-zinc-950 dark:text-white">
                {String(p.heading || 'Academic & Engineering Profiles')}
              </h3>
              {p.subtitle ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                  {String(p.subtitle)}
                </p>
              ) : null}
            </div>
            {profile.emailDisplay && (
              <div className="flex items-center gap-2.5 text-sm text-zinc-800 dark:text-zinc-200">
                <Mail className="w-4 h-4 text-amber-500" />
                <span className="font-mono">{String(profile.emailDisplay)}</span>
              </div>
            )}
            {profile.officeLocation && (
              <div className="flex items-center gap-2.5 text-sm text-zinc-600 dark:text-zinc-400">
                <MapPin className="w-4 h-4 text-amber-500" />
                <span>{String(profile.officeLocation)}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {socials.map((soc) => (
                <a
                  key={soc.id}
                  href={sanitizeHref(soc.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-4 py-3 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] text-xs font-mono uppercase tracking-[0.12em] text-zinc-800 dark:text-zinc-200 hover:border-amber-500 hover:text-amber-500 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Globe className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{soc.label}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        );

      case 'contact_form':
        return (
          <ContactFormWidget
            heading={String(p.heading || 'Send a Direct Academic Inquiry')}
            subtitle={String(p.subtitle || '')}
          />
        );

      case 'calendar_embed':
        return (
          <CalendarWidget
            events={collections.calendar}
            defaultView={String(p.defaultView || 'agenda')}
          />
        );

      case 'custom_html':
        return <SanitizedHtmlBlock html={String(p.html || '')} />;

      default:
        return null;
    }
  };

  return (
    <div className="w-full">
      {sections
        .filter((s) => s.visible)
        .map((section, idx) => {
          const isHeroOnly = section.blocks.length === 1 && section.blocks[0].type === 'hero_3d';
          const bgClass =
            section.backgroundVariant === 'subtle'
              ? 'bg-[var(--bg-surface)] border-y border-zinc-900'
              : section.backgroundVariant === 'navy'
                ? 'bg-[var(--bg-canvas)] text-white border-b border-zinc-900'
                : section.backgroundVariant === 'bordered'
                  ? 'border-y border-zinc-800 bg-[var(--bg-canvas)]'
                  : 'bg-[var(--bg-canvas)]';

          const pyClass = isHeroOnly
            ? ''
            : section.spacingY === 'sm'
              ? 'py-8'
              : section.spacingY === 'md'
                ? 'py-10 sm:py-12'
                : section.spacingY === 'xl'
                  ? 'py-12 sm:py-16'
                  : 'py-10 sm:py-14';

          const colsClass =
            section.columns === 3
              ? 'grid-cols-1 md:grid-cols-3'
              : section.columns === 2
                ? 'grid-cols-1 lg:grid-cols-2'
                : 'grid-cols-1';

          return (
            <section
              key={section.id}
              data-section-id={section.id}
              className={`w-full ${bgClass} ${pyClass}`}
            >
              {isHeroOnly ? (
                renderBlock(section.blocks[0])
              ) : (
                <ScrollRevealFrame delayMs={Math.min(idx * 40, 120)}>
                  <div
                    className={`${previewMode ? 'px-4' : 'mx-auto max-w-[1280px] px-6 sm:px-10'} grid ${colsClass} gap-10`}
                  >
                    {section.blocks.map((blk) => (
                      <div key={blk.id}>{renderBlock(blk)}</div>
                    ))}
                  </div>
                </ScrollRevealFrame>
              )}
            </section>
          );
        })}
    </div>
  );
}
