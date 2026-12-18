import "./style.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

const track = document.querySelector(".track");
const panels = gsap.utils.toArray(".panel");
const navLinks = gsap.utils.toArray(".nav a");
const indicator = document.querySelector(".nav-indicator");
const wireFill = document.querySelector(".wire-fill");
const processFill = document.querySelector(".process-line span");

document.getElementById("year").textContent = new Date().getFullYear();

/* ---------- Active section + sliding nav indicator ---------- */
function setActive(id) {
  let active = null;
  navLinks.forEach((a) => {
    const on = a.getAttribute("href") === `#${id}`;
    a.toggleAttribute("aria-current", on);
    if (on) {
      a.setAttribute("aria-current", "true");
      active = a;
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

/* Smooth-scroll target for a section id; replaced per layout below */
let scrollTargetFor = (el) => el.getBoundingClientRect().top + window.scrollY - 76;

document.querySelectorAll("[data-nav]").forEach((link) => {
  link.addEventListener("click", (e) => {
    const id = link.getAttribute("href").slice(1);
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(window, {
      scrollTo: { y: scrollTargetFor(el), autoKill: true },
      duration: reduce ? 0 : 1.1,
      ease: "power2.inOut",
    });
    history.replaceState(null, "", `#${id}`);
  });
});

/* ---------- Layouts ---------- */
const mm = gsap.matchMedia();

// Desktop: vertical scroll drives a horizontal track
mm.add("(min-width: 961px) and (prefers-reduced-motion: no-preference)", () => {
  const distance = () => track.scrollWidth - window.innerWidth;

  const horizontal = gsap.to(track, {
    x: () => -distance(),
    ease: "none",
    scrollTrigger: {
      trigger: ".viewport",
      pin: true,
      scrub: 0.6,
      end: () => `+=${distance()}`,
      invalidateOnRefresh: true,
      onUpdate: (self) => gsap.set(wireFill, { scaleX: self.progress }),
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

  // The process line is drawn as it passes through the viewport
  gsap.to(processFill, {
    scaleX: 1,
    ease: "none",
    scrollTrigger: {
      trigger: ".process",
      containerAnimation: horizontal,
      start: "left 70%",
      end: "right 60%",
      scrub: true,
    },
  });

  return () => {
    scrollTargetFor = (el) => el.getBoundingClientRect().top + window.scrollY - 76;
  };
});

// Stacked: tablets, phones and reduced motion
mm.add("(max-width: 960px), (prefers-reduced-motion: reduce)", () => {
  ScrollTrigger.create({
    start: 0,
    end: "max",
    onUpdate: (self) => gsap.set(wireFill, { scaleX: self.progress }),
  });
  gsap.set(processFill, { scaleX: 1 });
  panels.forEach((panel) => {
    ScrollTrigger.create({
      trigger: panel,
      start: "top 50%",
      end: "bottom 50%",
      onToggle: (self) => self.isActive && setActive(panel.id),
    });
  });
});

/* Jump to a hash on load (after layout is measured) */
window.addEventListener("load", () => {
  ScrollTrigger.refresh();
  const id = location.hash.slice(1);
  const el = id && document.getElementById(id);
  if (el) window.scrollTo(0, scrollTargetFor(el));
});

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
