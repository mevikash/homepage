import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Download,
  FileUp,
  FolderPlus,
  Mail,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useSite } from '../../contexts/SiteContext.tsx';
import { RichMarkdownLatex } from '../RichContent.tsx';

// ============================================================================
// 1. PUBLICATIONS MANAGER (MANUAL + BIBTEX IMPORT + CROSSREF DOI LOOKUP)
// ============================================================================

export function PublicationsManager() {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();

  const [items, setItems] = useState<Array<{
    id: number;
    title: string;
    authors: string[];
    journal: string;
    year: number;
    doi: string;
    publicationType: string;
    status: string;
    featured: boolean;
    bibtex: string;
  }>>([]);
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [journal, setJournal] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [doi, setDoi] = useState('');
  const [abstract, setAbstract] = useState('');
  const [pubType, setPubType] = useState('journal');
  const [bibtexImport, setBibtexImport] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const load = useCallback(async () => {
    const data = await apiFetch<typeof items>('/api/admin/publications');
    setItems(data);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDoiLookup = async () => {
    if (!doi.trim()) return;
    setLookingUp(true);
    setErr(null);
    setMsg(null);
    try {
      const meta = await apiFetch<{
        title: string;
        authors: string[];
        journal: string;
        year: number;
        abstract: string;
        publicationType: string;
      }>('/api/admin/publications/doi-lookup', {
        method: 'POST',
        body: JSON.stringify({ doi }),
      });
      setTitle(meta.title || title);
      setAuthors((meta.authors || []).join(', '));
      setJournal(meta.journal || '');
      setYear(String(meta.year || new Date().getFullYear()));
      setAbstract(meta.abstract || '');
      setPubType(meta.publicationType || 'journal');
      setMsg('Fetched verified metadata from Crossref DOI registry.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'DOI lookup failed.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/admin/publications', {
        method: 'POST',
        body: JSON.stringify({
          title,
          authors,
          journal,
          year: Number(year),
          doi,
          abstract,
          publicationType: pubType,
          featured: true,
          status: 'published',
        }),
      });
      setTitle('');
      setAuthors('');
      setJournal('');
      setDoi('');
      setAbstract('');
      await load();
      await refreshSite();
      setMsg('Publication saved to PostgreSQL.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create publication.');
    }
  };

  const handleBibtexImport = async () => {
    if (!bibtexImport.trim()) return;
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/admin/publications/import-bibtex', {
        method: 'POST',
        body: JSON.stringify({ bibtex: bibtexImport }),
      });
      setBibtexImport('');
      await load();
      setMsg('Imported BibTeX entry as a draft for verification.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'BibTeX import failed.');
    }
  };

  const handleDelete = async (id: number) => {
    await apiFetch(`/api/admin/publications/${id}`, { method: 'DELETE' });
    await load();
    await refreshSite();
  };

  const handleExportAll = () => {
    const content = items.map((i) => i.bibtex).filter(Boolean).join('\n\n');
    const blob = new Blob([content], { type: 'application/x-bibtex' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'academic-publications.bib';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Publication Manager</h2>
          <p className="text-sm text-slate-500">
            Create entries manually, fetch verified metadata via Crossref DOI lookup, or import BibTeX.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export All BibTeX</span>
        </button>
      </div>

      {msg && <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">{msg}</p>}
      {err && <p className="text-xs px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">{err}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Add Publication / DOI Lookup</h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={doi}
              onChange={(e) => setDoi(e.target.value)}
              placeholder="DOI (e.g. 10.1103/PhysRev.47.777)"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <button
              type="button"
              disabled={lookingUp}
              onClick={() => void handleDoiLookup()}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-600/10 whitespace-nowrap"
            >
              {lookingUp ? 'Looking up...' : 'Fetch DOI'}
            </button>
          </div>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Publication Title"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <input
            type="text"
            value={authors}
            onChange={(e) => setAuthors(e.target.value)}
            placeholder="Authors (comma-separated)"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="text"
              value={journal}
              onChange={(e) => setJournal(e.target.value)}
              placeholder="Journal / Venue"
              className="col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="Year"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
          <textarea
            rows={3}
            value={abstract}
            onChange={(e) => setAbstract(e.target.value)}
            placeholder="Abstract"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save Publication</span>
          </button>
        </form>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Import from BibTeX</h3>
          <textarea
            rows={8}
            value={bibtexImport}
            onChange={(e) => setBibtexImport(e.target.value)}
            placeholder={'@article{key2026,\n  title = {...},\n  author = {A. Researcher and B. Collaborator},\n  journal = {...},\n  year = {2026}\n}'}
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={() => void handleBibtexImport()}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Parse &amp; Import as Draft
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
        {items.map((item) => (
          <div key={item.id} className="p-4 flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-mono text-slate-500 tabular-nums">
                {item.year} · {item.publicationType} · {item.status}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
              <p className="text-xs text-slate-500">{item.authors.join(', ')} — {item.journal}</p>
            </div>
            <button
              type="button"
              aria-label={`Delete ${item.title}`}
              onClick={() => void handleDelete(item.id)}
              className="p-1.5 text-slate-400 hover:text-rose-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 2. RESEARCH & PORTFOLIO MANAGER
// ============================================================================

export function ResearchManager() {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();
  const [projects, setProjects] = useState<Array<{
    id: number;
    title: string;
    summary: string;
    projectStatus: string;
    scenePreset: string;
    softwareStack: string[];
  }>>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [methodology, setMethodology] = useState('');
  const [stack, setStack] = useState('Python, JAX, Three.js');
  const [scenePreset, setScenePreset] = useState('molecular');

  const load = useCallback(async () => {
    setProjects(await apiFetch('/api/admin/research'));
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/admin/research', {
      method: 'POST',
      body: JSON.stringify({
        title,
        summary,
        description: summary,
        methodology,
        softwareStack: stack.split(',').map((s) => s.trim()).filter(Boolean),
        scenePreset,
        projectStatus: 'active',
        featured: true,
        publishStatus: 'published',
      }),
    });
    setTitle('');
    setSummary('');
    setMethodology('');
    await load();
    await refreshSite();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Research Programs Manager</h2>
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Research Project Title"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <select
            value={scenePreset}
            onChange={(e) => setScenePreset(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="molecular">3D Preset: Molecular Complex</option>
            <option value="lattice">3D Preset: Photonic Lattice</option>
            <option value="orbital">3D Preset: Atomic Orbital</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Concise scientific summary"
          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            value={methodology}
            onChange={(e) => setMethodology(e.target.value)}
            placeholder="Scientific methodology & computational approach"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <input
            type="text"
            value={stack}
            onChange={(e) => setStack(e.target.value)}
            placeholder="Software stack (comma-separated)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Research Program</span>
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
        {projects.map((p) => (
          <div key={p.id} className="p-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-mono text-slate-500">
                {p.projectStatus} · 3D: {p.scenePreset} · {p.softwareStack.join(', ')}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</p>
              <p className="text-xs text-slate-500">{p.summary}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/admin/research/${p.id}`, { method: 'DELETE' });
                await load();
              }}
              className="p-1.5 text-slate-400 hover:text-rose-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 3. EDITORIAL PLATFORM (ARTICLES, BLOG, IDEAS, PRIVATE NOTES + LATEX PREVIEW)
// ============================================================================

export function EditorialManager() {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();
  const [items, setItems] = useState<Array<{
    id: number;
    slug: string;
    title: string;
    contentType: string;
    visibility: string;
    status: string;
    category: string;
  }>>([]);

  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState('scientific_article');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [status, setStatus] = useState('draft');
  const [category, setCategory] = useState('Computational Physics');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState(
    '## Key Derivation\n\nWrite Markdown prose with inline LaTeX like $E = \\hbar\\omega$ or display equations:\n\n$$\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}$$'
  );
  const [showLatexPreview, setShowLatexPreview] = useState(true);

  const load = useCallback(async () => {
    setItems(await apiFetch('/api/admin/articles'));
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify({
        title,
        contentType,
        visibility,
        status,
        category,
        excerpt,
        body,
      }),
    });
    setTitle('');
    setExcerpt('');
    await load();
    await refreshSite();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Articles, Blog, Research Ideas &amp; Private Notes
          </h2>
          <p className="text-sm text-slate-500">
            Native Markdown + KaTeX LaTeX authoring. Private visibility entries are strictly isolated from public APIs and sitemaps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLatexPreview((v) => !v)}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
        >
          {showLatexPreview ? 'Hide LaTeX Preview' : 'Show LaTeX Preview'}
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Article or Note Title"
            className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <select
            value={contentType}
            onChange={(e) => setContentType(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="scientific_article">Scientific Article</option>
            <option value="blog">Blog Essay</option>
            <option value="tutorial">Tutorial</option>
            <option value="research_note">Research Note</option>
            <option value="idea">Research Idea</option>
            <option value="knowledge_entry">Knowledge Repository</option>
            <option value="announcement">Announcement</option>
            <option value="proposal">Research Proposal</option>
            <option value="reading_note">Reading Note</option>
          </select>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="public">Public Visibility</option>
            <option value="private">Private Only (Admin)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <input
            type="text"
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            placeholder="Short summary / excerpt"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="draft">Draft</option>
            <option value="in_review">In Review</option>
            <option value="published">Published</option>
          </select>
        </div>

        <div className={`grid grid-cols-1 ${showLatexPreview ? 'lg:grid-cols-2' : ''} gap-4`}>
          <textarea
            rows={9}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          {showLatexPreview && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080D18] overflow-y-auto max-h-64">
              <RichMarkdownLatex content={body} />
            </div>
          )}
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Save Editorial Entry</span>
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
        {items.map((a) => (
          <div key={a.id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-slate-500">
                {a.contentType} · {a.visibility} · {a.status} · {a.category}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/admin/articles/${a.id}`, { method: 'DELETE' });
                await load();
              }}
              className="p-1.5 text-slate-400 hover:text-rose-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 4. TIMELINE & EDUCATION MANAGER
// ============================================================================

export function TimelineManager() {
  const { apiFetch } = useAuth();
  const [records, setRecords] = useState<Array<{
    id: number;
    recordType: string;
    title: string;
    organization: string;
    startDate: string;
    endDate: string;
  }>>([]);
  const [recordType, setRecordType] = useState('education');
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [startDate, setStartDate] = useState('2024');
  const [endDate, setEndDate] = useState('Present');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    setRecords(await apiFetch('/api/admin/timeline'));
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/admin/timeline', {
      method: 'POST',
      body: JSON.stringify({ recordType, title, organization, startDate, endDate, description }),
    });
    setTitle('');
    setOrganization('');
    setDescription('');
    await load();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
        Academic Timeline, Education &amp; CV Manager
      </h2>
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 grid grid-cols-1 md:grid-cols-2 gap-3"
      >
        <select
          value={recordType}
          onChange={(e) => setRecordType(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
        >
          <option value="education">Education Degree</option>
          <option value="career">Academic Appointment</option>
          <option value="milestone">Research Milestone</option>
          <option value="achievement">Recognition / Fellowship</option>
        </select>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title / Degree / Appointment"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
        />
        <input
          type="text"
          value={organization}
          onChange={(e) => setOrganization(e.target.value)}
          placeholder="University / Institution"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            placeholder="Start Year"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <input
            type="text"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            placeholder="End Year / Present"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description or dissertation focus"
          className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
        />
        <div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Timeline Record</span>
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
        {records.map((r) => (
          <div key={r.id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-slate-500 tabular-nums">
                {r.recordType} · {r.startDate} — {r.endDate}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.title}</p>
              <p className="text-xs text-slate-500">{r.organization}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/admin/timeline/${r.id}`, { method: 'DELETE' });
                await load();
              }}
              className="p-1.5 text-slate-400 hover:text-rose-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 5. MEDIA LIBRARY (QUOTA ENFORCEMENT, MULTI-UPLOAD, ROLE ASSIGNMENT)
// ============================================================================

export function MediaLibraryManager() {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();

  const [folders, setFolders] = useState<Array<{ id: number; name: string }>>([]);
  const [assets, setAssets] = useState<Array<{
    id: number;
    folderId: number | null;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    url: string;
    altText: string;
    assetRole: string;
  }>>([]);
  const [usedBytes, setUsedBytes] = useState(0);
  const [quotaBytes, setQuotaBytes] = useState(250 * 1024 * 1024);
  const [search, setSearch] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<number | 'all'>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await apiFetch<{
      folders: typeof folders;
      assets: typeof assets;
      usedBytes: number;
      quotaBytes: number;
    }>('/api/admin/media');
    setFolders(data.folders);
    setAssets(data.assets);
    setUsedBytes(data.usedBytes);
    setQuotaBytes(data.quotaBytes);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrMsg(null);
    setStatusMsg(null);

    for (const file of Array.from(files)) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });

      try {
        const res = await apiFetch<{ duplicateDetected?: boolean }>('/api/admin/media/upload', {
          method: 'POST',
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            dataUrl,
            altText: file.name.replace(/\.[^.]+$/, ''),
            folderId: selectedFolder === 'all' ? null : selectedFolder,
          }),
        });
        setStatusMsg(
          res.duplicateDetected
            ? `Uploaded "${file.name}" (note: identical file hash already exists in library).`
            : `Uploaded "${file.name}".`
        );
      } catch (e) {
        setErrMsg(e instanceof Error ? e.message : 'Upload failed.');
      }
    }
    await load();
  };

  const assignRole = async (id: number, assetRole: string) => {
    await apiFetch(`/api/admin/media/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ assetRole }),
    });
    await load();
    await refreshSite();
    setStatusMsg(`Updated site identity role to "${assetRole}".`);
  };

  const filtered = assets.filter(
    (a) =>
      (selectedFolder === 'all' || a.folderId === selectedFolder) &&
      (!search.trim() || a.filename.toLowerCase().includes(search.toLowerCase()))
  );

  const usedMb = (usedBytes / (1024 * 1024)).toFixed(2);
  const quotaMb = (quotaBytes / (1024 * 1024)).toFixed(0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Media Library</h2>
          <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
            Storage Used: {usedMb} MB / {quotaMb} MB Quota · Images, PDFs, Videos, GLB/GLTF 3D Models
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer">
          <FileUp className="w-4 h-4" />
          <span>Upload Media Files</span>
          <input
            type="file"
            multiple
            accept="image/*,video/mp4,video/webm,application/pdf,.glb,.gltf"
            onChange={(e) => void handleFileUpload(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {statusMsg && <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">{statusMsg}</p>}
      {errMsg && <p className="text-xs px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">{errMsg}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedFolder('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
              selectedFolder === 'all' ? 'border-blue-600 text-blue-600' : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            All ({assets.length})
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFolder(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                selectedFolder === f.id ? 'border-blue-600 text-blue-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="New folder"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={async () => {
              if (!newFolderName.trim()) return;
              await apiFetch('/api/admin/media/folders', {
                method: 'POST',
                body: JSON.stringify({ name: newFolderName }),
              });
              setNewFolderName('');
              await load();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((asset) => (
          <div
            key={asset.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] overflow-hidden flex flex-col"
          >
            {asset.mimeType.startsWith('image/') ? (
              <img
                src={asset.url}
                alt={asset.altText || asset.filename}
                referrerPolicy="no-referrer"
                className="w-full h-40 object-cover border-b border-slate-200 dark:border-slate-800"
              />
            ) : (
              <div className="h-40 flex items-center justify-center bg-slate-100 dark:bg-slate-900 text-xs font-mono text-slate-500 border-b border-slate-200 dark:border-slate-800">
                {asset.mimeType}
              </div>
            )}
            <div className="p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-900 dark:text-white truncate">{asset.filename}</p>
                <span className="font-mono text-slate-500 tabular-nums shrink-0">
                  {(asset.sizeBytes / 1024).toFixed(0)} KB
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label={`Assign role for ${asset.filename}`}
                  value={asset.assetRole}
                  onChange={(e) => void assignRole(asset.id, e.target.value)}
                  className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  <option value="general">Role: General</option>
                  <option value="profile">Role: Profile Photo</option>
                  <option value="logo">Role: Website Logo</option>
                  <option value="favicon">Role: Browser Favicon</option>
                  <option value="background">Role: Background</option>
                  <option value="model3d">Role: 3D Model</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/media/${asset.id}`, { method: 'DELETE' });
                    await load();
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 6. CALENDAR & CONTACT INBOX MANAGERS
// ============================================================================

export function CalendarInboxManager() {
  const { apiFetch } = useAuth();
  const [events, setEvents] = useState<Array<{
    id: number;
    title: string;
    startDate: string;
    category: string;
    visibility: string;
    location: string;
  }>>([]);
  const [messages, setMessages] = useState<Array<{
    id: number;
    name: string;
    email: string;
    subject: string;
    category: string;
    message: string;
    status: string;
    adminReply: string;
    createdAt: string;
  }>>([]);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 16));
  const [evLocation, setEvLocation] = useState('');
  const [evCat, setEvCat] = useState('seminar');
  const [evVis, setEvVis] = useState<'public' | 'private'>('public');
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const [evs, msgs] = await Promise.all([
      apiFetch<typeof events>('/api/admin/calendar'),
      apiFetch<typeof messages>('/api/admin/inbox'),
    ]);
    setEvents(evs);
    setMessages(msgs);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Contact Inbox */}
      <div className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-blue-600" />
            <span>Contact Inbox ({messages.length})</span>
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
          {messages.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No visitor inquiries received yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {m.status.toUpperCase()} · {m.category} · {new Date(m.createdAt).toLocaleString()}
                    </p>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{m.subject}</h4>
                    <p className="text-xs text-slate-500">
                      {m.name} &lt;{m.email}&gt;
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/inbox/${m.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: m.status === 'archived' ? 'read' : 'archived' }),
                        });
                        await load();
                      }}
                      className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700"
                    >
                      {m.status === 'archived' ? 'Unarchive' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/inbox/${m.id}`, { method: 'DELETE' });
                        await load();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{m.message}</p>
                {m.adminReply && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 p-2 rounded">
                    Recorded Reply: {m.adminReply}
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[m.id] || ''}
                    onChange={(e) => setReplyDrafts({ ...replyDrafts, [m.id]: e.target.value })}
                    placeholder="Record administrative response note..."
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const reply = replyDrafts[m.id]?.trim();
                      if (!reply) return;
                      await apiFetch(`/api/admin/inbox/${m.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ adminReply: reply }),
                      });
                      setReplyDrafts({ ...replyDrafts, [m.id]: '' });
                      await load();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white"
                  >
                    <Check className="w-3 h-3" />
                    <span>Mark Replied</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Calendar Events Manager */}
      <div className="lg:col-span-5 space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Academic Calendar</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!evTitle.trim()) return;
            await apiFetch('/api/admin/calendar', {
              method: 'POST',
              body: JSON.stringify({
                title: evTitle,
                startDate: new Date(evDate).toISOString(),
                endDate: new Date(evDate).toISOString(),
                location: evLocation,
                category: evCat,
                visibility: evVis,
              }),
            });
            setEvTitle('');
            setEvLocation('');
            await load();
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3"
        >
          <input
            type="text"
            required
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            placeholder="Event Title (Conference, Seminar, Deadline)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="datetime-local"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <select
              value={evCat}
              onChange={(e) => setEvCat(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="seminar">Seminar</option>
              <option value="conference">Conference</option>
              <option value="deadline">Deadline</option>
              <option value="talk">Invited Talk</option>
              <option value="milestone">Milestone</option>
              <option value="personal">Personal Reminder</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={evLocation}
              onChange={(e) => setEvLocation(e.target.value)}
              placeholder="Location / URL"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <select
              value={evVis}
              onChange={(e) => setEvVis(e.target.value as 'public' | 'private')}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="public">Public Calendar</option>
              <option value="private">Private Only</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Add Calendar Event
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800">
          {events.map((ev) => (
            <div key={ev.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-mono text-slate-500 tabular-nums">
                  {new Date(ev.startDate).toLocaleDateString()} · {ev.category} · {ev.visibility}
                </p>
                <p className="font-semibold text-slate-900 dark:text-white">{ev.title}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/admin/calendar/${ev.id}`, { method: 'DELETE' });
                  await load();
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
  );
}
