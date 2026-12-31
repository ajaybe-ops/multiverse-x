/* Persistence adapter: chrome.storage.local inside the extension, localStorage on plain web. */

type ChangeListener = (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>) => void;

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export async function storageGet<T>(key: string, fallback: T): Promise<T> {
  try {
    if (hasChromeStorage()) {
      const res = await chrome.storage.local.get(key);
      const v = res?.[key];
      return v === undefined ? fallback : (v as T);
    }
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export async function storageSet(key: string, value: unknown): Promise<void> {
  try {
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [key]: value });
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage failures (quota / private mode) must never break the studio.
  }
}

export async function storageRemove(key: string): Promise<void> {
  try {
    if (hasChromeStorage()) {
      await chrome.storage.local.remove(key);
      return;
    }
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function storageOnChanged(listener: ChangeListener): () => void {
  if (hasChromeStorage() && chrome.storage.onChanged) {
    const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      listener(changes);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }
  const handler = (e: StorageEvent) => {
    if (!e.key) return;
    listener({ [e.key]: { newValue: e.newValue ? safeParse(e.newValue) : undefined } });
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
