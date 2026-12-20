# Aetheris Academic HQ

A complete **Personal Academic Digital Headquarters** featuring a customizable public scientific website, a private administrative CMS with a 3-pane Visual Drag-and-Drop Page Builder, PostgreSQL persistence, interactive Three.js 3D scientific visualizations, a human-in-the-loop Gemini AI assistant, and a zero-knowledge client-side AES-256-GCM Encrypted Private Vault.

## Core Capabilities

- **Public Academic Website (`/`)**:
  - 19 starter customizable academic pages (Home, About, Education, Academic Career, Research, Research Projects, Publications, Portfolio, Software & Computational Projects, Articles, Blog, Research Ideas, Knowledge Repository, News & Announcements, Academic Timeline, Resources, Resume/CV, Calendar, Contact).
  - Interactive Three.js scientific 3D hero & model presets (`molecular`, `lattice`, `orbital`) plus custom `.glb`/`.gltf` model URL support and reduced-motion accessibility fallback.
  - Publications directory with live search, BibTeX export, and APA / IEEE / Chicago citations.
  - Markdown + KaTeX LaTeX article reader, academic calendar views, light/dark themes, dynamic SEO (`sitemap.xml`, `robots.txt`, OpenGraph, JSON-LD, dynamic favicon), and validated contact form.

- **Private Administrative Platform (`/admin`)**:
  - Server-verified Firebase Google Sign-In + scrypt Admin Passcode authentication, RBAC (`super_admin`, `editor`, `reviewer`), passkey registration, active session revocation, and audit logging.
  - **3-Pane Visual Page Builder** (`@dnd-kit`) with 23 modular blocks, live responsive preview (Desktop/Tablet/Mobile), undo/redo, copy/paste, reusable templates, separate draft vs. published schemas, revision diffing & rollback, scheduled publishing, and explicit transactional publishing.
  - Publication Manager (manual CRUD, BibTeX import/export, SSRF-safe Crossref DOI lookup), Research & Portfolio manager, Editorial platform (public/private visibility + live LaTeX preview), Media Library (quotas, MIME validation, SHA-256 duplicate detection, profile/logo/favicon role assignment), Navigation & Socials, Theme Designer, Identity/SEO/3D Hero settings, Calendar, and Contact Inbox.
  - **AI Academic Assistant** powered by server-side Gemini (`@google/genai`) with strict human-in-the-loop approval (AI can never auto-publish, email, delete, or alter security).

- **Zero-Knowledge Encrypted Private Vault (`/private-vault`)**:
  - Client-side Web Crypto API (`PBKDF2-SHA256` 310,000 iterations + `AES-256-GCM`) for encrypted folders, private research notes, and binary documents.
  - Passphrases never leave the browser; includes client-side search, SHA-256 integrity checks, 15-minute inactivity auto-lock, recovery key generator, and ciphertext-only backup export.

## Quick Commands

```bash
npm install
npx tsx --test src/lib/domain.test.ts   # Run domain & cryptography unit tests
npm run lint                            # TypeScript typecheck
npm run build                           # Build client assets
npm run dev                             # Run Express + Vite dev server on port 3000
```

## Additional Documentation

- [Security Architecture & Threat Model](docs/SECURITY_THREAT_MODEL.md)
- [Deployment, Migrations & Backups](docs/DEPLOYMENT_AND_BACKUP.md)
