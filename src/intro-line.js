import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/*
  The opening sequence: the wire drawing line at the Alwar plant, built in
  three.js after the plant's reference film. Left to right, the way the wire
  goes:

    1. pay-off: the rod coil on its stand, the mast and arm over it
    2. descaling: the bending rollers, then the cleaning box
    3. drawing: the straight-line machine, block after identical block
       (die box, capstan, dancer)
    4. coiling: the coiler, whose loops slide out along the arch and drop
       into a coil on the floor stand

  One wire is threaded through all of it: black rod off the coil, cleaned,
  then drawn thinner and brighter at every die. The capstans turn, the loops
  travel, the coil on the floor grows. The camera trucks along the line.

  Units are metres. x runs along the line, y is up, z points at the camera.
*/

/* ---------- Palette: the site's tokens, worked into paint and metal ---------- */
const C = {
  paint: 0x2b3742, // machine frames: blued graphite
  sheave: 0x34447a, // pulleys, covers, capstan tops: tempered blue worked into steel
  steel: 0xa6afb5,
  steelDark: 0x5e6a72,
  motor: 0x4b5a68,
  wire: 0xd2d9dd,
  wall: 0xa3a9a8,
  column: 0x949b9d,
  floor: 0x949b9a,
  haze: 0xc9cecd,
  tempered: 0x2d45a8,
};

/* ---------- Camera ---------- */
const EYE = 1.46; // eye height
const DIST = 4.72; // from the machines' front plane
const FOV = 38.1; // vertical
// how the camera moves along the line every half second of the film: 0 at the start, the last value at the end
const TRACK = [0, 0.224, 0.515, 0.84, 1.22, 1.69, 2.26, 2.86, 3.48, 4.05, 4.62, 5.19, 5.76, 6.31, 6.84, 7.3, 7.65, 7.86, 7.98, 8.06, 8.08];
export const FILM = 10; // the film's length, in its own seconds
export const RATE = 1.35; // played faster than the film: 7.2 s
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
const PR = 0.157; // the wire's path radius round a full-size pulley (scaled with it)
const WR = 0.011; // the finished wire's radius
const SPEED = 1.25; // wire speed, m/s
const YW = 1.0; // the wire's height through the descaler and the dies
const ZW = 0.22; // the line the wire keeps, in front of the machines

// 1. pay-off: the rod coil lies on its stand; the rod rises to the pulley at the tip of the arm
const PAY = { x: -2.35, z: ZW, r: 0.36, R: 0.64, base: 0.05, h0: 0.52, h1: 0.45, take: 0.5 };
const MAST = { x: -1.45, z: -0.36, top: 2.78 };
const JIB = { x: PAY.x, y: 2.56, sc: 0.7 };
const LOW = { x: -1.4, sc: 0.7 };
// 2. descaling: three bending rollers, the wire weaving over, under, over; then the cleaning box
const ROLL = { xs: [-0.62, -0.4, -0.18], sc: 0.42, bite: 0.026 };
const CLEAN = { x0: 0.1, x1: 0.95 };
// 3. drawing: four identical blocks
const TOP = 0.88; // the blocks' table
const BLK = { w: 1.15, d: 0.9 };
const BLOCKS = [1.9, 3.25, 4.6, 5.95]; // the blocks' centres
const XC = BLOCKS.map((x) => x + 0.12); // their capstans
const CAP = { R: 0.3, y0: 0.93, y1: 1.15, turns: 1, rise: 0.1 }; // R: the wire's path round the capstan
const ZC = ZW - CAP.R; // the capstans' axes, so the wire meets them at the front
const DIE = { back: 0.5, L: 0.2 }; // the die box: this far before the capstan, this long
const DAN = { dx: 0.42, z: ZW + 0.12, sc: 0.38 }; // the dancer pulley after each capstan
const YD = YW + CAP.rise * 0.55; // the wire's height round the dancer
// 4. coiling: the coiler is turned towards the camera; in its own frame x is the drum's axis
const COILER = { x: 7.72, z: -0.95, yaw: -0.42, axis: 1.25 };
const RG = 0.38; // the loops' radius
const CAGE_L = 2.55; // the floor stand, along the coiler's axis
const FC = { r: 0.27, R: 0.47, h0: 0.08, h1: 0.48 }; // the coil that forms on it

const COS = Math.cos(COILER.yaw);
const SIN = Math.sin(COILER.yaw);
// a point in the coiler's own frame, in the hall's, seen from above (x, z)
const fromCoiler = (lx, lz) => ({ x: COILER.x + lx * COS + lz * SIN, y: COILER.z - lx * SIN + lz * COS });
const CAGE = (({ x, y }) => ({ x, z: y }))(fromCoiler(CAGE_L, 0));
// the wire goes into the coiler round a guide pulley on its side, then in through the side
const GUIDE = { ...fromCoiler(0.02, 0.66), r: PR * 0.38, s: 1 };
const INTO = { ...fromCoiler(-0.1, 0.3), r: 0, s: 1 };

/* ---------- Where each stage's name points: a spot on the machine, and how far above it the name sits.
   A name comes up once its spot has crossed `enter` (a fraction of the screen's width, from the left). ---------- */
export const MARKS = [
  { at: [PAY.x + 0.45, PAY.base + PAY.h0, PAY.z + 0.4], up: 0.75, enter: 1 }, // the rod coil, on its right, where the rod rises
  { at: [(CLEAN.x0 + CLEAN.x1) / 2, 1.22, ZW + 0.1], up: 0.5, enter: 0.64 }, // the cleaning box, after the bending rollers
  { at: [XC[2], CAP.y1 + 0.05, ZW], up: 0.55, enter: 0.9 }, // the third block's capstan
  { at: [CAGE.x, 0.04 + FC.h1, CAGE.z + FC.R * 0.9], up: 0.55, enter: 0.95 }, // the coil on the floor stand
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

// The running wire: faint marks along its length so it visibly runs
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

// Wire wound round a barrel or laid in a coil: turn on turn, each one round
const BRIGHT = ["#6f7a82", "#e9eef0", "#c3cbd0", "#5f6a72"];
const BLACK = ["#15191c", "#596269", "#363d43", "#111417"]; // hot-rolled rod, still in its scale
const coilTexture = (turns, tones = BRIGHT, repeat = [3, 1]) =>
  canvasTexture(
    256,
    512,
    (g, w, h) => {
      const p = h / turns;
      for (let i = 0; i < turns; i++) {
        const y = i * p;
        const grad = g.createLinearGradient(0, y, 0, y + p);
        grad.addColorStop(0, tones[0]);
        grad.addColorStop(0.35, tones[1]);
        grad.addColorStop(0.55, tones[2]);
        grad.addColorStop(1, tones[3]);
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
    repeat,
  );

// The top of a coil: the turns seen from above, ring inside ring
const faceTexture = (base = "#8f9aa1", lines = ["236,241,243", "205,213,218"]) =>
  canvasTexture(512, 512, (g, w) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, w);
    for (let r = w / 2; r > 0; r -= 4.2) {
      g.beginPath();
      g.arc(w / 2, w / 2, r, 0, Math.PI * 2);
      g.lineWidth = 2.2;
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? lines[0] : lines[1]},0.9)`;
      g.stroke();
    }
  });

/* ---------- The wire's path round its pulleys ---------- */

// Tangent from circle a to circle b, each wrapped clockwise (s = 1) or anticlockwise (s = -1),
// in the plane of x and y (the front view) or of x and z (seen from above, with z in y)
function tangent(a, b) {
  const ra = a.s * a.r;
  const rb = b.s * b.r;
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

// how far round a circle the wire goes, from where it comes on to where it leaves
function wrap(c, pin, pout) {
  const a0 = Math.atan2(pin.y - c.y, pin.x - c.x);
  let d = Math.atan2(pout.y - c.y, pout.x - c.x) - a0;
  if (c.s > 0) {
    while (d > 0) d -= Math.PI * 2;
    while (d <= -Math.PI * 2) d += Math.PI * 2;
  } else {
    while (d < 0) d += Math.PI * 2;
    while (d >= Math.PI * 2) d -= Math.PI * 2;
  }
  return [a0, d];
}

/* A round tube along a line of points; u along it in metres/PERIOD, so a
   shared texture runs along every wire at the same pace. Optionally each
   point has its own radius and shade. */
const PERIOD = 0.6;
function tubeGeometry(count, radial, shaded = false) {
  const g = new THREE.BufferGeometry();
  const n = count * (radial + 1);
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (shaded) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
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
function writeTube(g, pts, radius, radii = null, shades = null) {
  const radial = g.userData.radial;
  const pos = g.attributes.position.array;
  const nor = g.attributes.normal.array;
  const uv = g.attributes.uv.array;
  const col = shades && g.attributes.color.array;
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
    if (_n.lengthSq() < 1e-6) _n.set(0, _t.z, -_t.y);
    _n.normalize();
    _b.crossVectors(_t, _n);
    const r = radii ? radii[i] : radius;
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const cx = Math.cos(th);
      const sy = Math.sin(th);
      const nx = _n.x * cx + _b.x * sy;
      const ny = _n.y * cx + _b.y * sy;
      const nz = _n.z * cx + _b.z * sy;
      const v = i * (radial + 1) + j;
      pos[v * 3] = p.x + nx * r;
      pos[v * 3 + 1] = p.y + ny * r;
      pos[v * 3 + 2] = p.z + nz * r;
      nor[v * 3] = nx;
      nor[v * 3 + 1] = ny;
      nor[v * 3 + 2] = nz;
      uv[v * 2] = len / PERIOD;
      uv[v * 2 + 1] = j / radial;
      if (col) col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = shades[i];
    }
  }
  g.attributes.position.needsUpdate = true;
  g.attributes.normal.needsUpdate = true;
  g.attributes.uv.needsUpdate = true;
  if (col) g.attributes.color.needsUpdate = true;
  g.computeBoundingSphere();
}
function staticTube(pts, radius, radial = 6) {
  const g = tubeGeometry(pts.length, radial);
  writeTube(g, pts, radius);
  return g;
}

/* What the wire is at each point: rod, descaled, then drawn through each die in turn.
   Its thickness (times WR) and its shade (linear, multiplying the galvanised grey). */
const STATE = [
  { r: 1.75, c: 0.06 }, // hot-rolled rod, black with scale
  { r: 1.75, c: 0.3 }, // descaled
  { r: 1.48, c: 0.48 }, // after the first die
  { r: 1.3, c: 0.64 },
  { r: 1.14, c: 0.82 },
  { r: 1.0, c: 1.0 }, // after the last: the finished wire
];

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
  sun.target.position.set(3.5, 0, -1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 6, bottom: -6, near: 2, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  /* ---------- Materials ---------- */
  const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const wireTex = wireTexture();
  const capTex = coilTexture(14, BRIGHT, [4, 1]);
  const drumTex = coilTexture(16, BRIGHT, [4, 1]);
  const rodTex = coilTexture(26, BLACK, [5, 1]);
  const floorCoilTex = coilTexture(40, BRIGHT, [4, 1]);
  const faceTex = faceTexture();
  const rodFaceTex = faceTexture("#2a3035", ["96,104,110", "60,67,72"]);
  const M = {
    paint: std(C.paint, 0.55, 0.3),
    sheave: std(C.sheave, 0.5, 0.25),
    steel: std(C.steel, 0.32, 0.85),
    steelDark: std(C.steelDark, 0.5, 0.6),
    motor: std(C.motor, 0.45, 0.4),
    wall: std(C.wall, 0.95, 0),
    column: std(C.column, 0.8, 0.05),
    floor: std(C.floor, 0.62, 0.05),
    lamp: std(C.tempered, 0.4, 0.1, { emissive: C.tempered, emissiveIntensity: 0.6 }),
    cover: std(0x2e3b58, 0.62, 0.25), // lids, covers and the coiler's face: the blue, kept quiet
    lining: std(0x222b33, 0.7, 0.3, { side: THREE.BackSide }),
    wire: std(C.wire, 0.3, 0.9, { map: wireTex }),
    run: std(C.wire, 0.32, 0.88, { map: wireTex, vertexColors: true }),
    ring: std(C.wire, 0.3, 0.9),
    cap: std(0xffffff, 0.34, 0.85, { map: capTex, bumpMap: capTex, bumpScale: 1.2 }),
    drum: std(0xffffff, 0.34, 0.85, { map: drumTex, bumpMap: drumTex, bumpScale: 1.2 }),
    rod: std(0xffffff, 0.6, 0.55, { map: rodTex, bumpMap: rodTex, bumpScale: 1.4, side: THREE.DoubleSide }),
    rodFace: std(0xffffff, 0.62, 0.5, { map: rodFaceTex, bumpMap: rodFaceTex, bumpScale: 0.8 }),
    coil: std(0xffffff, 0.34, 0.85, { map: floorCoilTex, bumpMap: floorCoilTex, bumpScale: 1.2, side: THREE.DoubleSide }),
    face: std(0xffffff, 0.4, 0.8, { map: faceTex, bumpMap: faceTex, bumpScale: 0.8 }),
  };

  /* ---------- Shared shapes ---------- */
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 28);
  const CYL_FINE = new THREE.CylinderGeometry(1, 1, 1, 56);
  const CYL_LOW = new THREE.CylinderGeometry(1, 1, 1, 10);
  const geos = [BOX, CYL, CYL_FINE, CYL_LOW];

  const bins = new Bins();
  const box = (mat, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => bins.add(mat, BOX, m4(x, y, z, rx, ry, rz, w, h, d));
  const cylZ = (mat, x, y, z, r, len, g = CYL, B = bins) => B.add(mat, g, m4(x, y, z, Math.PI / 2, 0, 0, r, len, r));
  const cylX = (mat, x, y, z, r, len, g = CYL, B = bins) => B.add(mat, g, m4(x, y, z, 0, 0, Math.PI / 2, r, len, r));
  const cylY = (mat, x, y, z, r, len, g = CYL, B = bins) => B.add(mat, g, m4(x, y, z, 0, 0, 0, r, len, r));
  const bar = (mat, a, b, w, B = bins) => {
    const d = b.clone().sub(a);
    const len = d.length();
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(w, len, w));
    B.add(mat, BOX, m);
  };
  const ring = (mat, x, y, z, r, tube, B = bins) => B.add(mat, new THREE.TorusGeometry(r, tube, 8, 48), m4(x, y, z, Math.PI / 2));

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

  /* ---------- Pulleys: every one drawn in two instanced meshes ---------- */
  const sheaves = []; // { x, y, z, dir, sc, grey, q0 }
  const FLAT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2); // axle upright
  const sheave = (x, y, z, dir = 1, sc = 1, grey = false, upright = false) =>
    sheaves.push({ x, y, z, dir, sc, grey, q0: upright ? FLAT : new THREE.Quaternion() });
  // the pulley: a grooved rim, a web with five lightening holes, and a steel hub with bolts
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

  /* ---------- Coils: an outer and an inner face of turns, and the top seen from above ---------- */
  function makeCoil(parent, x, y, z, r, R, side, top) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 72, 1, true).translate(0, 0.5, 0), side);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 48, 1, true).translate(0, 0.5, 0), side);
    const lid = new THREE.Mesh(new THREE.RingGeometry(r, R, 72, 1).rotateX(-Math.PI / 2), top);
    for (const m of [outer, inner, lid]) {
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    return {
      g,
      set(h) {
        outer.scale.y = inner.scale.y = h;
        lid.position.y = h;
      },
    };
  }

  /* ================= 1. Pay-off ================= */
  const payCoil = makeCoil(scene, PAY.x, PAY.base, PAY.z, PAY.r, PAY.R, M.rod, M.rodFace);
  payCoil.set(PAY.h0);
  rodTex.repeat.y = PAY.h0 / 0.022 / 26; // a turn every 22 mm
  {
    // the stand: a base, upright bars inside the coil, a ring on top
    cylY(M.paint, PAY.x, PAY.base / 2, PAY.z, PAY.R + 0.16, PAY.base);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      cylY(M.steel, PAY.x + Math.cos(a) * 0.29, 0.62, PAY.z + Math.sin(a) * 0.29, 0.016, 1.14, CYL_LOW);
    }
    ring(M.paint, PAY.x, 1.19, PAY.z, 0.29, 0.02);
    // the mast, its foot and brace, and the arm out over the coil
    box(M.paint, MAST.x, MAST.top / 2, MAST.z, 0.13, MAST.top, 0.13);
    box(M.paint, MAST.x, 0.02, MAST.z, 0.7, 0.04, 0.7);
    bar(M.paint, V(MAST.x + 0.3, 0.04, MAST.z), V(MAST.x + 0.04, 0.9, MAST.z), 0.07);
    bar(M.paint, V(MAST.x - 0.04, MAST.top - 0.05, MAST.z), V(JIB.x, MAST.top - 0.05, ZW), 0.1);
    bar(M.paint, V(MAST.x - 0.04, MAST.top - 0.7, MAST.z), V(MAST.x - 0.55, MAST.top - 0.1, MAST.z + 0.3), 0.06);
    box(M.paint, JIB.x, (JIB.y + MAST.top - 0.05) / 2, ZW - 0.07, 0.08, MAST.top - 0.05 - JIB.y + 0.04, 0.04);
    cylZ(M.steelDark, JIB.x, JIB.y, ZW - 0.03, 0.022, 0.12);
    sheave(JIB.x, JIB.y, ZW, -1, JIB.sc);
    // the guide pulley low on the mast, on an arm out to the wire's line
    const ly = YW + PR * LOW.sc;
    box(M.paint, MAST.x, ly, (MAST.z + ZW) / 2 - 0.03, 0.09, 0.09, ZW - MAST.z - 0.06);
    cylZ(M.steelDark, LOW.x, ly, ZW - 0.04, 0.022, 0.1);
    sheave(LOW.x, ly, ZW, 1, LOW.sc);
    // more rod coils waiting their turn, further back
    for (const [x, z, h] of [
      [-3.55, -1.5, 0.46],
      [-0.75, -2.15, 0.5],
    ]) {
      box(M.motor, x, 0.04, z, 1.5, 0.08, 1.5);
      makeCoil(scene, x, 0.08, z, PAY.r, PAY.R, M.rod, M.rodFace).set(h);
    }
  }

  /* ================= 2. Descaling ================= */
  const rr = PR * ROLL.sc;
  {
    // the bending rollers on their upright plate, the hand wheel that sets them
    const x0 = ROLL.xs[0] - 0.12;
    const x1 = ROLL.xs[2] + 0.12;
    const cx = (x0 + x1) / 2;
    box(M.paint, cx, 0.39, ZW - 0.2, x1 - x0, 0.78, 0.5);
    box(M.paint, cx, 1.0, ZW - 0.07, x1 - x0, 0.46, 0.06);
    box(M.steelDark, cx, 0.8, ZW - 0.07, x1 - x0 + 0.02, 0.04, 0.1);
    ROLL.xs.forEach((x, i) => {
      const y = i === 1 ? YW + rr - ROLL.bite : YW - rr + ROLL.bite;
      sheave(x, y, ZW, i === 1 ? 1 : -1, ROLL.sc, true);
      cylZ(M.steelDark, x, y, ZW - 0.04, 0.018, 0.08);
    });
    box(M.steelDark, ROLL.xs[1], 1.18, ZW - 0.02, 0.12, 0.1, 0.1); // the slide the middle roller sits in
    cylY(M.steel, ROLL.xs[1], 1.31, ZW - 0.02, 0.016, 0.2);
    ring(M.steel, ROLL.xs[1], 1.41, ZW - 0.02, 0.1, 0.012);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      bar(M.steel, V(ROLL.xs[1], 1.41, ZW - 0.02), V(ROLL.xs[1] + Math.cos(a) * 0.1, 1.41, ZW - 0.02 + Math.sin(a) * 0.1), 0.012);
    }
    // two upright rollers either side of the wire, straightening it the other way
    const vx = ROLL.xs[2] + 0.14;
    const vr = PR * 0.34;
    sheave(vx, YW, ZW + vr + WR * 1.75, -1, 0.34, true, true);
    sheave(vx, YW, ZW - vr - WR * 1.75, 1, 0.34, true, true);
    box(M.steelDark, vx, YW - 0.06, ZW, 0.14, 0.04, 0.3);

    // the cleaning box: a covered cabinet the wire runs straight through
    const bx = (CLEAN.x0 + CLEAN.x1) / 2;
    const bw = CLEAN.x1 - CLEAN.x0;
    box(M.paint, bx, 0.43, ZW - 0.12, bw, 0.86, 0.72);
    box(M.cover, bx, 1.04, ZW - 0.12, bw, 0.36, 0.72); // the cover
    box(M.sheave, bx + 0.12, 0.44, ZW + 0.245, 0.46, 0.5, 0.02); // the door
    box(M.steel, bx + 0.31, 0.44, ZW + 0.26, 0.025, 0.2, 0.025);
    box(M.steel, bx, 1.16, ZW + 0.25, 0.4, 0.025, 0.03); // the cover's handle
    box(M.steelDark, bx - 0.3, 0.64, ZW + 0.245, 0.2, 0.12, 0.012); // the switch plate
    cylZ(M.lamp, bx - 0.35, 0.64, ZW + 0.255, 0.02, 0.02);
    cylZ(M.steel, bx - 0.27, 0.64, ZW + 0.255, 0.02, 0.02);
    for (const x of [CLEAN.x0, CLEAN.x1]) cylX(M.steel, x, YW, ZW, 0.03, 0.06); // where the wire goes in and out
  }

  /* ================= 3. Drawing: identical blocks ================= */
  const drums = []; // capstans, turned about their upright axles
  const capGeo = new THREE.CylinderGeometry(CAP.R - 0.013, CAP.R - 0.013, CAP.y1 - CAP.y0, 64, 1, true);
  geos.push(capGeo);
  const LID = { L: 0.66, lean: 0.24 };
  function block(xb, dz) {
    const xc = xb + 0.12;
    const zf = ZW + 0.2 + dz; // the cabinet's front
    const zb = zf - BLK.d;
    const zm = (zf + zb) / 2;
    const zc = ZC + dz;
    const zw = ZW + dz;
    // the cabinet, its plinth, door and switches
    box(M.steelDark, xb, 0.03, zm, BLK.w - 0.06, 0.06, BLK.d - 0.06);
    box(M.paint, xb, (TOP + 0.06) / 2, zm, BLK.w, TOP - 0.06, BLK.d);
    box(M.sheave, xb + 0.2, 0.42, zf + 0.011, 0.5, 0.5, 0.02);
    box(M.steel, xb + 0.42, 0.42, zf + 0.03, 0.025, 0.18, 0.025);
    box(M.steelDark, xb - 0.3, 0.66, zf + 0.008, 0.3, 0.14, 0.014);
    cylZ(M.lamp, xb - 0.38, 0.66, zf + 0.02, 0.02, 0.02);
    cylZ(M.steel, xb - 0.3, 0.66, zf + 0.02, 0.02, 0.02);
    cylZ(M.steel, xb - 0.22, 0.66, zf + 0.02, 0.02, 0.02);
    // the lid, open: hinged at the back and leaning back past upright
    const { L, lean } = LID;
    box(M.cover, xb, TOP + (Math.cos(lean) * L) / 2, zb + 0.02 - (Math.sin(lean) * L) / 2, BLK.w - 0.04, L, 0.025, -lean);
    for (const sx of [-1, 1]) bar(M.steel, V(xb + sx * 0.5, TOP, zb + 0.2), V(xb + sx * 0.5, TOP + Math.cos(lean) * 0.45, zb + 0.03 - Math.sin(lean) * 0.45), 0.016);
    // the gearbox the capstan stands on
    cylY(M.motor, xc, TOP + 0.012, zc, 0.22, 0.024);
    // the die box: the wire goes in at the left and out through the die
    const xd = xc - DIE.back;
    box(M.steelDark, xd + DIE.L / 2, TOP + 0.09, zw, DIE.L, 0.18, 0.16);
    box(M.steel, xd + DIE.L / 2, TOP + 0.186, zw - 0.01, DIE.L + 0.02, 0.012, 0.18, 0.12);
    cylX(M.steel, xd + DIE.L + 0.02, YW, zw, 0.032, 0.04);
    cylX(M.steel, xd - 0.012, YW, zw, 0.022, 0.024);
    // the dancer: a pulley on a sprung post
    const xq = xc + DAN.dx;
    const zq = DAN.z + dz;
    box(M.motor, xq, TOP + 0.04, zq - 0.02, 0.1, 0.08, 0.12);
    cylY(M.steel, xq, (TOP + 0.08 + YD - 0.02) / 2, zq, 0.013, YD - 0.02 - TOP - 0.08);
    for (let i = 0; i < 4; i++) bins.add(M.steelDark, new THREE.TorusGeometry(0.024, 0.005, 6, 14), m4(xq, TOP + 0.1 + i * 0.018, zq, Math.PI / 2));
    sheave(xq, YD, zq, 1, DAN.sc, false, true);
    // the capstan: a barrel of wire turns between a steel flange and a blue top, on an upright axle
    const g = new THREE.Group();
    g.position.set(xc, 0, zc);
    scene.add(g);
    const b = new Bins();
    b.add(M.steelDark, CYL_FINE, m4(0, CAP.y0 - 0.015, 0, 0, 0, 0, CAP.R + 0.035, 0.03, CAP.R + 0.035));
    b.add(M.sheave, CYL_FINE, m4(0, CAP.y1 + 0.02, 0, 0, 0, 0, CAP.R + 0.045, 0.04, CAP.R + 0.045));
    b.add(M.sheave, new THREE.TorusGeometry(CAP.R + 0.03, 0.016, 8, 64), m4(0, CAP.y1 + 0.04, 0, Math.PI / 2));
    b.add(M.steel, CYL, m4(0, CAP.y1 + 0.065, 0, 0, 0, 0, 0.07, 0.05, 0.07));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      b.add(M.sheave, BOX, m4(Math.cos(a) * 0.19, CAP.y1 + 0.05, Math.sin(a) * 0.19, 0, -a, 0, 0.2, 0.024, 0.035));
    }
    b.build(g);
    const barrel = new THREE.Mesh(capGeo, M.cap);
    barrel.position.y = (CAP.y0 + CAP.y1) / 2;
    barrel.castShadow = barrel.receiveShadow = true;
    g.add(barrel);
    drums.push(g);
  }
  BLOCKS.forEach((xb) => block(xb, 0));
  // a second line behind, the same machine again
  const BACK = -3.5;
  for (let i = 0; i < 8; i++) block(-1.05 + i * 1.35, BACK);

  /* ================= 4. Coiling ================= */
  const coiler = new THREE.Group();
  coiler.position.set(COILER.x, 0, COILER.z);
  coiler.rotation.y = COILER.yaw;
  scene.add(coiler);
  const cb = new Bins();
  const cbox = (mat, x, y, z, w, h, d) => cb.add(mat, BOX, m4(x, y, z, 0, 0, 0, w, h, d));
  const AY = COILER.axis;
  // the cabinet; its face, with the round opening the drum sits in, faces along x
  cbox(M.paint, -0.15, 1.025, 0, 0.7, 2.05, 1.1);
  cbox(M.paint, 0.35, 0.35, 0, 0.3, 0.7, 1.1);
  {
    const s = new THREE.Shape();
    s.moveTo(-0.55, 0.7);
    s.lineTo(0.55, 0.7);
    s.lineTo(0.55, 2.05);
    s.lineTo(-0.55, 2.05);
    s.closePath();
    s.holes.push(new THREE.Path().absarc(0, AY, 0.47, 0, Math.PI * 2, true));
    const face = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 48 }).rotateY(Math.PI / 2);
    cb.add(M.cover, face, m4(0.47, 0, 0));
    geos.push(face);
  }
  cbox(M.cover, 0.335, 2.03, 0, 0.27, 0.04, 1.1);
  cbox(M.cover, 0.335, 1.375, 0.54, 0.27, 1.35, 0.02);
  cbox(M.cover, 0.335, 1.375, -0.54, 0.27, 1.35, 0.02);
  cbox(M.steel, 0.51, 1.9, 0.38, 0.03, 0.025, 0.16); // handles
  cbox(M.steel, 0.51, 0.55, 0.38, 0.03, 0.025, 0.16);
  cbox(M.steelDark, 0.502, 0.4, 0, 0.012, 0.36, 0.7); // the lower panel
  cbox(M.steelDark, -0.15, 1.42, 0.556, 0.34, 0.24, 0.012); // switches on the side
  cylZ(M.lamp, -0.24, 1.42, 0.565, 0.022, 0.02, CYL, cb);
  cylZ(M.steel, -0.15, 1.42, 0.565, 0.022, 0.02, CYL, cb);
  cylZ(M.steel, -0.06, 1.42, 0.565, 0.022, 0.02, CYL, cb);
  const lining = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.3, 48, 1, true).rotateZ(Math.PI / 2), M.lining);
  lining.position.set(0.35, AY, 0);
  coiler.add(lining);
  // the drum in the opening, turning: the wire is wound on it, and its loops are pushed off the front
  const drumSpin = new THREE.Group();
  drumSpin.position.set(0, AY, 0);
  coiler.add(drumSpin);
  {
    const b = new Bins();
    cylX(M.steelDark, 0.215, 0, 0, 0.44, 0.03, CYL_FINE, b);
    cylX(M.steel, 0.4, 0, 0, 0.075, 0.36, CYL, b);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.add(M.sheave, BOX, m4(0.235, Math.cos(a) * 0.39, Math.sin(a) * 0.39, a, 0, 0, 0.02, 0.09, 0.05));
    }
    b.build(drumSpin);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.24, 64, 1, true).rotateZ(Math.PI / 2), M.drum);
    barrel.position.x = 0.34;
    barrel.castShadow = barrel.receiveShadow = true;
    drumSpin.add(barrel);
  }

  // the arch the loops slide along: out of the drum's centre, up and over, down into the floor stand
  const archCurve = new THREE.CatmullRomCurve3([V(0.5, AY, 0), V(0.8, AY + 0.13, 0), V(1.26, AY + 0.48, 0), V(1.82, AY + 0.6, 0), V(2.3, AY + 0.4, 0), V(2.535, AY - 0.02, 0), V(CAGE_L, 1.02, 0)]);
  archCurve.curveType = "centripetal";
  {
    const top = archCurve.getSpacedPoints(60);
    const low = top.map((p, i) => {
      const t = archCurve.getTangentAt(i / 60);
      return V(p.x + t.y * 0.16, p.y - t.x * 0.16, 0); // offset inwards, under the curve
    });
    low[0].set(0.5, AY - 0.12, 0);
    low[60].set(CAGE_L - 0.2, 1.04, 0);
    const lowCurve = new THREE.CatmullRomCurve3(low);
    for (const [curve, r] of [
      [archCurve, 0.018],
      [lowCurve, 0.015],
    ]) {
      const g = new THREE.TubeGeometry(curve, 90, r, 8);
      cb.add(M.paint, g, new THREE.Matrix4());
      geos.push(g);
    }
    // the web between them, zigzag
    for (let i = 0; i < 60; i += 4) {
      bar(M.paint, top[i], low[i + 2], 0.022, cb);
      bar(M.paint, low[i + 2], top[i + 4], 0.022, cb);
    }
  }
  // the floor stand the coil forms on: a base and a ring of upright bars
  cylY(M.paint, CAGE_L, 0.02, 0, 0.64, 0.04, CYL_FINE, cb);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    cylY(M.steel, CAGE_L + Math.cos(a) * 0.21, 0.54, Math.sin(a) * 0.21, 0.012, 1.0, CYL_LOW, cb);
  }
  ring(M.paint, CAGE_L, 1.04, 0, 0.21, 0.016, cb);
  cb.build(coiler);
  const floorCoil = makeCoil(coiler, CAGE_L, 0.04, 0, FC.r, FC.R, M.coil, M.face);

  // the path the loops' centres follow, sampled by length: off the drum, the arch, then straight down the stand
  const loopPath = (() => {
    const pts = [V(0.22, AY, 0), ...archCurve.getSpacedPoints(160), V(CAGE_L, 0, 0)];
    const L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return { pts, L, total: L[L.length - 1] };
  })();
  const _lp = V(0, 0, 0);
  const _lt = V(0, 0, 0);
  const loopAt = (l) => {
    const { pts, L } = loopPath;
    let lo = 0;
    let hi = L.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (L[m] <= l) lo = m;
      else hi = m;
    }
    const u = (l - L[lo]) / (L[hi] - L[lo] || 1);
    _lp.lerpVectors(pts[lo], pts[hi], u);
    _lt.subVectors(pts[hi], pts[lo]).normalize();
  };
  const NL = 12; // loops on the way
  // no two loops alike: a little bigger or smaller, a little askew
  const jitter = Array.from({ length: NL }, (_, k) => ({
    s: 0.93 + ((k * 37) % 11) / 90,
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler((((k * 53) % 13) / 13 - 0.5) * 0.3, (((k * 29) % 7) / 7 - 0.5) * 0.24, 0)),
  }));
  const loopGeo = new THREE.TorusGeometry(RG, WR * 1.05, 6, 56);
  geos.push(loopGeo);
  const loops = new THREE.InstancedMesh(loopGeo, M.ring, NL);
  loops.castShadow = true;
  loops.frustumCulled = false;
  coiler.add(loops);
  const ZAX = V(0, 0, 1);
  const _lq = new THREE.Quaternion();
  const _lm = new THREE.Matrix4();
  const _ls = V(1, 1, 1);
  const _down = V(0, 0, 0);
  const HANG = RG - 0.03; // how far a loop hangs below the arch once it is clear of the drum
  const placeLoops = (shift, coilTop) => {
    for (let k = 0; k < NL; k++) {
      const l = (shift + (k * loopPath.total) / NL) % loopPath.total;
      loopAt(l);
      // hanging: down, square to the arch, by more as it leaves the drum
      const u = Math.min(Math.max((l - 0.3) / 0.55, 0), 1);
      _down.set(0, -1, 0).addScaledVector(_lt, _lt.y);
      _lp.addScaledVector(_down, HANG * u * u * (3 - 2 * u));
      _lq.setFromUnitVectors(ZAX, _lt).multiply(jitter[k].q);
      _ls.setScalar(_lp.y > coilTop ? jitter[k].s : 0); // landed: it is part of the coil now
      _lm.compose(_lp, _lq, _ls);
      loops.setMatrixAt(k, _lm);
    }
    loops.instanceMatrix.needsUpdate = true;
  };

  // the guide where the wire goes into the coiler, on a bracket off its side
  sheave(GUIDE.x, YW, GUIDE.y, 1, 0.38, false, true);
  cylY(M.steelDark, GUIDE.x, YW - 0.03, GUIDE.y, 0.018, 0.08);
  {
    const a = fromCoiler(0.02, 0.55);
    bar(M.paint, V(a.x, YW - 0.06, a.y), V(GUIDE.x, YW - 0.06, GUIDE.y), 0.05);
  }

  /* ---------- A wire running along the line behind ---------- */
  const wires = new Bins();
  wires.add(M.wire, staticTube([V(-2.6, YW + 0.05, ZW + BACK), V(10.5, YW + 0.05, ZW + BACK)], WR * 1.2), new THREE.Matrix4());
  wires.build(scene, false);

  bins.build(scene);

  /* ---------- Pulleys: instanced (the blue ones, and the grey rollers) ---------- */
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
  const setRollers = (angle) => {
    for (const { items, body, hub } of sets) {
      items.forEach((s, i) => {
        _q.setFromAxisAngle(ZAX, (angle * s.dir) / s.sc).premultiply(s.q0);
        _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(s.sc, s.sc, s.sc));
        body.setMatrixAt(i, _m);
        hub.setMatrixAt(i, _m);
      });
      body.instanceMatrix.needsUpdate = true;
      hub.instanceMatrix.needsUpdate = true;
    }
  };

  /* ---------- The running wire ---------- */
  const run = { pts: [], st: [], k: 0 };
  const put = (x, y, z, s) => {
    if (!run.pts[run.k]) run.pts[run.k] = V(0, 0, 0);
    run.pts[run.k].set(x, y, z);
    run.st[run.k++] = s;
  };
  // pay-off and descaling, in the front view: off the coil, over the arm, under the mast's pulley, through the rollers
  const take = { x: 0, y: 0, z: ZW, r: 0, s: 1 };
  const chain = [
    take,
    { x: JIB.x, y: JIB.y, z: ZW, r: PR * JIB.sc, s: 1, n: 14 },
    { x: LOW.x, y: YW + PR * LOW.sc, z: ZW, r: PR * LOW.sc, s: -1, n: 10 },
    ...ROLL.xs.map((x, i) => ({ x, y: i === 1 ? YW + rr - ROLL.bite : YW - rr + ROLL.bite, z: ZW, r: rr, s: i === 1 ? -1 : 1, n: 6 })),
    { x: CLEAN.x0, y: YW, z: ZW, r: 0, s: 1 },
  ];
  function chainPoints(path) {
    const tans = [];
    for (let i = 0; i < path.length - 1; i++) tans.push(tangent(path[i], path[i + 1]));
    put(tans[0][0].x, tans[0][0].y, path[0].z, 0);
    for (let i = 1; i < path.length - 1; i++) {
      const c = path[i];
      const [a0, d] = wrap(c, tans[i - 1][1], tans[i][0]);
      for (let j = 0; j <= c.n; j++) {
        const a = a0 + (d * j) / c.n;
        put(c.x + c.r * Math.cos(a), c.y + c.r * Math.sin(a), c.z, 0);
      }
    }
    const last = tans[tans.length - 1][1];
    put(last.x, last.y, path[path.length - 1].z, 0);
  }
  // a circle seen from above (z in y), wrapped from pin to pout and `extra` further, its height given per point
  function arcAbove(c, pin, pout, n, extra, yOf, s) {
    const [a0, d0] = wrap(c, pin, pout);
    const d = d0 + (c.s > 0 ? -extra : extra);
    for (let j = 0; j <= n; j++) {
      const a = a0 + (d * j) / n;
      put(c.x + c.r * Math.cos(a), yOf(j / n), c.y + c.r * Math.sin(a), s);
    }
  }
  // one block, seen from above: out of the die, round the capstan and once more, round the front of the dancer, on to the next
  const NH = 52;
  function blockPoints(i) {
    const xc = XC[i];
    const st = 2 + i;
    const a = { x: xc - DIE.back + DIE.L, y: ZW, r: 0, s: 1 };
    const c = { x: xc, y: ZC, r: CAP.R, s: 1 };
    const q = { x: xc + DAN.dx, y: DAN.z, r: PR * DAN.sc, s: 1 };
    const last = i === XC.length - 1;
    const e = last ? GUIDE : { x: XC[i + 1] - DIE.back, y: ZW, r: 0, s: 1 };
    const [, cin] = tangent(a, c);
    const [cout, qin] = tangent(c, q);
    const [qout, ein] = tangent(q, e);
    put(a.x, YW, ZW, st);
    arcAbove(c, cin, cout, NH, Math.PI * 2 * CAP.turns, (u) => YW + CAP.rise * u, st);
    arcAbove(q, qin, qout, 10, 0, () => YD, st);
    if (!last) return put(ein.x, YW, ein.y, st);
    // round the guide and into the coiler
    const [gout, iin] = tangent(GUIDE, INTO);
    arcAbove(GUIDE, ein, gout, 8, 0, () => YW, st);
    put(iin.x, YW, iin.y, st);
  }
  const buildWire = (phi) => {
    take.x = PAY.x + PAY.take * Math.cos(phi);
    take.z = PAY.z + PAY.take * Math.sin(phi);
    run.k = 0;
    chainPoints(chain);
    put(CLEAN.x1, YW, ZW, 1); // clean, out of the box
    put(XC[0] - DIE.back, YW, ZW, 1);
    for (let i = 0; i < XC.length; i++) blockPoints(i);
    run.pts.length = run.st.length = run.k;
  };
  buildWire(0);
  const wireGeo = tubeGeometry(run.k, 8, true);
  const radii = new Float32Array(run.k);
  const shades = new Float32Array(run.k);
  run.st.forEach((s, i) => {
    radii[i] = STATE[s].r * WR;
    shades[i] = STATE[s].c;
  });
  const wire = new THREE.Mesh(wireGeo, M.run);
  wire.castShadow = true;
  scene.add(wire);

  /* ---------- The free end: off the coil on the floor, straight and level to the right ---------- */
  const tailGeo = tubeGeometry(2, 20);
  M.tail = std(0xbcc5ca, 0.28, 0.85, { map: wireTex });
  const tail = new THREE.Mesh(tailGeo, M.tail);
  tail.visible = false;
  scene.add(tail);
  geos.push(wireGeo, tailGeo);

  /* ---------- Camera ---------- */
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  const view = { dist: DIST, x0: 0, x1: 8.75, half: 3, w: 1, h: 1 };
  const setSize = (W, H) => {
    renderer.setSize(W, H, false);
    view.w = W;
    view.h = H;
    const aspect = W / H;
    camera.aspect = aspect;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    // wide screens see the line as framed; narrower ones stand back (up to a point) to keep the machines in view
    view.dist = Math.min(Math.max(DIST, 2.5 / (tanH * aspect)), 6.6);
    view.half = view.dist * tanH * aspect; // half the width seen at the machines' front plane
    // start with the whole rod coil in view, near the left edge
    view.x0 = Math.min(0, PAY.x - PAY.R - 0.15 + (view.dist - PAY.z - PAY.R) * tanH * aspect);
    // end with the coil on the floor in view, right of centre, so the free end has room to run off
    const halfAtCoil = (view.dist - CAGE.z) * tanH * aspect;
    view.x1 = Math.max(8.75, CAGE.x + FC.R - 0.72 * halfAtCoil);
    camera.updateProjectionMatrix();
  };

  let travel = 0;
  let loopShift = 0.15;
  const coilH = (vt) => FC.h0 + (FC.h1 - FC.h0) * Math.min(vt / HOLD, 1);
  const update = (vt, dt) => {
    const k = drive(vt);
    const done = Math.min(vt / HOLD, 1);
    // the camera trucks along the line
    const along = trackAt(vt) / TRACK[TRACK.length - 1];
    camera.position.set(view.x0 + (view.x1 - view.x0) * along, EYE, view.dist);
    camera.lookAt(camera.position.x, EYE, 0);
    camera.updateMatrixWorld();
    // the wire runs: pulleys and capstans turn, the rod comes off its coil, the loops travel, the coil grows
    travel += SPEED * k * dt;
    wireTex.offset.x = -travel / PERIOD;
    setRollers(travel / PR);
    for (const d of drums) d.rotation.y = travel / CAP.R;
    drumSpin.rotation.x = -travel / 0.335;
    const ph = PAY.h0 + (PAY.h1 - PAY.h0) * done;
    payCoil.set(ph);
    take.y = PAY.base + ph;
    buildWire(0.6 + travel / PAY.take);
    writeTube(wireGeo, run.pts, WR, radii, shades);
    const h = coilH(vt);
    floorCoil.set(h);
    floorCoilTex.repeat.y = h / 0.024 / 40; // a turn every 24 mm, however high it is
    loopShift += 0.42 * k * dt;
    placeLoops(loopShift, 0.04 + h + WR);
  };

  // the point where the free end leaves: on top of the floor coil, right of centre
  const tailStart = () => coiler.localToWorld(V(CAGE_L + 0.12, 0.04 + coilH(HOLD) + WR, 0.3));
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
    [wireTex, capTex, drumTex, rodTex, floorCoilTex, faceTex, rodFaceTex].forEach((t) => t.dispose());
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
