import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const app = read('js/app.js');
const css = read('css/style.css');
const looks = read('js/standing-looks.js');
const three = read('js/avatars3d.js');

test('огонь лидера освещает персонажа, фон карточки и плашку счёта', () => {
  assert.match(app, /data-leader-fire="\$\{fireLeaderId === p\.id \? 'true' : 'false'\}"/, 'сцена знает, что рядом огонь');
  assert.match(app, /\$\{fireLeaderId === p\.id \? 'leader-fire' : ''\}/);
  assert.match(app, /<span class="player-card-firelight" aria-hidden="true"><\/span>/);
  // Персонаж-картинка: слои по силуэту и кайма по контуру.
  assert.match(looks, /this\._syncFireLight\(stage, frame, stage\.dataset\.leaderFire === 'true'\)/);
  assert.match(looks, /look-firelight side.*look-firelight rim left.*look-firelight rim right/);
  assert.match(css, /\.look-firelight\.rim \{[^}]*mask-composite:subtract/);
  assert.match(css, /\.player-podium > \.player-card-firelight \{[^}]*mix-blend-mode:screen/);
  assert.match(css, /\.player-podium\.leader-fire \.podium-score-card \{[^}]*animation:leader-firelight-score/);
  // 3D-персонажи: мерцающие точечные источники света по бокам.
  assert.match(three, /new THREE\.PointLight\('#ff8a2a'/);
  assert.match(three, /updateLeaderFireLight\(model,time\);\n\s*this\.renderer\.render/);
  assert.match(css, /prefers-reduced-motion:reduce\) \{[^}]*\.look-firelight-box \{ display:none; \}/);
});
