# Security Architecture & Threat Model — Aetheris Academic HQ

> **Honest Security Disclaimer**: No web application or cryptographic architecture can be guaranteed "100% unbreakable." Security depends on host integrity, browser trustworthiness, strong passphrases, timely dependency patching, and proper operational hygiene. This document details the defense-in-depth controls implemented in Aetheris Academic HQ and their explicit boundaries.

## 1. Boundary Isolation

The platform separates three distinct trust domains:

1. **Public Academic Website (`/` and `/api/public/*`)**:
   - Serves only explicitly `published` pages (`published_sections`) and `visibility = 'public'` articles/events.
   - Drafts (`draft_sections`), private notes, inbox messages, audit logs, AI proposals, and encrypted vault envelopes are never queried or serialized on public endpoints.
   - Public pages emit `sitemap.xml` and `robots.txt` excluding `/admin`, `/private-vault`, and `/api/`.

2. **Private Administrative Platform (`/admin` and `/api/admin/*`)**:
   - Every route requires server-side authentication via `requireAdmin` (verifying either a Firebase ID token via `firebase-admin` or a server-issued HMAC-SHA256 + PostgreSQL-backed session token).
   - Role-Based Access Control (`requireRole(['super_admin', 'editor', 'reviewer'])`) enforces least-privilege permissions per operation.
   - Bearer tokens are held exclusively in browser memory (`useRef`), never persisted in `localStorage` or `sessionStorage`.
   - All admin/vault HTML routes inject `<meta name="robots" content="noindex, nofollow">` and HTTP `X-Robots-Tag` / `Cache-Control: no-store` headers on API responses.

3. **Zero-Knowledge Encrypted Private Vault (`/private-vault` and `/api/vault/*`)**:
   - Strictly restricted server-side to `super_admin` (`requireAdmin, requireRole(['super_admin'])`) and row-level filtered by `owner_id = req.admin.id`.
   - **Client-Side Cryptography (`src/lib/vaultCrypto.ts`)**:
     - Key derivation: `PBKDF2-SHA256` with **310,000 iterations** and a fresh 16-byte random salt per vault object.
     - Authenticated encryption: `AES-256-GCM` with distinct 12-byte IVs derived per field (title, metadata, binary/text payload) so IVs are never reused under the same key.
     - Integrity verification: `SHA-256` checksum computed on plaintext before encryption and re-verified client-side upon decryption.
   - **Zero-Knowledge Property**: The passphrase and derived `CryptoKey` exist only in browser memory and are automatically wiped on inactivity timeout (15 minutes) or explicit **Lock Vault**. The PostgreSQL database and `/api/vault/backup` store and export ciphertext envelopes exclusively.

## 2. Cryptographic Recovery Limitations

- Because the server never receives your vault passphrase or encryption keys, **a forgotten passphrase cannot be reset or recovered by the backend or database administrator**.
- Users should record their passphrase and offline recovery key in an offline password manager or hardware backup.

## 3. OWASP Mitigations

- **SQL Injection**: All PostgreSQL queries use Drizzle ORM parameterized queries.
- **XSS / Unsafe HTML**: Rich content renders Markdown + KaTeX math; optional custom HTML blocks are sanitized with `DOMPurify` with `FORBID_TAGS: ['script', 'iframe', 'object', 'embed']`. All user-supplied URLs pass `isSafeUrl()` blocking `javascript:` and unsafe protocols.
- **SSRF Protection**: Crossref DOI metadata lookup validates input against a strict DOI regex (`^10\.\d{4,9}/...`) and connects exclusively to the hard-coded `https://api.crossref.org/works/` allowlist with an 8-second abort timeout.
- **Rate Limiting & Abuse Protection**: Sliding-window rate limiters protect `/api/public/contact` and `/api/auth/*`. Contact forms include an anti-spam honeypot and Zod payload validation.
- **AI Safety Guardrails**: Gemini API calls execute strictly on the server (`/api/admin/ai/propose`), keeping `GEMINI_API_KEY` out of the browser bundle. AI output is saved only to `ai_action_proposals` with `status = 'pending_approval'`. AI cannot publish pages, send emails, delete records, or modify security/RBAC settings.
- **Audit Logging**: Logins, failed logins, role changes, passkey enrollments, session revocations, publishing transactions, AI approvals, and vault access are recorded in `audit_logs`.
