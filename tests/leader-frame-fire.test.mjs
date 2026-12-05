import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');

test('огонь лидера: рамка на всю карточку игрока, старого огня нет', () => {
  // Новый оверлей вставляется в карточку, а не в блок образа.
  assert.match(app, /fireLeaderId === p\.id \? '<span class="player-card-fire"/);
  assert.match(app, /player-frame-ring-v4\.webp/);
  assert.equal(/player-frame-fire/.test(app), false, 'старый огонь удалён из разметки');
  assert.equal(/player-frame-fire/.test(css), false, 'старый огонь удалён из CSS');
  assert.ok(fs.existsSync(path.join(root, 'packs/media/ui/player-frame-ring-v4.webp')), 'ассет рамки на месте');
  assert.equal(fs.existsSync(path.join(root, 'packs/media/ui/player-frame-fire-v2.webp')), false, 'старый ассет удалён');
  // Оверлей не перехватывает клики и уходит за края карточки.
  assert.match(css, /\.player-podium > \.player-card-fire \{[^}]*pointer-events:none/);
  assert.match(css, /\.player-podium > \.player-card-fire \{[^}]*inset:0/);
  assert.match(css, /\.player-podium > \.player-card-fire \{[^}]*border-radius:14px/);
  // Мягкий внутренний край даёт маска из градиентов (см. тест ниже).
  assert.match(css, /\.player-podium > \.player-card-fire \{[^}]*mask-image:/);
});

test('the leader fire is a thin band with a crisp rounded-rectangle inner edge', () => {
  const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
  const rule = css.match(/\.player-podium > \.player-card-fire \{[^}]*\}/)[0];
  assert.match(rule, /border-image:url\("\.\.\/packs\/media\/ui\/player-frame-ring-v4\.webp[^"]*"\) 64 \/ var\(--fire-w\)/, 'кадры режутся по 9 частям');
  assert.match(rule, /--fire-w:34px/, 'полоса огня тонкая');
  assert.match(rule, /mask-image:url\("data:image\/svg\+xml/, 'внутренний край — скруглённый прямоугольник');
  assert.doesNotMatch(rule, /feGaussianBlur|radial-gradient|linear-gradient/, 'без размытия и без овала');
  assert.match(css, /\.player-podium > \.player-card-fire img \{ display:none; \}/);
});
