/**
 * Mobile-first player input: left virtual joystick + right JUMP / CAST /
 * DEATH buttons, keyboard fallback (WASD/arrows, Shift = run, Space =
 * jump, C = cast, X = death/revive).
 * Joystick and jump track separate pointerIds, so both work at the same
 * time (true multi-touch); the controls sit above the canvas and stop
 * propagation, so using them never rotates the camera.
 */
export interface InputState {
  /** Camera-relative move axes: x = strafe right, y = forward. -1..1. */
  moveX: number;
  moveY: number;
  /** 0..1 joystick magnitude (keyboard: 0.62 walk, 1 with Shift). */
  magnitude: number;
  jumpQueued: boolean;
  castQueued: boolean;
  deathQueued: boolean;
}

export class TouchControls {
  readonly input: InputState = { moveX: 0, moveY: 0, magnitude: 0, jumpQueued: false, castQueued: false, deathQueued: false };
  private root: HTMLDivElement;
  private knob: HTMLDivElement;
  private joyPointer: number | null = null;
  private keys = new Set<string>();
  private enabled = true;
  private deathBtn: HTMLButtonElement;

  constructor(parent: HTMLElement = document.body) {
    this.root = document.createElement('div');
    this.root.id = 'touch-controls';
    this.root.innerHTML = `
      <div id="joystick" aria-label="Move joystick"><div id="joystick-knob"></div></div>
      <button id="jump-btn" aria-label="Jump">⬆<span>JUMP</span></button>
      <button id="cast-btn" aria-label="Cast">✦<span>CAST</span></button>
      <button id="death-btn" aria-label="Death or revive"><span>DEATH</span></button>`;
    parent.appendChild(this.root);
    this.knob = this.root.querySelector('#joystick-knob') as HTMLDivElement;
    const joy = this.root.querySelector('#joystick') as HTMLDivElement;
    const jump = this.root.querySelector('#jump-btn') as HTMLButtonElement;
    const cast = this.root.querySelector('#cast-btn') as HTMLButtonElement;
    this.deathBtn = this.root.querySelector('#death-btn') as HTMLButtonElement;

    const setKnob = (dx: number, dy: number) => {
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };
    const joyMove = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointer) return;
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const radius = rect.width / 2;
      let dx = (e.clientX - cx) / radius, dy = (e.clientY - cy) / radius;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      const dead = 0.12;
      const mag = len <= dead ? 0 : Math.min(1, (len - dead) / (1 - dead));
      this.input.moveX = mag === 0 ? 0 : dx;
      this.input.moveY = mag === 0 ? 0 : -dy;
      this.input.magnitude = mag;
      setKnob(dx * radius * 0.52, dy * radius * 0.52);
    };
    const joyEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointer) return;
      this.joyPointer = null;
      this.input.moveX = 0; this.input.moveY = 0; this.input.magnitude = 0;
      setKnob(0, 0);
      joy.classList.remove('active');
    };
    joy.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.joyPointer !== null) return;
      e.preventDefault(); e.stopPropagation();
      this.joyPointer = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      joy.classList.add('active');
      joyMove(e);
    });
    joy.addEventListener('pointermove', (e) => { e.stopPropagation(); joyMove(e); });
    joy.addEventListener('pointerup', joyEnd);
    joy.addEventListener('pointercancel', joyEnd);

    const queueJump = (e: Event) => {
      if (!this.enabled) return;
      e.preventDefault(); e.stopPropagation();
      this.input.jumpQueued = true;
      jump.classList.add('active');
    };
    jump.addEventListener('pointerdown', queueJump);
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
      jump.addEventListener(ev, () => jump.classList.remove('active'));
    }
    const queueAction = (btn: HTMLButtonElement, key: 'castQueued' | 'deathQueued') => (e: Event) => {
      if (!this.enabled) return;
      e.preventDefault(); e.stopPropagation();
      this.input[key] = true;
      btn.classList.add('active');
    };
    cast.addEventListener('pointerdown', queueAction(cast, 'castQueued'));
    this.deathBtn.addEventListener('pointerdown', queueAction(this.deathBtn, 'deathQueued'));
    for (const btn of [cast, this.deathBtn]) {
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
        btn.addEventListener(ev, () => btn.classList.remove('active'));
      }
    }

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { this.input.jumpQueued = true; e.preventDefault(); }
      if (!e.repeat && k === 'c') this.input.castQueued = true;
      if (!e.repeat && k === 'x') this.input.deathQueued = true;
      this.keys.add(k);
      this.applyKeys();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
      this.applyKeys();
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.applyKeys();
    });
  }

  private applyKeys(): void {
    if (this.joyPointer !== null) return; // joystick owns movement
    const k = this.keys;
    const x = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const y = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const len = Math.hypot(x, y);
    this.input.moveX = len ? x / len : 0;
    this.input.moveY = len ? y / len : 0;
    this.input.magnitude = len ? (k.has('shift') ? 1 : 0.62) : 0;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.root.style.display = enabled ? '' : 'none';
    if (!enabled) {
      this.input.moveX = 0; this.input.moveY = 0;
      this.input.magnitude = 0; this.input.jumpQueued = false;
      this.input.castQueued = false; this.input.deathQueued = false;
      this.joyPointer = null;
      this.knob.style.transform = 'translate(-50%, -50%)';
    }
  }

  consumeJump(): boolean {
    const j = this.input.jumpQueued;
    this.input.jumpQueued = false;
    return j;
  }
  consumeCast(): boolean {
    const c = this.input.castQueued;
    this.input.castQueued = false;
    return c;
  }
  consumeDeath(): boolean {
    const d = this.input.deathQueued;
    this.input.deathQueued = false;
    return d;
  }
  /** Reflect death state on the toggle button (DEATH <-> REVIVE). */
  setDead(dead: boolean): void {
    this.deathBtn.innerHTML = `<span>${dead ? 'REVIVE' : 'DEATH'}</span>`;
    this.deathBtn.classList.toggle('dead', dead);
  }
}
