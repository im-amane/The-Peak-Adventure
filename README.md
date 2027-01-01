# Peak Adventure

Sci-fi anime adventure game for Telegram Mini App.

## Current state

- **Phase 1** — story, world lore, characters, chapters and world-map data
  (`docs/story/`, `data/world/`).
- **Phase 2** — Auralis 3D world foundation: real Three.js 3D environment with
  the Peak at the centre and all seven regions placed around it, free orbit
  camera with zoom, and region fly-to navigation. No gameplay systems yet.
- **Phase 2.1 — animation polish** (incremental, world/story unchanged):
  global gusting wind driving trees/grass/flowers/stems/bushes/reeds,
  flags, chimney smoke, clouds and the windmill; region particle fields
  (Frostpeak snow, Flame Gorge embers, Shadow Citadel dark motes, Verdant
  pollen, Crystal Cavern sparkles, Ancient Ruins energy + rune rings,
  Skyreach petals/smoke); the five gold-ringed Key Shards as hero crystals
  with Arin's Prism kept separate and hue-cycling; Peak energy pulses and
  orbiting particles; waterfall mist and lake ripples; camera terrain
  collision and target limits; centralized delta-time animator registry
  with distance-based culling and adaptive quality step-down
  (pixel ratio → shadows → motes) for low-end Android.
- **Animation direction** — stylized real-3D models (no flat sprites for world
  objects) with procedural canvas textures, GPU wind-swayed trees/grass/
  flowers/reeds, flowing river/lake/waterfall, floating Resonite motes,
  pulsing/bobbing crystals, idle animation (windmill, ferry boat, flags,
  birds, Heartroot canopy), opening cinematic sweep, 🎬 Cinematic region
  tour, idle auto-rotate, and low-end Android tuning (pixel-ratio cap,
  smaller shadow map, fewer particles, adaptive quality step-down).

- **Phase 3.1 — Arin Vale player foundation**: articulated stylized 3D
  Arin (temporary primitive-built placeholder rig, not a finished sculpt;
  Prism shard worn at the chest, separate from the five Key Shards) with
  idle/walk/run/jump/fall/land animation states, camera-relative
  walk/run/jump movement grounded on the terrain, village obstacle
  collision, left virtual joystick + right JUMP button (multi-touch,
  keyboard WASD/Shift/Space fallback) and a smooth follow camera.
  Region buttons / Cinematic switch back to the world camera;
  "▶ Play as Arin" returns to the player. No combat/quests/multiplayer yet.
  Player code is modular: `src/player/` (character, animation,
  playerController, touchControls, followCamera).

- **Phase 3.1.1 — visual quality & camera overhaul** (gameplay/story
  preserved): layered instanced trees/pines with per-tree tint, detailed
  merged-geometry village houses (gable roofs, timber framing, shutters,
  flower boxes, foundations), stone plaza + market stalls + fences,
  terrain meadow/dry patches, sandy river banks, slope rock, path edge
  blending, richer lighting/fog/water; Arin presentation improved
  (tapered jacket, fringe/two-tone hair, scarf knot + second tail,
  backpack detail, knee/shin guards, fingers, larger capped Prism —
  still a placeholder, see `docs/character-asset-pipeline.md`); camera
  closer default framing, calmer orbit, analytic obstruction pull-in
  (houses/trees never hide Arin, user zoom restored); mobile UI compact
  header + scrollable region row under it in portrait and landscape,
  polished joystick/jump. No combat/quests/multiplayer added.

## Develop

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build into dist/
```

## Deploy

Node service (Belmo auto-detects `package.json` + `start` script). Do NOT use
a pip/Python build command — the build image has no `pip` (exit code 127):

- Install command: `npm install`
- Build command: `npm run build`
- Start command: `npm start`
- `server.js` serves `dist/` on `$PORT` (default 8000), Node standard
  library only. The committed `dist/` is a fallback; the build refreshes it.

After changing `src/`, run `npm run build` and commit the refreshed `dist/`.
