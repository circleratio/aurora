import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../../src/mobile/sw.js', import.meta.url), 'utf8');

/** Runs the worker with fake browser APIs and returns its handlers. */
function load(keys: string[] = []) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const cache = {
    addAll: vi.fn(async () => {}),
    match: vi.fn(async (key: unknown, _options?: unknown) => (key === 'miss' ? undefined : 'cached')),
  };
  const caches = { open: async () => cache, keys: async () => keys, delete: vi.fn(async () => true) };
  const self = {
    addEventListener: (type: string, handler: (event: unknown) => void) => (handlers[type] = handler),
    location: { origin: 'https://example.test' },
  };
  new Function('self', 'caches', source)(self, caches);
  return { handlers, cache, caches };
}

describe('service worker', () => {
  it('finds cached files even when the server sends a Vary header', async () => {
    const { handlers, cache } = load();
    let response: Promise<unknown> | undefined;
    const request = { method: 'GET', mode: 'cors', url: 'https://example.test/assets/a.js' };
    handlers.fetch({ request, respondWith: (r: Promise<unknown>) => (response = r) });
    expect(await response).toBe('cached');
    expect(cache.match).toHaveBeenCalledWith(request, expect.objectContaining({ ignoreVary: true }));
  });

  it('opens the app shell for any page navigation', async () => {
    const { handlers, cache } = load();
    let response: Promise<unknown> | undefined;
    const request = { method: 'GET', mode: 'navigate', url: 'https://example.test/?x=1' };
    handlers.fetch({ request, respondWith: (r: Promise<unknown>) => (response = r) });
    await response;
    expect(cache.match.mock.calls[0][0]).toBe('./');
  });

  it('removes only its own old caches', async () => {
    const { handlers, caches } = load(['aurora-mobile-old', 'another-app']);
    let done: Promise<unknown> | undefined;
    handlers.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect(caches.delete.mock.calls).toEqual([['aurora-mobile-old']]);
  });
});
