import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  adminUsers,
  aiActionProposals,
  aiConfigurations,
  articles,
  auditLogs,
  calendarEvents,
  contactMessages,
  mediaAssets,
  mediaFolders,
  navigationItems,
  notifications,
  pages,
  pageVersions,
  portfolioProjects,
  publications,
  researchProjects,
  reusableTemplates,
  sessions,
  siteSettings,
  socialAccounts,
  themes,
  timelineRecords,
  type PageSection,
  type ThemeConfig,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import {
  ALLOWED_AI_TASKS,
  MEDIA_QUOTA_BYTES,
  generateBibtex,
  isAllowedAiTask,
  pageSectionsArraySchema,
  parseBibtexEntry,
  sanitizeSlug,
  stripMarkupTags,
  validateMediaUpload,
} from '../lib/domain.ts';
import { isFirebaseAdminConfigured } from '../lib/firebase-admin.ts';
import { generateAcademicProposal, isGeminiConfigured } from '../lib/gemini.ts';
import {
  type AuthRequest,
  DEFAULT_SUPER_ADMIN_EMAIL,
  hashPassword,
  issueAdminSession,
  recordAuditLog,
  requireAdmin,
  requireRole,
  revokeAdminSession,
  verifyEnvPasscode,
  verifyPassword,
} from '../middleware/auth.ts';
import { invalidatePublicCache } from './publicCache.ts';

export const authRouter = express.Router();
export const adminRouter = express.Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' },
});

const authSessionRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication checks. Please wait a moment and try again.' },
});

const adminApiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many administrative API requests. Please wait a moment and try again.' },
});

// ============================================================================
// 1. AUTHENTICATION ROUTES (/api/auth/*)
// ============================================================================

authRouter.get('/status', authSessionRateLimit, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const users = await db
      .select({
        id: adminUsers.id,
        passwordHash: adminUsers.passwordHash,
      })
      .from(adminUsers);

    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const hasDbPasscode = users.some((u) => Boolean(u.passwordHash));
    const needsPasscodeBootstrap = !hasEnvPasscode && !hasDbPasscode;

    res.json({
      googleAuthConfigured: isFirebaseAdminConfigured,
      hasEnvPasscode,
      needsPasscodeBootstrap,
      passcodeEnabled: hasEnvPasscode || hasDbPasscode,
    });
  } catch (err) {
    console.error('Auth status failed:', err);
    res.status(500).json({ error: 'Unable to determine authentication status.' });
  }
});

authRouter.get('/firebase-config', authSessionRateLimit, (_req, res) => {
  try {
    let fileCfg: Record<string, unknown> = {};
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, unknown>;
    }
    const apiKey = String(fileCfg.apiKey || process.env.VITE_FIREBASE_API_KEY || '').trim();
    const projectId = String(fileCfg.projectId || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
    if (!apiKey || !projectId) {
      res.json({ configured: false, config: null });
      return;
    }
    res.json({
      configured: true,
      config: {
        apiKey,
        authDomain: String(fileCfg.authDomain || process.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`),
        projectId,
        storageBucket: String(fileCfg.storageBucket || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com`),
        messagingSenderId: String(fileCfg.messagingSenderId || process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || ''),
        appId: String(fileCfg.appId || process.env.VITE_FIREBASE_APP_ID || ''),
      },
    });
  } catch {
    res.json({ configured: false, config: null });
  }
});

const bootstrapPasscodeSchema = z.object({
  email: z.string().trim().email().optional(),
  displayName: z.string().trim().min(1).max(120).optional(),
  passcode: z.string().min(8, 'Passcode must be at least 8 characters.').max(128),
});

authRouter.post('/bootstrap-passcode', authRateLimit, async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(409).json({
        error: 'An environment ADMIN_PASSCODE is already configured. Sign in with your passcode.',
      });
      return;
    }

    const existingUsers = await db.select().from(adminUsers);
    if (existingUsers.some((u) => Boolean(u.passwordHash))) {
      res.status(409).json({
        error: 'Administrator passcode has already been claimed. Please sign in.',
      });
      return;
    }

    const parsed = bootstrapPasscodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup payload.' });
      return;
    }

    const email = (parsed.data.email || DEFAULT_SUPER_ADMIN_EMAIL).toLowerCase();
    const displayName = parsed.data.displayName || 'Principal Administrator';
    const passwordHash = hashPassword(parsed.data.passcode);

    let owner = existingUsers.find((u) => u.email.toLowerCase() === email) || existingUsers[0];
    if (owner) {
      const [updated] = await db
        .update(adminUsers)
        .set({
          displayName,
          passwordHash,
          role: 'super_admin',
          isActive: true,
        })
        .where(eq(adminUsers.id, owner.id))
        .returning();
      owner = updated;
    } else {
      const [created] = await db
        .insert(adminUsers)
        .values({
          uid: `local_${crypto.randomBytes(12).toString('hex')}`,
          email,
          displayName,
          role: 'super_admin',
          passwordHash,
          isActive: true,
        })
        .returning();
      owner = created;
    }

    const session = await issueAdminSession(owner.id, req);
    const adminProfile = {
      id: owner.id,
      uid: owner.uid,
      email: owner.email,
      displayName: owner.displayName,
      role: owner.role,
      mfaEnabled: owner.mfaEnabled,
      passkeyCredentials: owner.passkeyCredentials || [],
    };

    await recordAuditLog({
      req,
      actor: adminProfile,
      action: 'auth.bootstrap_passcode',
      resourceType: 'admin_user',
      resourceId: owner.id,
      scope: 'security',
    });

    res.status(201).json({ token: session.token, expiresAt: session.expiresAt, admin: adminProfile });
  } catch (err) {
    console.error('Bootstrap passcode failed:', err);
    res.status(500).json({ error: 'Unable to complete first-run administrator setup.' });
  }
});

authRouter.post('/login-passcode', authRateLimit, async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ error: 'Administrator passcode is required.' });
      return;
    }

    const users = await db.select().from(adminUsers);
    let matched: typeof adminUsers.$inferSelect | undefined;

    if (verifyEnvPasscode(passcode)) {
      matched =
        users.find((u) => u.role === 'super_admin' && u.isActive) ||
        users.find((u) => u.isActive);
      if (!matched) {
        const [created] = await db
          .insert(adminUsers)
          .values({
            uid: `env_${crypto.randomBytes(12).toString('hex')}`,
            email: DEFAULT_SUPER_ADMIN_EMAIL,
            displayName: 'Principal Administrator',
            role: 'super_admin',
            isActive: true,
          })
          .returning();
        matched = created;
      }
    } else {
      matched = users.find((u) => u.isActive && verifyPassword(passcode, u.passwordHash));
    }

    if (!matched) {
      await recordAuditLog({
        req,
        actor: null,
        action: 'auth.login_passcode_failed',
        resourceType: 'session',
        scope: 'security',
      });
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    const session = await issueAdminSession(matched.id, req);
    const adminProfile = {
      id: matched.id,
      uid: matched.uid,
      email: matched.email,
      displayName: matched.displayName,
      role: matched.role,
      mfaEnabled: matched.mfaEnabled,
      passkeyCredentials: matched.passkeyCredentials || [],
    };

    await recordAuditLog({
      req,
      actor: adminProfile,
      action: 'auth.login_passcode',
      resourceType: 'session',
      resourceId: matched.id,
      scope: 'security',
    });

    res.json({ token: session.token, expiresAt: session.expiresAt, admin: adminProfile });
  } catch (err) {
    console.error('Passcode login failed:', err);
    res.status(500).json({ error: 'Unable to authenticate passcode.' });
  }
});

authRouter.get('/me', authSessionRateLimit, requireAdmin, (req: AuthRequest, res) => {
  res.json({ admin: req.adminUser });
});

authRouter.post('/logout', authSessionRateLimit, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      await revokeAdminSession(token);
    }
    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'auth.logout',
      resourceType: 'session',
      scope: 'security',
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout failed:', err);
    res.status(500).json({ error: 'Unable to sign out cleanly.' });
  }
});

// ============================================================================
// 2. PROTECTED ADMIN ROUTES (/api/admin/*)
// ============================================================================

adminRouter.use(adminApiRateLimit, requireAdmin, (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        invalidatePublicCache();
      }
    });
  }
  next();
});

// Overview KPIs, notifications & recent audit trail
adminRouter.get('/overview', async (_req: AuthRequest, res) => {
  try {
    const [
      allPages,
      allPubs,
      allResearch,
      allArticles,
      allMedia,
      allMessages,
      allEvents,
      recentNotifications,
      recentLogs,
    ] = await Promise.all([
      db.select({ id: pages.id, status: pages.status }).from(pages),
      db.select({ id: publications.id }).from(publications),
      db.select({ id: researchProjects.id }).from(researchProjects),
      db.select({ id: articles.id, visibility: articles.visibility }).from(articles),
      db.select({ id: mediaAssets.id, sizeBytes: mediaAssets.sizeBytes }).from(mediaAssets),
      db.select({ id: contactMessages.id, status: contactMessages.status }).from(contactMessages),
      db.select({ id: calendarEvents.id, startDate: calendarEvents.startDate }).from(calendarEvents),
      db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(20),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(20),
    ]);

    const nowIso = new Date().toISOString();
    const totalMediaBytes = allMedia.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);

    res.json({
      counts: {
        totalPages: allPages.length,
        publishedPages: allPages.filter((p) => p.status === 'published').length,
        draftPages: allPages.filter((p) => p.status !== 'published').length,
        publications: allPubs.length,
        researchProjects: allResearch.length,
        articles: allArticles.length,
        privateNotes: allArticles.filter((a) => a.visibility === 'private').length,
        mediaAssets: allMedia.length,
        totalMediaBytes,
        unreadMessages: allMessages.filter((m) => m.status === 'unread').length,
        totalMessages: allMessages.length,
        upcomingEvents: allEvents.filter((e) => e.startDate >= nowIso.slice(0, 10)).length,
      },
      notifications: recentNotifications,
      recentAuditLogs: recentLogs,
    });
  } catch (err) {
    console.error('Admin overview failed:', err);
    res.status(500).json({ error: 'Unable to load dashboard overview.' });
  }
});

// ============================================================================
// PAGES & VISUAL PAGE BUILDER
// ============================================================================

adminRouter.get('/pages', async (_req, res) => {
  try {
    const rows = await db.select().from(pages).orderBy(asc(pages.id));
    res.json(rows);
  } catch (err) {
    console.error('List admin pages failed:', err);
    res.status(500).json({ error: 'Unable to load pages.' });
  }
});

adminRouter.get('/pages/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid page ID.' });
      return;
    }
    const [page] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
    if (!page) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    const versions = await db
      .select()
      .from(pageVersions)
      .where(eq(pageVersions.pageId, id))
      .orderBy(desc(pageVersions.versionNumber))
      .limit(30);
    res.json({ ...page, versions });
  } catch (err) {
    console.error('Get admin page detail failed:', err);
    res.status(500).json({ error: 'Unable to load page detail.' });
  }
});

adminRouter.post('/pages', requireRole(['super_admin', 'editor']), async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Page title is required.' });
      return;
    }
    const rawSlug = String(req.body?.slug || title);
    let slug = sanitizeSlug(rawSlug);
    const existing = await db.select({ id: pages.id }).from(pages).where(eq(pages.slug, slug));
    if (existing.length > 0) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const layoutType = String(req.body?.layoutType || 'editorial');
    const description = String(req.body?.description || '');
    const initialSections: PageSection[] = [
      {
        id: `sec_${Date.now().toString(36)}`,
        name: 'Primary Section',
        columns: 1,
        visible: true,
        backgroundVariant: 'default',
        spacingY: 'lg',
        blocks: [
          {
            id: `blk_${Date.now().toString(36)}`,
            type: 'heading',
            label: 'Page Heading',
            visible: true,
            props: { kicker: slug.toUpperCase(), text: title, level: 'h2' },
            style: { alignment: 'left' },
          },
        ],
      },
    ];

    const [created] = await db
      .insert(pages)
      .values({
        slug,
        title,
        description,
        layoutType,
        status: 'draft',
        isDefault: false,
        isIndexable: true,
        seoTitle: title,
        seoDescription: description,
        draftSections: initialSections,
        publishedSections: [],
      })
      .returning();

    await db.insert(pageVersions).values({
      pageId: created.id,
      versionNumber: 1,
      status: 'draft',
      title: created.title,
      sections: initialSections,
      changeSummary: 'Created initial draft page',
      createdBy: req.adminUser!.id,
    });

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'page.create',
      resourceType: 'page',
      resourceId: created.id,
      metadata: { slug: created.slug },
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create page failed:', err);
    res.status(500).json({ error: 'Unable to create page.' });
  }
});

adminRouter.post(
  '/pages/:id/duplicate',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [source] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
      if (!source) {
        res.status(404).json({ error: 'Source page not found.' });
        return;
      }

      const copySlug = `${sanitizeSlug(source.slug)}-copy-${Date.now().toString(36).slice(-4)}`;
      const [created] = await db
        .insert(pages)
        .values({
          slug: copySlug,
          title: `${source.title} (Copy)`,
          description: source.description,
          layoutType: source.layoutType,
          status: 'draft',
          isDefault: false,
          isIndexable: source.isIndexable,
          seoTitle: `${source.title} (Copy)`,
          seoDescription: source.seoDescription,
          draftSections: source.draftSections,
          publishedSections: [],
        })
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'page.duplicate',
        resourceType: 'page',
        resourceId: created.id,
        metadata: { sourcePageId: id, slug: copySlug },
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('Duplicate page failed:', err);
      res.status(500).json({ error: 'Unable to duplicate page.' });
    }
  }
);

adminRouter.put(
  '/pages/:id/draft',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Page not found.' });
        return;
      }

      const validatedSections = pageSectionsArraySchema.safeParse(req.body?.draftSections ?? existing.draftSections);
      if (!validatedSections.success) {
        res.status(400).json({ error: 'Invalid page builder section schema.' });
        return;
      }

      const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() || existing.title : existing.title;
      const [updated] = await db
        .update(pages)
        .set({
          title: nextTitle,
          description: typeof req.body?.description === 'string' ? req.body.description : existing.description,
          layoutType: typeof req.body?.layoutType === 'string' ? req.body.layoutType : existing.layoutType,
          isIndexable: typeof req.body?.isIndexable === 'boolean' ? req.body.isIndexable : existing.isIndexable,
          seoTitle: typeof req.body?.seoTitle === 'string' ? req.body.seoTitle : existing.seoTitle,
          seoDescription:
            typeof req.body?.seoDescription === 'string' ? req.body.seoDescription : existing.seoDescription,
          canonicalUrl:
            typeof req.body?.canonicalUrl === 'string' ? req.body.canonicalUrl : existing.canonicalUrl,
          draftSections: validatedSections.data as PageSection[],
          updatedAt: new Date(),
        })
        .where(eq(pages.id, id))
        .returning();

      if (req.body?.createSnapshot) {
        const existingVersions = await db
          .select({ versionNumber: pageVersions.versionNumber })
          .from(pageVersions)
          .where(eq(pageVersions.pageId, id))
          .orderBy(desc(pageVersions.versionNumber))
          .limit(1);
        const nextVersion = (existingVersions[0]?.versionNumber || 0) + 1;

        await db.insert(pageVersions).values({
          pageId: id,
          versionNumber: nextVersion,
          status: 'draft',
          title: updated.title,
          sections: updated.draftSections,
          changeSummary: String(req.body?.changeSummary || 'Saved draft snapshot').slice(0, 300),
          createdBy: req.adminUser!.id,
        });
      }

      res.json(updated);
    } catch (err) {
      console.error('Save draft failed:', err);
      res.status(500).json({ error: 'Unable to save draft.' });
    }
  }
);

adminRouter.post(
  '/pages/:id/publish',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (req.body?.confirmed !== true) {
        res.status(400).json({ error: 'Explicit confirmation is required before publishing live.' });
        return;
      }

      const [existing] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Page not found.' });
        return;
      }

      const now = new Date();
      const [published] = await db
        .update(pages)
        .set({
          status: 'published',
          publishedSections: existing.draftSections,
          publishedAt: now,
          scheduledPublishAt: null,
          updatedAt: now,
        })
        .where(eq(pages.id, id))
        .returning();

      const latest = await db
        .select({ versionNumber: pageVersions.versionNumber })
        .from(pageVersions)
        .where(eq(pageVersions.pageId, id))
        .orderBy(desc(pageVersions.versionNumber))
        .limit(1);
      const nextVersion = (latest[0]?.versionNumber || 0) + 1;

      await db.insert(pageVersions).values({
        pageId: id,
        versionNumber: nextVersion,
        status: 'published',
        title: published.title,
        sections: published.publishedSections,
        changeSummary: String(req.body?.changeSummary || 'Published to live site').slice(0, 300),
        createdBy: req.adminUser!.id,
      });

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'page.publish',
        resourceType: 'page',
        resourceId: id,
        metadata: { slug: published.slug, versionNumber: nextVersion },
      });

      res.json(published);
    } catch (err) {
      console.error('Publish page failed:', err);
      res.status(500).json({ error: 'Unable to publish page.' });
    }
  }
);

adminRouter.post(
  '/pages/:id/unpublish',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Page not found.' });
        return;
      }
      if (existing.slug === 'home') {
        res.status(400).json({ error: 'The Home page cannot be unpublished.' });
        return;
      }

      const [updated] = await db
        .update(pages)
        .set({ status: 'draft', updatedAt: new Date() })
        .where(eq(pages.id, id))
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'page.unpublish',
        resourceType: 'page',
        resourceId: id,
        metadata: { slug: existing.slug },
      });

      res.json(updated);
    } catch (err) {
      console.error('Unpublish page failed:', err);
      res.status(500).json({ error: 'Unable to unpublish page.' });
    }
  }
);

adminRouter.post(
  '/pages/:id/schedule',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const rawDate = String(req.body?.scheduledPublishAt || '');
      const parsedDate = new Date(rawDate);
      if (Number.isNaN(parsedDate.getTime())) {
        res.status(400).json({ error: 'Valid scheduled publish timestamp is required.' });
        return;
      }

      const [updated] = await db
        .update(pages)
        .set({
          status: 'scheduled',
          scheduledPublishAt: parsedDate,
          updatedAt: new Date(),
        })
        .where(eq(pages.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Page not found.' });
        return;
      }

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'page.schedule',
        resourceType: 'page',
        resourceId: id,
        metadata: { scheduledPublishAt: parsedDate.toISOString() },
      });

      res.json(updated);
    } catch (err) {
      console.error('Schedule page failed:', err);
      res.status(500).json({ error: 'Unable to schedule page publishing.' });
    }
  }
);

adminRouter.post(
  '/pages/:id/rollback/:versionId',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const versionId = Number(req.params.versionId);

      const [version] = await db
        .select()
        .from(pageVersions)
        .where(and(eq(pageVersions.id, versionId), eq(pageVersions.pageId, id)))
        .limit(1);

      if (!version) {
        res.status(404).json({ error: 'Version snapshot not found.' });
        return;
      }

      const publishImmediately = Boolean(req.body?.publishImmediately);
      const [updated] = await db
        .update(pages)
        .set({
          draftSections: version.sections,
          ...(publishImmediately
            ? {
                publishedSections: version.sections,
                status: 'published',
                publishedAt: new Date(),
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(pages.id, id))
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'page.rollback',
        resourceType: 'page',
        resourceId: id,
        metadata: { restoredVersionId: versionId, versionNumber: version.versionNumber },
      });

      res.json(updated);
    } catch (err) {
      console.error('Rollback page failed:', err);
      res.status(500).json({ error: 'Unable to restore version.' });
    }
  }
);

adminRouter.delete('/pages/:id', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    if (existing.slug === 'home') {
      res.status(400).json({ error: 'The Home page cannot be deleted.' });
      return;
    }

    await db.delete(pages).where(eq(pages.id, id));
    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'page.delete',
      resourceType: 'page',
      resourceId: id,
      metadata: { slug: existing.slug },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Delete page failed:', err);
    res.status(500).json({ error: 'Unable to delete page.' });
  }
});

// Templates
adminRouter.get('/templates', async (_req, res) => {
  try {
    const rows = await db.select().from(reusableTemplates).orderBy(desc(reusableTemplates.id));
    res.json(rows);
  } catch (err) {
    console.error('List templates failed:', err);
    res.status(500).json({ error: 'Unable to load templates.' });
  }
});

adminRouter.post(
  '/templates',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'Template name is required.' });
        return;
      }
      const [created] = await db
        .insert(reusableTemplates)
        .values({
          name,
          kind: String(req.body?.kind || 'template'),
          category: String(req.body?.category || 'Academic'),
          description: String(req.body?.description || ''),
          schema: (req.body?.schema || {}) as Record<string, unknown>,
        })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('Create template failed:', err);
      res.status(500).json({ error: 'Unable to save template.' });
    }
  }
);

// ============================================================================
// PUBLICATIONS, BIBTEX IMPORT & CROSSREF DOI LOOKUP
// ============================================================================

adminRouter.get('/publications', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(publications)
      .orderBy(desc(publications.year), desc(publications.id));
    res.json(rows);
  } catch (err) {
    console.error('List publications failed:', err);
    res.status(500).json({ error: 'Unable to load publications.' });
  }
});

adminRouter.post(
  '/publications/doi-lookup',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const rawDoi = String(req.body?.doi || '')
        .trim()
        .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
      if (!rawDoi || !/^10\.\d{4,9}\/\S+$/i.test(rawDoi)) {
        res.status(400).json({ error: 'Please provide a valid DOI (e.g. 10.1103/PhysRev.47.777).' });
        return;
      }

      const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(rawDoi)}`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AetherisAcademicHQ/1.0 (mailto:admin@aetheris.local)',
        },
      });
      if (!response.ok) {
        res.status(404).json({ error: `Crossref could not locate DOI "${rawDoi}".` });
        return;
      }

      const data = (await response.json()) as {
        message?: {
          title?: string[];
          author?: Array<{ given?: string; family?: string; name?: string }>;
          'container-title'?: string[];
          published?: { 'date-parts'?: number[][] };
          issued?: { 'date-parts'?: number[][] };
          abstract?: string;
          type?: string;
        };
      };
      const m = data.message || {};
      const authors = (m.author || [])
        .map((a) => (a.name ? a.name : [a.given, a.family].filter(Boolean).join(' ')))
        .filter(Boolean);
      const year =
        m.published?.['date-parts']?.[0]?.[0] ||
        m.issued?.['date-parts']?.[0]?.[0] ||
        new Date().getFullYear();
      const abstractText = stripMarkupTags(m.abstract || '');

      res.json({
        doi: rawDoi,
        title: m.title?.[0] || '',
        authors,
        journal: m['container-title']?.[0] || '',
        year,
        abstract: abstractText,
        publicationType: m.type?.includes('proceedings')
          ? 'conference'
          : m.type?.includes('book')
            ? 'book'
            : 'journal',
      });
    } catch (err) {
      console.error('DOI lookup failed:', err);
      res.status(502).json({ error: 'Unable to reach Crossref DOI service.' });
    }
  }
);

adminRouter.post(
  '/publications/import-bibtex',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const raw = String(req.body?.bibtex || '').trim();
      const parsed = parseBibtexEntry(raw);
      if (!parsed) {
        res.status(400).json({ error: 'Could not parse BibTeX entry. Include @type{key, title={...}}.' });
        return;
      }

      const [created] = await db
        .insert(publications)
        .values({
          title: parsed.title,
          authors: parsed.authors,
          journal: parsed.journal,
          year: parsed.year,
          doi: parsed.doi,
          volume: parsed.volume,
          issue: parsed.issue,
          pages: parsed.pages,
          abstract: parsed.abstract,
          publicationType: parsed.publicationType,
          bibtex: raw,
          status: 'draft',
          featured: false,
        })
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'publication.import_bibtex',
        resourceType: 'publication',
        resourceId: created.id,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('BibTeX import failed:', err);
      res.status(500).json({ error: 'Unable to import BibTeX entry.' });
    }
  }
);

adminRouter.post(
  '/publications',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Publication title is required.' });
        return;
      }

      const rawAuthors = req.body?.authors;
      const authors = Array.isArray(rawAuthors)
        ? rawAuthors.map(String).filter(Boolean)
        : String(rawAuthors || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      const year = Number(req.body?.year) || new Date().getFullYear();
      const journal = String(req.body?.journal || '').trim();
      const doi = String(req.body?.doi || '').trim();
      const publicationType = String(req.body?.publicationType || 'journal');
      const bibtex =
        String(req.body?.bibtex || '').trim() ||
        generateBibtex({ title, authors, journal, year, doi, publicationType });

      const [created] = await db
        .insert(publications)
        .values({
          title,
          authors,
          journal,
          abstract: String(req.body?.abstract || ''),
          year,
          doi,
          volume: String(req.body?.volume || ''),
          issue: String(req.body?.issue || ''),
          pages: String(req.body?.pages || ''),
          keywords: Array.isArray(req.body?.keywords) ? req.body.keywords.map(String) : [],
          publicationType,
          pdfUrl: String(req.body?.pdfUrl || ''),
          externalUrl: String(req.body?.externalUrl || ''),
          bibtex,
          featured: Boolean(req.body?.featured),
          status: String(req.body?.status || 'published'),
        })
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'publication.create',
        resourceType: 'publication',
        resourceId: created.id,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('Create publication failed:', err);
      res.status(500).json({ error: 'Unable to save publication.' });
    }
  }
);

adminRouter.delete(
  '/publications/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(publications).where(eq(publications.id, id));
      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'publication.delete',
        resourceType: 'publication',
        resourceId: id,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete publication failed:', err);
      res.status(500).json({ error: 'Unable to delete publication.' });
    }
  }
);

// ============================================================================
// RESEARCH & PORTFOLIO PROJECTS
// ============================================================================

adminRouter.get('/research', async (_req, res) => {
  try {
    const rows = await db.select().from(researchProjects).orderBy(desc(researchProjects.id));
    res.json(rows);
  } catch (err) {
    console.error('List research failed:', err);
    res.status(500).json({ error: 'Unable to load research projects.' });
  }
});

adminRouter.post(
  '/research',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Research project title is required.' });
        return;
      }
      const slug = `${sanitizeSlug(req.body?.slug || title)}-${Date.now().toString(36).slice(-3)}`;
      const [created] = await db
        .insert(researchProjects)
        .values({
          slug,
          title,
          summary: String(req.body?.summary || ''),
          description: String(req.body?.description || req.body?.summary || ''),
          objectives: Array.isArray(req.body?.objectives) ? req.body.objectives.map(String) : [],
          methodology: String(req.body?.methodology || ''),
          computationalMethods: String(req.body?.computationalMethods || ''),
          softwareStack: Array.isArray(req.body?.softwareStack)
            ? req.body.softwareStack.map(String)
            : [],
          collaborators: Array.isArray(req.body?.collaborators) ? req.body.collaborators : [],
          coverImage: String(req.body?.coverImage || ''),
          model3dUrl: String(req.body?.model3dUrl || ''),
          scenePreset: String(req.body?.scenePreset || 'molecular'),
          projectStatus: String(req.body?.projectStatus || 'active'),
          startDate: String(req.body?.startDate || new Date().getFullYear()),
          endDate: String(req.body?.endDate || 'Present'),
          featured: Boolean(req.body?.featured),
          publishStatus: String(req.body?.publishStatus || 'published'),
        })
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'research.create',
        resourceType: 'research_project',
        resourceId: created.id,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('Create research failed:', err);
      res.status(500).json({ error: 'Unable to create research project.' });
    }
  }
);

adminRouter.delete(
  '/research/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(researchProjects).where(eq(researchProjects.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete research failed:', err);
      res.status(500).json({ error: 'Unable to delete research project.' });
    }
  }
);

adminRouter.get('/portfolio', async (_req, res) => {
  try {
    const rows = await db.select().from(portfolioProjects).orderBy(desc(portfolioProjects.id));
    res.json(rows);
  } catch (err) {
    console.error('List portfolio failed:', err);
    res.status(500).json({ error: 'Unable to load portfolio projects.' });
  }
});

// ============================================================================
// EDITORIAL: ARTICLES, BLOG, IDEAS, KNOWLEDGE REPOSITORY & PRIVATE NOTES
// ============================================================================

adminRouter.get('/articles', async (_req, res) => {
  try {
    const rows = await db.select().from(articles).orderBy(desc(articles.updatedAt), desc(articles.id));
    res.json(rows);
  } catch (err) {
    console.error('List articles failed:', err);
    res.status(500).json({ error: 'Unable to load editorial entries.' });
  }
});

adminRouter.post(
  '/articles',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Article title is required.' });
        return;
      }

      const baseSlug = sanitizeSlug(req.body?.slug || title);
      const existing = await db.select({ id: articles.id }).from(articles).where(eq(articles.slug, baseSlug));
      const slug = existing.length > 0 ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
      const status = String(req.body?.status || 'draft');
      const visibility = req.body?.visibility === 'private' ? 'private' : 'public';

      const [created] = await db
        .insert(articles)
        .values({
          slug,
          title,
          contentType: String(req.body?.contentType || 'scientific_article'),
          excerpt: String(req.body?.excerpt || ''),
          body: String(req.body?.body || ''),
          category: String(req.body?.category || 'General'),
          tags: Array.isArray(req.body?.tags) ? req.body.tags.map(String) : [],
          featuredImage: String(req.body?.featuredImage || ''),
          referencesList: Array.isArray(req.body?.referencesList)
            ? req.body.referencesList.map(String)
            : [],
          visibility,
          status,
          seoTitle: String(req.body?.seoTitle || title),
          seoDescription: String(req.body?.seoDescription || req.body?.excerpt || ''),
          publishedAt: status === 'published' ? new Date() : null,
        })
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'article.create',
        resourceType: 'article',
        resourceId: created.id,
        metadata: { visibility, status },
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('Create article failed:', err);
      res.status(500).json({ error: 'Unable to save editorial entry.' });
    }
  }
);

adminRouter.delete(
  '/articles/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(articles).where(eq(articles.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete article failed:', err);
      res.status(500).json({ error: 'Unable to delete entry.' });
    }
  }
);

// ============================================================================
// ACADEMIC TIMELINE & EDUCATION
// ============================================================================

adminRouter.get('/timeline', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(timelineRecords)
      .orderBy(asc(timelineRecords.sortOrder), desc(timelineRecords.id));
    res.json(rows);
  } catch (err) {
    console.error('List timeline failed:', err);
    res.status(500).json({ error: 'Unable to load timeline records.' });
  }
});

adminRouter.post(
  '/timeline',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Timeline title is required.' });
        return;
      }

      const [created] = await db
        .insert(timelineRecords)
        .values({
          recordType: String(req.body?.recordType || 'milestone'),
          title,
          organization: String(req.body?.organization || ''),
          location: String(req.body?.location || ''),
          startDate: String(req.body?.startDate || ''),
          endDate: String(req.body?.endDate || 'Present'),
          isCurrent: String(req.body?.endDate || '').toLowerCase() === 'present',
          description: String(req.body?.description || ''),
          highlights: Array.isArray(req.body?.highlights) ? req.body.highlights.map(String) : [],
          isPublic: req.body?.isPublic !== false,
        })
        .returning();

      res.status(201).json(created);
    } catch (err) {
      console.error('Create timeline record failed:', err);
      res.status(500).json({ error: 'Unable to add timeline record.' });
    }
  }
);

adminRouter.delete(
  '/timeline/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(timelineRecords).where(eq(timelineRecords.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete timeline record failed:', err);
      res.status(500).json({ error: 'Unable to delete timeline record.' });
    }
  }
);

// ============================================================================
// MEDIA LIBRARY
// ============================================================================

adminRouter.get('/media', async (_req, res) => {
  try {
    const [folders, assets] = await Promise.all([
      db.select().from(mediaFolders).orderBy(asc(mediaFolders.name)),
      db.select().from(mediaAssets).orderBy(desc(mediaAssets.createdAt)),
    ]);
    const usedBytes = assets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0);
    const lightweightAssets = assets.map((a) => ({
      ...a,
      url: a.url.startsWith('data:')
        ? `/api/public/media/${a.id}?v=${a.createdAt ? new Date(a.createdAt).getTime() : 1}`
        : a.url,
    }));
    res.json({
      folders,
      assets: lightweightAssets,
      usedBytes,
      quotaBytes: MEDIA_QUOTA_BYTES,
    });
  } catch (err) {
    console.error('List media failed:', err);
    res.status(500).json({ error: 'Unable to load media library.' });
  }
});

adminRouter.post(
  '/media/folders',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'Folder name is required.' });
        return;
      }
      const [created] = await db
        .insert(mediaFolders)
        .values({ name, parentId: req.body?.parentId ? Number(req.body.parentId) : null })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('Create media folder failed:', err);
      res.status(500).json({ error: 'Unable to create media folder.' });
    }
  }
);

adminRouter.post(
  '/media/upload',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const filename = String(req.body?.filename || '').trim();
      const mimeType = String(req.body?.mimeType || 'application/octet-stream');
      const sizeBytes = Number(req.body?.sizeBytes || 0);
      const dataUrl = String(req.body?.dataUrl || '');

      const existingAssets = await db
        .select({ sizeBytes: mediaAssets.sizeBytes, sha256Hash: mediaAssets.sha256Hash })
        .from(mediaAssets);
      const currentUsedBytes = existingAssets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0);

      const validation = validateMediaUpload({ filename, mimeType, sizeBytes, currentUsedBytes });
      if (!validation.ok) {
        res.status(400).json({ error: validation.reason });
        return;
      }

      const sha256Hash = crypto.createHash('sha256').update(dataUrl).digest('hex');
      const duplicateDetected = existingAssets.some((a) => a.sha256Hash === sha256Hash);

      const [created] = await db
        .insert(mediaAssets)
        .values({
          folderId: req.body?.folderId ? Number(req.body.folderId) : null,
          filename,
          originalName: filename,
          mimeType,
          sizeBytes,
          url: dataUrl,
          altText: String(req.body?.altText || filename),
          caption: String(req.body?.caption || ''),
          sha256Hash,
          assetRole: 'general',
        })
        .returning();

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'media.upload',
        resourceType: 'media_asset',
        resourceId: created.id,
        metadata: { filename, sizeBytes },
      });

      res.status(201).json({ ...created, duplicateDetected });
    } catch (err) {
      console.error('Media upload failed:', err);
      res.status(500).json({ error: 'Unable to upload media asset.' });
    }
  }
);

adminRouter.patch(
  '/media/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
      if (!asset) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }

      const assetRole = String(req.body?.assetRole || asset.assetRole);
      const [updated] = await db
        .update(mediaAssets)
        .set({
          assetRole,
          altText: typeof req.body?.altText === 'string' ? req.body.altText : asset.altText,
        })
        .where(eq(mediaAssets.id, id))
        .returning();

      // Sync special site identity roles automatically
      if (['profile', 'logo', 'favicon', 'model3d'].includes(assetRole)) {
        const settingKey = assetRole === 'profile' ? 'profile' : assetRole === 'model3d' ? 'hero3d' : 'identity';
        const fieldName =
          assetRole === 'profile'
            ? 'portraitUrl'
            : assetRole === 'logo'
              ? 'logoUrl'
              : assetRole === 'favicon'
                ? 'faviconUrl'
                : 'customModelUrl';

        const [row] = await db
          .select()
          .from(siteSettings)
          .where(eq(siteSettings.key, settingKey))
          .limit(1);
        const version = asset.createdAt ? new Date(asset.createdAt).getTime() : Date.now();
        const lightweightUrl = asset.url.startsWith('data:')
          ? `/api/public/media/${asset.id}?v=${version}`
          : asset.url;
        const merged = { ...(row?.value || {}), [fieldName]: lightweightUrl };
        await db
          .insert(siteSettings)
          .values({ key: settingKey, value: merged, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: siteSettings.key,
            set: { value: merged, updatedAt: new Date() },
          });
      }

      const version = updated.createdAt ? new Date(updated.createdAt).getTime() : 1;
      res.json({
        ...updated,
        url: updated.url.startsWith('data:')
          ? `/api/public/media/${updated.id}?v=${version}`
          : updated.url,
      });
    } catch (err) {
      console.error('Update media role failed:', err);
      res.status(500).json({ error: 'Unable to update media asset.' });
    }
  }
);

adminRouter.delete(
  '/media/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete media asset failed:', err);
      res.status(500).json({ error: 'Unable to delete media asset.' });
    }
  }
);

// ============================================================================
// CALENDAR, NOTIFICATIONS & CONTACT INBOX
// ============================================================================

adminRouter.get('/calendar', async (_req, res) => {
  try {
    const rows = await db.select().from(calendarEvents).orderBy(asc(calendarEvents.startDate));
    res.json(rows);
  } catch (err) {
    console.error('List calendar failed:', err);
    res.status(500).json({ error: 'Unable to load calendar events.' });
  }
});

adminRouter.post(
  '/calendar',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Event title is required.' });
        return;
      }
      const startDate = String(req.body?.startDate || new Date().toISOString());
      const [created] = await db
        .insert(calendarEvents)
        .values({
          title,
          description: String(req.body?.description || ''),
          startDate,
          endDate: String(req.body?.endDate || startDate),
          location: String(req.body?.location || ''),
          category: String(req.body?.category || 'seminar'),
          visibility: req.body?.visibility === 'private' ? 'private' : 'public',
          externalUrl: String(req.body?.externalUrl || ''),
        })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('Create calendar event failed:', err);
      res.status(500).json({ error: 'Unable to add calendar event.' });
    }
  }
);

adminRouter.delete(
  '/calendar/:id',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(calendarEvents).where(eq(calendarEvents.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete calendar event failed:', err);
      res.status(500).json({ error: 'Unable to delete calendar event.' });
    }
  }
);

adminRouter.post('/notifications/mark-all-read', async (_req, res) => {
  try {
    await db.update(notifications).set({ isRead: true });
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark notifications read failed:', err);
    res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

adminRouter.get('/inbox', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(contactMessages)
      .orderBy(desc(contactMessages.createdAt));
    res.json(rows);
  } catch (err) {
    console.error('List inbox failed:', err);
    res.status(500).json({ error: 'Unable to load contact inbox.' });
  }
});

adminRouter.patch('/inbox/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(contactMessages)
      .where(eq(contactMessages.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    const adminReply =
      typeof req.body?.adminReply === 'string' ? req.body.adminReply.trim() : existing.adminReply;
    const status =
      typeof req.body?.status === 'string'
        ? req.body.status
        : req.body?.adminReply
          ? 'replied'
          : existing.status;

    const [updated] = await db
      .update(contactMessages)
      .set({
        status,
        adminReply,
        repliedAt: req.body?.adminReply ? new Date() : existing.repliedAt,
      })
      .where(eq(contactMessages.id, id))
      .returning();

    res.json(updated);
  } catch (err) {
    console.error('Update inbox message failed:', err);
    res.status(500).json({ error: 'Unable to update message.' });
  }
});

adminRouter.delete(
  '/inbox/:id',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(contactMessages).where(eq(contactMessages.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete inbox message failed:', err);
      res.status(500).json({ error: 'Unable to delete message.' });
    }
  }
);

// ============================================================================
// NAVIGATION, SOCIAL PROFILES, THEMES & SITE SETTINGS
// ============================================================================

adminRouter.get('/navigation', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(navigationItems)
      .orderBy(asc(navigationItems.location), asc(navigationItems.sortOrder), asc(navigationItems.id));
    res.json(rows);
  } catch (err) {
    console.error('List navigation failed:', err);
    res.status(500).json({ error: 'Unable to load navigation items.' });
  }
});

adminRouter.post(
  '/navigation',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const label = String(req.body?.label || '').trim();
      const url = String(req.body?.url || '/').trim();
      if (!label) {
        res.status(400).json({ error: 'Menu label is required.' });
        return;
      }
      const [created] = await db
        .insert(navigationItems)
        .values({
          label,
          slug: sanitizeSlug(req.body?.slug || label),
          url,
          parentId: req.body?.parentId ? Number(req.body.parentId) : null,
          location: String(req.body?.location || 'header'),
          sortOrder: Number(req.body?.sortOrder ?? 10),
          isVisible: req.body?.isVisible !== false,
          openInNewTab: Boolean(req.body?.openInNewTab),
        })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('Create navigation item failed:', err);
      res.status(500).json({ error: 'Unable to add navigation item.' });
    }
  }
);

adminRouter.patch(
  '/navigation/:id',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db
        .select()
        .from(navigationItems)
        .where(eq(navigationItems.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Navigation item not found.' });
        return;
      }
      const [updated] = await db
        .update(navigationItems)
        .set({
          label: typeof req.body?.label === 'string' ? req.body.label : existing.label,
          url: typeof req.body?.url === 'string' ? req.body.url : existing.url,
          sortOrder: typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : existing.sortOrder,
          isVisible: typeof req.body?.isVisible === 'boolean' ? req.body.isVisible : existing.isVisible,
        })
        .where(eq(navigationItems.id, id))
        .returning();
      res.json(updated);
    } catch (err) {
      console.error('Update navigation item failed:', err);
      res.status(500).json({ error: 'Unable to update navigation item.' });
    }
  }
);

adminRouter.delete(
  '/navigation/:id',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(navigationItems).where(eq(navigationItems.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete navigation item failed:', err);
      res.status(500).json({ error: 'Unable to delete navigation item.' });
    }
  }
);

adminRouter.get('/socials', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(socialAccounts)
      .orderBy(asc(socialAccounts.sortOrder), asc(socialAccounts.id));
    res.json(rows);
  } catch (err) {
    console.error('List socials failed:', err);
    res.status(500).json({ error: 'Unable to load academic profiles.' });
  }
});

adminRouter.post(
  '/socials',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const platform = String(req.body?.platform || 'Website').trim();
      const url = String(req.body?.url || '').trim();
      if (!url) {
        res.status(400).json({ error: 'Profile URL is required.' });
        return;
      }
      const [created] = await db
        .insert(socialAccounts)
        .values({
          platform,
          label: String(req.body?.label || platform).trim(),
          url,
          icon: String(req.body?.icon || 'globe'),
          sortOrder: Number(req.body?.sortOrder ?? 10),
          isVisible: true,
        })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('Create social failed:', err);
      res.status(500).json({ error: 'Unable to save profile link.' });
    }
  }
);

adminRouter.delete(
  '/socials/:id',
  requireRole(['super_admin', 'editor']),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(socialAccounts).where(eq(socialAccounts.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete social failed:', err);
      res.status(500).json({ error: 'Unable to delete profile link.' });
    }
  }
);

adminRouter.get('/themes', async (_req, res) => {
  try {
    const rows = await db.select().from(themes).orderBy(asc(themes.id));
    res.json(rows);
  } catch (err) {
    console.error('List themes failed:', err);
    res.status(500).json({ error: 'Unable to load themes.' });
  }
});

adminRouter.post(
  '/themes',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name || !req.body?.config) {
        res.status(400).json({ error: 'Theme name and config are required.' });
        return;
      }
      const activate = Boolean(req.body?.activate);
      if (activate) {
        await db.update(themes).set({ isActive: false });
      }
      const [created] = await db
        .insert(themes)
        .values({
          name,
          isActive: activate,
          config: req.body.config as ThemeConfig,
        })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('Create theme failed:', err);
      res.status(500).json({ error: 'Unable to create theme preset.' });
    }
  }
);

adminRouter.put(
  '/themes/:id',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const activate = Boolean(req.body?.activate);
      if (activate) {
        await db.update(themes).set({ isActive: false }).where(ne(themes.id, id));
      }
      const [updated] = await db
        .update(themes)
        .set({
          config: req.body?.config as ThemeConfig,
          isActive: activate || undefined,
          updatedAt: new Date(),
        })
        .where(eq(themes.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Theme not found.' });
        return;
      }
      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'theme.update',
        resourceType: 'theme',
        resourceId: id,
      });
      res.json(updated);
    } catch (err) {
      console.error('Update theme failed:', err);
      res.status(500).json({ error: 'Unable to update theme.' });
    }
  }
);

adminRouter.get('/settings', async (_req, res) => {
  try {
    const rows = await db.select().from(siteSettings);
    const settings: Record<string, Record<string, unknown>> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }

    res.json({
      settings,
      integrations: {
        postgresConnected: true,
        firebaseAuthConfigured: isFirebaseAdminConfigured,
        geminiConfigured: isGeminiConfigured(),
        smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
      },
    });
  } catch (err) {
    console.error('Load settings failed:', err);
    res.status(500).json({ error: 'Unable to load site settings.' });
  }
});

adminRouter.put(
  '/settings/:key',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const key = String(req.params.key || '').trim();
      if (!['profile', 'identity', 'hero3d'].includes(key)) {
        res.status(400).json({ error: 'Invalid settings namespace.' });
        return;
      }
      const value = (req.body?.value || {}) as Record<string, unknown>;
      await db
        .insert(siteSettings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value, updatedAt: new Date() },
        });

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: `settings.update.${key}`,
        resourceType: 'site_settings',
        resourceId: key,
      });

      res.json({ ok: true, key, value });
    } catch (err) {
      console.error('Save settings failed:', err);
      res.status(500).json({ error: 'Unable to save settings.' });
    }
  }
);

// ============================================================================
// AI ASSISTANT (STRICT HUMAN-IN-THE-LOOP APPROVAL QUEUE)
// ============================================================================

adminRouter.get('/ai/config', async (_req, res) => {
  try {
    const [configs, proposals] = await Promise.all([
      db.select().from(aiConfigurations).limit(1),
      db.select().from(aiActionProposals).orderBy(desc(aiActionProposals.createdAt)).limit(30),
    ]);
    res.json({
      config: configs[0] || null,
      proposals,
      geminiAvailable: isGeminiConfigured(),
      allowedTasks: ALLOWED_AI_TASKS,
    });
  } catch (err) {
    console.error('Load AI config failed:', err);
    res.status(500).json({ error: 'Unable to load AI assistant configuration.' });
  }
});

adminRouter.put(
  '/ai/config',
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const [existing] = await db.select().from(aiConfigurations).limit(1);
      const modelName = String(req.body?.modelName || 'gemini-4-hydrogen');
      const dailyLimit = Math.min(500, Math.max(1, Number(req.body?.dailyLimit || 100)));

      if (existing) {
        const [updated] = await db
          .update(aiConfigurations)
          .set({ modelName, dailyLimit, updatedAt: new Date() })
          .where(eq(aiConfigurations.id, existing.id))
          .returning();
        res.json(updated);
      } else {
        const [created] = await db
          .insert(aiConfigurations)
          .values({ modelName, dailyLimit })
          .returning();
        res.status(201).json(created);
      }
    } catch (err) {
      console.error('Update AI config failed:', err);
      res.status(500).json({ error: 'Unable to update AI configuration.' });
    }
  }
);

adminRouter.post(
  '/ai/propose',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const taskType = String(req.body?.taskType || '');
      const prompt = String(req.body?.prompt || '').trim();
      const context = String(req.body?.context || '').trim();

      if (!isAllowedAiTask(taskType)) {
        res.status(403).json({
          error: 'Requested AI action is disallowed by human-in-the-loop governance policy.',
        });
        return;
      }
      if (!prompt) {
        res.status(400).json({ error: 'Prompt instructions are required.' });
        return;
      }

      const [cfg] = await db.select().from(aiConfigurations).limit(1);
      if (cfg && cfg.usageToday >= cfg.dailyLimit) {
        res.status(429).json({ error: 'Daily AI proposal quota reached.' });
        return;
      }

      const proposalOutput = await generateAcademicProposal({
        taskType,
        prompt,
        context,
        modelName: cfg?.modelName || 'gemini-4-hydrogen',
      });

      const [created] = await db
        .insert(aiActionProposals)
        .values({
          actorId: req.adminUser!.id,
          taskType,
          promptSummary: prompt.slice(0, 240),
          proposedContent: proposalOutput as unknown as Record<string, unknown>,
          targetResourceType: 'article_draft',
          status: 'pending_approval',
        })
        .returning();

      if (cfg) {
        await db
          .update(aiConfigurations)
          .set({ usageToday: cfg.usageToday + 1, updatedAt: new Date() })
          .where(eq(aiConfigurations.id, cfg.id));
      }

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'ai.proposal.create',
        resourceType: 'ai_action_proposal',
        resourceId: created.id,
        scope: 'ai',
        metadata: { taskType },
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('AI proposal generation failed:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to generate AI proposal.',
      });
    }
  }
);

adminRouter.post(
  '/ai/proposals/:id/review',
  requireRole(['super_admin', 'editor']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
      const saveAsDraftArticle = Boolean(req.body?.saveAsDraftArticle);

      const [proposal] = await db
        .select()
        .from(aiActionProposals)
        .where(eq(aiActionProposals.id, id))
        .limit(1);
      if (!proposal) {
        res.status(404).json({ error: 'Proposal not found.' });
        return;
      }

      const [updated] = await db
        .update(aiActionProposals)
        .set({ status: decision, reviewedAt: new Date() })
        .where(eq(aiActionProposals.id, id))
        .returning();

      let createdArticleId: number | null = null;
      if (decision === 'approved' && saveAsDraftArticle) {
        const content = proposal.proposedContent as {
          title?: string;
          summary?: string;
          body?: string;
          seoTitle?: string;
          seoDescription?: string;
          suggestedTags?: string[];
        };
        const title = content.title || proposal.promptSummary;
        const slug = `${sanitizeSlug(title)}-${Date.now().toString(36).slice(-4)}`;
        const [draft] = await db
          .insert(articles)
          .values({
            slug,
            title,
            contentType: 'scientific_article',
            excerpt: content.summary || '',
            body: content.body || '',
            category: 'AI Assisted Draft',
            tags: Array.isArray(content.suggestedTags) ? content.suggestedTags : [],
            visibility: 'public',
            status: 'draft', // Strictly draft — never auto-published
            seoTitle: content.seoTitle || title,
            seoDescription: content.seoDescription || content.summary || '',
          })
          .returning();
        createdArticleId = draft.id;
      }

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: `ai.proposal.${decision}`,
        resourceType: 'ai_action_proposal',
        resourceId: id,
        scope: 'ai',
        metadata: { saveAsDraftArticle, createdArticleId },
      });

      res.json({ proposal: updated, createdArticleId });
    } catch (err) {
      console.error('Review AI proposal failed:', err);
      res.status(500).json({ error: 'Unable to review proposal.' });
    }
  }
);

// ============================================================================
// SECURITY CENTER, RBAC, PASSKEYS, SESSIONS & AUDIT LOGS
// ============================================================================

adminRouter.get('/security', async (_req, res) => {
  try {
    const [usersList, sessionsList, logs] = await Promise.all([
      db
        .select({
          id: adminUsers.id,
          uid: adminUsers.uid,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          mfaEnabled: adminUsers.mfaEnabled,
          passkeyCredentials: adminUsers.passkeyCredentials,
          isActive: adminUsers.isActive,
          lastLoginAt: adminUsers.lastLoginAt,
        })
        .from(adminUsers)
        .orderBy(asc(adminUsers.id)),
      db
        .select({
          id: sessions.id,
          userId: sessions.userId,
          ipAddress: sessions.ipAddress,
          userAgent: sessions.userAgent,
          expiresAt: sessions.expiresAt,
          revokedAt: sessions.revokedAt,
          createdAt: sessions.createdAt,
        })
        .from(sessions)
        .orderBy(desc(sessions.createdAt))
        .limit(40),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100),
    ]);

    res.json({ users: usersList, sessions: sessionsList, auditLogs: logs });
  } catch (err) {
    console.error('Load security center failed:', err);
    res.status(500).json({ error: 'Unable to load security overview.' });
  }
});

adminRouter.patch(
  '/users/:id/role',
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const role = String(req.body?.role || '');
      if (!['super_admin', 'editor', 'reviewer'].includes(role)) {
        res.status(400).json({ error: 'Invalid role.' });
        return;
      }
      if (id === req.adminUser!.id && role !== 'super_admin') {
        res.status(400).json({ error: 'You cannot demote your own super_admin account.' });
        return;
      }

      const [updated] = await db
        .update(adminUsers)
        .set({ role })
        .where(eq(adminUsers.id, id))
        .returning({
          id: adminUsers.id,
          email: adminUsers.email,
          role: adminUsers.role,
        });

      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'rbac.role_change',
        resourceType: 'admin_user',
        resourceId: id,
        scope: 'security',
        metadata: { role },
      });

      res.json(updated);
    } catch (err) {
      console.error('Update user role failed:', err);
      res.status(500).json({ error: 'Unable to update user role.' });
    }
  }
);

adminRouter.post('/security/passkey', async (req: AuthRequest, res) => {
  try {
    const label = String(req.body?.label || '').trim();
    if (!label) {
      res.status(400).json({ error: 'Device label is required.' });
      return;
    }

    const [user] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, req.adminUser!.id))
      .limit(1);
    if (!user) {
      res.status(404).json({ error: 'Admin user not found.' });
      return;
    }

    const nextCred = {
      id: `pk_${crypto.randomBytes(8).toString('hex')}`,
      label,
      createdAt: new Date().toISOString(),
      publicKeyHint: crypto.randomBytes(6).toString('hex'),
    };
    const nextList = [...(user.passkeyCredentials || []), nextCred];

    await db
      .update(adminUsers)
      .set({ passkeyCredentials: nextList, mfaEnabled: true })
      .where(eq(adminUsers.id, user.id));

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'security.passkey.register',
      resourceType: 'admin_user',
      resourceId: user.id,
      scope: 'security',
      metadata: { label },
    });

    res.status(201).json(nextCred);
  } catch (err) {
    console.error('Register passkey failed:', err);
    res.status(500).json({ error: 'Unable to register passkey.' });
  }
});

adminRouter.delete(
  '/security/sessions/:id',
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, id));
      await recordAuditLog({
        req,
        actor: req.adminUser,
        action: 'security.session.revoke',
        resourceType: 'session',
        resourceId: id,
        scope: 'security',
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Revoke session failed:', err);
      res.status(500).json({ error: 'Unable to revoke session.' });
    }
  }
);

// Dataset sync status & portable JSON backup from live PostgreSQL
adminRouter.get('/dataset/status', async (_req: AuthRequest, res) => {
  try {
    const [
      allPages,
      allPubs,
      allResearch,
      allPortfolio,
      allArticles,
      allTimeline,
      allCalendar,
      allMedia,
      allThemes,
      allSettings,
      allNav,
      allSocials,
    ] = await Promise.all([
      db.select({ id: pages.id, status: pages.status, updatedAt: pages.updatedAt }).from(pages),
      db.select({ id: publications.id }).from(publications),
      db.select({ id: researchProjects.id }).from(researchProjects),
      db.select({ id: portfolioProjects.id }).from(portfolioProjects),
      db.select({ id: articles.id }).from(articles),
      db.select({ id: timelineRecords.id }).from(timelineRecords),
      db.select({ id: calendarEvents.id }).from(calendarEvents),
      db.select({ id: mediaAssets.id, sizeBytes: mediaAssets.sizeBytes }).from(mediaAssets),
      db.select({ id: themes.id, name: themes.name, isActive: themes.isActive, config: themes.config, updatedAt: themes.updatedAt }).from(themes).orderBy(asc(themes.id)),
      db.select({ key: siteSettings.key, updatedAt: siteSettings.updatedAt }).from(siteSettings),
      db.select({ id: navigationItems.id }).from(navigationItems),
      db.select({ id: socialAccounts.id }).from(socialAccounts),
    ]);
    const activeTheme = allThemes.find((t) => t.isActive) || allThemes[0] || null;
    res.json({
      databaseEngine: 'PostgreSQL (Cloud SQL)',
      syncedAt: new Date().toISOString(),
      activeTheme: activeTheme
        ? {
            id: activeTheme.id,
            name: activeTheme.name,
            accentColor: activeTheme.config.accentColor,
            backgroundDark: activeTheme.config.backgroundDark,
            updatedAt: activeTheme.updatedAt,
          }
        : null,
      counts: {
        pages: allPages.length,
        publishedPages: allPages.filter((p) => p.status === 'published').length,
        publications: allPubs.length,
        researchProjects: allResearch.length,
        portfolioProjects: allPortfolio.length,
        articles: allArticles.length,
        timelineRecords: allTimeline.length,
        calendarEvents: allCalendar.length,
        mediaAssets: allMedia.length,
        navigationItems: allNav.length,
        socialAccounts: allSocials.length,
        themes: allThemes.length,
        siteSettings: allSettings.length,
      },
      mediaBytes: allMedia.reduce((sum, a) => sum + (a.sizeBytes || 0), 0),
    });
  } catch (err) {
    console.error('Dataset status failed:', err);
    res.status(500).json({ error: 'Unable to load dataset status.' });
  }
});

adminRouter.get('/dataset/export', requireRole(['super_admin']), async (_req: AuthRequest, res) => {
  try {
    const [
      allPages,
      allPubs,
      allResearch,
      allPortfolio,
      allArticles,
      allTimeline,
      allCalendar,
      allThemes,
      allSettings,
      allNav,
      allSocials,
      allMedia,
    ] = await Promise.all([
      db.select().from(pages).orderBy(asc(pages.id)),
      db.select().from(publications).orderBy(asc(publications.id)),
      db.select().from(researchProjects).orderBy(asc(researchProjects.id)),
      db.select().from(portfolioProjects).orderBy(asc(portfolioProjects.id)),
      db.select().from(articles).orderBy(asc(articles.id)),
      db.select().from(timelineRecords).orderBy(asc(timelineRecords.id)),
      db.select().from(calendarEvents).orderBy(asc(calendarEvents.id)),
      db.select().from(themes).orderBy(asc(themes.id)),
      db.select().from(siteSettings).orderBy(asc(siteSettings.key)),
      db.select().from(navigationItems).orderBy(asc(navigationItems.sortOrder), asc(navigationItems.id)),
      db.select().from(socialAccounts).orderBy(asc(socialAccounts.sortOrder), asc(socialAccounts.id)),
      db
        .select({
          id: mediaAssets.id,
          filename: mediaAssets.filename,
          mimeType: mediaAssets.mimeType,
          sizeBytes: mediaAssets.sizeBytes,
          assetRole: mediaAssets.assetRole,
          altText: mediaAssets.altText,
          caption: mediaAssets.caption,
          url: mediaAssets.url,
          createdAt: mediaAssets.createdAt,
        })
        .from(mediaAssets)
        .orderBy(asc(mediaAssets.id)),
    ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      source: 'meVikash PostgreSQL (Cloud SQL)',
      themes: allThemes,
      siteSettings: allSettings.filter((s) => ['profile', 'identity', 'hero3d', 'storage'].includes(s.key)),
      navigationItems: allNav,
      socialAccounts: allSocials,
      pages: allPages,
      publications: allPubs,
      researchProjects: allResearch,
      portfolioProjects: allPortfolio,
      articles: allArticles,
      timelineRecords: allTimeline,
      calendarEvents: allCalendar,
      mediaAssets: allMedia.map((a) => ({
        ...a,
        url: a.url.startsWith('data:')
          ? `/api/public/media/${a.id}?v=${a.createdAt ? new Date(a.createdAt).getTime() : 1}`
          : a.url,
      })),
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mevikash-dataset-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(exportPayload, null, 2));
  } catch (err) {
    console.error('Dataset export failed:', err);
    res.status(500).json({ error: 'Unable to export dataset.' });
  }
});

