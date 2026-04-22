import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { launchDetached } from '../../src/browser/launch.js';
import { connectToSession } from '../../src/browser/connect.js';
import { installConsoleLogCollector, captureSnapshot } from '../../src/browser/actions.js';
import { SessionManager } from '../../src/session/manager.js';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';

const testDataDir = path.join(os.tmpdir(), `use-browser-integration-${process.pid}`);

beforeAll(async () => {
  process.env.USE_BROWSER_DATA_DIR = testDataDir;
  await fs.mkdir(testDataDir, { recursive: true });
});

afterAll(async () => {
  delete process.env.USE_BROWSER_DATA_DIR;
  await fs.rm(testDataDir, { recursive: true, force: true });
});

describe('Browser integration', () => {
  it(
    'init, navigate, snapshot, then close via PID',
    async () => {
      const sessionId = crypto.randomUUID();
      const start = performance.now();
      const { pid, wsEndpoint, userDataDir } = await launchDetached(sessionId);
      const initElapsed = performance.now() - start;

      expect(pid).toBeGreaterThan(0);
      expect(wsEndpoint).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\//);
      expect(initElapsed).toBeLessThan(10_000); // SC-001

      const session = {
        id: sessionId,
        name: 'integration-test',
        description: '',
        pid,
        wsEndpoint,
        userDataDir,
        createdAt: new Date().toISOString(),
        status: 'active' as const,
      };

      // Install console log collector
      const { browser: b1, context } = await connectToSession(session);
      await installConsoleLogCollector(context);
      // Don't disconnect — let the process-level cleanup handle it

      // PID should be alive
      await new Promise((r) => setTimeout(r, 200));
      expect(() => process.kill(pid, 0)).not.toThrow();

      await SessionManager.add(session);

      // Navigate and snapshot with a fresh connection
      const htmlFile = path.join(os.tmpdir(), `use-browser-test-page-${process.pid}.html`);
      await fs.writeFile(
        htmlFile,
        '<html><head><title>Test Page</title></head><body><h1>Hello World</h1></body></html>'
      );

      const actionStart = performance.now();
      const { browser: b2, page } = await connectToSession(session);
      await page.goto(`file://${htmlFile}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      const snap = await captureSnapshot(page);
      const actionElapsed = performance.now() - actionStart;

      expect(snap.title).toBe('Test Page');
      expect(snap.ariaTree).toContain('Hello');
      expect(actionElapsed).toBeLessThan(30_000); // SC-002

      // Session should be in store
      const store = await SessionManager.load();
      expect(store.sessions.find((s) => s.id === sessionId)).toBeTruthy();

      // Clean up: kill Chromium and remove session
      try { process.kill(pid, 'SIGKILL'); } catch { /* already dead */ }
      await SessionManager.remove(sessionId);
      await fs.rm(htmlFile, { force: true });

      const updatedStore = await SessionManager.load();
      expect(updatedStore.sessions.find((s) => s.id === sessionId)).toBeUndefined();
    },
    35_000
  );

  it(
    'concurrent session writes do not corrupt sessions.json',
    async () => {
      const makeSession = (name: string) => ({
        id: crypto.randomUUID(),
        name,
        description: '',
        pid: 99999,
        wsEndpoint: 'ws://127.0.0.1:9999/devtools/browser/abc',
        userDataDir: '/tmp/test',
        createdAt: new Date().toISOString(),
        status: 'active' as const,
      });

      const s1 = makeSession('concurrent-a');
      const s2 = makeSession('concurrent-b');
      await Promise.all([SessionManager.add(s1), SessionManager.add(s2)]);
      const store = await SessionManager.load();
      const ids = store.sessions.map((s) => s.id);
      expect(ids).toContain(s1.id);
      expect(ids).toContain(s2.id);

      // Clean up
      await SessionManager.remove(s1.id);
      await SessionManager.remove(s2.id);
    },
    10_000
  );
});
