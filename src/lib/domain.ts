import { z } from 'zod';
import type { PageBlock, PageSection } from '../db/schema.ts';

export const ALLOWED_BLOCK_TYPES = [
  'hero_3d',
  'heading',
  'paragraph',
  'rich_text',
  'image',
  'image_gallery',
  'video',
  'model_3d',
  'button',
  'cards',
  'statistics',
  'timeline',
  'publication_list',
  'project_gallery',
  'table',
  'chart',
  'code_block',
  'download_links',
  'social_icons',
  'contact_form',
  'calendar_embed',
  'news_feed',
  'custom_html',
] as const;

export type BlockType = (typeof ALLOWED_BLOCK_TYPES)[number];

const blockStyleSchema = z
  .object({
    textColor: z.string().max(40).optional(),
    backgroundColor: z.string().max(40).optional(),
    paddingY: z.enum(['none', 'sm', 'md', 'lg', 'xl']).optional(),
    paddingX: z.enum(['none', 'sm', 'md', 'lg']).optional(),
    marginY: z.enum(['none', 'sm', 'md', 'lg']).optional(),
    borderStyle: z.enum(['none', 'hairline', 'solid']).optional(),
    borderRadius: z.enum(['none', 'sm', 'md', 'lg', 'xl']).optional(),
    shadow: z.enum(['none', 'sm', 'md']).optional(),
    alignment: z.enum(['left', 'center', 'right']).optional(),
    fontSize: z.enum(['sm', 'base', 'lg', 'xl', '2xl', '3xl']).optional(),
    animation: z.enum(['none', 'fade', 'slide-up']).optional(),
    hideOnMobile: z.boolean().optional(),
    hideOnTablet: z.boolean().optional(),
    hideOnDesktop: z.boolean().optional(),
  })
  .optional();

const pageBlockSchema = z.object({
  id: z.string().min(1).max(120),
  type: z.enum(ALLOWED_BLOCK_TYPES),
  label: z.string().min(1).max(160),
  visible: z.boolean(),
  props: z.record(z.string(), z.unknown()),
  style: blockStyleSchema,
});

const pageSectionSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  columns: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  visible: z.boolean(),
  backgroundVariant: z.enum(['default', 'subtle', 'navy', 'bordered']).optional(),
  spacingY: z.enum(['sm', 'md', 'lg', 'xl']).optional(),
  blocks: z.array(pageBlockSchema),
});

export const pageSectionsSchema = z.array(pageSectionSchema);

export function validatePageSections(
  input: unknown
): { ok: true; data: PageSection[] } | { ok: false; error: string } {
  const parsed = pageSectionsSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first ? `${first.path.join('.')}: ${first.message}` : 'Invalid section structure',
    };
  }
  return { ok: true, data: parsed.data as PageSection[] };
}

export function stripTrailingSlashes(input: string): string {
  let end = input.length;
  while (end > 0 && input.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return input.slice(0, end);
}

export function collapseWhitespace(input: string): string {
  let result = '';
  let inSpace = true;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    const isWs = code === 32 || code === 9 || code === 10 || code === 13 || code === 12 || code === 11;
    if (isWs) {
      if (!inSpace) {
        result += ' ';
        inSpace = true;
      }
    } else {
      result += input[i];
      inSpace = false;
    }
  }
  return result.endsWith(' ') ? result.slice(0, -1) : result;
}

/**
 * Strips XML/HTML markup tags in a single linear pass and guarantees
 * no angle-bracket characters remain in the output, preventing nested
 * multi-character tag reconstruction (e.g. `<scr<script>ipt>`).
 */
export function stripMarkupTags(input: string): string {
  let out = '';
  let tagDepth = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '<') {
      tagDepth += 1;
      continue;
    }
    if (ch === '>') {
      if (tagDepth > 0) {
        tagDepth -= 1;
        if (tagDepth === 0) {
          out += ' ';
        }
      }
      continue;
    }
    if (tagDepth === 0) {
      out += ch;
    }
  }
  return collapseWhitespace(out);
}

export function normalizeSlug(raw: string): string {
  const lower = raw.toLowerCase().trim();
  let slug = '';
  let prevDash = true;
  for (let i = 0; i < lower.length && slug.length < 80; i += 1) {
    const code = lower.charCodeAt(i);
    const isAlnum = (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
    const isSeparator = code === 45 || code === 32 || code === 9 || code === 10 || code === 13;
    if (isAlnum) {
      slug += lower[i];
      prevDash = false;
    } else if (isSeparator && !prevDash) {
      slug += '-';
      prevDash = true;
    }
  }
  return slug.endsWith('-') ? slug.slice(0, -1) : slug;
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function sanitizeHref(url: string): string {
  return isSafeUrl(url) ? url.trim() : '#';
}

const MAX_BIBTEX_LENGTH = 50_000;

function isWordChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95
  );
}

function isSpaceCode(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

function extractBibtexEntryType(raw: string): string | null {
  const atIdx = raw.indexOf('@');
  if (atIdx < 0) return null;
  let i = atIdx + 1;
  let entryType = '';
  while (i < raw.length && isWordChar(raw.charCodeAt(i))) {
    entryType += raw[i];
    i += 1;
  }
  if (!entryType) return null;
  while (i < raw.length && isSpaceCode(raw.charCodeAt(i))) {
    i += 1;
  }
  if (i >= raw.length || raw[i] !== '{') return null;
  return entryType.toLowerCase();
}

function parseBibtexFields(raw: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const openBrace = raw.indexOf('{');
  if (openBrace < 0) return fields;

  // Advance past the citation key up to the first comma
  let i = raw.indexOf(',', openBrace + 1);
  if (i < 0) return fields;
  i += 1;

  const len = raw.length;
  while (i < len) {
    while (i < len && (isSpaceCode(raw.charCodeAt(i)) || raw[i] === ',')) {
      i += 1;
    }
    if (i >= len || raw[i] === '}') break;

    const nameStart = i;
    while (i < len && (isWordChar(raw.charCodeAt(i)) || raw[i] === '-')) {
      i += 1;
    }
    const fieldName = raw.slice(nameStart, i).toLowerCase();
    while (i < len && isSpaceCode(raw.charCodeAt(i))) {
      i += 1;
    }
    if (!fieldName || i >= len || raw[i] !== '=') {
      // Skip to next comma or closing brace to avoid infinite loops on malformed entries
      while (i < len && raw[i] !== ',' && raw[i] !== '}') {
        i += 1;
      }
      continue;
    }
    i += 1; // consume '='
    while (i < len && isSpaceCode(raw.charCodeAt(i))) {
      i += 1;
    }
    if (i >= len) break;

    let value = '';
    if (raw[i] === '{') {
      i += 1;
      let depth = 1;
      const valStart = i;
      while (i < len && depth > 0) {
        if (raw[i] === '{') depth += 1;
        else if (raw[i] === '}') depth -= 1;
        i += 1;
      }
      value = raw.slice(valStart, depth === 0 ? i - 1 : i);
    } else if (raw[i] === '"') {
      i += 1;
      const valStart = i;
      while (i < len) {
        if (raw[i] === '"' && raw[i - 1] !== '\\') break;
        i += 1;
      }
      value = raw.slice(valStart, i);
      if (i < len && raw[i] === '"') i += 1;
    } else {
      const valStart = i;
      while (i < len && raw[i] !== ',' && raw[i] !== '}' && !isSpaceCode(raw.charCodeAt(i))) {
        i += 1;
      }
      value = raw.slice(valStart, i);
    }

    if (!(fieldName in fields)) {
      fields[fieldName] = collapseWhitespace(value);
    }
  }

  return fields;
}

function splitBibtexAuthors(authorRaw: string): string[] {
  const normalized = collapseWhitespace(authorRaw);
  if (!normalized) return [];
  const lower = normalized.toLowerCase();
  const delimiter = ' and ';
  const authors: string[] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    const nextIdx = lower.indexOf(delimiter, cursor);
    if (nextIdx < 0) {
      const tail = normalized.slice(cursor).trim();
      if (tail) authors.push(tail);
      break;
    }
    const part = normalized.slice(cursor, nextIdx).trim();
    if (part) authors.push(part);
    cursor = nextIdx + delimiter.length;
  }

  return authors;
}

export function parseBibTeX(bibtex: string): {
  title: string;
  authors: string[];
  journal: string;
  year: number;
  doi: string;
  volume: string;
  issue: string;
  pages: string;
  abstract: string;
  publicationType: string;
  bibtex: string;
} {
  const raw = bibtex.trim().slice(0, MAX_BIBTEX_LENGTH);
  const entryType = extractBibtexEntryType(raw) || 'article';
  const fields = parseBibtexFields(raw);

  const title = fields.title || 'Untitled Publication';
  const authors = fields.author ? splitBibtexAuthors(fields.author) : [];
  const journal = fields.journal || fields.booktitle || fields.publisher || '';
  const yearNum = Number(fields.year || '');
  const year = Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : new Date().getFullYear();

  const publicationType = entryType.includes('proc')
    ? 'conference'
    : entryType.includes('book')
    ? 'book'
    : entryType.includes('thesis')
    ? 'thesis'
    : 'journal';

  return {
    title,
    authors,
    journal,
    year,
    doi: fields.doi || '',
    volume: fields.volume || '',
    issue: fields.number || fields.issue || '',
    pages: fields.pages || '',
    abstract: fields.abstract || '',
    publicationType,
    bibtex: raw,
  };
}

export function generateBibTeX(pub: {
  title: string;
  authors: string[];
  journal?: string;
  year: number;
  doi?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publicationType?: string;
}): string {
  const firstAuthor = (pub.authors[0] || 'author')
    .split(/\s+/)
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'author';
  const firstWord = pub.title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)[0] || 'work';
  const citeKey = `${firstAuthor}${pub.year}${firstWord}`;
  const kind = pub.publicationType === 'conference' ? 'inproceedings' : 'article';
  const venueKey = kind === 'inproceedings' ? 'booktitle' : 'journal';

  const lines = [
    `@${kind}{${citeKey},`,
    `  title = {${pub.title}},`,
    `  author = {${pub.authors.join(' and ')}},`,
    pub.journal ? `  ${venueKey} = {${pub.journal}},` : '',
    `  year = {${pub.year}},`,
    pub.volume ? `  volume = {${pub.volume}},` : '',
    pub.issue ? `  number = {${pub.issue}},` : '',
    pub.pages ? `  pages = {${pub.pages}},` : '',
    pub.doi ? `  doi = {${pub.doi}},` : '',
    '}',
  ].filter(Boolean);

  return lines.join('\n');
}

export function formatCitation(
  pub: {
    title: string;
    authors: string[];
    journal?: string;
    year: number;
    volume?: string;
    issue?: string;
    pages?: string;
    doi?: string;
  },
  style: 'apa' | 'ieee' | 'chicago' | 'APA' | 'IEEE' | 'Chicago'
): string {
  const normalized = style.toLowerCase();
  const authorsStr = pub.authors.join(', ') || 'Author';
  const venue = pub.journal || '';
  const volIssue = pub.volume ? `${pub.volume}${pub.issue ? `(${pub.issue})` : ''}` : '';
  const pagesStr = pub.pages ? `, ${pub.pages}` : '';
  const doiStr = pub.doi ? ` https://doi.org/${pub.doi}` : '';

  if (normalized === 'ieee') {
    return `${authorsStr}, "${pub.title}," ${venue}${volIssue ? `, vol. ${volIssue}` : ''}${pub.pages ? `, pp. ${pub.pages}` : ''}, ${pub.year}.${doiStr}`;
  }
  if (normalized === 'chicago') {
    return `${authorsStr}. "${pub.title}." ${venue}${volIssue ? ` ${volIssue}` : ''} (${pub.year})${pub.pages ? `: ${pub.pages}` : ''}.${doiStr}`;
  }
  return `${authorsStr} (${pub.year}). ${pub.title}. ${venue}${volIssue ? `, ${volIssue}` : ''}${pagesStr}.${doiStr}`;
}

export function computeSectionDiff(
  before: PageSection[],
  after: PageSection[]
): {
  addedSections: string[];
  removedSections: string[];
  modifiedSections: string[];
  unchangedCount: number;
  sectionsAdded: string[];
  sectionsRemoved: string[];
  sectionsModified: string[];
  blockDelta: number;
} {
  const beforeMap = new Map(before.map((s) => [s.id, s]));
  const afterMap = new Map(after.map((s) => [s.id, s]));

  const addedSections: string[] = [];
  const removedSections: string[] = [];
  const modifiedSections: string[] = [];
  let unchangedCount = 0;

  for (const [id, sec] of afterMap) {
    const prev = beforeMap.get(id);
    if (!prev) {
      addedSections.push(sec.name);
    } else if (JSON.stringify(prev) !== JSON.stringify(sec)) {
      modifiedSections.push(sec.name);
    } else {
      unchangedCount += 1;
    }
  }

  for (const [id, sec] of beforeMap) {
    if (!afterMap.has(id)) {
      removedSections.push(sec.name);
    }
  }

  const beforeBlocks = before.reduce((sum, s) => sum + (s.blocks?.length || 0), 0);
  const afterBlocks = after.reduce((sum, s) => sum + (s.blocks?.length || 0), 0);

  return {
    addedSections,
    removedSections,
    modifiedSections,
    unchangedCount,
    sectionsAdded: addedSections,
    sectionsRemoved: removedSections,
    sectionsModified: modifiedSections,
    blockDelta: afterBlocks - beforeBlocks,
  };
}

export const ALLOWED_AI_TASKS = [
  'academic_writing',
  'research_summary',
  'publication_abstract',
  'seo_metadata',
  'layout_suggestion',
  'proofreading',
  'announcement',
] as const;

export function isAllowedAiTask(taskType: string): boolean {
  return (ALLOWED_AI_TASKS as readonly string[]).includes(taskType);
}

export const AI_PROHIBITED_AUTONOMOUS_ACTIONS = new Set([
  'publish_page',
  'delete_record',
  'send_email',
  'modify_security',
  'change_rbac',
  'access_vault',
]);

export function canAiExecuteAutonomously(action: string): boolean {
  if (AI_PROHIBITED_AUTONOMOUS_ACTIONS.has(action)) return false;
  return false;
}

export const MEDIA_QUOTA_BYTES = 250 * 1024 * 1024;
export const MAX_MEDIA_FILE_BYTES = 15 * 1024 * 1024;

const ALLOWED_MEDIA_MIME_PREFIXES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/svg+xml',
  'image/gif',
  'video/mp4',
  'video/webm',
  'application/pdf',
  'model/gltf-binary',
  'model/gltf+json',
  'application/octet-stream',
];

export function validateUploadMetadata(params: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  maxFileBytes: number;
  currentUsageBytes: number;
  quotaBytes: number;
}): { ok: true } | { ok: false; error: string } {
  if (!params.filename.trim()) {
    return { ok: false, error: 'Filename is required.' };
  }
  const lower = params.filename.toLowerCase();
  const isModelExt = lower.endsWith('.glb') || lower.endsWith('.gltf');
  const mimeAllowed = ALLOWED_MEDIA_MIME_PREFIXES.includes(params.mimeType) || isModelExt;
  if (!mimeAllowed) {
    return { ok: false, error: `Unsupported file type: ${params.mimeType}` };
  }
  if (params.sizeBytes <= 0 || params.sizeBytes > params.maxFileBytes) {
    return {
      ok: false,
      error: `File size exceeds limit (${Math.round(params.maxFileBytes / (1024 * 1024))} MB).`,
    };
  }
  if (params.currentUsageBytes + params.sizeBytes > params.quotaBytes) {
    return { ok: false, error: 'Media library storage quota exceeded.' };
  }
  return { ok: true };
}

export function validateMediaUpload(params: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  currentUsedBytes: number;
}): { ok: true } | { ok: false; reason: string } {
  const result = validateUploadMetadata({
    filename: params.filename,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    maxFileBytes: MAX_MEDIA_FILE_BYTES,
    currentUsageBytes: params.currentUsedBytes,
    quotaBytes: MEDIA_QUOTA_BYTES,
  });
  return result.ok ? { ok: true } : { ok: false, reason: result.error };
}

export const pageSectionsArraySchema = pageSectionsSchema;
export const sanitizeSlug = normalizeSlug;
export const generateBibtex = generateBibTeX;
export function parseBibtexEntry(bibtex: string) {
  if (!bibtex || !extractBibtexEntryType(bibtex.slice(0, MAX_BIBTEX_LENGTH))) return null;
  return parseBibTeX(bibtex);
}

export function createDefaultBlock(type: BlockType): PageBlock {
  const id = `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const defaults: Record<BlockType, { label: string; props: Record<string, unknown> }> = {
    hero_3d: {
      label: 'Interactive 3D Scientific Hero',
      props: {
        eyebrow: 'Research Group',
        headline: 'Scientific Computing & Applied Research',
        subtitle: 'Customize this hero section in the Component Inspector.',
        scenePreset: 'molecular',
        showCvButton: true,
        showResearchButton: true,
        showContactButton: true,
      },
    },
    heading: {
      label: 'Section Heading',
      props: { kicker: 'Section', text: 'New Heading', level: 'h2' },
    },
    paragraph: {
      label: 'Text Paragraph',
      props: { text: 'Edit this scholarly paragraph directly in the Component Inspector.' },
    },
    rich_text: {
      label: 'Markdown & LaTeX Block',
      props: { markdown: 'Supports **Markdown** and LaTeX equations like $E = \\hbar\\omega$.' },
    },
    image: {
      label: 'Scientific Figure',
      props: { src: '', alt: 'Research figure', caption: 'Figure caption' },
    },
    image_gallery: {
      label: 'Image Gallery',
      props: { images: [] },
    },
    video: {
      label: 'Video Embed',
      props: { url: '', title: 'Seminar Recording' },
    },
    model_3d: {
      label: '3D Scientific Model',
      props: { preset: 'lattice', title: 'Interactive 3D Model', caption: 'Drag to orbit.' },
    },
    button: {
      label: 'Action Button',
      props: { label: 'Explore Research', href: '/research', variant: 'primary' },
    },
    cards: {
      label: 'Feature Cards',
      props: {
        items: [
          { title: 'Research Pillar', description: 'Editable card description.', meta: '01' },
        ],
      },
    },
    statistics: {
      label: 'Live Database Metrics',
      props: { useLiveCounts: true },
    },
    timeline: {
      label: 'Academic Timeline',
      props: { filterType: 'all' },
    },
    publication_list: {
      label: 'Publications Feed',
      props: { featuredOnly: false, showSearch: true },
    },
    project_gallery: {
      label: 'Research Projects Grid',
      props: { featuredOnly: false },
    },
    table: {
      label: 'Structured Data Table',
      props: {
        headers: ['Column A', 'Column B'],
        rows: [['Value 1', 'Value 2']],
      },
    },
    chart: {
      label: 'Scientific Data Chart',
      props: {
        title: 'Parameter Sweep',
        xLabel: 'Index',
        yLabel: 'Value',
        points: [
          { label: '01', value: 12 },
          { label: '02', value: 28 },
          { label: '03', value: 44 },
          { label: '04', value: 39 },
        ],
      },
    },
    code_block: {
      label: 'Code Snippet',
      props: { language: 'python', code: 'import numpy as np\nprint(np.pi)' },
    },
    download_links: {
      label: 'Downloadable Resources',
      props: { items: [{ label: 'Curriculum Vitae', url: '/cv', meta: 'PDF / Print' }] },
    },
    social_icons: {
      label: 'Academic Profiles',
      props: { heading: 'Academic Profiles', subtitle: 'Connected scholarly directories.' },
    },
    contact_form: {
      label: 'Contact Form',
      props: { heading: 'Send a Message', subtitle: 'Validated correspondence form.' },
    },
    calendar_embed: {
      label: 'Academic Calendar',
      props: { defaultView: 'month', showPast: true },
    },
    news_feed: {
      label: 'Articles & Announcements',
      props: { contentType: 'all', limit: 6 },
    },
    custom_html: {
      label: 'Sanitized HTML Block',
      props: { html: '<p>Custom sanitized HTML block.</p>' },
    },
  };

  return {
    id,
    type,
    label: defaults[type].label,
    visible: true,
    props: defaults[type].props,
    style: {},
  };
}
