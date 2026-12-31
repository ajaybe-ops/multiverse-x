/* Extension popup: quick Meet bridge toggle + legend picker. */
import { BUILTIN_CHARACTERS, UNIVERSES, charactersByUniverse } from '../characters';
import { getCharacterHeadThumb } from '../engine/art';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  type CharacterDef,
  type EngineSettings,
  type MeetConfig,
  type QualityPreset,
} from '../engine/types';
import { storageGet, storageSet } from '../engine/storage';

const meetCard = document.getElementById('meet-card') as HTMLElement;
const meetToggle = document.getElementById('meet-toggle') as HTMLInputElement;
const meetState = document.getElementById('meet-state') as HTMLElement;
const meetHint = document.getElementById('meet-hint') as HTMLElement;
const charSelect = document.getElementById('char-select') as HTMLSelectElement;
const qualitySelect = document.getElementById('quality-select') as HTMLSelectElement;
const mirrorToggle = document.getElementById('mirror-toggle') as HTMLInputElement;
const thumbCanvas = document.getElementById('char-thumb') as HTMLCanvasElement;
const charName = document.getElementById('char-name') as HTMLElement;
const charTitle = document.getElementById('char-title') as HTMLElement;
const charAbility = document.getElementById('char-ability') as HTMLElement;
const openStudio = document.getElementById('open-studio') as HTMLButtonElement;

let customs: CharacterDef[] = [];
let settings: EngineSettings = { ...DEFAULT_SETTINGS };
let config: MeetConfig = {
  enabled: false,
  characterId: 'iron-man',
  customCharacter: null,
  quality: 'auto',
  mirror: false,
  backgroundFx: true,
  segmentationEnabled: true,
  showSkeleton: false,
  stamp: 0,
};

function findCharacter(id: string): CharacterDef {
  return (
    BUILTIN_CHARACTERS.find((c) => c.id === id) ??
    customs.find((c) => c.id === id) ??
    BUILTIN_CHARACTERS[0]
  );
}

function fillCharacterSelect(): void {
  charSelect.replaceChildren();
  for (const u of UNIVERSES) {
    const list = charactersByUniverse(u.id, customs);
    if (!list.length) continue;
    const og = document.createElement('optgroup');
    og.label = u.name;
    for (const c of list) og.append(new Option(c.name, c.id));
    charSelect.append(og);
  }
  charSelect.value = config.characterId;
}

function renderPreview(): void {
  const def = findCharacter(config.characterId);
  const ctx = thumbCanvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, thumbCanvas.width, thumbCanvas.height);
    const src = getCharacterHeadThumb(def);
    ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  charName.textContent = def.name;
  charTitle.textContent = `${def.title} · ${def.abilities.length} abilities`;
  charAbility.textContent = `✋ ${def.abilities[0]?.gesture.label ?? '—'}`;
  document.documentElement.style.setProperty('--accent', def.colors.primary);
}

function renderState(): void {
  meetCard.classList.toggle('live', config.enabled);
  meetToggle.checked = config.enabled;
  const def = findCharacter(config.characterId);
  meetState.textContent = config.enabled ? `ON — live as ${def.name}` : 'OFF — raw camera';
  qualitySelect.value = config.quality;
  mirrorToggle.checked = config.mirror;
  renderPreview();
}

async function persist(): Promise<void> {
  config.stamp = Date.now();
  const def = findCharacter(config.characterId);
  config.customCharacter = def.custom ? def : null;
  await storageSet(STORAGE_KEYS.meetConfig, config);
  await storageSet(STORAGE_KEYS.selectedCharacter, def.id);
  // Keep the studio's own settings in sync with quality changes made here.
  await storageSet(STORAGE_KEYS.settings, { ...settings, quality: config.quality, mirrorMeet: config.mirror });
  renderState();
}

function wire(): void {
  meetToggle.addEventListener('change', () => {
    config.enabled = meetToggle.checked;
    void persist();
  });
  charSelect.addEventListener('change', () => {
    config.characterId = charSelect.value;
    void persist();
  });
  qualitySelect.addEventListener('change', () => {
    config.quality = qualitySelect.value as QualityPreset;
    void persist();
  });
  mirrorToggle.addEventListener('change', () => {
    config.mirror = mirrorToggle.checked;
    void persist();
  });
  openStudio.addEventListener('click', () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
        void chrome.tabs.create({ url: chrome.runtime.getURL('studio.html') });
      } else {
        window.open('../studio.html', '_blank', 'noopener');
      }
    } catch {
      window.open('../studio.html', '_blank', 'noopener');
    }
    window.close();
  });
}

async function checkActiveTab(): Promise<void> {
  try {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tabs[0]?.url ?? '';
    if (url.includes('meet.google.com')) {
      meetHint.textContent = 'Meet tab detected — this toggle applies instantly to your call. No reload needed.';
    }
  } catch {
    // tabs permission may hide the URL; the default hint stays.
  }
}

async function boot(): Promise<void> {
  const [storedSettings, storedCustoms, storedMeet, selected] = await Promise.all([
    storageGet<Partial<EngineSettings>>(STORAGE_KEYS.settings, {}),
    storageGet<CharacterDef[]>(STORAGE_KEYS.customCharacters, []),
    storageGet<MeetConfig | null>(STORAGE_KEYS.meetConfig, null),
    storageGet<string>(STORAGE_KEYS.selectedCharacter, 'iron-man'),
  ]);
  settings = { ...DEFAULT_SETTINGS, ...(storedSettings ?? {}) };
  customs = Array.isArray(storedCustoms) ? storedCustoms.filter((c) => c && c.universe === 'custom') : [];
  const saved = storedMeet;
  config = {
    enabled: Boolean(saved?.enabled),
    characterId: saved?.characterId ?? selected ?? 'iron-man',
    customCharacter: saved?.customCharacter ?? null,
    quality: saved?.quality ?? settings.quality,
    mirror: saved?.mirror ?? settings.mirrorMeet,
    backgroundFx: saved?.backgroundFx ?? settings.backgroundFx,
    segmentationEnabled: saved?.segmentationEnabled ?? settings.segmentationEnabled,
    showSkeleton: saved?.showSkeleton ?? settings.showSkeleton,
    stamp: saved?.stamp ?? 0,
  };
  if (!findCharacter(config.characterId)) config.characterId = 'iron-man';
  fillCharacterSelect();
  wire();
  renderState();
  void checkActiveTab();
}

void boot();
