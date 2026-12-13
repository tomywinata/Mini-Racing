# TURBO CIRCUIT — Top-Down Arcade Racer

A cartoon-style top-down arcade racer built with **TypeScript + Phaser 3.90**.
The whole circuit fits on one screen: 4 race cars (yellow player + 3 AI rivals),
per-car lap counters, a race timer, a checkered start line, flaming barrel hazards,
and turbo boost crates — modeled on the reference gameplay video.

**Assets:** the **car sprites** come from the source image `stock2.jpg` (4 cars + exhaust
flame, background removed) and the **circuit** from `stock3.jpg` — auto-cleaned (trees,
motorcycle, buildings, pond, barriers, parked cars, and watermark removed) so only the
track + kerbs + lane markings + start line remain on the grass. The track centerline was
extracted from the road mask (distance-transform ridge follower) into 240 waypoints used
by the AI and the lap counter.

## How to play

**Online:** open **https://tomywinata.github.io/Mini-Racing/** (GitHub Pages, entry point `index.html`).

**Offline:** open **`turbo-circuit.html`** from the repo root in any browser — a single
file with the whole game + Phaser + assets embedded, no internet, no server required.

| Action | Control |
| --- | --- |
| Steering | **Drag** (mouse/touch) left and right, or arrow keys / A-D |
| Throttle | Automatic |
| Brake | Down arrow / S |
| Race | 3 laps against 3 rivals |
| Blue crate | 2.6 s turbo boost (the exhaust flame ignites) |
| Flaming barrel | Spin out — avoid! |
| Pause | **ESC** / **P**, or the ❚❚ button top-right (Resume / Restart / Exit to Title) |

## Features

- Arcade physics: automatic acceleration, per-surface grip (full asphalt, 80% kerb, 42% grass), speed scrub in tight corners
- 3 AI rivals follow the track centerline with corner-adaptive speed and individual lane offsets
- Anti-cheat lap counter (sequential waypoint progress; cutting across the grass doesn't count)
- Live standings (1ST–4TH), per-racer lap boxes like the reference, race timer
- 3 flaming barrels that relocate every ~12 s (spin out + explosion + screen shake)
- Boost crate with respawn, off-road smoke particles, tire marks while cornering hard
- Car-to-car collisions with bounce: every car is modeled as two circles (front/rear) — knockback impulse, the nose yields away from the contact, sparks + a thud sound + screen shake when the player is involved
- Pause menu (ESC / P / ❚❚ button) with Resume, Restart, and Exit to Title
- Best lap saved to localStorage (with a safe fallback if storage is blocked)
- Engine sound & SFX synthesized with WebAudio (pitch follows speed), mute persisted in localStorage
- Responsive (Phaser FIT) for phones and desktops

## Source layout

```
├── turbo-circuit.html  — built single-file game, ready to play
├── src/
│   ├── main.ts         — entry point, Phaser config (590×1180, FIT)
│   ├── race.ts         — race scene: physics, AI, laps, hazards, crate, HUD, results
│   ├── title.ts        — title screen
│   ├── textures.ts     — asset loader + procedural textures (wheel, crate, barrel, particles)
│   ├── assets.ts       — base64 assets + waypoint data (AUTO-GENERATED)
│   ├── font.ts         — 5×7 bitmap font → canvas texture (PixelLabel)
│   ├── storage.ts      — localStorage helper (safe when storage is blocked)
│   └── audio.ts        — WebAudio engine & SFX
├── package.json        — deps: phaser 3.90; dev: typescript
├── tsconfig.json       — strict mode
├── build-html.mjs      — embeds the JS bundle into a single HTML file
└── gen_assets_ts.py    — (optional) regenerate assets.ts from raw PNG assets
```

## Build from source

Requires [Bun](https://bun.sh):

```bash
bun install          # install phaser + typescript
bun run build        # = typecheck (tsc --noEmit) + bundle (bun build --format iife) + build:html
```

Output: `turbo-circuit.html` at the root (send other outputs elsewhere via the `SG_OUT` env var).
`assets.ts` is included (already generated); to rebuild it from the raw PNGs run
`python3 gen_assets_ts.py`.
