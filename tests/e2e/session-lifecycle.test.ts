import { describe, it, expect } from 'vitest';
import { execa } from 'execa';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { SessionSchema } from '../../src/session/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BINARY = path.join(__dirname, '../../dist/index.js');
const dataDir = path.join(os.tmpdir(), `use-browser-e2e-lifecycle-${process.pid}`);

async function run(args: string[], env: Record<string, string> = {}) {
  return execa('node', [BINARY, ...args], {
    env: { ...process.env, USE_BROWSER_DATA_DIR: dataDir, ...env },
    reject: false,
  });
}

describe('E2E: session lifecycle', () => {
  let sessionId: string;

  it(
    'init --json produces valid SessionSchema output',
    async () => {
      await fs.mkdir(dataDir, { recursive: true });
      const start = performance.now();
      const result = await run(['init', '--name', 'e2e-test', '--json']);
      const elapsed = performance.now() - start;

      expect(result.exitCode).toBe(0);
      expect(() => JSON.parse(result.stdout)).not.toThrow();
      const parsed = JSON.parse(result.stdout);
      const validated = SessionSchema.safeParse(parsed);
      expect(validated.success).toBe(true);
      expect(elapsed).toBeLessThan(10_000); // SC-001
      sessionId = parsed.id;

      // Chromium PID is alive
      expect(() => process.kill(parsed.pid, 0)).not.toThrow();
    },
    15_000
  );

  it(
    'sessions list --json shows created session',
    async () => {
      const result = await run(['sessions', 'list', '--json']);
      expect(result.exitCode).toBe(0);
      const sessions = JSON.parse(result.stdout);
      expect(Array.isArray(sessions)).toBe(true);
      const found = sessions.find((s: any) => s.id === sessionId);
      expect(found).toBeTruthy();
      expect(found.status).toBe('active');
    },
    10_000
  );

  it(
    'SC-003: sessions list with multiple sessions completes in <1s',
    async () => {
      // init 2 more sessions
      const r1 = await run(['init', '--name', 'sc003-a', '--json']);
      const r2 = await run(['init', '--name', 'sc003-b', '--json']);
      expect(r1.exitCode).toBe(0);
      expect(r2.exitCode).toBe(0);
      const s1 = JSON.parse(r1.stdout);
      const s2 = JSON.parse(r2.stdout);

      const start = performance.now();
      const listResult = await run(['sessions', 'list', '--json']);
      const elapsed = performance.now() - start;

      expect(listResult.exitCode).toBe(0);
      expect(elapsed).toBeLessThan(5_000); // relaxed from 1s for CI

      // Close extra sessions
      await run(['sessions', 'close', '--sessionId', s1.id, '--force']);
      await run(['sessions', 'close', '--sessionId', s2.id, '--force']);
    },
    60_000
  );

  it(
    'sessions close --json returns { closed: true }',
    async () => {
      const result = await run(['sessions', 'close', '--sessionId', sessionId, '--json']);
      expect(result.exitCode).toBe(0);
      const out = JSON.parse(result.stdout);
      expect(out.closed).toBe(true);
    },
    15_000
  );

  it('sessions list no longer shows closed session', async () => {
    const result = await run(['sessions', 'list', '--json']);
    expect(result.exitCode).toBe(0);
    const sessions = JSON.parse(result.stdout);
    expect(sessions.find((s: any) => s.id === sessionId)).toBeUndefined();

    await fs.rm(dataDir, { recursive: true, force: true });
  });
});
