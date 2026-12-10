// Landing page extras: the moving token cards and the isometric layer diagram.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVG = 'http://www.w3.org/2000/svg';

/* ---------- Moving token cards ---------- */

// Plain names only where the ticker is unambiguous; other tokens show the symbol alone.
const NAMES = {
  AAPL: 'Apple', AMC: 'AMC', AMZN: 'Amazon', BABA: 'Alibaba', CRCL: 'Circle', GLD: 'Gold fund', GME: 'GameStop',
  GOOGL: 'Alphabet', META: 'Meta', MSTR: 'Strategy', MU: 'Micron', NVDA: 'Nvidia', PLTR: 'Palantir',
  QQQ: 'Nasdaq-100 fund', RDDT: 'Reddit', SPY: 'S&P 500 fund', TSLA: 'Tesla', TSM: 'TSMC', USO: 'Oil fund',
};
const MARK_COLOURS = ['#2f4f86', '#4a6aa6', '#26416f', '#5d7fb9', '#3b5c93'];

function tokenCard(symbol, info, index) {
  const since = new Date(info.first).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `<article class="token-card">
    <header><span class="token-mark" style="--mark:${MARK_COLOURS[index % MARK_COLOURS.length]}" aria-hidden="true">${symbol[0]}</span>
      <span class="token-hours">${info.hours.toLocaleString('en-US')} h</span></header>
    <div><h3>${NAMES[symbol] ?? symbol}</h3><div class="token-meta"><b>${symbol}</b><span>since ${since}</span></div></div>
  </article>`;
}

async function buildMarquee(marquee) {
  const coverage = await fetch('/data/prices/coverage.json').then((response) => response.json());
  const symbols = Object.keys(coverage).sort();
  const half = Math.ceil(symbols.length / 2);
  const rows = [symbols.slice(0, half), symbols.slice(half)];
  rows.forEach((list, rowIndex) => {
    const row = marquee.querySelector(`[data-marquee-row="${rowIndex}"]`);
    const cards = list.map((symbol, index) => tokenCard(symbol, coverage[symbol], index + rowIndex * 2)).join('');
    // Two copies side by side; the row slides by half its width and loops without a seam.
    row.innerHTML = cards + cards.replaceAll('<article class="token-card">', '<article class="token-card" aria-hidden="true">');
    row.style.setProperty('--marquee-time', `${list.length * 6.5}s`);
  });
}

const marquee = document.querySelector('[data-marquee]');
if (marquee) buildMarquee(marquee).catch((error) => console.error('Token cards:', error));

/* ---------- Isometric layer diagram ---------- */

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const SIZE = 210; // plate edge in plan units
const THICK = 14; // plate thickness
const ORIGIN = { x: 450, y: 56 };
// Height of each plate's top face; the report sits on top.
const LAYERS = [
  { id: 'data', z: -180, label: 'Data · trades + prices', texture: '/assets/paintings/wildflowers.jpg' },
  { id: 'engine', z: -90, label: 'Engine · replay', texture: '/assets/paintings/grassland.jpg' },
  { id: 'report', z: 0, label: 'Report · 7 checks', texture: '/assets/paintings/meadow.jpg' },
];
// Ground nodes. side: which front edge the wire leaves from; at: position along that edge (0..1);
// flow: 'down' when the layer sends to the node, 'up' when the node feeds the layer.
const NODES = [
  { id: 'owner', layer: 'report', label: 'You, the owner', side: 'left', at: 0.78, sx: 140, sy: 542, flow: 'down', local: true },
  { id: 'rules', layer: 'engine', label: 'Your rules', side: 'left', at: 0.35, sx: 60, sy: 476, flow: 'up', cluster: true, local: true },
  { id: 'agent', layer: 'data', label: 'Your agent', side: 'left', at: 0.64, sx: 240, sy: 574, flow: 'up', local: true },
  { id: 'prices', layer: 'data', label: 'Hourly prices', side: 'right', at: 0.62, sx: 665, sy: 574, flow: 'up' },
  { id: 'file', layer: 'report', label: 'Report file', side: 'right', at: 0.76, sx: 765, sy: 542, flow: 'down', local: true },
  { id: 'hash', layer: 'engine', label: 'Data hash', side: 'right', at: 0.42, sx: 845, sy: 476, flow: 'down' },
];
const CHECK_DOTS = [[0.22, 0.3], [0.42, 0.18], [0.62, 0.26], [0.3, 0.52], [0.52, 0.46], [0.72, 0.5], [0.46, 0.72]];

const project = (x, y, z) => [ORIGIN.x + (x - y) * COS, ORIGIN.y + (x + y) * SIN - z];
const points = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function element(name, attributes = {}, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
}

function drawPlate(svg, layer, index) {
  const group = element('g', { class: 'plate', 'data-layer': layer.id, tabindex: '-1' }, svg);
  const z = layer.z;
  const top = [project(0, 0, z), project(SIZE, 0, z), project(SIZE, SIZE, z), project(0, SIZE, z)];
  const left = [project(0, SIZE, z), project(SIZE, SIZE, z), project(SIZE, SIZE, z - THICK), project(0, SIZE, z - THICK)];
  const right = [project(SIZE, 0, z), project(SIZE, SIZE, z), project(SIZE, SIZE, z - THICK), project(SIZE, 0, z - THICK)];
  element('polygon', { class: 'side-left', points: points(left) }, group);
  element('polygon', { class: 'side-right', points: points(right) }, group);
  element('polygon', { class: 'top', points: points(top) }, group);

  // The painting lies on the plate, clipped to its top face.
  const clipId = `iso-clip-${index}`;
  const clip = element('clipPath', { id: clipId }, svg.querySelector('defs'));
  element('polygon', { points: points(top) }, clip);
  const minX = top[3][0];
  const minY = top[0][1];
  element('image', {
    class: 'texture', href: layer.texture, x: minX, y: minY, width: top[1][0] - minX, height: top[2][1] - minY,
    preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${clipId})`,
  }, group);

  // Label lying flat on the plate, along its front-left edge.
  const [lx, ly] = project(SIZE * 0.08, SIZE - 14, z);
  const label = element('text', { class: 'plate-label', transform: `matrix(${COS} ${SIN} ${-COS} ${SIN} ${lx} ${ly})` }, group);
  label.textContent = layer.label;

  if (layer.id === 'report') {
    for (const [u, v] of CHECK_DOTS) {
      const [cx, cy] = project(u * SIZE, v * SIZE, z);
      element('ellipse', { class: 'check-dot', cx, cy, rx: 4.2, ry: 2.6 }, group);
    }
  }
  return group;
}

function drawCube(parent, cx, topY, size, node, extraClass = '') {
  // cx, topY: centre of the cube's top face on screen.
  const half = size * COS;
  const quarter = size * SIN;
  const cube = element('g', { class: `cube ${extraClass}`.trim(), 'data-node': node.id, 'data-layer': node.layer }, parent);
  const t = [[cx, topY - quarter], [cx + half, topY], [cx, topY + quarter], [cx - half, topY]];
  element('polygon', { class: 'c-left', points: points([t[3], t[2], [cx, topY + quarter + size], [cx - half, topY + size]]) }, cube);
  element('polygon', { class: 'c-right', points: points([t[2], t[1], [cx + half, topY + size], [cx, topY + quarter + size]]) }, cube);
  element('polygon', { class: 'c-top', points: points(t) }, cube);
  const inner = t.map(([x, y]) => [cx + (x - cx) * 0.5, topY + (y - topY) * 0.5]);
  element('polygon', { class: 'c-inner', points: points(inner) }, cube);
  return cube;
}

function drawNode(svg, node) {
  const layer = LAYERS.find((item) => item.id === node.layer);
  const edgeInset = 8;
  const plan = node.side === 'left' ? [SIZE * node.at, SIZE - edgeInset] : [SIZE - edgeInset, SIZE * node.at];
  const [ax, ay] = project(plan[0], plan[1], layer.z);
  // Leave the plate along the iso axis toward the node, then drop straight down to it.
  const elbowY = ay + Math.abs(node.sx - ax) * Math.tan(Math.PI / 6);
  const d = `M${ax.toFixed(1)},${ay.toFixed(1)} L${node.sx.toFixed(1)},${elbowY.toFixed(1)} L${node.sx},${node.sy}`;
  const group = element('g', { class: 'wire-group', 'data-layer': node.layer }, svg);
  element('path', { class: 'wire', d }, group);
  element('path', { class: `wire-flow ${node.flow === 'up' ? 'up' : ''}`.trim(), d }, group);
  element('circle', { class: 'wire-end', cx: ax, cy: ay, r: 3 }, group);
  return group;
}

function drawGround(svg) {
  const group = element('g', { class: 'ground' }, svg);
  for (const node of NODES) {
    const extra = node.local ? 'local' : '';
    if (node.cluster) {
      // Three small cubes, one per rule.
      drawCube(group, node.sx - 22, node.sy + 14, 15, node, extra);
      drawCube(group, node.sx + 2, node.sy, 15, node, extra);
      drawCube(group, node.sx + 26, node.sy - 14, 15, node, extra);
      const text = element('text', { x: node.sx - 44, y: node.sy + 58, 'text-anchor': 'start' }, group);
      text.textContent = node.label;
    } else {
      drawCube(group, node.sx, node.sy, 34, node, extra);
      const text = element('text', { x: node.sx, y: node.sy + 64, 'text-anchor': 'middle' }, group);
      text.textContent = node.label;
    }
  }
}

function buildDiagram(root) {
  const svg = root.querySelector('[data-iso-svg]');
  element('defs', {}, svg);
  drawGround(svg);
  // Back to front: each plate, then its wires, so upper plates cover the wires of lower ones.
  LAYERS.forEach((layer, index) => {
    drawPlate(svg, layer, index);
    for (const node of NODES.filter((item) => item.layer === layer.id)) drawNode(svg, node);
  });
  // Ground cubes go last so wires end on top of them, not behind.
  svg.append(svg.querySelector('.ground'));

  const tabs = root.parentElement.querySelector('[data-iso-tabs]');
  const buttons = [...tabs.querySelectorAll('[role="tab"]')];
  const order = buttons.map((button) => button.dataset.layer);
  let current = 'report';
  let timer = null;
  let visible = false;
  const STEP_MS = 7000;

  function setLayer(id, { focus = false } = {}) {
    current = id;
    for (const button of buttons) {
      const selected = button.dataset.layer === id;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
      // Restart the progress bar animation on the newly selected tab.
      const bar = button.querySelector('.iso-bar span');
      bar.style.animation = 'none';
      void bar.offsetWidth;
      bar.style.animation = '';
    }
    for (const item of svg.querySelectorAll('.plate')) item.classList.toggle('active', item.dataset.layer === id);
    for (const item of svg.querySelectorAll('.wire-group')) {
      const on = item.dataset.layer === id;
      item.querySelector('.wire').classList.toggle('on', on);
      item.querySelector('.wire-flow').classList.toggle('on', on && !reduceMotion);
    }
    for (const item of svg.querySelectorAll('.cube')) item.classList.toggle('on', item.dataset.layer === id);
    for (const panel of root.querySelectorAll('[data-layer-panel]')) panel.hidden = panel.dataset.layerPanel !== id;
  }

  function schedule() {
    clearTimeout(timer);
    if (!visible || tabs.classList.contains('held') || reduceMotion) return;
    timer = setTimeout(() => {
      setLayer(order[(order.indexOf(current) + 1) % order.length]);
      schedule();
    }, STEP_MS);
  }

  // Any choice by the visitor stops the automatic tour.
  function choose(id, options) {
    tabs.classList.add('held');
    clearTimeout(timer);
    setLayer(id, options);
  }

  tabs.style.setProperty('--iso-time', `${STEP_MS}ms`);
  if (reduceMotion) tabs.classList.add('held');
  for (const button of buttons) button.addEventListener('click', () => choose(button.dataset.layer));
  tabs.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    choose(order[(order.indexOf(current) + step + order.length) % order.length], { focus: true });
  });
  svg.addEventListener('click', (event) => {
    const target = event.target.closest('.plate, .cube');
    if (target) choose(target.dataset.layer);
  });

  // Run the tour only while the diagram is on screen.
  new IntersectionObserver(([entry]) => {
    const wasVisible = visible;
    visible = entry.isIntersecting;
    if (visible && !wasVisible) { setLayer(current); schedule(); }
    if (!visible) clearTimeout(timer);
  }, { threshold: 0.35 }).observe(root);

  setLayer(current);
}

const iso = document.querySelector('[data-iso]');
if (iso) buildDiagram(iso);
