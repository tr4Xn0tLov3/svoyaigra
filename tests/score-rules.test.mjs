import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(t, scores = { p1: 0, p2: 0 }) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  const banners = [];
  engine._banner = (text) => banners.push(text);
  for (const id of Object.keys(scores)) engine.handlePlayerJoin(id, { name: `Игрок ${id}` });
  engine.state.players.forEach((p) => { p.score = scores[p.id]; });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); clearTimeout(engine._cellPreviewTimeout); });
  engine.banners = banners;
  return engine;
}

// Имитируем вопрос, на который первым нажал responderId.
function askAndAnswer(engine, responderId, correct, { firstId = responderId } = {}) {
  engine.state.phase = 'question';
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тест', nominalCost: 300, question: { cost: 300, text: 'Q', answer: 'A' } };
  engine.state.questionRuntime = {
    substate: 'answering', specialKind: null, effectiveCost: 300,
    activeResponderId: responderId, firstResponderId: firstId,
    lockedPlayerIds: [], falseStartUntil: {}, lateBuzzes: [], publicHintRevealed: false,
    clueUsedBy: [], lettersUsedBy: [], shieldUsedBy: [], shieldChoiceBy: [], npShieldUsedBy: [],
    judgeAvailableAt: 0
  };
  engine.judgeCurrentAnswer(correct);
}

test('серия верных ответов растёт и сбрасывается ошибкой', (t) => {
  const engine = makeEngine(t);
  askAndAnswer(engine, 'p1', true);
  askAndAnswer(engine, 'p1', true);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').streak, 2);
  askAndAnswer(engine, 'p1', false);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').streak, 0);
});

test('пять верных подряд первым нажавшим дают кляп на следующий вопрос', (t) => {
  const engine = makeEngine(t);
  for (let i = 0; i < 4; i += 1) askAndAnswer(engine, 'p1', true);
  assert.deepEqual(engine.state.nextMuteIds || [], [], 'после четырёх кляпа ещё нет');
  askAndAnswer(engine, 'p1', true);
  assert.deepEqual(engine.state.nextMuteIds, ['p1']);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').firstStreak, 0, 'счётчик сбрасывается после кляпа');
});

test('верный ответ не первым не продолжает серию первым', (t) => {
  const engine = makeEngine(t);
  for (let i = 0; i < 4; i += 1) askAndAnswer(engine, 'p1', true);
  askAndAnswer(engine, 'p1', true, { firstId: 'p2' });
  assert.equal(engine.state.players.find((p) => p.id === 'p1').firstStreak, 0);
  assert.deepEqual(engine.state.nextMuteIds || [], []);
});

test('отстающий на 5000+ от среднего получает +50% за верный ответ', (t) => {
  const engine = makeEngine(t, { p1: 20000, p2: 0, p3: 0 });
  askAndAnswer(engine, 'p2', true);
  const p2 = engine.state.players.find((p) => p.id === 'p2');
  assert.equal(p2.score, 450, '300 номинала + 150 бонуса');
  assert.equal(p2.catchUpTag, true);
  assert.equal(engine.state.questionRuntime.lastJudgment.catchUpBonus, 150);
});

test('без отставания бонуса нет, а отставание меньше 5000 не считается', (t) => {
  const engine = makeEngine(t, { p1: 9000, p2: 0, p3: 0 });
  askAndAnswer(engine, 'p2', true);
  assert.equal(engine.state.players.find((p) => p.id === 'p2').score, 300, 'средний 3000, отставание 3000: без бонуса');
});

test('пять ошибок дают щит, счётчик обнуляется', (t) => {
  const engine = makeEngine(t);
  const p1 = engine.state.players.find((p) => p.id === 'p1');
  const before = p1.hints.shield;
  for (let i = 0; i < 4; i += 1) askAndAnswer(engine, 'p1', false);
  assert.equal(p1.wrongCount, 4);
  assert.equal(p1.hints.shield, before, 'щита после четырёх ошибок ещё нет');
  askAndAnswer(engine, 'p1', false);
  assert.equal(p1.wrongCount, 0);
  assert.equal(p1.hints.shield, before + 1);
});

test('божественная кара: плюсы теряют 25%, минусы не трогаем', (t) => {
  const engine = makeEngine(t, { p1: 100, p2: 201, p3: -40 });
  assert.equal(engine.divineCurse('p1'), false, 'только ведущий');
  assert.equal(engine.divineCurse('__host__'), true);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, 75);
  assert.equal(engine.state.players.find((p) => p.id === 'p2').score, 150);
  assert.equal(engine.state.players.find((p) => p.id === 'p3').score, -40);
});

test('обмен очками: только ведущий, меняет счёт двух игроков', (t) => {
  const engine = makeEngine(t, { p1: 500, p2: -100 });
  assert.equal(engine.swapScores('p1', 'p1', 'p2'), false);
  assert.equal(engine.swapScores('__host__', 'p1', 'p1'), false);
  assert.equal(engine.swapScores('__host__', 'p1', 'p2'), true);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, -100);
  assert.equal(engine.state.players.find((p) => p.id === 'p2').score, 500);
});

test('ручная правка очков ведущим показывает баннер', (t) => {
  const engine = makeEngine(t, { p1: 100 });
  engine.adjustScore('p1', 200, false);
  assert.match(engine.banners.at(-1), /Ведущий добавил 200 очков у игрока Игрок p1/);
  engine.adjustScore('p1', 0, true);
  assert.match(engine.banners.at(-1), /Ведущий установил Игрок p1: 0 очков/);
});

test('титул «лох» появляется в конце раунда у игрока в минусе и снимается при выходе', (t) => {
  const engine = makeEngine(t, { p1: -300, p2: 100 });
  engine.state.phase = 'board';
  engine.advanceRoundOrFinal();
  assert.equal(engine.state.players.find((p) => p.id === 'p1').lohTitle, true);
  assert.equal(engine.state.players.find((p) => p.id === 'p2').lohTitle, false);
  engine.adjustScore('p1', 300, false);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').lohTitle, false, 'вышел из минуса');
});

test('журнал очков записывает верный ответ, ошибку и ручную правку', (t) => {
  const engine = makeEngine(t, { p1: 0, p2: 0 });
  askAndAnswer(engine, 'p1', true);
  askAndAnswer(engine, 'p1', false);
  engine.adjustScore('p2', 100, false);
  const log = engine.state.eventLog;
  assert.equal(log.length, 3);
  assert.equal(log[0].reason, 'верный ответ');
  assert.equal(log[0].delta, 300);
  assert.equal(log[1].reason, 'ошибка');
  assert.equal(log[2].playerId, 'p2');
  assert.equal(log[2].delta, 100);
});

test('апелляция: принятие возвращает очки, вторую апелляцию на то же решение подать нельзя', (t) => {
  const engine = makeEngine(t, { p1: 0, p2: 0 });
  askAndAnswer(engine, 'p1', true);
  const p1 = engine.state.players.find((p) => p.id === 'p1');
  assert.equal(p1.score, 300);
  assert.equal(engine.requestAppeal('p2'), false, 'чужое решение не оспорить');
  assert.equal(engine.requestAppeal('p1'), true);
  assert.equal(engine.requestAppeal('p1'), false, 'одна апелляция на решение');
  assert.equal(engine.resolveAppeal('p1', true), false, 'решает только ведущий');
  assert.equal(engine.resolveAppeal('__host__', true), true);
  assert.equal(p1.score, 0, 'очки возвращены');
  assert.equal(engine.state.questionRuntime.lastJudgment.appealed, true);
});

test('апелляция отклонена: очки остаются', (t) => {
  const engine = makeEngine(t, { p1: 0, p2: 0 });
  askAndAnswer(engine, 'p1', false);
  const p1 = engine.state.players.find((p) => p.id === 'p1');
  const after = p1.score;
  engine.requestAppeal('p1');
  engine.resolveAppeal('__host__', false);
  assert.equal(p1.score, after);
  assert.equal(engine.state.appeal, null);
});

test('ачивка «первый верный» выдаётся один раз', (t) => {
  const engine = makeEngine(t);
  askAndAnswer(engine, 'p1', true);
  askAndAnswer(engine, 'p1', true);
  const p1 = engine.state.players.find((p) => p.id === 'p1');
  assert.deepEqual(p1.achievements.filter((id) => id === 'first_correct'), ['first_correct']);
  // Ачивки в игре не показываются баннером: значки выводятся только в финале.
  assert.equal(engine.banners.filter((b) => /Первый верный/.test(String(b))).length, 0);
});

test('ачивка «выбрался из минуса» при переходе через ноль', (t) => {
  // Ачивка выдаётся за заработанные очки (верный ответ), а не за ручную правку ведущим.
  const engine = makeEngine(t, { p1: -100, p2: 0 });
  askAndAnswer(engine, 'p1', true);
  assert.ok(engine.state.players.find((p) => p.id === 'p1').achievements.includes('out_of_minus'));
});

test('инверсия: верный ответ отнимает, неверный даёт', (t) => {
  const engine = makeEngine(t);
  askAndAnswer(engine, 'p1', true);
  assert.equal(engine.state.players[0].score, 300);
  // Включаем инверсию на новом вопросе и отвечаем верно: очки отнимаются
  engine.state.phase = 'question';
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тест', nominalCost: 300, question: { cost: 300, text: 'Q', answer: 'A' } };
  engine.state.questionRuntime = {
    substate: 'answering', specialKind: null, effectiveCost: 300, activeResponderId: 'p2', firstResponderId: 'p2',
    lockedPlayerIds: [], falseStartUntil: {}, lateBuzzes: [], judgeAvailableAt: 0, effects: { inversion: true }
  };
  engine.judgeCurrentAnswer(true);
  assert.equal(engine.state.players.find((p) => p.id === 'p2').score, -300);
  assert.equal(engine.state.questionRuntime.substate, 'revealed');
});

test('не доказали: первый нажавший теряет очки, вопрос закрыт', (t) => {
  const engine = makeEngine(t, { p1: 500, p2: 0 });
  engine.state.phase = 'question';
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тест', nominalCost: 300, question: { cost: 300, text: 'Q', answer: 'A' } };
  engine.state.questionRuntime = {
    substate: 'buzzing', specialKind: null, effectiveCost: 300, activeResponderId: null,
    lockedPlayerIds: [], falseStartUntil: {}, lateBuzzes: [], judgeAvailableAt: 0, effects: { notProven: true }, buzzOpenedAt: Date.now()
  };
  engine.handleBuzz('p1');
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, 200);
  assert.equal(engine.state.questionRuntime.substate, 'revealed');
});

test('эффекты вопроса ставит только ведущий и только до решения', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'question';
  engine.state.questionRuntime = { substate: 'buzzing', effects: {} };
  assert.equal(engine.setQuestionEffect('p1', 'inversion'), false);
  assert.equal(engine.setQuestionEffect('__host__', 'inversion'), true);
  assert.equal(engine.state.questionRuntime.effects.inversion, true);
  engine.state.questionRuntime.substate = 'revealed';
  assert.equal(engine.setQuestionEffect('__host__', 'notProven'), false);
});

test('кубики: один раз за игру; дубль крадёт у лидера, не больше его очков', (t) => {
  const engine = makeEngine(t, { p1: 100, p2: 900 });
  // Подбираем бросок: мокаем Math.random так, чтобы выпали две шестёрки (дубль).
  const realRandom = Math.random;
  Math.random = () => 0.99;
  t.after(() => { Math.random = realRandom; });
  assert.equal(engine.rollDice('p1'), true);
  assert.equal(engine.rollDice('p1'), false, 'второй раз нельзя');
  // Лидер p2 (900) — жертва; украдено DICE_STAKE=500, но не больше очков жертвы.
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, 600);
  assert.equal(engine.state.players.find((p) => p.id === 'p2').score, 400);
});

test('кубики без дубля: игрок теряет ставку', (t) => {
  const engine = makeEngine(t, { p1: 1000, p2: 0 });
  const realRandom = Math.random;
  let calls = 0;
  Math.random = () => (calls++ === 0 ? 0 : 0.5);
  t.after(() => { Math.random = realRandom; });
  engine.rollDice('p1');
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, 500);
});

test('золотой рот: в конце раунда +250% от самого дорогого вопроса, если нет штрафа', (t) => {
  const engine = makeEngine(t, { p1: 0, p2: 0 });
  engine.setGoldenMouth('__host__', 'p1', true);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').goldenMouth, true);
  engine.state.phase = 'board';
  engine.advanceRoundOrFinal();
  const maxCost = Math.max(...pack.rounds[0].themes.flatMap((th) => th.questions.map((q) => Number(q.cost) || 0)));
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, Math.round(maxCost * 2.5));
  assert.equal(engine.state.players.find((p) => p.id === 'p1').goldenMouth, null);
});

test('золотой рот: штраф за мат снимает эффект и списывает −250% от текущего вопроса', (t) => {
  const engine = makeEngine(t, { p1: 1000, p2: 0 });
  engine.setGoldenMouth('__host__', 'p1', true);
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тест', nominalCost: 200, question: { cost: 200, text: 'Q', answer: 'A' } };
  assert.equal(engine.fineGoldenMouth('p1', 'p1'), false, 'штрафует только ведущий');
  assert.equal(engine.fineGoldenMouth('__host__', 'p1'), true);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').score, 500);
  assert.equal(engine.state.players.find((p) => p.id === 'p1').goldenMouth, null);
});

test('вечеринка: эффект ставится на вопрос, как инверсия', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'question';
  engine.state.questionRuntime = { substate: 'buzzing', effects: {} };
  assert.equal(engine.setQuestionEffect('__host__', 'party'), true);
  assert.equal(engine.state.questionRuntime.effects.party, true);
});
