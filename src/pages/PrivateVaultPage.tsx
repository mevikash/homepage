import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileLock2,
  FileUp,
  FolderPlus,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useSite } from '../contexts/SiteContext.tsx';
import { AdminAuthGate } from '../components/admin/AdminAuthGate.tsx';
import {
  DEFAULT_KDF_ITERATIONS,
  decryptBytesWithPassphrase,
  decryptVaultObject,
  encryptBytesWithPassphrase,
  encryptVaultObject,
  generateRecoveryKey,
  type VaultItemMetadata,
} from '../lib/vaultCrypto.ts';

interface RawVaultFolder {
  id: number;
  encryptedName: string;
  iv: string;
  salt: string;
  parentId: number | null;
}

interface RawVaultObject {
  id: number;
  folderId: number | null;
  objectType: 'note' | 'document' | 'pdf' | 'image' | 'archive' | 'research';
  encryptedTitle: string;
  encryptedMetadata: string;
  encryptedPayload: string;
  iv: string;
  salt: string;
  kdfIterations: number;
  sizeBytes: number;
  checksum: string;
  updatedAt: string;
}

interface DecryptedFolder {
  id: number;
  name: string;
  locked?: boolean;
}

interface DecryptedVaultItem {
  id: number;
  folderId: number | null;
  objectType: RawVaultObject['objectType'];
  title: string;
  metadata: VaultItemMetadata;
  payloadBytes: Uint8Array;
  textContent: string | null;
  verifiedChecksum: boolean;
  sizeBytes: number;
  updatedAt: string;
  decryptionError?: boolean;
}

const INACTIVITY_LOCK_MS = 15 * 60 * 1000;

function PrivateVaultInner() {
  const { admin, apiFetch } = useAuth();
  const { applyDynamicSeo } = useSite();

  // Passphrase lives strictly in React component memory — NEVER sent to server or localStorage
  const [passphraseInput, setPassphraseInput] = useState('');
  const [activePassphrase, setActivePassphrase] = useState<string | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [folders, setFolders] = useState<DecryptedFolder[]>([]);
  const [items, setItems] = useState<DecryptedVaultItem[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<number | 'all'>('all');
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Create Note / Folder states
  const [newFolderName, setNewFolderName] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteTags, setNoteTags] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);

  const inactivityTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyDynamicSeo({
      title: 'Private Encrypted Vault',
      description: 'Client-side AES-256-GCM encrypted personal research archive.',
      noIndex: true,
    });
  }, [applyDynamicSeo]);

  const lockVault = useCallback(() => {
    setActivePassphrase(null);
    setPassphraseInput('');
    setFolders([]);
    setItems([]);
    setSelectedItemId(null);
    setRecoveryKey(null);
    setStatusMsg('Vault locked and all plaintext wiped from browser memory.');
  }, []);

  // Automatic inactivity lock (15 minutes)
  useEffect(() => {
    if (!activePassphrase) return;
    const resetTimer = () => {
      if (inactivityTimerRef.current) window.clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = window.setTimeout(lockVault, INACTIVITY_LOCK_MS);
    };
    resetTimer();
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    return () => {
      if (inactivityTimerRef.current) window.clearTimeout(inactivityTimerRef.current);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [activePassphrase, lockVault]);

  const loadAndDecryptVault = useCallback(
    async (passphrase: string) => {
      setBusy(true);
      setUnlockError(null);
      try {
        const [rawFolders, rawObjects] = await Promise.all([
          apiFetch<RawVaultFolder[]>('/api/vault/folders'),
          apiFetch<RawVaultObject[]>('/api/vault/objects'),
        ]);

        const decryptedFolders: DecryptedFolder[] = [];
        for (const f of rawFolders) {
          try {
            const plainBytes = await decryptBytesWithPassphrase(
              {
                ciphertextBase64: f.encryptedName,
                ivBase64: f.iv,
                saltBase64: f.salt,
                kdfIterations: DEFAULT_KDF_ITERATIONS,
              },
              passphrase
            );
            decryptedFolders.push({
              id: f.id,
              name: new TextDecoder().decode(plainBytes),
            });
          } catch {
            decryptedFolders.push({
              id: f.id,
              name: 'Encrypted Folder (Different Passphrase)',
              locked: true,
            });
          }
        }

        const decryptedItems: DecryptedVaultItem[] = [];
        let decryptFailures = 0;

        for (const obj of rawObjects) {
          try {
            const dec = await decryptVaultObject({
              encryptedTitle: obj.encryptedTitle,
              encryptedMetadata: obj.encryptedMetadata,
              encryptedPayload: obj.encryptedPayload,
              iv: obj.iv,
              salt: obj.salt,
              kdfIterations: obj.kdfIterations,
              passphrase,
            });
            const isText =
              dec.metadata.mimeType.startsWith('text/') ||
              dec.metadata.mimeType === 'application/json' ||
              obj.objectType === 'note';
            decryptedItems.push({
              id: obj.id,
              folderId: obj.folderId,
              objectType: obj.objectType,
              title: dec.title,
              metadata: dec.metadata,
              payloadBytes: dec.payloadBytes,
              textContent: isText ? new TextDecoder().decode(dec.payloadBytes) : null,
              verifiedChecksum: dec.checksum === obj.checksum,
              sizeBytes: obj.sizeBytes,
              updatedAt: obj.updatedAt,
            });
          } catch {
            decryptFailures += 1;
            decryptedItems.push({
              id: obj.id,
              folderId: obj.folderId,
              objectType: obj.objectType,
              title: 'Locked Ciphertext Item (Key Mismatch)',
              metadata: { mimeType: 'application/octet-stream', tags: [] },
              payloadBytes: new Uint8Array(),
              textContent: null,
              verifiedChecksum: false,
              sizeBytes: obj.sizeBytes,
              updatedAt: obj.updatedAt,
              decryptionError: true,
            });
          }
        }

        setFolders(decryptedFolders);
        setItems(decryptedItems);
        setActivePassphrase(passphrase);
        if (decryptFailures > 0 && rawObjects.length === decryptFailures) {
          setStatusMsg(
            'Unlocked session, but existing vault items were encrypted with a different passphrase and remain opaque.'
          );
        } else {
          setStatusMsg(null);
        }
      } catch (err) {
        setUnlockError(err instanceof Error ? err.message : 'Unable to unlock vault.');
      } finally {
        setBusy(false);
      }
    },
    [apiFetch]
  );

  const selectedItem = items.find((i) => i.id === selectedItemId) ?? null;

  useEffect(() => {
    if (!selectedItem || selectedItem.decryptionError || selectedItem.textContent !== null) {
      setPreviewObjectUrl(null);
      return;
    }
    const blob = new Blob([selectedItem.payloadBytes as BlobPart], {
      type: selectedItem.metadata.mimeType || 'application/octet-stream',
    });
    const url = URL.createObjectURL(blob);
    setPreviewObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedItem]);

  if (admin?.role !== 'super_admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B14] px-4">
        <div className="max-w-md rounded-xl border border-rose-300 dark:border-rose-900 bg-white dark:bg-[#0C1220] p-6 space-y-3 text-center">
          <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Super Admin Access Required</h1>
          <p className="text-sm text-slate-500">
            The Encrypted Private Vault is strictly isolated to the principal super_admin account.
          </p>
          <Link to="/admin" className="inline-block text-sm font-medium text-blue-600 hover:underline">
            Return to Admin Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passphraseInput.length < 8) {
      setUnlockError('Vault encryption passphrase must be at least 8 characters.');
      return;
    }
    await loadAndDecryptVault(passphraseInput);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePassphrase || !newFolderName.trim()) return;
    setBusy(true);
    try {
      const env = await encryptBytesWithPassphrase(
        new TextEncoder().encode(newFolderName.trim()),
        activePassphrase,
        DEFAULT_KDF_ITERATIONS
      );
      await apiFetch('/api/vault/folders', {
        method: 'POST',
        body: JSON.stringify({
          encryptedName: env.ciphertextBase64,
          iv: env.ivBase64,
          salt: env.saltBase64,
        }),
      });
      setNewFolderName('');
      await loadAndDecryptVault(activePassphrase);
      setStatusMsg('Encrypted folder created.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEncryptedNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePassphrase || !noteTitle.trim()) return;
    setBusy(true);
    try {
      const payloadBytes = new TextEncoder().encode(noteBody);
      const encrypted = await encryptVaultObject({
        title: noteTitle.trim(),
        metadata: {
          mimeType: 'text/plain',
          tags: noteTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        },
        payloadBytes,
        passphrase: activePassphrase,
      });

      const created = await apiFetch<{ id: number }>('/api/vault/objects', {
        method: 'POST',
        body: JSON.stringify({
          folderId: selectedFolderId === 'all' ? null : selectedFolderId,
          objectType: 'note',
          ...encrypted,
        }),
      });
      setNoteTitle('');
      setNoteTags('');
      setNoteBody('');
      await loadAndDecryptVault(activePassphrase);
      setSelectedItemId(created.id);
      setStatusMsg('Note encrypted locally with AES-256-GCM and stored as ciphertext.');
    } finally {
      setBusy(false);
    }
  };

  const handleEncryptFileUpload = async (file: File | null) => {
    if (!file || !activePassphrase) return;
    if (file.size > 8 * 1024 * 1024) {
      setStatusMsg('Vault file upload exceeds the 8 MB per-file ciphertext ceiling.');
      return;
    }
    setBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const payloadBytes = new Uint8Array(buffer);
      const objectType: RawVaultObject['objectType'] = file.type.startsWith('image/')
        ? 'image'
        : file.type === 'application/pdf'
        ? 'pdf'
        : 'document';

      const encrypted = await encryptVaultObject({
        title: file.name,
        metadata: {
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          tags: ['encrypted-file'],
        },
        payloadBytes,
        passphrase: activePassphrase,
      });

      const created = await apiFetch<{ id: number }>('/api/vault/objects', {
        method: 'POST',
        body: JSON.stringify({
          folderId: selectedFolderId === 'all' ? null : selectedFolderId,
          objectType,
          ...encrypted,
        }),
      });
      await loadAndDecryptVault(activePassphrase);
      setSelectedItemId(created.id);
      setStatusMsg(`Encrypted "${file.name}" client-side before upload.`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportEncryptedBackup = async () => {
    const backup = await apiFetch<Record<string, unknown>>('/api/vault/backup');
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aetheris-encrypted-vault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Exported zero-knowledge encrypted backup (ciphertext only).');
  };

  const filteredItems = items.filter((item) => {
    const matchesFolder = selectedFolderId === 'all' || item.folderId === selectedFolderId;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.textContent || '').toLowerCase().includes(q) ||
      item.metadata.tags.some((t) => t.toLowerCase().includes(q));
    return matchesFolder && matchesSearch;
  });

  // LOCKED STATE — ZERO-KNOWLEDGE PASSPHRASE GATE
  if (!activePassphrase) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg space-y-6">
          <div className="flex items-center justify-between text-sm">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-blue-600"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </Link>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              ZERO-KNOWLEDGE BOUNDARY
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-600 dark:text-emerald-400">
                <FileLock2 className="w-4 h-4" />
                <span>PBKDF2-SHA256 (310,000 ITER) · AES-256-GCM</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Unlock Private Encrypted Vault
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Your vault passphrase derives an AES-256-GCM key exclusively inside your browser&apos;s Web Crypto engine. The server never receives your passphrase or plaintext.
              </p>
            </div>

            {statusMsg && (
              <p className="text-xs px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {statusMsg}
              </p>
            )}
            {unlockError && (
              <p
                role="alert"
                className="text-xs px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
              >
                {unlockError}
              </p>
            )}

            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label
                  htmlFor="vault-passphrase"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Client-Side Vault Passphrase (min 8 characters)
                </label>
                <input
                  id="vault-passphrase"
                  type="password"
                  required
                  value={passphraseInput}
                  onChange={(e) => setPassphraseInput(e.target.value)}
                  placeholder="Enter your private encryption passphrase"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60"
              >
                <Unlock className="w-4 h-4" />
                <span>{busy ? 'Deriving Key & Decrypting...' : 'Unlock Vault Locally'}</span>
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 space-y-1.5 leading-relaxed">
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                Cryptographic Recovery &amp; Threat Model Notice
              </p>
              <p>
                Because encryption keys are never transmitted to or stored on the server, a lost passphrase cannot be reset or recovered by the server. Always keep an offline backup of your passphrase or recovery key.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // UNLOCKED WORKSPACE
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A0F1C] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/admin" className="text-xs text-slate-500 hover:text-blue-600 inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Admin</span>
          </Link>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="truncate">Private Encrypted Vault (AES-256-GCM)</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRecoveryKey(generateRecoveryKey())}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Recovery Key</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportEncryptedBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Encrypted Backup</span>
          </button>
          <button
            type="button"
            onClick={lockVault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Vault</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {statusMsg && (
          <p className="text-xs px-3.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
            {statusMsg}
          </p>
        )}

        {recoveryKey && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Generated 192-bit Offline Recovery Key (Store Offline — Never Sent to Server)
              </p>
              <code className="block text-xs font-mono text-amber-800 dark:text-amber-300 select-all">
                {recoveryKey}
              </code>
            </div>
            <button
              type="button"
              onClick={() => setRecoveryKey(null)}
              className="text-xs text-amber-700 dark:text-amber-300 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Folders & New Item Forms */}
          <div className="lg:col-span-4 space-y-5">
            {/* Folders */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                Encrypted Folders
              </h2>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedFolderId('all')}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium ${
                    selectedFolderId === 'all'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  All Encrypted Items ({items.length})
                </button>
                {folders.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(f.id)}
                      className={`flex-1 text-left px-3 py-1.5 rounded-lg text-xs font-medium truncate ${
                        selectedFolderId === f.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {f.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete folder ${f.name}`}
                      onClick={async () => {
                        await apiFetch(`/api/vault/folders/${f.id}`, { method: 'DELETE' });
                        if (activePassphrase) await loadAndDecryptVault(activePassphrase);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <form onSubmit={handleCreateFolder} className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New encrypted folder..."
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>

            {/* Encrypt New Private Note */}
            <form
              onSubmit={handleCreateEncryptedNote}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-4 space-y-3"
            >
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                Encrypt Private Research Note
              </h2>
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note Title (encrypted client-side)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <input
                type="text"
                value={noteTags}
                onChange={(e) => setNoteTags(e.target.value)}
                placeholder="Tags (comma-separated, encrypted)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <textarea
                rows={4}
                required
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Confidential hypothesis, unpublished data, or personal note..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Encrypt &amp; Store Note</span>
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Encrypt File</span>
                  <input
                    type="file"
                    onChange={(e) => void handleEncryptFileUpload(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>
            </form>
          </div>

          {/* Right: Decrypted Vault List & Viewer */}
          <div className="lg:col-span-8 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Client-side search across decrypted titles, tags, and note contents..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Item List */}
              <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {filteredItems.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500">
                    No encrypted items in this folder yet. Create a note or upload a file to encrypt it locally.
                  </p>
                ) : (
                  filteredItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedItemId(item.id)}
                      className={`p-3.5 cursor-pointer flex items-start justify-between gap-2 ${
                        selectedItemId === item.id ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                          {item.objectType.toUpperCase()} · {(item.sizeBytes / 1024).toFixed(1)} KB
                          {item.verifiedChecksum ? ' · SHA-256 OK' : ''}
                        </p>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        {item.metadata.tags.length > 0 && (
                          <p className="text-[10px] text-slate-500 truncate mt-0.5">
                            {item.metadata.tags.join(' · ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${item.title}`}
                        onClick={async (e) => {
                          e.stopPropagation();
                          await apiFetch(`/api/vault/objects/${item.id}`, { method: 'DELETE' });
                          if (selectedItemId === item.id) setSelectedItemId(null);
                          if (activePassphrase) await loadAndDecryptVault(activePassphrase);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Decrypted Preview Pane */}
              <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1220] p-5 min-h-[320px]">
                {!selectedItem ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2 py-12">
                    <FileLock2 className="w-7 h-7 text-slate-400" />
                    <p>Select an encrypted item to inspect its locally decrypted contents.</p>
                  </div>
                ) : selectedItem.decryptionError ? (
                  <p className="text-xs text-rose-600">
                    This ciphertext envelope was encrypted with a different passphrase and cannot be decrypted in the current session.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                      <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        DECRYPTED IN MEMORY · {selectedItem.metadata.mimeType} ·{' '}
                        {selectedItem.verifiedChecksum ? 'INTEGRITY VERIFIED' : 'CHECKSUM MISMATCH'}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                        {selectedItem.title}
                      </h3>
                    </div>

                    {selectedItem.textContent !== null ? (
                      <pre className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-sans">
                        {selectedItem.textContent}
                      </pre>
                    ) : previewObjectUrl && selectedItem.metadata.mimeType.startsWith('image/') ? (
                      <img
                        src={previewObjectUrl}
                        alt={selectedItem.title}
                        className="max-h-80 rounded-lg border border-slate-200 dark:border-slate-800 object-contain"
                      />
                    ) : previewObjectUrl ? (
                      <a
                        href={previewObjectUrl}
                        download={selectedItem.metadata.filename || selectedItem.title}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Decrypted File ({selectedItem.title})</span>
                      </a>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function PrivateVaultPage() {
  return (
    <AdminAuthGate
      title="Private Encrypted Vault"
      subtitle="Authenticate as the principal super administrator before unlocking client-side AES-256-GCM decryption."
    >
      <PrivateVaultInner />
    </AdminAuthGate>
  );
}
