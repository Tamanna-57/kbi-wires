import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/*
  Studio renders of KBI's products and of each stage of the process.
  One scene per URL: ?scene=tape&w=1600&h=1200. Sets window.__done when drawn.
*/

const q = new URLSearchParams(location.search);
const SCENE = q.get("scene") || "tape";
const W = Number(q.get("w")) || 1600;
const H = Number(q.get("h")) || 1200;

/* ---------- Deterministic randomness, so renders repeat exactly ---------- */
let seed = 1234567;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const jitter = (a) => (rand() * 2 - 1) * a;

/* ---------- Renderer and studio ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);

// A photo studio for metal: a graded sweep with softboxes, which is what polished steel reflects
function studioEnvironment(dark) {
  const env = new THREE.Scene();
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, dark ? "#3a4450" : "#f7f7f7");
  grad.addColorStop(0.5, dark ? "#151b20" : "#b9bcbe");
  grad.addColorStop(1, dark ? "#0b0f12" : "#8d9193");
  g.fillStyle = grad;
  g.fillRect(0, 0, 16, 256);
  const sweep = new THREE.CanvasTexture(c);
  sweep.colorSpace = THREE.SRGBColorSpace;
  env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ map: sweep, side: THREE.BackSide })));
  const box = (w, h, pos, intensity) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  box(10, 6, [-8, 12, 6], dark ? 5 : 6); // big top-left softbox
  box(2.2, 14, [13, 4, 3], dark ? 3 : 4); // tall strip, right
  box(2.2, 14, [-12, 3, -8], dark ? 2.5 : 3); // tall strip, back left
  box(14, 2, [0, 6, -14], dark ? 2 : 2.5); // rim strip behind
  return pmrem.fromScene(env, 0.02).texture;
}

// Soft dark pool under an object, where it meets the floor
function contactShadow(radius, opacity, x = 0, z = 0, sx = 1, sz = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.55)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2 * sx, radius * 2 * sz), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.002, z);
  scene.add(m);
  return m;
}
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);

function backdrop(inner, outer) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(512, 420, 40, 512, 512, 760);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function studio(dark) {
  scene.background = dark ? backdrop("#2e3a44", "#161d22") : backdrop("#f1f3f2", "#d9dedd");
  renderer.toneMappingExposure = dark ? 1.3 : 0.95;
  scene.environment = studioEnvironment(dark);
  scene.environmentIntensity = dark ? 0.75 : 1.0;

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: dark ? 0.45 : 0.16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const key = new THREE.DirectionalLight(0xffffff, dark ? 2.2 : 1.3);
  key.position.set(-4, 8, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 30 });
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.01;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xe4ecff, dark ? 0.35 : 0.55);
  fill.position.set(6, 3, 5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xbcd0ff, dark ? 2.2 : 0.9);
  rim.position.set(3, 4, -7);
  scene.add(rim);
}

/* ---------- Materials ---------- */
function streaks({ base = "#cfd5d9", lo = 175, hi = 235, spangle = 0.06, w = 512, h = 32 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const v = lo + rand() * (hi - lo);
    g.globalAlpha = 0.45;
    g.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    g.fillRect(0, y, w, 1);
  }
  for (let i = 0; i < 30; i++) {
    const v = rand() < 0.5 ? 240 : 140;
    g.globalAlpha = spangle * (0.5 + rand());
    g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    g.fillRect(rand() * w, 0, 8 + rand() * 40, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const M = {
  zinc: () => new THREE.MeshStandardMaterial({ color: 0xdfe4e7, metalness: 1, roughness: 0.22, map: streaks() }),
  zincBand: () => new THREE.MeshStandardMaterial({ color: 0xdfe4e7, metalness: 1, roughness: 0.2, map: streaks({ spangle: 0.02, lo: 205, hi: 240 }) }),
  drawn: () => new THREE.MeshStandardMaterial({ color: 0x8e9aa4, metalness: 1, roughness: 0.22, map: streaks({ base: "#b9c2c9", lo: 150, hi: 210, spangle: 0 }) }),
  black: () => new THREE.MeshStandardMaterial({ color: 0x3a4148, metalness: 0.55, roughness: 0.72, map: streaks({ base: "#6f777e", lo: 70, hi: 140, spangle: 0.25 }) }),
  paint: (color = 0x27313a) => new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.55 }),
  strap: () => new THREE.MeshStandardMaterial({ color: 0x59636a, metalness: 1, roughness: 0.35 }),
};

function woodTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#a07a52";
  g.fillRect(0, 0, 512, 64);
  for (let y = 0; y < 64; y++) {
    g.globalAlpha = 0.25;
    const v = 120 + rand() * 60;
    g.fillStyle = `rgb(${v},${v * 0.75},${v * 0.5})`;
    g.fillRect(0, y, 512, 1 + rand() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The flat face of a pad: one fine ring per wrap of tape
function wrapsTexture(innerFrac, wraps, light = true) {
  const S = 2048;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  g.fillStyle = light ? "#d8dde0" : "#4a5157";
  g.fillRect(0, 0, S, S);
  const r0 = (innerFrac * S) / 2;
  const r1 = S / 2;
  const step = (r1 - r0) / wraps;
  for (let i = 0; i < wraps; i++) {
    const r = r0 + (i + 0.5) * step;
    const v = light ? 190 + rand() * 60 : 60 + rand() * 50;
    g.strokeStyle = `rgb(${v},${v + 3},${v + 6})`;
    g.lineWidth = step * 0.82;
    g.beginPath();
    g.arc(S / 2, S / 2, r, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = light ? "rgba(60,68,74,0.55)" : "rgba(10,12,14,0.6)";
    g.lineWidth = Math.max(1, step * 0.16);
    g.beginPath();
    g.arc(S / 2, S / 2, r + step / 2, 0, Math.PI * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const shade = (o) => {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
};

/* ---------- Builders ---------- */

// A coil of round wire lying flat (axis vertical), packed layer on layer; bottom at y = 0
function wireCoil({ innerR, wr, height, layers, mat, loose = 0, tubular = 180 }) {
  const g = new THREE.Group();
  const d = wr * 2;
  const lp = d * 0.866;
  const n0 = Math.floor(height / d);
  const m4 = new THREE.Matrix4();
  const rot = new THREE.Matrix4();
  for (let k = 0; k < layers; k++) {
    const r = innerR + wr + k * lp;
    const odd = k % 2 === 1;
    const n = odd ? n0 - 1 : n0;
    const geo = new THREE.TorusGeometry(r, wr, 10, tubular);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      const y = wr + (odd ? wr : 0) + i * d;
      m4.makeTranslation(jitter(loose), y, jitter(loose)).multiply(rot.makeRotationY(rand() * Math.PI * 2));
      if (loose) m4.multiply(rot.makeRotationX(jitter(loose * 0.6)));
      mesh.setMatrixAt(i, m4);
    }
    g.add(mesh);
  }
  g.userData = { innerR, outerR: innerR + 2 * wr + (layers - 1) * lp, height: n0 * d };
  return shade(g);
}

// Steel straps through the eye of a coil
function straps(coil, count, mat, phase = Math.PI / 8) {
  const { innerR, outerR, height } = coil.userData;
  const g = new THREE.Group();
  const t = 0.007;
  const bw = 0.05;
  for (let j = 0; j < count; j++) {
    const s = new THREE.Group();
    s.rotation.y = (j / count) * Math.PI * 2 + phase;
    const span = outerR - innerR + 2 * t;
    const mid = (innerR + outerR) / 2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(span, t, bw), mat);
    top.position.set(mid, height + t / 2, 0);
    const bottom = top.clone();
    bottom.position.y = -t / 2 + 0.002;
    const inner = new THREE.Mesh(new THREE.BoxGeometry(t, height + 2 * t, bw), mat);
    inner.position.set(innerR - t / 2, height / 2, 0);
    const outer = inner.clone();
    outer.position.x = outerR + t / 2;
    s.add(top, bottom, inner, outer);
    g.add(s);
  }
  return shade(g);
}

// A pad (pancake coil) of flat tape or strip lying flat; bottom at y = 0
function pad({ innerR, outerR, h, mat, faceMat }) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(outerR, outerR, h, 200, 1, true), mat);
  outer.position.y = h / 2;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(innerR, innerR, h, 200, 1, true), mat.clone());
  inner.material.side = THREE.BackSide;
  inner.position.y = h / 2;
  const top = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 200, 1), faceMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = h;
  const bottom = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 200, 1), faceMat);
  bottom.rotation.x = Math.PI / 2;
  g.add(outer, inner, top, bottom);
  g.userData = { innerR, outerR, h };
  return shade(g);
}

function faceMaterial(innerR, outerR, wraps, light = true) {
  const tex = wrapsTexture(innerR / outerR, wraps, light);
  return new THREE.MeshStandardMaterial({
    color: light ? 0xf2f5f6 : 0x8a939a,
    metalness: light ? 0.85 : 1,
    roughness: light ? 0.34 : 0.6,
    map: tex,
    bumpMap: tex,
    bumpScale: 0.8,
  });
}

// A flat ribbon along a curve: the loose tail of a tape. up(t) gives the tape's width direction
function ribbon(points, width, mat, up) {
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  const N = 240;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = curve.getPointAt(t);
    const u = up(t).normalize().multiplyScalar(width / 2);
    pos.push(p.x - u.x, p.y - u.y, p.z - u.z, p.x + u.x, p.y + u.y, p.z + u.z);
    uv.push(t * 6, 0, t * 6, 1);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = mat.clone();
  m.side = THREE.DoubleSide;
  return shade(new THREE.Mesh(geo, m));
}

// A tube along a curve (a run of wire)
function wireAlong(points, wr, mat, segs = 400) {
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  return shade(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, wr, 12, false), mat));
}

function helixPoints({ r, pitch, turns, x0, axis = "x", steps = 60 }) {
  const pts = [];
  for (let i = 0; i <= turns * steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const along = x0 + (i / steps) * pitch;
    if (axis === "x") pts.push(new THREE.Vector3(along, r * Math.cos(a), r * Math.sin(a)));
    else pts.push(new THREE.Vector3(r * Math.cos(a), along, r * Math.sin(a)));
  }
  return pts;
}

function look(pos, target, fov = 30) {
  camera.fov = fov;
  camera.position.set(...pos);
  camera.lookAt(new THREE.Vector3(...target));
  camera.updateProjectionMatrix();
}

/* ---------- Scenes ---------- */
const scenes = {
  // Galvanised steel tape: a stack of pads, and one in front with its loose end out
  tape() {
    studio(false);
    const band = M.zincBand();
    const face = faceMaterial(0.6, 1, 170);
    // the stack, each pad turned a little
    for (let i = 0; i < 3; i++) {
      const p = pad({ innerR: 0.6, outerR: 1, h: 0.13, mat: band, faceMat: face });
      p.position.set(-0.85 + jitter(0.03), i * 0.132, -0.75 + jitter(0.03));
      p.rotation.y = rand() * 6;
      scene.add(p);
    }
    contactShadow(1.12, 0.3, -0.85, -0.75);
    const a = pad({ innerR: 0.6, outerR: 1, h: 0.13, mat: band, faceMat: face });
    a.position.set(0.75, 0, 0.55);
    scene.add(a);
    contactShadow(1.12, 0.3, 0.75, 0.55);
    // the loose end leaves the outer wrap and settles flat on the floor
    const a0 = 0.15;
    const R = 1;
    const P = (ang, r, y) => new THREE.Vector3(0.75 + r * Math.cos(ang), y, 0.55 + r * Math.sin(ang));
    const pts = [P(a0, R + 0.002, 0.065), P(a0 + 0.22, R + 0.02, 0.065), P(a0 + 0.45, R + 0.12, 0.055), P(a0 + 0.62, R + 0.32, 0.03), P(a0 + 0.72, R + 0.58, 0.008), P(a0 + 0.76, R + 0.9, 0.004)];
    scene.add(
      ribbon(pts, 0.13, band, (t) => {
        const k = THREE.MathUtils.smoothstep(t, 0.2, 0.8);
        return new THREE.Vector3(0, 1 - k, 0).add(new THREE.Vector3(Math.cos(a0 + 0.7), 0, Math.sin(a0 + 0.7)).multiplyScalar(k));
      }),
    );
    look([3.0, 3.4, 5.9], [-0.05, 0.25, 0]);
  },

  // Galvanised wire coil, strapped, with a pad of flat strip lying beside it
  wire() {
    studio(false);
    const coil = wireCoil({ innerR: 0.55, wr: 0.019, height: 0.76, layers: 13, mat: M.zinc(), tubular: 200 });
    coil.position.set(0.25, 0.008, -0.2);
    coil.add(straps(coil, 4, M.strap()));
    scene.add(coil);
    contactShadow(coil.userData.outerR * 1.1, 0.38, 0.25, -0.2);
    for (let i = 0; i < 2; i++) {
      const s = pad({ innerR: 0.36, outerR: 0.66, h: 0.085, mat: M.zincBand(), faceMat: faceMaterial(0.36, 0.66, 80) });
      s.position.set(-0.95 + jitter(0.02), i * 0.087, 0.85 + jitter(0.02));
      s.rotation.y = rand() * 6;
      scene.add(s);
    }
    contactShadow(0.74, 0.3, -0.95, 0.85);
    look([2.7, 3.1, 5.0], [-0.25, 0.3, 0.2]);
  },

  // 1. Steel in: a loose coil of black hot-rolled rod, and a hot-rolled strip coil behind
  steel() {
    studio(true);
    const rodMat = M.black();
    const g = new THREE.Group();
    for (let i = 0; i < 15; i++) {
      const geo = new THREE.TorusGeometry(1.05 + jitter(0.03), 0.055, 10, 140);
      geo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(geo, rodMat);
      ring.position.set(jitter(0.09), 0.06 + i * 0.1, jitter(0.09));
      ring.rotation.set(jitter(0.035), rand() * 6, jitter(0.035));
      g.add(ring);
    }
    g.position.set(0.45, 0, 0.5);
    scene.add(shade(g));
    const strip = pad({ innerR: 0.45, outerR: 1.15, h: 0.95, mat: M.black(), faceMat: faceMaterial(0.45, 1.15, 120, false) });
    strip.rotation.set(Math.PI / 2, 0, 0);
    strip.position.set(0, 1.15, 0);
    const stand = new THREE.Group();
    stand.add(strip);
    stand.rotation.y = 0.75;
    stand.position.set(-1.35, 0, -1.2);
    scene.add(stand);
    look([3.9, 3.9, 7.6], [-0.45, 0.95, 0], 32);
  },

  // 2. Drawing: the drawn wire is taken up on an "I" spooler. A flanged spool turns on its side between
  // two pintles; the wire comes straight down from the traverse sheave and is laid on in close wraps,
  // layer over layer. The top layer is part-way across, so the winding point shows as a small step.
  drawing() {
    studio(true);
    const frame = M.paint(0x2a343c);
    const steel = new THREE.MeshStandardMaterial({ color: 0xb4bcc2, metalness: 0.85, roughness: 0.36 });
    // freshly drawn wire is bright
    const drawn = new THREE.MeshStandardMaterial({ color: 0xe4eaee, metalness: 1, roughness: 0.2 });

    const LB = 1.36; // barrel length, flange to flange
    const RF = 1.0; // flange radius
    const TF = 0.07; // flange thickness
    const RP = 0.8; // radius of the wound package
    const yA = RF + 0.22; // height of the spool's axis
    const wr = 0.0115; // wire radius
    const pitch = wr * 2.04;

    const spool = new THREE.Group();
    spool.position.y = yA;
    scene.add(spool);

    // the flanges: flat discs with a rolled rim, axis along x
    const flangeGeo = new THREE.LatheGeometry(
      [
        [0.13, -TF / 2],
        [RF - 0.03, -TF / 2],
        [RF, -TF / 2 + 0.02],
        [RF + 0.006, 0],
        [RF, TF / 2 - 0.02],
        [RF - 0.03, TF / 2],
        [0.13, TF / 2],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      160,
    ).rotateZ(Math.PI / 2);
    [-1, 1].forEach((s) => {
      const f = new THREE.Mesh(flangeGeo, steel);
      f.position.x = s * (LB / 2 + TF / 2);
      spool.add(f);
      // a boss in the middle of each flange's outer face
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 64).rotateZ(Math.PI / 2), steel);
      boss.position.x = s * (LB / 2 + TF + 0.03);
      spool.add(boss);
    });

    // the package: a core, the full layer underneath, and the top layer wound as far as the winding point
    const x0 = -LB / 2 + wr * 1.1;
    const turnsTop = 39;
    const xw = x0 + turnsTop * pitch; // where the wire is being laid on now
    const aEnd = Math.PI * 1.5; // the back of the package, where the wire from above lands
    const helix = (r, xa, xb, a1, steps = 96) => {
      const turns = (xb - xa) / pitch;
      const n = Math.round(turns * steps);
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const a = a1 - (1 - k) * turns * Math.PI * 2;
        pts.push(new THREE.Vector3(xa + k * (xb - xa), r * Math.cos(a), r * Math.sin(a)));
      }
      return pts;
    };
    const rTop = RP - wr;
    const rUnder = rTop - wr * 1.75;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(rUnder - wr * 0.6, rUnder - wr * 0.6, LB, 160, 1, true).rotateZ(Math.PI / 2), M.paint(0x46525b));
    spool.add(core);
    const tube = (pts) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, wr, 8, false), drawn);
    spool.add(tube(helix(rUnder, xw - 3 * pitch + pitch / 2, LB / 2 - wr * 1.1, 0.4)));
    const top = helix(rTop, x0, xw, aEnd);
    spool.add(tube(top));
    shade(spool);

    // the pintles that hold the spool, in a housing either side; the drive side is the larger
    const housing = (s, w, h, d) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frame);
      body.position.y = h / 2 + 0.14;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04), M.paint(0x323d46));
      cap.position.y = h + 0.14 + 0.025;
      g.add(body, cap);
      g.position.x = s * (LB / 2 + TF + 0.06 + 0.12 + w / 2);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 48).rotateZ(Math.PI / 2), steel);
      pin.position.set(-s * (w / 2 + 0.1), yA, 0);
      g.add(pin);
      return shade(g);
    };
    scene.add(housing(-1, 0.3, yA + 0.22, 0.86), housing(1, 0.46, yA + 0.42, 1.0));

    // the bed under it all
    const bed = shade(new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 2.3), M.paint(0x222b32)));
    bed.position.set(0.12, 0.07, -0.28);
    scene.add(bed);

    // the traverse: a rail across the back on two posts, with the sheave on its carriage over the winding point
    const rs = 0.15; // sheave radius (to the bottom of its groove)
    const ys = yA + 1.7; // sheave centre
    const zs = -RP - rs; // so the wire leaves the sheave straight down to the back of the package
    const zr = zs - 0.28;
    const yr = ys + 0.42;
    const traverse = new THREE.Group();
    scene.add(traverse);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.1), frame);
    rail.position.set(0.12, yr, zr);
    traverse.add(rail);
    [-1.45, 1.69].forEach((x) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, yr + 0.05 - 0.14, 0.11), frame);
      post.position.set(x, 0.14 + (yr + 0.05 - 0.14) / 2, zr);
      traverse.add(post);
    });
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), M.paint(0x323d46));
    carriage.position.set(xw, yr, zr + 0.06);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.05), frame);
    arm.position.set(xw + 0.07, ys + 0.2, zr + 0.14);
    const armOut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, zs - zr - 0.14 + 0.03), frame);
    armOut.position.set(xw + 0.07, ys, (zr + 0.14 + zs) / 2);
    traverse.add(carriage, arm, armOut);
    const sheaveGeo = new THREE.LatheGeometry(
      [
        [0.03, -0.035],
        [rs + 0.035, -0.035],
        [rs + 0.035, -0.02],
        [rs, -0.006],
        [rs, 0.006],
        [rs + 0.035, 0.02],
        [rs + 0.035, 0.035],
        [0.03, 0.035],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      96,
    ).rotateZ(Math.PI / 2);
    const sheave = new THREE.Mesh(sheaveGeo, steel);
    sheave.position.set(xw, ys, zs);
    traverse.add(sheave);
    // it takes the light but throws no shadow: its shadow would only fall on the floor off the bed
    traverse.traverse((m) => m.isMesh && (m.receiveShadow = true));

    // the wire: in from the drawing machine, above and behind, round the sheave and straight down onto the package
    const rsw = rs + wr;
    const th = 0.95; // where the wire meets the sheave, measured up from its front
    const at = (t) => new THREE.Vector3(xw, ys + rsw * Math.sin(t), zs + rsw * Math.cos(t));
    const inDir = new THREE.Vector3(0, Math.cos(th), -Math.sin(th)); // back along the incoming wire
    const wire = [at(th).addScaledVector(inDir, 5), at(th).addScaledVector(inDir, 2.5)];
    for (let i = 0; i <= 16; i++) wire.push(at(th * (1 - i / 16)));
    const land = top[top.length - 1].clone().add(spool.position);
    for (let i = 1; i <= 12; i++) wire.push(new THREE.Vector3(xw, THREE.MathUtils.lerp(ys, land.y, i / 12), land.z));
    const feed = wireAlong(wire, wr, drawn, 1200);
    feed.castShadow = false; // its shadow would fall off the bed, like the traverse's
    scene.add(feed);

    contactShadow(1.6, 0.35, 0.1, 0, 1.15, 0.75);
    look([3.1, 3.4, 8.0], [0.12, 1.5, -0.3], 32);
  },

  // 3. Cleaning: strands run over a roller and down into a tank
  cleaning() {
    studio(true);
    const tank = new THREE.Group();
    const steel = M.paint(0x2b353d);
    const L = 3.2;
    const Wd = 1.6;
    const Hh = 0.7;
    const wallT = 0.06;
    const wall = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
      m.position.set(x, y, z);
      tank.add(m);
    };
    wall(L, Hh, wallT, 0, Hh / 2, -Wd / 2);
    wall(L, Hh, wallT, 0, Hh / 2, Wd / 2);
    wall(wallT, Hh, Wd, -L / 2, Hh / 2, 0);
    wall(wallT, Hh, Wd, L / 2, Hh / 2, 0);
    const liquid = new THREE.Mesh(new THREE.PlaneGeometry(L - wallT, Wd - wallT), new THREE.MeshStandardMaterial({ color: 0x14242a, metalness: 0.3, roughness: 0.06 }));
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = Hh - 0.12;
    tank.add(liquid);
    scene.add(shade(tank));
    const roller = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, Wd + 0.3, 48), M.drawn()));
    roller.rotation.x = Math.PI / 2;
    roller.position.set(-L / 2 - 0.45, Hh + 0.45, 0);
    scene.add(roller);
    const drawn = M.drawn();
    for (let i = 0; i < 6; i++) {
      const z = -0.6 + i * 0.24;
      const y0 = Hh + 0.45 + 0.12 + 0.022;
      scene.add(
        wireAlong(
          [new THREE.Vector3(-4.5, y0 + 0.4, z), new THREE.Vector3(-L / 2 - 0.45, y0, z), new THREE.Vector3(-L / 2 + 0.2, Hh - 0.12, z), new THREE.Vector3(-L / 2 + 0.6, Hh - 0.45, z)],
          0.022,
          drawn,
          300,
        ),
      );
    }
    look([3.0, 3.8, 6.6], [-0.7, 0.5, 0], 32);
  },

  // 4. Hot-dip galvanising: dark wire goes into the molten zinc; it comes out silver
  galvanising() {
    studio(true);
    const bath = new THREE.Group();
    const brick = M.paint(0x2c2a29);
    const L = 3.4;
    const Wd = 1.7;
    const Hh = 0.75;
    const t = 0.12;
    const wall = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brick);
      m.position.set(x, y, z);
      bath.add(m);
    };
    wall(L, Hh, t, 0, Hh / 2, -Wd / 2);
    wall(L, Hh, t, 0, Hh / 2, Wd / 2);
    wall(t, Hh, Wd, -L / 2, Hh / 2, 0);
    wall(t, Hh, Wd, L / 2, Hh / 2, 0);
    const zincBath = new THREE.Mesh(new THREE.PlaneGeometry(L - t, Wd - t), new THREE.MeshStandardMaterial({ color: 0xc7ced2, metalness: 1, roughness: 0.07 }));
    zincBath.rotation.x = -Math.PI / 2;
    zincBath.position.y = Hh - 0.08;
    bath.add(zincBath);
    scene.add(shade(bath));
    // the heat: a warm glow over the bath
    const heat = new THREE.PointLight(0xff9a4a, 6, 4, 1.6);
    heat.position.set(0, Hh + 0.35, 0);
    scene.add(heat);
    const raw = M.black();
    const zinc = M.zinc();
    const surf = Hh - 0.08;
    for (let i = 0; i < 6; i++) {
      const z = -0.6 + i * 0.24;
      scene.add(wireAlong([new THREE.Vector3(-4.5, surf + 1.1, z), new THREE.Vector3(-L / 2 + 0.25, surf + 0.25, z), new THREE.Vector3(-L / 2 + 0.7, surf - 0.3, z)], 0.024, raw, 240));
      scene.add(wireAlong([new THREE.Vector3(0.3, surf - 0.3, z), new THREE.Vector3(0.75, surf, z), new THREE.Vector3(1.6, surf + 0.95, z), new THREE.Vector3(2.4, surf + 2.4, z)], 0.024, zinc, 240));
    }
    look([2.9, 3.8, 6.8], [0.1, 0.8, 0], 32);
  },

  // 5. Testing: the wrap test, galvanised wire wound tightly on a mandrel
  testing() {
    studio(true);
    const rod = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3, 64), M.drawn()));
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 0.55, 0);
    scene.add(rod);
    const blockMat = M.paint(0x2a343c);
    [-1.55, 1.55].forEach((x) => {
      const b = shade(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.5), blockMat));
      b.position.set(x, 0.275, 0);
      scene.add(b);
    });
    const wr = 0.05;
    const pts = helixPoints({ r: 0.16 + wr, pitch: 0.104, turns: 8, x0: -0.42, axis: "x", steps: 64 }).map((p) => p.add(new THREE.Vector3(0, 0.55, 0)));
    const first = pts[0];
    const last = pts[pts.length - 1];
    const tails = [new THREE.Vector3(first.x - 0.2, first.y + 0.6, first.z - 0.35), new THREE.Vector3(first.x - 0.08, first.y + 0.25, first.z - 0.1), ...pts, new THREE.Vector3(last.x + 0.1, last.y - 0.2, last.z + 0.2), new THREE.Vector3(last.x + 0.45, 0.05, last.z + 0.9)];
    scene.add(wireAlong(tails, wr, M.zinc(), 1400));
    look([1.8, 2.0, 4.0], [0, 0.5, 0], 32);
  },

  // 6. Coiling and dispatch: strapped coils on a pallet
  dispatch() {
    studio(true);
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.85, metalness: 0, map: woodTexture() });
    const pallet = new THREE.Group();
    for (const z of [-0.95, 0, 0.95]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.16), wood);
      runner.position.set(0, 0.07, z);
      pallet.add(runner);
    }
    for (let i = 0; i < 9; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 2.2), wood);
      slat.position.set(-1.65 + i * 0.4125, 0.16, 0);
      pallet.add(slat);
    }
    scene.add(shade(pallet));
    const strapMat = M.strap();
    [[-0.85, 0], [0.85, 0]].forEach(([x, z], i) => {
      const coil = wireCoil({ innerR: 0.42, wr: 0.026, height: 0.62, layers: 9, mat: M.zinc(), tubular: 150 });
      coil.position.set(x, 0.18 + 0.014, z);
      coil.rotation.y = i * 0.6;
      coil.add(straps(coil, 4, strapMat));
      scene.add(coil);
    });
    const top = wireCoil({ innerR: 0.42, wr: 0.026, height: 0.62, layers: 9, mat: M.zinc(), tubular: 150 });
    top.position.set(-0.85, 0.18 + 0.014 + 0.62 + 0.03, 0);
    top.rotation.y = 0.3;
    top.add(straps(top, 4, strapMat));
    scene.add(top);
    look([4.0, 3.8, 7.0], [0, 0.65, 0], 32);
  },
};

(scenes[SCENE] || scenes.tape)();
renderer.render(scene, camera);
window.__done = true;
