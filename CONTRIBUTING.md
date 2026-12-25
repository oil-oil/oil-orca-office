# Contributing

## Run it from a folder

```sh
npm ci
orca plugin dev load "$PWD"
```

Orca asks you to approve the folder once. After that it reloads on every edit.

## Check a change

```sh
npm run typecheck
npm test
orca plugin check .
npm run smoke
```

`npm run smoke` needs Chrome, the Orca CLI and a workspace with some bots or agents. It replays your own workspace offline and checks frame rates, walking, seating, every rig, the menus and network silence. Run one part with `npm run smoke -- speed`, `office`, `play`, `almanac` or `words`. The last one tours the whole interface in English and Chinese and fails on text in the wrong language. Its screenshots go to `.orca/shots/` and show your real bot and project names, so keep them out of issues and commits.

`orca plugin inspect` refuses symlinks. Run it on a clean checkout without `node_modules`.

## Models

All 31 characters are Draco-compressed, with 24 joints, 512 px WebP textures and one shared walk cycle. Bots are 1.60 units tall and agents 1.25. The loader works out sitting, typing and standing poses for each rig by itself (`src/pose.mjs`).

To prepare a model, run `scripts/optimize_glb.py` in a headless Blender 5.2. Use `--target-height 1.60` for a bot or `1.25` for an agent, and `--strip-animations` when it shares the walk cycle.

Fields in `assets/models/manifest.json`:

| Field | Meaning |
| --- | --- |
| `id` | Stable lowercase name. Saved outfits refer to it. |
| `name`, `en` | Display name, and an optional English one |
| `keywords` | Words in a bot's name that pick this character. The most matches win, then the longest word. |
| `agent` | Use instead of `keywords` to dress one type of agent |
| `file`, `alternate` | The model, and an optional fallback, relative to `assets/models/` |
| `sharedWalk` | `true` when the rig has the same joint names and axes as the bundled ones |
| `shape`, `color` | The simple figure shown if no model loads |
| `aliases` | Older ids that should still find this character |

Run `node scripts/thumbs.mjs` afterwards to draw the portraits.

## README and store pictures

They are made from the live panel with an invented team (`scripts/demo.mjs`), never from a real workspace.

```sh
node scripts/cards.mjs                       # themes, cast and perks, needs cwebp
node scripts/store.mjs                       # icon, cover and screenshots of the plugin page
node scripts/film.mjs && scripts/gif.sh      # the demo, needs ffmpeg and gifsicle
```

## Online demo

[The demo](https://oil-oil.github.io/oil-orca-office/) is the real panel from `src/` on a small stand-in for Orca in `pages/`, with an invented team. GitHub Actions builds and publishes it on every push that touches it.

```sh
npm run pages          # puts the site together in .orca/pages
npm run pages:smoke    # builds it, then tries it in Chrome at desktop and phone size
```

## Where things are

| File in `src/` | Job |
| --- | --- |
| `worker.ts`, `office.ts`, `bots.ts` | Read Orca and prepare the team |
| `panel.mjs`, `stage.mjs` | Menus, camera and drawing |
| `registry.mjs`, `models.mjs`, `pose.mjs` | Who wears what, loading and posing |
| `plan.mjs`, `crew.mjs` | Floor plan, desks, routes and who goes where |
| `room.mjs`, `garden.mjs`, `neighbourhood.mjs` | The house and what surrounds it |
| `themes.mjs`, `ambience.mjs`, `calendar.mjs`, `festive.mjs`, `weather.mjs` | Finishes, light, seasons and holidays |
| `language.mjs` | Which language to speak. The texts are in `panel.mjs` and `screens.mjs`. |
| `fx.mjs`, `screens.mjs` | Confetti, notes, the whip and the monitors |

`npm run build` only regenerates the bundled Three.js.
