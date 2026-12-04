import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

test('игрок может войти в уже начатую игру: 0 очков, сразу в списке', (t) => {
  const engine = new GameEngine({ roomCode: 'LATE', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  engine.state.players.find((p) => p.id === 'p1').score = 800;
  engine.state.phase = 'question';
  engine.handlePlayerJoin('p2', { name: 'Новый' });
  const late = engine.state.players.find((p) => p.id === 'p2');
  assert.ok(late, 'новый игрок добавлен');
  assert.equal(late.score, 0);
  assert.equal(late.online, true);
  assert.equal(late.isSpectator ?? false, false);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, 800, 'очки старых игроков не меняются');
});
