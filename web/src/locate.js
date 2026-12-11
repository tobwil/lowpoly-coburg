// Live location: GPS position and compass heading on the map, and a drone camera that follows you.
// The position never leaves the device; nothing is sent anywhere.
import * as THREE from 'three';

const D = Math.PI / 180;
const DOT_RADIUS_PX = 8; // radius of the blue core in CSS pixels; the white edge adds 3 px

/** WGS84 → UTM zone 32N (EPSG:25832 within cm for our purposes) */
export function toUTM32(lat, lon) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const phi = lat * D, lam = lon * D, lam0 = 9 * D;
  const s = Math.sin(phi), c = Math.cos(phi), tn = Math.tan(phi);
  const N = a / Math.sqrt(1 - e2 * s * s);
  const T = tn * tn, C = ep2 * c * c, A = c * (lam - lam0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const E = 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120);
  const Nn = k0 * (M + N * tn * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  return [E, Nn];
}

function makeMarker() {
  const g = new THREE.Group();
  const flat = (geo, color, opacity, order) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = order;
    return m;
  };
  const acc = flat(new THREE.CircleGeometry(1, 48), '#3d7fd6', 0.16, 900);
  // view cone pointing to -z (north), rotated with the heading
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let k = 0; k <= 12; k++) { const t = (-0.45 + 0.9 * (k / 12)); shape.lineTo(Math.sin(t) * 1, Math.cos(t) * 1); }
  shape.lineTo(0, 0);
  const cone = flat(new THREE.ShapeGeometry(shape), '#3d7fd6', 0.55, 901);
  cone.rotation.set(-Math.PI / 2, 0, 0);
  const coneHolder = new THREE.Group();
  coneHolder.add(cone);
  const ringW = flat(new THREE.CircleGeometry(1.375, 32), '#ffffff', 1, 902);
  const dot = flat(new THREE.CircleGeometry(1, 32), '#2f6fd0', 1, 903);
  ringW.position.y = dot.position.y = 0.05;
  const scaled = new THREE.Group();
  scaled.add(coneHolder, ringW, dot);
  g.add(acc, scaled);
  g.userData = { acc, scaled, coneHolder };
  g.visible = false;
  return g;
}

export class Locator {
  /**
   * opts: { scene, world, meta, onState(state), onMessage(key), onUpdate() }
   * states: off | locating | shown | follow
   */
  constructor(opts) {
    Object.assign(this, opts);
    this.state = 'off';
    this.watch = null;
    this.fix = null; // { x, z, acc, t }
    this.pos = new THREE.Vector3(); // smoothed scene position
    this.hasFix = false;
    this.inside = false;
    this.heading = null; // degrees clockwise from grid north (scene -z)
    this.gpsHeading = null;
    this.alignHeading = true;
    this.marker = makeMarker();
    this.scene.add(this.marker);
    // meridian convergence: grid north differs from true north by about (lon − 9°) · sin(lat)
    this.gamma = (10.96 - 9) * Math.sin(50.26 * D);
    this._onOrient = (e) => this.orient(e);
  }

  get supported() {
    if (!('geolocation' in navigator)) return false;
    const fp = document.featurePolicy || document.permissionsPolicy;
    if (fp && fp.allowsFeature && !fp.allowsFeature('geolocation')) return false;
    return true;
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    if (this.onState) this.onState(s);
  }

  /** button press: off → locate and follow; shown → follow again; follow → off */
  toggle() {
    if (this.state === 'off') return this.start();
    if (this.state === 'shown') return this.setState(this.hasFix && this.inside ? 'follow' : 'shown');
    this.stop();
  }

  start() {
    if (!this.supported) { this.onMessage('locUnsupported'); return; }
    this.requestCompass(); // must run inside the click for iOS
    this.alignHeading = true;
    this.setState('locating');
    this.firstFix = true;
    this.watch = navigator.geolocation.watchPosition((p) => this.onPosition(p), (e) => this.onError(e), {
      enableHighAccuracy: true, maximumAge: 3000, timeout: 30000,
    });
  }

  stop() {
    if (this.watch !== null) navigator.geolocation.clearWatch(this.watch);
    this.watch = null;
    window.removeEventListener('deviceorientationabsolute', this._onOrient, true);
    window.removeEventListener('deviceorientation', this._onOrient, true);
    this.hasFix = false;
    this.heading = null;
    this.marker.visible = false;
    this.setState('off');
    if (this.onUpdate) this.onUpdate();
  }

  onError(e) {
    if (e.code === 1) { this.onMessage('locDenied'); this.stop(); return; }
    if (!this.hasFix) { this.onMessage('locUnavailable'); this.stop(); }
  }

  /** feed a position directly (also used by tests and ?gps=lat,lon) */
  onPosition(p) {
    const { latitude, longitude, accuracy, heading, speed } = p.coords;
    const [E, N] = toUTM32(latitude, longitude);
    const [OX, OY] = this.meta.origin;
    const x = E - OX, z = -(N - OY);
    const y = this.world.heightAt(x, z);
    this.inside = y !== null;
    if (!this.inside) {
      this.hasFix = false;
      this.marker.visible = false;
      if (this.firstFix) { this.onMessage('locOutside'); this.firstFix = false; }
      this.setState('shown');
      if (this.onUpdate) this.onUpdate();
      return;
    }
    if (speed > 0.8 && heading !== null && !Number.isNaN(heading)) this.gpsHeading = heading - this.gamma;
    const target = new THREE.Vector3(x, y, z);
    if (!this.hasFix || target.distanceTo(this.pos) > 150) this.pos.copy(target);
    this.fix = { x, y, z, acc: Math.max(3, accuracy || 20), t: performance.now() };
    this.hasFix = true;
    this.marker.visible = true;
    if (this.firstFix) {
      this.firstFix = false;
      this.setState('follow');
      if (this.onFirstFix) this.onFirstFix();
    }
    if (this.onUpdate) this.onUpdate();
  }

  requestCompass() {
    const add = () => {
      window.addEventListener('deviceorientationabsolute', this._onOrient, true);
      window.addEventListener('deviceorientation', this._onOrient, true);
    };
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) return;
    // iOS asks for permission (must be inside the tap); elsewhere events simply arrive or not
    if (typeof DOE.requestPermission === 'function') DOE.requestPermission().catch(() => {});
    add();
  }

  orient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading; // iOS, already clockwise from north
    else if ((e.absolute || e.type === 'deviceorientationabsolute') && e.alpha !== null) h = 360 - e.alpha;
    if (h === null) return;
    const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    this.heading = (h + so - this.gamma + 360) % 360;
  }

  get bestHeading() {
    return this.heading !== null ? this.heading : this.gpsHeading;
  }

  // distances use the latest raw fix; the smoothed position is only for drawing
  distanceTo(x, z) { return Math.hypot(x - this.fix.x, z - this.fix.z); }

  /** compass bearing from you to a point, degrees clockwise from north */
  bearingTo(x, z) {
    return (Math.atan2(x - this.fix.x, -(z - this.fix.z)) / D + 360) % 360;
  }

  /** per frame: smooth the marker, scale it with the view, and move the camera when following */
  update(dt, camera, controls, moveCamera = true) {
    if (!this.hasFix) return;
    const f = this.fix;
    const k = Math.min(1, dt * 2.5);
    this.pos.x += (f.x - this.pos.x) * k;
    this.pos.z += (f.z - this.pos.z) * k;
    const y = this.world.heightAt(this.pos.x, this.pos.z);
    this.pos.y = y === null ? f.y : y;
    const m = this.marker;
    m.position.set(this.pos.x, this.pos.y + 0.6, this.pos.z);
    // fixed size on screen: blue core 16 px, with the white edge 22 px, on every device
    const dist = camera.position.distanceTo(m.position);
    const perPx = (2 * Math.tan((camera.fov * D) / 2) * dist) / (camera.zoom * window.innerHeight);
    const s = DOT_RADIUS_PX * perPx;
    m.userData.scaled.scale.setScalar(s);
    m.userData.acc.scale.setScalar(Math.max(f.acc, s * 1.5));
    const hd = this.bestHeading;
    m.userData.coneHolder.visible = hd !== null;
    if (hd !== null) m.userData.coneHolder.rotation.y = -hd * D;
    m.userData.coneHolder.scale.setScalar(3);

    if (this.state !== 'follow' || !moveCamera) return;
    // drone: keep the target on you and, if a heading is known, turn so you look where you are facing
    const delta = this.pos.clone().sub(controls.target);
    controls.target.add(delta);
    camera.position.add(delta);
    if (hd !== null && this.alignHeading) {
      const off = camera.position.clone().sub(controls.target);
      const az = Math.atan2(off.x, off.z);
      const want = Math.atan2(-Math.sin(hd * D), Math.cos(hd * D)); // camera behind you: offset opposite to the view direction
      let diff = want - az;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const rot = diff * Math.min(1, dt * 1.5);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      camera.position.copy(controls.target).add(off);
    }
  }
}
