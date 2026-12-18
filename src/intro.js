import { gsap } from "gsap";

/*
  Opening sequence, in 3D: a galvanised wire runs in from the left onto a
  spinning reel and builds a real coil: tightly packed turns, laid layer over
  layer as the wire traverses back and forth. The free end then runs off to
  the right and pulls the page in from the right.

  three.js is loaded only when the sequence plays. Returns a promise that
  resolves when the page is far enough in for the hero animation to start.
*/

const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End"]);

/* ---------- Reel and coil (world units; the reel's axis is local z) ---------- */
const MANDREL_R = 0.95; // the coil's inner radius
const WIDTH = 2.5; // coil width along the axis
const WR = 0.046; // wire radius
const D = WR * 2;
const LAYER_P = D * 0.866; // hexagonal packing: each layer sits in the grooves of the one below
const LAYERS = 10;
const N0 = Math.floor(WIDTH / D); // turns in an even layer; odd layers have one fewer
const FLANGE_R = 2.05;
const OUTER_R = MANDREL_R + WR + (LAYERS - 1) * LAYER_P;

export function runIntro() {
  const root = document.documentElement;
  const intro = document.querySelector(".intro");
  if (!root.classList.contains("has-intro") || !intro) {
    intro?.remove();
    return Promise.resolve();
  }

  history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  let release;
  const ready = new Promise((r) => (release = r));

  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    root.classList.remove("has-intro");
    gsap.set(".panel-hero", { clearProps: "transform" });
    intro.remove();
    release();
    window.dispatchEvent(new Event("intro:done"));
  };

  // On a slow connection, don't hold the page behind a dark screen: open it straight away
  const giveUp = setTimeout(end, 2500);
  Promise.all([import("three"), import("three/examples/jsm/environments/RoomEnvironment.js")])
    .then(([THREE, { RoomEnvironment }]) => {
      if (ended) return;
      clearTimeout(giveUp);
      play(THREE, RoomEnvironment, intro, end, release);
    })
    .catch(end); // no WebGL or the module failed: go straight to the page

  return ready;
}

/* Drawn galvanised wire: fine marks along its length and soft zinc spangle,
   so the coil visibly turns as it spins. */
function wireTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 32;
  const g = c.getContext("2d");
  g.fillStyle = "#cfd5d9";
  g.fillRect(0, 0, 512, 32);
  for (let y = 0; y < 32; y++) {
    const v = 185 + Math.random() * 50;
    g.globalAlpha = 0.45;
    g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
    g.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 30; i++) {
    const v = Math.random() < 0.5 ? 240 : 150;
    g.globalAlpha = 0.03 + Math.random() * 0.05;
    g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    g.fillRect(Math.random() * 512, 0, 8 + Math.random() * 42, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function play(THREE, RoomEnvironment, intro, end, release) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const small = Math.min(W, H) < 700;
  const canvas = intro.querySelector("canvas");

  /* ---------- Renderer, scene, light ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 0);
  key.position.set(-6, 8.5, 5);
  key.castShadow = true; // turns shade each other and the floor: that is what makes it read as solid
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 25 });
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xb4c6ff, 0); // cool back light along the coil's edge
  rim.position.set(6, 3, -7);
  scene.add(rim);
  const lights = { k: 0 };
  const setLights = () => {
    key.intensity = 2.2 * lights.k;
    rim.intensity = 1.6 * lights.k;
    scene.environmentIntensity = 0.85 * lights.k;
  };
  setLights();

  /* ---------- Camera: frames the reel, circles it slowly ---------- */
  const aspect = W / H;
  const fov = 30;
  const visibleW = aspect >= 1 ? 11.5 : 6.6;
  const fitDist = visibleW / 2 / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 200);
  const target = new THREE.Vector3(0, -0.15, 0);
  const cam = { az: -0.42, el: 0.34, dist: fitDist * 1.25 };
  const placeCamera = () => {
    const c = Math.cos(cam.el);
    camera.position.set(Math.sin(cam.az) * c * cam.dist, Math.sin(cam.el) * cam.dist, Math.cos(cam.az) * c * cam.dist);
    camera.lookAt(target);
  };
  placeCamera();

  /* ---------- Reel ---------- */
  const frame = new THREE.Group(); // the reel's orientation: its face, where the layers show, turned towards the viewer
  frame.rotation.y = -0.56;
  scene.add(frame);
  const spinner = new THREE.Group(); // everything that turns
  frame.add(spinner);

  const steel = new THREE.MeshStandardMaterial({ color: 0x3a454d, metalness: 0.9, roughness: 0.34 });
  const painted = new THREE.MeshStandardMaterial({ color: 0x252e35, metalness: 0.55, roughness: 0.5 });
  const shadowed = (m) => ((m.castShadow = true), (m.receiveShadow = true), m);

  const mandrel = new THREE.CylinderGeometry(MANDREL_R, MANDREL_R, WIDTH + 0.12, 72, 1);
  mandrel.rotateX(Math.PI / 2);
  spinner.add(shadowed(new THREE.Mesh(mandrel, steel)));

  // back flange, bevelled
  const flangeShape = new THREE.Shape();
  flangeShape.absarc(0, 0, FLANGE_R, 0, Math.PI * 2, false);
  const bore = new THREE.Path();
  bore.absarc(0, 0, 0.2, 0, Math.PI * 2, true);
  flangeShape.holes.push(bore);
  const flangeGeo = new THREE.ExtrudeGeometry(flangeShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 96 });
  const flange = shadowed(new THREE.Mesh(flangeGeo, painted));
  flange.position.z = -WIDTH / 2 - 0.16;
  spinner.add(flange);

  // front end cap: a spoked hub inside the core, with its axle; it shows the reel turning
  const endZ = WIDTH / 2 + 0.07;
  const endShape = new THREE.Shape();
  endShape.absarc(0, 0, MANDREL_R - 0.02, 0, Math.PI * 2, false);
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2 + 0.2;
    const a1 = a0 + Math.PI * 2 / 5 - 0.42;
    const win = new THREE.Path();
    win.absarc(0, 0, MANDREL_R - 0.14, a0, a1, false);
    win.absarc(0, 0, 0.4, a1, a0, true);
    win.closePath();
    endShape.holes.push(win);
  }
  const endGeo = new THREE.ExtrudeGeometry(endShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 64 });
  const endCap = shadowed(new THREE.Mesh(endGeo, painted));
  endCap.position.z = endZ;
  spinner.add(endCap);
  const axleGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.55, 32);
  axleGeo.rotateX(Math.PI / 2);
  const axle = shadowed(new THREE.Mesh(axleGeo, steel));
  axle.position.z = endZ + 0.22;
  spinner.add(axle);
  const boltGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.06, 16);
  boltGeo.rotateX(Math.PI / 2);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.2 - 0.21;
    const bolt = new THREE.Mesh(boltGeo, steel);
    bolt.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, endZ + 0.1);
    spinner.add(bolt);
  }

  /* ---------- The coil: one ring per turn, laid in winding order ---------- */
  const wireMat = new THREE.MeshStandardMaterial({ color: 0xc4ccd1, metalness: 1, roughness: 0.24, map: wireTexture(THREE) });
  const order = []; // every turn, in the order the wire lays it: { layer, z, r }
  const layers = [];
  const m4 = new THREE.Matrix4();
  const roll = new THREE.Matrix4();
  for (let k = 0; k < LAYERS; k++) {
    const r = MANDREL_R + WR + k * LAYER_P;
    const odd = k % 2 === 1;
    const n = odd ? N0 - 1 : N0;
    const geo = new THREE.TorusGeometry(r, WR, small ? 6 : 8, small ? 64 : 88);
    const mesh = shadowed(new THREE.InstancedMesh(geo, wireMat, n));
    for (let i = 0; i < n; i++) {
      // the first layer starts at the front, where the first slow wraps can be seen; the traverse reverses each layer
      const slot = odd ? i : n - 1 - i;
      const z = -WIDTH / 2 + WR + (odd ? WR : 0) + slot * D;
      // each turn gets its own roll, so the zinc spangle doesn't line up into bands
      mesh.setMatrixAt(i, m4.makeTranslation(0, 0, z).multiply(roll.makeRotationZ(Math.random() * Math.PI * 2)));
      order.push({ layer: k, z, r });
    }
    mesh.count = 0;
    layers.push({ mesh, start: order.length - n, n });
    spinner.add(mesh);
  }

  /* ---------- The running wire: feed from the left, tail to the right ---------- */
  const strandGeo = new THREE.CylinderGeometry(WR, WR, 1, small ? 10 : 14, 1, true);
  const capGeo = new THREE.SphereGeometry(WR, 16, 10);
  const makeStrand = () => {
    const body = shadowed(new THREE.Mesh(strandGeo, wireMat));
    const cap = new THREE.Mesh(capGeo, wireMat);
    frame.add(body, cap);
    return { body, cap };
  };
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const span = (strand, a, b, showCap = true) => {
    const len = a.distanceTo(b);
    strand.body.visible = len > 0.001;
    strand.cap.visible = showCap && strand.body.visible;
    if (!strand.body.visible) return;
    dir.subVectors(b, a).normalize();
    strand.body.position.addVectors(a, b).multiplyScalar(0.5);
    strand.body.quaternion.setFromUnitVectors(up, dir);
    strand.body.scale.set(1, len, 1);
    strand.cap.position.copy(b);
  };
  const feed = makeStrand();
  const tail = makeStrand();
  const source = new THREE.Vector3(-18, OUTER_R + 0.35, 0.2); // a guide roller far off to the left
  const contact = (t) => {
    const o = order[Math.min(t, order.length - 1)];
    return new THREE.Vector3(0, o.r, o.z); // the top of the turn being laid
  };

  // the tail leaves towards the right of the screen, wherever the reel faces
  scene.updateMatrixWorld(true);
  const last = contact(order.length - 1);
  const lastWorld = frame.localToWorld(last.clone());
  const tailEnd = frame.worldToLocal(new THREE.Vector3(14, lastWorld.y + 0.6, lastWorld.z + 1.5));

  // a soft shadow on the floor grounds the reel
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -FLANGE_R - 0.3;
  floor.receiveShadow = true;
  scene.add(floor);

  /* ---------- Winding speed: a few slow, visible wraps, then the machine spins up ---------- */
  const N = order.length;
  const SLOW = 3; // turns laid slowly enough to see the wire go round
  const smooth = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  // speed through the run: ease in, a slow stretch, spin up, full speed, slow to a stop
  const slowShape = (u) => smooth(0, 0.05, u) * (1 - smooth(0.2, 0.45, u));
  const fastShape = (u) => smooth(0.2, 0.45, u) * (1 - smooth(0.8, 1, u));
  const STEPS = 1200;
  const A = [0];
  const B = [0];
  for (let i = 1; i <= STEPS; i++) {
    const u = (i - 0.5) / STEPS;
    A.push(A[i - 1] + slowShape(u) / STEPS);
    B.push(B[i - 1] + fastShape(u) / STEPS);
  }
  const iSlow = Math.round(0.22 * STEPS);
  const v1 = SLOW / (A[iSlow] + 1e-9);
  const vMax = (N - v1 * A[STEPS]) / B[STEPS];
  const turnsAt = (u) => {
    const x = Math.min(1, Math.max(0, u)) * STEPS;
    const i = Math.floor(x);
    const j = Math.min(STEPS, i + 1);
    const f = x - i;
    const at = (k) => v1 * A[k] + vMax * B[k];
    return Math.min(N, at(i) + (at(j) - at(i)) * f);
  };
  // the reel's turning follows the wire for the slow wraps, then is held to a pace the eye can follow
  const spinFor = (t) => (t < SLOW + 2 ? t : SLOW + 2 + (t - SLOW - 2) * 0.022);

  // the turn being laid, drawn as a growing arc from where the wire lands
  const lead = shadowed(new THREE.Mesh(new THREE.BufferGeometry(), wireMat));
  frame.add(lead);
  let leadKey = "";
  const drawLead = (t) => {
    const k = Math.floor(t);
    const frac = t - k;
    lead.visible = k < N && k < 12 && frac > 0.01; // at full speed it is a blur anyway
    if (!lead.visible) return;
    const o = order[k];
    const arc = frac * Math.PI * 2;
    const geoKey = `${k}:${arc.toFixed(3)}`;
    if (geoKey !== leadKey) {
      lead.geometry.dispose();
      lead.geometry = new THREE.TorusGeometry(o.r, WR, small ? 6 : 8, Math.max(6, Math.ceil(88 * frac)), arc);
      leadKey = geoKey;
    }
    lead.position.set(0, 0, o.z);
    lead.rotation.z = Math.PI / 2 - arc; // laid wire is carried round clockwise from the top
  };

  /* ---------- Frame ---------- */
  const s = { feed: 0, u: 0, extra: 0, reel: 0, out: 0, sweep: 0 };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const render = () => {
    const t = turnsAt(s.u);
    const done = Math.floor(t);
    layers.forEach((L) => (L.mesh.count = Math.max(0, Math.min(L.n, done - L.start))));
    drawLead(t);
    spinner.rotation.z = -(spinFor(t) + s.extra) * Math.PI * 2;
    key.position.x = -6 + 9 * s.sweep;

    // feed: runs in from the left, follows the traverse, then its end runs onto the coil
    const c = contact(done);
    if (s.reel >= 1) span(feed, c, c);
    else {
      a.lerpVectors(source, c, s.reel);
      b.lerpVectors(source, c, s.reel > 0 ? 1 : s.feed);
      span(feed, a, b, s.u === 0 && s.feed < 1);
    }
    // tail: the free end runs off to the right
    b.lerpVectors(last, tailEnd, s.out);
    span(tail, last, b, s.out > 0 && s.out < 1);

    setLights();
    placeCamera();
    renderer.render(scene, camera);
  };
  render();

  // Wordmark sits under the reel's shadow
  const mark = intro.querySelector(".intro-mark");
  const placeMark = () => {
    const box = new THREE.Box3().setFromObject(frame);
    let lowest = -1;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      lowest = Math.max(lowest, (1 - new THREE.Vector3(x, y, z).project(camera).y) / 2);
    }
    mark.style.top = `${Math.min(lowest * H + 10, H - 120)}px`;
  };

  const cleanup = () => {
    removeListeners();
    lead.geometry.dispose();
    renderer.dispose();
    pmrem.dispose();
    end();
  };

  /* ---------- Motion ---------- */
  const WIND = 3.1;
  const W0 = 0.62; // the wire reaches the reel as the lights come up
  const tl = gsap.timeline({ onUpdate: render, onComplete: cleanup, defaults: { ease: "none" } });
  tl.to(lights, { k: 1, duration: 0.9, ease: "power2.out" }, 0)
    // the camera eases round to the coil's face and moves in as it fills
    .to(cam, { dist: fitDist * 0.94, az: 0.06, el: 0.22, duration: W0 + WIND + 0.5, ease: "sine.inOut" }, 0)
    // the wire runs in from the left, gathering speed
    .to(s, { feed: 1, duration: 0.52, ease: "power2.in" }, 0.1)
    // a few slow wraps you can follow, then the machine spins up and lays the layers
    .to(s, { u: 1, duration: WIND }, W0)
    // the light travels across the zinc as the coil grows
    .to(s, { sweep: 1, duration: WIND + 0.4, ease: "sine.inOut" }, W0)
    // as the reel slows, the last of the feed runs onto the coil
    .to(s, { reel: 1, duration: 0.45, ease: "power2.inOut" }, W0 + WIND - 0.5)
    .call(placeMark, null, W0 + WIND - 0.45)
    .from(mark, { opacity: 0, y: 10, duration: 0.7, ease: "power2.out" }, W0 + WIND - 0.35)
    // a beat at rest; then the free end is drawn off to the right, the reel paying out
    .addLabel("draw", W0 + WIND + 0.3)
    .to(s, { out: 1, duration: 0.42, ease: "power2.in" }, "draw")
    .to(s, { extra: 0.25, duration: 0.42, ease: "power2.in" }, "draw")
    .addLabel("pull", "draw+=0.42")
    // and pulls the page in from the right
    .to(intro, { x: -W, duration: 1.3, ease: "power3.inOut" }, "pull")
    .fromTo(".panel-hero", { x: W }, { x: 0, duration: 1.3, ease: "power3.inOut", immediateRender: false }, "pull")
    .to(s, { extra: 1.3, duration: 1.3, ease: "power3.inOut" }, "pull")
    .call(release, null, "pull+=0.65");

  /* ---------- Skip: any scroll, key or tap fast-forwards ---------- */
  const skip = (e) => {
    if (e.type === "keydown" && !SCROLL_KEYS.has(e.key) && e.key !== "Enter" && e.key !== "Escape") return;
    if (e.cancelable && e.type !== "pointerdown") e.preventDefault();
    tl.timeScale(4);
  };
  const onResize = () => tl.progress(1);
  const opts = { passive: false };
  window.addEventListener("wheel", skip, opts);
  window.addEventListener("touchmove", skip, opts);
  window.addEventListener("keydown", skip);
  window.addEventListener("resize", onResize);
  intro.addEventListener("pointerdown", skip);
  function removeListeners() {
    window.removeEventListener("wheel", skip, opts);
    window.removeEventListener("touchmove", skip, opts);
    window.removeEventListener("keydown", skip);
    window.removeEventListener("resize", onResize);
  }
}
