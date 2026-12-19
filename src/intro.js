import { gsap } from "gsap";

/*
  Opening sequence, in 3D: the production line, built after the reference
  film (src/intro-line.js). The camera trucks along it as the film's did:
  the wire is paid off the drum, tensioned over the guide rollers and the
  dancer, carried along the overhead line and wound onto the take-up reel.
  Each stage is named in a small box on the machine itself, with a line down
  to it, and moves with the machine as the camera passes. As the camera
  settles on the reel, the free end runs off to the right and pulls the page
  in from the right.

  three.js and the line are loaded only when the sequence plays. Returns a
  promise that resolves when the page is far enough in for the hero
  animation to start.
*/

const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End"]);

/* The stages, in order along the line; where each name points is MARKS in src/intro-line.js */
// the names come from the page (.intro-stage-names, edited in /admin), with these as the fallback
const STAGE_DEFAULTS = [
  "Paid off the supply drum",
  "Tensioned over the guide rollers",
  "Carried along the overhead line",
  "Wound onto the take-up reel",
];
const STAGES = STAGE_DEFAULTS.map(
  (fallback, i) => document.querySelectorAll(".intro-stage-names li")[i]?.textContent.trim() || fallback,
);
const SHOW_MIN = 1.1; // seconds a name stays up before the next one takes over
const WAIT = 3000; // longest the line may take to load before the page opens without it
const FAST = 6; // how much faster it runs once skipped

export function runIntro() {
  const root = document.documentElement;
  const intro = document.querySelector(".intro");
  const canvas = intro?.querySelector(".intro-canvas");
  if (!root.classList.contains("has-intro") || !canvas) {
    root.classList.remove("has-intro");
    intro?.remove();
    return Promise.resolve();
  }

  history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  let release;
  const ready = new Promise((r) => (release = r));

  const layer = intro.querySelector(".intro-tags");
  const skipBtn = intro.querySelector(".intro-skip");

  let line = null;
  let film = null; // the line's clock: FILM, RATE, HOLD
  let vt = 0; // the film's clock, in its own seconds
  let started = false;
  let finishing = false;
  let ended = false;
  let fast = false;
  let out = null;
  let tags = [];
  let current = -1; // the stage whose name is up (or was last)
  let shownAt = 0;
  let frames = 0;
  let spent = 0;

  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(giveUp);
    gsap.ticker.remove(tick);
    removeListeners();
    root.classList.remove("has-intro");
    gsap.set(".panel-hero", { clearProps: "transform" });
    intro.remove();
    line?.dispose();
    line = null;
    release();
    window.dispatchEvent(new Event("intro:done"));
  };

  // On a slow connection, don't hold the page behind a blank screen: open it straight away
  const giveUp = setTimeout(end, WAIT);

  import("./intro-line.js")
    .then((mod) => {
      if (ended) return;
      try {
        line = mod.createLine(canvas, { small: Math.min(window.innerWidth, window.innerHeight) < 700 });
      } catch {
        end(); // no WebGL: go straight to the page
        return;
      }
      film = mod;
      makeTags(mod.MARKS);
      // compile the shaders off the main thread where the browser can, then start
      return line.warm().then(() => {
        if (ended) return;
        clearTimeout(giveUp);
        start();
      });
    })
    .catch(end);

  /* ---------- The stage names: a box on each machine, with a line down to it ---------- */
  function makeTags(marks) {
    tags = STAGES.map((text, i) => {
      const el = document.createElement("div");
      el.className = "intro-tag";
      el.innerHTML =
        `<span class="intro-tag-line"></span><span class="intro-tag-dot"></span>` +
        `<span class="intro-tag-box"><span class="intro-tag-n">${i + 1}</span><span class="intro-tag-text">${text}</span></span>`;
      layer.append(el);
      const [line, dot, box] = el.children;
      return { el, line, dot, box, mark: marks[i], w: 0, h: 0, p: { v: 0 }, tween: null };
    });
    measure();
  }
  function measure() {
    for (const t of tags) {
      t.w = t.box.offsetWidth;
      t.h = t.box.offsetHeight;
    }
  }
  const anchorOf = (t) => line.project(...t.mark.at);
  const popIn = (t) => {
    t.tween?.kill();
    t.w = t.box.offsetWidth; // measured as it comes up, once the type has loaded
    t.h = t.box.offsetHeight;
    t.el.style.visibility = "visible";
    t.tween = gsap.to(t.p, { v: 1, duration: 0.75, ease: "power2.out" });
  };
  const popOut = (t) => {
    t.tween?.kill();
    t.tween = gsap.to(t.p, {
      v: 0,
      duration: 0.35,
      ease: "power2.in",
      onComplete: () => (t.el.style.visibility = "hidden"),
    });
  };
  // move the names with their machines; the line draws up from the spot, then the box pops up on it
  function placeTags() {
    const W = window.innerWidth;
    const top = W <= 600 ? 72 : 16; // clear of the skip button on phones
    for (const t of tags) {
      const p = t.p.v;
      if (p <= 0) continue;
      const [ax, ay] = anchorOf(t);
      const [, by0] = line.project(t.mark.at[0], t.mark.at[1] + t.mark.up, t.mark.at[2]);
      const by = Math.min(Math.max(by0, top + t.h), ay - 14); // the box's bottom edge
      const len = ay - by;
      const bx = Math.min(Math.max(ax - t.w / 2, 12), W - 12 - t.w);
      const lp = Math.min(p / 0.45, 1);
      const bp = Math.max(Math.min((p - 0.3) / 0.7, 1), 0);
      t.dot.style.transform = `translate3d(${ax}px, ${ay}px, 0) scale(${Math.min(p * 4, 1)})`;
      t.line.style.transform = `translate3d(${ax}px, ${ay - len * lp}px, 0) scaleY(${len * lp})`;
      t.box.style.opacity = bp;
      t.box.style.transform = `translate3d(${bx}px, ${by - t.h + (1 - bp) * 10}px, 0) scale(${0.92 + 0.08 * bp})`;
    }
  }
  // which name should be up: the furthest stage whose spot has come far enough in from the right
  function pickTag(time) {
    const W = window.innerWidth;
    let due = current;
    for (let i = current + 1; i < tags.length; i++) {
      const [ax] = anchorOf(tags[i]);
      if (ax <= W * tags[i].mark.enter && ax >= W * 0.06) due = i;
    }
    const cur = tags[current];
    const gone = cur && cur.p.v > 0 && anchorOf(cur)[0] < W * 0.04;
    if (due > current && (current < 0 || time - shownAt >= SHOW_MIN || gone)) {
      if (cur) popOut(cur);
      current = due;
      shownAt = time;
      popIn(tags[current]);
    } else if (gone && !cur.tween?.isActive?.() && cur.p.v === 1) {
      popOut(cur); // its machine is leaving the screen
    }
  }

  function start() {
    started = true;
    line.render();
    gsap.to(canvas, { autoAlpha: 1, duration: 0.45, ease: "power1.out" });
    gsap.ticker.add(tick);
  }

  function tick(time, deltaTime) {
    if (!line) return;
    // a device that can't keep up (under ~11 frames a second) gets the short version, not a slideshow
    frames++;
    if (frames > 2 && frames <= 14) spent += deltaTime;
    if (frames === 14 && spent / 12 > 90) skipAhead();
    // the clock follows real time even when frames are slow (gsap already smooths over long gaps)
    const dt = (Math.min(deltaTime, 250) / 1000) * (fast ? FAST : 1);
    vt = Math.min(vt + dt * film.RATE, film.FILM);
    line.update(vt, dt);
    line.render();
    if (!fast && !finishing && vt > 0.4) pickTag(time);
    placeTags();
    if (finishing) return;
    if (vt >= film.HOLD) finish();
  }

  /* ---------- The end: the free end runs off to the right and pulls the page in ---------- */
  function finish() {
    if (finishing || ended) return;
    finishing = true;
    const W = window.innerWidth;
    const tail = { p: 0 };
    out = gsap.timeline({ onComplete: end, defaults: { ease: "power3.inOut" } });
    out
      .to([layer, skipBtn], { autoAlpha: 0, duration: 0.3, ease: "power1.out" }, 0)
      .to(tail, { p: 1, duration: 0.35, ease: "power2.in", onUpdate: () => line?.showTail(tail.p) }, 0.05)
      .addLabel("pull")
      .to(intro, { x: -W, duration: 0.8 }, "pull")
      .fromTo(".panel-hero", { x: W }, { x: 0, duration: 0.8, immediateRender: false }, "pull")
      .call(release, null, "pull+=0.4");
    if (fast) out.timeScale(3);
  }

  /* ---------- Skip: any scroll, key or tap fast-forwards ---------- */
  function skipAhead() {
    fast = true;
    gsap.to(layer, { autoAlpha: 0, duration: 0.2, ease: "power1.out" }); // no names flashing past
    out?.timeScale(3);
  }
  const skip = (e) => {
    if (e.type === "keydown" && !SCROLL_KEYS.has(e.key) && e.key !== "Enter" && e.key !== "Escape") return;
    if (e.cancelable && e.type !== "pointerdown") e.preventDefault();
    if (fast) return;
    if (started) skipAhead();
    else end(); // the line hasn't loaded yet: just open the page
  };
  const onResize = () => {
    if (out) out.progress(1);
    else if (line) {
      line.setSize(window.innerWidth, window.innerHeight);
      measure();
    }
  };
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
