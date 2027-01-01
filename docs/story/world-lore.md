# Peak Adventure — World Lore

> Phase 1 foundation document. Original sci-fi anime adventure for Telegram Mini App.
> This phase defines story and world structure only. It does not claim the game is playable yet.

## 1. The World: Auralis and the Peak

Auralis is a mountain world built around one impossible structure: **the Peak**, a
kilometre-high spire of black alloy and living crystal that pierces the clouds above
Skyreach Village. Nobody alive built it. Every road, river, weather pattern and
settlement in the seven regions exists in the Peak's shadow, and every compass on
Auralis points not north, but toward the Peak.

Three hundred years ago the sky broke. A ring of light — the **Shattering** — split
above the Peak, crystal shards rained across the regions, and the machines of the
ancient world woke up wrong. Since then the Peak has pulsed once every night at
midnight: a single deep tone, felt in the teeth, that makes crystals glow and
monsters stir. Villagers call it the **Heartbeat**. In the last year the Heartbeat
has grown faster. Something inside the Peak is counting down.

## 2. Crystal Energy: Resonite

The crystals scattered across Auralis are **Resonite** — a programmable energy
lattice. Resonite does three things, and all three matter to the story:

1. **Power.** A charged shard can run a sky-ferry, a forge, or a village lamp for a
   season. Every settlement's survival depends on its Resonite supply.
2. **Memory.** Resonite stores patterns. Touch a shard with the right resonance and
   it replays fragments of what happened near it — voices, images, final moments.
   The ancient civilization used Resonite the way we use recordings and letters.
3. **Resonance.** Rare people, called **Listeners**, can hear and shape Resonite's
   tone. A Listener can calm a shard, overload it, or hear the memory inside it.
   Listeners are revered, feared, and — lately — disappearing.

Resonite comes in elemental flavours shaped by where it grew: Gale (wind, Skyreach),
Verdant (life, Forest), Frost (stillness, Frostpeak), Ember (heat, Flame Gorge),
Umbral (shadow, Ancient Ruins), and Prism (pure light, Crystal Cavern). A shard
tuned to one element destabilises near its opposite, which is why caravans never
mix Frost and Ember cargo.

## 3. The Ancient Civilization: The Veyr

The Peak was built by the **Veyr**, a starfaring civilization that treated Auralis
as a lifeboat. Their plan, recovered from Resonite memories, was simple and
desperate: their home system was dying, so they seeded Auralis with a terraforming
spire (the Peak), an orbital ring to regulate climate, and Resonite to store their
knowledge — and their minds — until the world was ready to wake them.

The Shattering was the ring failing. The Veyr never woke. Their machines kept
running their last instructions for three hundred years: guard the Peak, maintain
the regions, and **keep the Sleepers asleep until the world is ready**. Nobody
knows what "ready" means, and the machines no longer agree with each other.

## 4. Origin of Monsters: The Nullborn

Monsters are not demons. They are **Nullborn** — animals, machines and occasionally
people whose Resonite patterns were overwritten by the **Null Signal**, a corrupted
broadcast leaking from deep inside the Peak since the Shattering. A Nullborn
creature keeps its shape but loses its purpose: a guardian drone attacks the village
it protected, a forest stag grows crystal antlers and hunts Listeners, a miner
forgets his name and digs toward the Peak until he drops.

Nullborn are drawn to strong resonance — charged crystals and Listeners. That is
why monster attacks have risen as the Heartbeat quickens: the Null Signal is
getting louder, and it is learning to aim.

## 5. The Protagonist: Arin Vale

**Arin Vale**, 17, is a sky-ferry mechanic's apprentice in Skyreach Village — quick
with a wrench, quicker with a joke, and quietly furious at a world that took his
mother. **Lena Vale** was Skyreach's Listener, the woman who kept the village
crystals calm. Five years ago she walked into the Ancient Ruins during a Heartbeat
storm and never came back. The village calls it an accident. Arin calls it a
question nobody will answer.

On the night the story begins, Arin repairs a crashed ferry and finds a Resonite
shard in its engine that should not exist: a **Prism shard** far from the Crystal
Cavern, warm to the touch, playing his mother's voice saying his name — and one
sentence: *"Don't let them finish the Song."*

Arin is a Listener, stronger than his mother ever was, and the shard has tuned
itself to him. Every faction on Auralis wants that shard, that voice, or Arin
himself. He wants one thing: to climb the Peak, find the truth, and bring his
mother home — or learn why he can't.

## 6. The Antagonist: Director Mael Voss

**Mael Voss**, Director of the **Helix Order**, is the most powerful man on Auralis.
The Order controls Resonite refining, Listener registration, and the only working
sky-fleet. Voss is not a cackling villain; he is a grieving engineer with a plan.
His daughter died in a Nullborn attack that the Order's own records say should have
been impossible. His conclusion: the Peak's systems are failing, the Null Signal
will eventually overwrite everyone, and the only fix is to **restart the Peak** —
trigger the Veyr awakening protocol, reboot the world's resonance, and let the
Sleepers' machines purge the corruption.

The cost, which Voss has calculated and accepted: a restart wipes every Resonite
memory on Auralis — every recording, every stored mind, every trace of the dead —
and anyone mid-resonance when it fires. Including, very likely, every Listener
alive. Voss calls it a price. Arin calls it murdering his mother a second time.

Voss needs exactly five **Key Shards** to sing the restart sequence — the
**Song** Lena warned about: the Gale Key Shard (Skyreach Village), Verdant Key
Shard (Verdant Forest), Frost Key Shard (Frostpeak Mountains), Ember Key Shard
(Flame Gorge), and Umbral Key Shard (Ancient Ruins). He already has agents
hunting them. Arin's Prism shard is his personal Resonite shard, not one of the
five Key Shards; because it can hear the others, he is the only one who can
reach them first.

## 7. The Main Mystery

Three questions drive all five chapters:

1. **What is the Song?** Lena's warning, the quickening Heartbeat, and Voss's
   restart sequence are the same melody heard three ways.
2. **What happened to Lena Vale?** Her memories surface in shards across every
   region, always one step ahead of Arin — as if she left a trail on purpose.
3. **Who is broadcasting the Null Signal?** The corruption has a pattern. Patterns
   have authors. The final chapter reveals the Signal is not a malfunction: it is a
   Veyr Sleeper who woke up alone, in the dark, three hundred years ago — and has
   been screaming into the resonance ever since. The monsters are its nightmares.
   The restart would kill it. So would leaving it alone, eventually, kill everyone.

The ending choice is therefore not good versus evil. It is: **silence the Peak,
restart the Peak, or teach the Peak a new Song** — and only a Listener who has
heard every region's tone can attempt the third.

## 8. The Seven Regions

One main world, seven regions, arranged around the Peak. Full structured data lives
in `data/world/regions.json`; connections and unlocks in
`data/world/map-connections.json`.

### 8.1 Skyreach Village (Chapter 1)
- **Environment:** Terraced village on a green shoulder of the Peak; sky-ferry docks,
  windmills, rope bridges, perpetual morning mist.
- **Visual identity:** Warm wood, teal roofs, Gale-crystal lanterns, banners snapping
  in constant wind. The safest, brightest palette in the game.
- **Important locations:** Vale Workshop (home), Ferry Dock, Listener's Shrine,
  Windmill Heights, the Fallen Ferry crash site.
- **NPCs:** Elder Mira Solace (village head), Juno Park (ferry engineer, comic relief
  and tutorial voice), Old Tam (shard trader).
- **Enemies:** Corrupted maintenance drones, Gale wisps, a Nullborn sky-roc.
- **Secrets:** Lena's hidden workshop cache; a memory shard under the Shrine.
- **Story relevance:** Arin's home, the Prism shard, the first Key Shard (Gale), and
  the Helix Order's first attempt to take both.

### 8.2 Verdant Forest (Chapter 2)
- **Environment:** Giant glowing rainforest fed by Resonite springs; canopy walkways,
  root-cathedrals, bioluminescent rivers.
- **Visual identity:** Deep greens, gold pollen light, Verdant crystal blooms.
- **Important locations:** Canopy Town, the Heartroot, Spring of Echoes, poacher camps.
- **NPCs:** Warden Sefina (forest guardian), Kael Thorn (rival Listener and
  Order defector), the Rootless (exiled poachers).
- **Enemies:** Thorn beasts, spore swarms, Nullborn stag herd, Order harvester mechs.
- **Secrets:** A Veyr seed-vault; Lena's second memory.
- **Story relevance:** The Verdant Key Shard, Kael's defection, and proof the Order
  is strip-mining regions to fuel the restart.

### 8.3 Frostpeak Mountains (Chapter 3)
- **Environment:** Frozen high ranges, aurora skies, ice-locked Veyr observatory,
  villages carved into glacier walls.
- **Visual identity:** White, ice-blue, aurora ribbons, Frost crystal spires.
- **Important locations:** Glacierhold, the Observatory, the Frozen Choir (Veyr statues
  mid-song), avalanche passes.
- **NPCs:** Captain Sera Flint (sky-fleet deserter), Mother Yara (Glacierhold elder),
  a Veyr archivist construct that still thinks the Shattering was yesterday.
- **Enemies:** Frost wolves, ice golems (Veyr sentries), Nullborn wyrm.
- **Secrets:** The Observatory star-chart showing what the Veyr fled from.
- **Story relevance:** The Frost Key Shard and the truth about the Sleepers — they
  are minds in Resonite, and the restart would erase them.

### 8.4 Ancient Ruins (Chapter 5, first half; glimpsed from Chapter 1)
- **Environment:** The Veyr city at the Peak's base: drowned plazas, leaning towers,
  Resonite vines, silence where birds should be.
- **Visual identity:** Black alloy, white stone, Prism light leaking through cracks.
- **Important locations:** The Gate of Tones, Lena's last camp, the Sleeper Vaults,
  the Descent.
- **NPCs:** The Archivist (a Veyr memory-construct), echoes of Lena.
- **Enemies:** Vault sentinels, Nullborn pilgrims, memory-wraiths.
- **Secrets:** Lena's fate; the Umbral Key Shard — the fifth and final Key
  Shard — hidden by Lena.
- **Story relevance:** Where Lena vanished, where the Sleepers sleep, and the door to
  the endgame.

### 8.5 Flame Gorge (Chapter 4, first half)
- **Environment:** A volcanic canyon of lava rivers, obsidian bridges and forge-towns
  built into cliff faces; Ember crystals grow like coals.
- **Visual identity:** Black rock, orange glow, ash rain, heat shimmer.
- **Important locations:** Cinderfall Forge-Town, the Smelter, Ashen Market, the
  Bridge of Bells.
- **NPCs:** Forgemaster Dain (who forged Lena's tuning fork), Dr. Ilya Ren (Order
  scientist beginning to doubt), smuggler twins Pip and Poppy.
- **Enemies:** Ember hounds, magma elementals (runaway forge constructs), Order
  enforcement squad.
- **Secrets:** The Order's shard-refinery and its prisoner Listeners.
- **Story relevance:** The Ember Key Shard, freeing the captured Listeners, and Ilya's
  defection with the restart schematics.

### 8.6 Crystal Cavern (Chapter 4, second half)
- **Environment:** A cathedral-scale cavern under the Peak where Prism Resonite grows
  in singing formations; every footstep chimes.
- **Visual identity:** Violet dark, prismatic refractions, mirror pools, light beams.
- **Important locations:** The Choir Deep, Mirror Lake, the First Shard's cradle.
- **NPCs:** The Cavern Hermit (a Listener who heard too much), Lena's strongest echo.
- **Enemies:** Prism bats, crystal golems, the Cavern Guardian.
- **Secrets:** The origin of Arin's shard; the melody of the new Song, incomplete.
- **Story relevance:** The origin and power of Arin's personal Prism shard (not a
  Key Shard), and Arin learning he is not just hearing the Song — he can change it.

### 8.7 Shadow Citadel (Chapter 5, second half)
- **Environment:** The Helix Order's fortress fused into the Peak's flank: a vertical
  city of black glass, searchlights and Umbral crystal reactors.
- **Visual identity:** Black, violet, surgical white light; the anti-Skyreach.
- **Important locations:** The Director's Spire, Listener cells, the Song Engine,
  the Peak's Heart chamber.
- **NPCs:** Mael Voss, Warden-General Cassia Voss (his sister, his conscience),
  imprisoned Listeners.
- **Enemies:** Order elites, Umbral constructs, the Nullborn avatar of the Sleeper.
- **Secrets:** Voss's daughter's memory shard — the reason for everything.
- **Story relevance:** The finale: the Song, the Sleeper, the choice.

## 9. Tone and Themes

- **Genre:** Sci-fi anime adventure — sky-ferries and ancient starships, crystal
  technology instead of magic, a boy with a wrench against an empire of engineers.
- **Themes:** Grief and what we owe the dead; memory as a place you can visit;
  whether saving the world justifies erasing it; found family (Juno, Kael, Sera).
- **Promise to the player:** Every region answers one question and asks a harder one.
  The Peak is always visible. The Heartbeat is always counting.
