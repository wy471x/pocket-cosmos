# Pocket Cosmos

A single-repository constellation of handcrafted Web / Three.js games sharing one player identity, Supabase cloud archive, and static deployment pipeline.

## Structure

```text
pocket-cosmos/
├── index.html                  # Unified multi-game observatory hub
├── server.mjs                  # Zero-dependency local dev server (port 4173)
├── shared/
│   ├── registry.js             # Central catalog of all games in the repo
│   └── supabase.js             # Shared Supabase Auth & cloud profile client
├── games/
│   ├── mirage-cloister/        # Game 01: 3D orthographic illusion puzzle (12 chapters)
│   ├── iron-vanguard/          # Game 02: Contra-inspired 8-way run-and-gun action (3 stages + bosses)
│   ├── citadel-dawn/           # Game 03: Warcraft-inspired fantasy RTS vs AI (fog of war, hero skills)
│   ├── skycap-dash/            # Game 04: First-person Mario-inspired 3D platformer (3 worlds)
│   ├── turbo-shell/            # Game 05: Snail Mail-inspired 3D space-track snail racer & blaster (3 sectors)
│   └── beacon-run/             # Game 06: Ancient Great Wall 3D endless runner (90° Watchtower turns)
└── supabase/
    └── migrations/             # Reproducible Postgres + RLS + leaderboard migrations
```

## Local Development

```bash
node server.mjs
```

Then open:
- **Pocket Cosmos Hub**: http://127.0.0.1:4173/
- **Mirage Cloister**: http://127.0.0.1:4173/games/mirage-cloister/
- **Iron Vanguard**: http://127.0.0.1:4173/games/iron-vanguard/
- **Citadel Dawn**: http://127.0.0.1:4173/games/citadel-dawn/
- **Skycap Dash**: http://127.0.0.1:4173/games/skycap-dash/
- **Turbo Shell**: http://127.0.0.1:4173/games/turbo-shell/
- **Beacon Run**: http://127.0.0.1:4173/games/beacon-run/

## Adding a New Game (2 Steps)

1. Place your standalone web game build inside `games/<your-game-slug>/` (with an `index.html` using relative paths `./...`).
2. Add one entry to `shared/registry.js`. The Pocket Cosmos Hub displays it automatically.

## Deployment

Zero build step required. Connect this repository directly to **Vercel**, **Cloudflare Pages**, or **GitHub Pages** with the repository root as the publish directory.

## YouTube Playables Export

Build an offline, zero-external-network, YouTube Playables SDK-compliant `.zip` bundle (with `index.html` at archive root):

```bash
node scripts/build-youtube-playable.mjs mirage-cloister
```

Output:
- `dist-youtube/mirage-cloister/` — unpacked build for the official Playables SDK Test Suite
- `dist-youtube/mirage-cloister.zip` — upload-ready bundle for the YouTube Playables Developer Portal
