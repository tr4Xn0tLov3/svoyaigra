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
});

test('the leader fire is the original animation enlarged past the card and clipped to the player card', () => {
  const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
  const rule = css.match(/\.player-podium > \.player-card-fire \{[^}]*\}/)[0];
  assert.match(rule, /overflow:hidden; border-radius:14px/, 'огонь не выходит за рамку карточки игрока');
  assert.doesNotMatch(rule, /mask|blur|gradient|border-image/, 'без масок и нарезки');
  assert.match(css, /\.player-podium > \.player-card-fire img \{[^}]*inset:-6% -7%;[^}]*width:114%; height:112%; object-fit:fill;/, 'кадр увеличен и выходит за края');
});
