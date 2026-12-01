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

test('фальстарт запускает свой таймер блокировки и виден остальным', () => {
  const engine = setup(3);
  engine.handleBuzz('p1');
  const rt = engine.state.questionRuntime;
  const until = rt.falseStartUntil.p1;
  assert.ok(until > Date.now(), 'игрок заблокирован сразу');
  assert.ok(until - Date.now() <= 3100, 'блокировка не дольше falseStartLockSec');
  const mine = engine.buildViewFor('p1');
  assert.ok(mine.questionView.runtime.falseStartRemainingMs > 0, 'сам игрок видит свой отсчёт');
  const other = engine.buildViewFor('p2');
  assert.ok(Number(other.questionView.runtime.falseStartUntil?.p1) > Date.now(), 'рамку красным видят все');
  assert.equal(other.questionView.runtime.substate, 'reading', 'фаза не меняется — ждём открытия кнопки');
  engine.destroy();
});

test('пока идёт фальстарт ответить нельзя, после — можно', async () => {
  const engine = setup(1);
  engine.handleBuzz('p1');
  engine.state.questionRuntime.substate = 'buzzing';
  engine.state.questionRuntime.buzzOpenedAt = Date.now();
  engine.handleBuzz('p1');
  assert.equal(engine.state.questionRuntime.activeResponderId, null, 'во время блокировки ответ запрещён');
  await new Promise((resolve) => setTimeout(resolve, 1150));
  engine.handleBuzz('p1');
  assert.equal(engine.state.questionRuntime.activeResponderId, 'p1', 'после блокировки кнопка работает');
  engine.destroy();
});

test('после открытия кнопки игрок отвечает сразу, без «фальстарта»', () => {
  const engine = setup(3);
  engine.state.questionRuntime.substate = 'buzzing';
  engine.state.questionRuntime.buzzOpenedAt = Date.now();
  engine.handleBuzz('p1');
  assert.equal(engine.state.questionRuntime.activeResponderId, 'p1', 'кнопка открыта — ответ принимается');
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

test('окно окончательного ответа короткое: по умолчанию 7 секунд, 0 — выключено', () => {
  const engine = setup(3);
  engine.state.timer = { kind: 'buzzing', running: true, durationMs: 0, startedAt: Date.now(), remainingMs: 0 };
  engine._handleTimerExpired('buzzing');
  const rt = engine.state.questionRuntime;
  assert.equal(rt.substate, 'final_answer', 'окно открывается сразу после «время вышло»');
  const windowMs = rt.finalAnswer.closesAt - rt.finalAnswer.openedAt;
  assert.ok(windowMs <= 7000, `окно не должно тянуться: ${windowMs} мс`);
  assert.equal(engine.state.timer.kind, 'final_answers', 'таймер окна стартует синхронно');
  engine.destroy();
});

test('супер-игра: ведущий может открыть ответы всех финалистов сразу', () => {
  const engine = setup(3);
  const fs = {
    finalistIds: ['p1', 'p2'],
    revealOrder: ['p1', 'p2'],
    revealCursor: 0,
    revealStep: 'hidden',
    bets: { p1: 100, p2: 200 },
    answers: { p1: { text: 'первый', locked: true }, p2: { text: 'второй', locked: true } },
    judgments: {},
    themes: [],
    turnIndex: 0
  };
  engine.state.finalState = fs;
  engine.state.phase = 'final_reveal';
  engine.pack.final = { name: 'F', themes: [{ name: 'T', text: 'q', answer: 'a' }] };
  engine.revealAllFinalistAnswers();
  assert.ok(fs.allAnswersOpened, 'флаг «все ответы открыты» выставлен');
  assert.ok(fs.judgments.p1.answerOpened && fs.judgments.p2.answerOpened, 'открыты оба');
  const view = engine.buildViewFor('p2');
  assert.equal(view.finalView.revealedData.p1.answerText, 'первый', 'игрок видит чужой ответ');
  assert.equal(view.finalView.revealedData.p1.bet, null, 'ставка при этом остаётся скрытой');
  assert.equal(view.finalView.correctAnswer, null, 'правильный ответ игрокам не утекает');
  engine.destroy();
});
