import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const testDir = path.join(os.tmpdir(), `use-browser-test-${process.pid}-${Date.now()}`);

beforeEach(async () => {
  process.env.USE_BROWSER_DATA_DIR = testDir;
  await fs.mkdir(testDir, { recursive: true });
});

afterEach(async () => {
  delete process.env.USE_BROWSER_DATA_DIR;
  await fs.rm(testDir, { recursive: true, force: true });
});

// Import after env is set — vitest re-evaluates module each time because of the dynamic import trick
async function getManager() {
  const { SessionManager } = await import('../../../src/session/manager.js');
  return SessionManager;
}

function makeSession(overrides: Record<string, any> = {}) {
  return {
    id: '550e8400-e29b-41d4-a716-446655440000',
    name: 'test-session',
    description: '',
    pid: 12345,
    wsEndpoint: 'ws://127.0.0.1:9222/devtools/browser/abc',
    userDataDir: '/tmp/use-browser-test',
    createdAt: new Date().toISOString(),
    status: 'active' as const,
    ...overrides,
  };
}

describe('SessionManager', () => {
  it('loads from missing file and returns empty store', async () => {
    const SessionManager = await getManager();
    const store = await SessionManager.load();
    expect(store.version).toBe(1);
    expect(store.sessions).toEqual([]);
  });

  it('loads from pre-existing empty sessions file', async () => {
    await fs.writeFile(
      path.join(testDir, 'sessions.json'),
      JSON.stringify({ version: 1, sessions: [] })
    );
    const SessionManager = await getManager();
    const store = await SessionManager.load();
    expect(store.sessions).toEqual([]);
  });

  it('add stores a session', async () => {
    const SessionManager = await getManager();
    const session = makeSession();
    await SessionManager.add(session);
    const store = await SessionManager.load();
    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0].id).toBe(session.id);
  });

  it('getById finds existing session by full id', async () => {
    const SessionManager = await getManager();
    const session = makeSession();
    await SessionManager.add(session);
    const found = await SessionManager.getById(session.id);
    expect(found.id).toBe(session.id);
  });

  it('getById finds session by prefix', async () => {
    const SessionManager = await getManager();
    const session = makeSession();
    await SessionManager.add(session);
    const found = await SessionManager.getById('550e8400');
    expect(found.id).toBe(session.id);
  });

  it('getById throws when not found', async () => {
    const SessionManager = await getManager();
    await expect(SessionManager.getById('nonexistent')).rejects.toThrow('not found');
  });

  it('markInactive updates session status', async () => {
    const SessionManager = await getManager();
    const session = makeSession();
    await SessionManager.add(session);
    await SessionManager.markInactive(session.id);
    const store = await SessionManager.load();
    expect(store.sessions[0].status).toBe('inactive');
  });

  it('remove deletes session', async () => {
    const SessionManager = await getManager();
    const session = makeSession();
    await SessionManager.add(session);
    await SessionManager.remove(session.id);
    const store = await SessionManager.load();
    expect(store.sessions).toHaveLength(0);
  });

  it('atomic write: file is valid JSON after write', async () => {
    const SessionManager = await getManager();
    const session = makeSession();
    await SessionManager.add(session);
    const raw = await fs.readFile(path.join(testDir, 'sessions.json'), 'utf8');
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it('concurrent writes: both entries present', async () => {
    const SessionManager = await getManager();
    const s1 = makeSession({ id: '550e8400-e29b-41d4-a716-446655440001', name: 'a' });
    const s2 = makeSession({ id: '550e8400-e29b-41d4-a716-446655440002', name: 'b' });
    await Promise.all([SessionManager.add(s1), SessionManager.add(s2)]);
    const store = await SessionManager.load();
    const ids = store.sessions.map((s) => s.id);
    expect(ids).toContain(s1.id);
    expect(ids).toContain(s2.id);
    expect(store.sessions).toHaveLength(2);
  });
});
