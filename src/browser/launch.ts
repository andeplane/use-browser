import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';

export class ChromiumNotInstalledError extends Error {
  constructor() {
    super('Chromium is not installed. Run: npx playwright install chromium');
    this.name = 'ChromiumNotInstalledError';
  }
}

async function waitForDevToolsPort(userDataDir: string, timeoutMs = 10_000): Promise<number> {
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const content = await fs.readFile(portFile, 'utf8');
      const port = parseInt(content.split('\n')[0].trim(), 10);
      if (!isNaN(port) && port > 0) return port;
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for Chromium DevToolsActivePort after 10s');
}

export async function launchDetached(id: string): Promise<{
  pid: number;
  wsEndpoint: string;
  userDataDir: string;
}> {
  const execPath = chromium.executablePath();
  try {
    await fs.access(execPath);
  } catch {
    throw new ChromiumNotInstalledError();
  }

  const userDataDir = path.join(os.tmpdir(), `use-browser-${id}`);
  await fs.mkdir(userDataDir, { recursive: true });

  const proc = spawn(
    execPath,
    [
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { detached: true, stdio: 'ignore' }
  );
  proc.unref();

  if (!proc.pid) throw new Error('Failed to spawn Chromium process');

  const port = await waitForDevToolsPort(userDataDir);
  const res = await fetch(`http://127.0.0.1:${port}/json/version`);
  const json = (await res.json()) as { webSocketDebuggerUrl: string };
  const wsEndpoint = json.webSocketDebuggerUrl;

  return { pid: proc.pid, wsEndpoint, userDataDir };
}
