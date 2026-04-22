import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execa } from 'execa';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { promises as fs } from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BINARY = path.join(__dirname, '../../dist/index.js');
const dataDir = path.join(os.tmpdir(), `use-browser-e2e-err-${process.pid}`);

async function run(args: string[], env: Record<string, string> = {}) {
  return execa('node', [BINARY, ...args], {
    env: { ...process.env, USE_BROWSER_DATA_DIR: dataDir, ...env },
    reject: false,
  });
}

beforeAll(async () => {
  await fs.mkdir(dataDir, { recursive: true });
});

afterAll(async () => {
  await fs.rm(dataDir, { recursive: true, force: true });
});

describe('E2E: error handling', () => {
  it('screenshot with bad sessionId exits code 1 and stderr contains "not found"', async () => {
    const result = await run(['screenshot', '--sessionId', 'bad-id-does-not-exist']);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('not found');
  });

  it('wait --time 0 with bad sessionId exits 1', async () => {
    const result = await run(['wait', '--sessionId', 'bad-id', '--time', '0']);
    expect(result.exitCode).toBe(1);
  });

  it('wait --time 999 fails zod validation', async () => {
    // First create a session so the sessionId is not the problem
    const init = await run(['init', '--name', 'wait-test', '--json']);
    expect(init.exitCode).toBe(0);
    const { id } = JSON.parse(init.stdout);

    const result = await run(['wait', '--sessionId', id, '--time', '999']);
    // Should fail because 999 > 60 (zod max)
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr.length).toBeGreaterThan(0);

    await run(['sessions', 'close', '--sessionId', id, '--force']);
  }, 20_000);

  it('version smoke: --version prints package.json version', async () => {
    const result = await run(['--version']);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(/^\d+\.\d+\.\d+/);
  });
});
