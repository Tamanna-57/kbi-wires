import "./style.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { SplitText } from "gsap/SplitText";
import { runIntro } from "./intro.js";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin, SplitText);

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
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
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
    .toArray(".panel-head p, .panel-head .text-link, .about-body, .quality-copy > p, .contact-copy > p")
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

  // Customers: names arrive row by row, the rules draw under them
  const customers = document.querySelector(".customers");
  if (customers) {
    gsap.from(".customers li", {
      y: 20,
      opacity: 0,
      duration: 0.7,
      stagger: 0.04,
      ease: "power2.out",
      scrollTrigger: at(customers),
    });
  }

  // Quality: image unveils left to right, checks draw in
  const quality = document.querySelector(".panel-quality");
  if (quality) {
    const tl = gsap.timeline({ scrollTrigger: at(quality, { start: horizontal ? "left 65%" : "top 75%" }) });
    tl.from(".quality-media", { clipPath: "inset(0% 100% 0% 0%)", duration: 1.3, ease: "power3.inOut" })
      .from(".checks li", { x: 24, opacity: 0, duration: 0.7, stagger: 0.08, ease: "power2.out" }, "-=0.6");
  }

  // Contact: details and form settle in
  const contact = document.querySelector(".panel-contact");
  if (contact) {
    gsap.from(".contact-list > div, .form", {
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
let thresholds = [];
let runP = 0;

function measureLine(vertical) {
  const len = vertical ? wireRun.offsetHeight : wireRun.offsetWidth;
  thresholds = stations.map((st, i) => {
    const at = vertical ? st.offsetTop : st.offsetLeft;
    dots[i].style.left = vertical ? "" : `${at}px`;
    dots[i].style.top = vertical ? `${at}px` : "";
    return at / len;
  });
  // the wire turns silver as it leaves the zinc bath, halfway past stage 4
  const zinc = document.querySelector(".station-zinc");
  const zincAt = vertical ? zinc.offsetTop + zinc.offsetHeight / 2 : zinc.offsetLeft + zinc.offsetWidth / 2;
  wireRun.style.setProperty("--zinc-at", `${((zincAt / len) * 100).toFixed(2)}%`);
  setRun(runP);
}

function setRun(p) {
  runP = p;
  wireRun.style.setProperty("--p", p.toFixed(4));
  stations.forEach((st, i) => {
    const on = p >= thresholds[i] - 0.002;
    st.classList.toggle("is-on", on);
    dots[i].classList.toggle("is-on", on);
  });
}

function processLine(horizontal) {
  const vertical = !horizontal;
  measureLine(vertical);
  const onRefresh = () => measureLine(vertical);
  ScrollTrigger.addEventListener("refresh", onRefresh);
  const proxy = { p: 0 };
  gsap.to(proxy, {
    p: 1,
    ease: "none",
    onUpdate: () => setRun(proxy.p),
    scrollTrigger: horizontal
      ? { trigger: ".process-run", containerAnimation: horizontal, start: "left 72%", end: "right 78%", scrub: 0.6 }
      : { trigger: ".process-run", start: "top 70%", end: "bottom 65%", scrub: 0.6 },
  });
  return () => ScrollTrigger.removeEventListener("refresh", onRefresh);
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
    setRun(1);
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

/* ---------- Enquiry form (front-end only for this draft) ---------- */
const form = document.querySelector(".form");
const status = form.querySelector(".form-status");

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
  status.textContent = "Enquiry sent. We'll reply within one working day.";
  form.reset();
});
