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
  // Свет на фоне — тот же кадр огня (синхронно), размытый в пятно света.
  assert.match(app, /<span class="player-card-firelight" aria-hidden="true"><img class="wide" src="\.\/packs\/media\/ui\/player-frame-ring-v9\.webp\?v=frame-ring-v9" alt=""><img class="near" src="\.\/packs\/media\/ui\/player-frame-ring-v9\.webp\?v=frame-ring-v9" alt=""><\/span>/);
  assert.match(css, /\.player-card-firelight img\.near \{[^}]*filter:blur\(/);
  // Персонаж-картинка: тёплый свет по силуэту, без обводки вокруг фигуры.
  assert.match(looks, /this\._syncFireLight\(stage, frame, stage\.dataset\.leaderFire === 'true'\)/);
  assert.match(looks, /look-firelight warm.*look-firelight glow/);
  assert.doesNotMatch(looks + css, /look-firelight rim|look-firelight\.rim/, 'обводки свечения вокруг персонажа нет');
  assert.match(css, /\.look-firelight\.warm \{[^}]*mix-blend-mode:soft-light/);
  assert.match(css, /\.player-podium > \.player-card-firelight \{[^}]*mix-blend-mode:screen/);
  assert.match(css, /\.player-podium\.leader-fire \.podium-score-card \{[^}]*animation:leader-firelight-score/);
  // 3D-персонажи: мерцающие точечные источники света по бокам.
  assert.match(three, /new THREE\.PointLight\('#ff8a2a'/);
  assert.match(three, /updateLeaderFireLight\(model,time\);\n\s*this\.renderer\.render/);
  assert.match(css, /prefers-reduced-motion:reduce\) \{[^}]*\.look-firelight-box \{ display:none; \}/);
});
