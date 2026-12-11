// Touch gestures as in the usual map apps (Google Maps, Apple Maps):
//   one finger      drag the map; the spot under the finger stays under it, with a little momentum
//   two fingers     pinch to zoom around the fingers, twist to turn, move both to drag along
//   two fingers     pushed up or down together: tilt
//   double tap      zoom in on that spot; two-finger tap: zoom out
// The three.js MapControls keep mouse, wheel and keyboard; their own touch handling is switched off.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const TAP_MS = 260, TAP_PX = 10, DOUBLE_MS = 320, DOUBLE_PX = 40;
const ROTATE_START = THREE.MathUtils.degToRad(12); // a twist must be clear before the map turns (no turning while zooming)

export class TouchGestures {
  /**
   * @param {object} o
   * @param {HTMLElement} o.el element that receives the touches (map canvas and the signs above it)
   * @param {HTMLCanvasElement} o.canvas the map itself (double tap zooms only there, not on a sign)
   * @param {THREE.PerspectiveCamera} o.camera
   * @param {object} o.controls MapControls (target, min/maxDistance, maxPolarAngle)
   * @param {(x:number, z:number) => number|null} o.heightAt ground height
   * @param {() => void} o.onStart a gesture begins (stop flights, orbit, following)
   * @param {(kind:string) => void} [o.onTurn] the map was turned or tilted by hand
   * @param {(toT:THREE.Vector3, toP:THREE.Vector3) => void} o.animate short camera move (double tap)
   */
  constructor(o) {
    Object.assign(this, o);
    this.pts = new Map(); // pointerId -> { x, y, x0, y0, t0 }
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.vel = new THREE.Vector3(); // momentum after a flick (world units per second)
    this.samples = [];
    this.lastTap = null;
    this.dragged = 0; // time of the last real drag, so a sign under the finger is not "clicked"
    this.mode = null;
    this.tapMs = TAP_MS; this.doubleMs = DOUBLE_MS; // instance values, so slow automated tests can widen them
    o.controls.touches = { ONE: null, TWO: null };
    const opt = { passive: false };
    o.el.addEventListener('pointerdown', (e) => this.down(e), opt);
    o.el.addEventListener('pointermove', (e) => this.move(e), opt);
    o.el.addEventListener('pointerup', (e) => this.up(e, false));
    o.el.addEventListener('pointercancel', (e) => this.up(e, true));
  }

  /** true right after a drag ended: a click that follows is part of the drag, not a tap */
  justDragged() { return performance.now() - this.dragged < 350; }

  // ------------------------------------------------------------ geometry
  rayAt(x, y) {
    this.camera.updateMatrixWorld();
    this.ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray;
  }
  /** the point of the terrain under a screen position (or of a flat ground at the target's height) */
  groundAt(x, y) {
    const r = this.rayAt(x, y);
    const o = r.origin, d = r.direction, p = new THREE.Vector3();
    let prev = 0;
    for (let t = 2; t < 16000; t += Math.max(2, t * 0.02)) {
      p.copy(o).addScaledVector(d, t);
      const g = this.heightAt(p.x, p.z);
      if (g !== null && p.y <= g) {
        // refine between the last two steps
        let a = prev, b = t;
        for (let i = 0; i < 8; i++) {
          const m = (a + b) / 2;
          p.copy(o).addScaledVector(d, m);
          const gm = this.heightAt(p.x, p.z);
          if (gm !== null && p.y <= gm) b = m; else a = m;
        }
        return p.copy(o).addScaledVector(d, b);
      }
      prev = t;
    }
    return this.planeAt(x, y, this.controls.target.y);
  }
  /** where a screen position meets the level plane y = h; null near or above the horizon */
  planeAt(x, y, h) {
    const r = this.rayAt(x, y);
    if (r.direction.y > -0.02) return null;
    const t = (h - r.origin.y) / r.direction.y;
    if (t <= 0 || t > 20000) return null;
    return r.origin.clone().addScaledVector(r.direction, t);
  }

  // ------------------------------------------------------------ camera changes (camera and target move together)
  shift(dx, dz) {
    const { camera, controls } = this;
    camera.position.x += dx; camera.position.z += dz;
    controls.target.x += dx; controls.target.z += dz;
  }
  /** keep the anchor under the screen point (x, y) */
  follow(anchor, x, y) {
    const hit = this.planeAt(x, y, anchor.y);
    if (!hit) return null;
    const dx = anchor.x - hit.x, dz = anchor.z - hit.z;
    // a drag towards the horizon must not throw the map kilometres away
    const lim = Math.max(200, this.camera.position.distanceTo(this.controls.target) * 1.5);
    const len = Math.hypot(dx, dz);
    const k = len > lim ? lim / len : 1;
    this.shift(dx * k, dz * k);
    return [dx * k, dz * k];
  }
  zoomAbout(anchor, factor) {
    const { camera, controls } = this;
    const dist = camera.position.distanceTo(controls.target);
    const nd = THREE.MathUtils.clamp(dist * factor, controls.minDistance, controls.maxDistance);
    const s = nd / dist;
    controls.target.sub(anchor).multiplyScalar(s).add(anchor);
    camera.position.sub(anchor).multiplyScalar(s).add(anchor);
  }
  turnAbout(anchor, angle) {
    const { camera, controls } = this;
    controls.target.sub(anchor).applyAxisAngle(UP, angle).add(anchor);
    camera.position.sub(anchor).applyAxisAngle(UP, angle).add(anchor);
    camera.lookAt(controls.target);
  }
  tilt(delta) {
    const { camera, controls } = this;
    const off = camera.position.clone().sub(controls.target);
    const s = new THREE.Spherical().setFromVector3(off);
    s.phi = THREE.MathUtils.clamp(s.phi + delta, 0.05, controls.maxPolarAngle);
    camera.position.copy(controls.target).add(off.setFromSpherical(s));
    camera.lookAt(controls.target);
  }

  // ------------------------------------------------------------ pointer events
  down(e) {
    if (e.pointerType !== 'touch') return;
    // only the map and its signs; panels and buttons above the map keep their own touches
    if (e.target !== this.canvas && !(e.target.closest && e.target.closest('#labels'))) return;
    const now = performance.now();
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: now, onMap: e.target === this.canvas });
    this.vel.set(0, 0, 0);
    this.onStart();
    this.begin();
    if (this.pts.size === 2) this.twoAt = now;
  }
  /** (re)start the gesture for the fingers that are down now */
  begin() {
    const p = [...this.pts.values()];
    this.samples.length = 0;
    if (p.length === 1) {
      this.mode = 'pan';
      this.anchor = this.groundAt(p[0].x, p[0].y);
    } else if (p.length >= 2) {
      const [a, b] = p;
      this.mode = 'two';
      this.two = null; // decided once the fingers have moved a little
      this.start = { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
      this.prev = { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: this.start.d, ang: this.start.ang };
      this.anchor = this.groundAt(this.prev.mx, this.prev.my);
      this.turned = 0;
      this.turning = false;
    }
  }
  move(e) {
    const pt = this.pts.get(e.pointerId);
    if (!pt) return;
    e.preventDefault();
    pt.x = e.clientX; pt.y = e.clientY;
    if (Math.hypot(pt.x - pt.x0, pt.y - pt.y0) > TAP_PX) { pt.moved = true; this.dragged = performance.now(); }
    if (this.mode === 'pan' && this.pts.size === 1) {
      if (!pt.moved || !this.anchor) return;
      const d = this.follow(this.anchor, pt.x, pt.y);
      if (d) {
        const now = performance.now();
        this.samples.push([now, d[0], d[1]]);
        while (this.samples.length && now - this.samples[0][0] > 90) this.samples.shift();
      }
    } else if (this.mode === 'two' && this.pts.size >= 2) {
      this.moveTwo();
    }
  }
  moveTwo() {
    const [a, b] = [...this.pts.values()];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    const S = this.start, P = this.prev;
    if (!this.two) {
      const dya = a.y - S.a.y, dyb = b.y - S.b.y;
      const dd = Math.abs(d - S.d), da = Math.abs(angleDiff(ang, S.ang));
      const side = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) * 1.2; // fingers next to each other
      // the fingers report one after the other, so allow one to lead a little before deciding
      if (side && Math.sign(dya) === Math.sign(dyb) && Math.abs(dya) > 8 && Math.abs(dyb) > 8 && dd < 24 && da < 0.2 && Math.abs(mx - (S.a.x + S.b.x) / 2) < Math.abs(my - (S.a.y + S.b.y) / 2)) {
        this.two = 'tilt';
      } else if (dd > 18 || da > 0.22 || Math.hypot(mx - (S.a.x + S.b.x) / 2, my - (S.a.y + S.b.y) / 2) > 18) {
        this.two = 'zoom';
      } else return;
      a.moved = b.moved = true;
      this.dragged = performance.now();
    }
    if (this.two === 'tilt') {
      // up tilts towards the horizon, down looks straight down (as in the map apps)
      this.tilt(-(my - P.my) / window.innerHeight * Math.PI * 0.9);
      if (this.onTurn) this.onTurn('tilt');
    } else if (this.anchor) {
      if (P.d > 0 && d > 0) this.zoomAbout(this.anchor, P.d / d);
      const step = angleDiff(ang, P.ang);
      if (!this.turning) {
        this.turned += step;
        if (Math.abs(this.turned) > ROTATE_START) { this.turning = true; this.turnAbout(this.anchor, this.turned); if (this.onTurn) this.onTurn('turn'); }
      } else {
        this.turnAbout(this.anchor, step);
      }
      this.follow(this.anchor, mx, my);
    }
    this.prev = { mx, my, d, ang };
  }
  up(e, cancel) {
    const pt = this.pts.get(e.pointerId);
    if (!pt) return;
    const now = performance.now();
    const count = this.pts.size;
    this.pts.delete(e.pointerId);
    if (!cancel && count === 1 && this.mode === 'pan') {
      if (!pt.moved && now - pt.t0 < this.tapMs) this.tap(pt, now);
      else if (pt.moved) this.fling(now);
    }
    if (!cancel && count === 2 && !pt.moved && this.twoAt && now - this.twoAt < this.tapMs && [...this.pts.values()].every((p) => !p.moved)) {
      this.twoFingerTap = true;
    }
    if (this.pts.size === 0 && this.twoFingerTap) {
      this.twoFingerTap = false;
      this.zoomStep(this.controls.target.clone(), 2);
    }
    if (this.pts.size) {
      // one finger left: carry on dragging with it, no jump
      for (const p of this.pts.values()) { p.x0 = p.x; p.y0 = p.y; p.moved = true; }
      this.begin();
    } else {
      this.mode = null;
    }
  }
  tap(pt, now) {
    const last = this.lastTap;
    if (pt.onMap && last && now - last.t < this.doubleMs && Math.hypot(pt.x - last.x, pt.y - last.y) < DOUBLE_PX) {
      this.lastTap = null;
      this.zoomStep(this.groundAt(pt.x, pt.y), 0.5);
      return;
    }
    this.lastTap = { t: now, x: pt.x, y: pt.y };
  }
  zoomStep(anchor, factor) {
    const { camera, controls } = this;
    const dist = camera.position.distanceTo(controls.target);
    const s = THREE.MathUtils.clamp(dist * factor, controls.minDistance, controls.maxDistance) / dist;
    const toT = controls.target.clone().sub(anchor).multiplyScalar(s).add(anchor);
    const toP = camera.position.clone().sub(anchor).multiplyScalar(s).add(anchor);
    this.animate(toT, toP);
  }
  fling(now) {
    const s = this.samples.filter((x) => now - x[0] < 90);
    if (s.length < 2) return;
    const dt = (now - s[0][0]) / 1000;
    if (dt <= 0) return;
    let dx = 0, dz = 0;
    for (const x of s.slice(1)) { dx += x[1]; dz += x[2]; }
    this.vel.set(dx / dt, 0, dz / dt);
    // only a real flick keeps moving; cap it so a fast swipe does not leave the city
    const dist = this.camera.position.distanceTo(this.controls.target);
    if (this.vel.length() < dist * 0.4) this.vel.set(0, 0, 0);
    else if (this.vel.length() > dist * 4) this.vel.setLength(dist * 4);
  }
  /** each frame: the momentum of a flick fades out */
  update(dt) {
    if (this.pts.size || this.vel.lengthSq() < 1) return false;
    this.shift(this.vel.x * dt, this.vel.z * dt);
    this.vel.multiplyScalar(Math.exp(-dt * 4.5));
    return true;
  }
  stop() { this.vel.set(0, 0, 0); }
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
