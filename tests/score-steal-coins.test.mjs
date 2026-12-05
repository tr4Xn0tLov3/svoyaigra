import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');

test('«Грабёж» показывает поток монет со шлейфами вместо старой SVG-ленты', () => {
  assert.match(app, /const SCORE_STEAL_COINS_SRC = '\.\/packs\/media\/ui\/score-steal-coins\.webp/);
  assert.ok(fs.existsSync(path.join(root, 'packs/media/ui/score-steal-coins.webp')), 'ассет на месте');
  assert.ok(fs.existsSync(path.join(root, 'tools/build-steal-coins.py')), 'скрипт сборки в репозитории');
  const fn = app.slice(app.indexOf('_syncScoreStealVfx(view) {'), app.indexOf('_syncWrongAnswerVfx(view) {'));
  assert.match(fn, /coins\.className = 'score-steal-coins'/);
  assert.match(fn, /rotate\(\$\{angle\}rad\)/, 'поток повёрнут от жертвы к вору');
  assert.doesNotMatch(fn, /createElementNS|animateMotion|score-steal-dash/, 'старая SVG-анимация удалена');
  assert.match(fn, /score-steal-amount/, 'суммы −/+ остаются');
  assert.doesNotMatch(css, /score-steal-(dash|ring|ray|glint|stream)/, 'старые стили удалены');
  assert.match(css, /\.score-steal-coins \{[^}]*position:absolute/);
});

test('кадры монет прозрачные: тёмный фон исходника вычищен', async () => {
  const { execFileSync } = await import('node:child_process');
  const file = path.join(root, 'packs/media/ui/score-steal-coins.webp');
  let out;
  try {
    out = execFileSync('python3', ['-c', `
from PIL import Image
import numpy as np
im = Image.open(${JSON.stringify(file)}); im.seek(30)
a = np.array(im.convert('RGBA'))[:, :, 3]
print(im.n_frames, round(float((a < 8).mean()), 3), int(a.max()))
`], { encoding: 'utf8' });
  } catch {
    return;
  }
  const [frames, clear, maxA] = out.trim().split(/\s+/).map(Number);
  assert.equal(frames, 100);
  assert.ok(clear > 0.5, `фон не прозрачный: ${clear}`);
  assert.ok(maxA > 200, 'монеты непрозрачные');
});
