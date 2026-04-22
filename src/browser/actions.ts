import type { Page, BrowserContext } from 'playwright';

export interface ConsoleLog {
  level: 'log' | 'warn' | 'error' | 'info' | 'debug';
  text: string;
  timestamp: string;
}

export interface PageSnapshot {
  url: string;
  title: string;
  ariaTree: string;
}

function parseAriaRef(ref: string): { role: string; name: string } {
  // Supports format: 'role "name"' e.g. 'link "More information..."'
  const match = ref.match(/^(\w+)\s+"(.+)"$/);
  if (!match) throw new Error(`Invalid ARIA element reference: "${ref}". Expected format: role "name"`);
  return { role: match[1], name: match[2] };
}

async function findLocator(page: Page, role: string, name: string) {
  // Try main page first
  try {
    const locator = page.getByRole(role as any, { name });
    if (await locator.count() > 0) return locator;
  } catch { /* skip */ }

  // Try frameLocator('iframe') — searches inside all iframes recursively
  try {
    const locator = page.frameLocator('iframe').getByRole(role as any, { name });
    if (await locator.count() > 0) return locator;
  } catch { /* skip */ }

  // Walk page.frames() directly as last resort
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    try {
      const locator = frame.getByRole(role as any, { name });
      if (await locator.count() > 0) return locator;
    } catch { /* skip */ }
  }

  // Not found — return main page locator so Playwright throws a descriptive error
  return page.getByRole(role as any, { name });
}

export async function takeScreenshot(page: Page): Promise<Buffer> {
  return page.screenshot({ timeout: 30_000 });
}

export async function captureSnapshot(page: Page): Promise<PageSnapshot> {
  const url = page.url();
  const title = await page.title();

  let ariaTree: string;
  try {
    // playwright >= 1.46 has ariaSnapshot()
    ariaTree = await (page as any).ariaSnapshot();
  } catch {
    const snapshot = await (page as any).accessibility?.snapshot();
    ariaTree = snapshot ? JSON.stringify(snapshot, null, 2) : '(empty)';
  }

  // Append ARIA snapshots from child frames (iframes) with explicit labels.
  // CDP bypasses same-origin policy so cross-origin iframes are accessible.
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    try {
      const frameUrl = frame.url();
      const frameTree = await frame.locator(':root').ariaSnapshot();
      if (frameTree) {
        ariaTree += `\n\n--- iframe: ${frameUrl || '(unknown)'} ---\n${frameTree}`;
      }
    } catch {
      // Cross-origin restriction or detached frame — skip
    }
  }

  return { url, title, ariaTree };
}

export async function clickElement(page: Page, ref: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  const locator = await findLocator(page, role, name);
  await locator.click({ timeout: 30_000 });
}

export async function typeText(page: Page, ref: string, text: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  const locator = await findLocator(page, role, name);
  await locator.fill(text, { timeout: 30_000 });
}

export async function hoverElement(page: Page, ref: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  const locator = await findLocator(page, role, name);
  await locator.hover({ timeout: 30_000 });
}

export async function selectOption(page: Page, ref: string, value: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  const locator = await findLocator(page, role, name);
  await locator.selectOption(value, { timeout: 30_000 });
}

export async function pressKey(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key);
}

export async function waitSeconds(page: Page, seconds: number): Promise<void> {
  const clamped = Math.min(seconds, 60);
  await page.waitForTimeout(clamped * 1000);
}

export async function getConsoleLogs(page: Page): Promise<ConsoleLog[]> {
  return page.evaluate(() => (window as any).__useBrowserLogs ?? []);
}

export async function installConsoleLogCollector(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    (window as any).__useBrowserLogs = [];
    (['log', 'warn', 'error', 'info', 'debug'] as const).forEach((lvl) => {
      const orig = (console as any)[lvl];
      (console as any)[lvl] = (...a: unknown[]) => {
        orig(...a);
        (window as any).__useBrowserLogs.push({
          level: lvl,
          text: a.map(String).join(' '),
          timestamp: new Date().toISOString(),
        });
      };
    });
  });
}
