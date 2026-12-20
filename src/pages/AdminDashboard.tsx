import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  Copy,
  ExternalLink,
  FileText,
  Film,
  FlaskConical,
  Globe,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Layers,
  Lock,
  LogOut,
  Menu,
  Navigation,
  Palette,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useSite } from '../contexts/SiteContext.tsx';
import { formatDocDateStamp, formatLiveClock } from '../lib/physicsField.ts';
import { MeVikashLogo } from '../components/public/PublicLayout.tsx';
import { CornerBrackets } from '../components/public/ArmatrixFrames.tsx';
import { AdminAuthGate } from '../components/admin/AdminAuthGate.tsx';
import { VisualPageBuilder } from '../components/admin/VisualPageBuilder.tsx';
import {
  CalendarInboxManager,
  EditorialManager,
  MediaLibraryManager,
  PublicationsManager,
  ResearchManager,
  TimelineManager,
} from '../components/admin/AdminContentPanels.tsx';
import {
  AiAssistantPanel,
  IdentitySeoHeroPanel,
  NavigationSocialsManager,
  SecurityCenterPanel,
  ThemeDesignerPanel,
} from '../components/admin/AdminSystemPanels.tsx';

type AdminTab =
  | 'overview'
  | 'pages'
  | 'builder'
  | 'publications'
  | 'research'
  | 'editorial'
  | 'timeline'
  | 'media'
  | 'calendar-inbox'
  | 'navigation-socials'
  | 'theme'
  | 'identity-seo'
  | 'ai-assistant'
  | 'security';

interface OverviewData {
  counts: {
    totalPages: number;
    publishedPages: number;
    draftPages: number;
    publications: number;
    researchProjects: number;
    articles: number;
    privateNotes: number;
    mediaAssets: number;
    totalMediaBytes: number;
    unreadMessages: number;
    totalMessages: number;
    upcomingEvents: number;
  };
  notifications: Array<{
    id: number;
    type: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
  recentAuditLogs: Array<{
    id: number;
    action: string;
    actorEmail: string;
    scope: string;
    createdAt: string;
  }>;
}

interface AdminPageRow {
  id: number;
  slug: string;
  title: string;
  layoutType: string;
  status: string;
  isDefault: boolean;
  publishedAt: string | null;
}

function AdminDashboardInner() {
  const { admin, apiFetch, logout } = useAuth();
  const { applyDynamicSeo, refreshSite } = useSite();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [builderPageId, setBuilderPageId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [pagesList, setPagesList] = useState<AdminPageRow[]>([]);
  const [pageSearch, setPageSearch] = useState('');
  const [pageStatusFilter, setPageStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageSlug, setNewPageSlug] = useState('');
  const [newPageLayout, setNewPageLayout] = useState('editorial');
  const [pageStatusMsg, setPageStatusMsg] = useState<string | null>(null);
  const [commandQuery, setCommandQuery] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    applyDynamicSeo({
      title: 'meVikash Studio — Command Console',
      description: 'Private CMS, Video & 3D Lab, and scholarly publishing workspace for Vikash Meghwal.',
      noIndex: true,
    });
  }, [applyDynamicSeo]);

  const loadOverview = useCallback(async () => {
    const [ov, pg] = await Promise.all([
      apiFetch<OverviewData>('/api/admin/overview'),
      apiFetch<AdminPageRow[]>('/api/admin/pages'),
    ]);
    setOverview(ov);
    setPagesList(pg);
  }, [apiFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPageTitle.trim()) return;
    const created = await apiFetch<AdminPageRow>('/api/admin/pages', {
      method: 'POST',
      body: JSON.stringify({
        title: newPageTitle.trim(),
        slug: newPageSlug.trim() || undefined,
        layoutType: newPageLayout,
      }),
    });
    setNewPageTitle('');
    setNewPageSlug('');
    await loadOverview();
    setPageStatusMsg(`Created draft page "/${created.slug}". Open it in the Visual Page Builder to customize and publish.`);
  };

  const navGroups: Array<{
    heading: string;
    items: Array<{
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      count?: number;
    }>;
  }> = [
    {
      heading: '01 · Command Deck',
      items: [
        { id: 'overview', label: 'Command Overview', icon: LayoutDashboard },
        { id: 'pages', label: 'Pages Directory', icon: Layers, count: overview?.counts.totalPages },
        { id: 'builder', label: 'Visual Page Builder', icon: FileText },
      ],
    },
    {
      heading: '02 · Scholarly Archive',
      items: [
        { id: 'research', label: 'Research Programs', icon: FlaskConical, count: overview?.counts.researchProjects },
        { id: 'publications', label: 'Publications & DOI', icon: BookOpen, count: overview?.counts.publications },
        { id: 'editorial', label: 'Articles & Field Notes', icon: FileText, count: overview?.counts.articles },
        { id: 'timeline', label: 'Journey & CV', icon: History },
        { id: 'media', label: 'Video & Media Studio', icon: ImageIcon, count: overview?.counts.mediaAssets },
        { id: 'calendar-inbox', label: 'Calendar & Inbox', icon: Calendar, count: overview?.counts.unreadMessages },
      ],
    },
    {
      heading: '03 · Architecture & Governance',
      items: [
        { id: 'identity-seo', label: 'Identity, Video & 3D', icon: Film },
        { id: 'navigation-socials', label: 'Navigation & Profiles', icon: Navigation },
        { id: 'theme', label: 'Theme Tokens', icon: Palette },
        { id: 'ai-assistant', label: 'AI Drafting Queue', icon: Bot },
        { id: 'security', label: 'Security & Audit', icon: Shield },
      ],
    },
  ];

  const allNavItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
  const activeTabMeta = allNavItems.find((i) => i.id === tab);

  const commandMatches = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return [];
    return allNavItems.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 5);
  }, [allNavItems, commandQuery]);

  const filteredPages = useMemo(() => {
    return pagesList.filter((p) => {
      if (pageStatusFilter !== 'all' && p.status !== pageStatusFilter) return false;
      if (!pageSearch.trim()) return true;
      const q = pageSearch.toLowerCase();
      return p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q);
    });
  }, [pagesList, pageSearch, pageStatusFilter]);

  return (
    <div className="min-h-screen flex bg-[#050608] text-zinc-100">
      {/* Desktop Architectural Command Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-zinc-900 bg-[#080A0E]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-zinc-900">
          <div className="min-w-0">
            <MeVikashLogo size="sm" />
            <p className="text-[10px] font-mono text-amber-400 uppercase tracking-[0.14em] truncate mt-0.5 tabular-nums">
              {admin?.role.replace('_', ' ')} · {formatLiveClock(now)}
            </p>
          </div>
          <Link
            to="/"
            title="View Live Public Website"
            className="p-2 border border-zinc-800 text-zinc-400 hover:border-amber-500 hover:text-amber-500 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 space-y-6">
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <p className="px-2.5 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-500 mb-1.5">
                {group.heading}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap border ${
                      active
                        ? 'bg-amber-500 text-black border-amber-500 font-semibold'
                        : 'border-transparent text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-900/90 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          active ? 'text-black/80' : 'text-zinc-500'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3.5 border-t border-zinc-300 dark:border-zinc-900 space-y-1.5">
          <Link
            to="/private-vault"
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-mono uppercase tracking-[0.12em] border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Private Vault</span>
            </span>
            <ArrowRight className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-mono uppercase tracking-[0.12em] text-zinc-600 dark:text-zinc-400 hover:text-rose-500 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#080A0E] border-r border-zinc-800 p-4 overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <MeVikashLogo size="sm" />
              <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Close navigation">
                <X className="w-5 h-5" />
              </button>
            </div>
            {navGroups.map((g) => (
              <div key={g.heading} className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500">{g.heading}</p>
                {g.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium ${
                        tab === item.id
                          ? 'bg-amber-500 text-black font-semibold'
                          : 'text-zinc-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main High-Throughput Command Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 border-b border-zinc-900 bg-[#080A0E] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 border border-zinc-800"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex items-center gap-2">
              <p className="text-[11px] font-mono tracking-[0.14em] text-zinc-500 truncate">
                <span className="text-white">me</span>
                <span className="text-amber-400">Vikash</span>{' '}
                <span className="uppercase">STUDIO</span>
                <span className="text-amber-500 mx-1.5">/</span>
                <span className="text-white uppercase">
                  {activeTabMeta?.label || 'Overview'}
                </span>
              </p>
              <span className="hidden xl:inline-block text-[10px] font-mono text-zinc-500 tabular-nums border-l border-zinc-800 pl-2.5">
                {formatDocDateStamp(now)} · {formatLiveClock(now)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Quick-Jump Command Search */}
            <div className="relative hidden md:block w-56">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Jump to studio module..."
                aria-label="Jump to studio module"
                className="w-full pl-8 pr-3 py-1.5 text-xs font-mono border border-zinc-800 bg-[#050608] text-zinc-100 focus:outline-none focus:border-amber-500"
              />
              {commandMatches.length > 0 && (
                <div className="absolute right-0 top-full mt-1 w-full border border-zinc-800 bg-[#090B0F] shadow-xl z-50 divide-y divide-zinc-800">
                  {commandMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setTab(m.id);
                        setCommandQuery('');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-mono hover:bg-amber-500/15 hover:text-amber-500"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-mono uppercase tracking-[0.14em] border border-amber-500/70 text-amber-400 hover:bg-amber-500 hover:text-black transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 sm:p-8">
          {/* TAB: COMMAND OVERVIEW */}
          {tab === 'overview' && (
            <div className="max-w-6xl mx-auto space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-300 dark:border-zinc-900 pb-6">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
                    VIKASH MEGHWAL · OPERATIONS DECK
                  </p>
                  <h1 className="font-display text-3xl font-medium tracking-tight text-zinc-950 dark:text-white">
                    Research Headquarters Control
                  </h1>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Live PostgreSQL inventory across public routes, lab videos, 3D exhibits, publications, and inquiries.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTab('identity-seo')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] border border-zinc-400 dark:border-zinc-700 hover:border-amber-500 hover:text-amber-500 whitespace-nowrap"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Video &amp; 3D Stage</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('builder')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono font-semibold uppercase tracking-[0.14em] bg-amber-500 text-black hover:bg-amber-400 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Visual Page Builder</span>
                  </button>
                </div>
              </div>

              {overview && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      label: 'Published / Total Routes',
                      value: `${overview.counts.publishedPages} / ${overview.counts.totalPages}`,
                      sub: `${overview.counts.draftPages} in draft/review`,
                      target: 'pages' as AdminTab,
                    },
                    {
                      label: 'Papers & Lab Programs',
                      value: `${overview.counts.publications} / ${overview.counts.researchProjects}`,
                      sub: 'Verified PostgreSQL records',
                      target: 'research' as AdminTab,
                    },
                    {
                      label: 'Articles & Field Notes',
                      value: String(overview.counts.articles),
                      sub: `${overview.counts.privateNotes} isolated private notes`,
                      target: 'editorial' as AdminTab,
                    },
                    {
                      label: 'Inbox & Media Studio',
                      value: `${overview.counts.unreadMessages} unread`,
                      sub: `${overview.counts.mediaAssets} assets · ${(overview.counts.totalMediaBytes / (1024 * 1024)).toFixed(2)} MB`,
                      target: 'calendar-inbox' as AdminTab,
                    },
                  ].map((card) => (
                    <button
                      key={card.label}
                      type="button"
                      onClick={() => setTab(card.target)}
                      className="group relative text-left border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-5 space-y-1.5 hover:border-amber-500 transition-colors"
                    >
                      <CornerBrackets size="xs" inset="inset-2" />
                      <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-500">
                        {card.label}
                      </p>
                      <p className="font-display text-2xl font-semibold text-zinc-950 dark:text-white group-hover:text-amber-500 tabular-nums transition-colors">
                        {card.value}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500">{card.sub}</p>
                    </button>
                  ))}
                </div>
              )}

              {/* Quick-Throughput Action Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    kicker: '01 · MOTION & MEDIA',
                    title: 'Upload Videos & Lab Imagery',
                    desc: 'Add MP4/WebM background videos, STM scans, posters, and PDFs to the Media Studio.',
                    action: 'Open Media Studio',
                    target: 'media' as AdminTab,
                  },
                  {
                    kicker: '02 · PUBLICATIONS',
                    title: 'Import BibTeX & DOIs',
                    desc: 'Publish peer-reviewed journal articles with automated APA, IEEE, and Chicago exports.',
                    action: 'Manage Publications',
                    target: 'publications' as AdminTab,
                  },
                  {
                    kicker: '03 · ZERO-KNOWLEDGE',
                    title: 'Encrypted Research Vault',
                    desc: 'Store private manuscripts, lab data, and credentials encrypted locally with AES-256-GCM.',
                    action: 'Open Vault',
                    href: '/private-vault',
                  },
                ].map((tile) => (
                  <div
                    key={tile.kicker}
                    className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-mono tracking-[0.18em] uppercase text-amber-600 dark:text-amber-400">
                        {tile.kicker}
                      </p>
                      <h2 className="font-display text-base font-medium text-zinc-950 dark:text-white">
                        {tile.title}
                      </h2>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {tile.desc}
                      </p>
                    </div>
                    {tile.href ? (
                      <Link
                        to={tile.href}
                        className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400 hover:underline"
                      >
                        <span>{tile.action}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => tile.target && setTab(tile.target)}
                        className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400 hover:underline text-left"
                      >
                        <span>{tile.action}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Notifications */}
                <div className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                    <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-zinc-950 dark:text-white flex items-center gap-2">
                      <Bell className="w-3.5 h-3.5 text-amber-500" />
                      <span>Notifications</span>
                    </h2>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch('/api/admin/notifications/mark-all-read', { method: 'POST' });
                        await loadOverview();
                      }}
                      className="text-[11px] font-mono uppercase tracking-[0.12em] text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                    {(overview?.notifications || []).slice(0, 6).map((n) => (
                      <div key={n.id} className="py-3 text-xs">
                        <p className="font-semibold text-zinc-950 dark:text-white">
                          {n.title}{' '}
                          {!n.isRead && (
                            <span className="font-mono text-[10px] text-amber-500">· NEW</span>
                          )}
                        </p>
                        <p className="text-zinc-500 mt-0.5">{n.message}</p>
                      </div>
                    ))}
                    {(overview?.notifications || []).length === 0 && (
                      <p className="text-xs font-mono text-zinc-500 py-4">No notifications yet.</p>
                    )}
                  </div>
                </div>

                {/* Recent Audit Activity */}
                <div className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-5 space-y-3">
                  <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
                    <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-zinc-950 dark:text-white flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-amber-500" />
                      <span>Recent Audit Activity</span>
                    </h2>
                  </div>
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                    {(overview?.recentAuditLogs || []).slice(0, 6).map((log) => (
                      <div key={log.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-mono text-zinc-950 dark:text-zinc-100 truncate">{log.action}</p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {log.actorEmail || 'system'} · {log.scope}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-zinc-500 whitespace-nowrap tabular-nums">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PAGES DIRECTORY */}
          {tab === 'pages' && (
            <div className="max-w-6xl mx-auto space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-300 dark:border-zinc-900 pb-5">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-600 dark:text-amber-400">
                    SITE ARCHITECTURE
                  </p>
                  <h1 className="font-display text-2xl font-medium text-zinc-950 dark:text-white">
                    Published &amp; Draft Routes ({pagesList.length})
                  </h1>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={pageSearch}
                    onChange={(e) => setPageSearch(e.target.value)}
                    placeholder="Filter routes..."
                    className="px-3 py-1.5 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F]"
                  />
                  <div className="inline-flex border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F]">
                    {(['all', 'published', 'draft'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setPageStatusFilter(s)}
                        className={`px-2.5 py-1.5 text-[11px] font-mono uppercase ${
                          pageStatusFilter === s ? 'bg-amber-500 text-black font-semibold' : 'text-zinc-500'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {pageStatusMsg && (
                <p className="text-xs font-mono px-4 py-2.5 border border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {pageStatusMsg}
                </p>
              )}

              <form
                onSubmit={handleCreatePage}
                className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
              >
                <input
                  type="text"
                  required
                  value={newPageTitle}
                  onChange={(e) => setNewPageTitle(e.target.value)}
                  placeholder="New Page Title (e.g. STM Lab)"
                  className="px-3 py-2 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608]"
                />
                <input
                  type="text"
                  value={newPageSlug}
                  onChange={(e) => setNewPageSlug(e.target.value)}
                  placeholder="Optional custom slug"
                  className="px-3 py-2 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608]"
                />
                <select
                  value={newPageLayout}
                  onChange={(e) => setNewPageLayout(e.target.value)}
                  className="px-3 py-2 text-xs font-mono border border-zinc-300 dark:border-zinc-800 bg-[#F9F9F6] dark:bg-[#050608]"
                >
                  <option value="editorial">Editorial Layout</option>
                  <option value="full-bleed">Full-Bleed Scientific</option>
                  <option value="monograph">Monograph / Narrow</option>
                  <option value="split-console">Split Console</option>
                  <option value="minimal">Minimal</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-mono font-semibold uppercase tracking-[0.14em] bg-amber-500 text-black hover:bg-amber-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Draft Route</span>
                </button>
              </form>

              <div className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#090B0F] divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredPages.map((p) => (
                  <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em]">
                        /{p.slug === 'home' ? '' : p.slug} · {p.layoutType} ·{' '}
                        <span className={p.status === 'published' ? 'text-amber-500' : 'text-zinc-400'}>
                          {p.status}
                        </span>
                      </p>
                      <p className="font-display text-base font-medium text-zinc-950 dark:text-white">
                        {p.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setBuilderPageId(p.id);
                          setTab('builder');
                        }}
                        className="px-3 py-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.12em] bg-amber-500 text-black hover:bg-amber-400"
                      >
                        Edit in Builder
                      </button>
                      <button
                        type="button"
                        title="Duplicate page"
                        onClick={async () => {
                          await apiFetch(`/api/admin/pages/${p.id}/duplicate`, { method: 'POST' });
                          await loadOverview();
                        }}
                        className="p-1.5 border border-zinc-300 dark:border-zinc-700 hover:border-amber-500"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {p.status === 'published' && p.slug !== 'home' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/pages/${p.id}/unpublish`, { method: 'POST' });
                            await loadOverview();
                            await refreshSite();
                          }}
                          className="px-2.5 py-1.5 text-[11px] font-mono uppercase border border-zinc-300 dark:border-zinc-700 hover:border-amber-500"
                        >
                          Unpublish
                        </button>
                      )}
                      {p.slug !== 'home' && admin?.role === 'super_admin' && (
                        <button
                          type="button"
                          title="Delete page"
                          onClick={async () => {
                            await apiFetch(`/api/admin/pages/${p.id}`, { method: 'DELETE' });
                            await loadOverview();
                            await refreshSite();
                          }}
                          className="p-1.5 text-zinc-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'builder' && (
            <VisualPageBuilder
              initialPageId={builderPageId}
              onPublished={() => {
                void loadOverview();
              }}
            />
          )}

          {tab === 'publications' && (
            <div className="max-w-6xl mx-auto">
              <PublicationsManager />
            </div>
          )}

          {tab === 'research' && (
            <div className="max-w-6xl mx-auto">
              <ResearchManager />
            </div>
          )}

          {tab === 'editorial' && (
            <div className="max-w-6xl mx-auto">
              <EditorialManager />
            </div>
          )}

          {tab === 'timeline' && (
            <div className="max-w-6xl mx-auto">
              <TimelineManager />
            </div>
          )}

          {tab === 'media' && (
            <div className="max-w-6xl mx-auto">
              <MediaLibraryManager />
            </div>
          )}

          {tab === 'calendar-inbox' && (
            <div className="max-w-6xl mx-auto">
              <CalendarInboxManager />
            </div>
          )}

          {tab === 'navigation-socials' && (
            <div className="max-w-6xl mx-auto">
              <NavigationSocialsManager />
            </div>
          )}

          {tab === 'theme' && (
            <div className="max-w-6xl mx-auto">
              <ThemeDesignerPanel />
            </div>
          )}

          {tab === 'identity-seo' && (
            <div className="max-w-6xl mx-auto">
              <IdentitySeoHeroPanel />
            </div>
          )}

          {tab === 'ai-assistant' && (
            <div className="max-w-6xl mx-auto">
              <AiAssistantPanel />
            </div>
          )}

          {tab === 'security' && (
            <div className="max-w-6xl mx-auto">
              <SecurityCenterPanel />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export function AdminDashboard() {
  return (
    <AdminAuthGate
      title="MEVIKASH Administrative Studio"
      subtitle="Sign in with your authorized Google account or administrator passcode to manage Vikash Meghwal’s academic headquarters."
    >
      <AdminDashboardInner />
    </AdminAuthGate>
  );
}
