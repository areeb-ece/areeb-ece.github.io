/* The figure viewer: one picture, the whole window, moved by hand, wheel, keys or buttons. */
const $ = (s, r) => r.querySelector(s);
let dialog;

function build() {
  dialog = document.createElement("dialog");
  dialog.className = "viewer";
  dialog.setAttribute("aria-label", "Picture, enlarged");
  dialog.innerHTML =
    '<div class="ctl"><div><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="in" aria-label="Zoom in">+</button>' +
    '<button type="button" data-z="fit">Fit</button><button type="button" data-z="full" aria-label="Full size">1:1</button></div><button type="button" data-z="close">Close</button></div>' +
    '<div class="stage" tabindex="0" role="application"></div><div class="cap"></div>';
  document.body.append(dialog);
}

/** The picture at its full size: a bigger copy on a large screen if the page names one, a copy of the SVG for a diagram. */
function picture(src) {
  if (src.tagName !== "IMG") {
    const box = src.viewBox.baseVal, svg = src.cloneNode(true);
    const W = box?.width || src.clientWidth, H = box?.height || src.clientHeight;
    svg.removeAttribute("style");
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.classList.add(...[...src.closest("figure").classList].filter((c) => c === "wavedrom" || c === "mermaid"));
    return [svg, W, H, 3];
  }
  const { full, w, h } = src.dataset, big = full && matchMedia("(min-width: 1120px)").matches;
  const W = big ? +w : +src.getAttribute("width"), H = big ? +h : +src.getAttribute("height");
  const img = new Image(W, H);
  img.src = src.currentSrc || src.src;
  img.alt = src.alt;
  img.draggable = false;
  if (big) {
    // The page's own picture stands in until the big one is ready, and stays if it never is.
    // A browser can decline to decode one this size ahead of time and still draw it.
    const loaded = new Image(), swap = () => loaded.naturalWidth && (img.src = full);
    loaded.src = full;
    loaded.decode().then(swap, swap);
  }
  // a drawing stays sharp at any size, and nothing opens smaller than it is on the page
  return [img, W, H, Math.max(W < 600 || /\.svg$/.test(img.src) ? 3 : 1, src.clientWidth / W)];
}

export function openViewer(figure) {
  if (!dialog) build();
  const [pic, W, H, atMost] = picture($("img, svg", figure));
  const caption = $("figcaption > span", figure).textContent.trim() || pic.alt || pic.getAttribute("aria-label") || "";
  const stage = $(".stage", dialog), button = (z) => $(`[data-z=${z}]`, dialog);
  const from = $("[data-zoom]", figure);
  $(".cap", dialog).textContent = caption;
  stage.setAttribute("aria-label", `${caption} Arrow keys move, plus and minus zoom, 0 fits.`.trim());
  stage.replaceChildren(pic);

  let z = 1, x = 0, y = 0, fitted = true;
  const size = () => [stage.clientWidth, stage.clientHeight];
  const fit = () => { const [w, h] = size(); return Math.min(w / W, h / H, atMost); };
  const max = () => Math.max(2, fit() * 2);
  const put = () => {
    const [w, h] = size();
    z = Math.min(max(), Math.max(fit(), z));
    x = W * z <= w ? (w - W * z) / 2 : Math.min(0, Math.max(w - W * z, x));
    y = H * z <= h ? (h - H * z) / 2 : Math.min(0, Math.max(h - H * z, y));
    fitted = z <= fit() * 1.001;
    pic.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    button("out").disabled = fitted;
    button("in").disabled = z >= max() * 0.999;
  };
  const zoom = (k, cx, cy) => {
    const [w, h] = size(), n = Math.min(max(), Math.max(fit(), z * k));
    cx ??= w / 2; cy ??= h / 2;
    x = cx - ((cx - x) * n) / z; y = cy - ((cy - y) * n) / z; z = n;
    put();
  };
  const whole = () => { z = fit(); put(); };
  const at = (e) => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  // A button that reaches its limit is disabled, and a disabled button drops the focus.
  const act = { in: () => zoom(1.5), out: () => zoom(1 / 1.5), fit: whole, full: () => zoom(1 / z), close: () => dialog.close() };

  dialog.onclick = (e) => {
    const b = e.target.closest("[data-z]");
    if (!b) return;
    act[b.dataset.z]();
    if (b.disabled) stage.focus({ preventScroll: true });
  };
  dialog.onkeydown = (e) => {
    const step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (step && e.target === stage) { e.preventDefault(); x += step[0]; y += step[1]; put(); }
    else if (e.key === "+" || e.key === "=") act.in();
    else if (e.key === "-") act.out();
    else if (e.key === "0") whole();
  };
  stage.onwheel = (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), ...at(e)); };
  stage.ondblclick = (e) => (z > fit() * 1.05 ? whole() : zoom(Math.max(1 / z, 2), ...at(e)));

  const held = new Map();
  stage.onpointerdown = (e) => { stage.setPointerCapture(e.pointerId); held.set(e.pointerId, at(e)); stage.classList.add("drag"); };
  stage.onpointermove = (e) => {
    const old = held.get(e.pointerId);
    if (!old) return;
    const now = at(e), other = [...held].find(([id]) => id !== e.pointerId)?.[1];
    held.set(e.pointerId, now);
    if (!other) { x += now[0] - old[0]; y += now[1] - old[1]; return put(); }
    const apart = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
    x += (now[0] - old[0]) / 2; y += (now[1] - old[1]) / 2;
    zoom(apart(now) / Math.max(1, apart(old)), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
  };
  stage.onpointerup = stage.onpointercancel = (e) => { held.delete(e.pointerId); if (!held.size) stage.classList.remove("drag"); };

  // the window can turn or be resized while it's open; a fitted picture stays fitted
  const turned = new ResizeObserver(() => { const [w, h] = size(); if (w && h) (fitted ? whole : put)(); });
  dialog.onclose = () => { turned.disconnect(); stage.replaceChildren(); from?.focus({ preventScroll: true }); };
  dialog.showModal();
  whole();
  turned.observe(stage);
  stage.focus({ preventScroll: true });
}
