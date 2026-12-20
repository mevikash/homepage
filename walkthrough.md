# Security Summary

**Reviewed Files**: 6 (`server.ts`, `src/middleware/auth.ts`, `src/lib/domain.ts`, `src/server/adminRoutes.ts`, `src/server/vaultRoutes.ts`, `src/server/publicRoutes.ts`)
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Slow Regex on Host Header | `server.ts` | 58 | Trailing slashes were stripped from the request host URL using a backtracking regular expression. | High | Fixed | Replaced the regex with a linear-time slash trimmer, validated the host header against a strict allowlist, and XML-escaped sitemap URLs. |
| Slow Regex on BibTeX Input | `src/lib/domain.ts` | 140 | Splitting BibTeX author lists and extracting fields relied on regular expressions that could backtrack on large crafted inputs. | High | Fixed | Replaced regex parsing with linear-time character scanners (`parseBibtexFields`, `splitBibtexAuthors`, `extractBibtexEntryType`) and capped input size. |
| Missing Rate Limiting on SPA Fallback | `server.ts` | 130 | The fallback route serving `index.html` from disk had no rate-limiting middleware. | High | Fixed | Added `express-rate-limit` middleware to the SPA fallback, `/robots.txt`, and `/sitemap.xml` routes. |
| Missing Rate Limiting on Private Vault | `src/server/vaultRoutes.ts` | 16 | Vault routes ran authentication and database queries without rate limiting. | High | Fixed | Added `express-rate-limit` middleware directly ahead of authentication on the vault router. |
| Missing Rate Limiting on Passcode Sign-In | `src/server/adminRoutes.ts` | 187 | Passcode sign-in used a custom in-memory counter rather than standard Express rate-limiting middleware. | High | Fixed | Replaced the custom limiter with `express-rate-limit` directly on `/login-passcode` and `/bootstrap-passcode`. |
| Missing Rate Limiting on Auth Check | `src/server/adminRoutes.ts` | 259 | The `/api/auth/me` verification endpoint had no rate limiter. | High | Fixed | Added `express-rate-limit` middleware to `/api/auth/me` and `/api/auth/status`. |
| Missing Rate Limiting on Logout | `src/server/adminRoutes.ts` | 263 | The `/api/auth/logout` endpoint performed session lookup and revocation without rate limiting. | High | Fixed | Added `express-rate-limit` middleware to `/api/auth/logout`. |
| Missing Rate Limiting on Admin API | `src/server/adminRoutes.ts` | 288 | Protected `/api/admin/*` routes ran auth and database queries without a rate limiter. | High | Fixed | Added `express-rate-limit` middleware ahead of `requireAdmin` on `adminRouter`. |
| Fast Hash Used on Submitted Passcode | `src/middleware/auth.ts` | 48 | Submitted administrator passcodes were hashed with SHA-256 before constant-time comparison. | High | Fixed | Switched to `crypto.scryptSync` with a random salt and explicit cost parameters (`N=16384, r=8, p=1`). |
| Fast Hash Used on Configured Passcode | `src/middleware/auth.ts` | 49 | The configured `ADMIN_PASSCODE` was hashed with SHA-256 before comparison. | High | Fixed | Switched to `crypto.scryptSync` with the same salt and cost parameters, compared via `crypto.timingSafeEqual`. |
| Incomplete Tag Stripping | `src/server/adminRoutes.ts` | 904 | Crossref abstract XML tags were stripped with a single-pass regex that nested tags like `<scr<script>ipt>` could reconstruct. | High | Fixed | Replaced regex stripping with linear-time `stripMarkupTags`, which tracks tag depth and guarantees no `<` or `>` characters remain. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/middleware/auth.ts`, `src/lib/gemini.ts` | Administrator passcodes, database credentials, and Gemini API keys stay exclusively in server-side environment variables and are never sent to the browser. |
| Database Queries | `src/server/adminRoutes.ts`, `src/server/publicRoutes.ts`, `src/server/vaultRoutes.ts` | All PostgreSQL queries use parameterized Drizzle ORM bindings with validated inputs. |
| Rich Content & HTML Rendering | `src/components/RichContent.tsx` | All rendered Markdown/LaTeX and custom HTML blocks pass through `DOMPurify.sanitize` with script and event-handler tags/attributes blocked. |
| Access Control & Token Handling | `src/middleware/auth.ts`, `src/contexts/AuthContext.tsx` | Every `/api/admin/*` and `/api/vault/*` route verifies a server-issued session or Firebase ID token and role; client tokens stay in React memory rather than `localStorage`. |

## PoC Verification

### Incomplete Markup Tag Stripping in Crossref DOI Lookup

#### Summary
| Field | Value |
|---|---|
| Issue Type | Incomplete Multi-Character Sanitization |
| Impact | High |
| Affected File | `src/server/adminRoutes.ts:904` & `src/lib/domain.ts:118` |
| Test Scenario | Nested markup string `<scr<script>ipt>alert(1)</script><img src=x onerror=alert(1)>` passed to `stripMarkupTags()` |

#### How It Was Fixed
Replaced single-pass `.replace(/<[^>]+>/g, '')` with `stripMarkupTags()`, a linear character scanner that tracks nested angle-bracket depth and discards any `<` or `>` characters so no tag can be reconstructed.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Abstract string arrives from Crossref response in `POST /api/admin/publications/doi-lookup` | Input enters `stripMarkupTags(m.abstract \|\| '')` |
| 2 | Scanner increments/decrements `tagDepth` on `<` and `>` and drops all characters inside or matching angle brackets | Nested `<scr<script>ipt>` and `<img ...>` are stripped completely |
| 3 | Output whitespace is normalized via `collapseWhitespace` | **Handled Safely** — verified by unit test asserting zero `<` or `>` characters remain |

#### Conclusion
**Fix Verified** - No nested or malformed angle-bracket sequence can reconstruct an HTML or XML tag in the returned abstract text.

### Fast Password Hash on Environment Passcode Verification

#### Summary
| Field | Value |
|---|---|
| Issue Type | Insufficient Password Hashing Effort |
| Impact | High |
| Affected File | `src/middleware/auth.ts:45` |
| Test Scenario | `verifyEnvPasscode('test-admin-passcode-99')` vs `verifyEnvPasscode('wrong-passcode')` |

#### How It Was Fixed
Replaced `crypto.createHash('sha256')` with `crypto.scryptSync` using a per-process random 16-byte salt and `{ N: 16384, r: 8, p: 1 }`, comparing the 64-byte derived keys with `crypto.timingSafeEqual`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Submitted passcode reaches `POST /api/auth/login-passcode` behind `authRateLimit` | Request passes rate limiter and calls `verifyEnvPasscode(passcode)` |
| 2 | Both candidate and `ADMIN_PASSCODE` are derived via `crypto.scryptSync` | Memory-hard key derivation executed for both inputs |
| 3 | Keys compared with `crypto.timingSafeEqual` | **Handled Safely** — matching passcode returns `true`, wrong passcode returns `false` |

#### Conclusion
**Fix Verified** - Administrator passcode comparison uses a memory-hard KDF (`scrypt`) and constant-time comparison behind rate limiting.

### Polynomial Regular Expressions on Untrusted Strings

#### Summary
| Field | Value |
|---|---|
| Issue Type | Regular Expression Denial of Service (Slow Backtracking) |
| Impact | High |
| Affected File | `server.ts:58` & `src/lib/domain.ts:140` |
| Test Scenario | `'/'.repeat(40_000) + 'a'` passed to `stripTrailingSlashes()` and `30,000` leading spaces in a BibTeX `author` field passed to `parseBibtexEntry()` |

#### How It Was Fixed
Replaced `.replace(/\/+$/, '')` with linear-time `stripTrailingSlashes()`, validated the request `Host` header against a strict allowlist, and replaced regex-based BibTeX field/author splitting with bounded linear-time character scanners.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Oversized slash or whitespace stress input enters `stripTrailingSlashes()` or `parseBibtexEntry()` | Input length is bounded (`50_000` chars for BibTeX) and scanned linearly |
| 2 | Single-pass character loops process each character once without backtracking | Completes in milliseconds (`< 500ms` asserted in unit tests) |
| 3 | Final result returned cleanly | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither `/sitemap.xml` nor BibTeX import can be stalled by backtracking regular expressions.

### Missing Rate Limiting on Authentication, Admin, Vault, and SPA Routes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Rate Limiting |
| Impact | High |
| Affected File | `server.ts`, `src/server/adminRoutes.ts`, `src/server/vaultRoutes.ts`, `src/server/publicRoutes.ts` |
| Test Scenario | Requests sent to `/api/auth/status`, `/api/auth/login-passcode`, `/api/auth/me`, `/api/admin/overview`, `/api/vault/folders`, and `/sitemap.xml` |

#### How It Was Fixed
Installed `express-rate-limit` and attached route-specific limiters directly ahead of authentication, database queries, and file serving across all API routers and server fallback routes.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `/api/auth/*`, `/api/admin/*`, `/api/vault/*`, `/api/public/*`, `/sitemap.xml`, or SPA catch-all | Enters `express-rate-limit` middleware before `requireAdmin`, DB queries, or `res.sendFile` |
| 2 | Middleware tracks per-IP request window and emits standard `RateLimit` headers | Excessive requests are rejected with HTTP `429` JSON `{ error: ... }` |
| 3 | Normal requests proceed to route handler | **Handled Safely** |

#### Conclusion
**Fix Verified** - All authentication, administrative, private vault, public API, and file-serving endpoints enforce explicit rate limits.
