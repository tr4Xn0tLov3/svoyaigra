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
