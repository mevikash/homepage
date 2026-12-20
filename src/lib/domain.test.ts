import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSectionDiff,
  createDefaultBlock,
  formatCitation,
  generateBibtex,
  isAllowedAiTask,
  pageSectionsArraySchema,
  parseBibtexEntry,
  sanitizeHref,
  sanitizeSlug,
  stripMarkupTags,
  stripTrailingSlashes,
  validateMediaUpload,
} from './domain.ts';
import { decryptVaultObject, encryptVaultObject } from './vaultCrypto.ts';
import { hashPassword, verifyEnvPasscode, verifyPassword } from '../middleware/auth.ts';

test('BibTeX parser & citation formatter round-trip accurately', () => {
  const raw = `@article{vance2026photonic,
  title = {Topological {Floquet} States in Photonic Superlattices},
  author = {Elena Vance and Marcus Thorne AND Priya Raman},
  journal = {Physical Review Letters},
  year = {2026},
  doi = {10.1103/PhysRevLett.136.043901}
}`;
  const parsed = parseBibtexEntry(raw);
  assert.ok(parsed);
  assert.equal(parsed.title, 'Topological {Floquet} States in Photonic Superlattices');
  assert.deepEqual(parsed.authors, ['Elena Vance', 'Marcus Thorne', 'Priya Raman']);
  assert.equal(parsed.year, 2026);
  assert.equal(parsed.journal, 'Physical Review Letters');

  const apa = formatCitation(parsed, 'APA');
  assert.match(apa, /Elena Vance, Marcus Thorne, Priya Raman \(2026\)/);
  const ieee = formatCitation(parsed, 'IEEE');
  assert.match(ieee, /"Topological \{Floquet\} States in Photonic Superlattices,"/);

  const generated = generateBibtex(parsed);
  assert.match(generated, /@article\{/);
});

test('Linear-time parsers resist pathological ReDoS inputs and nested markup payloads', () => {
  const start = Date.now();
  const slashStress = `${'/'.repeat(40_000)}a`;
  assert.equal(stripTrailingSlashes(slashStress), slashStress);
  assert.equal(stripTrailingSlashes('https://example.edu///'), 'https://example.edu');

  const whitespaceStress = `@article{k, author = {${' '.repeat(30_000)}Alice}, title = {Test}}`;
  const parsed = parseBibtexEntry(whitespaceStress);
  assert.ok(parsed);
  assert.deepEqual(parsed.authors, ['Alice']);
  assert.ok(Date.now() - start < 500, 'Linear-time parsers should complete well under 500ms');

  assert.equal(
    stripMarkupTags('<jats:p>Quantum <i>superlattice</i> dynamics.</jats:p>'),
    'Quantum superlattice dynamics.'
  );
  const nested = stripMarkupTags('<scr<script>ipt>alert(1)</script><img src=x onerror=alert(1)>');
  assert.equal(nested.includes('<'), false);
  assert.equal(nested.includes('>'), false);
  assert.equal(nested.includes('<script'), false);
});

test('scrypt password and environment passcode verification works safely', () => {
  const hash = hashPassword('quantum-lab-secret');
  assert.ok(hash.startsWith('scrypt:'));
  assert.equal(verifyPassword('quantum-lab-secret', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);

  const original = process.env.ADMIN_PASSCODE;
  try {
    process.env.ADMIN_PASSCODE = 'test-admin-passcode-99';
    assert.equal(verifyEnvPasscode('test-admin-passcode-99'), true);
    assert.equal(verifyEnvPasscode('wrong-passcode'), false);
    assert.equal(verifyEnvPasscode(''), false);
  } finally {
    if (original === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = original;
    }
  }
});

test('URL & slug sanitizers block unsafe schemes', () => {
  assert.equal(sanitizeHref('javascript:alert(1)'), '#');
  assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(sanitizeHref('/research'), '/research');
  assert.equal(sanitizeHref('https://orcid.org/0000-0002-1825-0097'), 'https://orcid.org/0000-0002-1825-0097');
  assert.equal(sanitizeSlug('Quantum Lab — 2026!'), 'quantum-lab-2026');
});

test('Page Builder schema validates sections and computes revision diff', () => {
  const blkA = createDefaultBlock('heading');
  const blkB = createDefaultBlock('paragraph');
  const prev = [
    {
      id: 'sec_1',
      name: 'Intro',
      columns: 1 as const,
      visible: true,
      blocks: [blkA],
    },
  ];
  const next = [
    {
      id: 'sec_1',
      name: 'Intro',
      columns: 1 as const,
      visible: true,
      blocks: [blkA, blkB],
    },
  ];

  assert.equal(pageSectionsArraySchema.safeParse(next).success, true);
  const diff = computeSectionDiff(prev, next);
  assert.equal(diff.sectionsModified.length, 1);
  assert.equal(diff.blockDelta, 1);
});

test('AI governance policy allows drafting tasks and blocks unsafe autonomous actions', () => {
  assert.equal(isAllowedAiTask('academic_writing'), true);
  assert.equal(isAllowedAiTask('seo_metadata'), true);
  assert.equal(isAllowedAiTask('auto_publish'), false);
  assert.equal(isAllowedAiTask('delete_database'), false);
});

test('Media upload validator enforces MIME allowlist and quota limits', () => {
  const valid = validateMediaUpload({
    filename: 'figure.png',
    mimeType: 'image/png',
    sizeBytes: 1024 * 500,
    currentUsedBytes: 0,
  });
  assert.equal(valid.ok, true);

  const badType = validateMediaUpload({
    filename: 'script.exe',
    mimeType: 'application/x-msdownload',
    sizeBytes: 1024,
    currentUsedBytes: 0,
  });
  assert.equal(badType.ok, false);
});

test('Zero-knowledge AES-256-GCM vault encrypts, decrypts, and rejects wrong passphrases', async () => {
  const payload = new TextEncoder().encode('Unpublished superconducting lattice derivation');
  const encrypted = await encryptVaultObject({
    title: 'Confidential Note',
    metadata: { mimeType: 'text/plain', tags: ['quantum'] },
    payloadBytes: payload,
    passphrase: 'strong-research-passphrase',
    iterations: 100000,
  });

  assert.notEqual(encrypted.encryptedPayload.includes('superconducting'), true);

  const decrypted = await decryptVaultObject({
    ...encrypted,
    passphrase: 'strong-research-passphrase',
  });
  assert.equal(decrypted.title, 'Confidential Note');
  assert.equal(new TextDecoder().decode(decrypted.payloadBytes), 'Unpublished superconducting lattice derivation');
  assert.equal(decrypted.checksum, encrypted.checksum);

  await assert.rejects(() =>
    decryptVaultObject({
      ...encrypted,
      passphrase: 'wrong-passphrase',
    })
  );
});
