import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../js/state.js';

// Смена скина во время игры: профиль игрока обновляется в любой фазе.
test('handlePlayerJoin обновляет скин игрока и вне лобби', (t) => {
  const engine = new GameEngine({ roomCode: 'INGAME' });
  // GameEngine держит интервал тика: без destroy процесс тестов не завершится.
  t.after(() => engine.destroy());
  engine.handlePlayerJoin('p1', { name: 'Ann', avatar: './packs/media/avatars/animal-fox.jpg', color: '#f5c451', look: {} });
  engine.state.phase = 'board';
  engine.handlePlayerJoin('p1', {
    name: 'Ann',
    avatar: './packs/media/avatars/animal-cat.jpg',
    color: '#22c55e',
    look: { top: 'jacket-checked' }
  });
  const player = engine.state.players.find((p) => p.id === 'p1');
  assert.equal(player.avatar, './packs/media/avatars/animal-cat.jpg');
  assert.equal(player.color, '#22c55e');
  assert.equal(player.look.top, 'jacket-checked');
  assert.equal(engine.state.players.length, 1, 'существующий игрок не дублируется');
});
