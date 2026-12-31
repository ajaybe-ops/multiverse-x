# Gesture reference — MULTIVERSE X

Everything here is implemented in `src/engine/gestures.ts` and unit-tested with synthetic 21-point
hands in `tests/gestures.test.ts`. Gestures are recognised from MediaPipe Hand Landmarker output by
**orientation-tolerant ratios** (no fragile ML classifier, no cloud calls).

## 1. The 12 hand signs

| # | Sign id | Codex label | How to show it | Detection rule (`classifyHand`) |
|---|---------|-------------|----------------|----------------------------------|
| 1 | `open_palm` | Open palm | Flat hand, fingers up, thumb out | Not a pinch, and all 4 fingers (index, middle, ring, pinky) extended |
| 2 | `fist` | Closed fist | All fingers curled, thumb tucked | No finger extended, thumb not pushed out from the palm |
| 3 | `peace` | Peace sign (V) | Index + middle up, ring + pinky down | `index ∧ middle ∧ ¬ring ∧ ¬pinky` |
| 4 | `point` | Pointing finger | Only the index up | `index ∧ ¬middle ∧ ¬ring ∧ ¬pinky` |
| 5 | `rock` | Horn sign (rock on) | Index + pinky up, middle + ring down | `index ∧ ¬middle ∧ ¬ring ∧ pinky` |
| 6 | `three` | Three fingers up | Index + middle + ring up | `index ∧ middle ∧ ring ∧ ¬pinky` |
| 7 | `shaka` | Hang-loose | Pinky + thumb out, other fingers down | Only pinky extended and thumb extended |
| 8 | `thumb_up` | Thumbs up | Fist with thumb pointing up/out | No finger extended; thumb extended and its tip is far from the palm (> 0.95 × palm size) |
| 9 | `pinch` | Pinch / OK | Thumb tip touches index tip, other fingers up | Thumb-tip ↔ index-tip distance < 0.42 × palm size **and** at least 2 of middle/ring/pinky extended |
| 10 | `claw` | Clawed hand | Bent claw with fingers reaching away | No finger passes the straight-finger test, tips sit far from the palm (> 1.22–1.3 × palm size), thumb not "out" |
| 11 | `finger_cross` | Two-finger seal | Both hands in a peace-like seal, held together in front of you | Two hands each match the seal (`index ∧ middle ∧ ¬ring ∧ ¬pinky`, not a pinch) and their wrists are within 0.44 normalised units (`dy × 1.25`) |
| 12 | `two_palms` | Both palms raised | Both hands open, raised above the shoulders | Two hands with all 4 fingers extended that are both `raised` |

How a finger counts as **extended** (for each of the four fingers, MediaPipe landmarks):
`dist(wrist, tip) > 1.08 × dist(wrist, PIP)` **and** `dist(wrist, tip) > 1.28 × dist(wrist, MCP)` **and**
the chain is straight: `dist(MCP, tip) / (dist(MCP, PIP) + dist(PIP, tip)) > 0.8`.
The thumb is "extended" when its tip is far from the pinky MCP and far out from the wrist.

> If a sign is not recognised the hand is classified as `none` and nothing fires. Unmapped
> combinations (e.g. middle finger only, or middle+ring+pinky) never trigger an ability.

## 2. Spatial zones

Each ability can add a zone on top of the sign. Zones are computed in `buildHandFrame` relative to
the tracked pose shoulders and face box, with safe fallbacks when no body/face is visible.

| Zone id | Label example | Rule |
|---------|---------------|------|
| `any` | "Fist" | No spatial requirement |
| `raised` | "Raised open palm" | Wrist above the shoulder line (`wrist.y < shoulderY + 0.015`; shoulder line defaults to y 0.62) or wrist above y 0.52 |
| `near_face` | "Peace sign near face" | Wrist within 2.2 × face-bbox width of the face centre (or palm within 2.0×). With no face visible: wrist y < 0.6 |
| `center` | "Fist at chest" | Wrist within 0.3 of the body centre line and between y 0.28 and 0.96 |

`finger_cross`, `two_palms` and the internal `automatic` gesture are always zone `any`.

## 3. Timing and casting model

| Parameter | Value | Meaning |
|-----------|-------|---------|
| `triggerMs` | 150 ms | A normal ability fires once the gesture is held this long (and is off cooldown). It will not fire again until the hand drops the gesture and re-arms |
| `chargeStartMs` | 110 ms | A `holdToCast` ability starts charging after the gesture is held this long |
| `maxHoldMs` | 3200 ms | Safety auto-release for hold abilities |
| `minReleasePower` | 0.35 | Minimum power for a quick tap release |

- **Hold-to-cast abilities** (marked *hold* below and with a ring on the ability card): hold the
  gesture → charge ring → release the hand to fire. Power = `clamp(holdMs / chargeMs, 0.35, 1.35)`
  where `holdMs` is measured from the moment the gesture first matched. Releasing before
  `chargeStartMs` cancels silently.
- **Cooldown**: after a cast, the controller blocks that ability until `now + cooldownMs + durationMs`.
  A blocked press shows a toast ("… is recharging — 2.4s left") and is logged as `blocked` in the
  activity log with no ability fired.
- **One active ability at a time**: casting an ability ends any other ability that is currently
  active.
- **Manual casting** (keys `1` `2` `3`, clicking an ability card, the right-panel *Cast* buttons, or
  `__mvx.castAbility(index)`) uses the same single-active/cooldown rules. Only gesture-sourced casts
  clear Practice Lab drills.
- **Toggle camera bypass**: `B` or the top-bar camera button instantly switches the Studio stage
  between the transformed legend and the raw camera. For Google Meet, flip the Meet switch
  (top-bar Meet button / `M`, the popup switch, or the Meet tab) — the Meet output switches between
  raw camera and transformed legend on its own live pipeline.

## 4. The 31 legends — 93 gesture-controlled abilities

Every legend has exactly three abilities, each with its own name, gesture, visual effect and
synthesised Web Audio sound. "hold" = hold-to-cast. This table is generated from the same data the
extension ships (`src/characters/*.ts`); `tests/characters.test.ts` guards counts, ids and fields.

### Marvel (8 legends, 24 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Doctor Doom | ARMOR OF DOOM | Doom's Armor — Both palms raised | Emerald Cataclysm — Raised open palm *(hold)* | Shield of Latveria — Two-finger seal |
| Iron Man | NANO ASSEMBLY | Repulsor Blast — Raised open palm *(hold)* | Unibeam — Two-finger seal *(hold)* | Nano Assembly — Fist at chest |
| Thor | WRATH OF THE STORM | Stormbreaker Strike — Raised open palm *(hold)* | God of Thunder — Fist at chest | Bifrost Overload — Both palms raised |
| Doctor Strange | SORCERER SUPREME | Mystic Portal — Open palm at chest | Mirror Dimension Shield — Peace sign near face | Crimson Bands of Cyttorak — Raised pinch *(hold)* |
| Scarlet Witch | CHAOS INCARNATE | Chaos Magic — Open palm at chest | Hex Bolt — Raised open palm *(hold)* | Reality Warp — Two-finger seal |
| Thanos | INFINITY UNBOUND | Infinity Blast — Raised open palm *(hold)* | Time Stone Aegis — Peace sign near face | The Snap — Two-finger seal |
| Loki | GOD OF MISCHIEF | Illusion Daggers — Clawed hand | Scepter Blast — Raised pointing finger *(hold)* | Frost Giant — Both palms raised |
| Spider-Man | SPIDER-SUIT ONLINE | Web Shooter — Clawed hand | Web Zip — Raised pointing finger | Spider-Sense — Open palm near face |

### DC (6 legends, 18 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Batman | THE DARK KNIGHT | Detective Vision — Pointing finger near face | Batarang — Raised pointing finger | Smoke Bomb — Fist at chest |
| Superman | SON OF KRYPTON | Heat Vision — Peace sign near face | Solar Flight — Raised open palm | Solar Flare — Both palms raised |
| Darkseid | LORD OF APOKOLIPS | Omega Beams — Peace sign near face | Boom Tube — Open palm at chest | Omega Sanction — Both palms raised |
| The Flash | SPEED FORCE | Speed Force — Fist at chest | Infinite Mass Punch — Raised fist *(hold)* | Lightning Throw — Raised open palm *(hold)* |
| Green Lantern | WILLPOWER UNLEASHED | Emerald Construct — Open palm at chest | Fist of the Lantern — Raised fist *(hold)* | Ring Beam — Raised pointing finger *(hold)* |
| The Joker | THE LAST LAUGH | Joker Venom — Open palm at chest | Acid Flower — Raised open palm *(hold)* | Carnival of Chaos — Two-finger seal |

### Dragon Ball (4 legends, 12 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Goku | ULTRA INSTINCT | Kamehameha — Both palms raised *(hold)* | Spirit Bomb — Raised fist *(hold)* | Ultra Instinct — Fist at chest |
| Vegeta | ULTRA EGO | Final Flash — Both palms raised *(hold)* | Big Bang Attack — Raised open palm *(hold)* | Ultra Ego — Fist at chest |
| Frieza | FINAL FORM | Death Beam — Raised pointing finger *(hold)* | Death Ball — Raised open palm *(hold)* | Golden Frieza — Fist at chest |
| Broly | LEGENDARY SUPER SAIYAN | Eraser Cannon — Raised open palm *(hold)* | Gigantic Roar — Both palms raised | Legendary Fury — Fist at chest |

### Naruto (4 legends, 12 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Naruto Uzumaki | NINE-TAILS CHAKRA MODE | Rasengan — Open palm at chest *(hold)* | Nine-Tails Chakra Mode — Fist at chest | Shadow Clone Jutsu — Two-finger seal |
| Sasuke Uchiha | CURSE OF HATRED | Chidori — Open palm at chest *(hold)* | Amaterasu — Pointing finger near face | Susanoo — Two-finger seal |
| Kakashi Hatake | COPY NINJA | Chidori — Open palm at chest *(hold)* | Lightning Blade — Raised pointing finger *(hold)* | Kamui — Pinch near face |
| Madara Uchiha | PERFECT SUSANOO | Perfect Susanoo — Both palms raised | Rinnegan — Open palm near face | Tailed Beast Bomb — Raised fist *(hold)* |

### Jujutsu Kaisen (3 legends, 9 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Satoru Gojo | SIX EYES | Infinity — Open palm at chest | Hollow Purple — Both palms raised *(hold)* | Domain Expansion: Unlimited Void — Two-finger seal |
| Ryomen Sukuna | KING OF CURSES | Dismantle — Raised pointing finger | Cleave — Clawed hand | Domain Expansion: Malevolent Shrine — Two-finger seal |
| Toji Fushiguro | HEAVENLY RESTRICTION | Heavenly Restriction — Fist at chest | Split Soul Katana — Raised open palm | Chain Snare — Raised pointing finger |

### Demon Slayer (3 legends, 9 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Tanjiro Kamado | TOTAL CONCENTRATION | Water Breathing — Open palm at chest | Hinokami Kagura — Fist at chest | Dragon Sun Halo — Raised pointing finger |
| Zenitsu Agatsuma | THUNDER BREATHING | Thunderclap & Flash — Fist at chest *(hold)* | Godspeed — Raised open palm | Sixfold Thunderclap — Raised pointing finger |
| Kyojuro Rengoku | SET YOUR HEART ABLAZE | Flame Breathing — Open palm at chest | Ninth Form: Rengoku — Raised pointing finger | Purgatory — Both palms raised |

### One Piece (3 legends, 9 abilities)

| Legend | Transformation | Ability 1 | Ability 2 | Ability 3 |
|--------|----------------|-----------|-----------|-----------|
| Monkey D. Luffy | GEAR 5 | Gear 5 — Fist at chest | Bajrang Gun — Raised fist *(hold)* | Conqueror's Haki — Both palms raised |
| Roronoa Zoro | KING OF HELL | Three-Sword Style — Three fingers up | Onigiri — Raised pointing finger | Asura: Nine-Sword Style — Both palms raised |
| Portgas D. Ace | FIRE FIST | Fire Fist — Raised fist *(hold)* | Flame Emperor — Open palm at chest | Entei: Fire Emperor — Both palms raised |

## 5. Custom gesture mapping (Forge)

The Forge lets each of the three custom abilities pick any of the 12 signs above, a zone
(`any`, `raised`, `near_face`, `center`), and whether it is hold-to-cast. The effect type
(18 options such as Nova Burst, Hyper Beam, Domain, Titan Avatar, Crescent Edge…) decides origin,
charge time, duration and cooldown. Two-finger seal and both-palms always resolve to zone `any`.

## 6. Tips for reliable tracking

- Face a light source; keep your hand roughly 40–70 cm from the camera with the whole hand in frame.
- Hold each sign still for ~0.2 s (the trigger is 150 ms) — no need to flick.
- For **raised** abilities lift your hand above shoulder height; for **near face** bring it up next
  to your cheek; for **chest** keep it centred in front of your sternum.
- Two-hand signs need both hands visible at the same time with wrists close together.
- The Gestures tab in the Studio highlights the sign currently recognised by the live tracker.
- Practice Lab (top bar → **Practice Lab**) lists your current legend's three gestures in order and
  clears a drill only when the matching ability is actually cast by gesture.
