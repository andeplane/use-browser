import { chromium } from 'playwright';
import type { Browser, BrowserContext, Page } from 'playwright';
import { SessionManager } from '../session/manager.js';
import type { Session } from '../session/types.js';

export class StaleSessionError extends Error {
  constructor(id: string) {
    super(`Session ${id} is no longer active (browser window closed).`);
    this.name = 'StaleSessionError';
  }
}

function portFromWsEndpoint(wsEndpoint: string): number {
  const match = wsEndpoint.match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
  if (!match) throw new Error(`Cannot parse port from wsEndpoint: ${wsEndpoint}`);
  return parseInt(match[1], 10);
}

async function probeEndpoint(wsEndpoint: string, timeoutMs = 1000): Promise<boolean> {
  const port = portFromWsEndpoint(wsEndpoint);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function connectToSession(session: Session): Promise<{
  browser: Browser;
  context: BrowserContext;
  page: Page;
}> {
  const alive = await probeEndpoint(session.wsEndpoint);
  if (!alive) throw new StaleSessionError(session.id);

  const connectPromise = chromium.connectOverCDP(session.wsEndpoint);
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Browser connection timed out after 30s')), 30_000)
  );
  const browser = await Promise.race([connectPromise, timeoutPromise]);

  const contexts = browser.contexts();
  const context = contexts[0] ?? (await browser.newContext());
  const pages = context.pages();
  const page = pages.length > 0 ? pages[0] : await context.newPage();

  return { browser, context, page };
}

export async function disconnectBrowser(_browser: Browser): Promise<void> {
  // In Playwright 1.59+, browser.disconnect() was removed and closing the
  // Playwright internal connection kills the window. For a CLI tool each
  // command runs in its own process; the OS cleans up the CDP socket on exit
  // while Chrome (spawned detached + unref'd) stays alive. Nothing to do here.
}

export async function runWithSession<T>(
  sessionId: string,
  fn: (args: { browser: Browser; context: BrowserContext; page: Page; session: Session }) => Promise<T>
): Promise<T> {
  const session = await SessionManager.getById(sessionId);
  try {
    const { browser, context, page } = await connectToSession(session);
    try {
      return await fn({ browser, context, page, session });
    } finally {
      await disconnectBrowser(browser);
    }
  } catch (err) {
    if (err instanceof StaleSessionError) {
      await SessionManager.markInactive(session.id);
      process.stderr.write(err.message + '\n');
      process.exit(2);
    }
    throw err;
  }
}

export { probeEndpoint, portFromWsEndpoint };
