import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/*
  The production line of the opening sequence, built in three.js after the
  reference film: a supply drum on its stand and the control cabinet, the
  tension stand with its rollers and dancer, the long overhead roller line,
  the drop bracket, and the take-up reel in its portal. One wire is threaded
  through all of it and runs: the rollers turn, the drum pays off, the reel
  fills. The camera trucks along the line as the film's camera did.

  Units are metres. x runs along the line, y is up, z points at the camera.
  The machines' front plane is z = 0.
*/

/* ---------- Palette: the site's tokens, worked into paint and metal ---------- */
const C = {
  paint: 0x2b3742, // machine frames: blued graphite
  sheave: 0x34447a, // rollers and reel flanges: tempered blue worked into steel
  steel: 0xa6afb5,
  steelDark: 0x5e6a72,
  motor: 0x4b5a68,
  drum: 0x8b949a,
  wire: 0xd2d9dd,
  wall: 0xa3a9a8,
  column: 0x949b9d,
  floor: 0x949b9a,
  haze: 0xc9cecd,
  tempered: 0x2d45a8,
};

/* ---------- Camera: the film's, measured from its frames ---------- */
const EYE = 1.46; // eye height
const DIST = 4.72; // from the machines' front plane
const FOV = 38.1; // vertical
// Where the camera stood every half second of the film (metres along the line)
const TRACK = [0, 0.224, 0.515, 0.84, 1.22, 1.69, 2.26, 2.86, 3.48, 4.05, 4.62, 5.19, 5.76, 6.31, 6.84, 7.3, 7.65, 7.86, 7.98, 8.06, 8.08];
export const FILM = 10; // the film's length, in its own seconds
export const RATE = 1.5; // played faster than the film: 6.7 s
export const HOLD = FILM - 0.3; // the line comes to rest here, as the camera settles
const SLOW = 0.5; // film seconds it takes to come to rest
// how fast the line runs, 1 to 0, at a moment of the film
const drive = (vt) => {
  const u = Math.min(Math.max((HOLD - vt) / SLOW, 0), 1);
  return u * u * (3 - 2 * u);
};

function trackAt(vt) {
  const f = Math.min(Math.max(vt, 0), FILM) / 0.5;
  const i = Math.min(Math.floor(f), TRACK.length - 2);
  const u = f - i;
  const p0 = TRACK[Math.max(i - 1, 0)];
  const p1 = TRACK[i];
  const p2 = TRACK[i + 1];
  const p3 = TRACK[Math.min(i + 2, TRACK.length - 1)];
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
}

/* ---------- Layout ---------- */
const SR = 0.17; // roller radius
const PR = 0.157; // the wire's path radius round a roller (groove bottom plus the wire)
const WR = 0.011; // wire radius
const SPEED = 1.25; // wire speed, m/s

const DRUM = { x: -1.86, y: 0.9, zf: 0.3, zb: -0.64, flange: 0.7, coil0: 0.6, coil1: 0.5 };
// the take-up reel: its axle runs across the line, turned towards the camera on the left
const REEL = { x: 8.05, y: 0.86, z: 0.75, yaw: 0.35, R: 0.82, L: 1.15, core: 0.3, coil0: 0.48, coil1: 0.66 };
const TAIL_S = 0.12; // the free end leaves the coil this far right of its middle, along the axle
const SPOKE0 = 0.2; // where the reel's first spoke sits
const PORTAL = { x0: 6.6, x1: 8.8, ts: 7.7, rollers: [[6.95, 0], [7.25, -1], [8.15, 0], [8.5, 0]] };
const BEAM_TOP = 2.1;
const T_Z = [0.28, 0.19, 0.1]; // the dancer's grooves, in front of the frame

/* Where the wire runs: rollers it passes, in order. s = +1: it wraps clockwise
   (seen from the front), -1: anticlockwise. */
const PATH = [
  { id: "drum", x: DRUM.x, y: DRUM.y, z: (DRUM.zf + DRUM.zb) / 2, r: DRUM.coil0, s: -1 },
  { x: 0.8, y: 2.3, z: 0.12, s: 1, n: 14 },
  { x: 1.08, y: 1.48, z: 0.12, s: -1, n: 14 },
  { x: 1.42, y: 1.88, z: 0.12, s: 1, n: 14 },
  { x: 1.75, y: 1.27, z: 0.12, s: -1, n: 14 },
  { x: 2.05, y: 1.88, z: 0.12, s: 1, n: 14 },
  // the dancer: down and up between two sets of rollers, a groove further back each time
  { x: 2.25, y: 0.93, z: T_Z[0], s: -1, n: 14 },
  { x: 2.8, y: 2.3, z: T_Z[0], s: -1, n: 14 },
  { x: 2.25, y: 0.93, z: T_Z[1], s: -1, n: 14 },
  { x: 2.8, y: 2.3, z: T_Z[1], s: -1, n: 14 },
  { x: 2.25, y: 0.93, z: T_Z[2], s: -1, n: 14 },
  { x: 2.8, y: 2.3, z: T_Z[2], s: 1, n: 10 },
  // the overhead line
  { x: 3.2, y: 2.45, z: 0.08, s: 1, n: 8 },
  { x: 4.35, y: 2.45, z: 0.08, s: 1, n: 8 },
  { x: 5.15, y: 2.5, z: 0.1, r: 0.62, s: -1, n: 18, slack: true }, // a slack loop before the drop
  // down round the drop bracket, back up into the take-up portal
  { x: 6.036, y: 1.85, z: 0.12, s: 1, n: 14 },
  { x: 6.35, y: 1.457, z: 0.12, s: -1, n: 16 },
  { x: 7.25, y: 2.45, z: -0.28, s: 1, n: 12 },
  // over the traverse sheave and down onto the reel (where it lands is worked out as the coil grows)
  { x: 7.7, y: 2.62, z: -0.28, r: PR * 1.35, s: 1, n: 16 },
  { id: "land", x: REEL.x, y: REEL.y + REEL.coil0, z: REEL.z, r: 0, s: 1 },
];

/* ---------- Where each stage's name points: a spot on the machine, and how far above it the name sits.
   A name comes up once its spot has crossed `enter` (a fraction of the screen's width, from the left). ---------- */
export const MARKS = [
  { at: [DRUM.x, DRUM.y + DRUM.flange, DRUM.zf], up: 0.5, enter: 1 }, // the supply drum's flange
  { at: [1.42, 1.88, 0.16], up: 0.8, enter: 0.64 }, // a guide roller on the tension stand
  { at: [4.35, 2.45, 0.12], up: 0.3, enter: 0.64 }, // a roller on the overhead line
  { at: [7.86, 1.41, 1.09], up: 0.5, enter: 0.85 }, // the coil on the take-up reel, left of centre, just in front of its crown
];

/* ---------- Small builders ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const m4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

/* Static parts are merged per material into one mesh each */
class Bins {
  constructor() {
    this.bins = new Map();
  }
  add(mat, geo, m) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.clearGroups();
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(m);
    if (!this.bins.has(mat)) this.bins.set(mat, []);
    this.bins.get(mat).push(g);
  }
  build(parent, shadows = true) {
    for (const [mat, list] of this.bins) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      list.forEach((g) => g.dispose());
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.bins.clear();
  }
}

/* ---------- Textures ---------- */
function canvasTexture(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// The running wire: galvanised, with faint marks along its length so it visibly runs
const wireTexture = () =>
  canvasTexture(256, 16, (g, w, h) => {
    g.fillStyle = "#d3d9dc";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const v = Math.random() < 0.5 ? 250 : 150;
      g.globalAlpha = 0.08 + Math.random() * 0.12;
      g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      g.fillRect(Math.random() * w, 0, 4 + Math.random() * 22, h);
    }
  });

// Wire wound on a barrel: turn after turn across its width, each one round
const coilTexture = (turns) =>
  canvasTexture(
    256,
    512,
    (g, w, h) => {
      const p = h / turns;
      for (let i = 0; i < turns; i++) {
        const y = i * p;
        const grad = g.createLinearGradient(0, y, 0, y + p);
        grad.addColorStop(0, "#6f7a82");
        grad.addColorStop(0.35, "#e9eef0");
        grad.addColorStop(0.55, "#c3cbd0");
        grad.addColorStop(1, "#5f6a72");
        g.fillStyle = grad;
        g.fillRect(0, y, w, p);
      }
      // a little unevenness round the coil, so it can be seen to turn
      for (let i = 0; i < 40; i++) {
        g.globalAlpha = 0.05 + Math.random() * 0.08;
        g.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#3c464d";
        g.fillRect(Math.random() * w, 0, 3 + Math.random() * 14, h);
      }
    },
    [3, 1],
  );

// The side of a coil: the ends of its turns, ring inside ring
const faceTexture = () =>
  canvasTexture(512, 512, (g, w) => {
    g.fillStyle = "#8f9aa1";
    g.fillRect(0, 0, w, w);
    for (let r = w / 2; r > 0; r -= 4.2) {
      g.beginPath();
      g.arc(w / 2, w / 2, r, 0, Math.PI * 2);
      g.lineWidth = 2.2;
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? "236,241,243" : "205,213,218"},0.9)`;
      g.stroke();
    }
  });

/* ---------- The wire's path round its rollers ---------- */

// Tangent from circle a to circle b, each wrapped clockwise (s = 1) or anticlockwise (s = -1)
function tangent(a, b) {
  const ra = a.s * (a.r ?? PR);
  const rb = b.s * (b.r ?? PR);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy);
  const ex = dx / L;
  const ey = dy / L;
  const k = (rb - ra) / L;
  const h = -Math.sqrt(Math.max(0, 1 - k * k));
  // unit normal, pointing to the right of the direction of travel
  const nx = k * ex - h * ey;
  const ny = k * ey + h * ex;
  return [
    { x: a.x - ra * nx, y: a.y - ra * ny },
    { x: b.x - rb * nx, y: b.y - rb * ny },
  ];
}

// The wire as a dense line of points. Every arc has a fixed number of points,
// so the line keeps its length in points as the drum and reel change size.
function wirePoints(path, out) {
  const tans = [];
  for (let i = 0; i < path.length - 1; i++) tans.push(tangent(path[i], path[i + 1]));
  let k = 0;
  const put = (x, y, z) => {
    if (!out[k]) out[k] = new THREE.Vector3();
    out[k++].set(x, y, z);
  };
  put(tans[0][0].x, tans[0][0].y, path[0].z);
  for (let i = 1; i < path.length - 1; i++) {
    const c = path[i];
    const r = c.r ?? PR;
    const pin = tans[i - 1][1];
    const pout = tans[i][0];
    const a0 = Math.atan2(pin.y - c.y, pin.x - c.x);
    let d = Math.atan2(pout.y - c.y, pout.x - c.x) - a0;
    if (c.s > 0) {
      while (d > 0) d -= Math.PI * 2;
      while (d <= -Math.PI * 2) d += Math.PI * 2;
    } else {
      while (d < 0) d += Math.PI * 2;
      while (d >= Math.PI * 2) d -= Math.PI * 2;
    }
    for (let j = 0; j <= c.n; j++) {
      const a = a0 + (d * j) / c.n;
      put(c.x + r * Math.cos(a), c.y + r * Math.sin(a), c.z);
    }
  }
  const last = path[path.length - 1];
  put(tans[tans.length - 1][1].x, tans[tans.length - 1][1].y, last.z);
  out.length = k;
  return out;
}

/* A round tube along a line of points; u along it in metres/PERIOD, so a
   shared texture runs along every wire at the same pace */
const PERIOD = 0.6;
function tubeGeometry(count, radial) {
  const g = new THREE.BufferGeometry();
  const n = count * (radial + 1);
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const idx = [];
  for (let i = 0; i < count - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  g.setIndex(idx);
  g.userData.radial = radial;
  return g;
}
const _t = V(0, 0, 0);
const _n = V(0, 0, 0);
const _b = V(0, 0, 0);
function writeTube(g, pts, radius) {
  const radial = g.userData.radial;
  const pos = g.attributes.position.array;
  const nor = g.attributes.normal.array;
  const uv = g.attributes.uv.array;
  let len = 0;
  _n.set(0, 0, 1);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(i - 1, 0)];
    const c = pts[Math.min(i + 1, pts.length - 1)];
    _t.subVectors(c, a).normalize();
    if (i > 0) len += p.distanceTo(pts[i - 1]);
    // carry the normal along (parallel transport), so the tube doesn't twist
    _n.addScaledVector(_t, -_n.dot(_t));
    if (_n.lengthSq() < 1e-6) _n.set(_t.y, -_t.x, 0);
    _n.normalize();
    _b.crossVectors(_t, _n);
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const cx = Math.cos(th);
      const sy = Math.sin(th);
      const nx = _n.x * cx + _b.x * sy;
      const ny = _n.y * cx + _b.y * sy;
      const nz = _n.z * cx + _b.z * sy;
      const v = i * (radial + 1) + j;
      pos[v * 3] = p.x + nx * radius;
      pos[v * 3 + 1] = p.y + ny * radius;
      pos[v * 3 + 2] = p.z + nz * radius;
      nor[v * 3] = nx;
      nor[v * 3 + 1] = ny;
      nor[v * 3 + 2] = nz;
      uv[v * 2] = len / PERIOD;
      uv[v * 2 + 1] = j / radial;
    }
  }
  g.attributes.position.needsUpdate = true;
  g.attributes.normal.needsUpdate = true;
  g.attributes.uv.needsUpdate = true;
  g.computeBoundingSphere();
}
function staticTube(pts, radius, radial = 6) {
  const g = tubeGeometry(pts.length, radial);
  writeTube(g, pts, radius);
  return g;
}

/* ================================================================== */

export function createLine(canvas, { small }) {
  /* ---------- Renderer, scene, light ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.75 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.haze);
  scene.fog = new THREE.Fog(C.haze, 15, 36);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.7;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c0c1, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(6.5, 11, 7);
  sun.target.position.set(4, 0, -1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 6, bottom: -6, near: 2, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  /* ---------- Materials ---------- */
  const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    paint: std(C.paint, 0.55, 0.3),
    sheave: std(C.sheave, 0.5, 0.25),
    steel: std(C.steel, 0.32, 0.85),
    steelDark: std(C.steelDark, 0.5, 0.6),
    motor: std(C.motor, 0.45, 0.4),
    drum: std(C.drum, 0.42, 0.75),
    wall: std(C.wall, 0.95, 0),
    column: std(C.column, 0.8, 0.05),
    floor: std(C.floor, 0.62, 0.05),
    lamp: std(C.tempered, 0.4, 0.1, { emissive: C.tempered, emissiveIntensity: 0.6 }),
  };
  const wireTex = wireTexture();
  M.wire = std(C.wire, 0.3, 0.9, { map: wireTex });
  const coilTexA = coilTexture(40);
  const coilTexB = coilTexture(34);
  M.coilA = std(0xffffff, 0.34, 0.85, { map: coilTexA, bumpMap: coilTexA, bumpScale: 1.2 });
  M.coilB = std(0xffffff, 0.34, 0.85, { map: coilTexB, bumpMap: coilTexB, bumpScale: 1.2 });
  const faceTex = faceTexture();
  M.face = std(0xffffff, 0.4, 0.8, { map: faceTex, bumpMap: faceTex, bumpScale: 0.8 });

  /* ---------- Shared shapes ---------- */
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 28);
  const CYL_FINE = new THREE.CylinderGeometry(1, 1, 1, 56);
  const CYL_LOW = new THREE.CylinderGeometry(1, 1, 1, 10);
  const geos = [BOX, CYL, CYL_FINE, CYL_LOW];

  const bins = new Bins();
  const box = (mat, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => bins.add(mat, BOX, m4(x, y, z, rx, ry, rz, w, h, d));
  const cylZ = (mat, x, y, z, r, len, g = CYL) => bins.add(mat, g, m4(x, y, z, Math.PI / 2, 0, 0, r, len, r));
  const cylX = (mat, x, y, z, r, len, g = CYL) => bins.add(mat, g, m4(x, y, z, 0, 0, Math.PI / 2, r, len, r));
  const cylY = (mat, x, y, z, r, len, g = CYL) => bins.add(mat, g, m4(x, y, z, 0, 0, 0, r, len, r));
  const bar = (mat, a, b, w, B = bins) => {
    const d = b.clone().sub(a);
    const len = d.length();
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(w, len, w));
    B.add(mat, BOX, m);
  };

  /* ---------- The hall ---------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(5, 0, -8);
  floor.receiveShadow = true;
  scene.add(floor);
  geos.push(floor.geometry);
  const wallZ = -12;
  box(M.wall, 5, 5, wallZ - 0.1, 60, 10, 0.2);
  for (let x = -12.5; x <= 25; x += 5) {
    box(M.column, x, 4, wallZ + 0.15, 0.45, 8, 0.3); // columns
    box(M.column, x, 0.4, wallZ + 0.25, 0.6, 0.8, 0.5); // their footings
  }
  box(M.column, 5, 6.2, wallZ + 0.2, 60, 0.36, 0.3); // the beam along the wall
  box(M.column, 5, 0.6, wallZ + 0.02, 60, 1.2, 0.06); // a darker band low on the wall

  /* ---------- Machine frames ---------- */
  const TUBE = 0.1;
  function frame({ legs, zf, zb, top, shelf }) {
    const x0 = legs[0];
    const x1 = legs[legs.length - 1];
    for (const z of [zf, zb]) {
      box(M.paint, (x0 + x1) / 2, top - 0.06, z, x1 - x0 + TUBE, 0.12, TUBE);
      for (const x of legs) {
        box(M.paint, x, (top - 0.12) / 2, z, TUBE, top - 0.12, TUBE);
        box(M.paint, x, 0.012, z, 0.24, 0.024, 0.24);
        if (x > x0) bar(M.paint, V(x - 0.04, top - 0.5, z), V(x - 0.38, top - 0.1, z), 0.06);
        if (x < x1) bar(M.paint, V(x + 0.04, top - 0.5, z), V(x + 0.38, top - 0.1, z), 0.06);
      }
      if (shelf) box(M.paint, (shelf[1] + shelf[2]) / 2, shelf[0], z, shelf[2] - shelf[1], 0.08, TUBE);
    }
    for (const x of legs) {
      box(M.paint, x, top - 0.06, (zf + zb) / 2, TUBE, 0.1, zf - zb);
      box(M.paint, x, 0.3, (zf + zb) / 2, 0.08, 0.08, zf - zb);
    }
  }

  /* ---------- Rollers: every one drawn in two instanced meshes ---------- */
  const sheaves = []; // { x, y, z, dir, sc }
  const sheave = (x, y, z, dir = 1, sc = 1, grey = false) => sheaves.push({ x, y, z, dir, sc, grey });
  // the roller: a grooved rim, a web with five lightening holes, and a steel hub with bolts
  const rim = new THREE.LatheGeometry(
    [
      [0.128, -0.036],
      [0.17, -0.036],
      [0.17, -0.026],
      [0.146, -0.006],
      [0.146, 0.006],
      [0.17, 0.026],
      [0.17, 0.036],
      [0.128, 0.036],
      [0.128, -0.036],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  ).rotateX(Math.PI / 2);
  const webShape = new THREE.Shape().absarc(0, 0, 0.132, 0, Math.PI * 2);
  webShape.holes.push(new THREE.Path().absarc(0, 0, 0.044, 0, Math.PI * 2, true));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    webShape.holes.push(new THREE.Path().absarc(Math.cos(a) * 0.088, Math.sin(a) * 0.088, 0.026, 0, Math.PI * 2, true));
  }
  const web = new THREE.ExtrudeGeometry(webShape, { depth: 0.018, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.009);
  const strip = (g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.clearGroups();
    return n;
  };
  const sheaveBody = mergeGeometries([strip(rim), strip(web)]);
  const hubParts = [new THREE.CylinderGeometry(0.046, 0.046, 0.1, 24).rotateX(Math.PI / 2)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    hubParts.push(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.031, Math.sin(a) * 0.031, 0.055));
  }
  const hubGeo = mergeGeometries(hubParts.map(strip));
  geos.push(rim, web, sheaveBody, hubGeo);

  // mounts
  const pedestal = (x, y, zf, zb, base = BEAM_TOP) => {
    // a bearing block either side of the rollers, on a plate, and the axle across
    const a = zf + 0.075;
    const b = zb - 0.075;
    box(M.motor, x, base + 0.015, (a + b) / 2, 0.2, 0.03, a - b + 0.08);
    for (const z of [a, b]) box(M.motor, x, (base + y + 0.05) / 2, z, 0.15, y + 0.05 - base, 0.07);
    cylZ(M.steelDark, x, y, (a + b) / 2, 0.022, a - b + 0.1);
  };
  const onFront = (x, y, z, back = 0.04) => {
    cylZ(M.steelDark, x, y, (z + back) / 2, 0.024, z - back + 0.06);
    box(M.motor, x, y, back - 0.02, 0.12, 0.12, 0.05);
  };

  /* ---------- Supply drum on its stand ---------- */
  const drum = new THREE.Group();
  drum.position.set(DRUM.x, DRUM.y, 0);
  scene.add(drum);
  {
    const b = new Bins();
    for (const z of [DRUM.zf, DRUM.zb]) {
      const out = z === DRUM.zf ? 1 : -1;
      b.add(M.drum, CYL_FINE, m4(0, 0, z, Math.PI / 2, 0, 0, DRUM.flange, 0.03, DRUM.flange));
      b.add(M.drum, new THREE.TorusGeometry(DRUM.flange - 0.012, 0.022, 8, 64), m4(0, 0, z));
      b.add(M.drum, CYL, m4(0, 0, z + out * 0.03, Math.PI / 2, 0, 0, 0.19, 0.04, 0.19));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const rr = (0.2 + DRUM.flange - 0.03) / 2;
        b.add(M.drum, BOX, m4(Math.cos(a) * rr, Math.sin(a) * rr, z + out * 0.03, 0, 0, a, DRUM.flange - 0.23, 0.055, 0.035));
      }
    }
    b.add(M.drum, CYL, m4(0, 0, (DRUM.zf + DRUM.zb) / 2, Math.PI / 2, 0, 0, 0.3, DRUM.zf - DRUM.zb, 0.3));
    b.build(drum);
  }
  const drumCoil = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, DRUM.zf - DRUM.zb - 0.04, 72, 1, true).rotateX(Math.PI / 2), M.coilA);
  drumCoil.position.z = (DRUM.zf + DRUM.zb) / 2;
  drumCoil.castShadow = drumCoil.receiveShadow = true;
  drum.add(drumCoil);
  geos.push(drumCoil.geometry);
  // its stand: an A-frame each side, the shaft, the base
  const aFrame = new THREE.ExtrudeGeometry(
    new THREE.Shape([new THREE.Vector2(-0.42, 0), new THREE.Vector2(0.42, 0), new THREE.Vector2(0.13, 0.98), new THREE.Vector2(-0.13, 0.98)]),
    { depth: 0.14, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 },
  );
  geos.push(aFrame);
  const stand = (cx, cy, zf, zb, flange) => {
    const h = cy - 0.08;
    bins.add(M.paint, aFrame, m4(cx, 0.08, zf + 0.09, 0, 0, 0, 1, h / 0.98, 1));
    bins.add(M.paint, aFrame, m4(cx, 0.08, zb - 0.23, 0, 0, 0, 1, h / 0.98, 1));
    cylZ(M.steel, cx, cy, (zf + zb) / 2, 0.06, zf - zb + 0.62);
    cylZ(M.steelDark, cx, cy, zf + 0.34, 0.1, 0.07);
    cylZ(M.steel, cx, cy, zf + 0.4, 0.075, 0.08);
    box(M.paint, cx, 0.04, (zf + zb) / 2 - 0.07, flange * 2 + 0.2, 0.08, zf - zb + 0.62);
  };
  stand(DRUM.x, DRUM.y, DRUM.zf, DRUM.zb, DRUM.flange);

  /* ---------- Control cabinet ---------- */
  {
    const x0 = -2.54;
    const x1 = -0.12;
    const zf = -1.44;
    const zb = -2.24;
    const top = 2.32;
    const cx = (x0 + x1) / 2;
    box(M.paint, cx, top / 2 + 0.05, (zf + zb) / 2, x1 - x0, top - 0.1, zf - zb);
    box(M.steelDark, cx, 0.05, (zf + zb) / 2, x1 - x0 - 0.06, 0.1, zf - zb - 0.06); // plinth
    // two doors, their seams and handles
    for (const dx of [x0 + 0.03, cx + 0.01]) box(M.paint, dx + (cx - x0 - 0.05) / 2, top / 2 + 0.06, zf + 0.012, cx - x0 - 0.06, top - 0.24, 0.02);
    box(M.steelDark, cx, top / 2 + 0.06, zf + 0.004, 0.012, top - 0.24, 0.02);
    box(M.steel, cx - 0.1, 1.15, zf + 0.04, 0.03, 0.26, 0.03);
    box(M.steel, cx + 0.1, 1.15, zf + 0.04, 0.03, 0.26, 0.03);
    // buttons on the side
    for (let i = 0; i < 3; i++) cylX(i ? M.steel : M.lamp, x1 + 0.015, 1.55 - i * 0.1, zf - 0.2, 0.022, 0.03);
    // motor on top
    const my = top + 0.19;
    const mz = (zf + zb) / 2;
    const mx = -1.95;
    cylX(M.motor, mx, my, mz, 0.17, 0.46);
    for (let i = 0; i < 7; i++) cylX(M.motor, mx - 0.18 + i * 0.06, my, mz, 0.185, 0.018);
    cylX(M.steelDark, mx + 0.27, my, mz, 0.12, 0.08);
    cylX(M.steel, mx - 0.28, my, mz, 0.03, 0.1);
    box(M.motor, mx, top + 0.03, mz, 0.4, 0.06, 0.32);
    box(M.motor, mx + 0.04, my + 0.17, mz, 0.16, 0.08, 0.14);
    // stack light
    const sx = -0.62;
    cylY(M.steelDark, sx, top + 0.06, zf - 0.25, 0.045, 0.12);
    cylY(M.steel, sx, top + 0.16, zf - 0.25, 0.05, 0.08);
    cylY(M.lamp, sx, top + 0.25, zf - 0.25, 0.05, 0.08);
    cylY(M.steel, sx, top + 0.34, zf - 0.25, 0.05, 0.08);
    cylY(M.steelDark, sx, top + 0.39, zf - 0.25, 0.04, 0.02);
  }

  /* ---------- Tension stand and the overhead line: one long frame ---------- */
  frame({ legs: [0.45, 3.0, 5.85], zf: 0, zb: -0.8, top: BEAM_TOP, shelf: [0.85, 0.45, 5.85] });

  // the entry roller, raised on a stand
  box(M.paint, 0.8, (BEAM_TOP + 2.3) / 2, 0, 0.08, 2.3 - BEAM_TOP, 0.08);
  sheave(0.8, 2.3, 0.12, -1);
  sheave(0.8, 2.3, -0.22, -1);
  cylZ(M.steelDark, 0.8, 2.3, -0.05, 0.022, 0.42);
  // posts down to the shelf, carrying the lower rollers
  for (const x of [1.0, 1.75]) box(M.paint, x, (0.89 + BEAM_TOP - 0.12) / 2, 0, 0.08, BEAM_TOP - 0.12 - 0.89, 0.08);
  sheave(1.08, 1.48, 0.12, 1);
  onFront(1.08, 1.48, 0.12);
  box(M.paint, 1.04, 1.48, 0.03, 0.1, 0.06, 0.04);
  sheave(1.75, 1.27, 0.12, 1);
  onFront(1.75, 1.27, 0.12);
  // rollers hung on the front of the beam
  for (const x of [1.42, 2.05]) {
    sheave(x, 1.88, 0.12, -1);
    onFront(x, 1.88, 0.12);
    box(M.paint, x, 1.96, 0.06, 0.08, 0.14, 0.03);
  }
  // the dancer: three grooves on the shelf, three on the beam
  for (const z of T_Z) {
    sheave(2.25, 0.93, z, 1);
    sheave(2.8, 2.3, z, z === T_Z[2] ? -1 : 1);
  }
  cylZ(M.steelDark, 2.25, 0.93, 0.12, 0.022, 0.42);
  box(M.motor, 2.25, 0.93, 0.0, 0.12, 0.14, 0.1);
  pedestal(2.8, 2.3, T_Z[0], T_Z[2]);
  // grey guide pipe with an elbow
  {
    const pipe = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([V(1.2, 1.62, -0.22), V(1.2, 2.18, -0.22), V(1.2, 2.34, -0.3), V(1.2, 2.38, -0.5), V(1.2, 2.38, -0.75)]),
      24,
      0.06,
      14,
    );
    bins.add(M.steel, pipe, new THREE.Matrix4());
    cylY(M.steel, 1.2, 1.6, -0.22, 0.075, 0.06);
    geos.push(pipe);
  }
  // the shelf motor
  {
    const mx = 1.3;
    const my = 1.08;
    const mz = -0.38;
    cylX(M.motor, mx, my, mz, 0.17, 0.44);
    for (let i = 0; i < 7; i++) cylX(M.motor, mx - 0.18 + i * 0.06, my, mz, 0.185, 0.018);
    cylX(M.steelDark, mx + 0.26, my, mz, 0.12, 0.08);
    cylX(M.steel, mx - 0.27, my, mz, 0.03, 0.1);
    box(M.motor, mx, 0.92, mz, 0.4, 0.06, 0.3);
    box(M.motor, mx + 0.04, my + 0.18, mz, 0.15, 0.08, 0.13);
  }
  // roller pairs along the top
  const pair = (x) => {
    sheave(x, 2.45, 0.08, -1);
    sheave(x, 2.45, -0.2, -1);
    pedestal(x, 2.45, 0.08, -0.2);
  };
  [1.92, 3.2, 4.35, 5.58].forEach(pair);
  // the drop bracket at the end of the beam
  box(M.paint, 6.12, BEAM_TOP - 0.06, -0.06, 0.58, 0.1, 0.1);
  box(M.paint, 6.2, 1.67, -0.04, 0.56, 0.7, 0.04);
  box(M.paint, 6.2, 1.98, -0.06, 0.1, 0.16, 0.08);
  sheave(6.036, 1.85, 0.12, -1);
  onFront(6.036, 1.85, 0.12, -0.02);
  sheave(6.35, 1.457, 0.12, 1);
  onFront(6.35, 1.457, 0.12, -0.02);

  /* ---------- Reels: axle across the line, turned a little towards the camera ---------- */
  const spinners = []; // { spin, w } turned about their own axle each frame
  function makeReel({ x, y, z, yaw, R, L, core, coil, coilMat = M.coilB, spokes = 6, stand = true }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    scene.add(g);
    const spin = new THREE.Group();
    g.add(spin);
    const b = new Bins();
    for (const sx of [-L / 2, L / 2]) {
      b.add(M.sheave, new THREE.TorusGeometry(R - 0.042, 0.042, 10, 80), m4(sx, 0, 0, 0, Math.PI / 2, 0));
      b.add(M.sheave, CYL, m4(sx, 0, 0, 0, 0, Math.PI / 2, 0.2, 0.1, 0.2));
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2 + SPOKE0;
        const rr = (0.19 + R - 0.07) / 2;
        b.add(M.sheave, BOX, m4(sx, Math.cos(a) * rr, Math.sin(a) * rr, a, 0, 0, 0.065, R - 0.27, 0.085));
      }
    }
    b.add(M.steelDark, CYL, m4(0, 0, 0, 0, 0, Math.PI / 2, core, L, core));
    b.build(spin);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, L - 0.07, 72, 1, false).rotateZ(Math.PI / 2), [coilMat, M.face, M.face]);
    c.scale.set(1, coil, coil);
    c.castShadow = c.receiveShadow = true;
    spin.add(c);
    geos.push(c.geometry);
    if (stand) {
      // a pedestal each end carrying the axle, the drive coupling on the left, a base under it all
      const s = new Bins();
      for (const sx of [-L / 2 - 0.2, L / 2 + 0.2]) {
        s.add(M.paint, BOX, m4(sx, -y / 2 + 0.02, 0, 0, 0, 0, 0.16, y - 0.04, 0.42));
        s.add(M.paint, BOX, m4(sx, 0, 0, 0, 0, 0, 0.22, 0.2, 0.26));
      }
      s.add(M.steel, CYL, m4(-0.12, 0, 0, 0, 0, Math.PI / 2, 0.065, L + 0.7, 0.065));
      s.add(M.steelDark, CYL, m4(-L / 2 - 0.44, 0, 0, 0, 0, Math.PI / 2, 0.11, 0.16, 0.11));
      s.add(M.paint, BOX, m4(-L / 2 - 0.6, -y + 0.25, 0, 0, 0, 0, 0.26, 0.42, 0.3));
      s.add(M.steelDark, BOX, m4(0, -y + 0.03, 0, 0, 0, 0, L + 1.3, 0.06, 1.0));
      s.build(g);
    }
    spinners.push({ spin, w: 1.1 / Math.max(coil, 0.3) });
    return { g, spin, coil: c };
  }

  /* ---------- Take-up: the reel in its portal, and the reels behind ---------- */
  {
    const zf = -0.3;
    const zb = -0.9;
    const top = 2.25;
    const x0 = PORTAL.x0;
    const x1 = PORTAL.x1;
    for (const z of [zf, zb]) {
      box(M.paint, (x0 + x1) / 2, top - 0.07, z, x1 - x0 + 0.14, 0.14, 0.12);
      for (const x of [x0, x1]) {
        box(M.paint, x, (top - 0.14) / 2, z, 0.14, top - 0.14, 0.14);
        box(M.paint, x, 0.015, z, 0.3, 0.03, 0.3);
        bar(M.paint, V(x + (x === x0 ? 0.05 : -0.05), top - 0.55, z), V(x + (x === x0 ? 0.42 : -0.42), top - 0.13, z), 0.07);
      }
    }
    for (const x of [x0, x1]) box(M.paint, x, top - 0.07, (zf + zb) / 2, 0.14, 0.14, zf - zb);
    for (const [x, dir] of PORTAL.rollers) {
      sheave(x, top + 0.2, zf + 0.02, dir);
      pedestal(x, top + 0.2, zf + 0.02, zf + 0.02, top);
    }
    // the traverse sheave, top centre: the wire comes down from it onto the reel
    sheave(PORTAL.ts, top + 0.37, zf + 0.02, -1, 1.35, true);
    box(M.steelDark, PORTAL.ts, top + 0.04, zf + 0.02, 0.4, 0.08, 0.26);
    for (const dx of [-0.12, 0.12]) box(M.steelDark, PORTAL.ts + dx, top + 0.22, zf + 0.02 - 0.08, 0.05, 0.3, 0.03);
  }
  const reel = makeReel({ ...REEL, coil: REEL.coil0 });
  // the reels behind, receding
  const backReels = [
    [7.3, -1.55],
    [6.8, -2.85],
    [6.3, -4.15],
  ].map(([x, z]) => makeReel({ x, y: 0.62, z, yaw: REEL.yaw, R: 0.6, L: 0.82, core: 0.22, coil: 0.47 }));

  /* ---------- Beyond the take-up: the next machine ---------- */
  {
    const zf = -0.75;
    const zb = -1.95;
    const top = 1.95;
    const x0 = 9.55;
    const x1 = 11.65;
    for (const z of [zf, zb]) {
      box(M.paint, (x0 + x1) / 2, top - 0.06, z, x1 - x0 + 0.1, 0.12, 0.1);
      box(M.paint, (x0 + x1) / 2, 0.5, z, x1 - x0, 0.08, 0.08);
      for (const x of [x0, x1]) {
        box(M.paint, x, top / 2, z, 0.1, top, 0.1);
        bar(M.paint, V(x + (x === x0 ? 0.04 : -0.04), top - 0.5, z), V(x + (x === x0 ? 0.38 : -0.38), top - 0.1, z), 0.06);
      }
    }
    for (const x of [x0, x1]) box(M.paint, x, top - 0.06, (zf + zb) / 2, 0.1, 0.1, zf - zb);
    for (let i = 0; i < 6; i++) {
      sheave(9.85 + i * 0.3, top + 0.18, zf + 0.05, -1, 0.8);
      pedestal(9.85 + i * 0.3, top + 0.18, zf + 0.05, zf + 0.05, top);
    }
    const mx = 10.6;
    const my = top + 0.2;
    const mz = zb + 0.35;
    cylX(M.motor, mx, my, mz, 0.17, 0.46);
    for (let i = 0; i < 7; i++) cylX(M.motor, mx - 0.18 + i * 0.06, my, mz, 0.185, 0.018);
    cylX(M.steelDark, mx + 0.27, my, mz, 0.12, 0.08);
    box(M.motor, mx, top + 0.02, mz, 0.4, 0.06, 0.3);
    box(M.motor, mx + 0.04, my + 0.17, mz, 0.16, 0.08, 0.14);
  }
  makeReel({ x: 10.55, y: 0.66, z: -1.35, yaw: REEL.yaw, R: 0.62, L: 0.95, core: 0.24, coil: 0.5, coilMat: M.coilA });
  // a big spoked flange at the edge, turned towards the camera
  {
    const g = new THREE.Group();
    g.position.set(11.0, 0.8, 0.25);
    g.rotation.y = -0.55;
    scene.add(g);
    const spin = new THREE.Group();
    g.add(spin);
    const b = new Bins();
    b.add(M.sheave, new THREE.TorusGeometry(0.72, 0.048, 10, 80), m4(0, 0, 0));
    b.add(M.sheave, CYL, m4(0, 0, 0, Math.PI / 2, 0, 0, 0.18, 0.14, 0.18));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.add(M.sheave, BOX, m4(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0, 0, 0, a, 0.55, 0.09, 0.07));
    }
    b.build(spin);
    const s = new Bins();
    s.add(M.steel, CYL, m4(0, 0, -0.2, Math.PI / 2, 0, 0, 0.07, 0.5, 0.07));
    s.add(M.paint, BOX, m4(0, -0.4, -0.42, 0, 0, 0, 0.3, 0.8, 0.12));
    s.add(M.paint, BOX, m4(0, -0.77, -0.42, 0, 0, 0, 0.6, 0.06, 0.4));
    s.build(g);
    spinners.push({ spin, w: -0.9, axis: "z" });
  }

  /* ---------- Cage coilers behind the line ---------- */
  for (const x of [4.3, 5.55]) {
    const g = new THREE.Group();
    g.position.set(x, 0.62, -2.1);
    scene.add(g);
    const spin = new THREE.Group();
    g.add(spin);
    const b = new Bins();
    const r = 0.46;
    const len = 1.05;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.add(M.steel, CYL_LOW, m4(0, Math.cos(a) * r, Math.sin(a) * r, 0, 0, Math.PI / 2, 0.013, len, 0.013));
    }
    for (const sx of [-len / 2, 0, len / 2]) b.add(M.steel, new THREE.TorusGeometry(r, 0.022, 8, 48), m4(sx, 0, 0, 0, Math.PI / 2, 0));
    b.build(spin);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.07, r - 0.07, len * 0.8, 48).rotateZ(Math.PI / 2), [M.coilA, M.face, M.face]);
    c.castShadow = true;
    spin.add(c);
    geos.push(c.geometry);
    const s = new Bins();
    for (const sx of [-len / 2 - 0.12, len / 2 + 0.12]) s.add(M.paint, BOX, m4(sx, -0.31, 0, 0, 0, 0, 0.1, 0.62, 0.3));
    s.add(M.steel, CYL, m4(0, 0, 0, 0, 0, Math.PI / 2, 0.04, len + 0.36, 0.04));
    s.build(g);
    spinners.push({ spin, w: 1.4, axis: "x" });
  }

  /* ---------- Background line ---------- */
  {
    const z = -7.6;
    const legs = [6.5, 9.5, 12.5, 15.5];
    for (const x of legs) {
      box(M.paint, x, 0.85, z, 0.1, 1.7, 0.1);
      box(M.paint, x, 0.85, z - 0.7, 0.1, 1.7, 0.1);
      box(M.paint, x, 1.66, z - 0.35, 0.1, 0.1, 0.7);
    }
    box(M.paint, 11, 1.68, z, 9.1, 0.12, 0.1);
    box(M.paint, 11, 1.68, z - 0.7, 9.1, 0.12, 0.1);
    for (let x = 7; x < 15.5; x += 0.95) {
      sheave(x, 1.92, z + 0.04, -1, 0.8);
      box(M.motor, x, 1.79, z + 0.04, 0.1, 0.1, 0.14);
    }
  }

  /* ---------- Static wires: other strands along the line ---------- */
  const wires = new Bins();
  const strand = (pts, r = WR * 0.85) => wires.add(M.wire, staticTube(pts.map((p) => V(...p)), r), new THREE.Matrix4());
  const backTop = (i) => {
    const r = backReels[i].g.position;
    return [r.x + 0.05, 0.62 + 0.47, r.z];
  };
  // over the back rollers of the top pairs, then down to the first reel behind
  strand([
    [-0.5, 1.2, -2.3],
    [0.68, 2.39, -0.22],
    [0.8, 2.3 + PR, -0.22],
    [1.92, 2.45 + PR, -0.2],
    [5.6, 2.45 + PR, -0.2],
    [6.2, 2.3, -0.7],
    backTop(0),
  ]);
  // a single strand and a bundle running low and level, then back to the other reels
  strand([[1.75, 1.27 - PR, -0.3], [6.4, 1.27 - PR, -0.3], backTop(1)]);
  for (let k = 0; k < 3; k++)
    strand([
      [2.25, 0.93 - PR + 0.025 * k, -0.3 - 0.1 * k],
      [6.3, 0.93 - PR + 0.025 * k, -0.3 - 0.1 * k],
      backTop(k === 2 ? 2 : 1),
    ]);
  // the background line's wires, along its rollers and low over the floor
  strand([[6.2, 1.92 + 0.8 * PR, -7.56], [17, 1.92 + 0.8 * PR, -7.56]]);
  for (let k = 0; k < 4; k++) strand([[-4, 0.42 + 0.03 * k, -3.2 - 0.18 * k], [16, 0.42 + 0.03 * k, -3.2 - 0.18 * k]]);
  wires.build(scene, false);

  bins.build(scene);

  /* ---------- Rollers: instanced (the blue ones, and the grey traverse sheave) ---------- */
  const sets = [false, true].map((grey) => {
    const items = sheaves.filter((s) => s.grey === grey);
    const body = new THREE.InstancedMesh(sheaveBody, grey ? M.steel : M.sheave, items.length);
    const hub = new THREE.InstancedMesh(hubGeo, grey ? M.steelDark : M.steel, items.length);
    body.castShadow = hub.castShadow = body.receiveShadow = true;
    scene.add(body, hub);
    return { items, body, hub };
  });
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = V(0, 0, 0);
  const _s = V(1, 1, 1);
  const ZAX = V(0, 0, 1);
  const setRollers = (angle) => {
    for (const { items, body, hub } of sets) {
      items.forEach((s, i) => {
        _q.setFromAxisAngle(ZAX, (angle * s.dir) / s.sc);
        _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(s.sc, s.sc, s.sc));
        body.setMatrixAt(i, _m);
        hub.setMatrixAt(i, _m);
      });
      body.instanceMatrix.needsUpdate = true;
      hub.instanceMatrix.needsUpdate = true;
    }
  };

  /* ---------- The running wire ---------- */
  const path = PATH.map((p) => ({ ...p }));
  const pts = [];
  wirePoints(path, pts);
  const wireGeo = tubeGeometry(pts.length, 8);
  const wire = new THREE.Mesh(wireGeo, M.wire);
  wire.castShadow = true;
  scene.add(wire);
  const drumNode = path[0];
  const landNode = path[path.length - 1];
  const feed = path[path.length - 2];
  let reelPhase = 0;
  // where the wire lands on the reel: the tangent from the traverse sheave onto the coil, in the coil's own plane
  const AX = V(Math.cos(REEL.yaw), 0, -Math.sin(REEL.yaw));
  const AW = V(Math.sin(REEL.yaw), 0, Math.cos(REEL.yaw));
  const RC = V(REEL.x, REEL.y, REEL.z);
  const _f = V(0, 0, 0);
  const land = (rc) => {
    _f.set(feed.x + feed.r, feed.y, feed.z).sub(RC);
    const s = THREE.MathUtils.clamp(_f.dot(AX), -REEL.L / 2 + 0.15, REEL.L / 2 - 0.15);
    const fw = _f.dot(AW);
    const fy = _f.y;
    const phi = Math.atan2(fy, fw);
    const a = phi - Math.acos(Math.min(rc / Math.hypot(fw, fy), 1)); // over the top, landing on the near side
    const p = RC.clone().addScaledVector(AX, s).addScaledVector(AW, rc * Math.cos(a));
    landNode.x = p.x;
    landNode.y = p.y + rc * Math.sin(a);
    landNode.z = p.z;
  };

  /* ---------- The free end: off the reel, straight and level to the right ---------- */
  const tailGeo = tubeGeometry(2, 20);
  M.tail = std(0xbcc5ca, 0.28, 0.85, { map: wireTex });
  const tail = new THREE.Mesh(tailGeo, M.tail);
  tail.visible = false;
  scene.add(tail);
  geos.push(wireGeo, tailGeo);

  /* ---------- Camera ---------- */
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  const view = { dist: DIST, x0: 0, half: 3, w: 1, h: 1 };
  const setSize = (W, H) => {
    renderer.setSize(W, H, false);
    view.w = W;
    view.h = H;
    const aspect = W / H;
    camera.aspect = aspect;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    // wide screens see what the film saw; narrower ones stand back (up to a point) to keep the machines in view
    view.dist = Math.min(Math.max(DIST, 2.5 / (tanH * aspect)), 6.6);
    view.half = view.dist * tanH * aspect; // half the width seen at the machines' plane
    view.x0 = Math.min(0, DRUM.x - DRUM.flange * 0.35 + view.half - 0.55); // start with the drum in view
    camera.updateProjectionMatrix();
  };

  /* The reel's turn is worked out from the film's clock, so where its spokes
     stop is known: clear of the free end as it runs out past the flange */
  const reelR = (vt) => REEL.coil0 + (REEL.coil1 - REEL.coil0) * Math.min(vt / HOLD, 1);
  const N = 400;
  const turn = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const v = ((i - 0.5) / N) * FILM;
    turn[i] = turn[i - 1] + ((SPEED / RATE) * drive(v) * (FILM / N)) / reelR(v);
  }
  const turnAt = (vt) => {
    const f = (Math.min(Math.max(vt, 0), FILM) / FILM) * N;
    const i = Math.min(Math.floor(f), N - 1);
    return turn[i] + (turn[i + 1] - turn[i]) * (f - i);
  };
  {
    // the free end crosses the right flange at this angle round the axle; stop with the spokes either side of it
    const rc = reelR(HOLD);
    const d = (REEL.L / 2 - TAIL_S) / Math.cos(REEL.yaw);
    const cross = Math.atan2(d * Math.sin(REEL.yaw), rc);
    const want = cross - SPOKE0 - Math.PI / 6;
    reelPhase = want - turnAt(HOLD);
  }

  let travel = 0;
  const update = (vt, dt) => {
    const k = drive(vt);
    const coil = Math.min(vt / HOLD, 1);
    // the camera trucks along the line as the film's did
    const along = trackAt(vt) / TRACK[TRACK.length - 1];
    camera.position.set(view.x0 + (TRACK[TRACK.length - 1] - view.x0) * along, EYE, view.dist);
    camera.lookAt(camera.position.x, EYE, 0);
    camera.updateMatrixWorld();
    // the wire runs: rollers turn, the drum pays off, the reel fills
    travel += SPEED * k * dt;
    wireTex.offset.x = -travel / PERIOD;
    setRollers(travel / PR);
    const rd = DRUM.coil0 + (DRUM.coil1 - DRUM.coil0) * coil;
    const rr = REEL.coil0 + (REEL.coil1 - REEL.coil0) * coil;
    drumNode.r = rd;
    drumCoil.scale.set(rd, rd, 1);
    drum.rotation.z += ((SPEED * k) / rd) * dt;
    reel.coil.scale.set(1, rr, rr);
    reel.spin.rotation.x = turnAt(vt) + reelPhase;
    for (const s of spinners) if (s !== spinners[0]) s.spin.rotation[s.axis || "x"] += s.w * k * dt;
    land(rr);
    wirePoints(path, pts);
    writeTube(wireGeo, pts, WR);
  };

  // the point where the free end leaves the reel: on top of the coil, right of centre
  const tailStart = () => RC.clone().addScaledVector(AX, TAIL_S).add(V(0, reel.coil.scale.y, 0));
  // run it out to the right: p from 0 to 1, at a thickness that reads on this screen
  const showTail = (p) => {
    const a = tailStart();
    const W = renderer.domElement.clientWidth || window.innerWidth;
    const pxPerM = (renderer.domElement.clientHeight || window.innerHeight) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (camera.position.z - a.z));
    const r = Math.min(Math.max(W * 0.006, 4), 8) / pxPerM; // 8–16 px across
    const far = camera.position.x + (view.half * (camera.position.z - a.z)) / view.dist + 0.5;
    writeTube(tailGeo, [a, V(a.x + (far - a.x) * p, a.y, a.z)], r);
    tail.visible = p > 0;
  };

  const render = () => renderer.render(scene, camera);
  // where a point of the line is on screen, in CSS pixels from the top left
  const onScreen = V(0, 0, 0);
  const project = (x, y, z) => {
    onScreen.set(x, y, z).project(camera);
    return [(onScreen.x + 1) * 0.5 * view.w, (1 - onScreen.y) * 0.5 * view.h];
  };
  // shaders compiled ahead of the first frame, in parallel where the browser supports it
  const warm = () => {
    tail.visible = true; // hidden until the end, but compiled now
    return renderer
      .compileAsync(scene, camera)
      .catch(() => {})
      .finally(() => (tail.visible = false));
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    scene.traverse((o) => o.geometry?.dispose());
    Object.values(M).forEach((m) => m.dispose());
    [wireTex, coilTexA, coilTexB, faceTex].forEach((t) => t.dispose());
    envRT.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  // first frame
  setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  update(0, 0);

  return { update, render, warm, setSize, showTail, project, dispose, camera, renderer };
}
