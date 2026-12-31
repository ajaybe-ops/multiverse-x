# Setup & usage — MULTIVERSE X

## 1. What you need

- **Google Chrome 116 or newer** (or any Chromium-based browser that supports Manifest V3, the
  `world: "MAIN"` content-script key, and `MediaStreamTrackProcessor`; desktop Chrome is the tested
  target).
- A webcam and microphone for live use. Without a camera the Studio falls back to an animated
  **Demo Feed** so you can still explore every legend and effect.
- No account, no server, no API key. Models, WASM runtime, art and sounds ship inside the extension.

## 2. Install (Load Unpacked)

### Option A — use the release ZIP

1. Download `multiverse-x-extension.zip` from the
   [latest GitHub Release](https://github.com/ajaybe-ops/multiverse-x/releases/latest) (optionally
   verify it with the attached `SHA256SUMS.txt`). Building from source? Run `npm run package` after
   `npm run build` to create the same archive in the project root.
2. Unzip it into an **empty, permanent folder** (for example `C:\Tools\multiverse-x-extension`).
   The folder must contain `manifest.json` at its top level — not a nested `dist` folder.
3. Open `chrome://extensions` in Chrome.
4. Turn on **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder.
6. MULTIVERSE X appears in the list. Pin it from the puzzle-piece menu so the toolbar icon is
   visible. Clicking the icon opens the popup; clicking **Open the Studio** (or the gear / options
   entry) opens the full Studio in a new tab.

### Option B — from source (this repository)

```powershell
npm install          # if node_modules is missing (uses --legacy-peer-deps on npm 7+ if needed)
npm run build        # typecheck-free production build into dist/
```

Then load the **`dist/`** folder unpacked as in steps 3–6 above. `dist/` already contains the
MediaPipe WASM runtime, models, icons and pages.

### First run

- Click the MULTIVERSE X toolbar icon and press **Open the Studio** in the popup (or right-click the
  icon → **Options**) to open the Studio tab. The service worker initialises default settings and
  keeps the toolbar badge (`ON`) in sync with the Meet switch.
- Chrome asks for **camera and microphone permission** for the extension origin — click **Allow**.
- The very first boot downloads nothing, but it does compile/initialise the MediaPipe WASM graph
  and four models from disk. On a typical laptop this takes ~3–25 seconds (on the 2-core test
  machine it was 14–27 s across runs, with the page main thread blocked for most of it). It is
  cached by the browser after the first load; the top bar tracker chips turn green as each model
  becomes ready.
- If the camera is missing or denied, the Studio shows `DEMO FEED` and keeps working.

## 3. Studio tour

| Area | What it does |
|------|--------------|
| **Top bar** | Mode tabs **Studio / Battle / Forge / Practice Lab**; live FPS, quality preset and resolution chips; **bypass** toggle (show raw camera); **Meet: LIVE/OFF** toggle |
| **Left rail** | Universe filter with legend counts: All, Marvel (8), DC (6), Dragon Ball (4), Naruto (4), JJK (3), Demon Slayer (3), One Piece (3), Custom (your saved legends) |
| **Gallery** | Searchable legend cards. Click a card to equip the legend, play its transformation cinematic and load its three abilities |
| **Stage** | Live transformed camera with avatar, aura, HUD, gesture readout, ability wheel and transformation overlay |
| **Right panel → Legend** | Hero card, bio, signature quote, the three abilities with their gestures and **Cast** buttons, transformation replay |
| **Right panel → FX & Camera** | Quality (Auto / Perf / Balanced / Cinematic), mirror, tracking on/off, background segmentation, background FX, tracking skeleton, studio HUD, sound on/off, master & SFX volume |
| **Right panel → Gestures** | The 12-sign gesture codex (highlights the sign recognised live), the three mapped abilities, and a live tracker/performance readout |
| **Right panel → Meet** | Meet on/off, mirror Meet output, processed/raw switch, live status of the Meet bridge, quick instructions |

### Keyboard shortcuts

| Key | Action |
|-----|--------|
| `1` `2` `3` | Cast ability 1 / 2 / 3 of the current legend |
| `B` | Toggle camera bypass (raw camera ↔ transformed) |
| `T` | Replay the transformation cinematic |
| `M` | Toggle MULTIVERSE X on Google Meet (same as the popup switch) |

Typing in a text field never triggers shortcuts.

### Gestures

Show a hand sign to the camera and hold it briefly (~0.15 s). Hold-to-cast abilities (ring on the
card) charge while you hold the sign and fire when you drop it. Full rules, zone definitions and the
gesture map for all 31 legends are in [GESTURES.md](GESTURES.md). The **Practice Lab** mode walks
you through your current legend's three gestures and only credits gesture-driven casts.

### Battle mode

- Pick Fighter A and Fighter B, or click one of the six preset match-ups (Doom vs Iron Man, Goku vs
  Superman, Gojo vs Sukuna, …). **Swap** exchanges sides.
- Each fighter has an independent camera slot. With only one camera, Fighter 2 mirrors Fighter 1's
  feed; the **2nd Camera** button requests a second video input when one exists (the headless test
  machine has none, so the "only one camera detected" fallback toast is what was verified).
- **CLASH!** fires both fighters' cinematic abilities into a shared full-frame collision overlay
  with screen shake and banner. Clashes also run on a timer while Battle mode is active, and
  Fighter B's autopilot casts abilities periodically. Score chips count casts for A and B.

### Forge — custom character creator

Open **Forge** in the top bar. The left panel edits and the stage previews live (after a 45 ms
debounce); the right panel lists your saved legends.

- **Identity**: name, title, three colours (primary, secondary, glow) + hair colour.
- **Look**: 9 masks, 6 hairstyles, 10 armor/body suits, 9 weapons, 12 auras.
- **Transformation**: name, tagline and one of 11 cinematic styles (aura eruption, armor manifest,
  mask assembly, …).
- **Abilities**: three slots, each with its own name, 18 effect types, gesture sign (12 options),
  zone and hold-to-cast toggle.
- **Save & Equip** persists to `chrome.storage.local` (`mvx_custom_characters`), adds the legend to
  the **Custom** universe and equips it with its transformation. **Test transformation** replays the
  cinematic; **New** resets the form; **Delete** removes a saved legend (built-ins can't be deleted).
- Custom legends can be selected in Battle, Practice Lab and for Google Meet.

### Popup

The toolbar popup offers a legend picker (grouped by universe), quality preset, mirror toggle and
the big **Use in Google Meet** switch. Changes are written to `chrome.storage.local` and are picked
up live by any open Studio tab and every open Meet tab.

## 4. Using it in Google Meet

1. Open <https://meet.google.com> and join or start a meeting.
2. With the extension installed, the page automatically receives the patched camera (content
   scripts run at `document_start`). The first time, allow camera/mic for Meet as usual.
3. Before enabling the bridge, Meet sees your raw camera. Open the MULTIVERSE X popup (or the Meet
   tab in the Studio), choose a legend and flip **Use in Google Meet** on. Within roughly a second
   Meet's camera tile switches to your transformed legend — no need to re-select a device.
4. Flip the switch off to return to your raw camera instantly. Your microphone/audio is never
   modified.
5. Tabs opened **before** installing/reloading the extension don't have the content scripts —
   reload the Meet tab once.

Full details, protocol and limitations are in [MEET.md](MEET.md).

## 5. Permissions explained

| Permission | Why it is needed |
|------------|------------------|
| `storage` | Save settings, the chosen legend, custom legends and the Meet bridge config in `chrome.storage.local` |
| `https://meet.google.com/*` (host) | Inject the two content scripts and expose the hidden camera iframe to Meet tabs only |
| Camera / microphone | Requested at runtime by the Studio page (`getUserMedia`); the microphone is only used by Meet, MULTIVERSE X passes audio through untouched |
| `script-src 'self' 'wasm-unsafe-eval'` (CSP) | Needed to instantiate the bundled MediaPipe WebAssembly runtime; no remote scripts are loaded |

## 6. Troubleshooting

| Symptom | Fix |
|---------|-----|
| Studio shows **DEMO FEED** | Camera permission was denied, or no camera is attached. Click the camera icon in the address bar → Allow → reload the Studio tab |
| Trackers stay amber / never ready | Check `chrome://extensions` → MULTIVERSE X → service worker / errors; on machines without GPU acceleration MediaPipe falls back to CPU automatically. Cold start can take 25 s+ on slow dual-core laptops. Open `studio.html?mp=cpu` to force the CPU delegate or `?mp=gpu` to force GPU |
| Low FPS (e.g. 5–15 fps) | Expected on weak CPUs without GPU delegate. Pick **Perf** in FX & Camera (854×480 + staggered heavy tracking), or reduce trackers: turn off *Background segmentation* or *Face, hand & pose tracking* |
| Gesture doesn't fire | Hold the sign ~0.2 s; check the Gestures tab highlights the sign you intend. Some abilities need a zone (raised / near face / chest). If the card shows a recharge ring it is on cooldown |
| Meet still shows raw camera | Make sure the Meet switch is ON (`MEET: LIVE` in Studio, `ON — live as …` in popup) and the tab was loaded/reloaded after the extension was installed or rebuilt. Open the Studio → Meet tab to see the bridge status line (`enabled / character / quality`) |
| Meet tile is black | Wait a few seconds after joining (the hidden engine loads four models before its first processed frame; 10–22 s cold in our runs on the test laptop, and raw frames keep flowing meanwhile). Reload the Meet tab if the extension was rebuilt |
| Meeting audio missing | The bridge only replaces the video track; if audio is missing check Meet's own microphone permission and device selection |
| Extension fails to load | Ensure the folder you selected contains `manifest.json` at its root. If you edited code, run `npm run build` first or unzip `multiverse-x-extension.zip` again |
| Popup/Studio out of sync | They share `chrome.storage.local`; changes propagate via `chrome.storage.onChanged`. If a tab was restored from a crash reload it |

## 7. Rebuild, verify, package (for developers)

```powershell
npm run typecheck     # tsc --noEmit over src/ and tests/
npm test              # Vitest: 5 files, 71 tests
npm run build         # Vite + esbuild content scripts → dist/
npm run verify        # real Chromium: studio+popup (43 checks) then Meet harness (16 checks)
npm run package       # dist/ → multiverse-x-extension.zip (manifest at root) + verification report
npm run all           # everything above, in order
```

Verification needs Playwright's Chromium (or set `CHROME_PATH` to a Chrome/Chromium binary). The
scripts pick Playwright's cached `chromium-*` build under `%LOCALAPPDATA%\ms-playwright`
automatically. Set `HEADED=1` to watch the run in a visible window. Results, benchmark samples and
screenshots are written to `docs/verification/`; see [BENCHMARKS.md](BENCHMARKS.md).

After rebuilding, go to `chrome://extensions` and press the **reload** icon on MULTIVERSE X, then
reload any open Meet tab so the new content scripts are injected.
