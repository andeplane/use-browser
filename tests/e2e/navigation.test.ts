import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execa } from 'execa';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { promises as fs } from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BINARY = path.join(__dirname, '../../dist/index.js');
const dataDir = path.join(os.tmpdir(), `use-browser-e2e-nav-${process.pid}`);
const htmlFile = path.join(os.tmpdir(), `use-browser-nav-page-${process.pid}.html`);

async function run(args: string[], env: Record<string, string> = {}) {
  return execa('node', [BINARY, ...args], {
    env: { ...process.env, USE_BROWSER_DATA_DIR: dataDir, ...env },
    reject: false,
  });
}

let sessionId: string;

beforeAll(async () => {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(
    htmlFile,
    `<html>
      <head><title>Nav Test</title></head>
      <body>
        <h1>Navigation Test Page</h1>
        <input id="q" type="text" aria-label="Search" />
        <script>
          console.log("page-loaded");
          window.__useBrowserLogs = window.__useBrowserLogs || [];
        </script>
      </body>
    </html>`
  );
  const r = await run(['init', '--name', 'nav-test', '--json']);
  expect(r.exitCode).toBe(0);
  sessionId = JSON.parse(r.stdout).id;
}, 15_000);

afterAll(async () => {
  await run(['sessions', 'close', '--sessionId', sessionId, '--force']);
  await fs.rm(dataDir, { recursive: true, force: true });
  await fs.rm(htmlFile, { force: true });
}, 15_000);

describe('E2E: navigation and interaction', () => {
  it(
    'navigate --snapshot shows page content',
    async () => {
      const start = performance.now();
      const result = await run(['navigate', '--sessionId', sessionId, '--url', `file://${htmlFile}`, '--snapshot']);
      const elapsed = performance.now() - start;

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('Navigated to');
      expect(result.stdout).toContain('Nav Test');
      expect(elapsed).toBeLessThan(30_000); // SC-002
    },
    35_000
  );

  it(
    'snapshot --json returns url, title, ariaTree',
    async () => {
      const result = await run(['snapshot', '--sessionId', sessionId, '--json']);
      expect(result.exitCode).toBe(0);
      const snap = JSON.parse(result.stdout);
      expect(snap).toHaveProperty('url');
      expect(snap).toHaveProperty('title');
      expect(snap).toHaveProperty('ariaTree');
      expect(snap.title).toBe('Nav Test');
    },
    15_000
  );

  it(
    'type into a field',
    async () => {
      const result = await run(['type', '--sessionId', sessionId, '--element', 'textbox "Search"', '--text', 'hello world', '--snapshot']);
      expect(result.exitCode).toBe(0);
    },
    15_000
  );

  it(
    'console-logs --json returns array',
    async () => {
      const result = await run(['console-logs', '--sessionId', sessionId, '--json']);
      expect(result.exitCode).toBe(0);
      const logs = JSON.parse(result.stdout);
      expect(Array.isArray(logs)).toBe(true);
    },
    15_000
  );
});
