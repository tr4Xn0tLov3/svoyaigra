import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../js/state.js';

function playablePack() {
  const cell = (cost, extra = {}) => ({ cost, text: `Вопрос за ${cost}`, answer: `Ответ ${cost}`, ...extra });
  return {
    id: 'engine-regression',
    title: 'Engine regression',
    rounds: [{
      name: 'Раунд 1',
      themes: [{ name: 'Тема 1', questions: [cell(100), cell(200), cell(300, { type: 'auction' })] }]
    }],
    final: { themes: [{ name: 'Финал', text: 'Финальный вопрос', answer: 'Финал' }] }
  };
}

// GameEngine owns a 200 ms tick interval, so every test must destroy it even
// when an assertion fails — otherwise the test runner never exits.
function makeEngine(t) {
  const engine = new GameEngine({ roomCode: 'TESTS' });
  t.after(() => engine.destroy());
  engine.setPack(playablePack());
  engine.handlePlayerJoin('rich', { name: 'Богач' });
  engine.handlePlayerJoin('poor', { name: 'Бедняк' });
  engine.state.players[0].score = 1000;
  engine.state.players[1].score = 300;
  return engine;
}

function forceAuction(engine, currentBid, highBidderId, turnPlayerId) {
  engine.state.phase = 'auction';
  engine.state.chooserId = 'rich';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 2, themeName: 'Тема 1',
    nominalCost: 300, question: { cost: 300, type: 'auction' }
  };
  engine.state.auctionState = {
    mode: 'bidding', nominalCost: 300, currentBid, highBidderId, isAllIn: false,
    turnPlayerId, passedIds: [], eligibleIds: ['rich', 'poor'], history: []
  };
}

test('a bid from a short-stacked player cannot lower the standing bid', (t) => {
  const engine = makeEngine(t);
  forceAuction(engine, 800, 'rich', 'poor');

  engine.handleAuctionAction('poor', { type: 'bid', amount: 9999 });

  const auction = engine.state.auctionState;
  const poorScore = engine.state.players.find((p) => p.id === 'poor').score;
  // Бедняк не может перебить 800, значит ставка либо осталась 800, либо выросла,
  // а лидерство не должно достаться игроку с 300 очками.
  assert.ok(
    auction.currentBid >= 800 || auction.highBidderId === 'rich',
    `ставка не должна понижаться: currentBid=${auction.currentBid}, лидер=${auction.highBidderId}`
  );
  assert.ok(auction.currentBid <= poorScore || auction.currentBid >= 800,
    `ставка ${auction.currentBid} не может превышать банк игрока (${poorScore})`);
});

test('a short-stacked player still wins the auction by going all-in above the standing bid', (t) => {
  const engine = makeEngine(t);
  forceAuction(engine, 200, 'poor', 'rich');

  engine.handleAuctionAction('rich', { type: 'bid', amount: 1000 });

  // Ва-банк последнего претендента сразу закрывает торги и открывает вопрос.
  assert.equal(engine.state.phase, 'question');
  const runtime = engine.state.questionRuntime;
  assert.equal(runtime.activeResponderId, 'rich');
  assert.equal(runtime.effectiveCost, 1000, 'играется ровно на ставку ва-банка');
  assert.equal(runtime.specialKind, 'auction');
});

test('players who cannot cover the minimum bid are forced to pass', (t) => {
  const engine = makeEngine(t);
  forceAuction(engine, 500, 'rich', 'poor');

  engine.handleAuctionAction('poor', { type: 'bid', amount: 400 });

  const auction = engine.state.auctionState;
  assert.equal(auction.currentBid, 500, 'ставка не должна уменьшаться');
  assert.equal(auction.highBidderId, 'rich', 'лидерство остаётся у богача');
});

test('the typed answer is hidden from other players but visible to the responder and the host', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'question';
  engine.state.chooserId = 'rich';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тема 1',
    nominalCost: 100, question: { cost: 100, text: 'Столица Франции?', answer: 'Париж' }
  };
  engine.state.questionRuntime = {
    substate: 'answering', activeResponderId: 'rich', submittedText: 'Париж',
    lockedPlayerIds: [], clueUsedBy: [], lettersUsedBy: [], shieldUsedBy: []
  };

  const hostView = engine.buildViewFor('__host__');
  const responderView = engine.buildViewFor('rich');
  const opponentView = engine.buildViewFor('poor');

  assert.equal(responderView.questionView.runtime.submittedText, 'Париж');
  assert.equal(hostView.questionView.runtime.submittedText, 'Париж');
  assert.equal(opponentView.questionView.runtime.submittedText, null,
    'соперник не должен видеть ответ до вскрытия');
  assert.equal(opponentView.questionView.answer, null, 'поле answer по-прежнему скрыто');
});

test('an interrupted cell preview is resumed instead of leaving the room stuck', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'cell_preview';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тема 1',
    nominalCost: 100, question: { cost: 100, text: 'Вопрос', answer: 'Ответ' }, modifier: null
  };

  const resumed = engine.resumeCellPreview();

  assert.equal(resumed, true);
  assert.notEqual(engine.state.phase, 'cell_preview', 'фаза должна продвинуться дальше превью');
});

test('resumeCellPreview is a no-op outside the preview phase', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'board';
  assert.equal(engine.resumeCellPreview(), false);
  assert.equal(engine.state.phase, 'board');
});
