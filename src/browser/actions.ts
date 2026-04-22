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

  return { url, title, ariaTree };
}

export async function clickElement(page: Page, ref: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  await page.getByRole(role as any, { name }).click({ timeout: 30_000 });
}

export async function typeText(page: Page, ref: string, text: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  await page.getByRole(role as any, { name }).fill(text, { timeout: 30_000 });
}

export async function hoverElement(page: Page, ref: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  await page.getByRole(role as any, { name }).hover({ timeout: 30_000 });
}

export async function selectOption(page: Page, ref: string, value: string): Promise<void> {
  const { role, name } = parseAriaRef(ref);
  await page.getByRole(role as any, { name }).selectOption(value, { timeout: 30_000 });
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
