// ui.js — small reusable helpers for the page components.
// Uses the globals window.gsap and window.d3 (loaded in the HTML <head>).

import { EVENT_KEY, eventSymbolPath } from "./theme.js?v=fun2e";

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
/** Call once per page. Without motion (or without GSAP) elements simply stay visible. */
export function initReveal(selector = ".reveal") {
  if (reducedMotion || !window.gsap) return;
  document.documentElement.classList.add("motion-ok");   // CSS hides .reveal only now
  document.querySelectorAll(selector).forEach((el) => {
    onceVisible(el, (target) => {
      window.gsap.to(target, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" });
    }, 0.15);
  });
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
