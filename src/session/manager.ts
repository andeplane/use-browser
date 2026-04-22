import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import lockfile from 'proper-lockfile';
import { SessionSchema, SessionStoreSchema } from './types.js';
import type { Session, SessionStore } from './types.js';

function getSessionsDir(): string {
  return process.env.USE_BROWSER_DATA_DIR ?? path.join(os.homedir(), '.use-browser');
}

function getSessionsFile(): string {
  return path.join(getSessionsDir(), 'sessions.json');
}

async function ensureFile(): Promise<void> {
  await fs.mkdir(getSessionsDir(), { recursive: true });
  try {
    await fs.access(getSessionsFile());
  } catch {
    await fs.writeFile(getSessionsFile(), JSON.stringify({ version: 1, sessions: [] }), 'utf8');
  }
}

async function readStore(): Promise<SessionStore> {
  const raw = await fs.readFile(getSessionsFile(), 'utf8');
  const parsed = JSON.parse(raw);
  return SessionStoreSchema.parse(parsed);
}

async function writeStore(store: SessionStore): Promise<void> {
  const sessionsFile = getSessionsFile();
  const tmp = sessionsFile + '.tmp.' + process.pid;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
  await fs.rename(tmp, sessionsFile);
}

export function screenshotsDirForSession(session: Session): string {
  return session.screenshotsDir ?? path.join(os.tmpdir(), `use-browser-screenshots-${session.id}`);
}

export async function withSessionLock<T>(fn: (store: SessionStore) => Promise<T>): Promise<T> {
  await ensureFile();
  const sessionsFile = getSessionsFile();
  const release = await lockfile.lock(sessionsFile, { retries: { retries: 10, minTimeout: 50 } });
  try {
    const store = await readStore();
    return await fn(store);
  } finally {
    await release();
  }
}

export const SessionManager = {
  async load(): Promise<SessionStore> {
    await ensureFile();
    return readStore();
  },

  async add(session: Session): Promise<void> {
    await withSessionLock(async (store) => {
      store.sessions.push(SessionSchema.parse(session));
      await writeStore(store);
    });
  },

  async getById(id: string): Promise<Session> {
    const store = await SessionManager.load();
    const session = store.sessions.find((s) => s.id === id || s.id.startsWith(id));
    if (!session) {
      throw new Error(`Session "${id}" not found. Run \`use-browser sessions list\` to see active sessions.`);
    }
    return session;
  },

  async markInactive(id: string): Promise<void> {
    await withSessionLock(async (store) => {
      const session = store.sessions.find((s) => s.id === id);
      if (session) {
        session.status = 'inactive';
      }
      await writeStore(store);
    });
  },

  async remove(id: string): Promise<void> {
    await withSessionLock(async (store) => {
      store.sessions = store.sessions.filter((s) => s.id !== id);
      await writeStore(store);
    });
  },

  async update(id: string, updates: Partial<Session>): Promise<void> {
    await withSessionLock(async (store) => {
      const idx = store.sessions.findIndex((s) => s.id === id);
      if (idx !== -1) {
        store.sessions[idx] = { ...store.sessions[idx], ...updates };
      }
      await writeStore(store);
    });
  },
};
