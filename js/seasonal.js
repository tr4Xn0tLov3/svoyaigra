// Сезонная тема: новогодний рескин с 1 декабря по 31 января (локальное время).
// Принудительно: ?theme=newyear или ?theme=classic (для проверки).

export function isNewYearSeason(date = new Date()) {
  const m = date.getMonth(); // 0-11
  return m === 11 || m === 0;
}

export function resolveTheme(search = (typeof location !== 'undefined' ? location.search : ''), date = new Date()) {
  const forced = new URLSearchParams(search).get('theme');
  if (forced === 'newyear') return 'newyear';
  if (forced === 'classic') return 'classic';
  return isNewYearSeason(date) ? 'newyear' : 'classic';
}

export function applySeasonalTheme() {
  const theme = resolveTheme();
  const root = document.documentElement;
  root.classList.toggle('theme-newyear', theme === 'newyear');
  root.classList.toggle('theme-classic', theme !== 'newyear');
  return theme;
}

// Снег: лёгкий canvas, пауза в фоновых вкладках (rAF сам останавливается).
export function startSnow(count = 90) {
  if (document.documentElement.dataset.snow === 'on') return;
  if (!document.documentElement.classList.contains('theme-newyear')) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.id = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  document.documentElement.dataset.snow = 'on';
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  const flakes = [];
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const spawn = (f, initial) => {
    f.x = Math.random() * w;
    f.y = initial ? Math.random() * h : -10;
    f.r = 0.8 + Math.random() * 2.2;
    f.vy = 0.35 + Math.random() * 0.9 + f.r * 0.12;
    f.vx = (Math.random() - 0.5) * 0.4;
    f.a = 0.45 + Math.random() * 0.5;
    f.phase = Math.random() * Math.PI * 2;
    return f;
  };
  resize();
  for (let i = 0; i < count; i++) flakes.push(spawn({}, true));
  window.addEventListener('resize', resize);
  let t = 0;
  const frame = () => {
    t += 0.01;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy;
      f.x += f.vx + Math.sin(t + f.phase) * 0.3;
      if (f.y > h + 6) spawn(f, false);
      if (f.x < -6) f.x = w + 6; else if (f.x > w + 6) f.x = -6;
      ctx.beginPath();
      ctx.fillStyle = `rgba(245, 250, 255, ${f.a})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Живой новогодний фон: картинка с домиком плюс анимированные слои поверх —
// свечение луны, дым из трубы, мерцающие окна, туман, звёзды и падающие звёзды.
// Слои лежат внутри сцены того же размера, что и картинка (cover, прижата к низу),
// поэтому всегда совпадают с нарисованными луной, трубой и окнами.
const NY_WINDOWS = [
  // x, y — центр окна в % от картинки; w, h — размер свечения; d — задержка мерцания
  [12.0, 62.2, 2.0, 3.4, 0.0], [14.1, 61.8, 1.5, 2.9, 1.3], [19.0, 61.8, 1.5, 2.9, 0.6],
  [23.4, 61.8, 1.5, 2.9, 2.1], [22.1, 63.4, 1.5, 4.0, 0.9], [12.4, 56.5, 1.3, 2.6, 1.7],
  [22.7, 55.8, 1.3, 2.6, 0.3]
];

export function startLiveScene() {
  const root = document.documentElement;
  if (root.dataset.liveScene === 'on') return;
  if (!root.classList.contains('theme-newyear')) return;
  root.dataset.liveScene = 'on';

  const scene = document.createElement('div');
  scene.className = 'ny-scene';
  scene.setAttribute('aria-hidden', 'true');

  const stars = [];
  // Звёзды только в небе: левая треть (кроме луны) и центр над горами.
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 34; i++) {
    let x, y;
    do { x = 2 + rnd() * 96; y = 1 + rnd() * 30; }
    while ((x < 26 && y < 26) || (x > 64 && x < 96 && y > 16));
    const size = rnd() < 0.18 ? 3 : (rnd() < 0.5 ? 2 : 1.4);
    stars.push(`<i style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--s:${size}px;--d:${(rnd() * 6).toFixed(2)}s;--t:${(2.6 + rnd() * 3.4).toFixed(2)}s"></i>`);
  }

  // Блёстки на снегу: нижняя часть картинки (сугробы).
  const glints = [];
  for (let i = 0; i < 26; i++) {
    const x = 2 + rnd() * 96;
    const y = 72 + rnd() * 26;
    glints.push(`<i style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--d:${(rnd() * 9).toFixed(2)}s;--t:${(4 + rnd() * 5).toFixed(2)}s;--s:${(0.5 + rnd() * 0.6).toFixed(2)}"></i>`);
  }
  // Гирлянда по карнизу домика: разноцветные лампочки, мигают волной.
  const bulbColors = ['#ffcf5a', '#ff5a5a', '#5ad1ff', '#7dff8a', '#ff9df0'];
  const bulbs = [];
  const BULBS = 22;
  for (let i = 0; i < BULBS; i++) {
    const t = i / (BULBS - 1);
    const x = 8.7 + t * (26.0 - 8.7);
    const y = 58.95 + Math.sin(t * Math.PI * 6) * 0.25; // лёгкий провис между крючками
    bulbs.push(`<i style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--c:${bulbColors[i % bulbColors.length]};--d:${(i * 0.18).toFixed(2)}s"></i>`);
  }
  // Облака: полупрозрачные клубы плывут по небу, часть проходит перед луной.
  const clouds = [
    // top %, ширина % сцены, длительность s, начальная фаза (0..1), прозрачность, тип формы
    [9, 26, 140, 0.18, 0.75, 'a'],
    [15, 20, 110, 0.62, 0.6, 'b'],
    [4, 30, 170, 0.45, 0.5, 'b'],
    [22, 24, 125, 0.9, 0.45, 'a'],
    [12, 18, 95, 0.05, 0.55, 'c']
  ].map(([top, w, dur, phase, op, kind]) => `<span class="ny-cloud-track" style="top:${top}%;--dur:${dur}s;--delay:${(-dur * phase).toFixed(1)}s"><i class="ny-cloud ny-cloud-${kind}" style="width:${w}%;--op:${op}"></i></span>`).join('');

  scene.innerHTML = `
    <div class="ny-scene-inner">
      <span class="ny-stars">${stars.join('')}</span>
      <span class="ny-shooting ny-shooting-1"></span>
      <span class="ny-shooting ny-shooting-2"></span>
      <span class="ny-moon-rays"></span>
      <span class="ny-moon-glow"></span>
      <span class="ny-moon-halo"></span>
      <span class="ny-sleigh"></span>
      ${clouds}
      <span class="ny-fog ny-fog-mountain"></span>
      <span class="ny-fog ny-fog-mountain ny-fog-b"></span>
      <span class="ny-smoke">${'<i></i>'.repeat(8)}</span>
      ${NY_WINDOWS.map(([x, y, w, h, d]) => `<span class="ny-window" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--d:${d}s"></span>`).join('')}
      <span class="ny-cabin-glow"></span>
      <span class="ny-garland">${bulbs.join('')}</span>
      <span class="ny-glints">${glints.join('')}</span>
      <span class="ny-fog ny-fog-ground"></span>
    </div>`;
  document.body.prepend(scene);
}
