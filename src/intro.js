import { gsap } from "gsap";

/*
  Opening sequence: a short film of the line. The wire is paid off a drum,
  runs over the guide rollers and is wound onto a take-up reel. The film is
  graded to the site's zinc, graphite and tempered blue and plays at 1.5x
  (tools/intro-video). As the camera settles on the reel, the free end runs
  off to the right and pulls the page in from the right.

  index.html picks the file (a smaller one on phones) and requests it only
  when the sequence will play. Returns a promise that resolves when the page
  is far enough in for the hero animation to start.
*/

const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End"]);

/* The film's frame, and the line the free end takes off the reel, in the film's own pixels */
const FILM = { w: 1280, h: 724 };
const TAIL = [
  [645, 311], // on top of the coil
  [705, 310, 748, 295, 800, 279], // off the top of the coil, up over the far flange
  [880, 254, 1010, 244, 1180, 240],
  [1250, 238, 1300, 237, 1360, 236], // and on past the frame's right edge
];
const WIRE_W = 6.2; // a touch heavier than the wound wire, so it reads at full screen

/* What the film shows, by its own clock (seconds) */
const STAGES = [
  [0, "Paid off the supply drum"],
  [1.25, "Held taut over the guide rollers"],
  [3.9, "Wound onto the take-up reel"],
];
const RUN_OFF = 0.2; // the free end starts to run this long before the film ends, as the camera settles
const WAIT = 3500; // longest the film may take to start before the page opens without it
const STALL = 1200; // if it stops to buffer for this long, the page is pulled in from where it is

export function runIntro() {
  const root = document.documentElement;
  const intro = document.querySelector(".intro");
  const video = intro?.querySelector(".intro-video");
  if (!root.classList.contains("has-intro") || !video?.getAttribute("src")) {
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
  const svg = intro.querySelector(".intro-wire");
  const strands = [...svg.querySelectorAll("path")];

  let started = false;
  let finishing = false;
  let ended = false;
  let fast = false;
  let out = null;
  let pan = null;
  let stall = 0;
  let shown = 0;

  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(giveUp);
    clearTimeout(stall);
    gsap.ticker.remove(tick);
    removeListeners();
    video.pause();
    video.removeAttribute("src");
    video.load(); // stops the download if the page opened before the film finished
    root.classList.remove("has-intro");
    gsap.set(".panel-hero", { clearProps: "transform" });
    intro.remove();
    release();
    window.dispatchEvent(new Event("intro:done"));
  };

  // On a slow connection, don't hold the page behind the film: open it straight away
  const giveUp = setTimeout(end, WAIT);

  /* ---------- The stage names, in step with the film ---------- */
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

  function tick() {
    const t = video.currentTime;
    let i = STAGES.length - 1;
    while (i > 0 && t < STAGES[i][0]) i--;
    if (i !== shown) showStage(i);
    if (video.duration && t >= video.duration - RUN_OFF * video.playbackRate) finish(true);
  }

  const onPlaying = () => {
    clearTimeout(stall);
    if (started || ended) return;
    started = true;
    clearTimeout(giveUp);
    gsap.to(stage, { autoAlpha: 1, duration: 0.5, ease: "power2.out", delay: 0.15 });
    // where the film is cropped hard (phones), start on the supply drum and follow the wire to the centre
    pan = gsap.to(video, { objectPosition: "50% 50%", duration: 3.2, ease: "sine.inOut" });
    if (fast) pan.timeScale(4);
    gsap.ticker.add(tick);
  };
  const onWaiting = () => {
    if (!started || finishing) return;
    clearTimeout(stall);
    stall = setTimeout(() => finish(false), STALL);
  };

  /* ---------- The free end, drawn over the film where the reel sits on screen ---------- */
  const drawWire = () => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const vw = video.videoWidth || FILM.w;
    const vh = video.videoHeight || FILM.h;
    const k = Math.max(W / vw, H / vh); // the film covers the screen, centred
    const ox = (W - vw * k) / 2;
    const oy = (H - vh * k) / 2;
    const sx = (vw * k) / FILM.w;
    const sy = (vh * k) / FILM.h;
    const p = (x, y) => `${(ox + x * sx).toFixed(1)} ${(oy + y * sy).toFixed(1)}`;
    const [from, ...curves] = TAIL;
    const d = `M${p(...from)}` + curves.map((c) => ` C${p(c[0], c[1])} ${p(c[2], c[3])} ${p(c[4], c[5])}`).join("");
    const w = WIRE_W * sx;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    strands.forEach((s) => s.setAttribute("d", d));
    // a darker edge, the body, and a line of light along the top: a round, galvanised wire
    gsap.set(strands[0], { attr: { "stroke-width": w } });
    gsap.set(strands[1], { attr: { "stroke-width": w * 0.62 } });
    gsap.set(strands[2], { attr: { "stroke-width": w * 0.24 }, y: -w * 0.17 });
    gsap.set(strands, { strokeDasharray: "1 1", strokeDashoffset: 1 });
  };

  /* ---------- The end: the free end runs off to the right and pulls the page in ---------- */
  function finish(withWire) {
    if (finishing || ended) return;
    finishing = true;
    clearTimeout(stall);
    gsap.ticker.remove(tick);
    pan?.progress(1); // the wire is drawn for the film centred
    const W = window.innerWidth;
    out = gsap.timeline({ onComplete: end, defaults: { ease: "power3.inOut" } });
    out.to([stage, skipBtn], { autoAlpha: 0, duration: 0.3, ease: "power1.out" }, 0);
    if (withWire) {
      drawWire();
      out.to(strands, { strokeDashoffset: 0, duration: 0.5, ease: "power2.in" }, 0.05);
    }
    out
      .addLabel("pull")
      .to(intro, { x: -W, duration: 1.3 }, "pull")
      .fromTo(".panel-hero", { x: W }, { x: 0, duration: 1.3, immediateRender: false }, "pull")
      .call(release, null, "pull+=0.65");
    if (fast) out.timeScale(3);
  }

  /* ---------- Skip: any scroll, key or tap fast-forwards ---------- */
  const skip = (e) => {
    if (e.type === "keydown" && !SCROLL_KEYS.has(e.key) && e.key !== "Enter" && e.key !== "Escape") return;
    if (e.cancelable && e.type !== "pointerdown") e.preventDefault();
    if (fast) return;
    fast = true;
    if (out) out.timeScale(3);
    else if (started) {
      video.playbackRate = 4;
      pan?.timeScale(4);
    }
    else end(); // the film hasn't started: just open the page
  };
  const onResize = () => out?.progress(1); // while it plays, the film simply re-covers the screen
  const opts = { passive: false };
  window.addEventListener("wheel", skip, opts);
  window.addEventListener("touchmove", skip, opts);
  window.addEventListener("keydown", skip);
  window.addEventListener("resize", onResize);
  intro.addEventListener("pointerdown", skip);
  video.addEventListener("playing", onPlaying);
  video.addEventListener("waiting", onWaiting);
  video.addEventListener("ended", () => finish(true));
  video.addEventListener("error", end); // the file didn't load: go straight to the page
  function removeListeners() {
    window.removeEventListener("wheel", skip, opts);
    window.removeEventListener("touchmove", skip, opts);
    window.removeEventListener("keydown", skip);
    window.removeEventListener("resize", onResize);
    video.removeEventListener("playing", onPlaying);
    video.removeEventListener("waiting", onWaiting);
    video.removeEventListener("error", end);
  }

  // the film may already be playing by the time this runs (it autoplays as soon as it can)
  if (!video.paused && video.currentTime > 0) onPlaying();
  else if (video.error) end();

  return ready;
}
