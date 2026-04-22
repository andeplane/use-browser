import { describe, it, expect, vi } from 'vitest';
import { StaleSessionError, portFromWsEndpoint, disconnectBrowser } from '../../../src/browser/connect.js';
import type { Browser } from 'playwright';

describe('StaleSessionError', () => {
  it('has correct message and name', () => {
    const err = new StaleSessionError('abc-123');
    expect(err.name).toBe('StaleSessionError');
    expect(err.message).toContain('abc-123');
    expect(err.message).toContain('no longer active');
    expect(err instanceof Error).toBe(true);
    expect(err instanceof StaleSessionError).toBe(true);
  });
});

describe('portFromWsEndpoint', () => {
  it('parses port from valid ws endpoint', () => {
    expect(portFromWsEndpoint('ws://127.0.0.1:52341/devtools/browser/abc')).toBe(52341);
  });

  it('throws on invalid format', () => {
    expect(() => portFromWsEndpoint('http://example.com')).toThrow();
  });
});

describe('disconnectBrowser', () => {
  it('is a no-op and does not throw', async () => {
    const mockBrowser = {} as Browser;
    await expect(disconnectBrowser(mockBrowser)).resolves.toBeUndefined();
  });
});
