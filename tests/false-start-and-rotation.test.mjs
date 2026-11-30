import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../js/state.js';

// Фальстарт: нажатие во время чтения блокирует кнопку на falseStartLockSec и
// ровно по истечении срока кнопка обязана вернуться. Раньше блокировка
// оставалась на весь вопрос, и игрок не мог ответить вообще.
function setup(lockSec) {
  const engine = new GameEngine({ roomCode: 'FS', onChange() {}, onSound() {} });
  engine.settings.falseStartLockSec = lockSec;
  engine.state.players.push({
    id: 'p1', name: 'Тест', score: 0, color: '#fff',
    hints: { fifty: 0, shield: 0, letters: 0, clue: 0 },
    stats: { buzzWins: 0, auctionsWon: 0 }
  });
  engine.state.players.push({
    id: 'p2', name: 'Второй', score: 0, color: '#000',
    hints: { fifty: 0, shield: 0, letters: 0, clue: 0 },
    stats: { buzzWins: 0, auctionsWon: 0 }
  });
  engine.pack = {
    rounds: [{ name: 'R', themes: [{ name: 'T', questions: [{ cost: 100, type: 'normal', text: 'вопрос', answer: 'ответ', hint: 'подсказка' }] }] }],
    final: { name: 'F', themes: [] }
  };
  engine.state.phase = 'question';
  engine.state.chooserId = 'p2';
  engine.state.roundIndex = 0;
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'T', nominalCost: 100, question: { type: 'normal', text: 'вопрос', answer: 'ответ' } };
  engine.state.questionRuntime = {
    substate: 'reading', readingReady: false, falseStartUntil: {},
    lockedPlayerIds: [], lateBuzzes: [], judgeAvailableAt: 0,
    activeResponderId: null, submittedText: null
  };
  return engine;
}

test('a false start locks the buzzer for exactly the configured time', () => {
  const engine = setup(1);
  engine.handleBuzz('p1');
  const until = engine.state.questionRuntime.falseStartUntil.p1;
  assert.ok(until > Date.now(), 'игрок должен быть заблокирован сразу');
  const view = engine.buildViewFor('p1');
  assert.ok(view.questionView.runtime.falseStartRemainingMs > 0, 'клиент должен получить остаток блокировки');
  engine.destroy();
});

test('the buzzer becomes usable again once the lock expires', async () => {
  const engine = setup(1);
  engine.handleBuzz('p1');
  // Пока идёт блокировка, ответить нельзя.
  engine.state.questionRuntime.substate = 'buzzing';
  engine.state.questionRuntime.buzzOpenedAt = Date.now();
  engine.handleBuzz('p1');
  assert.equal(engine.state.questionRuntime.activeResponderId, null, 'во время блокировки ответ запрещён');
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const view = engine.buildViewFor('p1');
  assert.equal(view.questionView.runtime.falseStartRemainingMs, 0, 'по истечении срока блокировка снимается');
  engine.handleBuzz('p1');
  assert.equal(engine.state.questionRuntime.activeResponderId, 'p1', 'после блокировки игрок снова может отвечать');
  engine.destroy();
});

test('a fresh game reshuffles the five cards of every theme', () => {
  const themes = [
    { name: 'A', questions: [1, 2, 3, 4, 5].map((n) => ({ text: `a${n}`, answer: `a${n}`, cost: n * 100, rotationGroup: `a${n}` })) },
    { name: 'B', questions: [1, 2, 3, 4, 5].map((n) => ({ text: `b${n}`, answer: `b${n}`, cost: n * 200, rotationGroup: `b${n}` })) }
  ];
  const pack = { rounds: [{ name: 'R', themes }], final: { themes: [] } };
  const signatures = new Set();
  for (let run = 0; run < 4; run += 1) {
    const engine = new GameEngine({ roomCode: 'R', onChange() {}, onSound() {} });
    engine.setPack(pack);
    engine._reshuffleQuestionsForNewGame();
    // цены остаются по возрастанию, набор карточек не меняется
    for (const theme of engine.pack.rounds[0].themes) {
      assert.deepEqual(theme.questions.map((q) => q.cost), [100, 200, 300, 400, 500].map((c) => (theme.name === 'A' ? c : c * 2)));
      assert.equal(new Set(theme.questions.map((q) => q.text)).size, 5);
    }
    signatures.add(JSON.stringify(engine.pack.rounds[0].themes.map((t) => t.questions.map((q) => q.text))));
    engine.destroy();
  }
  assert.ok(signatures.size > 1, 'за 4 партии порядок вопросов должен хотя бы раз измениться');
});
