// Adaptive picture quality: every device starts with the full picture (phones with a slightly smaller
// shadow map, which looks the same on a small screen). If the frame rate stays clearly below what the
// screen can show, the app steps down one level at a time, cheapest losses first: resolution, shadow
// detail, rain drops, and only at the last levels the view distance. It steps back up when the device
// has room again. Hysteresis keeps it from flickering between two levels, and there is a floor: even
// the lowest level keeps shadows, textures and the full city.
//
// "Leichter Modus" in the settings starts at level 3 and keeps the app there or below.

export const LEVELS = [
  // dpr: highest pixel ratio, shadow: shadow map size, shadowEvery: shadow map redrawn every n frames,
  // rain: share of rain drops / snow flakes, near: radius of the detailed city around the view,
  // farTrees: share of trees in the outer chunks, view: view distance (fog)
  { dpr: 2, shadow: 4096, shadowEvery: 1, rain: 1, near: 1, farTrees: 1, view: 1 },
  { dpr: 1.75, shadow: 2048, shadowEvery: 1, rain: 1, near: 1, farTrees: 1, view: 1 },
  { dpr: 1.5, shadow: 2048, shadowEvery: 2, rain: 0.6, near: 1, farTrees: 1, view: 1 },
  { dpr: 1.25, shadow: 1024, shadowEvery: 2, rain: 0.4, near: 0.85, farTrees: 0.6, view: 0.9 },
  { dpr: 1, shadow: 1024, shadowEvery: 3, rain: 0.3, near: 0.75, farTrees: 0.4, view: 0.8 },
];
export const LITE_LEVEL = 3;

const KEY_LITE = 'coburg-lite';
const KEY_LEARNED = 'coburg-quality'; // the level this device settled on last time, with a date
const WINDOW = 2.5; // s of frames per measurement
const SETTLE = 4; // s to ignore after a change (new shaders, resized buffers) and after the start

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

/** phone or tablet: touch screen without a mouse, small screen side */
export function isHandheld() {
  const mm = (q) => window.matchMedia && window.matchMedia(q).matches;
  return mm('(pointer: coarse)') && !mm('(any-pointer: fine)') && Math.min(screen.width, screen.height) < 1100;
}

export class Quality {
  constructor() {
    this.handheld = isHandheld();
    const mem = navigator.deviceMemory || 0; // Chrome only; 0 = unknown
    // the best level this device may use: phones and tablets do not need the 4096 shadow map
    this.best = this.handheld ? 1 : 0;
    // weak devices start a little lower, so the first seconds do not stutter (they step up if they can)
    let start = this.best;
    if (mem && mem <= 2) start = 3;
    else if (mem && mem <= 4 && this.handheld) start = 2;
    // what this device settled on during the last visit (within 30 days): start there, one level better
    try {
      const l = JSON.parse(store.get(KEY_LEARNED) || 'null');
      if (l && Date.now() - l.t < 30 * 864e5 && l.level > start) start = Math.max(this.best, l.level - 1);
    } catch { /* ignore */ }
    this.lite = store.get(KEY_LITE) === '1';
    this.auto = start;
    this.listeners = [];
    // measurement
    this.dts = [];
    this.acc = 0;
    this.settle = SETTLE;
    this.slow = 0; // windows in a row that were too slow
    this.fast = 0; // windows in a row with room to spare
    this.refresh = 60; // the screen's frame rate, estimated from the fastest frames seen
    this.ceiling = LEVELS.length; // levels from here down brought no gain on this device
    this.check = null; // a step down being checked: { level, from, fps, n }
    this.fastest = [];
    this.upLock = 0; // s until the next step up is allowed
    this.upFails = 0; // steps up that had to be taken back soon after
    this.lastUp = -1e9;
    this.clock = 0;
    this.log = []; // what happened, for tests: [s, level, fps]
  }

  get level() { return Math.max(this.auto, this.lite ? LITE_LEVEL : 0); }
  get q() { return LEVELS[this.level]; }

  onChange(fn) { this.listeners.push(fn); }
  emit(prev) {
    if (this.level === prev) return;
    this.settle = SETTLE;
    this.dts.length = 0; this.acc = 0; this.slow = 0; this.fast = 0;
    if (this.check && this.check.level !== this.level) this.check = null;
    for (const fn of this.listeners) fn(this.q, this.level);
  }

  setLite(on) {
    const prev = this.level;
    this.lite = !!on;
    store.set(KEY_LITE, on ? '1' : null);
    // switching it off again: start from the best level and let the measurement decide
    if (!on) { this.auto = this.best; this.ceiling = LEVELS.length; }
    this.check = null;
    this.emit(prev);
  }

  /**
   * Feed one frame. `active` = the map is on screen and drawn every frame (not behind the start page,
   * not in a background tab). dt in seconds.
   */
  frame(dt, active) {
    this.clock += dt;
    if (!active || dt > 0.5) { this.dts.length = 0; this.acc = 0; this.settle = Math.max(this.settle, 1); return; }
    if (this.settle > 0) { this.settle -= dt; return; }
    if (this.upLock > 0) this.upLock -= dt;
    this.dts.push(dt);
    this.acc += dt;
    if (this.acc < WINDOW) return;
    const d = this.dts.slice().sort((a, b) => a - b);
    this.dts.length = 0; this.acc = 0;
    // the median frame: single long frames (a city chunk arriving) do not count, a steady pace does
    const fps = 1 / d[Math.floor(d.length / 2)];
    // screens faster than 60 Hz: the fastest frames of the last windows. A 30 fps limit (power saving)
    // looks the same as a slow device, so it is found out below: a step down that brings nothing
    this.fastest.push(1 / d[Math.floor(d.length * 0.1)]);
    if (this.fastest.length > 8) this.fastest.shift();
    const hz = Math.max(...this.fastest);
    this.refresh = hz > 100 ? 120 : hz > 75 ? 90 : 60;
    const target = 60;
    const prev = this.level;
    this.log.push([Math.round(this.clock), prev, Math.round(fps)]);
    if (this.log.length > 40) this.log.shift();
    if (this.check) {
      // two windows after a step down: did it help?
      if (++this.check.n < 2) return;
      const c = this.check;
      this.check = null;
      if (fps < c.fps * 1.08) {
        // no: something else limits the frame rate (power saving, the browser). Go back, stay there.
        this.ceiling = c.level;
        this.auto = Math.max(this.best, c.from);
        this.remember();
        this.emit(prev);
        return;
      }
    }
    if (fps < target * 0.8) {
      this.fast = 0;
      if (++this.slow >= 2 && prev + 1 < this.ceiling) {
        // a step up that does not hold: wait longer before trying again, after two give up for this visit
        if (this.clock - this.lastUp < 30) { this.upFails++; this.upLock = 180; }
        this.auto = prev + 1;
        this.slow = 0;
        this.check = { level: prev + 1, from: prev, fps, n: 0 };
        this.remember();
      }
    } else {
      this.slow = 0;
      if (fps >= target * 0.95 && this.auto > this.best && this.upLock <= 0 && this.upFails < 2) {
        // 20 s with room to spare: one step better
        if (++this.fast >= 8) { this.auto--; this.fast = 0; this.lastUp = this.clock; this.remember(); }
      } else this.fast = 0;
    }
    this.emit(prev);
  }

  remember() {
    store.set(KEY_LEARNED, this.auto > this.best ? JSON.stringify({ level: this.auto, t: Date.now() }) : null);
  }

  state() { return { level: this.level, auto: this.auto, lite: this.lite, best: this.best, refresh: this.refresh, log: this.log.slice(-8) }; }
}
