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

  const end = () => {
    root.classList.remove("has-intro");
    gsap.set(".panel-hero", { clearProps: "transform" });
    intro.remove();
    release();
    window.dispatchEvent(new Event("intro:done"));
  };

  Promise.all([import("three"), import("three/examples/jsm/environments/RoomEnvironment.js")])
    .then(([THREE, { RoomEnvironment }]) => play(THREE, RoomEnvironment, intro, end, release))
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
  key.position.set(-3.5, 9, 5);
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
  const cam = { az: -0.22, el: 0.3, dist: fitDist * 1.22 };
  const placeCamera = () => {
    const c = Math.cos(cam.el);
    camera.position.set(Math.sin(cam.az) * c * cam.dist, Math.sin(cam.el) * cam.dist, Math.cos(cam.az) * c * cam.dist);
    camera.lookAt(target);
  };
  placeCamera();

  /* ---------- Reel ---------- */
  const frame = new THREE.Group(); // the reel's orientation: front face turned towards the left
  frame.rotation.y = -0.78;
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
      const slot = odd ? n - 1 - i : i; // the traverse runs back on odd layers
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

  /* ---------- Frame ---------- */
  const s = { feed: 0, wind: 0, spin: 0, reel: 0, out: 0 };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const render = () => {
    const turns = Math.floor(s.wind * order.length);
    layers.forEach((L) => (L.mesh.count = Math.max(0, Math.min(L.n, turns - L.start))));
    spinner.rotation.z = -s.spin * Math.PI * 2;

    // feed: runs in from the left, follows the traverse, then its end is reeled in
    const c = contact(turns);
    if (s.reel >= 1) span(feed, c, c);
    else {
      a.lerpVectors(source, c, s.reel);
      b.lerpVectors(source, c, s.reel > 0 ? 1 : s.feed);
      span(feed, a, b, s.wind === 0 && s.feed < 1);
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
    renderer.dispose();
    pmrem.dispose();
    end();
  };

  /* ---------- Motion ---------- */
  const tl = gsap.timeline({ onUpdate: render, onComplete: cleanup, defaults: { ease: "none" } });
  tl.to(lights, { k: 1, duration: 1.1, ease: "power2.out" }, 0)
    .to(cam, { dist: fitDist, duration: 1.8, ease: "power3.out" }, 0)
    .to(cam, { az: 0.16, el: 0.2, duration: 6, ease: "sine.inOut" }, 0)
    // the wire runs in from the left, gathering speed
    .to(s, { feed: 1, duration: 0.6, ease: "power2.in" }, 0.45)
    // and the reel takes it: layer over layer, the traverse running back and forth
    .to(s, { wind: 1, duration: 2.9, ease: "power1.inOut" }, 1.05)
    .to(s, { spin: 9, duration: 2.9, ease: "power1.inOut" }, 1.05)
    .call(placeMark, null, 3.1)
    .from(mark, { opacity: 0, y: 10, duration: 0.8, ease: "power2.out" }, 3.2)
    // the last of the feed runs onto the coil
    .to(s, { reel: 1, duration: 0.35, ease: "power2.in" }, 3.95)
    .to(s, { spin: 9.6, duration: 0.35, ease: "none" }, 3.95)
    // the free end runs off to the right
    .to(s, { out: 1, duration: 0.45, ease: "power2.in" }, 4.3)
    .addLabel("pull", 4.8)
    // and pulls the page in from the right; the reel turns as it pays out
    .to(intro, { x: -W, duration: 1.35, ease: "power3.inOut" }, "pull")
    .fromTo(".panel-hero", { x: W }, { x: 0, duration: 1.35, ease: "power3.inOut", immediateRender: false }, "pull")
    .to(s, { spin: 10.4, duration: 1.35, ease: "power3.inOut" }, "pull")
    .call(release, null, "pull+=0.7");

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
