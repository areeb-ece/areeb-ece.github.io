/* Runs before first paint, after /design/theme.js has applied the visitor's settings.
   It's a file, not an inline script, so the page's CSP can forbid inline scripts. It
   decides whether the typing animation runs, and applies the remembered sidebar state so
   nothing jumps. Timing constants live in src/client/timing.js. */
(function () {
  var root = document.documentElement;
  var rail = null;
  try { rail = localStorage.getItem("site.rail"); } catch (e) {}
  // Narrow screens always start with the tree closed (there it opens as a drawer), and
  // tablet widths start with the rail unless the visitor has opened it before.
  if (rail === "1" || window.innerWidth < 760 || (rail === null && window.innerWidth < 1024)) root.classList.add("rail");

  var mode = root.getAttribute("data-typing");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var typedHome = false;
  try { typedHome = sessionStorage.getItem("site.homeTyped") === "1"; } catch (e) {}
  // The settings panel can turn the typing effect (or all motion) off.
  var design = window.SiteDesign && window.SiteDesign.settings;
  var off = design && (!design.typing || !design.motion);
  // A page that types is one screen tall until it's done, so the browser has nowhere to
  // scroll to: a link to a section, a reload and Back show the finished page instead.
  var nav = window.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  var placed = location.hash.length > 1 || (nav && nav.type !== "navigate");
  if (mode === "none" || reduce || off || placed || (mode === "home" && typedHome)) return;

  root.classList.add("typing");
  // Safety net, not an animation timing: if the animation script never starts
  // (blocked, failed to load), show the page as it is.
  setTimeout(function () {
    if (!root.classList.contains("typing-started")) root.classList.remove("typing");
  }, 4000);
})();
