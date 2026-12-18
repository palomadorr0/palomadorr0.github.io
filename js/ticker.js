// ticker.js — news-style tickers between sections (<aside class="ticker">).
// The items are static HTML (every number has a data-src, checked by tools/check_numbers.py).
// With motion: the list is duplicated (copy hidden from screen readers) and scrolls in a loop;
// it pauses on hover, on keyboard focus and with the Pause button.
// With prefers-reduced-motion: nothing moves, the items are shown as a static list.

import { reducedMotion } from "./ui.js?v=colors1";

const SPEED = 50;   // pixels per second

export function initTickers() {
  document.querySelectorAll(".ticker").forEach((ticker) => {
    const track = ticker.querySelector(".ticker__track");
    const button = ticker.querySelector(".ticker__pause");
    if (reducedMotion || !track) {
      ticker.classList.add("ticker--static");
      button?.remove();
      return;
    }
    // second copy for a seamless loop
    [...track.children].forEach((li) => {
      const copy = li.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.querySelectorAll("[data-src]").forEach((el) => el.removeAttribute("data-src"));
      track.appendChild(copy);
    });
    const setDuration = () => {
      const half = track.scrollWidth / 2;
      ticker.style.setProperty("--ticker-duration", `${Math.max(20, half / SPEED)}s`);
    };
    setDuration();
    document.fonts?.ready.then(setDuration);
    window.addEventListener("resize", setDuration);
    ticker.classList.add("ticker--moving");

    button?.addEventListener("click", () => {
      const paused = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(paused));
      button.textContent = paused ? "Play" : "Pause";
      ticker.classList.toggle("is-paused", paused);
    });
  });
}
