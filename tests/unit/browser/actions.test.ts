import { describe, it, expect, vi } from 'vitest';
import type { Page, BrowserContext } from 'playwright';
import {
  captureSnapshot,
  waitSeconds,
  getConsoleLogs,
  installConsoleLogCollector,
  clickElement,
  typeText,
  hoverElement,
  takeScreenshot,
} from '../../../src/browser/actions.js';

function makeLocator() {
  return {
    count: vi.fn().mockResolvedValue(1),
    click: vi.fn().mockResolvedValue(undefined),
    fill: vi.fn().mockResolvedValue(undefined),
    hover: vi.fn().mockResolvedValue(undefined),
    selectOption: vi.fn().mockResolvedValue(undefined),
  };
}

function makePage(overrides: Partial<Record<string, any>> = {}): Page {
  const locator = makeLocator();
  const mainFrame = {
    getByRole: vi.fn().mockReturnValue(locator),
    url: vi.fn().mockReturnValue('https://example.com'),
  };
  const page: any = {
    url: vi.fn().mockReturnValue('https://example.com'),
    title: vi.fn().mockResolvedValue('Example Domain'),
    accessibility: {
      snapshot: vi.fn().mockResolvedValue({ role: 'WebArea', name: 'Example', children: [] }),
    },
    screenshot: vi.fn().mockResolvedValue(Buffer.from('png-data')),
    waitForTimeout: vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn().mockResolvedValue([]),
    getByRole: vi.fn().mockReturnValue(locator),
    keyboard: { press: vi.fn().mockResolvedValue(undefined) },
    frames: vi.fn().mockReturnValue([mainFrame]),
    mainFrame: vi.fn().mockReturnValue(mainFrame),
    ...overrides,
  };
  return page as unknown as Page;
}

function makeContext(): BrowserContext {
  return {
    addInitScript: vi.fn().mockResolvedValue(undefined),
  } as unknown as BrowserContext;
}

describe('captureSnapshot', () => {
  it('returns url, title and ariaTree', async () => {
    const page = makePage();
    const result = await captureSnapshot(page);
    expect(result.url).toBe('https://example.com');
    expect(result.title).toBe('Example Domain');
    expect(typeof result.ariaTree).toBe('string');
  });

  it('uses ariaSnapshot() when available', async () => {
    const page = makePage({ ariaSnapshot: vi.fn().mockResolvedValue('- heading "Example"') });
    const result = await captureSnapshot(page);
    expect(result.ariaTree).toBe('- heading "Example"');
  });

  it('falls back to accessibility.snapshot when ariaSnapshot throws', async () => {
    const page = makePage({
      ariaSnapshot: vi.fn().mockRejectedValue(new Error('not available')),
    });
    const result = await captureSnapshot(page);
    expect(result.ariaTree).toContain('WebArea');
  });
});

describe('waitSeconds', () => {
  it('clamps seconds to 60', async () => {
    const page = makePage();
    await waitSeconds(page, 999);
    expect(page.waitForTimeout).toHaveBeenCalledWith(60_000);
  });

  it('passes normal values through', async () => {
    const page = makePage();
    await waitSeconds(page, 5);
    expect(page.waitForTimeout).toHaveBeenCalledWith(5_000);
  });
});

describe('getConsoleLogs', () => {
  it('reads window.__useBrowserLogs via evaluate', async () => {
    const logs = [{ level: 'error', text: 'oops', timestamp: '2026-01-01T00:00:00.000Z' }];
    const page = makePage({ evaluate: vi.fn().mockResolvedValue(logs) });
    const result = await getConsoleLogs(page);
    expect(result).toEqual(logs);
    expect(page.evaluate).toHaveBeenCalled();
  });

  it('returns empty array when no logs', async () => {
    const page = makePage({ evaluate: vi.fn().mockResolvedValue([]) });
    const result = await getConsoleLogs(page);
    expect(result).toEqual([]);
  });
});

describe('installConsoleLogCollector', () => {
  it('calls context.addInitScript', async () => {
    const context = makeContext();
    await installConsoleLogCollector(context);
    expect(context.addInitScript).toHaveBeenCalledOnce();
  });
});

describe('clickElement', () => {
  it('parses ARIA ref and calls getByRole().click() on the frame', async () => {
    const page = makePage();
    await clickElement(page, 'link "More information..."');
    const frame = (page.frames as any)()[0];
    expect(frame.getByRole).toHaveBeenCalledWith('link', { name: 'More information...' });
  });

  it('throws on invalid ref format', async () => {
    const page = makePage();
    await expect(clickElement(page, 'invalid-ref')).rejects.toThrow('Invalid ARIA element reference');
  });
});

describe('typeText', () => {
  it('parses ARIA ref and fills text on the frame', async () => {
    const page = makePage();
    await typeText(page, 'textbox "Search"', 'hello world');
    const frame = (page.frames as any)()[0];
    expect(frame.getByRole).toHaveBeenCalledWith('textbox', { name: 'Search' });
  });
});

describe('takeScreenshot', () => {
  it('calls page.screenshot with 30s timeout', async () => {
    const page = makePage();
    const result = await takeScreenshot(page);
    expect(page.screenshot).toHaveBeenCalledWith({ timeout: 30_000 });
    expect(result).toBeInstanceOf(Buffer);
  });
});
