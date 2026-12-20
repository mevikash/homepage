// Zero-Knowledge Client-Side Cryptography for the Private Encrypted Vault
// Uses Web Crypto API: PBKDF2-SHA256 key derivation + AES-256-GCM authenticated encryption.
// Encryption keys are derived exclusively in browser memory and NEVER transmitted to the backend.

export const DEFAULT_KDF_ITERATIONS = 310_000;

export interface EncryptedEnvelope {
  ciphertextBase64: string;
  ivBase64: string;
  saltBase64: string;
  kdfIterations: number;
  checksumHex: string;
}

export interface VaultItemMetadata {
  filename?: string;
  mimeType: string;
  tags: string[];
  notes?: string;
}

function getCryptoSubtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API (SubtleCrypto) is unavailable in this environment.');
  }
  return c.subtle;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRandomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

export function generateRecoveryKey(): string {
  const raw = generateRandomBytes(24);
  const hex = bytesToHex(raw).toUpperCase();
  return hex.match(/.{1,4}/g)?.join('-') ?? hex;
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const subtle = getCryptoSubtle();
  const digest = await subtle.digest('SHA-256', data as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export async function deriveAesKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array,
  iterations: number = DEFAULT_KDF_ITERATIONS
): Promise<CryptoKey> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error('Vault passphrase must be at least 8 characters.');
  }
  const subtle = getCryptoSubtle();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBytesWithPassphrase(
  plaintext: Uint8Array,
  passphrase: string,
  iterations: number = DEFAULT_KDF_ITERATIONS
): Promise<EncryptedEnvelope> {
  const subtle = getCryptoSubtle();
  const salt = generateRandomBytes(16);
  const iv = generateRandomBytes(12);
  const key = await deriveAesKeyFromPassphrase(passphrase, salt, iterations);

  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext as BufferSource
  );
  const checksumHex = await sha256Hex(plaintext);

  return {
    ciphertextBase64: bytesToBase64(new Uint8Array(cipherBuffer)),
    ivBase64: bytesToBase64(iv),
    saltBase64: bytesToBase64(salt),
    kdfIterations: iterations,
    checksumHex,
  };
}

export async function decryptBytesWithPassphrase(
  envelope: Pick<EncryptedEnvelope, 'ciphertextBase64' | 'ivBase64' | 'saltBase64' | 'kdfIterations'>,
  passphrase: string
): Promise<Uint8Array> {
  const subtle = getCryptoSubtle();
  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);
  const key = await deriveAesKeyFromPassphrase(passphrase, salt, envelope.kdfIterations);

  try {
    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new Uint8Array(plainBuffer);
  } catch {
    throw new Error('Decryption failed: invalid passphrase or ciphertext integrity check failed.');
  }
}

export async function encryptStringWithKey(
  text: string,
  key: CryptoKey,
  iv: Uint8Array
): Promise<string> {
  const subtle = getCryptoSubtle();
  const bytes = new TextEncoder().encode(text);
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    bytes as BufferSource
  );
  return bytesToBase64(new Uint8Array(encrypted));
}

export async function decryptStringWithKey(
  ciphertextBase64: string,
  key: CryptoKey,
  iv: Uint8Array
): Promise<string> {
  const subtle = getCryptoSubtle();
  const ciphertext = base64ToBytes(ciphertextBase64);
  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new TextDecoder().decode(decrypted);
}

function deriveDistinctIv(baseIv: Uint8Array, fieldIndex: number): Uint8Array {
  const copy = new Uint8Array(baseIv);
  copy[copy.length - 1] = (copy[copy.length - 1] ^ (fieldIndex & 0xff)) & 0xff;
  return copy;
}

export async function encryptVaultObject(params: {
  title: string;
  metadata: VaultItemMetadata;
  payloadBytes: Uint8Array;
  passphrase: string;
  iterations?: number;
}) {
  const iterations = params.iterations ?? DEFAULT_KDF_ITERATIONS;
  const salt = generateRandomBytes(16);
  const baseIv = generateRandomBytes(12);
  const key = await deriveAesKeyFromPassphrase(params.passphrase, salt, iterations);
  const subtle = getCryptoSubtle();

  const encryptedTitle = await encryptStringWithKey(
    params.title,
    key,
    deriveDistinctIv(baseIv, 1)
  );
  const encryptedMetadata = await encryptStringWithKey(
    JSON.stringify(params.metadata),
    key,
    deriveDistinctIv(baseIv, 2)
  );
  const payloadCipher = await subtle.encrypt(
    { name: 'AES-GCM', iv: deriveDistinctIv(baseIv, 3) as BufferSource },
    key,
    params.payloadBytes as BufferSource
  );
  const checksum = await sha256Hex(params.payloadBytes);

  return {
    encryptedTitle,
    encryptedMetadata,
    encryptedPayload: bytesToBase64(new Uint8Array(payloadCipher)),
    iv: bytesToBase64(baseIv),
    salt: bytesToBase64(salt),
    kdfIterations: iterations,
    sizeBytes: params.payloadBytes.byteLength,
    checksum,
  };
}

export async function decryptVaultObject(params: {
  encryptedTitle: string;
  encryptedMetadata: string;
  encryptedPayload: string;
  iv: string;
  salt: string;
  kdfIterations: number;
  passphrase: string;
}) {
  const salt = base64ToBytes(params.salt);
  const baseIv = base64ToBytes(params.iv);
  const key = await deriveAesKeyFromPassphrase(params.passphrase, salt, params.kdfIterations);
  const subtle = getCryptoSubtle();

  try {
    const title = await decryptStringWithKey(
      params.encryptedTitle,
      key,
      deriveDistinctIv(baseIv, 1)
    );
    const metaJson = await decryptStringWithKey(
      params.encryptedMetadata,
      key,
      deriveDistinctIv(baseIv, 2)
    );
    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: deriveDistinctIv(baseIv, 3) as BufferSource },
      key,
      base64ToBytes(params.encryptedPayload) as BufferSource
    );
    const payloadBytes = new Uint8Array(plainBuffer);
    const metadata = JSON.parse(metaJson) as VaultItemMetadata;
    const checksum = await sha256Hex(payloadBytes);

    return {
      title,
      metadata,
      payloadBytes,
      checksum,
    };
  } catch {
    throw new Error('Unable to decrypt vault item. Verify your vault passphrase.');
  }
}
