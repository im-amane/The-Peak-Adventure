import * as THREE from 'three';
import type { PlayerController, CircleCollider } from '../player/playerController';
import type { TouchControls } from '../player/touchControls';

/**
 * Peak Adventure playable slice: menu -> quest -> combat -> boss -> reward.
 * Portable ideas from the installed toolset, implemented for Telegram web:
 * FastNoiseLite-style fBm scatter, Recast-style nav graph + A*, Jolt-style
 * fixed-step/capsule assumptions in the caller/controller, Effekseer-style
 * pooled VFX, Material-Maker-style procedural maps, meshoptimizer-style
 * instancing/pooling, ozz-style secondary motion, Wicked-style glow/shafts.
 * Native Godot/Wicked/Jolt binaries cannot run inside a Telegram Mini App;
 * no such claim is made. Story canon, regions and Key Shards are untouched.
 */

export interface AdventureOptions {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  player: PlayerController;
  touch: TouchControls;
  groundHeight: (x: number, z: number) => number;
  colliders: CircleCollider[];
  regions: Record<string, THREE.Vector2>;
  regionNames: Map<string, string>;
  lowEnd: boolean;
  onPlay: () => void;
  onExplore: () => void;
  onQuality: (mode: 'auto' | 'high' | 'low') => void;
}

interface SaveData {
  level: number; xp: number; coins: number; maxHp: number; damage: number;
  quest: number; collected: number; defeated: number; bossDefeated: boolean;
  sound: boolean; quality: 'auto' | 'high' | 'low'; lastDaily: string;
  achievements: string[];
}
const SAVE_KEY = 'peak-adventure-save-v3';
const defaultSave = (): SaveData => ({
  level: 1, xp: 0, coins: 40, maxHp: 100, damage: 18, quest: 0,
  collected: 0, defeated: 0, bossDefeated: false, sound: true,
  quality: 'auto', lastDaily: '', achievements: [],
});

export const xpForLevel = (level: number) => 80 + (level - 1) * 55;
export const castDamage = (base: number, level: number, crit = false) =>
  Math.round((base + (level - 1) * 3) * (crit ? 1.75 : 1));

/** Deterministic value-noise fBm (FastNoiseLite-style, dependency-free). */
export function noise2(x: number, z: number): number {
  const hash = (ix: number, iz: number) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, sx), THREE.MathUtils.lerp(c, d, sx), sz) * 2 - 1;
}
export function fbm(x: number, z: number, octaves = 4): number {
  let v = 0, amp = 0.55, f = 1;
  for (let i = 0; i < octaves; i++) { v += noise2(x * f, z * f) * amp; f *= 2.03; amp *= 0.5; }
  return v;
}

/** Small A* over a nav graph (Recast-style steering target selection). */
export function astar(start: number, goal: number, edges: Map<number, number[]>,
  pos: Array<{ x: number; z: number }>): number[] {
  if (!pos[start] || !pos[goal]) return [];
  if (start === goal) return [start];
  const open = new Set([start]);
  const came = new Map<number, number>();
  const g = new Map([[start, 0]]);
  const h = (n: number) => Math.hypot(pos[n].x - pos[goal].x, pos[n].z - pos[goal].z);
  while (open.size) {
    let cur = -1, best = Infinity;
    for (const n of open) { const f = (g.get(n) ?? Infinity) + h(n); if (f < best) { best = f; cur = n; } }
    if (cur === goal) {
      const path = [cur];
      while (came.has(path[0])) path.unshift(came.get(path[0])!);
      return path;
    }
    open.delete(cur);
    for (const next of edges.get(cur) ?? []) {
      const cost = (g.get(cur) ?? Infinity) + Math.hypot(pos[cur].x - pos[next].x, pos[cur].z - pos[next].z);
      if (cost < (g.get(next) ?? Infinity)) { came.set(next, cur); g.set(next, cost); open.add(next); }
    }
  }
  return [];
}

type EnemyKind = 'slime' | 'wisp' | 'imp' | 'roc';
interface Enemy {
  kind: EnemyKind; group: THREE.Group; mesh: THREE.Mesh;
  hp: number; maxHp: number; speed: number; damage: number; xp: number; coins: number;
  home: THREE.Vector3; vel: THREE.Vector3; attackCd: number; hitT: number;
  phase: number; alive: boolean; respawnT: number; bar: THREE.Mesh; barBg: THREE.Mesh;
  navTarget: THREE.Vector3 | null;
}
interface Mote { mesh: THREE.Mesh; pos: THREE.Vector3; active: boolean; phase: number }
interface Projectile { mesh: THREE.Mesh; glow: THREE.Sprite; vel: THREE.Vector3; life: number; active: boolean }
interface Npc { name: string; line: string; pos: THREE.Vector3; group: THREE.Group }

const QUESTS = [
  { title: 'Chapter 1 · The Shard That Spoke', text: 'Collect Resonite motes', goal: 8 },
  { title: 'Nullborn in Skyreach', text: 'Defeat Nullborn', goal: 5 },
  { title: 'Gale Roc Awakens', text: 'Defeat the Gale Roc at the Peak viewpoint', goal: 1 },
  { title: 'Auralis Free Roam', text: 'Explore regions · collect motes · grow stronger', goal: 0 },
];

function pixelTexture(kind: EnemyKind | 'elder' | 'smith' | 'villager' | 'pet'): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const x = c.getContext('2d')!;
  const px = (a: number, b: number, w: number, h: number, col: string) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  if (kind === 'slime') {
    px(8, 22, 32, 18, '#3b2a63'); px(12, 14, 24, 12, '#6d4bd8'); px(16, 10, 16, 8, '#9a6bff');
    px(15, 24, 5, 7, '#e8fbff'); px(29, 24, 5, 7, '#e8fbff'); px(17, 26, 2, 3, '#17121e'); px(31, 26, 2, 3, '#17121e');
    px(21, 34, 7, 2, '#ff9ad5'); px(12, 16, 5, 3, '#d9c8ff');
  } else if (kind === 'wisp') {
    px(17, 6, 14, 24, '#bfefff'); px(13, 12, 22, 18, '#6fc7e8'); px(19, 18, 4, 6, '#12304a'); px(27, 18, 4, 6, '#12304a');
    px(15, 30, 5, 12, '#6fc7e8'); px(23, 30, 5, 15, '#bfefff'); px(30, 30, 5, 10, '#6fc7e8');
  } else if (kind === 'imp') {
    px(15, 12, 18, 18, '#7a2e35'); px(10, 6, 7, 12, '#3d1626'); px(31, 6, 7, 12, '#3d1626');
    px(18, 19, 4, 5, '#ffd98a'); px(27, 19, 4, 5, '#ffd98a'); px(19, 30, 11, 12, '#4a1626');
    px(13, 42, 7, 4, '#2b1a20'); px(28, 42, 7, 4, '#2b1a20'); px(22, 25, 5, 2, '#ffcf7a');
  } else if (kind === 'roc') {
    px(4, 18, 18, 7, '#5e2a3e'); px(26, 18, 18, 7, '#5e2a3e'); px(8, 25, 14, 6, '#7a2e35'); px(26, 25, 14, 6, '#7a2e35');
    px(18, 12, 13, 20, '#e8d9b8'); px(20, 6, 9, 10, '#f3e9d2'); px(28, 10, 9, 4, '#d9a441');
    px(24, 10, 3, 3, '#17121e'); px(21, 32, 3, 9, '#d9a441'); px(27, 32, 3, 9, '#d9a441');
  } else if (kind === 'pet') {
    px(12, 20, 24, 16, '#f3e9d2'); px(8, 10, 9, 14, '#e8c87a'); px(31, 10, 9, 14, '#e8c87a');
    px(17, 25, 4, 5, '#33204a'); px(28, 25, 4, 5, '#33204a'); px(22, 31, 5, 3, '#7a2e35');
    px(20, 14, 8, 8, '#9a6bff'); px(36, 26, 9, 6, '#d9a441');
  } else {
    const robe = kind === 'elder' ? '#4a3d6b' : kind === 'smith' ? '#5a3a24' : '#2f6e5e';
    const hair = kind === 'elder' ? '#e8e4f2' : kind === 'smith' ? '#2b1a20' : '#6b4423';
    px(17, 5, 14, 14, '#e8b98a'); px(15, 3, 18, 7, hair); px(19, 12, 3, 3, '#17121e'); px(27, 12, 3, 3, '#17121e');
    px(14, 19, 20, 22, robe); px(11, 22, 5, 15, robe); px(32, 22, 5, 15, robe);
    px(21, 22, 6, 6, '#d9a441'); px(16, 41, 6, 5, '#33241a'); px(27, 41, 6, 5, '#33241a');
    if (kind === 'elder') { px(35, 12, 3, 30, '#7a4e2c'); px(33, 7, 7, 7, '#9a6bff'); }
    if (kind === 'smith') px(18, 24, 12, 12, '#33241a');
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = true;
  unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      this.ambient();
    }
    void this.ctx.resume();
  }
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  private ambient(): void {
    if (!this.ctx || !this.master) return;
    [196, 246.9, 293.7].forEach((f, i) => {
      const o = this.ctx!.createOscillator(), g = this.ctx!.createGain();
      o.type = 'sine'; o.frequency.value = f; g.gain.value = 0.012;
      const lfo = this.ctx!.createOscillator(), lg = this.ctx!.createGain();
      lfo.frequency.value = 0.07 + i * 0.03; lg.gain.value = 0.006;
      lfo.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(this.master!);
      o.start(); lfo.start();
    });
  }
  play(name: 'cast' | 'hit' | 'collect' | 'hurt' | 'level' | 'quest' | 'click' | 'boss'): void {
    if (!this.enabled) return;
    this.unlock();
    if (name === 'cast') { this.tone(620, 0.22, 'sine', 0.16, 520); this.tone(1240, 0.16, 'triangle', 0.07, 300, 0.04); }
    if (name === 'hit') this.tone(180, 0.12, 'square', 0.08, -90);
    if (name === 'collect') { this.tone(880, 0.12, 'sine', 0.1); this.tone(1320, 0.16, 'sine', 0.08, 0, 0.07); }
    if (name === 'hurt') this.tone(130, 0.2, 'sawtooth', 0.09, -55);
    if (name === 'level' || name === 'quest') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.1, 0, i * 0.09));
    if (name === 'click') this.tone(440, 0.06, 'triangle', 0.06);
    if (name === 'boss') { this.tone(98, 0.7, 'sawtooth', 0.1, 40); this.tone(147, 0.6, 'triangle', 0.09, 0, 0.12); }
  }
}

export class AdventureGame {
  started = false;
  paused = false;
  private save: SaveData;
  private hp: number; private mana = 100; private maxMana = 100;
  private enemies: Enemy[] = [];
  private motes: Mote[] = [];
  private projectiles: Projectile[] = [];
  private npcs: Npc[] = [];
  private pet!: THREE.Group; private petPos = new THREE.Vector3(); private petVel = new THREE.Vector3();
  private marker!: THREE.Group;
  private audio = new GameAudio();
  private root: HTMLDivElement;
  private els = new Map<string, HTMLElement>();
  private wasCasting = false; private castCd = 0; private invuln = 0;
  private toastT = 0; private saveT = 0; private mapT = 0; private time = 0;
  private playMode = false; private nearNpc: Npc | null = null;
  private bossSpawned = false; private boss: Enemy | null = null;
  private navPos: Array<{ x: number; z: number }> = [];
  private navEdges = new Map<number, number[]>();
  private particles!: THREE.Points;
  private pPos!: Float32Array; private pVel!: Float32Array; private pLife!: Float32Array; private pCursor = 0;
  private rings: Array<{ mesh: THREE.Mesh; life: number }> = [];
  private floaters: Array<{ el: HTMLDivElement; pos: THREE.Vector3; life: number }> = [];
  private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3();

  constructor(private opts: AdventureOptions) {
    this.save = this.loadSave();
    this.hp = this.save.maxHp;
    this.audio.enabled = this.save.sound;
    this.root = document.createElement('div');
    this.root.id = 'adventure-ui';
    this.root.innerHTML = `
      <section id="game-menu" aria-label="Peak Adventure menu">
        <div class="menu-card">
          <div class="menu-kicker">AURALIS · CHAPTER 1</div>
          <h2>PEAK<br>ADVENTURE</h2>
          <p>Arin Vale · Listener of the Prism</p>
          <button id="menu-play" class="menu-main">▶ &nbsp;PLAY</button>
          <button id="menu-explore">🌍 &nbsp;EXPLORE WORLD</button>
          <button id="menu-how">✦ &nbsp;HOW TO PLAY</button>
          <div id="menu-stats"></div>
          <small>Joystick move · CAST attack · collect Resonite · defeat Nullborn</small>
        </div>
      </section>
      <section id="player-hud" hidden>
        <div class="portrait">✦</div>
        <div class="bars">
          <div class="bar-row"><span id="hp-text"></span><div class="bar hp"><i id="hp-fill"></i></div></div>
          <div class="bar-row"><span id="mp-text"></span><div class="bar mp"><i id="mp-fill"></i></div></div>
          <div class="bar xp"><i id="xp-fill"></i></div>
        </div>
        <div id="level-badge"></div><div id="coin-badge"></div>
      </section>
      <section id="quest-card" hidden><b id="quest-title"></b><span id="quest-text"></span><em id="quest-dist"></em></section>
      <canvas id="minimap" width="132" height="132" hidden></canvas>
      <button id="pause-btn" hidden aria-label="Pause">Ⅱ</button>
      <button id="interact-btn" hidden>💬 TALK</button>
      <div id="toast" hidden></div><div id="hurt-flash"></div>
      <section id="pause-menu" hidden>
        <div class="menu-card small"><h3>Adventure Menu</h3><div id="pause-stats"></div>
          <button id="resume-btn" class="menu-main">▶ RESUME</button>
          <button id="shop-heal">❤️ Heal · 20 coins</button>
          <button id="shop-damage">✦ Prism Damage +4 · 60</button>
          <button id="shop-hp">🛡️ Max HP +20 · 80</button>
          <button id="sound-btn"></button><button id="quality-btn"></button>
          <button id="reset-btn" class="danger">Reset Save</button>
        </div>
      </section>
      <section id="revive-menu" hidden><div class="menu-card small">
        <h3>The Song fades…</h3><p>Arin fell, but the Prism remembers.</p>
        <button id="revive-btn" class="menu-main">✦ REVIVE IN SKYREACH</button></div>
      </section>`;
    document.body.appendChild(this.root);
    this.root.querySelectorAll('[id]').forEach((el) => this.els.set(el.id, el as HTMLElement));
    this.bindUi();
    this.buildNav();
    this.buildWorldEntities();
    this.initTelegram();
    this.refreshHud(); this.refreshMenu();
    document.body.classList.add('menu-open');
    document.body.dataset.gamePhase = 'all-skills';
    document.body.dataset.questStage = String(this.save.quest);
    this.dailyReward(false);
  }

  private el(id: string): HTMLElement { return this.els.get(id)!; }
  private loadSave(): SaveData {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? { ...defaultSave(), ...JSON.parse(raw) as Partial<SaveData> } : defaultSave();
    } catch { return defaultSave(); }
  }
  private persist(): void {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch { /* private mode */ }
    const tg = (window as unknown as { Telegram?: { WebApp?: { CloudStorage?: { setItem(k: string, v: string): void } } } }).Telegram;
    try { tg?.WebApp?.CloudStorage?.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch { /* optional */ }
    document.body.dataset.questStage = String(this.save.quest);
  }
  private initTelegram(): void {
    const setup = () => {
      const tg = (window as unknown as { Telegram?: { WebApp?: {
        ready(): void; expand(): void; setHeaderColor(c: string): void; setBackgroundColor(c: string): void;
        HapticFeedback?: { impactOccurred(s: string): void };
      } } }).Telegram?.WebApp;
      if (!tg) return;
      tg.ready(); tg.expand();
      try { tg.setHeaderColor('#24182e'); tg.setBackgroundColor('#17121e'); } catch { /* older client */ }
      document.body.dataset.telegramMiniApp = 'true';
    };
    if ((window as unknown as { Telegram?: unknown }).Telegram) setup();
    else {
      const s = document.createElement('script');
      s.src = 'https://telegram.org/js/telegram-web-app.js'; s.async = true;
      s.onload = setup; document.head.appendChild(s);
    }
  }
  haptic(): void {
    const tg = (window as unknown as { Telegram?: { WebApp?: { HapticFeedback?: { impactOccurred(s: string): void } } } }).Telegram;
    try { tg?.WebApp?.HapticFeedback?.impactOccurred('light'); } catch { /* optional */ }
    navigator.vibrate?.(12);
  }

  private bindUi(): void {
    const click = (id: string, fn: () => void) => this.el(id).addEventListener('click', () => { this.audio.unlock(); this.audio.play('click'); fn(); });
    click('menu-play', () => this.startPlay());
    click('menu-explore', () => { this.started = true; this.el('game-menu').hidden = true; document.body.classList.remove('menu-open'); this.showHud(false); this.opts.onExplore(); });
    click('menu-how', () => this.toast('Left joystick: move · JUMP · ✦ CAST attacks nearest Nullborn · follow gold marker · TALK near villagers', 5200));
    click('pause-btn', () => this.setPaused(true));
    click('resume-btn', () => this.setPaused(false));
    click('revive-btn', () => this.revive());
    click('interact-btn', () => this.interact());
    click('shop-heal', () => this.buy('heal'));
    click('shop-damage', () => this.buy('damage'));
    click('shop-hp', () => this.buy('hp'));
    click('sound-btn', () => { this.save.sound = !this.save.sound; this.audio.enabled = this.save.sound; this.persist(); this.refreshMenu(); });
    click('quality-btn', () => {
      this.save.quality = this.save.quality === 'auto' ? 'high' : this.save.quality === 'high' ? 'low' : 'auto';
      this.opts.onQuality(this.save.quality); this.persist(); this.refreshMenu();
    });
    click('reset-btn', () => {
      this.save = defaultSave(); this.hp = this.save.maxHp; this.mana = this.maxMana;
      this.bossSpawned = false; if (this.boss) { this.boss.alive = false; this.boss.group.visible = false; }
      this.persist(); this.refreshHud(); this.refreshMenu(); this.toast('New adventure save created');
    });
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'e' || e.key.toLowerCase() === 'f') this.interact();
      if (e.key === 'Escape' && this.started) this.setPaused(!this.paused);
      if (e.key === 'Enter' && !this.started) this.startPlay();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.persist(); });
  }
  private startPlay(): void {
    this.started = true; this.paused = false;
    this.el('game-menu').hidden = true; this.el('pause-menu').hidden = true;
    document.body.classList.remove('menu-open');
    this.showHud(true); this.opts.onPlay(); this.dailyReward(true);
    this.toast(QUESTS[this.save.quest].title + ' — ' + QUESTS[this.save.quest].text, 4200);
  }
  setMode(play: boolean): void {
    this.playMode = play;
    if (this.started) this.showHud(play);
  }
  private showHud(show: boolean): void {
    for (const id of ['player-hud', 'quest-card', 'minimap', 'pause-btn']) this.el(id).hidden = !show;
    if (!show) this.el('interact-btn').hidden = true;
  }
  private setPaused(p: boolean): void {
    this.paused = p; this.el('pause-menu').hidden = !p; this.refreshMenu();
    if (!p) this.persist();
  }
  private dailyReward(announce: boolean): void {
    const today = new Date().toISOString().slice(0, 10);
    if (this.save.lastDaily === today) return;
    this.save.lastDaily = today; this.save.coins += 30; this.persist();
    if (announce) setTimeout(() => this.toast('Daily reward +30 coins ✦'), 900);
  }
  private buy(kind: 'heal' | 'damage' | 'hp'): void {
    const cost = kind === 'heal' ? 20 : kind === 'damage' ? 60 : 80;
    if (this.save.coins < cost) { this.toast('Coins kam hain — motes aur Nullborn se kamao'); return; }
    if (kind === 'heal' && this.hp >= this.save.maxHp) { this.toast('HP already full'); return; }
    this.save.coins -= cost;
    if (kind === 'heal') this.hp = this.save.maxHp;
    if (kind === 'damage') this.save.damage += 4;
    if (kind === 'hp') { this.save.maxHp += 20; this.hp += 20; }
    this.audio.play('quest'); this.persist(); this.refreshHud(); this.refreshMenu();
    this.toast('Upgrade mil gaya ✦');
  }
  toast(text: string, ms = 3200): void {
    const t = this.el('toast'); t.textContent = text; t.hidden = false; this.toastT = ms / 1000;
  }
  private refreshMenu(): void {
    const s = this.save;
    this.el('menu-stats').textContent = `Lv ${s.level} · ${s.coins} coins · Quest ${Math.min(s.quest + 1, 4)}/4`;
    this.el('pause-stats').textContent = `Lv ${s.level} · HP ${Math.ceil(this.hp)}/${s.maxHp} · Damage ${s.damage} · ${s.coins} coins`;
    this.el('sound-btn').textContent = `🔊 Sound: ${s.sound ? 'ON' : 'OFF'}`;
    this.el('quality-btn').textContent = `✨ Quality: ${s.quality.toUpperCase()}`;
  }
  private refreshHud(): void {
    const s = this.save;
    (this.el('hp-fill') as HTMLElement).style.width = `${Math.max(0, this.hp / s.maxHp * 100)}%`;
    (this.el('mp-fill') as HTMLElement).style.width = `${Math.max(0, this.mana / this.maxMana * 100)}%`;
    (this.el('xp-fill') as HTMLElement).style.width = `${Math.min(100, s.xp / xpForLevel(s.level) * 100)}%`;
    this.el('hp-text').textContent = `HP ${Math.ceil(this.hp)}`;
    this.el('mp-text').textContent = `MP ${Math.floor(this.mana)}`;
    this.el('level-badge').textContent = `Lv ${s.level}`;
    this.el('coin-badge').textContent = `◉ ${s.coins}`;
    const q = QUESTS[s.quest];
    const progress = s.quest === 0 ? ` ${Math.min(s.collected, q.goal)}/${q.goal}`
      : s.quest === 1 ? ` ${Math.min(s.defeated, q.goal)}/${q.goal}` : '';
    this.el('quest-title').textContent = q.title;
    this.el('quest-text').textContent = q.text + progress;
  }

  private buildNav(): void {
    const c = this.opts.regions.skyreach_village;
    this.navPos = [{ x: c.x, z: c.y }];
    for (let ring = 0; ring < 2; ring++) {
      const n = ring ? 12 : 8, r = ring ? 105 : 58;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        this.navPos.push({ x: c.x + Math.cos(a) * r, z: c.y + Math.sin(a) * r * 0.82 });
      }
    }
    for (const p of Object.values(this.opts.regions)) this.navPos.push({ x: p.x, z: p.y });
    this.navPos.push({ x: 28, z: 128 });
    this.navPos.forEach((p, i) => {
      const near = this.navPos.map((q, j) => ({ j, d: Math.hypot(p.x - q.x, p.z - q.z) }))
        .filter((v) => v.j !== i).sort((a, b) => a.d - b.d).slice(0, 4).map((v) => v.j);
      this.navEdges.set(i, near);
    });
  }
  private nearestNav(p: THREE.Vector3): number {
    let best = 0, bd = Infinity;
    this.navPos.forEach((n, i) => { const d = Math.hypot(p.x - n.x, p.z - n.z); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  private navSteer(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 {
    const blocked = this.opts.colliders.some((c) => {
      const d = this.pointSegmentDist(c.x, c.z, from.x, from.z, to.x, to.z);
      return d < c.radius + 1.4;
    });
    if (!blocked) return to;
    const path = astar(this.nearestNav(from), this.nearestNav(to), this.navEdges, this.navPos);
    const next = path.length > 1 ? this.navPos[path[1]] : this.navPos[this.nearestNav(to)];
    return this.tmp2.set(next.x, this.opts.groundHeight(next.x, next.z), next.z);
  }
  private pointSegmentDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
    const dx = bx - ax, dz = bz - az;
    const t = THREE.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / Math.max(0.001, dx * dx + dz * dz), 0, 1);
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  }

  private spriteMesh(kind: EnemyKind | 'elder' | 'smith' | 'villager' | 'pet', w: number, h: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map: pixelTexture(kind), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, toneMapped: false,
    }));
    m.position.y = h / 2; m.castShadow = true;
    return m;
  }
  private makeEnemy(kind: EnemyKind, x: number, z: number, scale = 1): Enemy {
    const group = new THREE.Group();
    const size = kind === 'roc' ? 15 : kind === 'imp' ? 5.4 : 4.8;
    const mesh = this.spriteMesh(kind, size * scale, size * scale);
    group.add(mesh);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(size * 0.34 * scale, 18),
      new THREE.MeshBasicMaterial({ color: 0x14081c, transparent: true, opacity: 0.32, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.06; group.add(shadow);
    const barBg = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.55),
      new THREE.MeshBasicMaterial({ color: 0x1a1024, transparent: true, opacity: 0.82, depthTest: false }));
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.38),
      new THREE.MeshBasicMaterial({ color: kind === 'roc' ? 0xffb84d : 0xff5a6e, depthTest: false }));
    barBg.position.y = size * scale + 1.2; bar.position.set(0, size * scale + 1.2, 0.03);
    barBg.renderOrder = 20; bar.renderOrder = 21; group.add(barBg, bar);
    const y = this.opts.groundHeight(x, z);
    group.position.set(x, y, z);
    this.opts.scene.add(group);
    const stats = kind === 'roc' ? { hp: 300, speed: 17, damage: 18, xp: 140, coins: 120 }
      : kind === 'imp' ? { hp: 72, speed: 10.5, damage: 11, xp: 34, coins: 18 }
      : kind === 'wisp' ? { hp: 48, speed: 12, damage: 8, xp: 26, coins: 14 }
      : { hp: 58, speed: 8.5, damage: 9, xp: 24, coins: 12 };
    return {
      kind, group, mesh, hp: stats.hp, maxHp: stats.hp, speed: stats.speed,
      damage: stats.damage, xp: stats.xp, coins: stats.coins,
      home: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), attackCd: 0,
      hitT: 0, phase: Math.random() * 9, alive: true, respawnT: 0, bar, barBg, navTarget: null,
    };
  }
  private buildWorldEntities(): void {
    const c = this.opts.regions.skyreach_village;
    const spawns: Array<[EnemyKind, number, number]> = [
      ['slime', -48, 222], ['slime', 58, 238], ['wisp', -82, 268], ['slime', 76, 292],
      ['imp', -38, 176], ['wisp', -128, 205], ['imp', 42, 190], ['slime', -170, 150], ['wisp', 118, 330],
    ];
    this.enemies = spawns.map(([k, x, z]) => this.makeEnemy(k, x, z));
    if (this.save.quest >= 2 && !this.save.bossDefeated) this.spawnBoss();

    // Resonite motes: instanced-look shared geometry/material, fBm scatter.
    const moteGeo = new THREE.OctahedronGeometry(1.05, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xd9c8ff, emissive: 0x8a4dff, emissiveIntensity: 1.9, roughness: 0.15, flatShading: true,
    });
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2 + fbm(i * 0.37, 4.2) * 0.7;
      const r = 34 + (i % 7) * 23 + Math.abs(fbm(i, 9)) * 28;
      const x = THREE.MathUtils.clamp(c.x + Math.cos(a) * r, -420, 420);
      const z = THREE.MathUtils.clamp(c.y + Math.sin(a) * r * 0.9 - (i % 5) * 18, -420, 420);
      const mesh = new THREE.Mesh(moteGeo, moteMat);
      mesh.scale.y = 1.8;
      const pos = new THREE.Vector3(x, this.opts.groundHeight(x, z) + 3.2, z);
      mesh.position.copy(pos); this.opts.scene.add(mesh);
      this.motes.push({ mesh, pos, active: true, phase: i * 0.73 });
    }

    const npcData: Array<['elder' | 'smith' | 'villager', string, string, number, number]> = [
      ['elder', 'Elder Mira', 'Arin, the Prism is humming. Collect Resonite, then drive the Nullborn from Skyreach.', -18, 282],
      ['smith', 'Tam the Smith', 'CAST follows the nearest Nullborn. Coins se Prism damage upgrade kar sakte ho.', 22, 300],
      ['villager', 'Juno', 'Peak viewpoint par Gale Roc ghoom raha hai. Pehle motes, phir Nullborn, phir Roc!', 8, 262],
    ];
    for (const [kind, name, line, x, z] of npcData) {
      const group = new THREE.Group();
      group.add(this.spriteMesh(kind, 4.4, 4.4));
      group.position.set(x, this.opts.groundHeight(x, z), z);
      this.opts.scene.add(group);
      this.npcs.push({ name, line, pos: group.position.clone(), group });
    }

    // Prism wisp pet: spring secondary motion + mote magnet helper.
    this.pet = new THREE.Group();
    this.pet.add(this.spriteMesh('pet', 3.1, 3.1));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0x9a6bff, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.scale.set(7, 7, 1); glow.position.y = 1.7; this.pet.add(glow);
    this.petPos.copy(this.opts.player.position).add(new THREE.Vector3(-5, 2, 5));
    this.pet.position.copy(this.petPos);
    this.opts.scene.add(this.pet);

    // Quest marker: voxel-ish crystal shrine + light beam (godot_voxel /
    // Terrain3D LOD idea, rendered as a few shared boxes in Three.js).
    this.marker = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.8, 34, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.y = 17; this.marker.add(beam);
    const cubeGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const cubeMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x9a5f00, emissiveIntensity: 0.8, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const cube = new THREE.Mesh(cubeGeo, cubeMat);
      const a = i / 9 * Math.PI * 2;
      cube.position.set(Math.cos(a) * 3.2, 1 + (i % 3), Math.sin(a) * 3.2);
      cube.rotation.set(i, i * 0.7, 0); this.marker.add(cube);
    }
    this.opts.scene.add(this.marker);

    // Pooled projectiles + Effekseer-style particle pool (no per-hit alloc).
    const projGeo = new THREE.OctahedronGeometry(0.72, 0);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xd9c8ff, toneMapped: false });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(projGeo, projMat); mesh.visible = false;
      const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0x9a6bff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      glowSprite.scale.set(5, 5, 1); glowSprite.visible = false;
      this.opts.scene.add(mesh, glowSprite);
      this.projectiles.push({ mesh, glow: glowSprite, vel: new THREE.Vector3(), life: 0, active: false });
    }
    const count = this.opts.lowEnd ? 360 : 720;
    this.pPos = new Float32Array(count * 3); this.pVel = new Float32Array(count * 3); this.pLife = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.particles = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xc9a8ff, size: 1.15, transparent: true, opacity: 0.92,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.particles.frustumCulled = false;
    this.opts.scene.add(this.particles);
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36),
        new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.visible = false;
      this.opts.scene.add(ring); this.rings.push({ mesh: ring, life: 0 });
    }
    for (let i = 0; i < 12; i++) {
      const el = document.createElement('div'); el.className = 'damage-number'; el.hidden = true;
      document.body.appendChild(el);
      this.floaters.push({ el, pos: new THREE.Vector3(), life: 0 });
    }
    this.updateMarker(0);
  }
  private spawnBoss(): void {
    if (this.bossSpawned || this.save.bossDefeated) return;
    this.bossSpawned = true;
    this.boss = this.makeEnemy('roc', 28, 128, 1.25);
    this.enemies.push(this.boss);
    this.audio.play('boss');
    this.toast('⚠ Gale Roc awakens at the Peak viewpoint!', 4600);
  }

  private burst(pos: THREE.Vector3, n: number, color = 0xc9a8ff, power = 10): void {
    (this.particles.material as THREE.PointsMaterial).color.setHex(color);
    for (let k = 0; k < n; k++) {
      const i = this.pCursor; this.pCursor = (this.pCursor + 1) % this.pLife.length;
      this.pPos.set([pos.x, pos.y, pos.z], i * 3);
      const a = Math.random() * Math.PI * 2, up = Math.random() * 0.9 + 0.25;
      this.pVel.set([Math.cos(a) * power * Math.random(), up * power, Math.sin(a) * power * Math.random()], i * 3);
      this.pLife[i] = 0.45 + Math.random() * 0.55;
    }
    const ring = this.rings.find((r) => r.life <= 0);
    if (ring) {
      ring.life = 0.45; ring.mesh.visible = true;
      ring.mesh.position.set(pos.x, this.opts.groundHeight(pos.x, pos.z) + 0.35, pos.z);
      (ring.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    }
  }
  private floater(pos: THREE.Vector3, text: string, cls = ''): void {
    const f = this.floaters.find((v) => v.life <= 0) ?? this.floaters[0];
    f.pos.copy(pos).y += 5; f.life = 0.9;
    f.el.textContent = text; f.el.className = `damage-number ${cls}`; f.el.hidden = false;
  }
  private gainXp(amount: number): void {
    this.save.xp += amount;
    while (this.save.xp >= xpForLevel(this.save.level)) {
      this.save.xp -= xpForLevel(this.save.level); this.save.level++;
      this.hp = this.save.maxHp; this.mana = this.maxMana;
      this.audio.play('level'); this.burst(this.opts.player.position.clone().add(new THREE.Vector3(0, 4, 0)), 70, 0xffd98a, 13);
      this.toast(`LEVEL UP! Arin Lv ${this.save.level} ✦`, 4200);
      this.achievement('first-level');
    }
  }
  private achievement(id: string): void {
    if (this.save.achievements.includes(id)) return;
    this.save.achievements.push(id);
    const names: Record<string, string> = {
      'first-mote': 'First Resonite', 'first-kill': 'Nullborn Hunter',
      'first-level': 'Listener Rising', 'roc': 'Gale Roc Defeated', 'rich': 'Skyreach Rich',
    };
    setTimeout(() => this.toast(`🏆 Achievement: ${names[id] ?? id}`), 650);
  }
  private advanceQuest(): void {
    const s = this.save;
    if (s.quest === 0 && s.collected >= QUESTS[0].goal) {
      s.quest = 1; this.audio.play('quest'); this.toast('Quest complete! Nullborn Skyreach me aa gaye hain.', 4600);
    } else if (s.quest === 1 && s.defeated >= QUESTS[1].goal) {
      s.quest = 2; this.audio.play('quest'); this.spawnBoss();
    } else if (s.quest === 2 && s.bossDefeated) {
      s.quest = 3; this.audio.play('quest');
      this.toast('Chapter 1 complete! Gale Key Shard ka raasta khul gaya ✦', 6000);
    }
    this.persist(); this.refreshHud();
  }
  private interact(): void {
    if (!this.started || this.paused || !this.nearNpc) return;
    this.audio.unlock(); this.toast(`${this.nearNpc.name}: “${this.nearNpc.line}”`, 6200);
    this.haptic();
  }
  private revive(): void {
    const p = this.opts.player;
    p.position.set(-4, this.opts.groundHeight(-4, 290), 290);
    p.forceRevive(); this.opts.touch.setDead(false);
    this.hp = this.save.maxHp; this.mana = this.maxMana; this.invuln = 2;
    this.el('revive-menu').hidden = true; this.paused = false;
    this.burst(p.position.clone().add(new THREE.Vector3(0, 4, 0)), 55, 0xffd98a, 11);
    this.refreshHud();
  }
  private hurt(amount: number, from: THREE.Vector3): void {
    if (this.invuln > 0 || this.opts.player.dead || !this.playMode) return;
    this.hp -= amount; this.invuln = 0.75;
    this.audio.play('hurt'); this.haptic();
    this.el('hurt-flash').classList.add('on');
    setTimeout(() => this.el('hurt-flash').classList.remove('on'), 180);
    this.floater(this.opts.player.position, `-${amount}`, 'hurt');
    this.burst(this.opts.player.position.clone().add(new THREE.Vector3(0, 3.5, 0)), 18, 0xff5a6e, 7);
    void from;
    if (this.hp <= 0) {
      this.hp = 0; this.opts.player.forceDeath(); this.opts.touch.setDead(true);
      this.el('revive-menu').hidden = false; this.paused = true;
    }
    this.refreshHud();
  }
  private fireProjectile(): void {
    if (this.mana < 12) { this.toast('Mana kam hai — thoda rukho, MP refill hoga'); return; }
    const p = this.projectiles.find((v) => !v.active);
    if (!p) return;
    this.mana -= 12; this.castCd = 0.42;
    const origin = this.opts.player.position.clone().add(new THREE.Vector3(0, 4.2, 0));
    let target: Enemy | null = null, best = 72;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.group.position.distanceTo(origin);
      if (d < best) { best = d; target = e; }
    }
    const dir = target
      ? target.group.position.clone().add(new THREE.Vector3(0, 3, 0)).sub(origin).normalize()
      : new THREE.Vector3(Math.sin(this.opts.player.facingAngle), 0.08, Math.cos(this.opts.player.facingAngle)).normalize();
    p.active = true; p.life = 2.4; p.mesh.visible = true; p.glow.visible = true;
    p.mesh.position.copy(origin); p.glow.position.copy(origin);
    p.vel.copy(dir).multiplyScalar(58);
    this.audio.play('cast'); this.haptic();
    this.burst(origin, 16, 0x9a6bff, 5);
    this.refreshHud();
  }
  private hitEnemy(e: Enemy, crit: boolean): void {
    const dmg = castDamage(this.save.damage, this.save.level, crit);
    e.hp -= dmg; e.hitT = 0.22;
    this.audio.play('hit');
    this.floater(e.group.position, crit ? `${dmg} CRIT!` : String(dmg), crit ? 'crit' : '');
    this.burst(e.group.position.clone().add(new THREE.Vector3(0, 3, 0)), crit ? 42 : 24, 0xc9a8ff, 10);
    if (e.hp > 0) return;
    e.alive = false; e.group.visible = false; e.respawnT = e.kind === 'roc' ? Infinity : 18;
    this.save.coins += e.coins;
    if (this.save.coins >= 200) this.achievement('rich');
    this.gainXp(e.xp);
    this.floater(e.group.position, `+${e.coins} coins`, 'coin');
    if (e.kind === 'roc') {
      this.save.bossDefeated = true; this.achievement('roc');
      this.burst(e.group.position.clone().add(new THREE.Vector3(0, 5, 0)), 130, 0xffd98a, 18);
    } else {
      this.save.defeated++; this.achievement('first-kill');
    }
    this.advanceQuest(); this.persist(); this.refreshHud();
  }
  private questTarget(): THREE.Vector3 {
    const p = this.opts.player.position;
    if (this.save.quest === 0) {
      let best: Mote | null = null, bd = Infinity;
      for (const m of this.motes) if (m.active) { const d = m.pos.distanceTo(p); if (d < bd) { bd = d; best = m; } }
      if (best) return best.pos;
    }
    if (this.save.quest === 1 || this.save.quest === 2) {
      let best: Enemy | null = null, bd = Infinity;
      for (const e of this.enemies) {
        if (!e.alive || (this.save.quest === 2 && e.kind !== 'roc')) continue;
        const d = e.group.position.distanceTo(p); if (d < bd) { bd = d; best = e; }
      }
      if (best) return best.group.position;
      if (this.save.quest === 2) return new THREE.Vector3(28, this.opts.groundHeight(28, 128), 128);
    }
    const c = this.opts.regions.skyreach_village;
    return new THREE.Vector3(c.x, this.opts.groundHeight(c.x, c.y), c.y);
  }
  private updateMarker(t: number): void {
    const target = this.questTarget();
    this.marker.position.set(target.x, this.opts.groundHeight(target.x, target.z), target.z);
    this.marker.rotation.y = t * 0.8;
    this.marker.visible = this.started && this.playMode && this.save.quest < 3;
    const d = Math.round(this.opts.player.position.distanceTo(target));
    this.el('quest-dist').textContent = this.save.quest < 3 ? `◆ ${d}m` : '';
  }
  private drawMinimap(): void {
    const canvas = this.el('minimap') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const s = canvas.width, map = (v: number) => (v + 470) / 940 * s;
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(24,16,34,.88)'; ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2 - 2, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(217,164,65,.8)'; ctx.stroke();
    ctx.fillStyle = '#6b5570'; ctx.beginPath(); ctx.arc(map(0), map(0), 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 9px Georgia'; ctx.fillText('N', s / 2 - 3, 12);
    for (const [id, pos] of Object.entries(this.opts.regions)) {
      ctx.fillStyle = id === 'skyreach_village' ? '#8fe388' : '#c9a8ff';
      ctx.beginPath(); ctx.arc(map(pos.x), map(pos.y), 3.2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ff5a6e';
    for (const e of this.enemies) if (e.alive) { ctx.fillRect(map(e.group.position.x) - 1.5, map(e.group.position.z) - 1.5, 3, 3); }
    const t = this.questTarget();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(map(t.x), map(t.z), 4.5, 0, 7); ctx.fill();
    const p = this.opts.player.position;
    ctx.save(); ctx.translate(map(p.x), map(p.z)); ctx.rotate(Math.atan2(Math.sin(this.opts.player.facingAngle), -Math.cos(this.opts.player.facingAngle)));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  update(dt: number, t: number, playMode: boolean): void {
    this.playMode = playMode;
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.el('toast').hidden = true; }
    if (!this.started || this.paused) return;
    this.time += dt;
    this.castCd = Math.max(0, this.castCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.mana = Math.min(this.maxMana, this.mana + dt * 9);
    if (playMode && this.opts.player.casting && !this.wasCasting && this.castCd <= 0) this.fireProjectile();
    this.wasCasting = this.opts.player.casting;

    const playerPos = this.opts.player.position;
    // Pet spring follow (ozz-style secondary motion) + mote magnet.
    this.tmp.copy(playerPos).add(this.tmp2.set(
      -Math.sin(this.opts.player.facingAngle) * 6 + Math.cos(this.opts.player.facingAngle) * 3.5,
      2.4 + Math.sin(t * 2.4) * 0.45,
      -Math.cos(this.opts.player.facingAngle) * 6 - Math.sin(this.opts.player.facingAngle) * 3.5));
    if (this.petPos.distanceTo(this.tmp) > 55) this.petPos.copy(this.tmp);
    this.petVel.addScaledVector(this.tmp.sub(this.petPos), dt * 18);
    this.petVel.multiplyScalar(Math.exp(-6 * dt));
    this.petPos.addScaledVector(this.petVel, dt);
    this.pet.position.copy(this.petPos);
    this.pet.lookAt(this.opts.camera.position.x, this.petPos.y, this.opts.camera.position.z);

    // NPC proximity + billboard.
    this.nearNpc = null;
    for (const npc of this.npcs) {
      npc.group.position.y = npc.pos.y + Math.sin(t * 2 + npc.pos.x) * 0.12;
      npc.group.lookAt(this.opts.camera.position.x, npc.group.position.y, this.opts.camera.position.z);
      if (playMode && npc.pos.distanceTo(playerPos) < 11) this.nearNpc = npc;
    }
    const interact = this.el('interact-btn');
    interact.hidden = !this.nearNpc;
    if (this.nearNpc) interact.textContent = `💬 ${this.nearNpc.name}`;

    // Collectibles.
    for (const mote of this.motes) {
      if (!mote.active) continue;
      mote.mesh.rotation.y += dt * 2.4;
      mote.mesh.position.y = mote.pos.y + Math.sin(t * 2.2 + mote.phase) * 0.55;
      const d = mote.pos.distanceTo(playerPos);
      const petD = mote.pos.distanceTo(this.petPos);
      if (playMode && d < 16 && d > 3.4) {
        mote.pos.lerp(this.tmp.copy(playerPos).add(this.tmp2.set(0, 3.4, 0)), dt * 4.5);
        mote.mesh.position.x = mote.pos.x; mote.mesh.position.z = mote.pos.z;
      }
      if (playMode && (d < 4.2 || petD < 3.4)) {
        mote.active = false; mote.mesh.visible = false;
        this.save.collected++; this.save.coins += 4; this.mana = Math.min(this.maxMana, this.mana + 16);
        this.gainXp(9); this.achievement('first-mote');
        this.audio.play('collect'); this.haptic();
        this.burst(mote.pos, 26, 0x9fefff, 8);
        this.floater(mote.pos, '+Resonite', 'coin');
        setTimeout(() => { mote.active = true; mote.mesh.visible = true; }, 45000);
        this.advanceQuest(); this.persist(); this.refreshHud();
      }
    }

    // Enemies: perception -> nav steering -> separation -> attack tell.
    for (const e of this.enemies) {
      if (!e.alive) {
        if (Number.isFinite(e.respawnT)) {
          e.respawnT -= dt;
          if (e.respawnT <= 0) { e.alive = true; e.hp = e.maxHp; e.group.visible = true; e.group.position.copy(e.home); }
        }
        continue;
      }
      const pos = e.group.position;
      const dist = pos.distanceTo(playerPos);
      const aggro = playMode && !this.opts.player.dead && dist < (e.kind === 'roc' ? 150 : 58);
      const goal = aggro ? playerPos : e.home;
      const steer = this.navSteer(pos, goal);
      this.tmp.copy(steer).sub(pos); this.tmp.y = 0;
      const len = this.tmp.length();
      const stop = e.kind === 'roc' ? 7 : 4.6;
      if (len > stop) {
        this.tmp.normalize();
        // crowd separation
        for (const other of this.enemies) {
          if (other === e || !other.alive) continue;
          const d = pos.distanceTo(other.group.position);
          if (d > 0.01 && d < 7) this.tmp.addScaledVector(this.tmp2.copy(pos).sub(other.group.position).normalize(), (7 - d) * 0.08);
        }
        this.tmp.normalize();
        const speed = e.speed * (aggro ? 1 : 0.35) * (e.hitT > 0 ? 0.35 : 1);
        pos.x += this.tmp.x * speed * dt; pos.z += this.tmp.z * speed * dt;
      }
      for (const c of this.opts.colliders) {
        const dx = pos.x - c.x, dz = pos.z - c.z, min = c.radius + 1.6, d2 = dx * dx + dz * dz;
        if (d2 > 0.01 && d2 < min * min) { const d = Math.sqrt(d2); pos.x = c.x + dx / d * min; pos.z = c.z + dz / d * min; }
      }
      const ground = this.opts.groundHeight(pos.x, pos.z);
      const hover = e.kind === 'wisp' ? 2.2 + Math.sin(t * 3 + e.phase) * 0.5
        : e.kind === 'roc' ? 10 + Math.sin(t * 1.7 + e.phase) * 2.5 : Math.abs(Math.sin(t * 5 + e.phase)) * 0.35;
      pos.y = ground + hover;
      e.group.lookAt(this.opts.camera.position.x, pos.y, this.opts.camera.position.z);
      e.hitT = Math.max(0, e.hitT - dt);
      const squash = 1 + Math.sin(t * 6 + e.phase) * 0.05 + (e.hitT > 0 ? 0.16 : 0);
      e.mesh.scale.set(2 - squash > 1.16 ? 1.16 : 1 / squash, squash, 1);
      (e.mesh.material as THREE.MeshBasicMaterial).color.setHex(e.hitT > 0 ? 0xffb3c0 : 0xffffff);
      const hpK = Math.max(0, e.hp / e.maxHp);
      e.bar.scale.x = hpK; e.bar.position.x = -(1 - hpK) * 2.2;
      e.bar.visible = e.barBg.visible = dist < 85;
      e.attackCd -= dt;
      if (aggro && dist < (e.kind === 'roc' ? 10 : 6.2) && e.attackCd <= 0) {
        e.attackCd = e.kind === 'roc' ? 1.5 : 1.15;
        this.burst(pos.clone().add(new THREE.Vector3(0, 3, 0)), 14, 0xff5a6e, 6);
        this.hurt(e.damage, pos);
      }
    }

    // Projectiles: swept segment test prevents tunnelling (Jolt CCD idea).
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      const from = p.mesh.position.clone();
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += dt * 9; p.mesh.rotation.x += dt * 6;
      p.glow.position.copy(p.mesh.position);
      this.burst(p.mesh.position, 1, 0x9a6bff, 1.6);
      let consumed = p.life <= 0 || p.mesh.position.y < this.opts.groundHeight(p.mesh.position.x, p.mesh.position.z);
      if (!consumed) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const center = e.group.position.clone().add(new THREE.Vector3(0, e.kind === 'roc' ? 6 : 2.6, 0));
          const d = this.pointSegmentDist(center.x, center.z, from.x, from.z, p.mesh.position.x, p.mesh.position.z);
          if (d < (e.kind === 'roc' ? 7.5 : 3.6) && Math.abs(center.y - p.mesh.position.y) < 7) {
            this.hitEnemy(e, Math.random() < 0.18);
            consumed = true; break;
          }
        }
      }
      if (consumed) { p.active = false; p.mesh.visible = false; p.glow.visible = false; }
    }

    // Particle pool integration.
    for (let i = 0; i < this.pLife.length; i++) {
      if (this.pLife[i] <= 0) { this.pPos[i * 3 + 1] = -999; continue; }
      this.pLife[i] -= dt;
      this.pVel[i * 3 + 1] -= 13 * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
    }
    (this.particles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    for (const ring of this.rings) {
      if (ring.life <= 0) continue;
      ring.life -= dt;
      const k = 1 - ring.life / 0.45, sc = 1 + k * 9;
      ring.mesh.scale.set(sc, sc, 1);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
      if (ring.life <= 0) ring.mesh.visible = false;
    }
    // Damage numbers projected to screen.
    for (const f of this.floaters) {
      if (f.life <= 0) continue;
      f.life -= dt; f.pos.y += dt * 4;
      this.tmp.copy(f.pos).project(this.opts.camera);
      f.el.style.left = `${(this.tmp.x * 0.5 + 0.5) * window.innerWidth}px`;
      f.el.style.top = `${(-this.tmp.y * 0.5 + 0.5) * window.innerHeight}px`;
      f.el.style.opacity = String(Math.min(1, f.life * 2));
      if (f.life <= 0) f.el.hidden = true;
    }
    this.updateMarker(t);
    this.mapT -= dt;
    if (playMode && this.mapT <= 0) { this.mapT = 0.12; this.drawMinimap(); }
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 5; this.persist(); this.refreshHud(); }
    document.body.dataset.enemyAlive = String(this.enemies.filter((e) => e.alive).length);
    document.body.dataset.playerHp = String(Math.ceil(this.hp));
  }

  renderText(): string {
    const p = this.opts.player.position;
    return JSON.stringify({
      started: this.started, paused: this.paused, playMode: this.playMode,
      player: { x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), state: this.opts.player.state, hp: Math.ceil(this.hp), mana: Math.floor(this.mana) },
      save: this.save, quest: QUESTS[this.save.quest],
      enemiesAlive: this.enemies.filter((e) => e.alive).length,
      motesActive: this.motes.filter((m) => m.active).length,
      bossAlive: !!this.boss?.alive,
    });
  }
}
