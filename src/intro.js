import { gsap } from "gsap";

/*
  Opening sequence, in 3D: a galvanised wire runs in from the left and winds
  along a steel core, turn by turn, like a solenoid seen from the side. Its
  free end then runs off to the right and pulls the page in from the right.

  three.js is loaded only when the sequence plays. Returns a promise that
  resolves when the page is far enough in for the hero animation to start.
*/

const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End"]);

/* ---------- Coil dimensions (world units) ---------- */
const CORE_R = 1; // steel core radius
const CORE_LEN = 6.6;
const WIRE_R = 0.085; // galvanised wire radius
const TURNS = 13;
const COIL_R = CORE_R + WIRE_R; // the wire sits on the core
const HELIX_X0 = -CORE_LEN / 2 + 0.35;
const HELIX_X1 = CORE_LEN / 2 - 0.35;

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

function play(THREE, RoomEnvironment, intro, end, release) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const canvas = intro.querySelector("canvas");

  /* ---------- Renderer, camera, light ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(-2.5, 7, 4);
  key.castShadow = true; // turns of wire shade the core, which is what reads as depth
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -5;
  key.shadow.camera.right = key.shadow.camera.top = 5;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd0ff, 0.8);
  rim.position.set(4, -2, -4);
  scene.add(rim);

  // Fit the coil to the screen: wider screens see more of the wire's run
  const aspect = W / H;
  const fov = 28;
  const visibleW = aspect >= 1 ? 13 : 8.4;
  const dist = visibleW / 2 / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 200);
  const target = new THREE.Vector3(0, 0, 0);
  // the camera circles slowly round the coil, so its depth reads; the coil stays centred
  const cam = { az: -0.32, y: 3.2 };
  const placeCamera = () => {
    camera.position.set(Math.sin(cam.az) * dist, cam.y, Math.cos(cam.az) * dist);
    camera.lookAt(target);
  };
  placeCamera();

  /* ---------- Steel core: extends out from its centre at the start ---------- */
  const coreGroup = new THREE.Group();
  scene.add(coreGroup);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x2a333a, metalness: 0.8, roughness: 0.5 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(CORE_R, CORE_R, CORE_LEN, 96, 1), coreMat);
  core.rotation.z = Math.PI / 2;
  core.receiveShadow = true;
  coreGroup.add(core);
  // a thin bright edge on each end face, so the cylinder's ends read
  const ringGeo = new THREE.TorusGeometry(CORE_R, 0.02, 12, 96);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x9aa6ae, metalness: 1, roughness: 0.3 });
  [-1, 1].forEach((side) => {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = (side * CORE_LEN) / 2;
    coreGroup.add(ring);
  });

  /* ---------- The wire's path: lead in, helix along the core, lead out ---------- */
  const halfW = visibleW / 2 + 4; // start and end beyond the screen edges
  const pts = [];
  for (let x = -halfW * 2.2; x < HELIX_X0 - 0.5; x += 0.6) pts.push(new THREE.Vector3(x, COIL_R, 0));
  const helixSteps = TURNS * 40;
  for (let i = 0; i <= helixSteps; i++) {
    const t = i / helixSteps;
    const a = t * TURNS * Math.PI * 2;
    // from the top of the core, turning towards the viewer
    pts.push(new THREE.Vector3(HELIX_X0 + (HELIX_X1 - HELIX_X0) * t, COIL_R * Math.cos(a), COIL_R * Math.sin(a)));
  }
  for (let x = HELIX_X1 + 0.5; x <= halfW * 2.2; x += 0.6) pts.push(new THREE.Vector3(x, COIL_R, 0));

  // where the helix starts and ends, as fractions of the path's length
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = cum[cum.length - 1];
  const leadInCount = pts.findIndex((p) => p.x >= HELIX_X0 - 0.01);
  const uHelixStart = cum[leadInCount] / total;
  const uHelixEnd = cum[leadInCount + helixSteps] / total;

  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const tubular = 2400;
  const radial = 14;
  const wireGeo = new THREE.TubeGeometry(curve, tubular, WIRE_R, radial, false);
  const wireMat = new THREE.MeshStandardMaterial({ color: 0xaeb9c0, metalness: 1, roughness: 0.24 });
  const wire = new THREE.Mesh(wireGeo, wireMat);
  wire.castShadow = true;
  scene.add(wire);
  // rounded tip, so the growing end reads as solid wire
  const tip = new THREE.Mesh(new THREE.SphereGeometry(WIRE_R, 20, 12), wireMat);
  scene.add(tip);

  /* ---------- Frame ---------- */
  const s = { u: 0, grow: 0.001 };
  const render = () => {
    const segs = Math.floor(s.u * tubular);
    wireGeo.setDrawRange(0, segs * radial * 6);
    tip.visible = s.u > 0.001 && s.u < 0.999;
    if (tip.visible) tip.position.copy(curve.getPointAt(s.u));
    coreGroup.scale.x = s.grow;
    placeCamera();
    renderer.render(scene, camera);
  };
  render();

  // Wordmark below the coil
  const mark = intro.querySelector(".intro-mark");
  const below = new THREE.Vector3(0, -CORE_R - 0.5, 0).project(camera);
  mark.style.top = `${((1 - below.y) / 2) * H + 28}px`;

  const cleanup = () => {
    removeListeners();
    wireGeo.dispose();
    renderer.dispose();
    pmrem.dispose();
    end();
  };

  /* ---------- Motion ---------- */
  const tl = gsap.timeline({ onUpdate: render, onComplete: cleanup, defaults: { ease: "none" } });
  tl.to(s, { grow: 1, duration: 0.9, ease: "power3.out" }, 0)
    .to(cam, { az: 0.22, y: 2.3, duration: 4.6, ease: "sine.inOut" }, 0)
    // the wire runs in, gathering speed
    .to(s, { u: uHelixStart, duration: 0.65, ease: "power2.in" }, 0.25)
    // and winds along the core, turn by turn
    .to(s, { u: uHelixEnd, duration: 2.3, ease: "power1.inOut" }, 0.9)
    .from(".intro-mark", { opacity: 0, y: 10, duration: 0.8, ease: "power2.out" }, 2.6)
    // the free end runs off to the right
    .to(s, { u: 1, duration: 0.5, ease: "power2.in" }, 3.2)
    .addLabel("pull", 3.75)
    // and pulls the page in from the right
    .to(intro, { x: -W, duration: 1.35, ease: "power3.inOut" }, "pull")
    .fromTo(".panel-hero", { x: W }, { x: 0, duration: 1.35, ease: "power3.inOut", immediateRender: false }, "pull")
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
