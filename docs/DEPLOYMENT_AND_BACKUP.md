# Deployment, Migrations, and Automated Backups

## 1. Environment Variables

Configure the following variables in your hosting environment (or AI Studio Settings > Secrets — never commit secrets to git):

| Variable | Required | Purpose |
| --- | --- | --- |
| `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` | Yes | PostgreSQL application connection parameters |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Migrations only | PostgreSQL admin credentials used by Drizzle Kit |
| `GEMINI_API_KEY` | Optional (AI) | Server-side Gemini API key for the Admin AI Assistant |
| `ADMIN_PASSCODE` | Optional | Fixed server-verified admin passcode (if omitted, first-run bootstrap claim is enabled) |
| `SESSION_SECRET` | Recommended (Prod) | 32+ byte random secret for signing server admin session tokens |
| `APP_URL` | Recommended | Public base URL for `sitemap.xml`, `robots.txt`, and canonical tags |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_NOTIFY_EMAIL` | Optional | Optional outbound email notifications for visitor inquiries |

## 2. Database Schema & Migrations

Schema definitions live in `src/db/schema.ts` and Drizzle configuration in `src/db/drizzle.config.ts`.

```bash
# Push schema changes to PostgreSQL
npx drizzle-kit push --config=src/db/drizzle.config.ts

# Generate versioned SQL migrations for CI/CD staging/production pipelines
npx drizzle-kit generate --config=src/db/drizzle.config.ts
```

## 3. Running Locally or via Docker

```bash
# Development server (Express API + Vite middleware on port 3000)
npm install
npm run dev

# Production build & start
npm run build
npm start

# Docker Compose (App + PostgreSQL 16)
docker compose up -d --build
```

## 4. GitHub Pages

The GitHub Pages workflow publishes the Vite client at `https://mevikash.github.io/homepage/`.
GitHub Pages cannot run the Express API or PostgreSQL database required by the public CMS,
admin dashboard, and private vault. Those features need a separately hosted backend; deploying
the static client alone does not provide API-backed site content or admin functionality.

## 5. Automated PostgreSQL Backups & Point-in-Time Recovery

For self-hosted PostgreSQL or Cloud SQL:
1. Enable automated daily snapshots and Point-in-Time Recovery (PITR) on your Cloud SQL instance.
2. For scheduled logical backups via cron or GitHub Actions:

```bash
pg_dump -h "$SQL_HOST" -U "$SQL_USER" -d "$SQL_DB_NAME" -Fc -f "backup_$(date +%F).dump"
```

3. For the **Private Encrypted Vault**, you can also download a portable zero-knowledge JSON archive (`GET /api/vault/backup` or the **Encrypted Backup** button in `/private-vault`) containing only AES-256-GCM ciphertext envelopes.

## 6. CI/CD Staging & Production Pipeline Checklist

1. Run unit tests: `npx tsx --test src/lib/domain.test.ts`
2. Run typecheck & lint: `npm run lint`
3. Run production bundle build: `npm run build`
4. Apply Drizzle schema migrations against staging, verify smoke tests, then promote to production.
