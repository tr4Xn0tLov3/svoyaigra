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

test('выход ведущего не удаляет резервную копию, а помечает её; главный экран её не предлагает', () => {
  assert.match(src, /this\._markHostBackupExited\(\);/);
  assert.match(src, /_markHostBackupExited\(\) \{[\s\S]{0,300}exited: true/);
  assert.match(src, /recovery && !recovery\.exited \? this\._renderHostRecoveryCallout/);
  // В _leaveRoom резервную копию ведущего больше не удаляем.
  const leave = src.slice(src.indexOf('  _leaveRoom() {'), src.indexOf('  _applyCustomPackObject('));
  assert.doesNotMatch(leave, /removeItem\('si_host_room_backup'\)/);
});
