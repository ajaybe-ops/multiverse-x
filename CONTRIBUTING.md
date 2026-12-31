# Contributing to MULTIVERSE X

Thanks for wanting to make MULTIVERSE X better. Bug reports, fixes, new legends, new abilities and
documentation improvements are all welcome.

## Ground rules

1. **Everything stays local.** No runtime network requests, no mandatory accounts, no paid or
   cloud APIs. Models, WASM, art and sound must continue to work offline from the extension bundle.
2. **Be honest in docs and tests.** If something is not verified, say so. Benchmarks and
   verification reports must come from real runs, not estimates.
3. **Original assets only.** Character art is procedurally generated in code; do not add
   copyrighted images, audio or likeness assets.
4. **Keep it data-driven.** New legends, abilities, auras and effect types belong in the
   declarative data structures (`src/characters/`, `src/engine/custom.ts`) rather than one-off
   branches in the engine.

## Development setup

Requirements: **Node.js 22.12 or newer**, npm, and a Chromium-based browser (Chrome 116+).

```powershell
npm ci                 # install exactly what package-lock.json pins
npm run typecheck      # tsc --noEmit over src/ and tests/
npm test               # Vitest unit tests
npm run build          # production build into dist/
```

Then load `dist/` unpacked at `chrome://extensions` (Developer mode → **Load unpacked**).

| Command | Purpose |
|---------|---------|
| `npm run dev` | Vite dev server for UI work (plain web, demo feed when there is no camera) |
| `npm run verify:studio` | 43-check E2E in real Chromium against `dist/` + benchmark + screenshots |
| `npm run verify:meet` | 16-check Google Meet protocol harness |
| `npm run package` | Builds `multiverse-x-extension.zip` and writes the package report |
| `npm run all` | typecheck → test → build → verify → package (run this before opening a PR) |

The E2E scripts need a Chrome/Chromium binary. They look at `CHROME_PATH`, then Playwright's cache
under `%LOCALAPPDATA%\ms-playwright`, then common system Chrome locations. Set `HEADED=1` to watch
a run. On slow machines the full suite takes several minutes because MediaPipe models boot on the
CPU delegate.

## Making changes

### Adding or changing a legend

- Legends live in `src/characters/<universe>.ts` and are built with helpers from
  `src/characters/helpers.ts`; register them in `src/characters/index.ts`.
- Each legend needs identity fields, a palette, art layer names, a transformation cinematic with
  its own name and a sound spec, and exactly 3 abilities with distinct names, effects and sound
  signatures.
- `tests/characters.test.ts` pins the roster (31 legends / 93 abilities, per-universe counts and
  ids). If you intentionally change the roster, update those expectations and the roster tables in
  `docs/GESTURES.md` and `README.md` in the same PR.

### Changing gestures or tracking

- Gesture classification and the controller state machine are in `src/engine/gestures.ts`; add
  synthetic-landmark tests in `tests/gestures.test.ts` using `tests/synthetic-hand.ts`.
- Never call MediaPipe detectors with a decreasing timestamp; `TrackingService` handles ordering.
- Document any new sign, zone or timing rule in `docs/GESTURES.md`.

### Changing the Meet bridge

- The protocol, message types, `MAX_IN_FLIGHT`/reaping rules and frame flow are documented in
  `docs/MEET.md`. Update that document together with `src/meet/*` and `scripts/verify-meet.mjs`.
- Keep the original audio tracks untouched and never require Meet to renegotiate the video track.

### UI and docs

- The Studio is a single page (`studio.html` + `src/ui/studio.ts`, `studio.css`). Keep keyboard
  shortcuts (`1` `2` `3`, `B`, `T`, `M`) working and ignored while typing in inputs.
- Use plain ASCII punctuation in Markdown. Update the relevant document under `docs/` and add an
  entry under `[Unreleased]` in `CHANGELOG.md` for user-visible changes.

## Pull request checklist

- [ ] `npm run typecheck` and `npm test` pass locally.
- [ ] `npm run build` succeeds and the unpacked extension loads without console errors.
- [ ] For engine, UI, Forge, Battle, Practice or Meet changes: `npm run verify` passes (or CI's
      E2E job does). Mention any check you could not run and why.
- [ ] Verification evidence under `docs/verification/` is regenerated if your change affects
      behaviour, numbers or screenshots.
- [ ] Docs and `CHANGELOG.md` are updated; limitations are stated honestly.
- [ ] No `dist/`, `node_modules/`, ZIPs, secrets or machine-specific paths are committed.

## Commit and PR style

- Keep each PR focused on one change; smaller PRs are reviewed faster.
- Suggested commit prefixes: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `ci:`.
- Describe **what changed, why, and how you verified it** in the PR body. Include before/after
  screenshots for visual changes.

## Reporting bugs and security issues

- Bugs and feature ideas: open an issue using the templates.
- Security problems: **do not** open a public issue — follow [SECURITY.md](SECURITY.md).
- By participating, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
