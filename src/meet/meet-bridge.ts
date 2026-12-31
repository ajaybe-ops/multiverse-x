/* ISOLATED-world bridge for meet.google.com.
 * Creates the hidden extension iframe that hosts the MULTIVERSE X camera engine and
 * relays config changes from chrome.storage.local to the MAIN-world hook.
 */
export {};

const IFRAME_ID = 'mvx-meet-camera-frame';
const STORAGE_KEY = 'mvx_meet_config';

interface BridgeConfig {
  enabled: boolean;
  characterId?: string;
  [k: string]: unknown;
}

const DEFAULT_CONFIG: BridgeConfig = { enabled: false, characterId: 'iron-man' };

function postConfigToPage(config: BridgeConfig): void {
  try {
    window.postMessage({ source: 'mvx-bridge', type: 'config', config }, '*');
  } catch {
    // ignore
  }
}

function postConfigToIframe(config: BridgeConfig): void {
  try {
    const frame = document.getElementById(IFRAME_ID) as HTMLIFrameElement | null;
    frame?.contentWindow?.postMessage({ source: 'mvx-bridge', type: 'config', config }, '*');
  } catch {
    // ignore
  }
}

function ensureIframe(): HTMLIFrameElement {
  const existing = document.getElementById(IFRAME_ID) as HTMLIFrameElement | null;
  if (existing) return existing;
  const frame = document.createElement('iframe');
  frame.id = IFRAME_ID;
  frame.src = chrome.runtime.getURL('meet-camera.html');
  frame.allow = 'camera; microphone; autoplay; display-capture';
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  frame.title = 'MULTIVERSE X camera engine';
  // Keep it inside the layout (not display:none) so requestAnimationFrame and canvas
  // capture stay active, but make it effectively invisible to the user.
  frame.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'width:2px',
    'height:2px',
    'border:0',
    'opacity:0.001',
    'pointer-events:none',
    'z-index:-2147483647',
  ].join(';');
  const parent = document.documentElement || document.head || document.body;
  if (parent) parent.appendChild(frame);
  else window.addEventListener('DOMContentLoaded', () => (document.documentElement || document.body).appendChild(frame), { once: true });
  return frame;
}

async function loadConfig(): Promise<BridgeConfig> {
  try {
    const res = await chrome.storage.local.get(STORAGE_KEY);
    const cfg = res?.[STORAGE_KEY] as BridgeConfig | undefined;
    return cfg ? { ...DEFAULT_CONFIG, ...cfg } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

let current: BridgeConfig = { ...DEFAULT_CONFIG };

async function refresh(): Promise<void> {
  current = await loadConfig();
  postConfigToPage(current);
  postConfigToIframe(current);
}

window.addEventListener('message', (ev: MessageEvent) => {
  const data = ev.data as { source?: string; type?: string } | null;
  if (!data || typeof data !== 'object') return;
  if (data.source === 'mvx-camera' && data.type === 'ready') {
    // The iframe is alive; (re)send the latest config to both the hook and the iframe.
    postConfigToPage(current);
    postConfigToIframe(current);
  }
});

ensureIframe();
void refresh();

if (chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) {
      current = { ...DEFAULT_CONFIG, ...(changes[STORAGE_KEY].newValue as BridgeConfig | undefined) };
      postConfigToPage(current);
      postConfigToIframe(current);
    }
  });
}

// Also listen for direct page messages from the studio/Meet? None needed: all state lives
// in chrome.storage.local so popup, studio and all Meet tabs stay in sync.
