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

export interface SnapshotFilters {
  interactive?: boolean;
  compact?: boolean;
  depth?: number;
  selector?: string;
}

const INTERACTIVE_ROLES = new Set([
  'button', 'link', 'textbox', 'combobox', 'listbox', 'option',
  'checkbox', 'radio', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
  'tab', 'treeitem', 'slider', 'spinbutton', 'searchbox', 'switch',
  'scrollbar', 'select',
]);

const STRUCTURAL_ROLES = new Set([
  'generic', 'presentation', 'none', 'rowgroup', 'group',
]);

function filterAriaTree(yaml: string, opts: SnapshotFilters): string {
  if (!opts.interactive && !opts.compact) return yaml;

  const lines = yaml.split('\n');

  if (opts.interactive) {
    return lines
      .filter((line) => {
        const m = line.match(/^(\s*)- (\w[\w-]*)/);
        return !m || INTERACTIVE_ROLES.has(m[2]);
      })
      .map((line) => line.replace(/^\s+/, ''))
      .join('\n');
  }

  if (opts.compact) {
    return lines
      .filter((line) => {
        const m = line.match(/^(\s*)- (\w[\w-]*)(.*)/);
        if (!m) return true;
        const hasName = /"/.test(m[3]);
        return !(STRUCTURAL_ROLES.has(m[2]) && !hasName);
      })
      .join('\n');
  }

  return yaml;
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

export async function captureSnapshot(page: Page, filters: SnapshotFilters = {}): Promise<PageSnapshot> {
  const url = page.url();
  const title = await page.title();

  const ariaOpts = filters.depth !== undefined ? { depth: filters.depth } : {};

  let ariaTree: string;
  try {
    if (filters.selector) {
      ariaTree = await page.locator(filters.selector).ariaSnapshot(ariaOpts);
    } else {
      ariaTree = await (page as any).ariaSnapshot(ariaOpts);
    }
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

  ariaTree = filterAriaTree(ariaTree, filters);

  return { url, title, ariaTree };
}

export async function evaluateScript(page: Page, script: string): Promise<unknown> {
  return page.evaluate(script);
}

export type FindBy = 'role' | 'text' | 'label' | 'placeholder' | 'testid';
export type FindAction = 'click' | 'hover' | 'fill';

export async function findAndAct(
  page: Page,
  by: FindBy,
  value: string,
  action: FindAction,
  opts: { name?: string; fillText?: string } = {}
): Promise<void> {
  let locator;

  if (by === 'role') {
    // Reuse findLocator which already handles main page + frameLocator + frames()
    locator = await findLocator(page, value, opts.name ?? '');
  } else {
    // For text/label/placeholder/testid: try main page then frameLocator
    const strategies = [
      () => {
        if (by === 'text') return page.getByText(value, { exact: false });
        if (by === 'label') return page.getByLabel(value);
        if (by === 'placeholder') return page.getByPlaceholder(value);
        return page.getByTestId(value);
      },
      () => {
        if (by === 'text') return page.frameLocator('iframe').getByText(value, { exact: false });
        if (by === 'label') return page.frameLocator('iframe').getByLabel(value);
        if (by === 'placeholder') return page.frameLocator('iframe').getByPlaceholder(value);
        return page.frameLocator('iframe').getByTestId(value);
      },
    ];

    for (const strategy of strategies) {
      try {
        const candidate = strategy();
        if ((await candidate.count()) > 0) { locator = candidate; break; }
      } catch { /* try next */ }
    }
  }

  if (!locator || (by !== 'role' && (await locator.count()) === 0)) {
    throw new Error(`Element not found: ${by}="${value}"`);
  }

  if (action === 'click') await locator.click({ timeout: 30_000 });
  else if (action === 'hover') await locator.hover({ timeout: 30_000 });
  else if (action === 'fill') await locator.fill(opts.fillText ?? '', { timeout: 30_000 });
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
