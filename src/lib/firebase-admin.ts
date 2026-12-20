import fs from 'node:fs';
import path from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadProjectId(): { projectId: string; hasConfigFile: boolean } {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
      if (parsed.projectId) {
        return { projectId: parsed.projectId, hasConfigFile: true };
      }
    } catch {
      // Fall through to env default
    }
  }
  return {
    projectId: process.env.GOOGLE_CLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || 'generated-surge-kv85f',
    hasConfigFile: false,
  };
}

const { projectId, hasConfigFile } = loadProjectId();

const app = getApps().length > 0 ? getApps()[0] : initializeApp({ projectId });

export const isFirebaseAdminConfigured = hasConfigFile || Boolean(process.env.FIREBASE_PROJECT_ID);
export const adminAuth = getAuth(app);
