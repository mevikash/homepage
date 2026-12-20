import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Globe,
  KeyRound,
  Palette,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ThemeConfig } from '../../db/schema.ts';
import {
  CURATED_SCIENTIFIC_PALETTES,
  DEFAULT_SCIENTIFIC_ACCENT,
  DEFAULT_SCIENTIFIC_BG,
  computeAdaptivePalette,
  persistThemeCache,
} from '../../lib/themeEngine.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useSite } from '../../contexts/SiteContext.tsx';

// ============================================================================
// 1. NAVIGATION & SOCIAL ACCOUNTS MANAGER
// ============================================================================

export function NavigationSocialsManager() {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();

  const [navItems, setNavItems] = useState<Array<{
    id: number;
    label: string;
    slug: string;
    url: string;
    parentId: number | null;
    location: string;
    sortOrder: number;
    isVisible: boolean;
  }>>([]);
  const [socials, setSocials] = useState<Array<{
    id: number;
    platform: string;
    label: string;
    url: string;
    icon: string;
    sortOrder: number;
    isVisible: boolean;
  }>>([]);

  // New nav form
  const [navLabel, setNavLabel] = useState('');
  const [navUrl, setNavUrl] = useState('/');
  const [navLocation, setNavLocation] = useState<'header' | 'footer' | 'directory'>('header');
  const [navParentId, setNavParentId] = useState<string>('');
  const [navOrder, setNavOrder] = useState('10');

  // New social form
  const [socPlatform, setSocPlatform] = useState('Google Scholar');
  const [socLabel, setSocLabel] = useState('');
  const [socUrl, setSocUrl] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [n, s] = await Promise.all([
      apiFetch<typeof navItems>('/api/admin/navigation'),
      apiFetch<typeof socials>('/api/admin/socials'),
    ]);
    setNavItems(n);
    setSocials(s);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const addNav = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!navLabel.trim()) return;
    await apiFetch('/api/admin/navigation', {
      method: 'POST',
      body: JSON.stringify({
        label: navLabel,
        url: navUrl,
        location: navLocation,
        parentId: navParentId ? Number(navParentId) : null,
        sortOrder: Number(navOrder) || 10,
      }),
    });
    setNavLabel('');
    setNavUrl('/');
    setNavParentId('');
    await load();
    await refreshSite();
    setMsg('Navigation item added and synced to public website.');
  };

  const addSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socUrl.trim()) return;
    await apiFetch('/api/admin/socials', {
      method: 'POST',
      body: JSON.stringify({
        platform: socPlatform,
        label: socLabel.trim() || socPlatform,
        url: socUrl,
      }),
    });
    setSocLabel('');
    setSocUrl('');
    await load();
    await refreshSite();
    setMsg('Academic/social profile saved.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Navigation Menus &amp; Academic Profiles
        </h2>
        <p className="text-sm text-slate-500">
          Reorder header, footer, and directory navigation, configure nested submenus, and manage academic identity links.
        </p>
      </div>

      {msg && (
        <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
          {msg}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Navigation Manager */}
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={addNav}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Add Navigation Item</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={navLabel}
                onChange={(e) => setNavLabel(e.target.value)}
                placeholder="Menu Label (e.g. Research)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <input
                type="text"
                required
                value={navUrl}
                onChange={(e) => setNavUrl(e.target.value)}
                placeholder="URL or slug (e.g. /research)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <select
                value={navLocation}
                onChange={(e) => setNavLocation(e.target.value as 'header' | 'footer' | 'directory')}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="header">Header Bar</option>
                <option value="footer">Footer Links</option>
                <option value="directory">Directory</option>
              </select>
              <select
                value={navParentId}
                onChange={(e) => setNavParentId(e.target.value)}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="">Top-Level Item</option>
                {navItems
                  .filter((n) => !n.parentId)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      Child of: {n.label}
                    </option>
                  ))}
              </select>
              <input
                type="number"
                value={navOrder}
                onChange={(e) => setNavOrder(e.target.value)}
                placeholder="Order"
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Menu Item</span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
            {navItems.map((item) => (
              <div key={item.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {item.location.toUpperCase()} · Order {item.sortOrder}
                    {item.parentId ? ` · Nested under #${item.parentId}` : ''}
                    {!item.isVisible ? ' · HIDDEN' : ''}
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {item.label} <span className="font-normal text-slate-500">({item.url})</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/navigation/${item.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ sortOrder: Math.max(0, item.sortOrder - 1) }),
                      });
                      await load();
                      await refreshSite();
                    }}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/navigation/${item.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isVisible: !item.isVisible }),
                      });
                      await load();
                      await refreshSite();
                    }}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {item.isVisible ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/navigation/${item.id}`, { method: 'DELETE' });
                      await load();
                      await refreshSite();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Social & Academic Accounts */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={addSocial}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Academic / Social Profile
            </h3>
            <select
              value={socPlatform}
              onChange={(e) => setSocPlatform(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="Google Scholar">Google Scholar</option>
              <option value="ORCID">ORCID</option>
              <option value="ResearchGate">ResearchGate</option>
              <option value="GitHub">GitHub</option>
              <option value="LinkedIn">LinkedIn</option>
              <option value="arXiv">arXiv</option>
              <option value="X / Twitter">X / Twitter</option>
              <option value="YouTube">YouTube</option>
              <option value="University Directory">University Directory</option>
            </select>
            <input
              type="text"
              value={socLabel}
              onChange={(e) => setSocLabel(e.target.value)}
              placeholder="Display Label (optional)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <input
              type="url"
              required
              value={socUrl}
              onChange={(e) => setSocUrl(e.target.value)}
              placeholder="https://orcid.org/0000-0000-0000-0000"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Profile Link</span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
            {socials.map((s) => (
              <div key={s.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{s.label}</p>
                  <p className="text-slate-500 truncate font-mono text-[11px]">{s.url}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/socials/${s.id}`, { method: 'DELETE' });
                    await load();
                    await refreshSite();
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. THEME & DESIGN SYSTEM DESIGNER
// ============================================================================

interface ThemeRecord {
  id: number;
  name: string;
  isActive: boolean;
  config: ThemeConfig;
}

export function ThemeDesignerPanel() {
  const { apiFetch } = useAuth();
  const { refreshSite, previewPalette } = useSite();

  const [themes, setThemes] = useState<ThemeRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftConfig, setDraftConfig] = useState<ThemeConfig>({
    primaryColor: DEFAULT_SCIENTIFIC_BG,
    secondaryColor: '#0E1522',
    accentColor: DEFAULT_SCIENTIFIC_ACCENT,
    backgroundLight: DEFAULT_SCIENTIFIC_BG,
    backgroundDark: DEFAULT_SCIENTIFIC_BG,
    displayFont: 'Archivo',
    bodyFont: 'Manrope',
    monoFont: 'IBM Plex Mono',
    baseFontSize: 16,
    pageWidth: '1360px',
    sectionSpacing: 'balanced',
    borderRadius: 'none',
    shadowIntensity: 'subtle',
    animationLevel: 'subtle',
    defaultMode: 'dark',
    headerStyle: 'sticky',
    footerStyle: 'editorial',
  });
  const [newPresetName, setNewPresetName] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [datasetInfo, setDatasetInfo] = useState<{
    databaseEngine: string;
    activeTheme: { name: string; accentColor: string; backgroundDark: string; updatedAt: string } | null;
    counts: Record<string, number>;
  } | null>(null);
  const [exportingDataset, setExportingDataset] = useState(false);

  const load = useCallback(async () => {
    const [list, ds] = await Promise.all([
      apiFetch<ThemeRecord[]>('/api/admin/themes'),
      apiFetch<{
        databaseEngine: string;
        activeTheme: { name: string; accentColor: string; backgroundDark: string; updatedAt: string } | null;
        counts: Record<string, number>;
      }>('/api/admin/dataset/status').catch(() => null),
    ]);
    setThemes(list);
    if (ds) setDatasetInfo(ds);
    const active = list.find((t) => t.isActive) || list[0];
    if (active) {
      setSelectedId(active.id);
      setDraftConfig(active.config);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const liveTokens = computeAdaptivePalette({
    accentColor: draftConfig.accentColor,
    backgroundDark: draftConfig.backgroundDark,
    defaultMode: 'dark',
  });

  const updateColorDraft = (patch: Partial<ThemeConfig>) => {
    const next = { ...draftConfig, ...patch, defaultMode: 'dark' as const };
    setDraftConfig(next);
    previewPalette({
      accentColor: next.accentColor,
      backgroundDark: next.backgroundDark,
      defaultMode: 'dark',
    });
  };

  const handleSaveActive = async () => {
    if (!selectedId) return;
    setSaving(true);
    setStatus(null);
    setSaveError(null);
    try {
      const normalizedConfig: ThemeConfig = {
        ...draftConfig,
        defaultMode: 'dark',
        primaryColor: draftConfig.backgroundDark,
        backgroundLight: draftConfig.backgroundDark,
      };
      const updated = await apiFetch<ThemeRecord>(`/api/admin/themes/${selectedId}`, {
        method: 'PUT',
        body: JSON.stringify({ config: normalizedConfig, activate: true }),
      });
      persistThemeCache({
        themeId: updated.id,
        themeName: updated.name,
        palette: computeAdaptivePalette({
          accentColor: normalizedConfig.accentColor,
          backgroundDark: normalizedConfig.backgroundDark,
          defaultMode: 'dark',
        }),
        pageMaxWidth: normalizedConfig.pageWidth || '1360px',
        updatedAt: Date.now(),
      });
      await load();
      await refreshSite();
      setStatus(
        `Saved to PostgreSQL (${updated.name} · ${normalizedConfig.accentColor.toUpperCase()}) and synced instantaneously across the entire website.`
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save theme to database.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    setStatus(null);
    setSaveError(null);
    try {
      const created = await apiFetch<ThemeRecord>('/api/admin/themes', {
        method: 'POST',
        body: JSON.stringify({
          name: newPresetName.trim(),
          config: { ...draftConfig, defaultMode: 'dark' },
          activate: true,
        }),
      });
      persistThemeCache({
        themeId: created.id,
        themeName: created.name,
        palette: liveTokens,
        pageMaxWidth: draftConfig.pageWidth || '1360px',
        updatedAt: Date.now(),
      });
      setNewPresetName('');
      await load();
      await refreshSite();
      setStatus(`Saved "${created.name}" to PostgreSQL and activated globally.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save custom theme preset.');
    }
  };

  const handleExportDataset = async () => {
    setExportingDataset(true);
    setSaveError(null);
    try {
      const res = await fetch('/api/admin/dataset/export', { credentials: 'include' });
      if (!res.ok) throw new Error('Unable to export dataset.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mevikash-dataset-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('Exported full live PostgreSQL dataset backup (JSON).');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Dataset export failed.');
    } finally {
      setExportingDataset(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-theme-designer">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Palette className="w-5 h-5 text-[var(--accent-text)]" />
            <span>Adaptive Site Color &amp; Design System</span>
          </h2>
          <p className="text-sm text-zinc-400">
            Pick any accent or canvas base color—changes persist straight to PostgreSQL and inject into the page HTML before first paint (zero color flash).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingDataset}
            onClick={() => void handleExportDataset()}
            className="px-3.5 py-2 text-xs font-mono uppercase tracking-[0.12em] border border-zinc-700 text-zinc-200 hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors disabled:opacity-50"
          >
            {exportingDataset ? 'Exporting...' : 'Export Dataset JSON'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveActive()}
            data-testid="apply-theme-btn"
            className="px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {saving ? 'Applying...' : 'Apply to Entire Website'}
          </button>
        </div>
      </div>

      {datasetInfo && (
        <div className="border border-zinc-800 bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-zinc-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-white">{datasetInfo.databaseEngine}</span>
            <span aria-hidden="true">·</span>
            <span>
              Active:{' '}
              <strong className="text-[var(--accent-text)] font-medium">
                {datasetInfo.activeTheme?.name} ({datasetInfo.activeTheme?.accentColor})
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums text-zinc-500">
            <span>{datasetInfo.counts.pages || 0} pages</span>
            <span>·</span>
            <span>{datasetInfo.counts.researchProjects || 0} research</span>
            <span>·</span>
            <span>{datasetInfo.counts.publications || 0} pubs</span>
            <span>·</span>
            <span>{datasetInfo.counts.articles || 0} articles</span>
            <span>·</span>
            <span>{datasetInfo.counts.mediaAssets || 0} media</span>
          </div>
        </div>
      )}

      {saveError && (
        <p className="text-xs px-3.5 py-2.5 border border-rose-700/60 bg-rose-950/40 text-rose-300">
          {saveError}
        </p>
      )}

      {status && (
        <p className="text-xs px-3.5 py-2.5 border border-emerald-700/60 bg-emerald-950/40 text-emerald-300">
          {status}
        </p>
      )}

      {/* One-Click Scientific Color Palettes */}
      <div className="border border-zinc-800 bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase tracking-[0.16em] text-zinc-400">
            One-Click Scientific Palettes (Instant Live Preview)
          </h3>
          <span className="text-[11px] font-mono text-zinc-500">
            Auto WCAG AA Contrast · {liveTokens.contrastAccentOnCanvas}:1 text / {liveTokens.contrastFgOnAccent}:1 button
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {CURATED_SCIENTIFIC_PALETTES.map((p) => {
            const selected =
              draftConfig.accentColor.toUpperCase() === p.accentColor.toUpperCase() &&
              draftConfig.backgroundDark.toUpperCase() === p.backgroundDark.toUpperCase();
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`palette-preset-${p.id}`}
                onClick={() =>
                  updateColorDraft({
                    accentColor: p.accentColor,
                    backgroundDark: p.backgroundDark,
                    primaryColor: p.backgroundDark,
                  })
                }
                className={`text-left p-3 border transition-colors ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-zinc-800 bg-[var(--bg-canvas)] hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-5 h-5 border border-white/20 shrink-0"
                    style={{ backgroundColor: p.accentColor }}
                  />
                  <span
                    className="w-5 h-5 border border-white/15 shrink-0"
                    style={{ backgroundColor: p.backgroundDark }}
                  />
                </div>
                <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                <p className="text-[10px] font-mono text-zinc-500 uppercase mt-0.5">{p.accentColor}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved DB Theme Presets */}
        <div className="lg:col-span-4 space-y-4">
          <div className="border border-zinc-800 bg-[var(--bg-surface)] divide-y divide-zinc-800">
            {themes.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  setSelectedId(t.id);
                  setDraftConfig(t.config);
                  previewPalette({
                    accentColor: t.config.accentColor,
                    backgroundDark: t.config.backgroundDark,
                    defaultMode: 'dark',
                  });
                }}
                className={`p-3.5 cursor-pointer flex items-center justify-between transition-colors ${
                  selectedId === t.id ? 'bg-[var(--bg-elevated)]' : 'hover:bg-zinc-900/50'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-white">{t.name}</p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    {t.config.accentColor} · {t.isActive ? 'ACTIVE' : 'SAVED'}
                  </p>
                </div>
                <span
                  className="w-5 h-5 border border-zinc-600"
                  style={{ backgroundColor: t.config.accentColor }}
                />
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreatePreset}
            className="border border-zinc-800 bg-[var(--bg-surface)] p-4 space-y-2.5"
          >
            <h3 className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
              Save Custom Palette Preset
            </h3>
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="e.g. UT Austin Cryo Slate"
              className="w-full px-3 py-2 text-xs border border-zinc-700 bg-[var(--bg-canvas)] text-white focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="w-full px-3 py-2 text-xs font-mono uppercase tracking-[0.12em] border border-zinc-700 text-zinc-200 hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors"
            >
              Save New Preset
            </button>
          </form>
        </div>

        {/* Custom Color Picker + Auto Contrast Harmonizer + Layout Controls */}
        <div className="lg:col-span-8 space-y-5">
          <div className="border border-zinc-800 bg-[var(--bg-surface)] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-mono uppercase tracking-[0.12em] text-zinc-400 mb-1.5">
                Primary Accent Color (Dots, Links, CTAs)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Primary Accent Color Picker"
                  value={draftConfig.accentColor}
                  onChange={(e) => updateColorDraft({ accentColor: e.target.value })}
                  className="w-10 h-10 border border-zinc-700 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  data-testid="accent-hex-input"
                  value={draftConfig.accentColor}
                  onChange={(e) => updateColorDraft({ accentColor: e.target.value })}
                  className="flex-1 px-3 py-2 font-mono border border-zinc-700 bg-[var(--bg-canvas)] text-white focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono uppercase tracking-[0.12em] text-zinc-400 mb-1.5">
                Canvas Base Surface Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Canvas Base Surface Color Picker"
                  value={draftConfig.backgroundDark}
                  onChange={(e) => updateColorDraft({ backgroundDark: e.target.value })}
                  className="w-10 h-10 border border-zinc-700 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={draftConfig.backgroundDark}
                  onChange={(e) => updateColorDraft({ backgroundDark: e.target.value })}
                  className="flex-1 px-3 py-2 font-mono border border-zinc-700 bg-[var(--bg-canvas)] text-white focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono uppercase tracking-[0.12em] text-zinc-400 mb-1.5">
                Page Max Width
              </label>
              <select
                value={draftConfig.pageWidth}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    pageWidth: e.target.value as ThemeConfig['pageWidth'],
                  })
                }
                className="w-full px-3 py-2 border border-zinc-700 bg-[var(--bg-canvas)] text-white"
              >
                <option value="1080px">Compact Monograph (1080px)</option>
                <option value="1200px">Standard Academic (1200px)</option>
                <option value="1360px">Wide Research Showcase (1360px)</option>
              </select>
            </div>

            <div>
              <label className="block font-mono uppercase tracking-[0.12em] text-zinc-400 mb-1.5">
                Section Spacing
              </label>
              <select
                value={draftConfig.sectionSpacing}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    sectionSpacing: e.target.value as ThemeConfig['sectionSpacing'],
                  })
                }
                className="w-full px-3 py-2 border border-zinc-700 bg-[var(--bg-canvas)] text-white"
              >
                <option value="compact">Compact</option>
                <option value="balanced">Balanced</option>
                <option value="spacious">Spacious</option>
              </select>
            </div>
          </div>

          {/* Live Automatic Contrast & Harmony Preview */}
          <div
            className="border p-5 space-y-4"
            style={{
              backgroundColor: liveTokens.bgCanvas,
              borderColor: liveTokens.borderSubtle,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span style={{ color: liveTokens.accentText }}>
                AUTO-CONTRAST HARMONY PREVIEW
              </span>
              <span style={{ color: liveTokens.textMuted }}>
                Text {liveTokens.contrastAccentOnCanvas}:1 · Button {liveTokens.contrastFgOnAccent}:1 (WCAG AA)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="inline-block w-2.5 h-2.5"
                style={{ backgroundColor: liveTokens.accent }}
              />
              <span className="text-sm font-semibold" style={{ color: liveTokens.textPrimary }}>
                me<span style={{ color: liveTokens.accentText }}>Vikash</span>
              </span>
              <span
                className="px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-[0.14em] font-semibold"
                style={{
                  backgroundColor: liveTokens.accent,
                  color: liveTokens.accentFg,
                }}
              >
                Primary Action Button
              </span>
              <span
                className="px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-[0.14em] border"
                style={{
                  borderColor: liveTokens.accentBorder,
                  color: liveTokens.accentText,
                  backgroundColor: liveTokens.accentSoft,
                }}
              >
                Secondary Outline
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. IDENTITY, SEO, PROFILE & 3D HERO CONFIGURATION
// ============================================================================

export function IdentitySeoHeroPanel() {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();

  const [profile, setProfile] = useState<Record<string, string>>({});
  const [identity, setIdentity] = useState<Record<string, string | boolean>>({});
  const [hero3d, setHero3d] = useState<Record<string, string | boolean>>({});
  const [integrations, setIntegrations] = useState<Record<string, boolean>>({});
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<{
      settings: {
        profile?: Record<string, string>;
        identity?: Record<string, string | boolean>;
        hero3d?: Record<string, string | boolean>;
      };
      integrations: Record<string, boolean>;
    }>('/api/admin/settings');
    setProfile(res.settings.profile || {});
    setIdentity(res.settings.identity || {});
    setHero3d(res.settings.hero3d || {});
    setIntegrations(res.integrations || {});
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveNamespace = async (key: 'profile' | 'identity' | 'hero3d', value: Record<string, unknown>) => {
    await apiFetch(`/api/admin/settings/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    });
    await refreshSite();
    setSavedMsg(`Saved "${key}" configuration to PostgreSQL.`);
    setTimeout(() => setSavedMsg(null), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Globe className="w-5 h-5 text-blue-600" />
          <span>Academic Profile, SEO, Branding &amp; 3D Hero Settings</span>
        </h2>
        <p className="text-sm text-slate-500">
          Every identity field, favicon, custom domain, and interactive 3D hero configuration is managed here and persisted in PostgreSQL.
        </p>
      </div>

      {savedMsg && (
        <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
          {savedMsg}
        </p>
      )}

      {/* Profile Settings */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Scholar Identity &amp; Hero Profile</h3>
          <button
            type="button"
            onClick={() => void saveNamespace('profile', profile)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Save Profile
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            ['fullName', 'Full Name & Credentials'],
            ['academicTitle', 'Academic Designation'],
            ['university', 'University / Institute'],
            ['department', 'Department / Faculty'],
            ['specialization', 'Research Specialization'],
            ['emailDisplay', 'Public Contact Email'],
            ['officeLocation', 'Office / Laboratory Location'],
            ['orcidId', 'ORCID Identifier'],
            ['portraitUrl', 'Portrait Image URL'],
            ['cvUrl', 'CV Download Link / Route'],
          ].map(([field, label]) => (
            <div key={field}>
              <label className="block font-medium text-slate-500 mb-1">{label}</label>
              <input
                type="text"
                value={profile[field] || ''}
                onChange={(e) => setProfile({ ...profile, [field]: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          ))}
          <div className="md:col-span-2">
            <label className="block font-medium text-slate-500 mb-1">Short Biography</label>
            <textarea
              rows={3}
              value={profile.shortBio || ''}
              onChange={(e) => setProfile({ ...profile, shortBio: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Identity & SEO */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Website Branding, SEO &amp; Domain</h3>
          <button
            type="button"
            onClick={() => void saveNamespace('identity', identity)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Save Identity &amp; SEO
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            ['siteTitle', 'Site Title'],
            ['logoText', 'Header Wordmark'],
            ['logoUrl', 'Custom Logo URL (optional)'],
            ['faviconUrl', 'Favicon URL'],
            ['customDomain', 'Canonical / Custom Domain'],
            ['copyrightText', 'Footer Copyright Notice'],
          ].map(([field, label]) => (
            <div key={field}>
              <label className="block font-medium text-slate-500 mb-1">{label}</label>
              <input
                type="text"
                value={String(identity[field] || '')}
                onChange={(e) => setIdentity({ ...identity, [field]: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          ))}
          <div className="md:col-span-2">
            <label className="block font-medium text-slate-500 mb-1">Global Meta Description</label>
            <textarea
              rows={2}
              value={String(identity.siteDescription || '')}
              onChange={(e) => setIdentity({ ...identity, siteDescription: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
          <label className="flex items-center gap-2 md:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              checked={identity.allowSearchIndexing !== false}
              onChange={(e) => setIdentity({ ...identity, allowSearchIndexing: e.target.checked })}
            />
            <span className="text-slate-700 dark:text-slate-300">
              Allow search engine indexing for published public pages (admin &amp; vault remain strictly noindex)
            </span>
          </label>
        </div>
      </div>

      {/* 3D Hero & Background Video Controls + Integration Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              3D Specimen &amp; Background Video Stage
            </h3>
            <button
              type="button"
              onClick={() => void saveNamespace('hero3d', hero3d)}
              className="px-3.5 py-1.5 text-xs font-mono font-semibold uppercase tracking-wider rounded bg-amber-500 text-black hover:bg-amber-400"
            >
              Save Motion &amp; 3D
            </button>
          </div>
          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hero3d.enabled !== false}
                onChange={(e) => setHero3d({ ...hero3d, enabled: e.target.checked })}
              />
              <span>Enable interactive Three.js 3D exhibit on landing page</span>
            </label>
            <div>
              <label className="block font-medium text-slate-500 mb-1">
                Hero &amp; Stage Background Video URL (MP4 / WebM)
              </label>
              <input
                type="text"
                value={String(hero3d.backgroundVideoUrl || '/media/ambient-lattice-beam.mp4')}
                onChange={(e) => setHero3d({ ...hero3d, backgroundVideoUrl: e.target.value })}
                placeholder="/media/ambient-lattice-beam.mp4 or uploaded media URL"
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[
                  { label: 'Optical Lattice Beam', url: '/media/ambient-lattice-beam.mp4' },
                  { label: 'UHV STM Scan', url: '/media/ambient-stm-scan.mp4' },
                  { label: 'Lorenz Orbital Field', url: '/media/ambient-lorenz-field.mp4' },
                ].map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setHero3d({ ...hero3d, backgroundVideoUrl: preset.url })}
                    className="px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 hover:border-amber-500 hover:text-amber-500"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-500 mb-1">Default 3D Scientific Model Preset</label>
              <select
                value={String(hero3d.preset || 'molecular')}
                onChange={(e) => setHero3d({ ...hero3d, preset: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="molecular">Ferrocenyl Molecular Complex</option>
                <option value="lattice">HOPG SMON Lattice Array</option>
                <option value="orbital">Atomic Orbital Harmonics</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-500 mb-1">
                Custom GLB / GLTF 3D Model URL (optional override)
              </label>
              <input
                type="text"
                value={String(hero3d.customModelUrl || '')}
                onChange={(e) => setHero3d({ ...hero3d, customModelUrl: e.target.value })}
                placeholder="/src/assets/models/molecule.glb or https://..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Infrastructure &amp; Service Endpoints</h3>
          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <dt className="text-slate-500">PostgreSQL Database</dt>
              <dd className="font-mono text-emerald-600 dark:text-emerald-400">
                {integrations.postgresConnected ? 'Connected' : 'Pending'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <dt className="text-slate-500">Firebase Authentication</dt>
              <dd className="font-mono text-emerald-600 dark:text-emerald-400">
                {integrations.firebaseAuthConfigured ? 'Configured' : 'Pending'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/70">
              <dt className="text-slate-500">Server AI Drafting Route</dt>
              <dd className="font-mono text-slate-700 dark:text-slate-300">
                {integrations.geminiConfigured ? 'Connected (Server-Side Only)' : 'Inactive (Server Secret Not Set)'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <dt className="text-slate-500">Outbound SMTP Notifications</dt>
              <dd className="font-mono text-slate-700 dark:text-slate-300">
                {integrations.smtpConfigured ? 'Configured' : 'Optional (Inbox stored in PostgreSQL)'}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. AI ASSISTANT WITH STRICT HUMAN-IN-THE-LOOP APPROVAL QUEUE
// ============================================================================

interface AiProposalRecord {
  id: number;
  taskType: string;
  promptSummary: string;
  proposedContent: {
    title?: string;
    summary?: string;
    body?: string;
    seoTitle?: string;
    seoDescription?: string;
    suggestedTags?: string[];
    rationale?: string;
  };
  status: string;
  createdAt: string;
}

export function AiAssistantPanel() {
  const { apiFetch } = useAuth();
  const [taskType, setTaskType] = useState('academic_writing');
  const [prompt, setPrompt] = useState('');
  const [context, setContext] = useState('');
  const [proposals, setProposals] = useState<AiProposalRecord[]>([]);
  const [modelName, setModelName] = useState('gemini-4-hydrogen');
  const [dailyLimit, setDailyLimit] = useState(100);
  const [usageToday, setUsageToday] = useState(0);
  const [geminiAvailable, setGeminiAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<{
      config: { modelName: string; dailyLimit: number; usageToday: number } | null;
      proposals: AiProposalRecord[];
      geminiAvailable: boolean;
    }>('/api/admin/ai/config');
    if (res.config) {
      setModelName(res.config.modelName);
      setDailyLimit(res.config.dailyLimit);
      setUsageToday(res.config.usageToday);
    }
    setProposals(res.proposals || []);
    setGeminiAvailable(res.geminiAvailable);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/admin/ai/propose', {
        method: 'POST',
        body: JSON.stringify({ taskType, prompt, context }),
      });
      setPrompt('');
      setContext('');
      await load();
      setMsg('Proposal generated and queued for explicit human review (not published).');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to generate AI proposal.');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (id: number, decision: 'approved' | 'rejected', saveAsDraftArticle: boolean) => {
    await apiFetch(`/api/admin/ai/proposals/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, saveAsDraftArticle }),
    });
    await load();
    setMsg(
      decision === 'approved'
        ? saveAsDraftArticle
          ? 'Approved proposal and saved as an unpublished Draft article.'
          : 'Proposal approved and logged.'
        : 'Proposal rejected.'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-blue-600" />
            <span>AI Academic Assistant &amp; Human Approval Queue</span>
          </h2>
          <p className="text-sm text-slate-500">
            Strictly human-in-the-loop: AI proposals can never auto-publish, send emails, delete records, or modify security settings.
          </p>
        </div>
        <p className="text-xs font-mono text-slate-500 tabular-nums">
          Model: {modelName} · Usage: {usageToday} / {dailyLimit} today
        </p>
      </div>

      {!geminiAvailable && (
        <p className="text-xs px-3.5 py-2.5 border border-zinc-700 bg-zinc-900/70 text-zinc-300">
          Server-side AI drafting is currently disabled because no server secret is configured in your hosting environment.
        </p>
      )}
      {msg && <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">{msg}</p>}
      {err && <p className="text-xs px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">{err}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Generate Proposal</h3>
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="academic_writing">Academic Article Draft</option>
            <option value="research_summary">Research Project Summary</option>
            <option value="publication_abstract">Publication Abstract Refinement</option>
            <option value="seo_metadata">SEO Title &amp; Meta Description</option>
            <option value="layout_suggestion">Page Layout Structure Suggestion</option>
            <option value="proofreading">Academic Proofreading</option>
            <option value="announcement">News / Seminar Announcement</option>
          </select>
          <textarea
            rows={4}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the academic topic, target audience, or editing goal..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <textarea
            rows={3}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Optional source notes, equations, or publication excerpt..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{busy ? 'Generating Proposal...' : 'Generate Draft Proposal'}</span>
          </button>

          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-slate-700 dark:text-slate-300">AI Model &amp; Limit Controls</p>
            <div className="flex gap-2">
              <select
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Default)</option>
                <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite</option>
                <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro Preview</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch('/api/admin/ai/config', {
                    method: 'PUT',
                    body: JSON.stringify({ modelName, dailyLimit }),
                  });
                  setMsg('Updated AI configuration.');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Save
              </button>
            </div>
          </div>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Proposal Review Queue ({proposals.length})
          </h3>
          {proposals.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-6 text-xs text-slate-500">
              No AI proposals generated yet. Every generated draft appears here for explicit approval before entering your CMS drafts.
            </div>
          ) : (
            proposals.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono text-slate-500">
                      {p.taskType} · {p.status.toUpperCase()} · {new Date(p.createdAt).toLocaleString()}
                    </p>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {p.proposedContent.title || p.promptSummary}
                    </h4>
                  </div>
                </div>
                {p.proposedContent.summary && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">{p.proposedContent.summary}</p>
                )}
                {p.proposedContent.body && (
                  <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {p.proposedContent.body}
                  </pre>
                )}
                {p.status === 'pending_approval' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleReview(p.id, 'approved', true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve &amp; Save as Draft Article</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReview(p.id, 'rejected', false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. SECURITY CENTER, RBAC, PASSKEYS, SESSIONS & AUDIT LOGS
// ============================================================================

export function SecurityCenterPanel() {
  const { apiFetch, admin } = useAuth();
  const [users, setUsers] = useState<Array<{
    id: number;
    email: string;
    displayName: string;
    role: string;
    mfaEnabled: boolean;
    passkeyCredentials: Array<{ id: string; label: string; createdAt: string }>;
  }>>([]);
  const [sessionsList, setSessionsList] = useState<Array<{
    id: number;
    ipAddress: string;
    userAgent: string;
    expiresAt: string;
    revokedAt: string | null;
    createdAt: string;
  }>>([]);
  const [logs, setLogs] = useState<Array<{
    id: number;
    actorEmail: string;
    action: string;
    resourceType: string;
    scope: string;
    ipAddress: string;
    createdAt: string;
  }>>([]);
  const [passkeyLabel, setPasskeyLabel] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<{
      users: typeof users;
      sessions: typeof sessionsList;
      auditLogs: typeof logs;
    }>('/api/admin/security');
    setUsers(res.users || []);
    setSessionsList(res.sessions || []);
    setLogs(res.auditLogs || []);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const registerPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passkeyLabel.trim()) return;
    await apiFetch('/api/admin/security/passkey', {
      method: 'POST',
      body: JSON.stringify({ label: passkeyLabel.trim() }),
    });
    setPasskeyLabel('');
    await load();
    setMsg('Passkey credential registered and MFA enforcement recorded.');
  };

  const filteredLogs = logs.filter((l) => scopeFilter === 'all' || l.scope === scopeFilter);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-blue-600" />
          <span>Security Center, RBAC, Sessions &amp; Audit Logs</span>
        </h2>
        <p className="text-sm text-slate-500">
          Server-verified authentication, role-based access control, active session revocation, and immutable security audit trail.
        </p>
      </div>

      {msg && <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">{msg}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* RBAC Users & Passkeys */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Administrative Accounts &amp; Roles
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((u) => (
                <div key={u.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{u.displayName}</p>
                    <p className="text-slate-500 font-mono text-[11px]">
                      {u.email} · MFA: {u.mfaEnabled ? 'Enabled' : 'Standard'} · Passkeys: {u.passkeyCredentials?.length || 0}
                    </p>
                  </div>
                  {admin?.role === 'super_admin' ? (
                    <select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      onChange={async (e) => {
                        await apiFetch(`/api/admin/users/${u.id}/role`, {
                          method: 'PATCH',
                          body: JSON.stringify({ role: e.target.value }),
                        });
                        await load();
                        setMsg(`Updated role for ${u.email}.`);
                      }}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="super_admin">super_admin</option>
                      <option value="editor">editor</option>
                      <option value="reviewer">reviewer</option>
                    </select>
                  ) : (
                    <span className="font-mono text-slate-500">{u.role}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={registerPasskey}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>Register Passkey / Hardware Security Key</span>
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={passkeyLabel}
                onChange={(e) => setPasskeyLabel(e.target.value)}
                placeholder="Device label (e.g. Lab MacBook Touch ID / YubiKey 5)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
              >
                Register Key
              </button>
            </div>
          </form>
        </div>

        {/* Active Sessions */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Active &amp; Recent Admin Sessions
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {sessionsList.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">No server-issued passcode sessions recorded.</p>
            ) : (
              sessionsList.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] text-slate-500">
                      IP {s.ipAddress || 'unknown'} · {s.revokedAt ? 'REVOKED' : 'ACTIVE'}
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 truncate">{s.userAgent || 'Browser Session'}</p>
                  </div>
                  {!s.revokedAt && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/security/sessions/${s.id}`, { method: 'DELETE' });
                        await load();
                      }}
                      className="px-2.5 py-1 text-[11px] rounded border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 shrink-0"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Security &amp; Publishing Audit Trail</h3>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="all">All Scopes</option>
            <option value="admin">Admin CMS</option>
            <option value="security">Authentication &amp; RBAC</option>
            <option value="vault">Private Vault</option>
            <option value="ai">AI Proposals</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-medium">Timestamp</th>
                <th className="py-2 pr-3 font-medium">Action</th>
                <th className="py-2 pr-3 font-medium">Actor</th>
                <th className="py-2 pr-3 font-medium">Scope</th>
                <th className="py-2 font-medium">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredLogs.slice(0, 40).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3 font-mono text-slate-900 dark:text-slate-100">{log.action}</td>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">{log.actorEmail || 'system'}</td>
                  <td className="py-2 pr-3 font-mono uppercase text-[10px] text-slate-500">{log.scope}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{log.resourceType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
