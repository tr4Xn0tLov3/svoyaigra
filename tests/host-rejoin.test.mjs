import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');

test('ведущий, открывший свою ссылку-приглашение, видит кнопку возврата в комнату', () => {
  // Экран игрока тоже показывает восстановление, если код совпадает с резервной копией.
  assert.match(src, /view === 'player'[\s\S]{0,400}ownRoom \? this\._renderHostRecoveryCallout\(recovery\) : ''/);
  assert.match(src, /recovery\.roomCode === joinRoom/);
  // Одна разметка кнопки на оба экрана.
  assert.equal((src.match(/id="btn-resume-host-room"/g) || []).length, 1);
  assert.match(src, /_renderHostRecoveryCallout\(recovery\) \{/);
});
