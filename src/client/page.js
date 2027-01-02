/* Everything on a page that needs a script: the switch, the contents, strips that scroll,
   copying, and the figure viewer. The page reads in full without it. */
import { openViewer } from "./viewer.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/* ── Light and dark ─────────────────────────────────────────── */
const { Scheme } = window;
const knob = $(".switch");
const paint = () => knob.setAttribute("aria-checked", Scheme.dark());
paint();
knob.addEventListener("click", () => { Scheme.save(Scheme.dark() ? "light" : "dark"); paint(); });
Scheme.system?.addEventListener("change", paint);
// another tab, or another site at this address, changed it
addEventListener("storage", (e) => { if (!e.key || e.key === Scheme.key) { Scheme.apply(); paint(); } });
addEventListener("pageshow", (e) => { if (e.persisted) { Scheme.apply(); paint(); } });

/* ── Saying things to screen readers, and copying ───────────── */
const status = el("div", { className: "vh" });
status.setAttribute("role", "status");
document.body.append(status);
async function copy(text, button, done) {
  try { await navigator.clipboard.writeText(text); } catch { return; }
  const before = (button.dataset.label ??= button.textContent);
  button.textContent = done;
  status.textContent = "";
  setTimeout(() => (status.textContent = done === "Copied" ? "Code copied" : done), 30);
  clearTimeout(button.timer);
  button.timer = setTimeout(() => (button.textContent = before), 1600);
}

/* ── Strips: a track under anything too wide shows which part is in view ── */
function measure() {
  for (const s of $$(".strip")) {
    const over = s.scrollWidth > s.clientWidth + 2;
    s.classList.toggle("over", over);
    if (over) {
      s.tabIndex = 0;
      s.setAttribute("role", "region");
      const said = s.closest("figure")?.querySelector("figcaption > span")?.textContent.trim() || (s.classList.contains("eq") ? "Equation" : $("table", s) ? "Table" : "Picture");
      s.setAttribute("aria-label", `${said}${/[.!?]$/.test(said) ? "" : "."} Scrolls sideways.`);
    } else for (const a of ["tabindex", "role", "aria-label"]) s.removeAttribute(a);
    move(s);
  }
}
function move(s) {
  const window = s.nextElementSibling?.firstElementChild;
  if (!window) return;
  window.style.width = (100 * s.clientWidth) / s.scrollWidth + "%";
  window.style.left = (100 * s.scrollLeft) / s.scrollWidth + "%";
}
addEventListener("scroll", (e) => { if (e.target.classList?.contains("strip")) move(e.target); }, { capture: true, passive: true });

/* ── Contents: the sheet, and your place on the bus ───────────── */
const heads = $(".rail") ? $$("article > h2.h") : [];
// a section near the end can be too short to reach the line: a link to it counts all the same
let sheet, aimed = -1, from = 0;
// an address can hold anything: a stray % isn't one of our sections, and mustn't stop the script
const named = (hash) => { try { return decodeURIComponent(hash.slice(1)); } catch { return ""; } };
if (heads.length) {
  $(".rail .toc").append(Object.assign(el("span", { className: "cursor" }), { ariaHidden: "true" }));
  const link = $(".bar a"), list = $("nav.sheet");
  const bar = el("button", { type: "button" }, ...link.childNodes);
  bar.setAttribute("aria-haspopup", "dialog");
  link.replaceWith(bar);
  sheet = el("dialog", { className: "sheet" }, ...list.childNodes);
  sheet.setAttribute("aria-label", "In this write-up");
  $(".hd", sheet).append(el("button", { type: "button", className: "act", textContent: "Close", onclick: () => sheet.close() }));
  list.replaceWith(sheet);
  bar.addEventListener("click", () => sheet.showModal());
  sheet.addEventListener("click", (e) => { if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) sheet.close(); });
}
function aim(hash) {
  from = scrollY;
  aimed = heads.findIndex((h) => h.id === named(hash));
  soon();
}
function spy() {
  if (!heads.length) return;
  const line = innerHeight * 0.3, tops = heads.map((h) => h.getBoundingClientRect().top);
  const end = ($(".out") ?? $("article")).getBoundingClientRect()[$(".out") ? "top" : "bottom"];
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  // some browsers only get there a frame after the click
  const there = aimed >= 0 && (atEnd || Math.abs(tops[aimed]) < line);
  if (there) from = -1;
  else if (scrollY !== from) aimed = -1;
  const at = there ? aimed : atEnd ? tops.length - 1 : tops.findLastIndex((t) => t <= line);
  const length = tops.map((t, i) => Math.max(1, (tops[i + 1] ?? end) - t));
  const rows = $$(".rail .toc li");
  rows.forEach((li, i) => (li.style.flexGrow = Math.round(length[i])));
  $$(".bar .wire b").forEach((b, i) => { b.style.flexGrow = Math.round(length[i]); b.classList.toggle("on", i === at); });
  for (const toc of $$(".toc")) $$("li", toc).forEach((li, i) => {
    $(".seg", li).classList.toggle("on", i === at);
    if (i === at) $("a", li).setAttribute("aria-current", "location");
    else $("a", li).removeAttribute("aria-current");
  });
  $(".bar .where").textContent = at < 0 ? "In this write-up" : $(".rail .toc").children[at].textContent.trim();
  const cursor = $(".rail .cursor"), li = rows[at];
  cursor.hidden = !li;
  if (li) cursor.style.top = li.offsetTop + 4 + (atEnd && !there ? 1 : Math.min(1, Math.max(0, (line - tops[at]) / length[at]))) * (li.offsetHeight - 10) + "px";
}
let due = false;
const soon = () => { if (!due) { due = true; requestAnimationFrame(() => { due = false; spy(); }); } };
addEventListener("scroll", soon, { passive: true });
for (const by of ["wheel", "touchmove", "keydown"]) addEventListener(by, () => { if (aimed >= 0) { aimed = -1; soon(); } }, { passive: true });
addEventListener("hashchange", () => aim(location.hash));
aim(location.hash);
new ResizeObserver(() => { measure(); spy(); }).observe($("main"));
document.fonts?.ready.then(() => { measure(); spy(); });

// scroll-padding keeps most of what the keyboard reaches clear of the bar; Firefox leaves a
// picture that's already half in view where it is
addEventListener("focusin", ({ target: t }) => requestAnimationFrame(() => {
  const bar = $(".bar")?.getBoundingClientRect(), r = t.getBoundingClientRect();
  if (!bar?.height || !t.matches("main :focus-visible") || t.closest(".bar, dialog")) return;
  if (r.top < bar.bottom && r.bottom > bar.top) scrollBy(0, Math.min(r.bottom - bar.top + 12, r.top - 12));
}));

/* ── Clicks ───────────────────────────────────────────────────── */
for (const b of $$("button.act[hidden]")) b.hidden = false;
for (const a of $$("a[data-zoom]")) {
  const b = el("button", { type: "button", className: a.className, textContent: a.textContent });
  b.dataset.zoom = "";
  b.setAttribute("aria-label", a.getAttribute("aria-label"));
  a.replaceWith(b);
}
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const t = e.target.closest("a, button, .plate, .bare svg");
  if (!t) return;
  if (t.matches(".copy")) return copy($$(".l", t.closest("figure")).map((l) => l.textContent.replace(/\n$/, "")).join("\n"), t, "Copied");
  const fig = t.matches("[data-zoom], .plate, .fig.bare svg") && !t.closest("dialog") && t.closest("figure");
  if (fig) return openViewer(fig);
  const hash = t.matches("a") && t.getAttribute("href")?.startsWith("#") && t.hash;
  if (!hash) return;
  if (t.matches(".self")) copy(t.href, t, "Link copied");
  aim(hash);
  if (sheet?.contains(t)) {
    // the browser would put focus back on the bar: send it to the section instead
    sheet.close();
    const h = document.getElementById(named(hash));
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
});
