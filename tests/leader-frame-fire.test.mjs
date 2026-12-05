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
  assert.match(app, /player-frame-ring-v9\.webp/);
  assert.equal(/player-frame-fire/.test(app), false, 'старый огонь удалён из разметки');
  assert.equal(/player-frame-fire/.test(css), false, 'старый огонь удалён из CSS');
  assert.ok(fs.existsSync(path.join(root, 'packs/media/ui/player-frame-ring-v9.webp')), 'ассет рамки на месте');
  assert.equal(fs.existsSync(path.join(root, 'packs/media/ui/player-frame-fire-v2.webp')), false, 'старый ассет удалён');
  // Оверлей не перехватывает клики и уходит за края карточки.
  assert.match(css, /\.player-podium > \.player-card-fire \{[^}]*pointer-events:none/);
  assert.match(css, /\.player-podium > \.player-card-fire \{[^}]*inset:0/);
});

test('the leader fire lies exactly on the player card and never leaves it', () => {
  const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
  const rule = css.match(/\.player-podium > \.player-card-fire \{[^}]*\}/)[0];
  assert.match(rule, /inset:0; overflow:hidden; border-radius:14px/, 'огонь не выходит за рамку карточки игрока');
  assert.doesNotMatch(rule, /mask|blur|gradient|border-image/, 'без масок и нарезки');
  assert.doesNotMatch(css, /\.player-podium:has\(> \.player-card-fire\)/, 'карточка лидера не поднимается над соседями');
  assert.match(css, /\.player-podium > \.player-card-fire img \{[^}]*inset:0;[^}]*width:100%; height:100%;/);
  assert.ok(fs.existsSync(path.join(root, 'tools/build-leader-fire.py')), 'скрипт сборки анимации в репозитории');
});

test('the leader fire frames have crisp flames: no translucent blurred glow layer', async () => {
  // В v4 внутрь шёл полупрозрачный тёмно-красный градиент («размытие»).
  // В v5 пиксель либо огонь, либо прозрачный — промежуточных значений мало.
  const { execFileSync } = await import('node:child_process');
  const file = path.join(root, 'packs/media/ui/player-frame-ring-v9.webp');
  assert.ok(fs.existsSync(file));
  assert.equal(fs.existsSync(path.join(root, 'packs/media/ui/player-frame-ring-v8.webp')), false, 'старый кадр удалён');
  let out;
  try {
    out = execFileSync('python3', ['-c', `
from PIL import Image
import numpy as np
im = Image.open(${JSON.stringify(file)}); im.seek(10)
a = np.array(im.convert('RGBA'))[:, :, 3]
vis = a[a > 0]
top = int((a[:24, 70:250] > 40).sum()) + int((a[-24:, 70:250] > 40).sum())
print(round(float(((vis > 20) & (vis < 235)).mean()), 3), im.n_frames, im.size[0], im.size[1], top)
`], { encoding: 'utf8' });
  } catch {
    return; // нет python/PIL — проверка ассета пропускается
  }
  const [semi, frames, w, h, top] = out.trim().split(/\s+/).map(Number);
  assert.equal(frames, 40, 'все кадры анимации на месте');
  assert.equal(w, 320); assert.equal(h, 400, 'кадр ровно по карточке, без полей наружу');
  assert.equal(top, 0, 'сверху и снизу огня нет — только по бокам');
  assert.ok(semi < 0.2, `полупрозрачных пикселей слишком много: ${semi}`);
});
