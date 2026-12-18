// limit-comments.js — fun6 J: each limit of #limits shown as a "pinned comment" card.
// Pure styling: adds a "📌 Pinned by the team" line and a round avatar with the team's
// initials (first letter of each first name, read from the footer's team line). The limit
// title, the team text and the "see chart" link are not changed.

function teamInitials() {
  const line = document.querySelector(".footer__team")?.textContent || "";
  return line.split(/,\s*|\s+and\s+/)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => name[0].toUpperCase());
}

export function initLimitComments() {
  const items = document.querySelectorAll("#limits .limits-list > li");
  if (!items.length) return;
  const initials = teamInitials();
  const list = items[0].parentElement;
  list.classList.add("limits-list--comments");
  for (const li of items) {
    li.classList.add("limit-comment");
    const avatar = document.createElement("span");
    avatar.className = "limit-comment__avatar";
    avatar.setAttribute("aria-hidden", "true");   // decorative: the names are in the footer
    avatar.dataset.n = String(initials.length);
    for (const letter of initials) {
      const s = document.createElement("span");
      s.textContent = letter;
      avatar.appendChild(s);
    }
    const pinned = document.createElement("p");
    pinned.className = "limit-comment__pinned";
    pinned.textContent = "📌 Pinned by the team";
    li.prepend(avatar);
    li.querySelector(".limits-list__title")?.before(pinned);
    li.querySelector(".limits-list__link")?.classList.add("limit-comment__reply");
  }
}
