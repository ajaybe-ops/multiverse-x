# Changelog

All notable changes to MULTIVERSE X are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-31

First public release: a complete, local-only Chrome Manifest V3 character studio with real Google
Meet camera replacement.

### Added

- **31 built-in legends across 7 universes** — Marvel (8), DC (6), Dragon Ball (4), Naruto (4),
  Jujutsu Kaisen (3), Demon Slayer (3), One Piece (3) — each with a unique transformation cinematic,
  procedural Canvas 2D avatar, aura, colour grade, background FX and **3 gesture-controlled
  abilities** (93 in total), each with its own visual effect and Web Audio synthesised sound.
- **Local tracking pipeline** using bundled MediaPipe Tasks Vision (WASM runtime + Face, Hand,
  Pose and Selfie Segmentation models): face landmarks and blendshapes, two-hand landmarks,
  upper-body pose, segmentation mask, GPU delegate with automatic CPU fallback.
- **Gesture engine**: 12 hand signs (`open_palm`, `fist`, `peace`, `point`, `rock`, `three`,
  `shaka`, `thumb_up`, `pinch`, `claw`, `finger_cross`, `two_palms`), spatial zones
  (`any`, `raised`, `near_face`, `center`), hold-to-cast charging, cooldowns, one-active-ability
  rule and a Practice Lab with per-gesture drills.
- **Studio UI**: universe rail, searchable gallery, live stage with HUD, ability wheel and
  transformation overlay, right-panel tabs (Legend / FX & Camera / Gestures / Meet), live
  FPS/quality/resolution ticker, camera bypass, quality presets (Auto / Perf / Balanced /
  Cinematic) and sound controls.
- **Battle mode**: two fighters with independent camera slots (second camera when available,
  mirrored feed otherwise), six preset match-ups, swap, Fighter B autopilot, scores and a shared
  full-frame **CLASH!** cinematic collision overlay.
- **Forge custom character creator**: identity, palette, 9 masks, 6 hairstyles, 10 armor/body
  suits, 9 weapons, 12 auras, 11 transformation cinematic styles, 3 abilities with 18 effect types
  and custom gesture sign/zone/hold mapping; saved in `chrome.storage.local` and usable in Studio,
  Battle, Practice Lab and Meet.
- **Google Meet camera replacement**: a MAIN-world `getUserMedia` hook on `meet.google.com`
  returns a `captureStream(30)` video track fed by a hidden extension iframe running a second
  engine instance, while original audio tracks pass through untouched. Live raw ↔ transformed
  switching without renegotiating the track, storage-driven legend/quality/mirror changes, and
  stuck-frame recovery.
- **Popup and service worker**: 31-legend picker grouped by universe, quality, mirror, Meet switch
  and **Open the Studio**; the service worker initialises default storage and keeps the `ON`
  badge in sync with the Meet switch.
- **Documentation**: `README.md`, `docs/SETUP.md`, `docs/GESTURES.md`, `docs/MEET.md`,
  `docs/ARCHITECTURE.md`, `docs/BENCHMARKS.md`, and raw reports/screenshots under
  `docs/verification/`.
- **Automated verification**: 71 Vitest unit tests, a 43-check Studio + popup end-to-end suite in
  real Chromium against the unpacked extension, a 16-check Google Meet protocol harness using the
  real manifest content scripts, and a packaging script that builds and re-verifies the ZIP.
- **Repository tooling**: GitHub Actions CI (typecheck, unit tests, build, Windows E2E), a tag
  release workflow that packages the extension ZIP with checksums, Dependabot, issue and PR
  templates, contributing guide, security policy and code of conduct.

### Verified

- `npm run all` on Windows 11 with Chrome 159 (headless, MediaPipe CPU delegate, fake camera):
  typecheck clean, **71/71** unit tests, **43/43** Studio/popup checks, **16/16** Meet harness
  checks, 0 runtime errors, 25-file ZIP with `manifest.json` at the root.
- Studio steady state at auto-selected `performance` 854×480 + heavy tracking: **12.7 / 17.0 /
  21.7 fps** (min/median/max); render **1.0 ms** median, tracking **52.6 ms** median.
- Meet harness: engine ready in **642 ms**, first processed frame **10.7 s** after enabling,
  toggle-off relayed in **634 ms**, engine canvas vs Meet stream grid difference **0.47**.
- Honest limits are documented in [README.md](README.md#honest-limitations) and
  [docs/BENCHMARKS.md](docs/BENCHMARKS.md#7-limitations-and-what-was-not-measured): no live
  signed-in Meet call, no physical webcam/hands in automated runs, no second camera, CPU-delegate
  numbers only.

[Unreleased]: https://github.com/ajaybe-ops/multiverse-x/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ajaybe-ops/multiverse-x/releases/tag/v1.0.0
