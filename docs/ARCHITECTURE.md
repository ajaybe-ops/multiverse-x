# Architecture — MULTIVERSE X

MULTIVERSE X is a Chrome Manifest V3 extension written in TypeScript. Everything runs locally in
the browser: MediaPipe WASM + models are bundled in the extension, character art is drawn
procedurally to canvases at runtime, and sound is synthesised with the Web Audio API. There is no
backend, no account, and no network request at runtime.

```
┌───────────────────────────── Chrome extension (dist/) ─────────────────────────────┐
│                                                                                     │
│  studio.html  ──► src/ui/studio.ts ──► Engine (src/engine/engine.ts)               │
│  popup.html   ──► src/ui/popup.ts        │                                          │
│  background.js ─ service worker          ├─ TrackingService  (MediaPipe Tasks Vision)│
│                                          ├─ FxScene × 2       (Three.js overlays)   │
│  meet.google.com tab                     ├─ BaseCompositor   (WebGL full-screen GLSL)│
│   ├─ meet-hook.js   (MAIN world)         ├─ SoundEngine      (Web Audio synthesis)  │
│   └─ meet-bridge.js (ISOLATED world)     └─ Renderer canvas ──► <canvas>            │
│         │                                                      │                    │
│         ▼ creates hidden iframe                                │                    │
│  meet-camera.html ──► src/meet/meet-camera.ts ──► second Engine instance            │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

## 1. Source layout

| Path | Responsibility |
|------|----------------|
| `src/engine/types.ts` | Shared type system (`CharacterDef`, `AbilityDef`, `GestureSpec`, `TrackingFrame`, `EngineSettings`, `MeetConfig`, `STORAGE_KEYS`…) and defaults |
| `src/characters/` | Data-driven roster: `helpers.ts` (builder helpers, `UNIVERSES`), seven universe modules, `index.ts` (`BUILTIN_CHARACTERS`, `BATTLE_PRESETS`) |
| `src/engine/custom.ts` | Forge data model: option catalogs, `buildCustomCharacter()` sanitising/clamping builder, 18 ability templates |
| `src/engine/gestures.ts` | `classifyHand()` (21 landmarks → sign), `buildHandFrame()` (zones), `matchGestureSpec()`, two-hand combos, `GestureController` state machine |
| `src/engine/tracking.ts` | `TrackingService`: loads Face / Hand / Pose / Selfie-Segmentation tasks, runs detection, caches last results per tracker, exposes status + delegate |
| `src/engine/art/*` | Procedural Canvas-2D art: heads, bodies, weapons, FX sprites, glow/mandala/speedline textures — all generated in code |
| `src/engine/shaders.ts`, `compositor.ts` | Full-screen GLSL compositor: grade/colour treatment, segmentation background replacement, background FX, screen flashes/domain overlays |
| `src/engine/fx-scene.ts`, `fx-utils.ts` | Per-fighter orthographic Three.js overlay scene: avatar sprites, auras, particles, ribbons, and all 18 effect renderers driven by `AbilityDef` |
| `src/engine/audio.ts` | `SoundEngine`: oscillator/noise/sub layers per ability and transformation, master + SFX gain |
| `src/engine/engine.ts` | `Engine` orchestrator: camera/demo feed → tracking → gesture controller → ability runtime → FX + compositor → canvas; stats, quality manager, battle logic, external-canvas (manual) mode for Meet |
| `src/engine/storage.ts` | `chrome.storage.local` adapter with `localStorage` fallback for plain web |
| `src/meet/meet-hook.ts` | MAIN-world `getUserMedia` patch on meet.google.com (built to `meet-hook.js` IIFE) |
| `src/meet/meet-bridge.ts` | ISOLATED-world content script: creates the hidden iframe, relays `mvx_meet_config` (built to `meet-bridge.js`) |
| `src/meet/meet-camera.ts`, `meet-camera.html` | Hidden iframe page running an `Engine` in manual mode; receives raw frames, returns processed `ImageBitmap`s |
| `src/ui/studio.ts`, `studio.css`, `forge.ts`, `demo-feed.ts` | Studio application (modes: Studio, Battle, Forge, Practice Lab), Forge controller, animated demo feed fallback when no camera is available |
| `src/ui/popup.ts`, `popup.css`, `popup.html` | Toolbar popup: legend picker, quality, mirror, Meet on/off, open studio |
| `src/background.ts` | Service worker: initialises default settings on install, keeps the `ON` badge in sync with the Meet switch, handles `mvx-open-studio` / `mvx-refresh-badge` messages (does not auto-open the Studio on install) |
| `public/` | `manifest.json`, icons, MediaPipe WASM runtime (`mediapipe/wasm/`), models (`models/`), all copied verbatim into `dist/` |
| `scripts/build.mjs` | Production build: Vite (pages + chunks + background) then esbuild IIFE bundles for the two content scripts, then manifest/dist checks |
| `scripts/verify-extension.mjs` | E2E verification of Studio + popup in real Chromium with the unpacked extension |
| `scripts/verify-meet.mjs` | Meet protocol harness (local document served at `https://meet.google.com/…`, real content scripts injected) |
| `scripts/package.mjs` | Creates and verifies `multiverse-x-extension.zip` (manifest at root) |

## 2. Rendering pipeline (one WebGL renderer)

`Engine` owns a single `THREE.WebGLRenderer` whose canvas is the output (the stage in Studio, or the
canvas streamed to Meet in the iframe).

1. **Source** — the webcam `<video>` (or the animated `DemoFeed` canvas when no camera exists, or
   the raw `ImageBitmap` fed by the Meet hook in manual mode).
2. **Tracking** (`TrackingService`) — time-gated MediaPipe passes produce a `TrackingFrame`:
   face landmarks + blendshapes (head pose, eye openness, mouth), two hands (21 landmarks each) with
   signs/zones, upper-body pose (shoulders, chest, hips, lean), and a segmentation mask.
   Staggered heavy mode cycles trackers across frames and reuses cached results so overlays stay
   stable. Model delegate is GPU by default and automatically CPU when GPU init fails (headless or
   unsupported GPUs); `?mp=cpu` / `?mp=gpu` force a delegate.
3. **Gesture** — `GestureController.update(frame, now)` emits `charge` / `cast` / `release` events
   according to each ability's `GestureSpec`; manual casts and holds go through the same ability
   runtime.
4. **Compositor** (`BaseCompositor`) — a full-screen fragment shader grades the camera image, applies
   the legend's palette/grade, blends background FX (arena backdrops, domains, speed fields) and
   segmentation background replacement, and screen-space flashes/shakes. Bypass skips this stage.
5. **FX overlay** (`FxScene`) — an orthographic Three.js scene per fighter: avatar layers
   (body/armor, head, hair/mask, eyes, weapon), aura billboards, ambient particles, lightning
   ribbons and effect emitters. Anchors follow the tracked face/pose/hand landmarks (head, shoulders,
   palm positions) with graceful fallback anchors when no body is detected. Each of the 18 effect
   kinds has its own renderer driven by ability colour, power, progress and origin.
6. **Battle mode** — two `FxScene`s rendered into scissored half-width viewports, one shared
   full-viewport `clashScene` overlay for cinematic collisions. Fighter B uses a second camera when
   available, otherwise a mirrored feed with autopilot abilities.

**Character data is declarative.** A `CharacterDef` names art layers (`art.head`, `art.body`,
aura, weapon, grade, background, particles), palette, transformation cinematic and 3 ability
definitions. The Forge produces the same shape through `buildCustomCharacter`, so custom legends
work everywhere built-ins do (Studio, Battle, Practice, Meet).

## 3. Ability runtime

- Hold-to-cast: charge phase then release with computed power; non-hold: fires after hold threshold.
- One active ability per fighter at a time; casting B ends A.
- Cooldown = `cooldownMs + durationMs` from cast time.
- Ability events are broadcast to UI/activity log with `fighter`, `index`, `name`, `phase`,
  `source` (`gesture` | `manual` | `clash` | `auto`) and `power`.
- Every ability has a `SoundSpec` (start/end frequency, waveform, noise, sub, duration, tremolo)
  rendered live by `SoundEngine`; the AudioContext unlocks on the first user gesture.

## 4. Tracking cadence & quality management

- Detection is time-gated: `intervalMs` = 45 ms (performance) / 36 ms (balanced) / 28 ms (cinematic),
  +25 ms when heavy tracking is on.
- **auto** quality starts at *balanced* (1280×720). If measured FPS stays < 24 twice it steps down to
  *performance* (854×480) and enables heavy tracking: each heavy pass runs a subset of trackers
  (pass 0: face + hands, pass 1: pose, pass 2: segmentation) while the others reuse cached results.
- FPS is computed from real wall-clock frame deltas, not the clamped simulation delta. `processMs`
  is measured work per frame; the first (cold) detection is excluded from the tracking time average.
- Stats (`fps`, `processMs`, `trackingMs`, `renderMs`, `width`, `height`, `quality`, `frames`,
  `dropped`) are shown truthfully in the Studio ticker and exported by the verification scripts.

## 5. Studio UI

Single page (`studio.html`) with a top bar (brand, mode tabs Studio / Battle / Forge / Practice Lab,
FPS + quality + resolution chips, bypass toggle, Meet toggle), a left universe rail, a legend
gallery with search, the central stage with HUD/wheel/transform overlay, and a right panel with tabs
**Legend**, **FX & Camera**, **Gestures**, **Meet**. State that matters (settings, selected legend,
customs, Meet config) persists through `src/engine/storage.ts` under the keys in `STORAGE_KEYS`, so
Studio, popup and every Meet tab stay in sync via `chrome.storage.onChanged`.

A debug/automation hook, `window.__mvx`, exposes the engine, UI state, Forge controller and helpers
(`equipCharacter`, `castAbility`, `activity`, `setMode`, `triggerClash`, …). The verification
scripts drive the UI through real clicks/keys and use `__mvx` only to observe.

## 6. Google Meet camera replacement

See [MEET.md](MEET.md) for the full protocol. In short:

- `meet-hook.js` (MAIN world, `document_start`) wraps `navigator.mediaDevices.getUserMedia` on
  `https://meet.google.com/*`. The returned stream keeps the original audio tracks untouched and
  replaces the video track with `canvas.captureStream(30)`.
- A `MediaStreamTrackProcessor` reads raw `VideoFrame`s → `createImageBitmap` → transferred to the
  hidden extension iframe. With the bridge off (or not ready) the raw bitmap is drawn straight to
  the sink canvas, so Meet always gets a live camera.
- `meet-bridge.js` (ISOLATED world) creates the hidden `meet-camera.html` iframe (2×2 px, opacity
  0.001, `pointer-events: none`, still in the layout so rAF runs) and relays `mvx_meet_config` from
  `chrome.storage.local`.
- The iframe runs a second `Engine` in manual mode (`attachExternalCanvas` + `startManual`): each
  raw bitmap becomes the engine's input frame, and the processed output is returned as an
  `ImageBitmap` to the hook. Switching the config to `enabled: false` makes the hook draw raw
  frames again immediately — no renegotiation of the Meet track.

## 7. Build & packaging

`scripts/build.mjs` runs Vite (multi-page: `studio.html`, `popup.html`, `meet-camera.html`,
`background.ts`) with `base: './'` and then bundles `meet-hook.ts` and `meet-bridge.ts` with esbuild
as self-contained IIFEs (content scripts cannot be ES modules). It copies/validates the manifest and
fails if any file referenced by the manifest is missing. `scripts/package.mjs` zips the contents of
`dist/` (manifest at archive root) — with .NET `ZipArchive` on Windows and the `zip` CLI elsewhere —
writing every entry with an explicit relative, forward-slash name. It then re-opens the archive,
verifies every dist file is present and nothing else is, and records size + SHA-256.

## 8. Testing strategy

| Layer | Tool | What it covers |
|-------|------|----------------|
| Pure logic | Vitest (`tests/*.test.ts`, 71 tests) | Hand classification from synthetic landmarks, zones, two-hand combos, gesture controller state machine, roster integrity (31 legends / 93 abilities), custom builder sanitising/clamping, storage adapter fallbacks, FX colour/line helpers |
| Real extension UI | Playwright + Chromium (`scripts/verify-extension.mjs`, 43 checks) | Unpacked extension loads, models boot, gallery/universes/search, equipping + transform cinematic, abilities via keys/cards/panel, cooldown blocking, bypass, FX settings persistence, battle presets/clash/autos/swap, practice drills, Forge create/edit/save/delete, popup + storage sync, runtime errors, benchmark samples, screenshots |
| Meet integration | Playwright + Chromium (`scripts/verify-meet.mjs`, 16 checks) | Real manifest content scripts at `https://meet.google.com/…` (document fulfilled locally), hook + hidden iframe, raw vs processed frame signatures, engine/Meet stream match, live legend switch, toggle-off immediate raw restore, audio passthrough, track stability |

What automated verification **cannot** do here is covered honestly in
[BENCHMARKS.md](BENCHMARKS.md) §Limitations: a live Google Meet call, a real human hand in front of a
real webcam, and a physical second camera.
