import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine, MODIFIER_CATALOG, MODIFIER_IDS, HIDDEN_MODIFIER_IDS } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(t, score = 500) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  engine.state.players.find((p) => p.id === 'p1').score = score;
  engine.state.chooserId = 'p1';
  const question = pack.rounds[0].themes[0].questions[0];
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: pack.rounds[0].themes[0].name, nominalCost: 100, question, modifier: 'slot_machine' };
  engine._enterModifierPhase('slot_machine');
  return engine;
}

const score = (engine) => engine.state.players.find((p) => p.id === 'p1').score;

test('каталог: слот-машина описана и не входит в колоду шулера', (t) => {
  assert.ok(MODIFIER_CATALOG.slot_machine, 'есть запись в каталоге');
  const engine = makeEngine(t);
  for (let i = 0; i < 300; i += 1) assert.notEqual(engine.drawShufflerCard(), 'slot_machine');
});

test('тройка одинаковых: ставка ×3 (очки +2× ставки)', (t) => {
  const engine = makeEngine(t, 500);
  engine.slotReelsOverride = () => ['🍒', '🍒', '🍒'];
  assert.equal(engine.slotAction('p1', 'bet', 100), true);
  assert.equal(engine.slotAction('p1', 'spin'), true);
  assert.equal(engine.state.slotState.outcome, 'triple');
  assert.equal(score(engine), 700);
  assert.equal(engine.slotAction('p1', 'continue'), true);
  assert.equal(engine.state.phase, 'question');
  assert.ok(engine.state.questionRuntime.lockedPlayerIds.includes('p1'), 'после ставки вопрос уходит другому игроку');
  assert.equal(engine.state.slotLockedPlayerId, null, 'блокировка снимается после входа в вопрос');
});

test('два одинаковых: ставка возвращается', (t) => {
  const engine = makeEngine(t, 500);
  engine.slotReelsOverride = () => ['🍒', '🔔', '🍒'];
  engine.slotAction('p1', 'bet', 100);
  engine.slotAction('p1', 'spin');
  assert.equal(engine.state.slotState.outcome, 'pair');
  assert.equal(score(engine), 500);
});

test('ничего не совпало: ставка сгорает', (t) => {
  const engine = makeEngine(t, 500);
  engine.slotReelsOverride = () => ['🍒', '🔔', '⭐'];
  engine.slotAction('p1', 'bet', 100);
  engine.slotAction('p1', 'spin');
  assert.equal(engine.state.slotState.outcome, 'none');
  assert.equal(score(engine), 400);
});

test('ставка: нельзя меньше 1, больше очков, дробную и без статуса выбора', (t) => {
  const engine = makeEngine(t, 500);
  assert.equal(engine.slotAction('p1', 'bet', 0), false);
  assert.equal(engine.slotAction('p1', 'bet', 501), false);
  assert.equal(engine.slotAction('p1', 'bet', Number.NaN), false);
  assert.equal(engine.slotAction('p1', 'spin'), false, 'крутить без ставки нельзя');
  assert.equal(engine.slotAction('p1', 'bet', 500), true, 'ставка на все очки допустима');
  assert.equal(engine.slotAction('p1', 'bet', 10), false, 'вторая ставка не принимается');
});

test('отказ: вопрос открывается сразу, очки не меняются, ход не уходит', (t) => {
  const engine = makeEngine(t, 500);
  assert.equal(engine.slotAction('p1', 'refuse'), true);
  assert.equal(engine.state.phase, 'question');
  assert.equal(score(engine), 500);
  assert.equal(engine.state.chooserId, 'p1');
  assert.equal(engine.state.slotState, null);
});

test('чужой игрок не может ставить и крутить', (t) => {
  const engine = makeEngine(t, 500);
  assert.equal(engine.slotAction('p2', 'bet', 50), false);
  assert.equal(engine.slotAction('p2', 'refuse'), false);
  assert.equal(engine.state.phase, 'slot_machine');
});

test('соло-ведущий без очков может только отказаться', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'T', nominalCost: 100, question: pack.rounds[0].themes[0].questions[0], modifier: 'slot_machine' };
  engine._enterModifierPhase('slot_machine');
  assert.equal(engine.state.slotState.actorId, '__host__');
  assert.equal(engine.slotAction('__host__', 'bet', 1), false);
  assert.equal(engine.slotAction('__host__', 'refuse'), true);
});

test('после ставки выбравший не отвечает на вопрос, другие отвечают', (t) => {
  const engine = makeEngine(t, 500);
  engine.slotReelsOverride = () => ['🔔', '🔔', '🍒'];
  engine.slotAction('p1', 'bet', 50);
  engine.slotAction('p1', 'spin');
  assert.equal(engine.state.slotState.questionPassed, true);
  engine.slotAction('p1', 'continue');
  assert.ok(engine.state.questionRuntime.lockedPlayerIds.includes('p1'));
  assert.ok(!engine.state.questionRuntime.lockedPlayerIds.includes('p2'));
});

test('отказ: выбравший отвечает сам, блокировки нет', (t) => {
  const engine = makeEngine(t, 500);
  engine.slotAction('p1', 'refuse');
  assert.ok(!engine.state.questionRuntime.lockedPlayerIds.includes('p1'));
});

test('если других игроков нет, после ставки блокировки нет', (t) => {
  const engine = makeEngine(t, 500);
  engine.state.players.find((p) => p.id === 'p2').isSpectator = true;
  engine.slotReelsOverride = () => ['🍒', '🔔', '⭐'];
  engine.slotAction('p1', 'bet', 50);
  engine.slotAction('p1', 'spin');
  assert.equal(engine.state.slotState.questionPassed, false);
  engine.slotAction('p1', 'continue');
  assert.ok(!engine.state.questionRuntime.lockedPlayerIds.includes('p1'));
});

test('ведущий может пропустить слот-машину: вопрос без ставки, очки не меняются', (t) => {
  const engine = makeEngine(t, 500);
  assert.equal(engine.skipModifier('p1'), false, 'игрок не пропускает');
  assert.equal(engine.skipModifier('__host__'), true);
  assert.equal(engine.state.phase, 'question');
  assert.equal(score(engine), 500);
  assert.equal(engine.state.slotState, null);
});

test('при нуле очков отказ (пропуск) оставляет вопрос у того же игрока', (t) => {
  const engine = makeEngine(t, 0);
  assert.equal(engine.slotAction('p1', 'bet', 1), false, 'ставка при нуле очков отклоняется');
  assert.equal(engine.slotAction('p1', 'refuse'), true, 'пропуск доступен');
  assert.equal(engine.state.phase, 'question');
  assert.equal(engine.state.slotState, null);
  assert.equal(engine.state.questionRuntime.lockedPlayerIds.includes('p1'), false, 'ход не передаётся');
  assert.equal(score(engine), 0);
});

test('игрок шлёт действие слота под полем slotAction: поле action не перетирает тип сообщения', () => {
  const src = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  assert.match(src, /_act\('SLOT_ACTION', \{ slotAction: action, amount \}\)/, 'клиент передаёт slotAction');
  assert.match(src, /case 'SLOT_ACTION':\s*\n\s*this\.engine\.slotAction\(playerId, String\(msg\.slotAction/, 'ведущий читает msg.slotAction');
  assert.doesNotMatch(src, /_act\('SLOT_ACTION', \{ action/, 'старый вариант с полем action запрещён');
});

test('слот-машина скрыта: не в MODIFIER_IDS и не выпадает в раздаче ячеек', (t) => {
  assert.ok(HIDDEN_MODIFIER_IDS.has('slot_machine'));
  assert.equal(MODIFIER_IDS.includes('slot_machine'), false);
  for (let run = 0; run < 40; run += 1) {
    const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
    engine.setPack(pack);
    engine.handlePlayerJoin('p1', { name: 'A' });
    engine.handlePlayerJoin('p2', { name: 'B' });
    t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
    engine.startGame();
    for (const round of engine.state.runtimeModifiers || []) {
      for (const theme of round) for (const kind of theme) assert.notEqual(kind, 'slot_machine');
    }
  }
});
