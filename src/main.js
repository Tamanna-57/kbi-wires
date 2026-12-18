import "./style.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { SplitText } from "gsap/SplitText";
import { runIntro } from "./intro.js";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin, SplitText);
if (import.meta.env.DEV) window.ScrollTrigger = ScrollTrigger; // for debugging in the dev server only

const track = document.querySelector(".track");
const panels = gsap.utils.toArray(".panel");
const navLinks = gsap.utils.toArray(".nav a");
const indicator = document.querySelector(".nav-indicator");
const wireFill = document.querySelector(".wire-fill");
const HEADER = 76;

document.getElementById("year").textContent = new Date().getFullYear();

// Opening sequence (skipped for reduced motion and deep links); the hero waits for it
const withIntro = document.documentElement.classList.contains("has-intro");
const introReady = runIntro();

/* ---------- Rolling letters on the nav and the header button ---------- */
document.querySelectorAll(".nav a, .header-cta").forEach((link) => {
  const text = link.textContent.trim();
  const said = document.createElement("span");
  said.className = "sr-only";
  said.textContent = text; // screen readers read the word, not the letters
  const roll = document.createElement("span");
  roll.className = "roll";
  roll.setAttribute("aria-hidden", "true");
  [...text].forEach((ch, i) => {
    const cell = document.createElement("span");
    cell.className = "roll-ch";
    cell.style.setProperty("--i", i);
    const glyph = document.createElement("span");
    glyph.textContent = ch === " " ? "\u00a0" : ch;
    cell.append(glyph, glyph.cloneNode(true));
    roll.append(cell);
  });
  link.replaceChildren(said, roll);
});

/* ---------- Active section, sliding nav indicator, header colour ---------- */
const setOnHero = (on) => document.body.classList.toggle("on-hero", on);

function setActive(id) {
  let active = null;
  navLinks.forEach((a) => {
    const on = a.getAttribute("href") === `#${id}`;
    if (on) {
      a.setAttribute("aria-current", "true");
      active = a;
    } else {
      a.removeAttribute("aria-current");
    }
  });
  if (active) {
    indicator.style.opacity = "1";
    indicator.style.transform = `translateX(${active.offsetLeft + active.offsetWidth / 2 - 4}px)`;
  } else {
    indicator.style.opacity = "0";
  }
}

/* Smooth-scroll target for a section; replaced per layout below */
const verticalTarget = (el) => el.getBoundingClientRect().top + window.scrollY - HEADER;
let scrollTargetFor = verticalTarget;

document.querySelectorAll("[data-nav]").forEach((link) => {
  link.addEventListener("click", (e) => {
    const id = link.getAttribute("href").slice(1);
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(window, {
      scrollTo: { y: scrollTargetFor(el), autoKill: true },
      duration: reduce ? 0 : 1.2,
      ease: "power3.inOut",
    });
    history.replaceState(null, "", `#${id}`);
  });
});

/* ---------- Hero intro: the one orchestrated moment ---------- */
function heroIntro() {
  const split = SplitText.create(".panel-hero h1", {
    type: "lines",
    mask: "lines",
    linesClass: "line",
  });
  gsap.set(".hero-copy, .hero-foot", { visibility: "visible" });

  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  introReady.then(() => tl.play());
  // After the opening sequence the photo arrives with the page, so it only settles
  if (withIntro) tl.from(".hero-bg img", { scale: 1.08, duration: 2.2, ease: "power2.out" }, 0);
  else
    tl.from(".hero-bg img", { scale: 1.18, duration: 2.6, ease: "power2.out" }, 0)
      .from(".hero-bg", { opacity: 0, duration: 1.2, ease: "power1.out" }, 0);
  tl
    .to(".site-header", { opacity: 1, duration: 0.9 }, 0.5)
    .from(".kicker", { y: 14, opacity: 0, duration: 0.8 }, 0.45)
    .from(split.lines, { yPercent: 105, duration: 1.15, stagger: 0.11 }, 0.55)
    .from(".lede", { y: 18, opacity: 0, duration: 0.9 }, 1.05)
    .from(".panel-hero .actions > *", { y: 14, opacity: 0, duration: 0.8, stagger: 0.08 }, 1.2)
    .from(".hero-rule", { scaleX: 0, duration: 1.6, ease: "power2.inOut" }, 0.9)
    .from(".hero-foot .scroll-cue, .hero-links a", { y: 10, opacity: 0, duration: 0.7, stagger: 0.08 }, 1.5);
  return () => {
    tl.kill();
    split.revert();
  };
}

/* ---------- Section reveals: text rises from a mask, rules draw, images unveil ---------- */
function reveals(base) {
  // base: extra ScrollTrigger options (containerAnimation for the horizontal track)
  const horizontal = Boolean(base.containerAnimation);
  const at = (trigger, extra = {}) => ({
    trigger,
    start: horizontal ? "left 82%" : "top 85%",
    toggleActions: "play none none none",
    ...base,
    ...extra,
  });
  const splits = [];

  gsap.utils.toArray(".panel:not(.panel-hero) h2").forEach((h) => {
    const split = SplitText.create(h, { type: "lines", mask: "lines", linesClass: "line" });
    splits.push(split);
    gsap.from(split.lines, {
      yPercent: 105,
      duration: 1,
      stagger: 0.09,
      ease: "power3.out",
      scrollTrigger: at(h),
    });
  });

  gsap.utils
    .toArray(".panel-head p, .panel-head .text-link, .about-body, .quality-copy > p")
    .forEach((el) => {
      gsap.from(el, { y: 18, opacity: 0, duration: 0.9, ease: "power2.out", scrollTrigger: at(el, { start: horizontal ? "left 85%" : "top 90%" }) });
    });

  // Company figures: the rule draws, numbers settle in and count up
  const figures = document.querySelector(".figures");
  if (figures) {
    const tl = gsap.timeline({ scrollTrigger: at(figures) });
    tl.from(".figure", { y: 24, opacity: 0, duration: 0.9, stagger: 0.1, ease: "power3.out" });
    gsap.utils.toArray("[data-count]").forEach((el) => {
      const end = Number(el.dataset.count);
      const counter = { v: 0 };
      tl.to(counter, {
        v: end,
        duration: 1.4,
        ease: "power2.out",
        onUpdate: () => (el.textContent = Math.round(counter.v)),
      }, 0.1);
    });
  }

  // Customers: the two lanes rise into place
  const reelsEl = document.querySelector(".reels");
  if (reelsEl) {
    const tl = gsap.timeline({ scrollTrigger: at(reelsEl) });
    tl.from(".reel", { y: 30, opacity: 0, duration: 0.9, stagger: 0.12, ease: "power3.out" })
      .from(".reels-toggle", { y: 14, opacity: 0, duration: 0.8, ease: "power2.out" }, 0.3);
  }

  // Quality: image unveils left to right, checks draw in
  const quality = document.querySelector(".panel-quality");
  if (quality) {
    const tl = gsap.timeline({ scrollTrigger: at(quality, { start: horizontal ? "left 65%" : "top 75%" }) });
    tl.from(".quality-media", { clipPath: "inset(0% 100% 0% 0%)", duration: 1.3, ease: "power3.inOut" })
      .from(".checks li", { x: 24, opacity: 0, duration: 0.7, stagger: 0.08, ease: "power2.out" }, "-=0.6");
  }

  // Contact: the sentence, your details and the direct lines settle in
  const contact = document.querySelector(".panel-contact");
  if (contact) {
    gsap.from(".enquiry-line, .enquiry-you, .enquiry-foot, .slip, .direct-item", {
      y: 22,
      opacity: 0,
      duration: 0.9,
      stagger: 0.08,
      ease: "power2.out",
      scrollTrigger: at(contact, { start: horizontal ? "left 60%" : "top 75%" }),
    });
  }

  return () => splits.forEach((s) => s.revert());
}

/* ---------- Products: the cards are dealt in from the right ---------- */
function productDeck(horizontal) {
  const [tape, wire] = gsap.utils.toArray(".product");
  if (!tape || !wire) return;
  if (horizontal) {
    // Scrubbed by the sideways scroll: the wire card rises in, the tape card sweeps
    // across from the right, tilted, passes over it and settles flat
    const tl = gsap.timeline({
      defaults: { ease: "power2.out" },
      scrollTrigger: { trigger: ".panel-products", containerAnimation: horizontal, start: "left right", end: "left 6%", scrub: 0.9 },
    });
    tl.from(wire, { xPercent: 65, yPercent: 38, rotation: 4, duration: 0.85 }, 0).from(
      tape,
      { xPercent: 165, yPercent: 30, rotation: -11, rotationY: -22, scale: 0.92, transformPerspective: 1600, transformOrigin: "100% 100%", duration: 1 },
      0,
    );
  } else {
    [tape, wire].forEach((card, i) =>
      gsap.from(card, {
        xPercent: 38,
        rotation: i ? 5 : -7,
        opacity: 0,
        ease: "power2.out",
        scrollTrigger: { trigger: card, start: "top bottom", end: "top 55%", scrub: 0.8 },
      }),
    );
  }
}

/* ---------- Customers: two reels that run continuously, in opposite directions ---------- */
const reelsBox = document.querySelector(".reels");
const reels = gsap.utils.toArray(".reel").map((reel) => {
  const list = reel.querySelector(".reel-list");
  return { reel, list, win: reel.querySelector(".reel-window"), originals: [...list.children] };
});

// axis "y" (desktop columns), "x" (phone rows) or null (reduced motion: plain lists)
let reelAxis = null;
function customerReels(axis) {
  reelAxis = axis;
  reels.forEach(({ list, win, originals }) => {
    list.replaceChildren(...originals);
    list.style.removeProperty("--dur");
    if (!axis) return;
    const size = () => (axis === "y" ? list.scrollHeight : list.scrollWidth);
    const room = axis === "y" ? win.clientHeight : win.clientWidth;
    // one loop: the list repeated until it overfills the window...
    for (let guard = 0; size() < room && guard < 12; guard++) {
      originals.forEach((li) => {
        const c = li.cloneNode(true);
        c.setAttribute("aria-hidden", "true");
        list.appendChild(c);
      });
    }
    const loop = size();
    // ...then the loop twice over, so moving it by half its length joins up seamlessly
    [...list.children].forEach((li) => {
      const c = li.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      list.appendChild(c);
    });
    const speed = axis === "y" ? 26 : 40; // pixels a second
    list.style.setProperty("--dur", `${(loop / speed).toFixed(1)}s`);
  });
  reelsBox.classList.toggle("is-running", Boolean(axis));
}

// refill the loops when the window changes size
let reelTimer;
window.addEventListener("resize", () => {
  clearTimeout(reelTimer);
  reelTimer = setTimeout(() => customerReels(reelAxis), 250);
});

// pointing at a company outlines it in both lanes (the lanes pause while the pointer is over them)
let hotKey = null;
function setHot(key) {
  if (key === hotKey) return;
  hotKey = key;
  reelsBox.querySelectorAll(".reel-list li").forEach((li) => li.classList.toggle("is-hot", li.dataset.c === key));
}
reelsBox.addEventListener("pointerover", (e) => {
  const li = e.target.closest(".reel-list li");
  setHot(li ? li.dataset.c : null);
});
reelsBox.addEventListener("pointerleave", () => setHot(null));

// the pause button: moving content needs a way to stop it
const reelsToggle = document.querySelector(".reels-toggle");
reelsToggle.addEventListener("click", () => {
  const paused = reelsToggle.getAttribute("aria-pressed") !== "true";
  reelsToggle.setAttribute("aria-pressed", String(paused));
  reelsToggle.querySelector(".reels-toggle-label").textContent = paused ? "Play the lists" : "Pause the lists";
  reelsBox.classList.toggle("is-paused", paused);
});

// rest when the section is off screen
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => reelsBox.classList.toggle("is-idle", !entry.isIntersecting)).observe(reelsBox);
}

/* ---------- Process: the wire runs down the line; each stage lights up as it arrives ---------- */
const run = document.querySelector(".process-run");
const wireRun = document.querySelector(".wire-run");
const stations = gsap.utils.toArray(".station");
const dots = stations.map(() => {
  const d = document.createElement("span");
  d.className = "station-dot";
  d.setAttribute("aria-hidden", "true");
  run.appendChild(d);
  return d;
});
const tip = document.querySelector(".wire-run-tip");
const frames = stations.map((st) => {
  const svg = st.querySelector(".station-frame");
  return { svg, trace: svg.querySelector(".frame-trace") };
});
// stages from the zinc bath on are drawn in silver
const zincFrom = stations.findIndex((st) => st.classList.contains("station-zinc"));
stations.forEach((st, i) => st.classList.toggle("is-zinc", i >= zincFrom));

// the line monitor: a rolling stage number, the stage name, and a segment per stage that jumps to it
const glow = document.querySelector(".run-glow");
const stageNames = stations.map((st) => st.querySelector("h3").textContent.trim());
const consoleReel = document.querySelector(".console-n-reel");
const consoleName = document.querySelector(".console-name");
consoleReel.replaceChildren(...stageNames.map((_, i) => Object.assign(document.createElement("span"), { textContent: i + 1 })));
const segs = stageNames.map((name, i) => {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.type = "button";
  b.className = "console-seg";
  b.classList.toggle("is-zinc", i >= zincFrom);
  b.setAttribute("aria-label", `Stage ${i + 1}, ${name}`);
  li.append(b);
  document.querySelector(".console-steps").append(li);
  return b;
});
let current = -1;
function setCurrent(i) {
  if (i === current) return;
  const from = current;
  current = i;
  consoleReel.style.setProperty("--i", i);
  segs.forEach((b, j) => {
    b.classList.toggle("is-current", j === i);
    if (j === i) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
  if (!consoleName.classList.contains("is-preview")) showName(i, from >= 0);
}
function showName(i, animate) {
  consoleName.textContent = stageNames[i];
  if (animate && !reduceMotion()) gsap.fromTo(consoleName, { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.35, ease: "power2.out", overwrite: true });
}
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// pointing at a segment previews its stage's name; leaving it shows the current stage again
segs.forEach((b, i) => {
  const preview = () => {
    gsap.killTweensOf(consoleName);
    gsap.set(consoleName, { clearProps: "transform,opacity" });
    consoleName.classList.add("is-preview");
    consoleName.textContent = stageNames[i];
  };
  const restore = () => {
    consoleName.classList.remove("is-preview");
    consoleName.textContent = stageNames[Math.max(current, 0)];
  };
  b.addEventListener("pointerenter", preview);
  b.addEventListener("focus", preview);
  b.addEventListener("pointerleave", restore);
  b.addEventListener("blur", restore);
  b.addEventListener("click", () => goToStage(i));
});
let lineTrigger = null; // the scroll range that drives the wire, when there is one
let pageTrack = null; // the sideways tween that the page scroll drives, on desktop
function goToStage(i) {
  let y;
  if (lineTrigger && runVertical) {
    // stacked: the scroll position at which the wire reaches this stage
    y = lineTrigger.start + Math.min(1, thresholds[i] + 0.004) * (lineTrigger.end - lineTrigger.start);
  } else if (lineTrigger && pageTrack) {
    // sideways: the line's start and end are times on the sideways tween, and the page scroll maps
    // onto that tween evenly, so find when the wire reaches this stage and convert it to a scroll position
    const time = lineTrigger.start + Math.min(1, thresholds[i] + 0.004) * (lineTrigger.end - lineTrigger.start);
    const st = pageTrack.scrollTrigger;
    y = st.start + (time / pageTrack.duration()) * (st.end - st.start);
  } else {
    // still page: bring the stage up under the header and the monitor
    y = verticalTarget(stations[i]) - 64;
  }
  gsap.to(window, { scrollTo: { y, autoKill: true }, duration: reduceMotion() ? 0 : 1.1, ease: "power3.inOut" });
}
setCurrent(0);
let thresholds = [];
let runP = 0;
let runLen = 0;
let runVertical = false;
let zincP = 0.5;
const lit = stations.map(() => false);

function measureLine(vertical) {
  const len = vertical ? wireRun.offsetHeight : wireRun.offsetWidth;
  runLen = len;
  runVertical = vertical;
  thresholds = stations.map((st, i) => {
    const at = vertical ? st.offsetTop : st.offsetLeft;
    dots[i].style.left = vertical ? "" : `${at}px`;
    dots[i].style.top = vertical ? `${at}px` : "";
    return at / len;
  });
  // each photo's frame: a rounded outline that starts at the bottom left, where the line comes in
  frames.forEach(({ svg, trace }) => {
    const w = svg.clientWidth;
    const h = svg.clientHeight;
    const r = 12;
    const [L, T, R, B] = [1, 1, w - 1, h - 1];
    const d = `M${L} ${B - r}V${T + r}A${r} ${r} 0 0 1 ${L + r} ${T}H${R - r}A${r} ${r} 0 0 1 ${R} ${T + r}V${B - r}A${r} ${r} 0 0 1 ${R - r} ${B}H${L + r}A${r} ${r} 0 0 1 ${L} ${B - r}Z`;
    trace.setAttribute("d", d);
  });
  // the wire turns silver as it leaves the zinc bath, halfway past stage 4
  const zinc = document.querySelector(".station-zinc");
  const zincAt = vertical ? zinc.offsetTop + zinc.offsetHeight / 2 : zinc.offsetLeft + zinc.offsetWidth / 2;
  zincP = zincAt / len;
  wireRun.style.setProperty("--zinc-at", `${(zincP * 100).toFixed(2)}%`);
  setRun(runP);
}

// photos load lazily and can resize the stages after the first measure: measure the line and frames again
new ResizeObserver(() => runLen && measureLine(runVertical)).observe(document.querySelector(".stations"));

function setRun(p) {
  runP = p;
  wireRun.style.setProperty("--p", p.toFixed(4));
  const d = p * runLen;
  const move = runVertical ? `translate3d(0, ${d}px, 0)` : `translate3d(${d}px, 0, 0)`;
  tip.style.transform = move;
  // the light travels with the tip and warms near the zinc bath
  glow.style.transform = move;
  glow.style.setProperty("--p", p.toFixed(3));
  glow.style.setProperty("--heat", Math.max(0, 1 - Math.abs(p - zincP) / 0.1).toFixed(3));
  // only touch a stage when its state changes
  let last = -1;
  stations.forEach((st, i) => {
    const on = p >= thresholds[i] - 0.002;
    if (on) last = i;
    if (on === lit[i]) return;
    lit[i] = on;
    st.classList.toggle("is-on", on);
    dots[i].classList.toggle("is-on", on);
    segs[i].classList.toggle("is-on", on);
  });
  setCurrent(Math.max(last, 0));
}

// each frame is drawn by the scroll itself: it starts as its photo comes in and closes while the photo is in full view
function drawFrames(horizontal) {
  return frames.map(({ trace }, i) =>
    gsap.fromTo(
      trace,
      { strokeDashoffset: 1 },
      {
        strokeDashoffset: 0,
        autoRound: false, // the outline's length is 1, so whole-pixel rounding would make it jump from empty to closed
        ease: "none",
        scrollTrigger: horizontal
          ? { trigger: stations[i], containerAnimation: horizontal, start: "left 92%", end: "left 38%", scrub: true }
          : { trigger: stations[i], start: "top 88%", end: "top 40%", scrub: true },
      },
    ),
  );
}

function processLine(horizontal) {
  const vertical = !horizontal;
  measureLine(vertical);
  const onRefresh = () => measureLine(vertical);
  ScrollTrigger.addEventListener("refresh", onRefresh);
  const proxy = { p: 0 };
  const tween = gsap.to(proxy, {
    p: 1,
    ease: "none",
    onUpdate: () => setRun(proxy.p),
    scrollTrigger: horizontal
      // locked to the page (the sideways scroll is already smoothed; smoothing again made it trail)
      ? { trigger: ".process-run", containerAnimation: horizontal, start: "left 72%", end: "right 78%", scrub: true }
      : { trigger: ".process-run", start: "top 55%", end: "bottom 55%", scrub: true },
  });
  lineTrigger = tween.scrollTrigger;
  if (horizontal) {
    // the heading and monitor stay put while the line runs under them: they move right exactly as far as the page moves left
    const panel = document.querySelector(".panel-process");
    gsap.fromTo(
      ".process-side",
      { x: 0 },
      {
        x: () => panel.offsetWidth - window.innerWidth,
        ease: "none",
        scrollTrigger: { trigger: panel, containerAnimation: horizontal, start: "left left", end: "right right", scrub: true, invalidateOnRefresh: true },
      },
    );
  }
  drawFrames(horizontal);
  return () => {
    ScrollTrigger.removeEventListener("refresh", onRefresh);
    lineTrigger = null;
  };
}

/* ---------- Layouts ---------- */
const mm = gsap.matchMedia();

document.fonts.ready.then(() => {
  // Desktop: vertical scroll drives a horizontal track
  mm.add("(min-width: 961px) and (prefers-reduced-motion: no-preference)", () => {
    const distance = () => track.scrollWidth - window.innerWidth;

    const horizontal = gsap.to(track, {
      x: () => -distance(),
      ease: "none",
      scrollTrigger: {
        trigger: ".viewport",
        pin: true,
        scrub: 0.8,
        end: () => `+=${distance()}`,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          gsap.set(wireFill, { scaleX: self.progress });
          // Light header as soon as the hero starts to slide away
          setOnHero(self.scroll() - self.start < 24);
        },
      },
    });

    // One horizontal pixel = one vertical pixel, so a panel's offset is its scroll target
    scrollTargetFor = (el) => horizontal.scrollTrigger.start + el.offsetLeft;
    pageTrack = horizontal;

    panels.forEach((panel) => {
      ScrollTrigger.create({
        trigger: panel,
        containerAnimation: horizontal,
        start: "left 50%",
        end: "right 50%",
        onToggle: (self) => self.isActive && setActive(panel.id),
      });
    });

    productDeck(horizontal);
    const undoLine = processLine(horizontal);
    customerReels("y");

    // Depth: photos drift a little slower than the page
    gsap.to(".hero-bg img", {
      xPercent: 5,
      ease: "none",
      scrollTrigger: { trigger: ".panel-hero", containerAnimation: horizontal, start: "left left", end: "right left", scrub: true },
    });
    gsap.utils.toArray(".product-media img, .quality-media img").forEach((img) => {
      gsap.fromTo(
        img,
        { xPercent: -4 },
        {
          xPercent: 4,
          ease: "none",
          scrollTrigger: { trigger: img.parentElement, containerAnimation: horizontal, start: "left right", end: "right left", scrub: true },
        },
      );
    });

    const undoIntro = heroIntro();
    const undoReveals = reveals({ containerAnimation: horizontal });

    return () => {
      undoIntro();
      undoReveals();
      undoLine();
      scrollTargetFor = verticalTarget;
      pageTrack = null;
    };
  });

  // Stacked with motion: tablets and phones
  const heroHeaderTrigger = () =>
    ScrollTrigger.create({
      trigger: ".panel-hero",
      start: "top top",
      end: () => `bottom ${HEADER}px`,
      onToggle: (self) => setOnHero(self.isActive),
      // also right after measuring, for pages that open (or jump) past the hero
      onRefresh: (self) => setOnHero(self.isActive),
    });

  mm.add("(max-width: 960px) and (prefers-reduced-motion: no-preference)", () => {
    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: (self) => gsap.set(wireFill, { scaleX: self.progress }),
    });
    heroHeaderTrigger();
    productDeck(null);
    const undoLine = processLine(null);
    customerReels("x");
    panels.forEach((panel) => {
      ScrollTrigger.create({
        trigger: panel,
        start: "top 50%",
        end: "bottom 50%",
        onToggle: (self) => self.isActive && setActive(panel.id),
      });
    });
    const undoIntro = heroIntro();
    const undoReveals = reveals({});
    return () => {
      undoIntro();
      undoReveals();
      undoLine();
    };
  });

  // Reduced motion: everything visible, no movement
  mm.add("(prefers-reduced-motion: reduce)", () => {
    measureLine(true);
    const onRefresh = () => measureLine(true);
    ScrollTrigger.addEventListener("refresh", onRefresh);
    setRun(1);
    // the monitor follows the stage in the middle of the screen
    stations.forEach((st, i) =>
      ScrollTrigger.create({ trigger: st, start: "top 55%", end: "bottom 55%", onToggle: (self) => self.isActive && setCurrent(i) }),
    );
    frames.forEach(({ trace }) => (trace.style.strokeDashoffset = "0"));
    customerReels(null);
    heroHeaderTrigger();
    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: (self) => gsap.set(wireFill, { scaleX: self.progress }),
    });
    panels.forEach((panel) => {
      ScrollTrigger.create({
        trigger: panel,
        start: "top 50%",
        end: "bottom 50%",
        onToggle: (self) => self.isActive && setActive(panel.id),
      });
    });
    return () => ScrollTrigger.removeEventListener("refresh", onRefresh);
  });

  ScrollTrigger.refresh();
  const id = location.hash.slice(1);
  const el = id && document.getElementById(id);
  if (el) window.scrollTo(0, scrollTargetFor(el));
});

// The page slid in under a transform: measure scroll positions again once it has landed
window.addEventListener("intro:done", () => ScrollTrigger.refresh());

window.addEventListener("resize", () => {
  const current = document.querySelector('.nav a[aria-current="true"]');
  if (current) setActive(current.getAttribute("href").slice(1));
});

/* ---------- Enquiry: no form backend yet, so it opens the buyer's email app, filled in ---------- */
const form = document.querySelector(".enquiry");
const status = form.querySelector(".form-status");
const SALES_EMAIL = "alwar@khandelwalbusar.com";

// the blanks in the sentence grow and shrink with what is typed, so the punctuation stays snug
const measure = document.createElement("canvas").getContext("2d");
const fitSlot = (input) => {
  const cs = getComputedStyle(input);
  measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const text = input.value || input.placeholder;
  input.style.width = `${Math.ceil(measure.measureText(text).width) + 4}px`;
};
// the product choice is as wide as the chosen product, not the longest one
const fitSelect = (select) => {
  const cs = getComputedStyle(select);
  measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  select.style.width = `${Math.ceil(measure.measureText(select.value).width) + 2}px`;
};
const fitSlots = () => {
  form.querySelectorAll("input.slot").forEach(fitSlot);
  fitSelect(form.elements.product);
};
form.querySelectorAll("input.slot").forEach((input) => input.addEventListener("input", () => fitSlot(input)));
document.fonts.ready.then(fitSlots);
window.addEventListener("resize", fitSlots);

// the size hint follows the product: tape is thickness × width, wire a diameter, strip width × thickness
const SIZE_HINTS = {
  "galvanised steel tape": "0.5 × 35 mm",
  "galvanised wire": "2.5 mm",
  "galvanised strip": "4 × 0.8 mm",
  "something else": "size or spec",
};
const productSel = form.elements.product;
const sizeInput = form.elements.size;
productSel.addEventListener("change", () => {
  sizeInput.placeholder = SIZE_HINTS[productSel.value] || "";
  fitSlot(sizeInput);
  fitSelect(productSel);
});

// "Request a quote" on a product card: the enquiry opens with that product chosen
document.querySelectorAll("[data-product]").forEach((link) =>
  link.addEventListener("click", () => {
    productSel.value = link.dataset.product;
    productSel.dispatchEvent(new Event("change", { bubbles: true }));
  }),
);

// quantity takes a number only
form.elements.quantity.addEventListener("input", (e) => {
  const clean = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
  if (clean !== e.target.value) {
    e.target.value = clean;
    fitSlot(e.target);
  }
});

// a field marked as missing clears as soon as something is typed in it
form.querySelectorAll("[required]").forEach((input) =>
  input.addEventListener("input", () => {
    if (input.getAttribute("aria-invalid") === "true" && input.value.trim()) input.setAttribute("aria-invalid", "false");
  }),
);

/* The email it makes, filled in as the buyer types */
const slip = document.querySelector(".slip");
const slipFields = slip ? [...slip.querySelectorAll("[data-slip]")] : [];
const slipReady = slip?.querySelector(".slip-ready-text");
const enquiryValues = () => {
  const v = (name) => form.elements[name].value.trim();
  return {
    product: v("product"),
    size: v("size"),
    quantity: v("quantity") && `about ${v("quantity")} tonnes`,
    city: v("city"),
    name: v("name"),
    company: v("company"),
    contact: v("contact"),
    subject: `Enquiry: ${v("product")}${v("company") ? ` for ${v("company")}` : ""}`,
  };
};
function updateSlip() {
  if (!slip) return;
  const vals = enquiryValues();
  slipFields.forEach((dd) => {
    const next = vals[dd.dataset.slip] || "";
    if (dd.textContent === next) return;
    dd.textContent = next;
    if (!next) return;
    // a quick glint on the line that changed
    dd.classList.add("is-new");
    clearTimeout(dd.glint);
    dd.glint = setTimeout(() => dd.classList.remove("is-new"), 60);
  });
  const missing = [!vals.name && "your name", !vals.contact && "email or phone"].filter(Boolean);
  slip.classList.toggle("is-ready", !missing.length);
  slipReady.textContent = missing.length ? `Still needed: ${missing.join(", ")}` : "Ready to send";
}
form.addEventListener("input", updateSlip);
form.addEventListener("change", updateSlip);
updateSlip();

// copy the phone number or email address, with a short confirmation on the button
const copyStatus = document.querySelector(".copy-status");
document.querySelectorAll(".copy").forEach((btn) => {
  const label = btn.querySelector(".copy-label");
  btn.addEventListener("click", async () => {
    const text = btn.dataset.copy;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // clipboard blocked: select the text instead, so it can be copied by hand
      window.getSelection().selectAllChildren(btn.parentElement.querySelector(".direct-value"));
    }
    label.textContent = ok ? "Copied" : "Selected";
    btn.classList.toggle("is-done", ok);
    copyStatus.textContent = ok ? `Copied ${text}` : "";
    clearTimeout(btn.reset);
    btn.reset = setTimeout(() => {
      label.textContent = "Copy";
      btn.classList.remove("is-done");
    }, 1800);
  });
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  let firstInvalid = null;
  form.querySelectorAll("[required]").forEach((input) => {
    const empty = !input.value.trim();
    input.setAttribute("aria-invalid", empty ? "true" : "false");
    if (empty && !firstInvalid) firstInvalid = input;
  });
  if (firstInvalid) {
    status.textContent = "Add your name and an email or phone number so we can reply.";
    firstInvalid.focus({ preventScroll: true });
    return;
  }
  const v = (name) => form.elements[name].value.trim();
  const lines = [
    `Product: ${v("product")}`,
    v("size") && `Size: ${v("size")}`,
    v("quantity") && `Quantity: about ${v("quantity")} tonnes`,
    v("city") && `Deliver to: ${v("city")}`,
    "",
    `Name: ${v("name")}`,
    v("company") && `Company: ${v("company")}`,
    `Reply to: ${v("contact")}`,
  ].filter((l) => typeof l === "string"); // drops the blanks left empty, keeps the spacer line
  const subject = `Enquiry: ${v("product")}${v("company") ? ` for ${v("company")}` : ""}`;
  window.location.href = `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
  status.textContent = `Your email app should open with the enquiry ready to send. If it doesn't, write to ${SALES_EMAIL}.`;
});
