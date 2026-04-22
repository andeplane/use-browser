import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';

function resolveChromeProfile(profile: string): { userDataDir: string; profileDir?: string } {
  // Absolute or relative path — use as userDataDir directly
  if (profile.startsWith('/') || profile.startsWith('.') || profile.startsWith('~')) {
    const resolved = profile.startsWith('~')
      ? path.join(os.homedir(), profile.slice(1))
      : path.resolve(profile);
    return { userDataDir: resolved };
  }

  // Named profile (e.g. "Default", "Profile 1") — look up in Chrome's data dir
  const chromeDataDirs: Record<string, string> = {
    darwin: path.join(os.homedir(), 'Library', 'Application Support', 'Google', 'Chrome'),
    linux: path.join(os.homedir(), '.config', 'google-chrome'),
    win32: path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'User Data'),
  };
  const dataDir = chromeDataDirs[process.platform] ?? chromeDataDirs['linux'];
  return { userDataDir: dataDir, profileDir: profile };
}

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

export async function launchDetached(id: string, profile?: string): Promise<{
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

  let userDataDir: string;
  const extraArgs: string[] = [];

  if (profile) {
    const resolved = resolveChromeProfile(profile);
    userDataDir = resolved.userDataDir;
    if (resolved.profileDir) extraArgs.push(`--profile-directory=${resolved.profileDir}`);
  } else {
    userDataDir = path.join(os.tmpdir(), `use-browser-${id}`);
    await fs.mkdir(userDataDir, { recursive: true });
  }

  const proc = spawn(
    execPath,
    [
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      ...extraArgs,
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
