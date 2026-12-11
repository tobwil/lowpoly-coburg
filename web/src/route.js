// Walking route of a guided tour, drawn on the ground along the streets (paths come from the
// pipeline, pipeline/tourpaths.py). The way to the next stop is bold; the rest of the tour is thin.
// A faint copy without depth test keeps the route readable where buildings hide it.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const LIFT = 1.2; // metres above the terrain
const STEP = 6; // resample the path so it follows the ground between corners

export class TourRoute {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.tour = null;
    this.legs = []; // per leg: flat [x, y, z, ...] on the ground
    this.size = new THREE.Vector2(1, 1);
    this.scale = 1;
    // no depth writes: the outline pass would otherwise draw edges around the line
    const mat = (o) => new LineMaterial({ worldUnits: false, transparent: true, depthWrite: false, ...o });
    // blue like the line to the next stop in the location view, with a light casing so it
    // stands out on red roofs and sandy squares
    this.mats = {
      casing: mat({ color: 0xfbf6ec, opacity: 1 }),
      next: mat({ color: 0x2f6fd0, opacity: 1 }),
      nextHidden: mat({ color: 0x2f6fd0, opacity: 0.45, depthTest: false }),
      rest: mat({ color: 0x2f6fd0, opacity: 0.9, dashed: true, dashSize: 7, gapSize: 5 }),
      restHidden: mat({ color: 0x2f6fd0, opacity: 0.2, depthTest: false }),
    };
    this.setWidths();
  }

  /** drawing-buffer size and its ratio to CSS pixels (low-res pixel look) */
  resize(w, h, ratio) {
    this.size.set(w, h);
    this.scale = ratio;
    for (const m of Object.values(this.mats)) m.resolution.set(w, h);
    this.setWidths();
  }

  setWidths() {
    const px = (css) => Math.max(1.5, css * this.scale);
    this.mats.next.linewidth = this.mats.nextHidden.linewidth = px(5);
    this.mats.casing.linewidth = px(9);
    this.mats.rest.linewidth = this.mats.restHidden.linewidth = px(3);
  }

  ground(x, z, fallback) {
    const y = this.world && this.world.heightAt(x, z);
    return (y == null ? fallback : y) + LIFT;
  }

  prepare(tour, stopY) {
    this.tour = tour;
    this.legs = (tour.path || []).map((flat, k) => {
      if (!flat || flat.length < 4) return null;
      const y0 = stopY(k), y1 = stopY(k + 1);
      const out = [];
      const n = flat.length / 2;
      for (let i = 0; i < n; i++) {
        const x = flat[2 * i], z = flat[2 * i + 1];
        if (i > 0) {
          // points in between so the line hugs slopes instead of cutting through them
          const px = flat[2 * i - 2], pz = flat[2 * i - 1];
          const steps = Math.floor(Math.hypot(x - px, z - pz) / STEP);
          for (let s = 1; s < steps; s++) {
            const f = s / steps, xx = px + (x - px) * f, zz = pz + (z - pz) * f;
            out.push(xx, this.ground(xx, zz, y0 + (y1 - y0) * ((i - 1 + f) / (n - 1))), zz);
          }
        }
        out.push(x, this.ground(x, z, y0 + (y1 - y0) * (i / (n - 1))), z);
      }
      return out;
    });
  }

  line(points, mat, order) {
    const g = new LineGeometry();
    g.setPositions(points);
    const l = new Line2(g, mat);
    if (mat.dashed) l.computeLineDistances();
    l.renderOrder = order;
    l.frustumCulled = false;
    return l;
  }

  clear() {
    for (const c of this.group.children) c.geometry.dispose();
    this.group.clear();
  }

  /** show the route of a tour; the leg from stop i to stop i + 1 is highlighted */
  show(tour, i, stopY) {
    if (!tour || !tour.path) { this.hide(); return; }
    if (tour !== this.tour) this.prepare(tour, stopY);
    this.clear();
    this.legs.forEach((pts, k) => {
      if (!pts) return;
      const next = k === i;
      this.group.add(this.line(pts, next ? this.mats.nextHidden : this.mats.restHidden, next ? 895 : 894));
      if (next) this.group.add(this.line(pts, this.mats.casing, 896));
      this.group.add(this.line(pts, next ? this.mats.next : this.mats.rest, next ? 897 : 1));
    });
    this.group.visible = this.group.children.length > 0;
  }

  hide() {
    this.clear();
    this.group.visible = false;
    this.tour = null;
  }
}
