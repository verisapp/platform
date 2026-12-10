// Site motion and interactions. Modelled on antseed.com: calm reveals,
// sliding tab chips, watercolour-wash picture unveils, dot-matrix canvases
// and a sticky scroll story. Everything respects prefers-reduced-motion.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Announcement bar ---------- */
const announce = document.querySelector('[data-announce]');
if (announce) {
  if (sessionStorage.getItem('veris-announce-closed')) announce.hidden = true;
  announce.querySelector('[data-announce-close]')?.addEventListener('click', () => {
    announce.hidden = true;
    sessionStorage.setItem('veris-announce-closed', '1');
  });
}

/* ---------- Tabs with a sliding chip or underline ---------- */
function moveChip(tablist) {
  const selected = tablist.querySelector('[aria-selected="true"]');
  if (!selected) return;
  tablist.style.setProperty('--chip-x', `${selected.offsetLeft}px`);
  tablist.style.setProperty('--chip-width', `${selected.offsetWidth}px`);
}

function selectTab(tablist, tab) {
  for (const other of tablist.querySelectorAll('[role="tab"]')) {
    const isSelected = other === tab;
    other.setAttribute('aria-selected', String(isSelected));
    other.tabIndex = isSelected ? 0 : -1;
    const panelId = other.getAttribute('aria-controls');
    if (panelId) document.getElementById(panelId).hidden = !isSelected;
  }
  moveChip(tablist);

  // Filter tabs show or hide tiles by group.
  const filter = tablist.dataset.filter;
  if (filter) {
    const group = tab.dataset.group;
    let index = 0;
    for (const tile of document.querySelectorAll(`[data-filter-target="${filter}"] > [data-group]`)) {
      const show = group === 'all' || tile.dataset.group === group;
      tile.hidden = !show;
      if (show) {
        // Restart the entry animation so filtered tiles stagger in again.
        tile.style.setProperty('--index', String(index++));
        tile.style.animation = 'none';
        void tile.offsetWidth;
        tile.style.animation = '';
      }
    }
  }
}

for (const tablist of document.querySelectorAll('[data-tabs]')) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tablist, tab));
    tab.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      next.focus();
      selectTab(tablist, next);
    });
  });
  // Wait for fonts so the chip measures the final text width.
  document.fonts.ready.then(() => {
    moveChip(tablist);
    tablist.setAttribute('data-ready', '');
  });
  new ResizeObserver(() => moveChip(tablist)).observe(tablist);
}

/* ---------- Fade-up reveals ---------- */
const revealObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('in');
    revealObserver.unobserve(entry.target);
  }
}, { rootMargin: '0px 0px -8% 0px' });
for (const element of document.querySelectorAll('[data-reveal]')) {
  if (reduceMotion) element.classList.add('in');
  else revealObserver.observe(element);
}

/* ---------- Hero: the painting resolves out of a field of pixels ---------- */
function pixelReveal(canvas) {
  const hero = canvas.parentElement;
  const context = canvas.getContext('2d');
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = hero.clientWidth;
  const height = hero.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);

  const cell = 9;
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  // Each cell clears at its own moment: lower cells first, with noise,
  // so the picture rises out of the dots like antseed's dithered intro.
  const thresholds = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      thresholds[row * columns + column] = (row / rows) * -0.55 + 0.55 + Math.random() * 0.45;
    }
  }
  const page = '#fcfcfc';
  const ink = ['#c9d3e4', '#aebcd6', '#dfe4ec'];
  const duration = 1300;
  const start = performance.now();

  function frame(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    context.clearRect(0, 0, width, height);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const remaining = thresholds[row * columns + column] - eased;
        if (remaining <= 0) continue;
        const x = column * cell;
        const y = row * cell;
        if (remaining > 0.12) {
          context.fillStyle = page;
          context.fillRect(x, y, cell, cell);
        } else {
          // Cells about to clear become small coloured dots.
          const size = Math.max(1.5, (remaining / 0.12) * (cell - 2));
          context.fillStyle = ink[(row + column) % ink.length];
          context.fillRect(x + (cell - size) / 2, y + (cell - size) / 2, size, size);
        }
      }
    }
    if (progress < 1) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

const heroCanvas = document.querySelector('[data-pixel-reveal]');
if (heroCanvas) {
  if (reduceMotion) heroCanvas.remove();
  else {
    const heroImage = heroCanvas.parentElement.querySelector('img');
    // Paint the cover immediately, start clearing once the painting has loaded.
    pixelRevealCover(heroCanvas);
    const begin = () => pixelReveal(heroCanvas);
    if (heroImage.complete) begin();
    else heroImage.addEventListener('load', begin, { once: true });
  }
}

/** Fills the hero with page colour before the image is ready, so nothing flashes. */
function pixelRevealCover(canvas) {
  const context = canvas.getContext('2d');
  canvas.width = canvas.parentElement.clientWidth;
  canvas.height = canvas.parentElement.clientHeight;
  context.fillStyle = '#fcfcfc';
  context.fillRect(0, 0, canvas.width, canvas.height);
}

/* ---------- Picture panels: watercolour-wash unveil ---------- */
function washReveal(panel) {
  const canvas = panel.querySelector('.wash');
  const context = canvas.getContext('2d');
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = panel.clientWidth;
  const height = panel.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);

  // Soft blots of page colour cover the panel and shrink away from one corner,
  // which reads like paint soaking into paper.
  const origin = { x: width * (0.2 + Math.random() * 0.6), y: height * 0.85 };
  const maxDistance = Math.hypot(width, height);
  const blots = [];
  const count = 70;
  for (let index = 0; index < count; index++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    blots.push({
      x, y,
      radius: 0.18 * maxDistance + Math.random() * 0.14 * maxDistance,
      delay: (Math.hypot(x - origin.x, y - origin.y) / maxDistance) * 700 + Math.random() * 220,
    });
  }
  const duration = 900;
  const start = performance.now();
  let started = false;

  function frame(now) {
    const elapsed = now - start;
    context.clearRect(0, 0, width, height);
    let alive = false;
    for (const blot of blots) {
      const local = Math.min(1, Math.max(0, (elapsed - blot.delay) / duration));
      if (local >= 1) continue;
      alive = true;
      const eased = 1 - Math.pow(1 - local, 2.2);
      const radius = blot.radius * (1 - eased);
      const gradient = context.createRadialGradient(blot.x, blot.y, radius * 0.55, blot.x, blot.y, radius);
      gradient.addColorStop(0, '#fcfcfc');
      gradient.addColorStop(1, '#fcfcfc00');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(blot.x, blot.y, radius, 0, Math.PI * 2);
      context.fill();
    }
    if (!started && elapsed > 250) {
      started = true;
      panel.dataset.unveil = 'run';
      startDemo(panel);
    }
    if (alive) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

/** Before a panel is revealed, its wash canvas is filled solid. */
function coverPanel(panel) {
  const canvas = panel.querySelector('.wash');
  canvas.width = panel.clientWidth;
  canvas.height = panel.clientHeight;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fcfcfc';
  context.fillRect(0, 0, canvas.width, canvas.height);
}

const unveilObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    unveilObserver.unobserve(entry.target);
    washReveal(entry.target);
  }
}, { threshold: 0.3 });

for (const panel of document.querySelectorAll('[data-unveil]')) {
  if (reduceMotion) {
    panel.querySelector('.wash')?.remove();
    panel.dataset.unveil = 'run';
    startDemo(panel, true);
  } else {
    coverPanel(panel);
    unveilObserver.observe(panel);
  }
}

/* ---------- Small product demos inside the windows ---------- */
function startDemo(panel, instant = false) {
  const rows = panel.querySelectorAll('.breach-row');
  rows.forEach((row, index) => setTimeout(() => row.classList.add('shown'), instant ? 0 : 900 + index * 420));

  const chart = panel.querySelector('[data-demo="chart"]');
  if (chart) {
    for (const path of chart.querySelectorAll('.draw')) path.style.setProperty('--length', String(Math.ceil(path.getTotalLength())));
    setTimeout(() => chart.classList.add('drawn'), instant ? 0 : 800);
  }

  const progress = panel.querySelector('.progress span');
  if (progress) setTimeout(() => progress.style.setProperty('--progress', '100%'), instant ? 0 : 800);
}

/* ---------- Dot-matrix canvases that slowly twinkle ---------- */
function dotMatrix(canvas) {
  const mode = canvas.dataset.dotMatrix; // "dark" or "light"
  const context = canvas.getContext('2d');
  const spacing = 10;
  let width = 0;
  let height = 0;
  let dots = [];

  function layout() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    dots = [];
    for (let y = spacing / 2; y < height; y += spacing) {
      for (let x = spacing / 2; x < width; x += spacing) {
        // Dots are dense at the edges and fade towards the middle, like antseed's frames.
        const edge = Math.min(x, width - x, y, height - y) / Math.min(width, height);
        const presence = mode === 'dark' ? 1 - Math.min(1, edge * 3.2) : 1 - Math.min(1, edge * 2.6);
        if (Math.random() > presence * 0.9) continue;
        dots.push({ x, y, base: 0.15 + presence * 0.5, phase: Math.random() * Math.PI * 2, speed: 0.3 + Math.random() * 0.9, accent: Math.random() < 0.035 });
      }
    }
  }

  let visible = false;
  let frameRequest = 0;
  function draw(time) {
    context.clearRect(0, 0, width, height);
    for (const dot of dots) {
      const twinkle = dot.accent ? 0.5 + 0.5 * Math.sin(time / 1000 * dot.speed + dot.phase) : 1;
      const alpha = dot.base * (dot.accent ? twinkle : 1);
      if (mode === 'dark') context.fillStyle = dot.accent ? `rgba(169,196,245,${alpha + 0.3})` : `rgba(140,150,165,${alpha * 0.45})`;
      else context.fillStyle = dot.accent ? `rgba(47,79,134,${alpha})` : `rgba(120,128,140,${alpha * 0.35})`;
      const size = dot.accent ? 2.4 : 1.8;
      context.fillRect(dot.x - size / 2, dot.y - size / 2, size, size);
    }
    if (visible && !reduceMotion) frameRequest = requestAnimationFrame(draw);
  }

  layout();
  draw(0);
  new ResizeObserver(() => { layout(); draw(performance.now()); }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frameRequest);
    if (visible && !reduceMotion) frameRequest = requestAnimationFrame(draw);
  }).observe(canvas);
}
for (const canvas of document.querySelectorAll('[data-dot-matrix]')) dotMatrix(canvas);

/* ---------- Sticky story: the active step drives the visual ---------- */
const story = document.querySelector('[data-story]');
if (story) {
  const steps = [...story.querySelectorAll('.story-step')];
  const layers = [...story.querySelectorAll('.story-layer')];
  const activate = (index) => {
    steps.forEach((step, stepIndex) => step.classList.toggle('active', stepIndex === index));
    layers.forEach((layer, layerIndex) => layer.classList.toggle('on', layerIndex === index));
  };
  const storyObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) activate(Number(entry.target.dataset.step));
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  for (const step of steps) storyObserver.observe(step);
}
