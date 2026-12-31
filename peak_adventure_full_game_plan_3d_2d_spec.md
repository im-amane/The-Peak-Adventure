# Peak Adventure — Full Game Design & 3D/2D Engineering Plan

## 1. Game Identity & Platform
- **Genre:** Mature Dark Sci-Fi Action RPG (inspired by **Darkrise**).
- **Aspect Ratio:** Strict **16:9 Widescreen** (`1280×720` reference frame), mature atmospheric visual style (no cartoon/kid-oriented proportions).
- **Platform:** **Telegram Bot Mini App** supporting both:
  - **Bot DM:** Solo Story Campaign, Character/Gear progression, 25-Level World Map, Mini-Games, Reward Vault.
  - **Group Chat:** Instant party formation, Co-op Boss Raids, 1v1 PvP Duels, and live leaderboard challenges launched directly from group threads.

---

## 2. Story-First Narrative Architecture
- **Story is the Spine:** Every world, level, and boss encounter is unlocked through narrative chapters—no meaningless grinding.
- **Special Emotional Missions:** Dedicated story arcs featuring voiced NPC dialogues, moral choices, sacrifice/betrayal beats, and character-bond cutscenes.
- **Compact Quest UX:** On-screen HUD shows **only a small Quest symbol button** (`[!]`). Tapping it opens the full Story & Mission drawer without cluttering the 16:9 viewport.

---

## 3. Dual-Dimension Gameplay Engine (3D Overworld + 2D Interiors & Combat)
| Mode | Visual Dimension | Where It Runs | Core Experience |
| :--- | :--- | :--- | :--- |
| **Overworld Exploration** | **3D** | Towns, Sci-Fi Outposts, Bridges, World Frontiers | Free movement, NPCs, animated buildings with glowing borders, portals to levels. |
| **Building Interiors** | **2D** | Guild Hall, Armory, Mini-Game Lounge, NPC Shelters | Side-view Darkrise-style atmospheric rooms with interactive stations. |
| **Combat & Boss Fights** | **2D** | All 25 Map Levels, Boss Arenas, 1v1 Duels | Fast, weighty 2D side-scrolling action combat with skills, dodges, elemental combos. |

---

## 4. 25-Level World Map & Progression
- **5 Distinct Sci-Fi Worlds × 5 Levels Each = 25-Level Map:**
  1. **Levels 01–05 — Rusthaven Outpost** (Industrial frontier, Rogue Drones, Warden-01 Boss)
  2. **Levels 06–10 — Cryo-Vaults of Vesper** (Frozen research ruins, Frost Stalkers, Cryo-Matriarch Boss)
  3. **Levels 11–15 — Obsidian Forge** (Volcanic reactor core, Magma Sentinels, Forge Titan Boss)
  4. **Levels 16–20 — Biolume Abyss** (Submerged alien caverns, Void Crawlers, Leviathan Core Boss)
  5. **Levels 21–25 — Zenith Citadel** (Orbital dark-matter spire, Elite Knights, Sovereign Apex Boss)
- **Monster Variety:** Normal patrols, shielded elites, elemental casters, and multi-phase World Bosses.

---

## 5. Systems Inside the Game
- **Character & Gear Customisation:** Exo-armor sets, energy blades/rifles, visual aura skins, and stat builds.
- **Pets & Companions:** Combat/utility sci-fi drones & bio-pets that level up and trigger passive skills.
- **Magical Items, Elements & Crystals:** 4 core elements (**Plasma, Cryo, Void, Terra**) + socketable **Crystals** for weapon/armor infusions.
- **Multiplayer (Play, Fight, Duel):** Co-op Boss Raids (2–4 players) and real-time 1v1 PvP Duels with Telegram friends.
- **Mini-Game Lounge (Inside Town Buildings):**
  - **Mines** (risk-reward tactical grid)
  - **Cards** (strategic sci-fi duel deck)
  - **Ludo** (multiplayer board match in Telegram groups)
  - **Chess** (ranked 1v1 tactical match)
  - **Waifu / Husbando** (companion bond, story affinity & collection system)

---

## 6. 3D-2D Model, Rigging & Physics Standards (Zero-Defect Rules)
1. **Articulated Skeletal Rig:** Every character has separate hierarchical bones (pelvis, spine, head, upper/lower arms, hands, thighs, shins, feet). Arms and legs **swing independently** during walk/run/attack cycles—never fused to the body.
2. **Upright Forward-Facing Locomotion:** Character runs upright and faces the direction of travel—never hunched forward or running backwards.
3. **Terrain & Collision Integrity:**
   - Characters **cannot pass through** walls, rocks, NPCs, or buildings.
   - Characters **cannot walk/run on water or mid-air** (strict navmesh & shoreline/cliff colliders).
4. **Grounded Buildings & Environment:**
   - Every building sits firmly on terrain foundations (never floating or sunken into the ground).
   - Buildings feature **visible borders, animated beacons/doors/vents, and interior portals** so they feel alive and important.
5. **Shading, Texturing & Structure:** Proper PBR-inspired lighting, rim highlights, surface normal detail, and internal skeletal structure on all props and creatures.

---

## 7. Audio, Voice & Professional Chrome
- **Start Screen & Loading Screen:** Atmospheric 16:9 title screen with animated backdrop, followed by a lore-rich loading screen.
- **Audio Stack:** Dynamic BGM (overworld ambient vs 2D boss intensity), crisp combat SFX, and voiced NPC/story lines with quick mute/volume toggles.
- **Professional Iconography:** Clean sci-fi icon buttons across the HUD; Quest tracker stays a minimal icon until tapped.

---

## 8. Real-Money & Fair Economy Architecture
- **No Fake Fast Results:** All combat outcomes, boss drops, mini-game results (Mines, Cards, Ludo, Chess), and crystal rolls are **server-authoritative** and cryptographically/logically verified—never client-side faked.
- **Anti-Cheat & Rate Limits:** Server validates movement bounds, skill cooldowns, and damage math before awarding withdrawable/tradeable rewards (Telegram Stars / TON-compatible vault).
