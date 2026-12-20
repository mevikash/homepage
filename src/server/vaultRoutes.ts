import express from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { privateVaultFolders, privateVaultObjects } from '../db/schema.ts';
import {
  type AuthRequest,
  recordAuditLog,
  requireAdmin,
  requireRole,
} from '../middleware/auth.ts';

export const vaultRouter = express.Router();

const vaultRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many vault requests. Please wait a moment and try again.' },
});

// Strictly isolate zero-knowledge Private Vault to super_admin
vaultRouter.use(vaultRateLimit, requireAdmin, requireRole(['super_admin']));

const folderSchema = z.object({
  encryptedName: z.string().min(4).max(20000),
  iv: z.string().min(8).max(256),
  salt: z.string().min(8).max(256),
  parentId: z.number().int().positive().nullable().optional(),
});

const vaultObjectSchema = z.object({
  folderId: z.number().int().positive().nullable().optional(),
  objectType: z.enum(['note', 'document', 'pdf', 'image', 'archive', 'research']).default('note'),
  encryptedTitle: z.string().min(4).max(50000),
  encryptedMetadata: z.string().min(4).max(100000),
  encryptedPayload: z.string().min(4).max(16 * 1024 * 1024),
  iv: z.string().min(8).max(256),
  salt: z.string().min(8).max(256),
  kdfIterations: z.number().int().min(100000).max(1000000).default(310000),
  sizeBytes: z.number().int().min(0).max(10 * 1024 * 1024).default(0),
  checksum: z.string().min(16).max(128),
});

vaultRouter.get('/folders', async (req: AuthRequest, res) => {
  try {
    const ownerId = req.adminUser!.id;
    const rows = await db
      .select()
      .from(privateVaultFolders)
      .where(eq(privateVaultFolders.ownerId, ownerId))
      .orderBy(desc(privateVaultFolders.createdAt));
    res.json(rows);
  } catch (err) {
    console.error('Vault folders list failed:', err);
    res.status(500).json({ error: 'Unable to load encrypted vault folders.' });
  }
});

vaultRouter.post('/folders', async (req: AuthRequest, res) => {
  try {
    const parsed = folderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid encrypted folder payload.' });
      return;
    }

    const [created] = await db
      .insert(privateVaultFolders)
      .values({
        ownerId: req.adminUser!.id,
        encryptedName: parsed.data.encryptedName,
        iv: parsed.data.iv,
        salt: parsed.data.salt,
        parentId: parsed.data.parentId ?? null,
      })
      .returning();

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'vault.folder.create',
      resourceType: 'private_vault_folder',
      resourceId: created.id,
      scope: 'vault',
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Vault folder creation failed:', err);
    res.status(500).json({ error: 'Unable to create encrypted folder.' });
  }
});

vaultRouter.delete('/folders/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid folder ID.' });
      return;
    }

    await db
      .delete(privateVaultFolders)
      .where(
        and(eq(privateVaultFolders.id, id), eq(privateVaultFolders.ownerId, req.adminUser!.id))
      );

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'vault.folder.delete',
      resourceType: 'private_vault_folder',
      resourceId: id,
      scope: 'vault',
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Vault folder deletion failed:', err);
    res.status(500).json({ error: 'Unable to delete encrypted folder.' });
  }
});

vaultRouter.get('/objects', async (req: AuthRequest, res) => {
  try {
    const ownerId = req.adminUser!.id;
    const rows = await db
      .select()
      .from(privateVaultObjects)
      .where(eq(privateVaultObjects.ownerId, ownerId))
      .orderBy(desc(privateVaultObjects.updatedAt));
    res.json(rows);
  } catch (err) {
    console.error('Vault objects list failed:', err);
    res.status(500).json({ error: 'Unable to load encrypted vault objects.' });
  }
});

vaultRouter.post('/objects', async (req: AuthRequest, res) => {
  try {
    const parsed = vaultObjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid encrypted vault object payload.' });
      return;
    }

    const [created] = await db
      .insert(privateVaultObjects)
      .values({
        ownerId: req.adminUser!.id,
        folderId: parsed.data.folderId ?? null,
        objectType: parsed.data.objectType,
        encryptedTitle: parsed.data.encryptedTitle,
        encryptedMetadata: parsed.data.encryptedMetadata,
        encryptedPayload: parsed.data.encryptedPayload,
        iv: parsed.data.iv,
        salt: parsed.data.salt,
        kdfIterations: parsed.data.kdfIterations,
        sizeBytes: parsed.data.sizeBytes,
        checksum: parsed.data.checksum,
      })
      .returning();

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'vault.object.create',
      resourceType: 'private_vault_object',
      resourceId: created.id,
      scope: 'vault',
      metadata: { objectType: created.objectType, sizeBytes: created.sizeBytes },
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Vault object creation failed:', err);
    res.status(500).json({ error: 'Unable to store encrypted object.' });
  }
});

vaultRouter.delete('/objects/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vault item ID.' });
      return;
    }

    await db
      .delete(privateVaultObjects)
      .where(
        and(eq(privateVaultObjects.id, id), eq(privateVaultObjects.ownerId, req.adminUser!.id))
      );

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'vault.object.delete',
      resourceType: 'private_vault_object',
      resourceId: id,
      scope: 'vault',
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Vault object deletion failed:', err);
    res.status(500).json({ error: 'Unable to delete encrypted object.' });
  }
});

vaultRouter.get('/backup', async (req: AuthRequest, res) => {
  try {
    const ownerId = req.adminUser!.id;
    const [folders, objects] = await Promise.all([
      db.select().from(privateVaultFolders).where(eq(privateVaultFolders.ownerId, ownerId)),
      db.select().from(privateVaultObjects).where(eq(privateVaultObjects.ownerId, ownerId)),
    ]);

    await recordAuditLog({
      req,
      actor: req.adminUser,
      action: 'vault.backup.export',
      resourceType: 'private_vault',
      scope: 'vault',
      metadata: { folderCount: folders.length, objectCount: objects.length },
    });

    res.json({
      format: 'aetheris-zero-knowledge-vault-v1',
      cipher: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      exportedAt: new Date().toISOString(),
      folders,
      objects,
    });
  } catch (err) {
    console.error('Vault backup export failed:', err);
    res.status(500).json({ error: 'Unable to export encrypted vault backup.' });
  }
});
