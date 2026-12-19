import { gsap } from "gsap";

/*
  Opening sequence, in 3D: the production line, built after the reference
  film (src/intro-line.js). The camera trucks along it as the film's did:
  the wire is paid off the drum, tensioned over the guide rollers and the
  dancer, carried along the overhead line and wound onto the take-up reel.
  As the camera settles on the reel, the free end runs off to the right and
  pulls the page in from the right.

  three.js and the line are loaded only when the sequence plays. Returns a
  promise that resolves when the page is far enough in for the hero
  animation to start.
*/

const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End"]);

/* What the camera is passing, by the film's clock (seconds) */
const STAGES = [
  [0, "Paid off the supply drum"],
  [1.6, "Tensioned over the guide rollers"],
  [4.1, "Carried along the overhead line"],
  [6.5, "Wound onto the take-up reel"],
];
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

  const stage = intro.querySelector(".intro-stage");
  const stageN = stage.querySelector(".intro-stage-n span");
  const stageText = stage.querySelector(".intro-stage-text span");
  const skipBtn = intro.querySelector(".intro-skip");

  let line = null;
  let film = null; // the line's clock: FILM, RATE, HOLD
  let vt = 0; // the film's clock, in its own seconds
  let started = false;
  let finishing = false;
  let ended = false;
  let fast = false;
  let out = null;
  let shown = 0;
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
      // compile the shaders off the main thread where the browser can, then start
      return line.warm().then(() => {
        if (ended) return;
        clearTimeout(giveUp);
        start();
      });
    })
    .catch(end);

  /* ---------- The stage names, in step with the camera ---------- */
  const showStage = (i) => {
    shown = i;
    gsap
      .timeline()
      .to([stageN, stageText], { yPercent: -110, duration: 0.22, ease: "power2.in", stagger: 0.03 })
      .call(() => {
        stageN.textContent = i + 1;
        stageText.textContent = STAGES[i][1];
      })
      .fromTo([stageN, stageText], { yPercent: 110 }, { yPercent: 0, duration: 0.45, ease: "power3.out", stagger: 0.04 });
  };

  function start() {
    started = true;
    line.render();
    gsap.to(canvas, { autoAlpha: 1, duration: 0.45, ease: "power1.out" });
    gsap.to(stage, { autoAlpha: 1, duration: 0.5, ease: "power2.out", delay: 0.2 });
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
    if (finishing) return;
    let i = STAGES.length - 1;
    while (i > 0 && vt < STAGES[i][0]) i--;
    if (i !== shown) showStage(i);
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
      .to([stage, skipBtn], { autoAlpha: 0, duration: 0.3, ease: "power1.out" }, 0)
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
    else line?.setSize(window.innerWidth, window.innerHeight);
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
