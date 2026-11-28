// Easter egg: animated snow crystals (Nakaya plane-type classification) behind counters
// whose name contains "powder" / "паудер".
export const isPowder = name => /powder|паудер/i.test(name || '');

const ROW_H = 76;
const SIZE = Math.round(ROW_H * 0.7);                 // flake = 70% of a row's height
const ROW_SPEED = (ROW_H + SIZE) / 8000;              // px/ms: a flake crosses a row in 8 s
const SCREEN_SPEED = ROW_SPEED * 1.3;                 // counter screen: 1.3x the row speed
const HOLE_PAD = 9;                                   // clear zone around protected text, px

/* ---------- crystal drawings: 100x100 box centred at 0,0, one arm points up ---------- */
const f = n => +n.toFixed(2);
const hexPts = (r, cx = 0, cy = 0) => Array.from({ length: 6 }, (_, k) => {
  const a = (-90 + 60 * k) * Math.PI / 180;
  return `${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`;
}).join(' ');
const hex = (r, op, cx = 0, cy = 0) => `<polygon points="${hexPts(r, cx, cy)}" fill-opacity="${op}"/>`;
const hexLine = (r, op = .8, cx = 0, cy = 0) => `<polygon points="${hexPts(r, cx, cy)}" fill="none" stroke-opacity="${op}"/>`;
const ln = (x1, y1, x2, y2, op = .9) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke-opacity="${op}"/>`;
const rot6 = (arm, off = 0) => [0, 60, 120, 180, 240, 300].map(a => `<g transform="rotate(${a + off})">${arm}</g>`).join('');
function taper(x0, y0, x1, y1, w0, w1, tip = 0, op = .38) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const pts = [[x0 + nx * w0 / 2, y0 + ny * w0 / 2], [x1 + nx * w1 / 2, y1 + ny * w1 / 2]];
  if (tip) pts.push([x1 + ux * tip, y1 + uy * tip]);
  pts.push([x1 - nx * w1 / 2, y1 - ny * w1 / 2], [x0 - nx * w0 / 2, y0 - ny * w0 / 2]);
  return `<polygon points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}" fill-opacity="${op}"/>`;
}
const DIR = [[-0.866, -0.5], [0.866, -0.5]];          // side branches run parallel to the neighbouring arms
function branchPair(y, len, w0, w1, tip, ridge = true) {
  return DIR.map(([dx, dy]) => taper(0, y, dx * len, y + dy * len, w0, w1, tip)
    + (ridge ? ln(0, y, dx * (len + tip * .6), y + dy * (len + tip * .6), .75) : '')).join('');
}
function twigs(y, len) {
  return DIR.map(([dx, dy]) => {
    const px = dx * len * .55, py = y + dy * len * .55;
    return ln(px, py, px, py - len * .28, .7);
  }).join('');
}
const centre = (r = 7) => hex(r, .5) + hexLine(r * .5, .9);

const FLAKES = {
  plate: () => hex(44, .26) + hexLine(37, .45) + hexLine(24, .85) + hex(11, .45) + hexLine(5, .9)
    + rot6(ln(0, -11, 0, -44, .85) + ln(0, -30, -6, -34, .5) + ln(0, -30, 6, -34, .5)),
  sectored: () => hex(44, .24) + centre(8)
    + rot6(ln(0, -8, 0, -44, 1) + [-16, -24, -32].map((y, i) => {
      const L = [15, 11, 6][i];
      return DIR.map(([dx, dy]) => ln(0, y, dx * L, y + dy * L, .7)).join('');
    }).join('') + ln(-4, -40, 4, -40, .5)),
  broad: () => centre(9)
    + rot6('<polygon points="-4.5,-8 -10,-24 -9.5,-35 -4,-43 0,-47 4,-43 9.5,-35 10,-24 4.5,-8" fill-opacity=".3"/>'
      + ln(0, -9, 0, -46, 1) + DIR.map(([dx, dy]) => ln(0, -20, dx * 8, -20 + dy * 8, .6)
        + ln(0, -30, dx * 8, -30 + dy * 8, .6) + ln(0, -38, dx * 5, -38 + dy * 5, .6)).join('')),
  stellarPlates: () => centre(8)
    + rot6(taper(0, -8, 0, -29, 4, 3) + ln(0, -8, 0, -29, .9) + branchPair(-18, 7, 2.6, 1.2, 2)
      + hex(10, .32, 0, -38) + hexLine(5, .8, 0, -38) + ln(0, -29, 0, -47, .9)
      + ln(-8.66, -43, 8.66, -33, .4) + ln(8.66, -43, -8.66, -33, .4)),
  dendrite: () => centre(7)
    + rot6(taper(0, -6, 0, -44, 5, 1.6, 3) + ln(0, -6, 0, -46, 1)
      + branchPair(-14, 13, 2.8, 1, 2.2) + branchPair(-21, 13, 2.6, 1, 2) + branchPair(-28, 10, 2.4, .9, 1.8)
      + branchPair(-34, 7.5, 2, .8, 1.5) + branchPair(-40, 4.5, 1.6, .6, 1.2)),
  fern: () => {
    let arm = taper(0, -5, 0, -45, 4.4, 1.4, 2.6) + ln(0, -5, 0, -47, 1);
    let i = 0;
    for (let y = -9; y >= -44; y -= 4, i++) {
      const len = 3 + 13.5 * (1 - Math.abs(y) / 50) * (i % 2 ? .82 : 1);
      arm += branchPair(y, len, 1.3, .4, 1.1, false);
      if (len > 7) arm += twigs(y, len);
    }
    return centre(6) + rot6(arm);
  },
  simpleStellar: () => centre(8)
    + rot6('<polygon points="-3,-8 -4.5,-28 -2,-42 0,-47 2,-42 4.5,-28 3,-8" fill-opacity=".36"/>'
      + ln(0, -8, 0, -46, 1) + branchPair(-25, 4, 2, 1, 1.4, false)),
  plateDendrite: () => hex(17, .32) + hexLine(10, .85) + hex(4, .5)
    + rot6(ln(0, -4, 0, -17, .8) + taper(0, -17, 0, -44, 3.6, 1.3, 2.4) + ln(0, -17, 0, -46, 1)
      + branchPair(-25, 10, 2.4, .9, 1.8) + branchPair(-32, 8, 2.1, .8, 1.6) + branchPair(-38, 4.5, 1.7, .6, 1.2)),
  sectorEnds: () => centre(8)
    + rot6(taper(0, -8, 0, -25, 3.6, 3) + ln(0, -8, 0, -26, .9)
      + '<polygon points="0,-24 -12,-37 -9,-44 0,-47 9,-44 12,-37" fill-opacity=".32"/>'
      + ln(0, -26, 0, -46, 1) + ln(0, -28, -9.5, -39, .7) + ln(0, -28, 9.5, -39, .7) + ln(-6, -43, 6, -43, .45)),
  branchedPlates: () => centre(8)
    + rot6(taper(0, -8, 0, -42, 4.6, 3.4) + '<circle cx="0" cy="-43" r="2.6" fill-opacity=".38"/>' + ln(0, -8, 0, -45, 1)
      + DIR.map(([dx, dy]) => [[-15, 15], [-27, 12], [-37, 7]].map(([y, L]) =>
        taper(0, y, dx * L, y + dy * L, 2.6, 4) + ln(0, y, dx * L, y + dy * L, .7)).join('')).join('')),
  twelve: () => centre(6)
    + rot6(taper(0, -6, 0, -44, 3.6, 1.2, 2.4) + ln(0, -6, 0, -46, 1)
      + branchPair(-20, 8, 2, .8, 1.5) + branchPair(-30, 6, 1.8, .7, 1.3) + branchPair(-38, 3.5, 1.5, .6, 1))
    + rot6(taper(0, -6, 0, -33, 3, 1, 2) + ln(0, -6, 0, -35, .9)
      + branchPair(-18, 5, 1.7, .7, 1.2) + branchPair(-26, 3.5, 1.5, .6, 1), 30),
};
const TYPES = Object.keys(FLAKES);

let defsInstalled = false;
function installDefs() {
  if (defsInstalled) return;
  defsInstalled = true;
  const groups = TYPES.map(id => `<g id="fl-${id}" fill="currentColor" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round">${FLAKES[id]()}</g>`).join('');
  const holder = document.createElement('div');
  holder.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${groups}</defs></svg>`;
  document.body.appendChild(holder.firstElementChild);
}

function luminance(hex) {
  const c = hex.replace('#', '').match(/\w\w/g).map(x => parseInt(x, 16) / 255)
    .map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}

/**
 * Start snowfall inside `container` (position:relative, overflow:hidden).
 * mode: 'row' | 'screen'; color: background colour (#rrggbb); protect(): elements to keep clear.
 */
export function attachSnow(container, { mode = 'row', color = '#ffffff', protect = () => [] } = {}) {
  installDefs();
  const layer = document.createElement('div');
  layer.className = 'snow';
  layer.style.color = luminance(color) > 0.55 ? '#3d8bdf' : '#ffffff';   // blue flakes on light backgrounds
  container.insertBefore(layer, container.firstChild);

  const speed = mode === 'screen' ? SCREEN_SPEED : ROW_SPEED;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flakes = [];
  let dead = false;

  const size = () => ({ W: container.clientWidth, H: container.clientHeight });
  const isRow = mode !== 'screen';
  const pad = isRow ? 4 : HOLE_PAD;                    // rows: tighter clear zone around text

  // horizontal stretches not covered by text/buttons (rows: most flakes fall there)
  function freeSpans(W) {
    const r = container.getBoundingClientRect();
    const busy = protect().filter(Boolean).map(el => el.getBoundingClientRect()).filter(b => b.width)
      .map(b => [b.left - r.left - pad, b.right - r.left + pad]).sort((a, b) => a[0] - b[0]);
    const spans = [];
    let x = 0;
    busy.forEach(([a, b]) => { if (a > x) spans.push([x, a]); x = Math.max(x, b); });
    if (x < W) spans.push([x, W]);
    return spans.filter(([a, b]) => b - a > SIZE * 0.5);
  }

  function candidateX(W, spans) {
    if (isRow && spans.length && Math.random() < 0.8) {
      let k = Math.random() * spans.reduce((s, [a, b]) => s + b - a, 0);
      for (const [a, b] of spans) {
        if (k <= b - a) return a + k - SIZE / 2;
        k -= b - a;
      }
    }
    return -SIZE * .3 + Math.random() * Math.max(1, W - SIZE * .4);
  }

  function pickX(born, baseDuration, W) {
    // best candidate: the x farthest from flakes that started at about the same time
    const near = flakes.filter(fl => fl.born != null && Math.abs(fl.born - born) < baseDuration * 0.3).map(fl => fl.x);
    const spans = isRow ? freeSpans(W) : [];
    let best = 0, bestD = -1;
    for (let t = 0; t < 12; t++) {
      const x = candidateX(W, spans);
      const d = near.length ? Math.min(...near.map(n => Math.abs(n - x))) : Infinity;
      if (d > bestD) { bestD = d; best = x; }
    }
    return best;
  }

  function spawn(fl, progress) {
    if (dead) return;
    const { W, H } = size();
    const baseDuration = (H + SIZE) / speed;
    const duration = baseDuration * (0.9 + Math.random() * 0.2);
    const born = performance.now() - (progress || 0) * duration;
    fl.x = pickX(born, baseDuration, W);
    fl.born = born;
    fl.use.setAttribute('href', '#fl-' + TYPES[Math.floor(Math.random() * TYPES.length)]);
    fl.svg.style.left = fl.x + 'px';
    const A = SIZE * (0.25 + Math.random() * 0.45);
    const waves = 0.6 + Math.random() * 0.9;
    const ph = Math.random() * Math.PI * 2;
    const rot = (Math.random() < .5 ? -1 : 1) * (40 + Math.random() * 80);
    const kf = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const dx = A * (Math.sin(ph + t * waves * 2 * Math.PI) - Math.sin(ph));
      kf.push({ transform: `translate(${f(dx)}px, ${f(-SIZE + t * (H + SIZE))}px) rotate(${f(rot * t)}deg)` });
    }
    const a = fl.svg.animate(kf, { duration, easing: 'linear', fill: 'forwards' });
    fl.anim = a;
    if (progress) a.currentTime = progress * duration;
    if (reduce) { a.pause(); return; }            // Reduce Motion: flakes stay still
    a.onfinish = () => spawn(fl);
  }

  const { W, H } = size();
  const base = W * H / (SIZE * SIZE * 3.6);
  const count = isRow ? Math.max(4, Math.round(base * 1.35)) : Math.max(3, Math.round(base));   // rows: +35%
  Array.from({ length: count }, (_, i) => (i + Math.random()) / count)
    .sort(() => Math.random() - .5)
    .forEach(p => {
      const holder = document.createElement('div');
      holder.innerHTML = `<svg viewBox="-50 -50 100 100" xmlns="http://www.w3.org/2000/svg"><use/></svg>`;
      const svg = holder.firstElementChild;
      Object.assign(svg.style, { width: SIZE + 'px', height: SIZE + 'px' });
      layer.appendChild(svg);
      const fl = { svg, use: svg.firstElementChild };
      flakes.push(fl);
      spawn(fl, p);
    });

  // Clear zones around text and buttons: an SVG mask with blurred holes.
  function refreshMask() {
    if (dead) return;
    const r = container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const holes = protect().filter(Boolean).map(el => {
      const b = el.getBoundingClientRect();
      if (!b.width) return '';
      return `<rect x='${f(b.left - r.left - pad)}' y='${f(b.top - r.top - pad)}' width='${f(b.width + 2 * pad)}' height='${f(b.height + 2 * pad)}' rx='${isRow ? 6 : 10}' fill='black'/>`;
    }).join('');
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${f(r.width)}' height='${f(r.height)}'>`
      + `<defs><filter id='b' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='${isRow ? 2.5 : 4}'/></filter>`
      + `<mask id='m'><rect width='100%' height='100%' fill='white'/><g filter='url(#b)'>${holes}</g></mask></defs>`
      + `<rect width='100%' height='100%' fill='black' mask='url(#m)'/></svg>`;
    const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    layer.style.webkitMaskImage = url;
    layer.style.maskImage = url;
  }
  const ro = new ResizeObserver(refreshMask);
  ro.observe(container);
  refreshMask();

  return {
    el: container,
    refreshMask,
    destroy() {
      dead = true;
      ro.disconnect();
      flakes.forEach(fl => fl.anim && fl.anim.cancel());
      layer.remove();
    },
  };
}
