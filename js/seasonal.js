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

// Ёлки, которые слегка покачиваются: верхушки (в % от картинки 1672×941).
// [left, top, width, height, амплитуда в градусах, период в секундах, задержка]
const NY_TREES = [
  [0, 24, 7.5, 31, 0.55, 7.5, 0],        // большая ёлка слева
  [27, 45, 13, 19, 0.7, 6.2, -1.8],      // ёлки за домиком
  [66, 38.5, 15.5, 25, 0.6, 8.4, -3.1],  // лес справа у гор
  [84, 42, 9, 21, 0.6, 7.1, -2.4],       // средняя ёлка справа
  [89, 26.5, 11, 43, 0.5, 7.1, -2.4],    // большая ёлка справа (в такт со средней)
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

  scene.innerHTML = `
    <div class="ny-scene-inner">
      ${NY_TREES.map(([x, y, w, h, a, t, d]) => `<span class="ny-tree" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;background-size:${(10000 / w).toFixed(3)}% ${(10000 / h).toFixed(3)}%;background-position:${w >= 100 ? 0 : (x / (100 - w) * 100).toFixed(3)}% ${(y / (100 - h) * 100).toFixed(3)}%;--a:${a}deg;--t:${t}s;--d:${d}s"></span>`).join('')}
      <span class="ny-stars">${stars.join('')}</span>
      <span class="ny-shooting ny-shooting-1"></span>
      <span class="ny-shooting ny-shooting-2"></span>
      <span class="ny-moon-glow"></span>
      <span class="ny-clouds ny-clouds-a"></span>
      <span class="ny-clouds ny-clouds-b"></span>
      <span class="ny-fog ny-fog-mountain"></span>
      <span class="ny-fog ny-fog-mountain ny-fog-b"></span>
      <span class="ny-smoke">${'<i></i>'.repeat(8)}</span>
      ${NY_WINDOWS.map(([x, y, w, h, d]) => `<span class="ny-window" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--d:${d}s"></span>`).join('')}
      <span class="ny-cabin-glow"></span>
      <span class="ny-fog ny-fog-ground"></span>
    </div>`;
  document.body.prepend(scene);
}
