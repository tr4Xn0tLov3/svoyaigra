import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../js/state.js';
import {
  OUTFIT_SLOTS,
  OUTFIT_ITEMS,
  emptyLook,
  normalizeLook,
  outfitIndex,
  outfitItem,
  describeLook
} from '../js/avatar-outfits.js';

test('каждый слот гардероба наполнен предметами', () => {
  assert.equal(OUTFIT_SLOTS.length, 6);
  for (const slot of OUTFIT_SLOTS) {
    const items = OUTFIT_ITEMS[slot.id];
    assert.ok(Array.isArray(items) && items.length >= 8, `${slot.id}: мало предметов`);
    assert.equal(new Set(items.map((item) => item.id)).size, items.length, `${slot.id}: повторяющиеся id`);
    for (const item of items) {
      assert.match(item.color, /^#[0-9a-f]{6}$/i, `${slot.id}/${item.id}: нет цвета`);
      assert.ok(item.shape, `${slot.id}/${item.id}: нет формы`);
      assert.ok(item.label, `${slot.id}/${item.id}: нет названия`);
    }
  }
});

test('normalizeLook отбрасывает неизвестные предметы и слоты', () => {
  const look = normalizeLook({ top: 'hoodie-red', bottom: 'нет-такого', hat: 42, extra: 'x' });
  assert.equal(look.top, 'hoodie-red');
  assert.equal(look.bottom, null);
  assert.equal(look.hat, null);
  assert.equal(look.extra, undefined);
  assert.deepEqual(normalizeLook(null), emptyLook());
  assert.deepEqual(normalizeLook('мусор'), emptyLook());
});

test('outfitIndex и outfitItem находят предмет, describeLook собирает подпись', () => {
  assert.equal(outfitIndex('glasses', 'sunglasses-black'), 0);
  assert.equal(outfitIndex('glasses', 'нет'), -1);
  assert.equal(outfitItem('hat', 'crown').label, 'Корона');
  assert.equal(outfitItem('hat', 'нет'), null);
  assert.equal(describeLook({ top: 'tee-white', hat: 'crown' }), 'Белая майка · Корона');
  assert.equal(describeLook(emptyLook()), '');
});

test('образ игрока доезжает до комнаты и попадает в состояние', () => {
  const engine = new GameEngine({ onChange: () => {}, onSound: () => {} });
  try {
    engine.handlePlayerJoin('p1', {
      name: 'Модник',
      avatar: './packs/media/avatars/animal-fox.jpg',
      color: '#f5c451',
      look: { top: 'jacket-denim', shoes: 'sneakers-white', hat: 'нет такой шапки' }
    });
    const player = engine.state.players.find((p) => p.id === 'p1');
    assert.equal(player.look.top, 'jacket-denim');
    assert.equal(player.look.shoes, 'sneakers-white');
    assert.equal(player.look.hat, null, 'неизвестный предмет не должен попадать в комнату');
    assert.equal(player.look.bottom, null);

    // Новый игрок без образа получает пустой гардероб, а не undefined.
    engine.handlePlayerJoin('p2', { name: 'Без одежды' });
    const plain = engine.state.players.find((p) => p.id === 'p2');
    assert.deepEqual(plain.look, emptyLook());

    // В лобби образ можно сменить — как и имя.
    engine.handlePlayerJoin('p1', { name: 'Модник', look: { top: 'hoodie-red' } });
    assert.equal(engine.state.players.find((p) => p.id === 'p1').look.top, 'hoodie-red');
  } finally {
    engine.destroy();
  }
});

test('образ не меняется посреди партии', () => {
  const engine = new GameEngine({ onChange: () => {}, onSound: () => {} });
  try {
    engine.handlePlayerJoin('p1', { name: 'Игрок', look: { top: 'tee-white' } });
    engine.state.phase = 'question';
    engine.handlePlayerJoin('p1', { name: 'Игрок', look: { top: 'suit-jacket' }, avatar: './packs/media/avatars/animal-cat.jpg' });
    const player = engine.state.players.find((p) => p.id === 'p1');
    assert.equal(player.look.top, 'tee-white', 'в середине партии гардероб не переключается');
  } finally {
    engine.destroy();
  }
});
