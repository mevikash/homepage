import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  CalendarClock,
  Check,
  Clipboard,
  Copy,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  History,
  Layers,
  LayoutTemplate,
  Monitor,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { PageBlock, PageSection } from '../../db/schema.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useSite } from '../../contexts/SiteContext.tsx';
import {
  ALLOWED_BLOCK_TYPES,
  computeSectionDiff,
  createDefaultBlock,
} from '../../lib/domain.ts';
import { type PublicCollections, SectionRenderer } from '../public/SectionRenderer.tsx';

interface AdminPageSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  layoutType: string;
  status: string;
  isIndexable: boolean;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  draftSections: PageSection[];
  publishedSections: PageSection[];
  publishedAt: string | null;
}

interface PageVersionRecord {
  id: number;
  versionNumber: number;
  status: string;
  title: string;
  sections: PageSection[];
  changeSummary: string;
  createdAt: string;
}

interface ReusableTemplate {
  id: number;
  name: string;
  kind: string;
  category: string;
  description: string;
  schema: { sections?: PageSection[]; block?: PageBlock };
}

function SortableBlockCard({
  block,
  selected,
  onSelect,
  onDuplicate,
  onCopy,
  onToggleVisibility,
  onDelete,
}: {
  block: PageBlock;
  selected: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onToggleVisibility: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: block.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={`rounded-lg border p-3 transition-colors cursor-pointer ${
        selected
          ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/25'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] hover:border-slate-300 dark:hover:border-slate-700'
      } ${!block.visible ? 'opacity-50' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label={`Drag ${block.label}`}
            {...attributes}
            {...listeners}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {block.label}
            </p>
            <p className="text-[11px] font-mono text-slate-500">{block.type}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={`Copy ${block.label}`}
            onClick={(e) => {
              e.stopPropagation();
              onCopy();
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <Clipboard className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Duplicate ${block.label}`}
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Toggle visibility for ${block.label}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility();
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            {block.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            aria-label={`Delete ${block.label}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 text-slate-400 hover:text-rose-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function VisualPageBuilder({
  initialPageId,
  onPublished,
}: {
  initialPageId?: number | null;
  onPublished?: () => void;
}) {
  const { apiFetch } = useAuth();
  const { refreshSite } = useSite();

  const [pagesList, setPagesList] = useState<AdminPageSummary[]>([]);
  const [selectedPageId, setSelectedPageId] = useState<number | null>(initialPageId ?? null);
  const [pageMeta, setPageMeta] = useState<AdminPageSummary | null>(null);
  const [sections, setSections] = useState<PageSection[]>([]);
  const [versions, setVersions] = useState<PageVersionRecord[]>([]);
  const [templates, setTemplates] = useState<ReusableTemplate[]>([]);
  const [collections, setCollections] = useState<PublicCollections>({
    publications: [],
    research: [],
    articles: [],
    timeline: [],
    calendar: [],
  });

  // Undo / Redo history
  const [undoStack, setUndoStack] = useState<PageSection[][]>([]);
  const [redoStack, setRedoStack] = useState<PageSection[][]>([]);

  // Selection & UI state
  const [activeLeftTab, setActiveLeftTab] = useState<'components' | 'layers' | 'templates'>('components');
  const [canvasMode, setCanvasMode] = useState<'edit' | 'preview'>('edit');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [clipboardBlock, setClipboardBlock] = useState<PageBlock | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleDate, setScheduleDate] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const autosaveTimerRef = useRef<number | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3200);
  };

  // Load initial list of pages, templates, and preview collections
  useEffect(() => {
    Promise.all([
      apiFetch<AdminPageSummary[]>('/api/admin/pages'),
      apiFetch<ReusableTemplate[]>('/api/admin/templates'),
      fetch('/api/public/publications').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/public/research').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/public/articles').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/public/timeline').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/public/calendar').then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([pList, tList, pubs, res, arts, tl, cal]) => {
        setPagesList(pList);
        setTemplates(tList);
        setCollections({ publications: pubs, research: res, articles: arts, timeline: tl, calendar: cal });
        if (!selectedPageId && pList.length > 0) {
          setSelectedPageId(initialPageId || pList[0].id);
        }
      })
      .catch((err) => setErrorMessage(err instanceof Error ? err.message : 'Failed to load builder.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialPageId) setSelectedPageId(initialPageId);
  }, [initialPageId]);

  const loadPageDetail = useCallback(
    async (pageId: number) => {
      try {
        setErrorMessage(null);
        const detail = await apiFetch<AdminPageSummary & { versions: PageVersionRecord[] }>(
          `/api/admin/pages/${pageId}`
        );
        setPageMeta(detail);
        const loadedSections = Array.isArray(detail.draftSections) ? detail.draftSections : [];
        setSections(loadedSections);
        setVersions(detail.versions || []);
        setUndoStack([]);
        setRedoStack([]);
        setDirty(false);
        setSelectedSectionId(loadedSections[0]?.id ?? null);
        setSelectedBlockId(loadedSections[0]?.blocks[0]?.id ?? null);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load page.');
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    if (selectedPageId) {
      void loadPageDetail(selectedPageId);
    }
  }, [selectedPageId, loadPageDetail]);

  const commitSections = useCallback(
    (updater: (prev: PageSection[]) => PageSection[]) => {
      setSections((prev) => {
        const next = updater(prev);
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
        setDirty(true);
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, sections]);
    setUndoStack((u) => u.slice(0, -1));
    setSections(prev);
    setDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, sections]);
    setRedoStack((r) => r.slice(0, -1));
    setSections(next);
    setDirty(true);
  };

  const saveDraft = useCallback(
    async (createSnapshot = true, customSummary?: string) => {
      if (!pageMeta) return;
      setSaving(true);
      setErrorMessage(null);
      try {
        await apiFetch(`/api/admin/pages/${pageMeta.id}/draft`, {
          method: 'PUT',
          body: JSON.stringify({
            title: pageMeta.title,
            description: pageMeta.description,
            layoutType: pageMeta.layoutType,
            isIndexable: pageMeta.isIndexable,
            seoTitle: pageMeta.seoTitle,
            seoDescription: pageMeta.seoDescription,
            canonicalUrl: pageMeta.canonicalUrl,
            draftSections: sections,
            createSnapshot,
            changeSummary: customSummary || changeSummary || 'Saved draft via Visual Page Builder',
          }),
        });
        setDirty(false);
        if (createSnapshot) {
          setChangeSummary('');
          await loadPageDetail(pageMeta.id);
          flashStatus('Draft saved with version snapshot (not yet published publicly).');
        } else {
          flashStatus('Autosaved draft.');
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Save failed.');
      } finally {
        setSaving(false);
      }
    },
    [apiFetch, changeSummary, loadPageDetail, pageMeta, sections]
  );

  // Debounced autosave (without creating noisy snapshots)
  useEffect(() => {
    if (!dirty || !pageMeta) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void saveDraft(false);
    }, 6000);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [dirty, pageMeta, saveDraft]);

  const handlePublish = async () => {
    if (!pageMeta) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      // Save latest draft before transactional publish
      await apiFetch(`/api/admin/pages/${pageMeta.id}/draft`, {
        method: 'PUT',
        body: JSON.stringify({
          title: pageMeta.title,
          description: pageMeta.description,
          layoutType: pageMeta.layoutType,
          isIndexable: pageMeta.isIndexable,
          seoTitle: pageMeta.seoTitle,
          seoDescription: pageMeta.seoDescription,
          draftSections: sections,
          createSnapshot: false,
        }),
      });
      await apiFetch(`/api/admin/pages/${pageMeta.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({
          confirmed: true,
          changeSummary: changeSummary || 'Published updated layout to live site',
        }),
      });
      setShowPublishConfirm(false);
      setChangeSummary('');
      await loadPageDetail(pageMeta.id);
      await refreshSite();
      onPublished?.();
      flashStatus('Published live to public website.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Publishing failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSchedule = async () => {
    if (!pageMeta || !scheduleDate) return;
    try {
      await apiFetch(`/api/admin/pages/${pageMeta.id}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ scheduledPublishAt: new Date(scheduleDate).toISOString() }),
      });
      setShowScheduleModal(false);
      await loadPageDetail(pageMeta.id);
      flashStatus('Scheduled automatic publishing.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to schedule.');
    }
  };

  const handleRollback = async (versionId: number) => {
    if (!pageMeta) return;
    try {
      await apiFetch(`/api/admin/pages/${pageMeta.id}/rollback/${versionId}`, {
        method: 'POST',
        body: JSON.stringify({ publishImmediately: false }),
      });
      await loadPageDetail(pageMeta.id);
      flashStatus('Restored historical revision into Draft. Review and click Publish when ready.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Rollback failed.');
    }
  };

  const addSection = () => {
    const newSec: PageSection = {
      id: `sec_${Date.now().toString(36)}`,
      name: `Section ${sections.length + 1}`,
      columns: 1,
      visible: true,
      backgroundVariant: 'default',
      spacingY: 'lg',
      blocks: [createDefaultBlock('heading')],
    };
    commitSections((prev) => [...prev, newSec]);
    setSelectedSectionId(newSec.id);
    setSelectedBlockId(newSec.blocks[0].id);
  };

  const addBlockToActiveSection = (type: PageBlock['type']) => {
    const blk = createDefaultBlock(type);
    if (sections.length === 0) {
      const sec: PageSection = {
        id: `sec_${Date.now().toString(36)}`,
        name: 'Primary Section',
        columns: 1,
        visible: true,
        backgroundVariant: 'default',
        spacingY: 'lg',
        blocks: [blk],
      };
      commitSections(() => [sec]);
      setSelectedSectionId(sec.id);
      setSelectedBlockId(blk.id);
      return;
    }
    const targetId = selectedSectionId || sections[0].id;
    commitSections((prev) =>
      prev.map((s) => (s.id === targetId ? { ...s, blocks: [...s.blocks, blk] } : s))
    );
    setSelectedBlockId(blk.id);
  };

  const handleDragEnd = (sectionId: string) => (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    commitSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const oldIdx = sec.blocks.findIndex((b) => b.id === active.id);
        const newIdx = sec.blocks.findIndex((b) => b.id === over.id);
        if (oldIdx < 0 || newIdx < 0) return sec;
        return { ...sec, blocks: arrayMove(sec.blocks, oldIdx, newIdx) };
      })
    );
  };

  const selectedSection = useMemo(
    () => sections.find((s) => s.id === selectedSectionId) || null,
    [sections, selectedSectionId]
  );

  const selectedBlock = useMemo(() => {
    for (const s of sections) {
      const found = s.blocks.find((b) => b.id === selectedBlockId);
      if (found) return { sectionId: s.id, block: found };
    }
    return null;
  }, [sections, selectedBlockId]);

  const updateSelectedBlock = (updater: (b: PageBlock) => PageBlock) => {
    if (!selectedBlock) return;
    commitSections((prev) =>
      prev.map((sec) =>
        sec.id === selectedBlock.sectionId
          ? {
              ...sec,
              blocks: sec.blocks.map((b) => (b.id === selectedBlock.block.id ? updater(b) : b)),
            }
          : sec
      )
    );
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ title: pageMeta?.title, sections }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pageMeta?.slug || 'page'}-structure.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.sections)) {
          commitSections(() => parsed.sections);
          flashStatus('Imported page structure into Draft.');
        } else {
          setErrorMessage('Invalid page structure JSON: missing sections array.');
        }
      } catch {
        setErrorMessage('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleSaveAsTemplate = async () => {
    if (!pageMeta) return;
    try {
      const created = await apiFetch<ReusableTemplate>('/api/admin/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: `${pageMeta.title} Template`,
          kind: 'template',
          category: 'Custom',
          description: `Saved from /${pageMeta.slug}`,
          schema: { sections },
        }),
      });
      setTemplates((prev) => [created, ...prev]);
      flashStatus('Saved current layout as reusable template.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save template.');
    }
  };

  const draftDiff = useMemo(
    () => computeSectionDiff(pageMeta?.publishedSections || [], sections),
    [pageMeta?.publishedSections, sections]
  );

  const viewportWidthClass =
    viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'max-w-full';

  return (
    <div className="flex flex-col h-[calc(100vh-110px)] min-h-[640px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101D] overflow-hidden">
      {/* Builder Top Toolbar */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1322] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            aria-label="Select page to edit"
            value={selectedPageId ?? ''}
            onChange={(e) => setSelectedPageId(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {pagesList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} (/{p.slug}) · {p.status}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCanvasMode('edit')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                canvasMode === 'edit' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white' : 'text-slate-500'
              }`}
            >
              Canvas
            </button>
            <button
              type="button"
              onClick={() => setCanvasMode('preview')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                canvasMode === 'preview' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white' : 'text-slate-500'
              }`}
            >
              Live Preview
            </button>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              aria-label="Desktop viewport"
              onClick={() => setViewport('desktop')}
              className={`p-1.5 rounded ${viewport === 'desktop' ? 'bg-white dark:bg-slate-800 text-blue-600' : 'text-slate-500'}`}
            >
              <Monitor className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Tablet viewport"
              onClick={() => setViewport('tablet')}
              className={`p-1.5 rounded ${viewport === 'tablet' ? 'bg-white dark:bg-slate-800 text-blue-600' : 'text-slate-500'}`}
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Mobile viewport"
              onClick={() => setViewport('mobile')}
              className={`p-1.5 rounded ${viewport === 'mobile' ? 'bg-white dark:bg-slate-800 text-blue-600' : 'text-slate-500'}`}
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Undo"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowVersions((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <History className="w-3.5 h-3.5" />
            <span>Versions ({versions.length})</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAsTemplate}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>Save Template</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            aria-label="Export page JSON"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <label
            aria-label="Import page JSON"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <input type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Schedule</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveDraft(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : dirty ? 'Save Draft *' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPublishConfirm(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Publish</span>
          </button>
        </div>
      </div>

      {(statusMessage || errorMessage) && (
        <div
          className={`px-4 py-2 text-xs font-medium border-b ${
            errorMessage
              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900'
              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
          }`}
        >
          {errorMessage || statusMessage}
        </div>
      )}

      {/* 3-Pane Visual Builder Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* LEFT PANEL: Component Library / Layers / Templates */}
        <aside className="lg:col-span-3 border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0 bg-slate-50/70 dark:bg-[#090E1A]">
          <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
            {(['components', 'layers', 'templates'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveLeftTab(tab)}
                className={`py-2.5 capitalize border-b-2 transition-colors ${
                  activeLeftTab === tab
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {activeLeftTab === 'components' && (
              <>
                <p className="text-[11px] font-mono text-slate-500">
                  Click any validated component to append into the active section:
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALLOWED_BLOCK_TYPES.map((type) => {
                    const label =
                      type === 'calendar_embed'
                        ? 'calendar'
                        : type === 'publication_list'
                        ? 'publications'
                        : type === 'project_gallery'
                        ? 'projects'
                        : type.replace(/_/g, ' ');
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => addBlockToActiveSection(type)}
                        className="text-left px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] hover:border-blue-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                      >
                        + {label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeLeftTab === 'layers' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={addSection}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Section</span>
                </button>
                {sections.map((sec, sIdx) => (
                  <div
                    key={sec.id}
                    onClick={() => setSelectedSectionId(sec.id)}
                    className={`rounded-lg border p-2.5 cursor-pointer space-y-1.5 ${
                      selectedSectionId === sec.id
                        ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sIdx + 1}. {sec.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {sec.blocks.length} blk
                      </span>
                    </div>
                    <div className="pl-2 space-y-1">
                      {sec.blocks.map((blk) => (
                        <button
                          key={blk.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSectionId(sec.id);
                            setSelectedBlockId(blk.id);
                          }}
                          className={`w-full text-left px-2 py-1 rounded text-[11px] truncate ${
                            selectedBlockId === blk.id
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {blk.label} ({blk.type})
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeLeftTab === 'templates' && (
              <div className="space-y-2.5">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-3 space-y-2"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {tpl.name}
                    </p>
                    <p className="text-[11px] text-slate-500">{tpl.description}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (Array.isArray(tpl.schema?.sections)) {
                          commitSections((prev) => [
                            ...prev,
                            ...(tpl.schema.sections || []).map((s) => ({
                              ...s,
                              id: `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                            })),
                          ]);
                          flashStatus(`Appended "${tpl.name}" template sections into draft.`);
                        }
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
                    >
                      Insert Template
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER PANEL: Drag-and-Drop Canvas or Live Preview */}
        <div className="lg:col-span-6 overflow-y-auto bg-slate-100/80 dark:bg-[#060911] p-4">
          <div className={`mx-auto transition-all duration-200 ${viewportWidthClass}`}>
            {canvasMode === 'preview' ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] overflow-hidden shadow-sm">
                <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs font-mono text-slate-500 flex items-center justify-between">
                  <span>Draft Live Preview · /{pageMeta?.slug}</span>
                  <span>{viewport} viewport</span>
                </div>
                <SectionRenderer sections={sections} collections={collections} previewMode />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-mono text-slate-500">
                    Drag blocks to reorder within sections · Click any block to configure
                  </p>
                  <div className="flex items-center gap-2">
                    {clipboardBlock && selectedSectionId && (
                      <button
                        type="button"
                        onClick={() => {
                          const pasted: PageBlock = {
                            ...clipboardBlock,
                            id: `blk_${Date.now().toString(36)}`,
                          };
                          commitSections((prev) =>
                            prev.map((s) =>
                              s.id === selectedSectionId
                                ? { ...s, blocks: [...s.blocks, pasted] }
                                : s
                            )
                          );
                          flashStatus('Pasted block into section.');
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        Paste Block
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addSection}
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Section</span>
                    </button>
                  </div>
                </div>

                {sections.map((section, idx) => (
                  <div
                    key={section.id}
                    onClick={() => setSelectedSectionId(section.id)}
                    className={`rounded-xl border p-4 space-y-3 bg-white dark:bg-[#0A101E] ${
                      selectedSectionId === section.id
                        ? 'border-blue-600'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-blue-600" />
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {section.name}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          {section.columns} col · {section.backgroundVariant}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              commitSections((prev) => arrayMove(prev, idx, idx - 1));
                            }}
                            className="px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700"
                          >
                            Up
                          </button>
                        )}
                        {idx < sections.length - 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              commitSections((prev) => arrayMove(prev, idx, idx + 1));
                            }}
                            className="px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700"
                          >
                            Down
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete section ${section.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            commitSections((prev) => prev.filter((s) => s.id !== section.id));
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEnd(section.id)}
                    >
                      <SortableContext
                        items={section.blocks.map((b) => b.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-2">
                          {section.blocks.map((blk) => (
                            <SortableBlockCard
                              key={blk.id}
                              block={blk}
                              selected={selectedBlockId === blk.id}
                              onSelect={() => {
                                setSelectedSectionId(section.id);
                                setSelectedBlockId(blk.id);
                              }}
                              onCopy={() => {
                                setClipboardBlock(blk);
                                flashStatus(`Copied "${blk.label}" to builder clipboard.`);
                              }}
                              onDuplicate={() => {
                                const dup: PageBlock = {
                                  ...blk,
                                  id: `blk_${Date.now().toString(36)}`,
                                  label: `${blk.label} (Copy)`,
                                };
                                commitSections((prev) =>
                                  prev.map((s) =>
                                    s.id === section.id ? { ...s, blocks: [...s.blocks, dup] } : s
                                  )
                                );
                              }}
                              onToggleVisibility={() => {
                                commitSections((prev) =>
                                  prev.map((s) =>
                                    s.id === section.id
                                      ? {
                                          ...s,
                                          blocks: s.blocks.map((b) =>
                                            b.id === blk.id ? { ...b, visible: !b.visible } : b
                                          ),
                                        }
                                      : s
                                  )
                                );
                              }}
                              onDelete={() => {
                                commitSections((prev) =>
                                  prev.map((s) =>
                                    s.id === section.id
                                      ? { ...s, blocks: s.blocks.filter((b) => b.id !== blk.id) }
                                      : s
                                  )
                                );
                              }}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Selected Block, Section & Page Inspector */}
        <aside className="lg:col-span-3 border-l border-slate-200 dark:border-slate-800 overflow-y-auto p-4 space-y-6 bg-slate-50/70 dark:bg-[#090E1A]">
          {selectedBlock ? (
            <div className="space-y-4">
              <div className="pb-2 border-b border-slate-200 dark:border-slate-800">
                <p className="text-[11px] font-mono text-blue-600 dark:text-blue-400">
                  COMPONENT INSPECTOR
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {selectedBlock.block.label}
                </h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Layer Label
                </label>
                <input
                  type="text"
                  value={selectedBlock.block.label}
                  onChange={(e) =>
                    updateSelectedBlock((b) => ({ ...b, label: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              {/* Dynamic Property Fields */}
              {Object.entries(selectedBlock.block.props).map(([key, val]) => {
                if (typeof val === 'boolean') {
                  return (
                    <label key={key} className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                      <span className="capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                      <input
                        type="checkbox"
                        checked={val}
                        onChange={(e) =>
                          updateSelectedBlock((b) => ({
                            ...b,
                            props: { ...b.props, [key]: e.target.checked },
                          }))
                        }
                      />
                    </label>
                  );
                }

                if (typeof val === 'number') {
                  return (
                    <div key={key}>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 capitalize">
                        {key}
                      </label>
                      <input
                        type="number"
                        value={val}
                        onChange={(e) =>
                          updateSelectedBlock((b) => ({
                            ...b,
                            props: { ...b.props, [key]: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  );
                }

                if (typeof val === 'string') {
                  const isLong = val.length > 65 || ['markdown', 'text', 'code', 'html', 'subtitle'].includes(key);
                  return (
                    <div key={key}>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 capitalize">
                        {key}
                      </label>
                      {isLong ? (
                        <textarea
                          rows={5}
                          value={val}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              props: { ...b.props, [key]: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      ) : (
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            updateSelectedBlock((b) => ({
                              ...b,
                              props: { ...b.props, [key]: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      )}
                    </div>
                  );
                }

                return (
                  <div key={key}>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 capitalize">
                      {key} (JSON)
                    </label>
                    <textarea
                      rows={4}
                      defaultValue={JSON.stringify(val, null, 2)}
                      onBlur={(e) => {
                        try {
                          const parsed = JSON.parse(e.target.value);
                          updateSelectedBlock((b) => ({
                            ...b,
                            props: { ...b.props, [key]: parsed },
                          }));
                        } catch {
                          setErrorMessage(`Invalid JSON in property "${key}".`);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-[11px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                );
              })}

              {/* Presentation / Style Controls */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-[11px] font-mono text-slate-500">PRESENTATION &amp; ALIGNMENT</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Alignment</label>
                    <select
                      value={selectedBlock.block.style?.alignment || 'left'}
                      onChange={(e) =>
                        updateSelectedBlock((b) => ({
                          ...b,
                          style: {
                            ...b.style,
                            alignment: e.target.value as 'left' | 'center' | 'right',
                          },
                        }))
                      }
                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Animation</label>
                    <select
                      value={selectedBlock.block.style?.animation || 'none'}
                      onChange={(e) =>
                        updateSelectedBlock((b) => ({
                          ...b,
                          style: {
                            ...b.style,
                            animation: e.target.value as 'none' | 'fade' | 'slide-up',
                          },
                        }))
                      }
                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="none">None</option>
                      <option value="fade">Fade</option>
                      <option value="slide-up">Slide Up</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select a component block in the canvas to inspect its properties.</p>
          )}

          {/* Section Layout Controls */}
          {selectedSection && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-[11px] font-mono text-slate-500">ACTIVE SECTION SETTINGS</p>
              <input
                type="text"
                value={selectedSection.name}
                onChange={(e) =>
                  commitSections((prev) =>
                    prev.map((s) =>
                      s.id === selectedSection.id ? { ...s, name: e.target.value } : s
                    )
                  )
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Section columns"
                  value={selectedSection.columns}
                  onChange={(e) =>
                    commitSections((prev) =>
                      prev.map((s) =>
                        s.id === selectedSection.id
                          ? { ...s, columns: Number(e.target.value) as 1 | 2 | 3 }
                          : s
                      )
                    )
                  }
                  className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value={1}>1 Column</option>
                  <option value={2}>2 Columns</option>
                  <option value={3}>3 Columns</option>
                </select>
                <select
                  aria-label="Section background variant"
                  value={selectedSection.backgroundVariant}
                  onChange={(e) =>
                    commitSections((prev) =>
                      prev.map((s) =>
                        s.id === selectedSection.id
                          ? {
                              ...s,
                              backgroundVariant: e.target.value as PageSection['backgroundVariant'],
                            }
                          : s
                      )
                    )
                  }
                  className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="default">Default Canvas</option>
                  <option value="subtle">Subtle Tint</option>
                  <option value="navy">Deep Navy</option>
                  <option value="bordered">Hairline Bordered</option>
                </select>
              </div>
            </div>
          )}

          {/* Page SEO Controls */}
          {pageMeta && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-[11px] font-mono text-slate-500">PAGE METADATA &amp; SEO</p>
              <input
                type="text"
                aria-label="Page title"
                value={pageMeta.title}
                onChange={(e) => {
                  setPageMeta({ ...pageMeta, title: e.target.value });
                  setDirty(true);
                }}
                placeholder="Page Title"
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                aria-label="SEO Title"
                value={pageMeta.seoTitle}
                onChange={(e) => {
                  setPageMeta({ ...pageMeta, seoTitle: e.target.value });
                  setDirty(true);
                }}
                placeholder="SEO Title"
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <textarea
                rows={2}
                aria-label="SEO Description"
                value={pageMeta.seoDescription}
                onChange={(e) => {
                  setPageMeta({ ...pageMeta, seoDescription: e.target.value });
                  setDirty(true);
                }}
                placeholder="Meta Description"
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Allow Search Indexing</span>
                <input
                  type="checkbox"
                  checked={pageMeta.isIndexable}
                  onChange={(e) => {
                    setPageMeta({ ...pageMeta, isIndexable: e.target.checked });
                    setDirty(true);
                  }}
                />
              </label>
            </div>
          )}
        </aside>
      </div>

      {/* Version History & Rollback Modal */}
      {showVersions && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Page Revision History"
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setShowVersions(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Revision History · /{pageMeta?.slug}
              </h3>
              <button
                type="button"
                onClick={() => setShowVersions(false)}
                className="px-3 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                Close
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Unpublished Draft vs Live Diff:
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Added sections: {draftDiff.sectionsAdded.join(', ') || 'None'} · Modified:{' '}
                {draftDiff.sectionsModified.join(', ') || 'None'} · Block delta: {draftDiff.blockDelta >= 0 ? `+${draftDiff.blockDelta}` : draftDiff.blockDelta}
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {versions.map((v) => (
                <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      v{v.versionNumber} · {v.status} · {v.changeSummary}
                    </p>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      {new Date(v.createdAt).toLocaleString()} · {v.sections.length} sections
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRollback(v.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore to Draft</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Explicit Publishing Confirmation Modal */}
      {showPublishConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Publishing"
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Confirm Public Website Update
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              This will transactionally publish your current draft of <strong>/{pageMeta?.slug}</strong> to the live public website and record a new revision snapshot in the audit log.
            </p>
            <input
              type="text"
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder="Revision note (e.g. Updated research section)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPublishConfirm(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handlePublish()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm &amp; Publish Live</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Publishing Modal */}
      {showScheduleModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule Publishing"
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Schedule Automatic Publishing
            </h3>
            <input
              type="datetime-local"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSchedule()}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Schedule Publish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
