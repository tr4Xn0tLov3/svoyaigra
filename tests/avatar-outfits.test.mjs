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
import {
  LOOK_SLOTS,
  decodeLookKey,
  encodeLookKey,
  pickLookKey,
  buildLookCatalog
} from '../js/avatar-looks.js';

test('каждый слот гардероба наполнен предметами', () => {
  assert.equal(OUTFIT_SLOTS.length, 6);
  assert.deepEqual(OUTFIT_SLOTS.map((slot) => slot.id), ['top', 'bottom', 'shoes', 'neck', 'eyewear', 'headwear']);
  for (const slot of OUTFIT_SLOTS) {
    const items = OUTFIT_ITEMS[slot.id];
    assert.ok(Array.isArray(items) && items.length >= 4, `${slot.id}: мало предметов`);
    assert.equal(new Set(items.map((item) => item.id)).size, items.length, `${slot.id}: повторяющиеся id`);
    for (const item of items) {
      assert.match(item.color, /^#[0-9a-f]{6}$/i, `${slot.id}/${item.id}: нет цвета`);
      assert.ok(item.shape, `${slot.id}/${item.id}: нет формы`);
      assert.ok(item.label, `${slot.id}/${item.id}: нет названия`);
    }
  }
});

test('normalizeLook отбрасывает неизвестные предметы и слоты', () => {
  const look = normalizeLook({ top: 'hoodie-red', bottom: 'нет-такого', headwear: 42, extra: 'x' });
  assert.equal(look.top, 'hoodie-red');
  assert.equal(look.bottom, null);
  assert.equal(look.headwear, null);
  assert.equal(look.extra, undefined);
  assert.deepEqual(normalizeLook(null), emptyLook());
  assert.deepEqual(normalizeLook('мусор'), emptyLook());
});

test('outfitIndex и outfitItem находят предмет, describeLook собирает подпись', () => {
  assert.equal(outfitIndex('eyewear', 'aviators'), 0);
  assert.equal(outfitIndex('eyewear', 'нет'), -1);
  assert.equal(outfitItem('headwear', 'cap-front').label, 'Кепка вперёд');
  assert.equal(outfitItem('headwear', 'нет'), null);
  assert.equal(describeLook({ top: 'tee-white', headwear: 'cap-front' }), 'Белая футболка · Кепка вперёд');
  assert.equal(describeLook(emptyLook()), '');
});

test('образ игрока доезжает до комнаты и попадает в состояние', () => {
  const engine = new GameEngine({ onChange: () => {}, onSound: () => {} });
  try {
    engine.handlePlayerJoin('p1', {
      name: 'Модник',
      avatar: './packs/media/avatars/animal-fox.jpg',
      color: '#f5c451',
      look: { top: 'jacket-denim', shoes: 'sneakers-white', headwear: 'нет такой шапки' }
    });
    const player = engine.state.players.find((p) => p.id === 'p1');
    assert.equal(player.look.top, 'jacket-denim');
    assert.equal(player.look.shoes, 'sneakers-white');
    assert.equal(player.look.headwear, null, 'неизвестный предмет не должен попадать в комнату');
    assert.equal(player.look.bottom, null);
  } finally {
    engine.destroy?.();
  }
});

test('ключ образа кодируется и раскодируется шестью слотами', () => {
  const key = 'hoodie-red__jeans-blue__sneakers-white__chain-gold__aviators__cap-back';
  const look = decodeLookKey(key);
  assert.equal(look.top, 'hoodie-red');
  assert.equal(look.headwear, 'cap-back');
  assert.equal(encodeLookKey(look), key);
  assert.equal(decodeLookKey('слишком__коротко'), null);
});

test('конструктор подбирает готовый образ, даже если точного нет', () => {
  const keys = [
    'hoodie-red__jeans-blue__sneakers-white__chain-gold__aviators__cap-back',
    'tee-black__cargo-black__boots-combat__silver__none__beanie'
  ];
  // Точное совпадение — берём его.
  assert.equal(
    pickLookKey(keys, decodeLookKey(keys[0])),
    keys[0]
  );
  // Похожий образ (совпали верх, низ, обувь) — тоже валидный результат.
  assert.equal(
    pickLookKey(keys, { top: 'hoodie-red', bottom: 'jeans-blue', shoes: 'sneakers-white', neck: 'bandana', eyewear: 'sport', headwear: 'fedora' }),
    keys[0]
  );
  // Пустой каталог не должен ломать превью.
  assert.ok(pickLookKey([], { top: 'tee-white' }));
});

test('каталог слотов собирается только из реальных предметов образов', () => {
  const catalog = buildLookCatalog([
    'hoodie-red__jeans-blue__sneakers-white__chain-gold__aviators__cap-back',
    'hoodie-red__cargo-black__boots-combat__silver__none__beanie'
  ]);
  assert.deepEqual(catalog.top, ['hoodie-red']);
  assert.deepEqual(catalog.bottom, ['cargo-black', 'jeans-blue']);
  assert.deepEqual(catalog.eyewear, ['aviators'], 'none — это «ничего не надето», в выборе его нет');
  assert.equal(LOOK_SLOTS.length, 6);
});
