import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { articles, pages } from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { stripTrailingSlashes } from './src/lib/domain.ts';
import { adminRouter, authRouter } from './src/server/adminRoutes.ts';
import { injectThemeIntoHtml } from './src/server/publicCache.ts';
import { publicRouter } from './src/server/publicRoutes.ts';
import { vaultRouter } from './src/server/vaultRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';

function getCliArg(names: string[]): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    for (const name of names) {
      if (arg === name && args[i + 1]) return args[i + 1];
      if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
    }
  }
  return undefined;
}

const cliPort = Number(getCliArg(['--port', '-p']));
const cliHost = getCliArg(['--host', '-H']);
const envPort = Number(process.env.PORT);
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : isProduction && Number.isFinite(envPort) && envPort > 0
    ? envPort
    : Number.isFinite(envPort) && envPort > 0 && envPort !== 8080
    ? envPort
    : 3000;
const HOST = cliHost || '0.0.0.0';

const SAFE_HOST_PATTERN = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

function resolveSafeBaseUrl(req?: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    return stripTrailingSlashes(configured);
  }
  if (!req) return '';
  const rawHost = (req.get('host') || '').trim();
  const safeHost = SAFE_HOST_PATTERN.test(rawHost) ? rawHost : 'localhost:3000';
  const safeProtocol = req.protocol === 'https' ? 'https' : 'http';
  return stripTrailingSlashes(`${safeProtocol}://${safeHost}`);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const metaRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

const spaRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (preserving iframe embedding compatibility for preview environments)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Dynamic robots.txt — explicitly disallows private admin, vault, and API routes
  app.get('/robots.txt', metaRateLimiter, (_req, res) => {
    const baseUrl = resolveSafeBaseUrl();
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /private-vault',
      'Disallow: /api/',
      baseUrl ? `Sitemap: ${baseUrl}/sitemap.xml` : '',
    ].filter(Boolean);
    res.type('text/plain').send(lines.join('\n'));
  });

  // Dynamic XML Sitemap — lists ONLY published, indexable public pages and public articles
  app.get('/sitemap.xml', metaRateLimiter, async (req, res) => {
    try {
      await ensureDatabaseSeeded();
      const baseUrl = resolveSafeBaseUrl(req);

      const [pubPages, pubArticles] = await Promise.all([
        db
          .select({ slug: pages.slug, updatedAt: pages.updatedAt })
          .from(pages)
          .where(and(eq(pages.status, 'published'), eq(pages.isIndexable, true))),
        db
          .select({ slug: articles.slug, updatedAt: articles.updatedAt })
          .from(articles)
          .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public'))),
      ]);

      const urls: string[] = [];
      for (const p of pubPages) {
        const loc = escapeXml(
          p.slug === 'home' ? `${baseUrl}/` : `${baseUrl}/${encodeURIComponent(p.slug)}`
        );
        const lastmod = p.updatedAt ? new Date(p.updatedAt).toISOString().split('T')[0] : '';
        urls.push(
          `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`
        );
      }
      for (const a of pubArticles) {
        const loc = escapeXml(`${baseUrl}/articles/${encodeURIComponent(a.slug)}`);
        const lastmod = a.updatedAt ? new Date(a.updatedAt).toISOString().split('T')[0] : '';
        urls.push(
          `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`
        );
      }

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls,
        '</urlset>',
      ].join('\n');

      res.type('application/xml').send(xml);
    } catch (err) {
      console.error('Sitemap generation failed:', err);
      res.status(500).type('text/plain').send('Sitemap unavailable');
    }
  });

  // Mount cleanly isolated API boundaries
  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/vault', vaultRouter);

  // Explicit 404 for unknown API paths so they never fall through to SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Ensure unexpected API errors always return structured JSON rather than HTML
  app.use(
    '/api',
    (
      err: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled API error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
    }
  );

  const httpServer = http.createServer(app);

  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : undefined,
      },
      appType: 'custom',
    });
    viteServer = vite;
    app.use(vite.middlewares);

    app.use('*', spaRateLimiter, async (req, res, next) => {
      const accept = String(req.headers.accept || '');
      if (req.method !== 'GET' || (!accept.includes('text/html') && req.path !== '/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let template = await fs.promises.readFile(indexPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        template = await injectThemeIntoHtml(template);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(template);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexFile = path.join(distDir, 'index.html');
    const cachedIndexTemplate = fs.existsSync(indexFile)
      ? fs.readFileSync(indexFile, 'utf-8')
      : '';
    app.use(express.static(distDir, { index: false, maxAge: '7d' }));
    app.get('*', spaRateLimiter, async (_req, res) => {
      if (cachedIndexTemplate) {
        const html = await injectThemeIntoHtml(cachedIndexTemplate);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(html);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.on('error', (err) => {
    console.error(`Server failed to bind ${HOST}:${PORT}:`, err);
    process.exit(1);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`meVikash server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (viteServer) {
        void viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
