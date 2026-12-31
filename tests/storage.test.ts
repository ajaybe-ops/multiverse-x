import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageGet, storageOnChanged, storageRemove, storageSet } from '../src/engine/storage';

type Listener = (e: { key: string | null; newValue: string | null }) => void;

interface FakeWindow {
  localStorage: {
    store: Map<string, string>;
    getItem(k: string): string | null;
    setItem(k: string, v: string): void;
    removeItem(k: string): void;
  };
  listeners: Set<Listener>;
  addEventListener(type: string, fn: Listener): void;
  removeEventListener(type: string, fn: Listener): void;
}

function installWindow(): FakeWindow {
  const store = new Map<string, string>();
  const listeners = new Set<Listener>();
  const win: FakeWindow = {
    localStorage: {
      store,
      getItem: (k) => (store.has(k) ? (store.get(k) as string) : null),
      setItem: (k, v) => void store.set(k, String(v)),
      removeItem: (k) => void store.delete(k),
    },
    listeners,
    addEventListener: (type, fn) => {
      if (type === 'storage') listeners.add(fn);
    },
    removeEventListener: (type, fn) => {
      if (type === 'storage') listeners.delete(fn);
    },
  };
  vi.stubGlobal('window', win);
  return win;
}

function installChrome(initial: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]));
  const changeListeners = new Set<(changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void>();
  const chromeMock = {
    storage: {
      local: {
        get: vi.fn(async (key: string) => (data.has(key) ? { [key]: structuredClone(data.get(key)) } : {})),
        set: vi.fn(async (obj: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(obj)) data.set(k, structuredClone(v));
        }),
        remove: vi.fn(async (key: string) => void data.delete(key)),
      },
      onChanged: {
        addListener: vi.fn((fn: (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void) => void changeListeners.add(fn)),
        removeListener: vi.fn((fn: (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void) => void changeListeners.delete(fn)),
      },
    },
  };
  vi.stubGlobal('chrome', chromeMock);
  return {
    chromeMock,
    data,
    emit(changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area = 'local') {
      for (const fn of [...changeListeners]) fn(changes, area);
    },
    changeListeners,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('storage adapter — plain web (localStorage) fallback', () => {
  it('returns the fallback for missing keys and round-trips JSON values', async () => {
    const win = installWindow();
    expect(await storageGet('mvx_settings', { a: 1 })).toEqual({ a: 1 });
    await storageSet('mvx_settings', { quality: 'balanced', volume: 0.5 });
    expect(win.localStorage.store.get('mvx_settings')).toBe('{"quality":"balanced","volume":0.5}');
    expect(await storageGet('mvx_settings', { a: 1 })).toEqual({ quality: 'balanced', volume: 0.5 });
    // Falsy values stored on purpose must come back as stored, not as the fallback.
    await storageSet('zero', 0);
    expect(await storageGet('zero', 99)).toBe(0);
    await storageSet('flag', false);
    expect(await storageGet('flag', true)).toBe(false);
    await storageRemove('mvx_settings');
    expect(await storageGet('mvx_settings', { a: 1 })).toEqual({ a: 1 });
  });

  it('returns the fallback for corrupt JSON and never throws when storage throws', async () => {
    const win = installWindow();
    win.localStorage.setItem('broken', '{not json');
    expect(await storageGet('broken', 'fallback')).toBe('fallback');
    win.localStorage.setItem = () => {
      throw new Error('quota');
    };
    await expect(storageSet('x', 1)).resolves.toBeUndefined();
    win.localStorage.removeItem = () => {
      throw new Error('denied');
    };
    await expect(storageRemove('x')).resolves.toBeUndefined();
  });

  it('relays window storage events (other keys ignored, null key ignored, parsed JSON)', async () => {
    const win = installWindow();
    const seen: Array<Record<string, { newValue?: unknown; oldValue?: unknown }>> = [];
    const off = storageOnChanged((c) => seen.push(c));
    expect(win.listeners.size).toBe(1);
    const fire = (e: { key: string | null; newValue: string | null }) => win.listeners.forEach((fn) => fn(e));
    fire({ key: 'mvx_settings', newValue: '{"quality":"cinematic"}' });
    fire({ key: 'mvx_settings', newValue: 'raw-string' });
    fire({ key: 'mvx_settings', newValue: null });
    fire({ key: null, newValue: '{}' });
    expect(seen).toHaveLength(3);
    expect(seen[0]).toEqual({ mvx_settings: { newValue: { quality: 'cinematic' } } });
    expect(seen[1]).toEqual({ mvx_settings: { newValue: 'raw-string' } });
    expect(seen[2]).toEqual({ mvx_settings: { newValue: undefined } });
    off();
    expect(win.listeners.size).toBe(0);
  });
});

describe('storage adapter — chrome.storage.local preferred when present', () => {
  it('prefers chrome.storage.local over localStorage', async () => {
    const win = installWindow();
    const c = installChrome({ mvx_settings: { quality: 'performance' } });
    expect(await storageGet('mvx_settings', { quality: 'auto' })).toEqual({ quality: 'performance' });
    expect(c.chromeMock.storage.local.get).toHaveBeenCalledWith('mvx_settings');
    await storageSet('mvx_selected_character', 'goku');
    expect(win.localStorage.store.size).toBe(0);
    expect(c.data.get('mvx_selected_character')).toBe('goku');
    await storageRemove('mvx_settings');
    expect(await storageGet('mvx_settings', { quality: 'auto' })).toEqual({ quality: 'auto' });
  });

  it('returns the fallback when chrome.storage rejects', async () => {
    installWindow();
    const c = installChrome();
    c.chromeMock.storage.local.get.mockRejectedValueOnce(new Error('storage unavailable'));
    expect(await storageGet('mvx_x', 'fb')).toBe('fb');
    c.chromeMock.storage.local.set.mockRejectedValueOnce(new Error('quota'));
    await expect(storageSet('mvx_x', 1)).resolves.toBeUndefined();
    c.chromeMock.storage.local.remove.mockRejectedValueOnce(new Error('nope'));
    await expect(storageRemove('mvx_x')).resolves.toBeUndefined();
  });

  it('listens on chrome.storage.onChanged for the local area only, and unsubscribes', () => {
    installWindow();
    const c = installChrome();
    const seen: string[] = [];
    const off = storageOnChanged((changes) => seen.push(Object.keys(changes).join(',')));
    expect(c.changeListeners.size).toBe(1);
    c.emit({ mvx_meet_config: { newValue: { enabled: true } } }, 'local');
    c.emit({ mvx_meet_config: { newValue: { enabled: false } } }, 'sync');
    c.emit({ mvx_settings: { newValue: { quality: 'auto' } } }, 'local');
    expect(seen).toEqual(['mvx_meet_config', 'mvx_settings']);
    off();
    expect(c.changeListeners.size).toBe(0);
    c.emit({ mvx_settings: { newValue: {} } }, 'local');
    expect(seen).toHaveLength(2);
  });
});

describe('storage adapter — non-browser environment', () => {
  it('degrades gracefully with no chrome and no window', async () => {
    expect(await storageGet('mvx_anything', 'fallback')).toBe('fallback');
    await expect(storageSet('mvx_anything', { a: 1 })).resolves.toBeUndefined();
    await expect(storageRemove('mvx_anything')).resolves.toBeUndefined();
  });
});
