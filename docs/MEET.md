# Google Meet camera replacement — MULTIVERSE X

MULTIVERSE X can make your transformed legend the **actual camera source** Google Meet receives,
while your microphone/audio passes through untouched and you can flip back to the raw camera at any
moment without re-selecting a device.

Everything is local: no server, no virtual camera driver, no Meet account access beyond the
content scripts on `https://meet.google.com/*`.

## 1. How it works

| Piece | World | File | Role |
|-------|-------|------|------|
| Hook | `MAIN` (page), `document_start` | `meet-hook.js` (from `src/meet/meet-hook.ts`) | Patches `navigator.mediaDevices.getUserMedia`. Returns a `MediaStream` whose video track is `canvas.captureStream(30)` from a 2D sink canvas (sized to the camera, cover-fit), plus the **original audio tracks, untouched** |
| Bridge | `ISOLATED` (extension), `document_start` | `meet-bridge.js` (from `src/meet/meet-bridge.ts`) | Creates the hidden extension iframe `#mvx-meet-camera-frame` (`meet-camera.html`, 2×2 px, `opacity: 0.001`, `pointer-events: none`, kept in layout so rAF/capture stay alive) and relays `chrome.storage.local` → page |
| Camera engine | Extension iframe | `meet-camera.html` + `src/meet/meet-camera.ts` | A second `Engine` instance in manual mode (`attachExternalCanvas` + `startManual`). For each raw frame it draws the bitmap into a scratch canvas, runs `renderOnce()`, and returns the processed WebGL canvas as an `ImageBitmap` |

### Frame flow

```
Meet calls navigator.mediaDevices.getUserMedia({ video, audio })
        │  (patched by meet-hook.js)
        ▼
original camera MediaStream ──► audio tracks ──────────────► passed straight into the returned stream
        │
        ▼ video track
MediaStreamTrackProcessor → VideoFrame → createImageBitmap(videoFrame) → ImageBitmap (transfer)
        │  postMessage { source:'mvx-hook', type:'frame', id, epoch, width, height, bitmap }  [transfer]
        ▼
hidden iframe meet-camera.html  →  Engine.renderOnce()  →  createImageBitmap(stage canvas)
        │  postMessage { source:'mvx-camera', type:'processed', id, epoch, bitmap }  [transfer]
        ▼
meet-hook draws the processed bitmap onto the sink canvas (cover-fit, 1280×720)
        │
        ▼
sink canvas.captureStream(30) video track + original audio tracks  →  MediaStream returned to Meet
```

- **Bridge off, iframe not ready, or pipeline saturated**: the hook draws the raw frame straight
  onto the sink canvas. Meet always receives live video; enabling the bridge later simply swaps
  which frames are drawn — the `MediaStreamTrack` Meet already holds never changes.
- **Backpressure**: at most 2 processed frames are in flight (`MAX_IN_FLIGHT = 2`); extra raw frames
  are dropped (not shown as raw) while waiting, and requests older than 2.5 s are reaped so a stuck
  iframe can never freeze the camera.
- **Stale frames**: every config toggle bumps an `epoch`; processed frames from an older epoch (or
  with an id ≤ the last drawn id) are discarded and their bitmaps closed.
- **Fallback**: without `MediaStreamTrackProcessor` the hook samples the raw track through a
  detached `<video>` at 30 Hz and uses the same sink.
- **Reconnects**: if Meet calls `getUserMedia` again (device switch/reconnect) a fresh sink is
  created and the previous raw source track is stopped.

### Messages (all on `window`, `postMessage(..., '*')`)

| From → To | `source` | `type` | Payload | Meaning |
|-----------|----------|--------|---------|---------|
| bridge → hook, bridge → iframe | `mvx-bridge` | `config` | `config` | Latest `MeetConfig` from storage |
| iframe → parent | `mvx-camera` | `ready` | — | Engine created; hook/bridge resend config |
| iframe → parent | `mvx-camera` | `bye` | — | Page unloading; hook marks iframe not ready |
| hook → iframe | `mvx-hook` | `frame` | `id, epoch, width, height, bitmap` (transferred) | Raw frame to process |
| iframe → hook | `mvx-camera` | `processed` | `id, epoch, bitmap` (transferred) | Processed frame to draw |
| iframe → hook | `mvx-camera` | `processed-error` | `id, epoch` | Frame failed; request slot freed |
| hook → iframe | `mvx-hook` | `config` | `config` | Echo so the iframe stays in sync |
| iframe → parent | `mvx-camera` | `config-ack` | `characterId, enabled` | Diagnostics only |

### Stored configuration — `chrome.storage.local` key `mvx_meet_config`

```jsonc
{
  "enabled": true,               // false → Meet receives the raw camera frames
  "characterId": "iron-man",     // built-in or custom legend id
  "customCharacter": null,       // full CharacterDef when a custom legend is selected
  "quality": "auto",             // performance | balanced | cinematic | auto
  "mirror": true,                // mirror the transformed image
  "backgroundFx": true,          // arena backdrops, domains, speed fields
  "segmentationEnabled": true,   // background replacement
  "showSkeleton": false,         // debug landmarks
  "stamp": 1730000000000         // Date.now() on every write so listeners always fire
}
```

The Studio top-bar Meet button (or `M`), the Studio → Meet tab, and the popup switch all write this
key. The bridge listens to `chrome.storage.onChanged` and forwards changes to the hook and iframe,
and the iframe applies the same config to its own engine (so the quality/mirror/background
settings in *FX & Camera* are what Meet gets).

## 2. Using it in a real call

1. Install/load the extension (`dist/` or the ZIP) — see [SETUP.md](SETUP.md).
2. Open <https://meet.google.com>, join a meeting or start one. Allow camera & microphone.
   - If the tab was already open **before** installing or reloading the extension, reload it once:
     content scripts only inject into documents loaded while the extension is enabled.
3. Meet's camera tile now shows your raw camera (the bridge defaults to `enabled: false`).
4. Open the MULTIVERSE X popup (or Studio → **Meet** tab), choose a legend, flip **Use in Google
   Meet** on. The stored config changes → bridge → hook, and within about a second Meet's tile shows
   your legend.
5. Flip the switch off at any time to return to the raw camera instantly. Changing the legend,
   quality or mirroring while live updates the output in place.
6. Audio is never routed through the canvas: the original microphone track object is placed into
   the returned stream unchanged.

**Diagnostics in the Studio → Meet tab**: a status card shows when the bridge is `enabled /
disabled`, which legend, quality, mirror, bgFx and mask settings the Meet engine has, plus the
character/quality of connected Meet tabs (reported by the iframe via `config-ack`).

## 3. What was verified — and how

A live Google Meet call needs an interactive Google sign-in and cannot be automated here. Instead,
`scripts/verify-meet.mjs` runs the **real built extension** in Chromium and navigates to
`https://meet.google.com/mvx-harness`, where Playwright's `context.route` fulfils the document
request with a local harness page. Because the URL matches the manifest, **Chrome itself injects the
actual `meet-hook.js` and `meet-bridge.js`** at `document_start` exactly as on Meet. The harness page
then calls `navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true })`
— the real patched function — draws the returned stream into a `<video>`, and samples 64×36 RGB
luminance grids from it. The hidden iframe runs the real MediaPipe + Three.js engine on a fake
camera device.

Final run (Chromium 159 headless, Windows, Intel i3-10110U, fake camera/microphone devices):

| Check | Result |
|-------|--------|
| Service worker + manifest content scripts | `meet-hook.js` injected in MAIN world (`window.__mvxHooked === true`), hidden iframe `chrome-extension://<id>/meet-camera.html` rendered at 2×2 px, `opacity 0.001`, `pointer-events: none` |
| Hidden engine boots | initialised **411 ms** after navigation (MediaPipe models keep loading in the background) |
| `getUserMedia` result | 1 live video track (1280×720 canvas capture, `contentHint: "motion"`) + 1 live audio track ("Fake Default Audio Input"), 2 tracks total |
| Phase A — bridge OFF (raw) | preview 1280×720 live, mean RGB `[5.4, 145.4, 2.1]` (Chromium fake camera test pattern), 4/4 distinct sampled frames, self-diff 0.25 |
| Phase B — bridge ON (Iron Man) | iframe processed its first 5 frames **10.0 s** after enabling (cold MediaPipe model load on CPU delegate); preview mean RGB `[75.2, 42, 36.9]`; **grid difference vs raw = 32.9** (0–255 scale, max channel shift 103.4); 8/8 distinct frames |
| Meet stream matches the engine | engine canvas 960×540 mean RGB `[76.1, 43, 37.9]` vs Meet preview `[75.5, 42.3, 37.2]` → grid difference **0.81** |
| Trackers in the Meet iframe | face / hands / pose / segmentation all `ready` (CPU delegate); 45 frames processed during the run; segmentation raw = true (fake camera has no face/hands) |
| Live legend switch (Iron Man → Goku) | config → iframe character `goku`, +4 processed frames in **205 ms** |
| Phase C — toggle OFF | config relayed in **518 ms**, engine processed **0** further frames, preview mean RGB `[5.6, 145.5, 2.2]`, grid difference vs raw **1.17**, vs processed **32.68**, 6/6 distinct frames |
| Audio passthrough | audio track id unchanged after 2 toggles, `readyState: live`, `muted: false`, `enabled: true` |
| Video track stability | same canvas-captured video track (`5dbade96…`) still live after 2 toggles |
| Total harness run | 23.3 s (navigation → checks → report) |
| Runtime errors | 0 page errors, 0 console errors (4 benign MediaPipe "Created TensorFlow Lite XNNPACK delegate" info lines), 0 engine/tracker errors |

Full evidence: [`docs/verification/meet.json`](verification/meet.json), screenshot
[`docs/verification/06-meet-harness.png`](verification/06-meet-harness.png), and the 16 console
`PASS` lines from `npm run verify:meet`.

### Interpretation and honest limits

- **Verified**: the real manifest injection path, the patched `getUserMedia`, raw ↔ processed
  switching on a single stable video track, audio passthrough, legend switching via storage, and
  that what Meet's video track shows is pixel-close to the engine canvas.
- **Not verified here**: a live signed-in call on Google's production Meet UI (Google's own camera
  negotiation, reconnects, multiple devices, background blur interplay). The harness stands in for
  the Meet page; it exercises the extension side end-to-end, not Google's servers.
- **Performance in the Meet iframe on weak hardware**: the iframe ran at ~6.0 fps at 960×540
  (balanced) during the cold headless test on the 2-core / 4-thread CPU-delegate laptop while four
  models loaded (earlier runs measured 5.4, 4.6 and 2.9 fps with 10.7 s, 12.7 s and 21.8 s first
  frames; timings vary with machine load). Raw frames keep flowing until the first processed frame arrives,
  so the tile is never black, and auto quality steps down if FPS stays low. On a GPU-accelerated
  desktop Chrome the pipeline runs on the GPU delegate and is far faster; see
  [BENCHMARKS.md](BENCHMARKS.md).
- **Fake camera in automated runs**: Chromium's fake device shows a test pattern with no face or
  hands, so the avatar uses fallback anchors centred on the stage. Gesture-driven ability casts in
  a real call require a real webcam and hand (covered by unit tests with synthetic landmarks).

## 4. Troubleshooting

| Problem | Cause / fix |
|---------|-------------|
| Meet still shows the raw camera after switching ON | Tab was open before install/reload → reload the tab. Check Studio → Meet tab status; toggle the switch off and on. |
| Meeting tile doesn't change camera device | The bridge never asks Meet to switch devices; it replaces the frames of whatever camera Meet already opened. If Meet opened the camera before the extension loaded, reload. |
| Low frame rate in Meet | Weak CPU / no GPU delegate. Set quality to **Perf** (854×480) in FX & Camera or popup; reduce background FX/segmentation. |
| No audio after enabling | The bridge passes original audio tracks through untouched; check Meet's own mic permissions. Toggling the bridge never touches audio tracks. |
| Black tile right after joining | The hook should always draw raw frames until the first processed frame; if a GPU crash broke the iframe, the 2.5 s reaper resumes raw frames. Reload the tab. |
| Two Meet tabs | Each tab runs its own iframe engine and hook; all follow the same storage config. |
| Extension rebuilt | Reload the extension on `chrome://extensions`, then reload every Meet tab. |
