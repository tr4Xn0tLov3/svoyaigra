import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { GameEngine, MODIFIER_CATALOG, MODIFIER_IDS } = await import('../js/state.js');

// «Шулер» — модификатор-обёртка: игрок выбирает жертву, а вид пакости
// определяется переворотом карты уже после выбора. Проверяем, что до
// переворота вид неизвестен, после — применяется ровно то, что выпало.

function setup({ deck } = {}) {
  const engine = new GameEngine({ roomCode: 'SHUF', onChange: () => {}, onSound: () => {} });
  engine.handlePlayerJoin('actor', { name: 'Атакующий' });
  engine.handlePlayerJoin('victim', { name: 'Жертва' });
  engine.state.phase = 'nothing_personal';
  engine.state.chooserId = 'actor';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тема',
    nominalCost: 100, question: { cost: 100, text: 'Вопрос', answer: 'Ответ' },
  };
  engine.state.players[0].score = 1000;
  engine.state.players[1].score = 800;
  engine.state.modifierState = { kind: 'shuffler', actorId: 'actor' };
  if (deck) engine.shufflerDeck = () => deck;
  return engine;
}

test('the shuffler is a real modifier with its own sound file', () => {
  assert.ok(MODIFIER_IDS.includes('shuffler'));
  assert.ok(MODIFIER_CATALOG.shuffler.badge.includes('ШУЛЕР'));
  assert.ok(fs.existsSync(new URL('../packs/media/audio/effects/modifiers/shuffler-shuffle.mp3', import.meta.url)));
  const audio = fs.readFileSync(new URL('../js/audio.js', import.meta.url).pathname, 'utf8');
  assert.match(audio, /shuffler:\s*'shuffler-shuffle\.mp3'/);
});

test('the deck never contains the shuffler itself', () => {
  const engine = setup();
  try {
    for (let i = 0; i < 40; i++) {
      const drawn = engine.drawShufflerCard();
      assert.ok(drawn, 'колода не пустая');
      assert.notEqual(drawn, 'shuffler', 'шулер не может вытянуть сам себя');
      assert.ok(MODIFIER_CATALOG[drawn], 'выпадает только существующий модификатор');
    }
  } finally {
    engine.destroy();
  }
});

test('the card is revealed only after the victim is chosen, then the drawn curse applies', () => {
  const engine = setup({ deck: ['mud_screen'] });
  try {
    // До выбора жертвы вид пакости неизвестен.
    assert.equal(engine.state.modifierState.drawnKind, undefined);
    assert.equal(engine.state.activeCurse, null);

    engine.resolveNothingPersonal('actor', 'victim');

    assert.equal(engine.state.shuffleReveal.drawnKind, 'mud_screen');
    assert.equal(engine.state.shuffleReveal.targetName, 'Жертва');
    assert.equal(engine.state.activeCurse.kind, 'mud_screen');
    assert.equal(engine.state.activeCurse.targetId, 'victim');
    assert.equal(engine.state.activeCurse.wipesRequired, 8);
  } finally {
    engine.destroy();
  }
});

test('a drawn "nothing_personal" zeroes the victim through the shared blast path', () => {
  const engine = setup({ deck: ['nothing_personal'] });
  try {
    engine.resolveNothingPersonal('actor', 'victim');
    assert.equal(engine.state.shuffleReveal.drawnKind, 'nothing_personal');
    assert.ok(engine.state.pendingZeroOut, 'обнуление запущено');
    assert.equal(engine.state.pendingZeroOut.targetId, 'victim');
  } finally {
    engine.destroy();
  }
});

test('a drawn steal moves points from the victim to the shuffler', () => {
  const engine = setup({ deck: ['score_steal'] });
  try {
    const before = { actor: engine.state.players[0].score, victim: engine.state.players[1].score };
    engine.resolveNothingPersonal('actor', 'victim');
    assert.equal(engine.state.shuffleReveal.drawnKind, 'score_steal');
    assert.ok(engine.state.players[1].score < before.victim, 'у жертвы стало меньше');
    assert.ok(engine.state.players[0].score > before.actor, 'шулер получил очки');
  } finally {
    engine.destroy();
  }
});

test('no drawn card leaves the game stuck on the modifier stage', () => {
  // Баг из прода: после переворота карты вопрос не открывался, потому что
  // обнуление и грабёж не уходили в свою ветку и фаза оставалась прежней.
  const kinds = MODIFIER_IDS.filter((id) => id !== 'shuffler');
  for (const kind of kinds) {
    const engine = setup({ deck: [kind] });
    try {
      engine.resolveNothingPersonal('actor', 'victim');
      if (kind === 'nothing_personal') {
        assert.ok(engine.state.zeroOutEvent, `${kind}: нет события обнуления для анимации`);
        engine._finishPendingZeroOut(engine.state.pendingZeroOut.seq);
      }
      assert.equal(engine.state.phase, 'question', `${kind}: вопрос так и не открылся`);
      assert.ok(engine.state.questionRuntime, `${kind}: нет рантайма вопроса`);
      assert.equal(engine.state.modifierState, null, `${kind}: сцена модификатора не закрылась`);
    } finally {
      engine.destroy();
    }
  }
});

test('the shuffler cannot be aimed at itself in a two-player game', () => {
  const engine = setup({ deck: ['mute_player'] });
  try {
    engine.resolveNothingPersonal('actor', 'actor');
    assert.equal(engine.state.shuffleReveal, null, 'карта не переворачивалась');
    assert.equal(engine.state.activeCurse, null);
    assert.equal(engine.state.modifierState.kind, 'shuffler', 'сцена модификатора осталась ждать цель');
  } finally {
    engine.destroy();
  }
});
