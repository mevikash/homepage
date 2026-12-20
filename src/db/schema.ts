import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. AUTHENTICATION, RBAC & SESSIONS
// ============================================================================

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminUsers = pgTable('admin_users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull().default('Administrator'),
  role: text('role').notNull().default('editor'),
  passwordHash: text('password_hash'),
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  mfaRecoveryHash: text('mfa_recovery_hash'),
  passkeyCredentials: jsonb('passkey_credentials')
    .$type<Array<{ id: string; label: string; createdAt: string; publicKeyHint: string }>>()
    .notNull()
    .default([]),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => adminUsers.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  userAgent: text('user_agent').notNull().default(''),
  ipAddress: text('ip_address').notNull().default(''),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 2. DYNAMIC PAGES, VISUAL PAGE BUILDER, VERSION CONTROL & TEMPLATES
// ============================================================================

export interface PageBlockStyle {
  textColor?: string;
  backgroundColor?: string;
  paddingY?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  paddingX?: 'none' | 'sm' | 'md' | 'lg';
  marginY?: 'none' | 'sm' | 'md' | 'lg';
  borderStyle?: 'none' | 'hairline' | 'solid';
  borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  shadow?: 'none' | 'sm' | 'md';
  alignment?: 'left' | 'center' | 'right';
  fontSize?: 'sm' | 'base' | 'lg' | 'xl' | '2xl' | '3xl';
  animation?: 'none' | 'fade' | 'slide-up';
  hideOnMobile?: boolean;
  hideOnTablet?: boolean;
  hideOnDesktop?: boolean;
}

export interface PageBlock {
  id: string;
  type:
    | 'hero_3d'
    | 'heading'
    | 'paragraph'
    | 'rich_text'
    | 'image'
    | 'image_gallery'
    | 'video'
    | 'model_3d'
    | 'button'
    | 'cards'
    | 'statistics'
    | 'timeline'
    | 'publication_list'
    | 'project_gallery'
    | 'table'
    | 'chart'
    | 'code_block'
    | 'download_links'
    | 'social_icons'
    | 'contact_form'
    | 'calendar_embed'
    | 'news_feed'
    | 'custom_html';
  label: string;
  visible: boolean;
  props: Record<string, unknown>;
  style?: PageBlockStyle;
}

export interface PageSection {
  id: string;
  name: string;
  columns: 1 | 2 | 3;
  visible: boolean;
  backgroundVariant?: 'default' | 'subtle' | 'navy' | 'bordered';
  spacingY?: 'sm' | 'md' | 'lg' | 'xl';
  blocks: PageBlock[];
}

export const pages = pgTable('pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  layoutType: text('layout_type').notNull().default('editorial'),
  status: text('status').notNull().default('draft'),
  isDefault: boolean('is_default').notNull().default(false),
  isIndexable: boolean('is_indexable').notNull().default(true),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  ogImage: text('og_image').notNull().default(''),
  canonicalUrl: text('canonical_url').notNull().default(''),
  scheduledPublishAt: timestamp('scheduled_publish_at'),
  draftSections: jsonb('draft_sections').$type<PageSection[]>().notNull().default([]),
  publishedSections: jsonb('published_sections').$type<PageSection[]>().notNull().default([]),
  publishedAt: timestamp('published_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pageVersions = pgTable('page_versions', {
  id: serial('id').primaryKey(),
  pageId: integer('page_id')
    .references(() => pages.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  status: text('status').notNull().default('draft'),
  title: text('title').notNull(),
  sections: jsonb('sections').$type<PageSection[]>().notNull().default([]),
  changeSummary: text('change_summary').notNull().default(''),
  createdBy: integer('created_by').references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reusableTemplates = pgTable('reusable_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('template'),
  category: text('category').notNull().default('Academic'),
  description: text('description').notNull().default(''),
  schema: jsonb('schema').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const navigationItems = pgTable('navigation_items', {
  id: serial('id').primaryKey(),
  label: text('label').notNull(),
  slug: text('slug').notNull(),
  url: text('url').notNull(),
  parentId: integer('parent_id'),
  location: text('location').notNull().default('header'),
  sortOrder: integer('sort_order').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
  openInNewTab: boolean('open_in_new_tab').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 3. PUBLICATIONS, RESEARCH PROJECTS & PORTFOLIO
// ============================================================================

export const publications = pgTable('publications', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  authors: jsonb('authors').$type<string[]>().notNull().default([]),
  journal: text('journal').notNull().default(''),
  abstract: text('abstract').notNull().default(''),
  year: integer('year').notNull(),
  doi: text('doi').notNull().default(''),
  volume: text('volume').notNull().default(''),
  issue: text('issue').notNull().default(''),
  pages: text('pages').notNull().default(''),
  keywords: jsonb('keywords').$type<string[]>().notNull().default([]),
  publicationType: text('publication_type').notNull().default('journal'),
  pdfUrl: text('pdf_url').notNull().default(''),
  externalUrl: text('external_url').notNull().default(''),
  bibtex: text('bibtex').notNull().default(''),
  featured: boolean('featured').notNull().default(false),
  status: text('status').notNull().default('published'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const researchProjects = pgTable('research_projects', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  description: text('description').notNull().default(''),
  objectives: jsonb('objectives').$type<string[]>().notNull().default([]),
  methodology: text('methodology').notNull().default(''),
  computationalMethods: text('computational_methods').notNull().default(''),
  softwareStack: jsonb('software_stack').$type<string[]>().notNull().default([]),
  collaborators: jsonb('collaborators')
    .$type<Array<{ name: string; institution: string; role: string }>>()
    .notNull()
    .default([]),
  coverImage: text('cover_image').notNull().default(''),
  model3dUrl: text('model_3d_url').notNull().default(''),
  scenePreset: text('scene_preset').notNull().default('molecular'),
  relatedPublicationIds: jsonb('related_publication_ids').$type<number[]>().notNull().default([]),
  projectStatus: text('project_status').notNull().default('active'),
  startDate: text('start_date').notNull().default(''),
  endDate: text('end_date').notNull().default(''),
  featured: boolean('featured').notNull().default(false),
  publishStatus: text('publish_status').notNull().default('published'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const portfolioProjects = pgTable('portfolio_projects', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull().default('software'),
  summary: text('summary').notNull().default(''),
  description: text('description').notNull().default(''),
  techStack: jsonb('tech_stack').$type<string[]>().notNull().default([]),
  repoUrl: text('repo_url').notNull().default(''),
  demoUrl: text('demo_url').notNull().default(''),
  coverImage: text('cover_image').notNull().default(''),
  featured: boolean('featured').notNull().default(false),
  status: text('status').notNull().default('published'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 4. EDITORIAL (ARTICLES, BLOG, IDEAS, KNOWLEDGE REPOSITORY) & TIMELINE
// ============================================================================

export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  contentType: text('content_type').notNull().default('scientific_article'),
  excerpt: text('excerpt').notNull().default(''),
  body: text('body').notNull().default(''),
  category: text('category').notNull().default('General'),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  featuredImage: text('featured_image').notNull().default(''),
  referencesList: jsonb('references_list').$type<string[]>().notNull().default([]),
  visibility: text('visibility').notNull().default('public'),
  status: text('status').notNull().default('draft'),
  scheduledPublishAt: timestamp('scheduled_publish_at'),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const timelineRecords = pgTable('timeline_records', {
  id: serial('id').primaryKey(),
  recordType: text('record_type').notNull().default('milestone'),
  title: text('title').notNull(),
  organization: text('organization').notNull().default(''),
  location: text('location').notNull().default(''),
  startDate: text('start_date').notNull().default(''),
  endDate: text('end_date').notNull().default(''),
  isCurrent: boolean('is_current').notNull().default(false),
  description: text('description').notNull().default(''),
  highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
  sortOrder: integer('sort_order').notNull().default(0),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 5. MEDIA LIBRARY
// ============================================================================

export const mediaFolders = pgTable('media_folders', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  parentId: integer('parent_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mediaAssets = pgTable('media_assets', {
  id: serial('id').primaryKey(),
  folderId: integer('folder_id').references(() => mediaFolders.id, { onDelete: 'set null' }),
  filename: text('filename').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  url: text('url').notNull(),
  altText: text('alt_text').notNull().default(''),
  caption: text('caption').notNull().default(''),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  sha256Hash: text('sha256_hash').notNull().default(''),
  assetRole: text('asset_role').notNull().default('general'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 6. CALENDAR, NOTIFICATIONS, CONTACT INBOX & SOCIAL ACCOUNTS
// ============================================================================

export const calendarEvents = pgTable('calendar_events', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  location: text('location').notNull().default(''),
  category: text('category').notNull().default('seminar'),
  visibility: text('visibility').notNull().default('public'),
  externalUrl: text('external_url').notNull().default(''),
  reminderMinutes: integer('reminder_minutes').notNull().default(30),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  type: text('type').notNull().default('system'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  severity: text('severity').notNull().default('info'),
  isRead: boolean('is_read').notNull().default(false),
  actionUrl: text('action_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  category: text('category').notNull().default('general'),
  message: text('message').notNull(),
  status: text('status').notNull().default('unread'),
  adminReply: text('admin_reply').notNull().default(''),
  repliedAt: timestamp('replied_at'),
  ipHash: text('ip_hash').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const socialAccounts = pgTable('social_accounts', {
  id: serial('id').primaryKey(),
  platform: text('platform').notNull(),
  label: text('label').notNull(),
  url: text('url').notNull(),
  icon: text('icon').notNull().default('globe'),
  sortOrder: integer('sort_order').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 7. THEMES, SITE SETTINGS, AUDIT LOGS & AI CONFIGURATION
// ============================================================================

export interface ThemeConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundLight: string;
  backgroundDark: string;
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  baseFontSize: number;
  pageWidth: '1080px' | '1200px' | '1360px';
  sectionSpacing: 'compact' | 'balanced' | 'spacious';
  borderRadius: 'none' | 'sm' | 'md' | 'lg';
  shadowIntensity: 'none' | 'subtle' | 'elevated';
  animationLevel: 'full' | 'subtle' | 'reduced';
  defaultMode: 'light' | 'dark';
  headerStyle: 'sticky' | 'floating' | 'minimal';
  footerStyle: 'editorial' | 'compact';
}

export const themes = pgTable('themes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  isActive: boolean('is_active').notNull().default(false),
  config: jsonb('config').$type<ThemeConfig>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email').notNull().default('system'),
  action: text('action').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id').notNull().default(''),
  scope: text('scope').notNull().default('admin'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  ipAddress: text('ip_address').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiConfigurations = pgTable('ai_configurations', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull().default('gemini'),
  modelName: text('model_name').notNull().default('gemini-4-hydrogen'),
  dailyLimit: integer('daily_limit').notNull().default(100),
  usageToday: integer('usage_today').notNull().default(0),
  allowWritingAssist: boolean('allow_writing_assist').notNull().default(true),
  allowSeoAssist: boolean('allow_seo_assist').notNull().default(true),
  allowLayoutAssist: boolean('allow_layout_assist').notNull().default(true),
  requireApprovalForAll: boolean('require_approval_for_all').notNull().default(true),
  systemPromptOverride: text('system_prompt_override').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiActionProposals = pgTable('ai_action_proposals', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  taskType: text('task_type').notNull(),
  promptSummary: text('prompt_summary').notNull(),
  proposedContent: jsonb('proposed_content').$type<Record<string, unknown>>().notNull().default({}),
  targetResourceType: text('target_resource_type').notNull().default('article_draft'),
  targetResourceId: text('target_resource_id').notNull().default(''),
  status: text('status').notNull().default('pending_approval'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 8. ZERO-KNOWLEDGE ENCRYPTED PRIVATE VAULT
// ============================================================================

export const privateVaultFolders = pgTable('private_vault_folders', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id')
    .references(() => adminUsers.id, { onDelete: 'cascade' })
    .notNull(),
  encryptedName: text('encrypted_name').notNull(),
  iv: text('iv').notNull(),
  salt: text('salt').notNull(),
  parentId: integer('parent_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const privateVaultObjects = pgTable('private_vault_objects', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id')
    .references(() => adminUsers.id, { onDelete: 'cascade' })
    .notNull(),
  folderId: integer('folder_id').references(() => privateVaultFolders.id, { onDelete: 'set null' }),
  objectType: text('object_type').notNull().default('note'),
  encryptedTitle: text('encrypted_title').notNull(),
  encryptedMetadata: text('encrypted_metadata').notNull(),
  encryptedPayload: text('encrypted_payload').notNull(),
  iv: text('iv').notNull(),
  salt: text('salt').notNull(),
  kdfIterations: integer('kdf_iterations').notNull().default(310000),
  sizeBytes: integer('size_bytes').notNull().default(0),
  checksum: text('checksum').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const pagesRelations = relations(pages, ({ many }) => ({
  versions: many(pageVersions),
}));

export const pageVersionsRelations = relations(pageVersions, ({ one }) => ({
  page: one(pages, {
    fields: [pageVersions.pageId],
    references: [pages.id],
  }),
}));

export const mediaFoldersRelations = relations(mediaFolders, ({ many }) => ({
  assets: many(mediaAssets),
}));
