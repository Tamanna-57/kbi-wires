import { gsap } from "gsap";

/*
  Opening sequence: a galvanised wire runs in from the left, winds onto a drum
  in the centre (the drum turns exactly as much as the wire wraps), then its
  free end runs off to the right and pulls the page in from the right.

  Returns a promise that resolves when the page is far enough in for the hero
  animation to start.
*/

const TAU = Math.PI * 2;
const NS = "http://www.w3.org/2000/svg";
const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End"]);

const toPath = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

export function runIntro() {
  const root = document.documentElement;
  const intro = document.querySelector(".intro");
  // Only the hero panel slides: moving an ancestor of the pinned track would skew its measurements
  const hero = document.querySelector(".panel-hero");
  if (!root.classList.contains("has-intro") || !intro) {
    intro?.remove();
    return Promise.resolve();
  }

  history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  /* ---------- Geometry, from the window size ---------- */
  const W = window.innerWidth;
  const H = window.innerHeight;
  const m = Math.min(W * 1.25, H);
  const cx = W / 2;
  const cy = H * 0.46;
  const turns = 8;
  const r0 = 0.075 * m; // drum core
  const pitch = 0.0115 * m; // one layer of wire
  const R = r0 + turns * pitch; // full coil
  const w = pitch * 0.8; // wire thickness: the gap between layers reads as the coil's grooves

  const svg = intro.querySelector("svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  // Feed: from off the left edge, in behind the coil, to the top of the core
  const feed = [[-w * 2, cy - r0], [cx, cy - r0]];
  const feedLen = cx + w * 2;

  // Coil: Archimedean spiral, clockwise from the core outwards, then off to the right
  const steps = 96 * turns;
  const coil = [];
  const cum = [0];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -Math.PI / 2 + TAU * turns * t;
    const r = r0 + pitch * turns * t;
    coil.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    if (i) {
      const [x0, y0] = coil[i - 1];
      const [x1, y1] = coil[i];
      cum.push(cum[i - 1] + Math.hypot(x1 - x0, y1 - y0));
    }
  }
  const spiralLen = cum[steps];
  coil.push([W + w * 2, cy - R]);
  const coilLen = spiralLen + (W + w * 2 - cx);

  // Drum angle (degrees) for a given length of wire wound on
  let cursor = 0;
  const angleAt = (s) => {
    if (s >= spiralLen) return turns * 360;
    while (cursor < steps && cum[cursor + 1] < s) cursor++;
    while (cursor > 0 && cum[cursor] > s) cursor--;
    const seg = cum[cursor + 1] - cum[cursor] || 1;
    return ((cursor + (s - cum[cursor]) / seg) / steps) * turns * 360;
  };

  /* ---------- Build the drawing ---------- */
  const el = (tag, attrs, parent) => {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    parent.appendChild(node);
    return node;
  };

  const sheen = svg.querySelector("#zinc-sheen");
  sheen.setAttribute("x1", cx - R);
  sheen.setAttribute("y1", cy - R);
  sheen.setAttribute("x2", cx + R);
  sheen.setAttribute("y2", cy + R);

  const spool = svg.querySelector(".spool");
  const drum = svg.querySelector(".drum");
  el("circle", { class: "drum-flange", cx, cy, r: R + pitch * 1.6 }, drum);
  el("circle", { class: "drum-core", cx, cy, r: r0 - pitch * 0.55 }, drum);
  el("circle", { class: "drum-bore", cx, cy, r: r0 * 0.26 }, drum);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI / 4;
    el("circle", { class: "drum-hole", cx: cx + Math.cos(a) * r0 * 0.6, cy: cy + Math.sin(a) * r0 * 0.6, r: r0 * 0.11 }, drum);
  }

  const wires = svg.querySelector(".wires");
  const strand = (pts, len) => {
    const d = toPath(pts);
    const base = el("path", { class: "wire-base", d, "stroke-width": w }, wires);
    const shine = el("path", { class: "wire-shine", d, "stroke-width": Math.max(1, w * 0.28) }, wires);
    [base, shine].forEach((p) => {
      p.style.strokeDasharray = `${len} ${len}`;
      p.style.strokeDashoffset = len;
    });
    return [base, shine];
  };
  const feedPaths = strand(feed, feedLen); // painted first, so it runs behind the coil
  const coilPaths = strand(coil, coilLen);

  const mark = intro.querySelector(".intro-mark");
  mark.style.top = `${cy + R + pitch * 1.6 + Math.max(28, m * 0.05)}px`;

  /* ---------- Motion ---------- */
  const s = { feed: 0, coil: 0, spin: 0 };
  const render = () => {
    feedPaths.forEach((p) => (p.style.strokeDashoffset = feedLen * (1 - s.feed)));
    coilPaths.forEach((p) => {
      p.style.strokeDashoffset = coilLen - s.coil;
      p.style.visibility = s.coil > 0 ? "visible" : "hidden"; // no stray round cap before the wire arrives
    });
    drum.setAttribute("transform", `rotate(${angleAt(Math.min(s.coil, spiralLen)) + s.spin} ${cx} ${cy})`);
  };
  render();

  let release;
  const ready = new Promise((r) => (release = r));

  const finish = () => {
    removeListeners();
    root.classList.remove("has-intro");
    gsap.set(hero, { clearProps: "transform" });
    intro.remove();
    release();
    window.dispatchEvent(new Event("intro:done"));
  };

  const tl = gsap.timeline({ onUpdate: render, onComplete: finish, defaults: { ease: "none" } });
  tl.from(spool, { opacity: 0, scale: 0.92, svgOrigin: `${cx} ${cy}`, duration: 0.7, ease: "power2.out" }, 0.05)
    // the wire runs in, gathering speed
    .to(s, { feed: 1, duration: 0.6, ease: "power2.in" }, 0.3)
    // and winds on: the drum turns with it, layer over layer
    .to(s, { coil: spiralLen, duration: 2.1, ease: "power1.out" }, 0.9)
    .from(mark, { opacity: 0, y: 10, duration: 0.8, ease: "power2.out" }, 2.4)
    // the free end runs off to the right
    .to(s, { coil: coilLen, duration: 0.45, ease: "power2.in" }, 3.0)
    .addLabel("pull", 3.55)
    // and pulls the page in from the right
    .to(intro, { x: -W, duration: 1.35, ease: "power3.inOut" }, "pull")
    .fromTo(hero, { x: W }, { x: 0, duration: 1.35, ease: "power3.inOut", immediateRender: false }, "pull")
    .to(s, { spin: 220, duration: 1.35, ease: "power3.inOut" }, "pull")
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

  return ready;
}
