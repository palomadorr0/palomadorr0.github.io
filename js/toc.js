// toc.js — small table of contents built from the section eyebrows ("05 — Content").
//   * wide screens (≥ 1500px): fixed list in the left margin;
//   * smaller screens: a "Sections" button in the top bar opens the same list as a menu.
// The section on screen is highlighted (aria-current="location").

const WIDE = window.matchMedia("(min-width: 1500px)");

export function initToc(onJump) {
  const sections = [...document.querySelectorAll("main > section[id]")]
    .map((section) => {
      const eyebrow = section.querySelector(".section-eyebrow");
      if (!eyebrow) return null;
      const [num, name] = eyebrow.textContent.split("—").map((s) => s.trim());
      return { section, num, name: name || num };
    })
    .filter(Boolean);
  if (!sections.length) return;

  // ---- the list ----
  const nav = document.createElement("nav");
  nav.className = "toc";
  nav.id = "toc";
  nav.setAttribute("aria-label", "Sections");
  const ol = document.createElement("ol");
  ol.className = "toc__list";
  const links = new Map();
  for (const { section, num, name } of sections) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#${section.id}`;
    a.className = "toc__link";
    a.innerHTML = `<span class="toc__num"></span><span class="toc__name"></span>`;
    a.querySelector(".toc__num").textContent = num;
    a.querySelector(".toc__name").textContent = name;
    a.addEventListener("click", () => {
      onJump?.(section); // draw the target's charts before the jump
      close();
    });
    li.appendChild(a);
    ol.appendChild(li);
    links.set(section, a);
  }
  nav.appendChild(ol);

  // ---- the menu button (narrow screens) ----
  const topbar = document.querySelector(".topbar");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "toc-toggle";
  button.setAttribute("aria-controls", "toc");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = `<span class="toc-toggle__icon" aria-hidden="true">☰</span><span class="toc-toggle__label">Sections</span>`;
  topbar.insertBefore(button, topbar.querySelector(".topbar__links"));
  topbar.after(nav);

  function isOpen() {
    return nav.classList.contains("toc--open");
  }
  function open() {
    nav.classList.add("toc--open");
    button.setAttribute("aria-expanded", "true");
    (nav.querySelector('[aria-current]') || nav.querySelector("a")).focus();
  }
  function close(returnFocus = false) {
    if (!isOpen()) return;
    nav.classList.remove("toc--open");
    button.setAttribute("aria-expanded", "false");
    if (returnFocus) button.focus();
  }
  button.addEventListener("click", () => (isOpen() ? close() : open()));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) close(true);
  });
  document.addEventListener("click", (e) => {
    if (isOpen() && !nav.contains(e.target) && !button.contains(e.target)) close();
  });
  WIDE.addEventListener("change", () => close());

  // ---- current section ----
  // A section is "current" when it crosses a line ~40% down the viewport.
  function setCurrent(section) {
    for (const [s, a] of links) {
      if (s === section) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) setCurrent(e.target);
    },
    { rootMargin: "-40% 0px -59% 0px" },
  );
  sections.forEach(({ section }) => io.observe(section));

  // Opened on a #hash: draw that section's charts now.
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  const start = target && sections.find(({ section }) => section.contains(target));
  if (start) onJump?.(start.section);
}
