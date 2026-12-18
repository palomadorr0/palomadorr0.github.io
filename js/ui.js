// ui.js — small reusable helpers for the page components.
// Uses the globals window.gsap and window.d3 (loaded in the HTML <head>).

import { EVENT_KEY, eventSymbolPath } from "./theme.js?v=colors1";

// true when the reader asked the system for less motion
export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Run a function once, when an element scrolls into view ----------
export function onceVisible(el, callback, threshold = 0.3) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        callback(entry.target);
      }
    }
  }, { threshold });
  observer.observe(el);
}

// ---------- .reveal: fade / slide in on scroll ----------
/** Call once per page. Without motion (or without GSAP) elements simply stay visible.
 *  Robust to fast scrolls and #jumps: an element is revealed when it intersects the viewport,
 *  OR as soon as it is found above or inside the viewport on a scroll check; and every element
 *  that should be visible is forced visible 2 s after the last scroll (fallback). */
export function initReveal(selector = ".reveal") {
  if (reducedMotion || !window.gsap) return;
  document.documentElement.classList.add("motion-ok");   // CSS hides .reveal only now
  const pending = new Set(document.querySelectorAll(selector));
  const reveal = (el, instant = false) => {
    if (!pending.delete(el)) return;
    if (instant) window.gsap.set(el, { opacity: 1, y: 0 });
    else window.gsap.to(el, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" });
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting || e.boundingClientRect.top < 0) {
        io.unobserve(e.target);
        reveal(e.target);
      }
    }
  }, { threshold: 0.15 });
  pending.forEach((el) => io.observe(el));

  // elements already above or inside the viewport (skipped by a fast scroll)
  const sweep = (instant) => {
    for (const el of [...pending]) {
      if (el.getBoundingClientRect().top < window.innerHeight) {
        io.unobserve(el);
        reveal(el, instant);
      }
    }
    if (!pending.size) window.removeEventListener("scroll", onScroll);
  };
  let ticking = false;
  let fallback = null;
  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(() => { ticking = false; sweep(false); });
    }
    clearTimeout(fallback);
    fallback = setTimeout(() => sweep(true), 2000);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("hashchange", () => sweep(true));
  setTimeout(() => sweep(true), 2000);                     // fallback after load
}

// ---------- .stat: count up to a number when visible ----------
/**
 * Animate el's text from 0 to `value` when el becomes visible.
 * `format` turns a number into text, e.g. d3.format(",") -> "19,409".
 * The final text is exactly `finalText` if given (e.g. the "shown" value of
 * story_numbers.csv), otherwise format(value).
 */
export function animateNumber(el, value, format = (v) => String(v), finalText = null) {
  const show = (v) => { el.textContent = format(v); };
  const showFinal = () => { el.textContent = finalText ?? format(value); };
  if (reducedMotion || !window.gsap) {
    showFinal();
    return;
  }
  show(0);
  onceVisible(el, () => {
    const counter = { v: 0 };
    window.gsap.to(counter, {
      v: value,
      duration: 1.2,
      ease: "power2.out",
      onUpdate: () => show(Number.isInteger(value) ? Math.round(counter.v) : counter.v),
      onComplete: showFinal,                  // land exactly on the real value
    });
  });
}

// ---------- .tooltip: one shared div for the whole page ----------
let tooltipEl = null;

function getTooltip() {
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.className = "tooltip";
    tooltipEl.setAttribute("role", "tooltip");
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

/** Show the tooltip with `html` near the point (x, y) in viewport pixels (e.g. event.clientX). */
export function showTooltip(html, x, y) {
  const tip = getTooltip();
  tip.innerHTML = html;
  tip.classList.add("is-visible");
  // keep it inside the window
  const pad = 12;
  const { width, height } = tip.getBoundingClientRect();
  const left = Math.min(x + pad, window.innerWidth - width - pad);
  const top = y + pad + height > window.innerHeight ? y - height - pad : y + pad;
  tip.style.left = `${Math.max(pad, left)}px`;
  tip.style.top = `${Math.max(pad, top)}px`;
}

export function hideTooltip() {
  if (tooltipEl) tooltipEl.classList.remove("is-visible");
}

// ---------- .event-chip ----------
/** Create <span class="event-chip event-chip--sport">FIFA World Cup 2018</span> from an events.json object. */
export function eventChip(ev) {
  const chip = document.createElement("span");
  chip.className = `event-chip event-chip--${EVENT_KEY[ev.id]}`;
  chip.textContent = ev.name;
  return chip;
}

/** Fill a <ul class="legend"> with one chip per event.
 *  { shapes: true } shows each event's marker shape (theme.js EVENT_SHAPE) in place of the dot. */
export function fillLegend(ul, events, { shapes = false } = {}) {
  ul.replaceChildren(...events.map((ev) => {
    const li = document.createElement("li");
    const chip = eventChip(ev);
    if (shapes) {
      chip.classList.add("event-chip--shape");
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "-6 -6 12 12");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", "event-chip__shape");
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", eventSymbolPath(ev.id, 60));
      path.setAttribute("fill", "var(--chip-color)");
      svg.appendChild(path);
      chip.prepend(svg);
    }
    li.appendChild(chip);
    return li;
  }));
}

// ---------- .tabs: accessible tab buttons ----------
/**
 * Build tabs inside `container` (an element with class "tabs").
 * items: [{ id, label, colorKey? }]; onChange(id) is called on selection.
 * Keyboard: Left/Right arrows, Home, End (WAI-ARIA tabs pattern).
 */
export function makeTabs(container, items, onChange, panelId) {
  container.setAttribute("role", "tablist");
  const buttons = items.map((item, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tabs__tab";
    b.id = `${container.id || "tabs"}-${item.id}`;
    b.setAttribute("role", "tab");
    b.textContent = item.label;
    if (item.colorKey) {
      b.style.setProperty("--tab-color", `var(--c-${item.colorKey})`);
      b.classList.add("tabs__tab--event");          // shows the event color dot (like an event chip)
    }
    if (panelId) b.setAttribute("aria-controls", panelId);
    b.addEventListener("click", () => select(i));
    b.addEventListener("keydown", (e) => {
      const last = buttons.length - 1;
      const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
      if (next !== undefined) {
        e.preventDefault();
        select(next);
        buttons[next].focus();
      }
    });
    return b;
  });

  function select(i) {
    buttons.forEach((b, j) => {
      b.setAttribute("aria-selected", String(i === j));
      b.tabIndex = i === j ? 0 : -1;          // only the selected tab is in the Tab order
    });
    if (panelId) document.getElementById(panelId).setAttribute("aria-labelledby", buttons[i].id);
    onChange(items[i].id);
  }

  container.replaceChildren(...buttons);
  select(0);
  return { select };
}

// ---------- Charts: redraw when the container width changes (debounced) ----------
export function redrawOnResize(container, draw) {
  let lastWidth = container.clientWidth;
  let timer = null;
  new ResizeObserver(() => {
    if (container.clientWidth === lastWidth) return;
    lastWidth = container.clientWidth;
    clearTimeout(timer);
    timer = setTimeout(draw, 150);
  }).observe(container);
}
