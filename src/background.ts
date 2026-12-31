/* MV3 service worker: initialises defaults and keeps the Meet toggle badge in sync. */
import { DEFAULT_SETTINGS, STORAGE_KEYS, type EngineSettings, type MeetConfig } from './engine/types';

const DEFAULT_MEET: MeetConfig = {
  enabled: false,
  characterId: 'iron-man',
  quality: 'auto',
  mirror: true,
  backgroundFx: true,
  segmentationEnabled: true,
  showSkeleton: false,
  stamp: 0,
};

async function refreshBadge(): Promise<void> {
  try {
    const res = await chrome.storage.local.get(STORAGE_KEYS.meetConfig);
    const cfg = (res?.[STORAGE_KEYS.meetConfig] as MeetConfig | undefined) ?? DEFAULT_MEET;
    await chrome.action.setBadgeBackgroundColor({ color: cfg.enabled ? '#22c55e' : '#64748b' });
    await chrome.action.setBadgeText({ text: cfg.enabled ? 'ON' : '' });
  } catch {
    // ignore
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const cur = await chrome.storage.local.get([STORAGE_KEYS.settings, STORAGE_KEYS.meetConfig, STORAGE_KEYS.customCharacters]);
    const patch: Record<string, unknown> = {};
    if (cur[STORAGE_KEYS.settings] === undefined) {
      patch[STORAGE_KEYS.settings] = { ...DEFAULT_SETTINGS, ...({} as Partial<EngineSettings>) };
    }
    if (cur[STORAGE_KEYS.meetConfig] === undefined) patch[STORAGE_KEYS.meetConfig] = DEFAULT_MEET;
    if (cur[STORAGE_KEYS.customCharacters] === undefined) patch[STORAGE_KEYS.customCharacters] = [];
    if (Object.keys(patch).length) await chrome.storage.local.set(patch);
  } catch {
    // ignore
  }
  await refreshBadge();
});

chrome.runtime.onStartup.addListener(() => {
  void refreshBadge();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEYS.meetConfig]) void refreshBadge();
});

chrome.runtime.onMessage.addListener((msg: { type?: string }, _sender, sendResponse) => {
  if (msg?.type === 'mvx-open-studio') {
    chrome.tabs.create({ url: chrome.runtime.getURL('studio.html') }).then(
      () => sendResponse({ ok: true }),
      () => sendResponse({ ok: false }),
    );
    return true;
  }
  if (msg?.type === 'mvx-refresh-badge') {
    refreshBadge().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
