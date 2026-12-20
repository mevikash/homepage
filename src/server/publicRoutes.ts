import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { and, asc, desc, eq, ilike, lte, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  articles,
  contactMessages,
  notifications,
  pages,
  publications,
  researchProjects,
  siteSettings,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { getClientIp } from '../middleware/auth.ts';
import {
  decodeDataUrl,
  getCachedBootstrap,
  getCachedCollection,
  getCachedMediaBinary,
  getCachedPage,
  shouldRunScheduledPromotion,
} from './publicCache.ts';

export const publicRouter = express.Router();

const publicApiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});

publicRouter.use(publicApiRateLimit);

const contactRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many contact submissions from this IP. Please try again in 15 minutes.' },
});

async function promoteScheduledContent(force = false): Promise<void> {
  if (!force && !shouldRunScheduledPromotion()) return;
  const now = new Date();
  const duePages = await db
    .select({ id: pages.id, draftSections: pages.draftSections })
    .from(pages)
    .where(and(eq(pages.status, 'scheduled'), lte(pages.scheduledPublishAt, now)));

  for (const p of duePages) {
    await db
      .update(pages)
      .set({
        status: 'published',
        publishedSections: p.draftSections,
        publishedAt: now,
        scheduledPublishAt: null,
        updatedAt: now,
      })
      .where(eq(pages.id, p.id));
  }

  const dueArticles = await db
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.status, 'scheduled'), lte(articles.scheduledPublishAt, now)));

  for (const a of dueArticles) {
    await db
      .update(articles)
      .set({
        status: 'published',
        publishedAt: now,
        scheduledPublishAt: null,
        updatedAt: now,
      })
      .where(eq(articles.id, a.id));
  }
}

function sendCachedJson(
  req: express.Request,
  res: express.Response,
  payload: unknown,
  etag: string
): void {
  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
  if (etag) {
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
  }
  res.json(payload);
}

// Binary media endpoint so uploaded assets stream directly with immutable caching instead of bloating JSON payloads
publicRouter.get('/media/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid media ID.' });
      return;
    }
    const entry = await getCachedMediaBinary(id);
    if (!entry) {
      res.status(404).send('Media not found');
      return;
    }
    if ('redirectUrl' in entry) {
      res.redirect(302, entry.redirectUrl);
      return;
    }
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', entry.etag);
    if (req.headers['if-none-match'] === entry.etag) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Length', String(entry.buffer.length));
    res.send(entry.buffer);
  } catch (err) {
    console.error('Serve public media failed:', err);
    res.status(500).send('Unable to serve media');
  }
});

// Fallback endpoint for any legacy inline data: URI stored inside site_settings
publicRouter.get('/setting-media/:key/:field', async (req, res) => {
  try {
    const key = String(req.params.key || '');
    const field = String(req.params.field || '');
    const allowed: Record<string, string[]> = {
      profile: ['portraitUrl'],
      identity: ['logoUrl', 'faviconUrl'],
      hero3d: ['customModelUrl'],
    };
    if (!allowed[key]?.includes(field)) {
      res.status(404).send('Not found');
      return;
    }
    const [row] = await db
      .select({ value: siteSettings.value })
      .from(siteSettings)
      .where(eq(siteSettings.key, key))
      .limit(1);
    const raw = row?.value?.[field];
    if (typeof raw !== 'string') {
      res.status(404).send('Not found');
      return;
    }
    if (!raw.startsWith('data:')) {
      res.redirect(302, raw);
      return;
    }
    const decoded = decodeDataUrl(raw);
    if (!decoded) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', decoded.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(decoded.buffer);
  } catch (err) {
    console.error('Serve setting media failed:', err);
    res.status(500).send('Unable to serve media');
  }
});

// Single-roundtrip page + collections + bootstrap bundle for blazing-fast initial load
publicRouter.get('/bundle/:slug', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    await promoteScheduledContent();
    const slug = String(req.params.slug || 'home').trim().toLowerCase();

    const [bootstrapRes, pageRes, pubsRes, researchRes, articlesRes, timelineRes, calendarRes] =
      await Promise.all([
        getCachedBootstrap(),
        getCachedPage(slug),
        getCachedCollection('publications'),
        getCachedCollection('research'),
        getCachedCollection('articles'),
        getCachedCollection('timeline'),
        getCachedCollection('calendar'),
      ]);

    const combinedEtag = `"b-${bootstrapRes.etag.replace(/"/g, '')}-${(pageRes.etag || '404').replace(/"/g, '')}"`;
    sendCachedJson(
      req,
      res,
      {
        bootstrap: bootstrapRes.data,
        page: pageRes.data,
        collections: {
          publications: pubsRes.data,
          research: researchRes.data,
          articles: articlesRes.data,
          timeline: timelineRes.data,
          calendar: calendarRes.data,
        },
      },
      combinedEtag
    );
  } catch (err) {
    console.error('Public bundle failed:', err);
    res.status(500).json({ error: 'Unable to load website bundle.' });
  }
});

publicRouter.get('/bootstrap', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    await promoteScheduledContent();
    const { data, etag } = await getCachedBootstrap();
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Public bootstrap failed:', err);
    res.status(500).json({ error: 'Unable to load website configuration.' });
  }
});

publicRouter.get('/pages/:slug', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    await promoteScheduledContent();
    const slug = String(req.params.slug || 'home').trim().toLowerCase();
    const { data, etag } = await getCachedPage(slug);
    if (!data) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public page failed:', err);
    res.status(500).json({ error: 'Unable to load page.' });
  }
});

publicRouter.get('/publications', async (req, res) => {
  try {
    const { data, etag } = await getCachedCollection('publications');
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public publications failed:', err);
    res.status(500).json({ error: 'Unable to load publications.' });
  }
});

publicRouter.get('/research', async (req, res) => {
  try {
    const { data, etag } = await getCachedCollection('research');
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public research failed:', err);
    res.status(500).json({ error: 'Unable to load research projects.' });
  }
});

publicRouter.get('/portfolio', async (req, res) => {
  try {
    const { data, etag } = await getCachedCollection('portfolio');
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public portfolio failed:', err);
    res.status(500).json({ error: 'Unable to load portfolio projects.' });
  }
});

publicRouter.get('/articles', async (req, res) => {
  try {
    await promoteScheduledContent();
    const { data, etag } = await getCachedCollection('articles');
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public articles failed:', err);
    res.status(500).json({ error: 'Unable to load articles.' });
  }
});

publicRouter.get('/articles/:slug', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    await promoteScheduledContent();
    const slug = String(req.params.slug || '').trim().toLowerCase();

    const [art] = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        contentType: articles.contentType,
        excerpt: articles.excerpt,
        body: articles.body,
        category: articles.category,
        tags: articles.tags,
        featuredImage: articles.featuredImage,
        referencesList: articles.referencesList,
        seoTitle: articles.seoTitle,
        seoDescription: articles.seoDescription,
        publishedAt: articles.publishedAt,
      })
      .from(articles)
      .where(
        and(
          eq(articles.slug, slug),
          eq(articles.status, 'published'),
          eq(articles.visibility, 'public')
        )
      )
      .limit(1);

    if (!art) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }

    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json(art);
  } catch (err) {
    console.error('Fetch public article detail failed:', err);
    res.status(500).json({ error: 'Unable to load article.' });
  }
});

publicRouter.get('/timeline', async (req, res) => {
  try {
    const { data, etag } = await getCachedCollection('timeline');
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public timeline failed:', err);
    res.status(500).json({ error: 'Unable to load timeline.' });
  }
});

publicRouter.get('/calendar', async (req, res) => {
  try {
    const { data, etag } = await getCachedCollection('calendar');
    sendCachedJson(req, res, data, etag);
  } catch (err) {
    console.error('Fetch public calendar failed:', err);
    res.status(500).json({ error: 'Unable to load calendar events.' });
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please provide your name.').max(120),
  email: z.string().trim().email('Please provide a valid email address.').max(180),
  subject: z.string().trim().min(2, 'Please provide a subject.').max(200),
  category: z.string().trim().max(60).optional().default('general'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(5000),
  website: z.string().optional(), // Spam honeypot
});

publicRouter.post('/contact', contactRateLimit, async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please complete all required fields.',
      });
      return;
    }

    // Silently accept and discard honeypot bot submissions
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      res.status(200).json({ ok: true, message: 'Thank you. Your inquiry has been received.' });
      return;
    }

    const ipHash = crypto.createHash('sha256').update(getClientIp(req)).digest('hex').slice(0, 16);

    await db.insert(contactMessages).values({
      name: parsed.data.name,
      email: parsed.data.email,
      subject: parsed.data.subject,
      category: parsed.data.category,
      message: parsed.data.message,
      status: 'unread',
      ipHash,
    });

    await db.insert(notifications).values({
      type: 'contact',
      title: `New inquiry: ${parsed.data.subject}`,
      message: `From ${parsed.data.name} (${parsed.data.email}) — Category: ${parsed.data.category}`,
      severity: 'info',
      actionUrl: '/admin',
    });

    res.status(201).json({
      ok: true,
      message: 'Your message has been delivered to the administrative inbox.',
    });
  } catch (err) {
    console.error('Contact form submission failed:', err);
    res.status(500).json({ error: 'Unable to submit inquiry right now.' });
  }
});

publicRouter.get('/search', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      res.json({ pages: [], publications: [], research: [], articles: [] });
      return;
    }
    const pattern = `%${q}%`;

    const [foundPages, foundPubs, foundResearch, foundArticles] = await Promise.all([
      db
        .select({ slug: pages.slug, title: pages.title, description: pages.description })
        .from(pages)
        .where(
          and(
            eq(pages.status, 'published'),
            or(ilike(pages.title, pattern), ilike(pages.description, pattern))
          )
        )
        .limit(8),
      db
        .select({ id: publications.id, title: publications.title, journal: publications.journal, year: publications.year })
        .from(publications)
        .where(
          and(
            eq(publications.status, 'published'),
            or(ilike(publications.title, pattern), ilike(publications.journal, pattern))
          )
        )
        .limit(8),
      db
        .select({ id: researchProjects.id, slug: researchProjects.slug, title: researchProjects.title, summary: researchProjects.summary })
        .from(researchProjects)
        .where(
          and(
            eq(researchProjects.publishStatus, 'published'),
            or(ilike(researchProjects.title, pattern), ilike(researchProjects.summary, pattern))
          )
        )
        .limit(8),
      db
        .select({ id: articles.id, slug: articles.slug, title: articles.title, excerpt: articles.excerpt })
        .from(articles)
        .where(
          and(
            eq(articles.status, 'published'),
            eq(articles.visibility, 'public'),
            or(ilike(articles.title, pattern), ilike(articles.excerpt, pattern))
          )
        )
        .limit(8),
    ]);

    res.json({
      pages: foundPages,
      publications: foundPubs,
      research: foundResearch,
      articles: foundArticles,
    });
  } catch (err) {
    console.error('Public search failed:', err);
    res.status(500).json({ error: 'Search unavailable.' });
  }
});
