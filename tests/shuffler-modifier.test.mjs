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
  engine.state.modifierState = { kind: 'shuffler', actorId: 'actor', selfOnly: true, targetId: 'actor' };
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

test('the card is revealed on the draw itself, then the drawn curse lands on the drawer', () => {
  const engine = setup({ deck: ['mud_screen'] });
  try {
    // До переворота вид пакости неизвестен.
    assert.equal(engine.state.modifierState.drawnKind, undefined);
    assert.equal(engine.state.activeCurse, null);

    engine.resolveNothingPersonal('actor', 'actor');

    assert.equal(engine.state.shuffleReveal.drawnKind, 'mud_screen');
    assert.equal(engine.state.shuffleReveal.targetName, 'Атакующий');
    assert.equal(engine.state.activeCurse.kind, 'mud_screen');
    assert.equal(engine.state.activeCurse.targetId, 'actor', 'пакость легла на того, кто тянул');
    assert.equal(engine.state.activeCurse.wipesRequired, 8);
  } finally {
    engine.destroy();
  }
});

test('a drawn "nothing_personal" zeroes the drawer through the shared blast path', () => {
  const engine = setup({ deck: ['nothing_personal'] });
  try {
    // Щит снимаем: нас интересует ветка обнуления, а не защита от неё.
    engine.privateNothingPersonalShields.clear();
    engine.resolveNothingPersonal('actor', 'actor');
    assert.equal(engine.state.shuffleReveal.drawnKind, 'nothing_personal');
    assert.ok(engine.state.pendingZeroOut, 'обнуление запущено');
    assert.equal(engine.state.pendingZeroOut.targetId, 'actor');
  } finally {
    engine.destroy();
  }
});

test('a drawn steal moves points from the chosen victim to the shuffler', () => {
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
  // Слот-машина в колоду шулера не входит: у неё свой поток (ставка → барабан → вопрос).
  const kinds = MODIFIER_IDS.filter((id) => id !== 'shuffler' && id !== 'slot_machine');
  for (const kind of kinds) {
    const engine = setup({ deck: [kind] });
    try {
      engine.resolveNothingPersonal('actor', 'actor');
      if (kind === 'nothing_personal') {
        assert.ok(engine.state.zeroOutEvent, `${kind}: нет события обнуления для анимации`);
        engine._finishPendingZeroOut(engine.state.pendingZeroOut.seq);
      } else {
        // Карта висит перевёрнутой: вопрос открывается только после паузы,
        // иначе переворот и слёт карт никто не успевает увидеть.
        assert.ok(engine.state.shuffleRevealPending, `${kind}: карта не задержалась на экране`);
        assert.equal(engine.state.modifierState?.drawnKind, kind, `${kind}: карта не перевёрнута`);
        assert.ok(engine.state.shuffleDrawnAt, `${kind}: нет отметки момента переворота`);
        assert.equal(engine.state.phase, 'nothing_personal', `${kind}: сцена закрылась раньше времени`);
        engine.finishShuffleReveal();
      }
      assert.equal(engine.state.phase, 'question', `${kind}: вопрос так и не открылся`);
      assert.ok(engine.state.questionRuntime, `${kind}: нет рантайма вопроса`);
      assert.equal(engine.state.shuffleRevealPending, false, `${kind}: пауза карты не снята`);
      assert.equal(engine.state.modifierState, null, `${kind}: сцена модификатора не закрылась`);
    } finally {
      engine.destroy();
    }
  }
});

test('the shuffler lands on the player who drew it, not on a chosen victim', () => {
  const engine = setup({ deck: ['mute_player'] });
  try {
    engine._enterModifierPhase('shuffler');
    assert.equal(engine.state.modifierState.selfOnly, true, 'жертву до переворота не выбирают');
    engine.resolveNothingPersonal('actor', null);
    assert.equal(engine.state.activeCurse.kind, 'mute_player');
    assert.equal(engine.state.activeCurse.targetId, 'actor', 'эффект достался тому, кто тянул');
    assert.equal(engine.state.shuffleReveal.onSelf, true);
  } finally {
    engine.destroy();
  }
});

test('a drawn steal still lets the drawer aim at an opponent', () => {
  const engine = setup({ deck: ['score_steal'] });
  try {
    engine.resolveNothingPersonal('actor', 'victim');
    assert.ok(!engine.state.activeCurse, 'кража не проклятие, а перенос очков');
    assert.ok(engine.state.players[1].score < 800, 'у выбранного соперника стало меньше');
    assert.ok(engine.state.players[0].score > 1000, 'тянувший забрал очки');
  } finally {
    engine.destroy();
  }
});

test('a second draw on an already revealed card is ignored (no double curse, no timer restart)', () => {
  const engine = setup({ deck: ['mute_player'] });
  try {
    engine.resolveNothingPersonal('actor', 'actor');
    const reveal = engine.state.shuffleReveal;
    const timer = engine._shuffleRevealTimer;
    engine.shufflerDeck = () => ['upside_down'];
    engine.resolveNothingPersonal('actor', 'actor');
    assert.equal(engine.state.shuffleReveal.seq, reveal.seq, 'карта не перевернулась второй раз');
    assert.equal(engine.state.activeCurse.kind, 'mute_player', 'вторая пакость не наложилась');
    assert.equal(engine._shuffleRevealTimer, timer, 'таймер сцены не перезапущен');
  } finally {
    engine.destroy();
  }
});

test('a drawn "nothing_personal" opens the question exactly once — after the blast', async () => {
  const engine = setup({ deck: ['nothing_personal'] });
  try {
    engine.privateNothingPersonalShields.clear();
    let entries = 0;
    const original = engine._proceedToCellQuestion.bind(engine);
    engine._proceedToCellQuestion = (...args) => { entries += 1; return original(...args); };
    engine.resolveNothingPersonal('actor', 'actor');
    // Клиенты запускают огненную рамку и взрыв только при resolving и совпадающей цели.
    assert.equal(engine.state.modifierState.resolving, true);
    assert.equal(engine.state.modifierState.targetId, engine.state.zeroOutEvent.targetId);
    assert.equal(engine.state.shuffleRevealPending, false, 'таймер карты не дублирует взрыв');
    assert.equal(engine._shuffleRevealTimer ?? null, null);
    engine._finishPendingZeroOut(engine.state.pendingZeroOut.seq);
    assert.equal(engine.state.phase, 'question');
    assert.equal(engine.state.players[0].score, 0, 'тянувший обнулён');
    assert.equal(entries, 1, 'вопрос открыт один раз');
  } finally {
    engine.destroy();
  }
});

test('a late zero-out never re-enters a question that is already running', () => {
  const engine = setup({ deck: ['nothing_personal'] });
  try {
    engine.privateNothingPersonalShields.clear();
    engine.resolveNothingPersonal('actor', 'actor');
    const seq = engine.state.pendingZeroOut.seq;
    // Вопрос уже открыт другим путём и идёт полным ходом.
    engine.state.modifierState = null;
    engine._proceedToCellQuestion(true);
    const runtime = engine.state.questionRuntime;
    runtime.substate = 'buzzing';
    engine._finishPendingZeroOut(seq);
    assert.equal(engine.state.questionRuntime, runtime, 'рантайм вопроса не пересоздан');
    assert.equal(engine.state.questionRuntime.substate, 'buzzing');
  } finally {
    engine.destroy();
  }
});

test('a shield on a drawn "nothing_personal" closes the modifier scene', () => {
  const engine = setup({ deck: ['nothing_personal'] });
  try {
    engine.privateNothingPersonalShields.add('actor');
    engine.resolveNothingPersonal('actor', 'actor');
    assert.equal(engine.state.phase, 'question');
    assert.equal(engine.state.modifierState, null);
  } finally {
    engine.destroy();
  }
});

test('the client draw guard is per scene and expires, so the next shuffler is drawable without a rejoin', () => {
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url).pathname, 'utf8');
  assert.doesNotMatch(app, /_shufflerDrawnLocally/, 'вечный флаг «уже тянул» убран');
  assert.match(app, /_shufflerDrawSent = \{ key: sceneKey, at: Date\.now\(\) \}/);
  assert.match(app, /SHUFFLER_DRAW_RETRY_MS/);
});

test('the host can skip the shuffler before the card is drawn, but not after', () => {
  const engine = setup({ deck: ['mute_player'] });
  try {
    assert.equal(engine.canSkipModifier('actor'), false, 'игрок не пропускает');
    assert.equal(engine.canSkipModifier('__host__'), true, 'до переворота ведущий может пропустить');
    assert.equal(engine.skipModifier('__host__'), true);
    assert.equal(engine.state.phase, 'question');
    assert.equal(engine.state.modifierState, null);
  } finally {
    engine.destroy();
  }
  const drawn = setup({ deck: ['mute_player'] });
  try {
    drawn.resolveNothingPersonal('actor', 'actor');
    assert.equal(drawn.canSkipModifier('__host__'), false, 'перевёрнутую карту не отменить');
    assert.equal(drawn.skipModifier('__host__'), false);
    assert.equal(drawn.state.activeCurse.kind, 'mute_player');
  } finally {
    drawn.destroy();
  }
});

test('the host skip button is styled like the other buttons and sits under the card', () => {
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url).pathname, 'utf8');
  assert.match(app, /class="btn btn-secondary btn-lg" data-skip-modifier/);
  assert.match(app, /canSkipModifier\?\.\('__host__'\)/, 'кнопка видна, только когда пропуск возможен');
  const css = fs.readFileSync(new URL('../css/style.css', import.meta.url).pathname, 'utf8');
  assert.match(css, /\.modifier-stage-wrap \{[^}]*flex-direction: column/);
});

test('the mud curse no longer draws the round splash over the victim avatar', () => {
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url).pathname, 'utf8');
  assert.doesNotMatch(app, /curse-avatar-overlay|mud-victim-red/);
  assert.match(app, /player-frame-splat/, 'клякса по рамке осталась');
});
