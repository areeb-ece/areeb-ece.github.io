/* Light or dark, set before the first paint. It's a file, not an inline script, so the
   page's CSP can forbid inline scripts.

   The choice lives in localStorage["design.settings"].theme, which every site at this
   address shares. The switch writes only that field: sites that haven't moved off the
   shared design still read the others. With nothing saved, data-theme stays off and the
   page follows the system through CSS (src/styles/tokens.css). */
(function () {
  var KEY = "design.settings";
  var root = document.documentElement;
  // The shared design's themes, by the scheme each one was drawn in. Anything else, "auto"
  // included, follows the system.
  var LIGHT = ["light", "ink", "sepia", "solar-light", "rose"];
  var DARK = ["dark", "void", "console", "amber", "arctic", "ocean", "forest", "retro", "solar-dark", "synthwave"];
  var system = window.matchMedia && matchMedia("(prefers-color-scheme: dark)");

  function item(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function entry() {
    try {
      var s = JSON.parse(item(KEY));
      return s && typeof s === "object" && !Array.isArray(s) ? s : null;
    } catch (e) { return null; }
  }
  /** "light", "dark", or null to follow the system. */
  function saved() {
    var s = entry();
    // Nothing shared yet: the two older sites kept their own light/dark choice.
    var t = s ? s.theme : item("prereqflow.theme") || item("otucalendar.theme");
    return LIGHT.indexOf(t) >= 0 ? "light" : DARK.indexOf(t) >= 0 ? "dark" : null;
  }
  function apply() {
    var t = saved();
    if (t) root.setAttribute("data-theme", t);
    else root.removeAttribute("data-theme");
  }
  function dark() {
    var t = root.getAttribute("data-theme");
    return t ? t === "dark" : !!(system && system.matches);
  }
  function save(theme) {
    var s = entry();
    if (!s) {
      s = {};
      // Once this entry exists the other sites stop reading this older setting, so carry it over.
      if (item("prereqflow.motion") === "off") s.motion = false;
    }
    s.theme = theme;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    root.setAttribute("data-theme", theme);
  }

  apply();
  root.classList.add("js"); // shows what only works with a script (the switch)
  window.Scheme = { dark: dark, save: save, apply: apply, system: system, key: KEY };
})();
