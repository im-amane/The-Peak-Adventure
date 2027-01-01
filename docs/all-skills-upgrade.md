# All-skills / all-tools upgrade — what was actually used

Peak Adventure runs as a Telegram Mini App in a phone browser, so only
JavaScript/WebGL can ship in the game. Skills are development guidance, not
runtime code. Native C++/Godot tools cannot be embedded directly; where that
is the case, their portable principle was implemented in TypeScript and the
limit is stated plainly instead of claiming the binary is inside the game.

## Playable result

- Loading → home menu → Play / Explore World / How to Play.
- Chapter 1 quest chain: collect 8 Resonite motes → defeat 5 Nullborn →
  defeat the Gale Roc at the Peak viewpoint → free roam. Canon, seven
  regions and the five Key Shards are unchanged; Arin's Prism stays separate.
- CAST is now a real attack: mana cost, cooldown, aim assist, pooled
  projectile, swept collision, crits, damage numbers, hit VFX.
- Enemies: Null Slime, Frost Wisp, Ember Imp and Gale Roc boss with
  perception, chase, separation, attack cooldown, HP bars and respawn.
- NPCs (Elder Mira, Tam, Juno) with proximity TALK dialogue, Prism wisp pet
  with spring follow and mote magnet, quest marker beam and distance.
- RPG layer: HP/MP/XP/level, coins, daily reward, achievements, pause menu,
  coin shop (heal / damage / max HP), sound and quality settings, reset save.
- Save: versioned localStorage plus Telegram CloudStorage when available.
- Minimap with regions, enemies, quest target and player heading.
- Procedural WebAudio ambience and SFX; no audio download, unlock on tap.
- Telegram Mini App init: ready/expand, header/background colour, haptics.
- Portrait FOV widened so Arin and controls fit phone portrait better.
- Test hooks `render_game_to_text()` and `advanceTime(ms)`, plus unit tests.

## Tool mapping (honest)

| Installed tool | How it contributed | Limit |
|---|---|---|
| FastNoiseLite | Deterministic value-noise fBm scatter for motes, implemented in TS | Principle/portable algorithm; terrain heights frozen to protect canon layout |
| Recast Navigation | Nav graph + A* steering around village colliders, crowd separation | Not the C++ Recast binary; open terrain does not need a full navmesh |
| Jolt Physics | Fixed 60 Hz simulation, swept projectile test, slope-aware character speed | Not a WASM rigid-body engine; Arin is kinematic by design |
| Effekseer | Pooled particle bursts, trails, rings, glow sprites | Not the Effekseer runtime; pooled Three.js Points keep low-end cost down |
| Material Maker | Procedural canvas pixel textures for enemies/NPC/pet, existing PBR-ish maps | No exported PNG pack, so no extra download |
| meshoptimizer | Shared geometry/materials, instancing already in world, pooled projectiles/particles | No glTF assets exist yet to compress; decoder would matter then |
| ozz-animation | Secondary motion: pet spring, enemy squash/stretch, sprite state timing | Arin is a sprite, so there is no skeleton to sample |
| WickedEngine | Rendering ideas: glow, light beam, vignette, adaptive quality | DX12/Vulkan engine cannot run in Telegram web; zero runtime contribution |
| godot_voxel | Voxel-style quest shrine cubes and distance/LOD thinking | Godot module cannot run here; voxel world is not Peak's style |
| Terrain3D | Heightfield/splat/minimap thinking on the existing terrain | Godot plugin cannot run here; existing procedural terrain retained |

## Skill mapping

Relevant guidance was applied from the game/router, browser-game,
open-game, gamedev-craft and awesome-skills packs: game loop, quest graph,
enemy perception/aggro, projectile combat, party follow, dialogue, minimap,
save systems, audio buses/feel, menu/shop flow, juice/VFX, nav, procedural
generation, frame pacing, mobile optimisation, game-feel QA and the
develop-web-game test loop. Telegram bot/Mini App guidance shaped menu-first
flow, haptics, CloudStorage and honest limits. Graphify was run on `src/`
(205 nodes, 337 edges) to audit architecture before editing. Ponytail kept
the change to one new gameplay module plus small hooks; Caveman keeps the
report short. Token-estimate skill is planning-only and has no runtime role.
Irrelevant engine packs (Unity/Unreal/Roblox-specific APIs) were not forced
into a Three.js game.

## Still not claimed

- No real multiplayer, duel, Telegram Stars earning or anti-cheat: those need
  a backend with Telegram `initData` validation and Payments. The coin shop
  is client-side game currency only.
- No sculpted/GLTF character model yet; Arin remains the approved pixel
  sprite. Regions beyond Skyreach remain lighter blockouts with full
  navigation, animation and palette.
- Phone feel is the final verdict; browser/logic tests do not prove it.
