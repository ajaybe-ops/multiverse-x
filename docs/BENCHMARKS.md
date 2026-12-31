# Benchmarks & verification results — MULTIVERSE X

All numbers below come from one clean `npm run all` run (typecheck → 71 unit tests → build →
Studio/popup E2E → Meet harness → package) on **2026-12-31** and are stored verbatim in
[`docs/verification/`](verification/). Nothing in this document is estimated: if a metric was not
measured, it is listed under [Limitations](#7-limitations-and-what-was-not-measured).

## 1. Environment

| | |
|---|---|
| Machine | Intel Core i3-10110U @ 2.10 GHz, 4 logical cores, 7.8 GB RAM |
| OS | Windows 11 (`win32 10.0.26200`) |
| Browser | Chrome/Chromium **159** (`Chrome/159.0.0.0` in the Studio run, `159.0.8154.6` in the Meet run), **headless** |
| WebGL | ANGLE, Intel UHD Graphics (0x00009B41) D3D11 `vs_5_0 ps_5_0` |
| Camera / mic | Chromium **fake capture device** (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`) |
| MediaPipe delegate | **CPU** (automated runs default to CPU because `navigator.webdriver` is true) |
| Node / tooling | Node v26.13.0, Playwright Chromium (headless shell), Vite 8, Vitest 5, TypeScript 7, esbuild 0.28 |
| Extension under test | unpacked `dist/`, id `mgplpmhgfggalpfcodadhadiflagbchc`, MV3 |

The machine is a low-power dual-core (4-thread) laptop, and headless Chromium forces the MediaPipe
CPU delegate, so the frame rates below are a **worst-case CPU baseline**, not a typical desktop GPU
result. Cold boot and steady-state timings also vary noticeably between runs on this shared machine
(see [§6 Run-to-run variance](#6-run-to-run-variance)).

Reproduce with:

```powershell
npm run all                                              # everything, writes docs/verification/
npm run verify:studio                                    # 43 checks + benchmark + screenshots
npm run verify:meet                                      # 16 checks, Meet harness
```

## 2. Studio benchmark

Source: [`docs/verification/benchmark-studio.json`](verification/benchmark-studio.json) (identical
`benchmark` block is embedded in [`studio.json`](verification/studio.json)). Measured on
`studio.html` with the fake camera, default legend, **auto** quality, HUD on, all four trackers
enabled. Seven samples were taken about one second apart after the models were ready
(`t` = ms since navigation). FPS is computed from real wall-clock frame deltas; `trackingMs` and
`processMs` are per-frame averages (the first cold detection is excluded from tracking time).

### Cold boot

| Metric | Value |
|--------|-------|
| `apiExposedMs` (Studio JS API reachable) | **10,972 ms** |
| `coldBootMs` (all 4 MediaPipe models ready) | **13,956 ms** (check detail: 14 s) |
| Models initialised | face, hands, pose, segmentation — all `ready` |
| Delegate | CPU |

This is purely local initialisation: 4 models + the MediaPipe WASM runtime are read from the
extension bundle; nothing is downloaded at runtime.

### Steady state (auto quality)

Auto quality starts at *balanced* (1280×720). Measured FPS stayed below the 24 fps threshold, so it
stepped down to **`performance` (854×480) + staggered heavy tracking** (`heavyTracking: true`).
The samples below are from that settled state.

| Sample | `t` (ms) | FPS | `renderMs` | `trackingMs` | `processMs` | Frames | Dropped |
|-------:|---------:|----:|-----------:|-------------:|------------:|-------:|--------:|
| 1 | 22,591 | 18.6 | 1.5 | 44.3 | 45.8 | 173 | 61 |
| 2 | 23,660 | 20.8 | 1.2 | 40.3 | 41.5 | 192 | 69 |
| 3 | 24,684 | 22.6 | 1.7 | 36.2 | 38.0 | 213 | 74 |
| 4 | 25,700 | 21.9 | 1.4 | 35.4 | 36.8 | 235 | 81 |
| 5 | 26,718 | 17.0 | 1.2 | 49.1 | 50.4 | 252 | 90 |
| 6 | 27,786 | 17.1 | 2.7 | 52.8 | 55.5 | 272 | 96 |
| 7 | 28,900 | 17.5 | 1.1 | 51.2 | 52.3 | 293 | 105 |

| Metric | Min | Median | Max |
|--------|----:|-------:|----:|
| FPS | 17.0 | **18.6** | 22.6 |
| `renderMs` (WebGL compositor + Three.js FX + present) | 1.1 | **1.4** | 2.7 |
| `trackingMs` per frame | 35.4 | **44.3** | 52.8 |
| `processMs` per frame | 36.8 | **45.8** | 55.5 |
| Resolution / quality / heavy tracking | 854×480, `performance`, `heavyTracking: true` | | |
| Delegate | CPU | | |

`frames` is the cumulative rendered-frame counter and `dropped` is the cumulative count of frames
whose wall-clock delta exceeded **60 ms** (1.8 × the 30 fps target) — i.e. it counts slow frames,
not a separate capture-drop queue.

**Reading the numbers:**

- Almost all of `processMs` is MediaPipe inference (`trackingMs`); the WebGL render + FX pass
  itself is ~1–3 ms. On a CPU-only dual-core this makes tracking the bottleneck.
- With ~35–53 ms of tracking per processed frame, the observed 17.0–22.6 fps is consistent with
  real-time CPU inference over four models in staggered heavy mode. The spread between the best
  sample (22.6 fps, tracking 36.2 ms) and the worst (17.0 fps, tracking 49.1 ms) is machine load,
  not a change in quality state.
- The Studio's FPS ticker showed a median of **18.6 fps at 854×480 (`performance`)**, matching the
  benchmark (`ticker-truthful-fps` check).
- For comparison, earlier runs on the same laptop under different background load measured medians
  of **17.0 fps** (range 12.7–21.7, tracking 52.6 ms), **13.7 fps** (range 11.7–15.8, tracking
  68.8 ms) and **5.4–7.3 fps** (tracking 132–184 ms), with cold boots between 15.1 s and 26.9 s.
  Auto quality always ended in the same `performance` 854×480 state. Treat the latest-run numbers
  as the reference, and expect variance in both directions on this hardware.

## 3. Google Meet harness

Source: [`docs/verification/meet.json`](verification/meet.json). Page
`https://meet.google.com/mvx-harness` is fulfilled locally by Playwright's `context.route`; Chrome
injects the **real** `meet-hook.js` (MAIN world) and `meet-bridge.js` (ISOLATED world) from the
manifest because the URL matches `https://meet.google.com/*`. The page calls the patched
`navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true })` and
samples 64×36 RGB grids of the returned stream. See [MEET.md](MEET.md) for the protocol.

### Timings (16 / 16 checks passed)

| Timing | Value |
|--------|-------|
| Total harness run (`durationMs`) | **23,287 ms** |
| Hidden camera engine initialised (`iframeReadyMs`) | **411 ms** after navigation |
| First processed frames in the Meet tile (`firstProcessedMs`) | **9,951 ms** (10.0 s) after enabling (cold MediaPipe model load on the CPU delegate) |
| Toggle OFF relayed to the page (`toggleOffRelayMs`) | **518 ms** (raw camera visible again) |
| Live legend switch (Iron Man → Goku) | **205 ms** for +4 processed frames |
| Meet iframe engine (balanced 960×540) | 28 frames, 28 processed, **6.0 fps**, all 4 trackers ready (CPU) |
| Camera iframe diagnostics at report time | 45 frames / 45 processed / 45 engine frames |

### Frame signatures (mean RGB of the sampled 64×36 grid, 0–255)

| Phase | Mean RGB | Distinct frames | Grid diff vs raw | Notes |
|-------|----------|-----------------|------------------|-------|
| A — bridge OFF (raw) | `[5.4, 145.4, 2.1]` | 4 / 4 | — | self-diff 0.25; Chromium fake-camera test pattern |
| B — bridge ON (Iron Man) | `[75.2, 42, 36.9]` | 8 / 8 | **32.9** (max channel shift 103.4) | meets threshold `> 8`; engine canvas `[76.1, 43, 37.9]` |
| Engine canvas vs Meet stream | `[76.1, 43, 37.9]` vs `[75.5, 42.3, 37.2]` | — | **0.81** | threshold `< 14` (allows encoding + one frame of lag) |
| C — toggle OFF (raw again) | `[5.6, 145.5, 2.2]` | 6 / 6 | **1.17** vs raw, **32.68** vs processed | engine processed 0 further frames after the toggle |

### Tracks and errors

| Check | Result |
|-------|--------|
| Stream tracks | 1 video + 1 audio, 2 total |
| Video track | canvas-captured 1280×720, `frameRate: 30`, `contentHint: "motion"`, `readyState: live`; same track id `5dbade96…` still live after 2 toggles |
| Audio track | original `"Fake Default Audio Input"`, id `0c0e4e6f…` unchanged after 2 toggles, `live`, `muted: false`, `enabled: true` |
| Trackers inside the Meet iframe | face / hands / pose / segmentation `ready` (CPU); raw detections on fake camera: only segmentation true, face/pose false, 0 hands |
| Runtime errors | 0 page errors, 0 console errors, 0 engine/tracker errors; 4 benign `"INFO: Created TensorFlow Lite XNNPACK delegate for CPU."` console notices filtered |
| Hook log errors | none |

## 4. Verification coverage

| Layer | Command | Result | Report |
|-------|---------|--------|--------|
| Type check | `npm run typecheck` | clean (`tsc --noEmit`, `src/` + `tests/`) | console |
| Unit tests | `npm test` | **71 / 71** in 5 files | console |
| Studio + popup E2E | `npm run verify:studio` | **43 / 43** in **85.6 s**, 0 runtime errors | `studio.json` |
| Meet harness | `npm run verify:meet` | **16 / 16** in **23.3 s**, 0 runtime errors | `meet.json` |
| Package | `npm run package` | 25 files, manifest at root, archive re-opened & verified | `package.json` |

**Unit tests (71):** `gestures.test.ts` 32 (12 signs + `none` negatives, zones, two-hand combos,
controller trigger/charge/release/cooldown/re-arm/one-active rules), `custom.test.ts` 15 (option
catalogues, default/trim fallbacks, clamping, 18 ability templates, round-trip), `characters.test.ts`
10 (31 legends, unique ids, 3 abilities each = 93, unique transformation names, valid gestures,
battle presets), `storage.test.ts` 7 (chrome/localStorage fallback, defaults, merge), `fx-utils.test.ts`
7 (colour/easing/line helpers).

**Studio + popup E2E (43 checks, real clicks/keys on the unpacked extension):** service worker;
cold boot + all trackers ready; truthful FPS ticker; camera source badge; gallery 31 legends;
universe filters 8/6/4/4/3/3/3; search; equip by card click; transformation cinematic + overlay;
equip from every universe; ability cast via key `1`, wheel active class, cooldown-blocked toast,
wheel click ends previous ability, key `3`, right-panel Cast button; bypass click + `B`; replay
via `T`; FX quality preset persistence; HUD toggle; Battle enter (31 A options, 6 presets), preset
load, CLASH + banner + scores, next-clash timer, Fighter B autopilot casts, swap; second-camera
fallback toast; Practice overlay + next drill; Forge open/live preview, edit preview, save &
equip, custom legend in gallery, reopen saved, delete; popup loads 31 legends in 7 groups; popup
Meet toggle writes storage; open Studio mirrors popup toggle; toggle-off sync; Studio Meet button;
Gestures pane (12 codex items + 3 mapped abilities); zero runtime errors.

The overlay and clash checks record ephemeral DOM state with a `MutationObserver` (or a snapshot
taken in the same page turn that observes the state), so they cannot race a slow polling round-trip
on software-rendered CI runners.

**Meet harness (16 checks):** see [§3](#3-google-meet-harness) and [MEET.md](MEET.md).

**Screenshots:** `01-studio.png`, `02-battle.png`, `03-forge.png`, `04-practice.png`,
`05-popup.png`, `06-meet-harness.png` in [`docs/verification/`](verification/).

## 5. Package

Source: [`docs/verification/package.json`](verification/package.json). Built by
`scripts/package.mjs` after the verification chain succeeded; the ZIP is re-opened and every
`dist/` file is checked against the archive.

| Property | Value |
|----------|-------|
| Archive | `multiverse-x-extension.zip` |
| Files | **25** |
| Uncompressed | 32,857,943 bytes (**31.34 MiB**) |
| Zipped | 18,598,306 bytes (**17.74 MiB**) |
| Manifest at ZIP root | yes (`manifest_version: 3`, version `1.0.0`) |
| Required files present | yes (all manifest pages, scripts, icons, WASM and models) |
| Entry names | relative, forward-slash separators (ZIP spec / portable across Windows, macOS, Linux); extraction round-trip compared against `dist/` byte-for-byte |
| SHA-256 (this run) | `acc2d0aabd840c39e33238e29be644dfa3652f384f0c14761728c31942e319e7` |

> The ZIP is rebuilt when a release tag is pushed, so the **authoritative hash of a downloaded
> release** is the one in that release's `SHA256SUMS.txt` (see [SECURITY.md](../SECURITY.md)).

| Top-level folder | Files | Bytes |
|------------------|------:|------:|
| `mediapipe/` (WASM runtime) | 2 | 14,139,159 |
| `models/` (4 bundled models) | 4 | 17,604,984 |
| `assets/` (JS/CSS chunks) | 8 | 1,061,413 |
| `icons/` | 4 | 31,517 |
| root (`manifest.json`, pages, `background.js`, content scripts) | 7 | 20,870 |

Largest files: `mediapipe/wasm/vision_wasm_internal.wasm` 13.79 MB, `models/hand_landmarker.task`
7.82 MB, `models/pose_landmarker_lite.task` 5.78 MB, `models/face_landmarker.task` 3.76 MB,
`assets/chunk-DIbeh4OQ.js` 0.82 MB. The bundle is dominated by the offline MediaPipe runtime and
models (31,744,143 of 32,857,943 bytes, 96.6%); everything else — JS/CSS chunks (including
Three.js), icons, pages and content scripts — is 1,113,800 bytes (1.06 MiB).

## 6. Run-to-run variance

Numbers in this repo are recorded from fresh runs; the latest run and earlier runs during
development differed on this shared laptop:

| Run | Cold boot (models ready) | Studio median FPS | Tracking median | Meet first processed frame | Meet toggle-off relay |
|-----|--------------------------|-------------------|-----------------|----------------------------|------------------------|
| Latest (`npm run all`, this document) | 14.0 s | 18.6 fps @ 854×480 | 44.3 ms | 10.0 s | 518 ms |
| Earlier runs during development | 15.1–26.9 s | 5.4–17.0 fps @ 854×480 | 52.6–184 ms | 10.7–21.8 s | 613–1282 ms |
| GitHub Actions `windows-latest` runner (software WebGL) | 5.9 s | 4.3 fps @ 854×480 | 42.2 ms | n/a | n/a |

Every run ended in the same auto-quality state (`performance`, 854×480, heavy tracking, CPU
delegate). Differences track machine load and GPU availability during the run, not code changes to
the measured path. Re-run `npm run all` to regenerate the JSON reports on your own machine.

## 7. Limitations and what was not measured

- **Headless Chromium, CPU delegate only.** The automated runs force MediaPipe's CPU delegate and
  never exercise the GPU (WebGL) delegate path. The GPU delegate is selected by default in a normal
  visible browser (`?mp=gpu` forces it, `?mp=cpu` forces CPU) and is expected to be faster, but it
  was not benchmarked here.
- **Fake camera: no face, hands or pose.** Chromium's fake video device is a test pattern. In the
  E2E runs all four trackers reach `ready`, but detections are empty except segmentation on the
  fake feed's subject (Meet run: `segmentation: true`, face/pose false, 0 hands). Consequences:
  - Avatars are exercised with graceful fallback anchors rather than landmark-following anchors.
    Landmark-following placement itself is **not** covered by an automated real-person test.
  - Gesture casting (real hand → cast) is covered only by the 32 unit tests on synthetic
    21-landmark hands, not by an end-to-end "hand in front of camera" test. Ability visuals, audio
    triggering, cooldowns and UI are exercised end-to-end via keys, clicks and buttons.
  - Practice Lab's overlay and drill navigation are verified E2E; clearing a drill by an actual
    gesture cast is not (it requires a real hand).
- **No live Google Meet call.** Signing into Google Meet needs an interactive Google account and
  there is no live-call automation. The harness loads the real manifest content scripts at a
  `https://meet.google.com/…` URL and exercises the extension side end-to-end, but not Google's
  production UI, camera negotiation, reconnect behaviour, or server path.
- **Meet iframe throughput.** At 960×540 balanced on the CPU delegate the Meet iframe ran at
  **6.0 fps** in the latest run (5.4 fps, 4.6 fps and 2.9 fps in earlier runs) and needed 10.0 s
  from enabling to its first processed frame (10.7 s, 12.7 s and 21.8 s earlier) while four models
  loaded. Raw frames keep flowing meanwhile and auto quality can step down, but this is not a
  30 fps experience on this class of hardware. No separate GPU-desktop measurement or memory-usage
  measurement was recorded.
- **Second camera not tested.** The test machine exposes one camera; the verified Battle path is
  the single-camera fallback (Fighter 2 mirrors the feed) and the "only one camera detected" toast
  from the 2nd Camera button. A real two-camera battle was not exercised.
- **No stress/soak test.** Sample windows are ~1 s long (7 samples) for the Studio and a single
  ~23 s session for Meet; long-session memory growth, thermal throttling and multi-tab Meet
  behaviour were not measured.
- **No real webcam/microphone.** Audio passthrough was verified on Chromium's fake audio input,
  not on physical hardware or inside Google's audio pipeline.
- **Point-in-time data.** FPS, timings and build hashes describe the code and machine at the run
  timestamps in the JSON files; rebuilds change the hashes. Character names and likenesses are
  original procedural interpretations, not licensed assets.
