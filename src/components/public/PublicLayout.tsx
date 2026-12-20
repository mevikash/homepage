import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Lock,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useSite } from '../../contexts/SiteContext.tsx';
import { sanitizeHref } from '../../lib/domain.ts';
import { formatDocDateStamp, formatLiveClock } from '../../lib/physicsField.ts';
import { resolveAssetUrl } from './SectionRenderer.tsx';

export function MeVikashLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconDim = size === 'sm' ? 19 : 23;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Hexagonal HOPG atomic lattice frame */}
        <polygon
          points="14,2 24.4,8 24.4,20 14,26 3.6,20 3.6,8"
          stroke="var(--accent)"
          strokeWidth="1.4"
          strokeOpacity="0.9"
          fill="var(--bg-surface)"
        />
        {/* Inner STM probe diamond geometry */}
        <polygon
          points="14,6.5 20.5,14 14,21.5 7.5,14"
          stroke="#E4E4E7"
          strokeWidth="1"
          strokeOpacity="0.65"
        />
        {/* Calibrated adaptive atomic tunneling core */}
        <circle cx="14" cy="14" r="2.6" fill="var(--accent)" />
        <circle cx="14" cy="2" r="1.4" fill="var(--accent)" />
        <circle cx="24.4" cy="20" r="1.4" fill="var(--accent)" />
        <circle cx="3.6" cy="20" r="1.4" fill="var(--accent)" />
      </svg>
      <span className="font-display text-[16px] sm:text-[17px] tracking-[-0.02em] leading-none">
        <span className="font-normal text-zinc-200">me</span>
        <span className="font-semibold text-[var(--accent-text)]">Vikash</span>
      </span>
    </span>
  );
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { site } = useSite();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const identity = site?.settings?.identity;
  const profile = site?.settings?.profile;
  const logoUrl = String(identity?.logoUrl || '');
  const copyrightText = String(
    identity?.copyrightText ||
      `© ${new Date().getFullYear()} VIKASH MEGHWAL (meVikash) — ALL RIGHTS RESERVED`
  );
  const contactEmail = String(profile?.emailDisplay || 'mevikash.iitk@gmail.com');
  const officeLocation = String(
    profile?.officeLocation ||
      'Texas Materials Institute & Oden Institute · The University of Texas at Austin'
  );
  const docDateStamp = formatDocDateStamp(now);
  const liveClock = formatLiveClock(now);

  const headerLinks = useMemo(() => {
    const items = (site?.navigation || []).filter((n) => n.location === 'header' && n.isVisible);
    const roots = items.filter((n) => !n.parentId).slice(0, 5);
    return roots.map((root) => ({
      ...root,
      children: items.filter((n) => n.parentId === root.id),
    }));
  }, [site?.navigation]);

  const directoryLinks = useMemo(() => {
    return (site?.navigation || []).filter((n) => n.location === 'directory' && n.isVisible);
  }, [site?.navigation]);

  const footerLinks = useMemo(() => {
    return (site?.navigation || []).filter((n) => n.location === 'footer' && n.isVisible);
  }, [site?.navigation]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return (site?.pages || [])
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [searchQuery, site?.pages]);

  const isActivePath = (url: string) => {
    if (url === '/') return location.pathname === '/';
    return location.pathname === url || location.pathname.startsWith(`${url}/`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Static Architectural Viewport Registration Dots — FIXED and dynamically colored via --accent */}
      <div
        aria-hidden="true"
        data-testid="static-viewport-dots"
        className="pointer-events-none fixed top-[68px] sm:top-[72px] bottom-3 left-3 right-3 sm:left-5 sm:right-5 z-40"
      >
        <span className="absolute top-0 left-0 w-1.5 h-1.5 sm:w-2 sm:h-2 bg-[var(--accent)]" />
        <span className="absolute top-0 right-0 w-1.5 h-1.5 sm:w-2 sm:h-2 bg-[var(--accent)]" />
        <span className="absolute bottom-0 left-0 w-1.5 h-1.5 sm:w-2 sm:h-2 bg-[var(--accent)]" />
        <span className="absolute bottom-0 right-0 w-1.5 h-1.5 sm:w-2 sm:h-2 bg-[var(--accent)]" />
      </div>

      {/* Unified 3-Zone Top Bar (Consistent across Desktop, Tablet, and Mobile) */}
      <header className="sticky top-0 z-50 border-b border-zinc-900 bg-[var(--bg-canvas)]/95">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Custom meVikash Wordmark */}
          <Link
            to="/"
            aria-label="meVikash Home"
            className="flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]"
          >
            {logoUrl ? (
              <img
                src={resolveAssetUrl(logoUrl)}
                alt="meVikash"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-sm object-cover"
              />
            ) : (
              <MeVikashLogo />
            )}
          </Link>

          {/* Zone 2: Single-Line Navigation Links (Visible on Tablet & Desktop) */}
          <nav
            aria-label="Primary Academic Navigation"
            className="hidden sm:flex items-center gap-4 md:gap-7 text-[10px] md:text-[11px] font-mono tracking-[0.16em] md:tracking-[0.2em] uppercase text-zinc-400"
          >
            {headerLinks.map((item) =>
              item.children.length > 0 ? (
                <div key={item.id} className="relative group">
                  <Link
                    to={sanitizeHref(item.url)}
                    className={`inline-flex items-center gap-1 py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                      isActivePath(item.url) ? 'text-white border-b border-[var(--accent)]' : ''
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronDown className="w-3 h-3 opacity-60" />
                  </Link>
                  <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-150 absolute left-0 top-full pt-2 w-52 z-50">
                    <div className="border border-zinc-800 bg-[var(--bg-surface)] shadow-xl py-1.5">
                      {item.children.map((child) => (
                        <Link
                          key={child.id}
                          to={sanitizeHref(child.url)}
                          className="block px-4 py-2 text-[11px] font-mono tracking-[0.14em] uppercase text-zinc-300 hover:bg-zinc-900 hover:text-[var(--accent-text)] whitespace-nowrap truncate"
                        >
                          {child.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <Link
                  key={item.id}
                  to={sanitizeHref(item.url)}
                  className={`py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                    isActivePath(item.url) ? 'text-white border-b border-[var(--accent)]' : ''
                  }`}
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>

          {/* Zone 3: Single Primary Action + Compact Mobile Menu Button */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/contact"
              className="inline-flex items-center justify-center px-3 sm:px-4 py-1.5 sm:py-2 text-[10px] sm:text-[11px] font-mono font-medium uppercase tracking-[0.16em] border border-[var(--accent-border)] text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="sm:hidden p-1.5 border border-zinc-800 text-zinc-200 hover:border-[var(--accent)] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Compact Horizontal Link Bar (Preserves Desktop/Tablet Visual Parity on Mobile) */}
        <nav
          aria-label="Mobile Quick Navigation"
          className="sm:hidden border-t border-zinc-900/90 px-4 py-1.5 flex items-center justify-between gap-3 overflow-x-auto text-[10px] font-mono tracking-[0.14em] uppercase text-zinc-400"
        >
          {headerLinks.map((item) => (
            <Link
              key={item.id}
              to={sanitizeHref(item.url)}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                isActivePath(item.url)
                  ? 'text-[var(--accent-text)] border-b border-[var(--accent)]'
                  : 'hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Mobile Full Directory Drawer */}
        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-zinc-900 bg-[var(--bg-surface)] px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {directoryLinks.map((item) => (
                <Link
                  key={item.id}
                  to={sanitizeHref(item.url)}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`px-3 py-2 text-[11px] font-mono uppercase tracking-[0.1em] truncate border ${
                    isActivePath(item.url)
                      ? 'border-[var(--accent)] text-[var(--accent-text)]'
                      : 'border-zinc-800 text-zinc-300'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="pt-2.5 border-t border-zinc-800 flex items-center justify-between gap-3">
              <Link
                to="/private-vault"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-300"
              >
                <Lock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span>Private Vault</span>
              </Link>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase text-[var(--accent-text)]"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Admin Studio</span>
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {children}
      </main>

      {/* Compact, Serious Scientific Correspondence Strip */}
      <section className="w-full bg-[var(--bg-surface)] text-white border-t border-zinc-800/80">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8 py-7 sm:py-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--accent-text)]">
              Academic &amp; Research Correspondence
            </p>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <a
                href={`mailto:${contactEmail}`}
                className="font-display text-xl sm:text-2xl font-medium text-white hover:text-[var(--accent-text)] transition-colors break-all"
              >
                {contactEmail}
              </a>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
              {officeLocation} · BS-MS Chemical Science, IIT Kanpur
            </p>
          </div>

          <div className="md:col-span-5 flex flex-wrap md:justify-end items-center gap-2.5">
            <Link
              to="/research"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-[11px] font-mono uppercase tracking-[0.14em] border border-zinc-700 text-zinc-200 hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap"
            >
              <span>Research Programs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/articles"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-[11px] font-mono uppercase tracking-[0.14em] border border-zinc-700 text-zinc-200 hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap"
            >
              <span>Technical Articles</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-[11px] font-mono uppercase tracking-[0.14em] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <span>Direct Inquiry</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Compact Architectural Footer with Live Ticking Clock */}
      <footer
        data-testid="site-footer"
        className="bg-[#04060A] text-zinc-400 border-t border-zinc-900"
      >
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8 py-6 sm:py-7 space-y-5">
          {/* Row 1: Brand + Date + Live Ticking Clock + Utilities */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-900">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <Link to="/" aria-label="meVikash Home">
                <MeVikashLogo size="sm" />
              </Link>
              <span className="h-3.5 w-px bg-zinc-800" aria-hidden="true" />
              <span className="text-[11px] font-mono tracking-[0.16em] text-zinc-400 tabular-nums">
                {docDateStamp}
              </span>
              <span className="h-3.5 w-px bg-zinc-800" aria-hidden="true" />
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tracking-[0.14em] text-[var(--accent-text)] tabular-nums">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <time data-testid="footer-live-clock" aria-label="Live local clock">
                  {liveClock}
                </time>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSearchOpen((v) => !v)}
                  aria-label="Search academic pages"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.12em] border border-zinc-800 text-zinc-300 hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>Search</span>
                </button>
                {searchOpen && (
                  <div className="absolute left-0 sm:left-auto sm:right-0 bottom-full mb-2 w-72 sm:w-80 border border-zinc-800 bg-[var(--bg-surface)] shadow-2xl p-3 z-50">
                    <label htmlFor="site-search-input" className="sr-only">
                      Search published academic pages
                    </label>
                    <input
                      id="site-search-input"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter pages (e.g. research, cv)..."
                      autoFocus
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-800 bg-[var(--bg-canvas)] text-white focus:outline-none focus:border-[var(--accent)]"
                    />
                    {searchResults.length > 0 ? (
                      <ul className="mt-2 max-h-52 overflow-y-auto divide-y divide-zinc-900">
                        {searchResults.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                navigate(p.slug === 'home' ? '/' : `/${p.slug}`);
                              }}
                              className="w-full text-left px-2 py-2 hover:bg-zinc-900/80"
                            >
                              <div className="text-xs font-medium text-white">{p.title}</div>
                              <div className="text-[11px] text-zinc-500 truncate">{p.description}</div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : searchQuery.trim() ? (
                      <p className="mt-2 text-xs text-zinc-500">No matching published pages.</p>
                    ) : null}
                  </div>
                )}
              </div>

              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.12em] border border-zinc-800 text-zinc-300 hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3 h-3" />
                <span>Admin Studio</span>
              </Link>

              <Link
                to="/private-vault"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.12em] border border-zinc-800 text-zinc-300 hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3 h-3" />
                <span>Private Vault</span>
              </Link>
            </div>
          </div>

          {/* Row 2: Compact Multi-Column Directory */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-x-4 gap-y-1.5 pb-5 border-b border-zinc-900 text-[11px] font-mono">
            {directoryLinks.map((item) => (
              <Link
                key={item.id}
                to={sanitizeHref(item.url)}
                className={`truncate py-0.5 uppercase tracking-[0.1em] transition-colors ${
                  isActivePath(item.url)
                    ? 'text-[var(--accent-text)] font-medium'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>

          {/* Row 3: Tight Copyright & Quick Links */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[10px] sm:text-[11px] font-mono tracking-[0.1em] text-zinc-500">
            <p className="text-zinc-400">{copyrightText}</p>
            <div className="flex flex-wrap items-center gap-4 uppercase">
              {footerLinks.slice(0, 5).map((item) => (
                <Link
                  key={item.id}
                  to={sanitizeHref(item.url)}
                  className="hover:text-[var(--accent-text)] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </Link>
              ))}
              <a
                href="/sitemap.xml"
                className="hover:text-[var(--accent-text)] transition-colors whitespace-nowrap"
              >
                Sitemap
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
