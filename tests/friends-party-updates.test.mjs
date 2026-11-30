import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(playerCount = 2) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  for (let i = 1; i <= playerCount; i += 1) engine.handlePlayerJoin(`p${i}`, { name: `Игрок ${i}` });
  engine.startGame();
  engine.distributeCategoryAmmo('__host__');
  engine.startCategoryBattle('__host__');
  return engine;
}

function setQuestion(engine, question = {}) {
  engine.state.phase = 'question';
  engine.state.activeCell = {
    roundIndex: 0,
    themeIndex: 0,
    qIndex: 0,
    themeName: 'Тест',
    nominalCost: 300,
    question: { cost: 300, text: 'Кто это?', answer: 'Тестовый ответ', ...question }
  };
  engine.state.questionRuntime = {
    substate: 'answering',
    specialKind: null,
    effectiveCost: 300,
    activeResponderId: 'p1',
    lockedPlayerIds: [],
    falseStartUntil: {},
    lateBuzzes: [],
    publicHintRevealed: false,
    clueUsedBy: [],
    lettersUsedBy: [],
    shieldUsedBy: [],
    shieldChoiceBy: [],
    npShieldUsedBy: [],
    judgeAvailableAt: 0
  };
  engine.state.players.find((p) => p.id === 'p1').score = 1000;
  engine.state.players.find((p) => p.id === 'p1').hints.shield = 2;
}

test('friends-party has exactly 50 complete voice cards and 50 frame/video meme cards', () => {
  const themes = pack.rounds.flatMap((round) => round.themes);
  const voiceThemes = themes.filter((theme) => theme.name === 'WRОЧКА');
  const memeThemes = themes.filter((theme) => theme.name === 'Видеомемы');
  const voices = voiceThemes.flatMap((theme) => theme.questionPool);
  const memes = memeThemes.flatMap((theme) => theme.questionPool);
  assert.deepEqual(voiceThemes.map((theme) => theme.questionPool.length), [17, 17, 16]);
  assert.deepEqual(memeThemes.map((theme) => theme.questionPool.length), [17, 17, 16]);
  assert.equal(voices.length, 50);
  assert.equal(memes.length, 50);
  assert.equal(new Set(voices.map((q) => q.answer)).size, 50);
  for (const q of voices) {
    assert.equal(q.text, 'Кто это?');
    assert.equal(q.audioType, 'voice');
    assert.ok(q.audio && q.image && q.answer);
    assert.ok(fs.existsSync(path.join(root, q.audio.replace(/^\.\//, ''))));
    assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
  }
  for (const q of memes) {
    assert.ok(q.image && q.answerVideo && !q.video);
    assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
    assert.ok(fs.existsSync(path.join(root, q.answerVideo.replace(/^\.\//, ''))));
  }
  const shlak = pack.rounds.flatMap((round) => round.themes).filter((theme) => theme.name.startsWith('Шлакоблокунь'));
  assert.deepEqual(shlak.map((theme) => theme.questionPool.length), [31, 42]);
});

test('category selection offers 15 random options, takes 5, and budgets 14 player shots plus one host shot', (t) => {
  const engine = makeEngine(4);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  const selection = engine.state.categorySelection;
  assert.equal(selection.requiredCount, 5);
  assert.equal(selection.candidateThemeIndexes.length, 15);
  assert.equal(new Set(selection.candidateThemeIndexes).size, 15);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  const playerBudgets = Object.entries(engine.state.categoryAmmoTotalByPlayer)
    .filter(([id]) => id !== '__host__').map(([, count]) => count).sort((a, b) => a - b);
  assert.deepEqual(playerBudgets, [3, 3, 4, 4]);
  assert.equal(playerBudgets.reduce((sum, count) => sum + count, 0), 14);
});

test('category ammo is distributed after game setup and the host must explicitly start the battle', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  engine.updateSettings({ subtopicsPerRound: 2 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  assert.equal(engine.state.categorySelection.requiredCount, 2);
  assert.equal(engine.distributeCategoryAmmo('p1'), false);
  assert.equal(engine.shootCategory('p1', engine.state.categorySelection.candidateThemeIndexes[0]), undefined);
  assert.equal(engine.distributeCategoryAmmo('__host__'), true);
  assert.equal(engine.state.categoryAmmoDistributed, true);
  assert.equal(engine.state.categorySelection.battleStarted, false);
  assert.equal(engine.shootCategory('p1', engine.state.categorySelection.candidateThemeIndexes[0]), undefined, 'shooting is locked while the host modal is open');
  assert.equal(engine.startCategoryBattle('p1'), false);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  assert.equal(engine.state.categorySelection.battleStarted, true);
  const playerBudgets = ['p1', 'p2'].map((id) => engine.state.categoryAmmoTotalByPlayer[id]).sort((a, b) => a - b);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(playerBudgets[0] + playerBudgets[1], 5);
  assert.deepEqual(playerBudgets, [2, 3]);

  engine.resetToLobby();
  engine.updateSettings({ subtopicsPerRound: 15 });
  engine.startGame();
  assert.equal(engine.state.categorySelection.requiredCount, 15);
  assert.equal(engine.distributeCategoryAmmo('__host__'), true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 + engine.state.categoryAmmoTotalByPlayer.p2, 44);
});

test('a solo host can start without distributing ammo and receives the full match budget', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.updateSettings({ subtopicsPerRound: 2 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  assert.equal(engine.state.categoryAmmoDistributed, false);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  assert.equal(engine.state.categoryAmmoDistributed, true);
  assert.equal(engine.state.categorySelection.battleStarted, true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 6, '2 subtopics × 3 rounds');
  const target = engine.state.categorySelection.candidateThemeIndexes[0];
  engine.shootCategory('__host__', target);
  assert.equal(engine.state.categorySelection.selectedThemeIndexes.length, 1);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 1);
});

test('with one player, a one-subtopic-per-round limit gives the player two shots and host one', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.updateSettings({ subtopicsPerRound: 1 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  assert.equal(engine.distributeCategoryAmmo('__host__'), true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1, 2);
});

test('skip fills to the configured subtopic limit only when the host chooses “all”', (t) => {
  const engine = makeEngine(2);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  const selection = engine.state.categorySelection;
  const first = selection.candidateThemeIndexes[0];
  engine.shootCategory('p1', first);
  assert.equal(selection.selectedThemeIndexes.length, 1);
  assert.equal(engine.skipCategorySelection('p1'), false, 'players cannot skip or decide the round');
  assert.equal(engine.skipCategorySelection('__host__'), true);
  assert.equal(engine.state.phase, 'board');
  const played = engine.state.selectedThemeIndexesByRound[0];
  assert.equal(played.length, 5);
  assert.ok(played.includes(first));
  assert.equal(new Set(played).size, 5);
});

test('players can start with one or more selected subtopics; ammo persists and host has one shot total', (t) => {
  const engine = makeEngine(2);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  let selection = engine.state.categorySelection;
  const p1Budget = engine.state.categoryAmmoTotalByPlayer.p1;
  assert.equal(p1Budget, 7);
  for (const target of selection.candidateThemeIndexes.slice(0, 5)) engine.shootCategory('p1', target);
  assert.equal(selection.selectedThemeIndexes.length, 5);
  assert.equal(selection.autoStartAt, undefined);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.p1, 5);
  assert.equal(engine.state.phase, 'category_select');
  engine.undoLastCategoryShot('__host__');
  assert.equal(selection.selectedThemeIndexes.length, 4);
  engine.shootCategory('p1', selection.candidateThemeIndexes[5]);
  assert.equal(engine.state.phase, 'category_select');
  engine.confirmCategorySelection('__host__');
  assert.equal(engine.state.phase, 'board');
  assert.equal(engine.state.selectedThemeIndexesByRound[0].length, 5);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 - engine.state.categoryAmmoUsedByPlayer.p1, 2);

  engine._beginCategorySelection(1);
  selection = engine.state.categorySelection;
  assert.equal(selection.requiredCount, 5);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 - engine.state.categoryAmmoUsedByPlayer.p1, 2);
  const hostTarget = selection.candidateThemeIndexes[0];
  engine.shootCategory('__host__', hostTarget);
  engine.shootCategory('__host__', selection.candidateThemeIndexes[1]);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__ - engine.state.categoryAmmoUsedByPlayer.__host__, 0);
  engine._beginCategorySelection(2);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  selection = engine.state.categorySelection;
  engine.shootCategory('p2', selection.candidateThemeIndexes[0]);
  assert.equal(selection.selectedThemeIndexes.length, 1);
  engine.confirmCategorySelection('__host__');
  assert.equal(engine.state.phase, 'board');
  assert.equal(engine.state.selectedThemeIndexesByRound[2].length, 1);
});

test('Nothing Personal shield is private, consumes immediately, scores a wrong answer, and blocks next attack', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  engine.useHint('p1', 'shield_np');
  const p1 = engine.state.players.find((p) => p.id === 'p1');
  assert.equal(p1.score, 700);
  assert.equal(p1.stats.wrong, 1);
  assert.equal(p1.hints.shield, 1);
  assert.ok(engine.privateNothingPersonalShields.has('p1'));
  assert.equal(engine.buildViewFor('p1').questionView.hints.myNothingPersonalShieldActive, true);
  const otherView = engine.buildViewFor('p2');
  assert.equal(otherView.questionView.hints.myNothingPersonalShieldActive, false);
  assert.ok(!JSON.stringify(otherView).includes('hostNothingPersonalShieldPlayers'));
  assert.deepEqual(engine.buildViewFor('__host__').questionView.hints.hostNothingPersonalShieldPlayers, ['p1']);

  engine.state.phase = 'nothing_personal';
  engine.state.modifierState = { kind: 'nothing_personal', actorId: 'p2' };
  engine.resolveNothingPersonal('__host__', 'p1');
  assert.equal(p1.score, 700, 'the host cannot choose a modifier target');
  engine.resolveNothingPersonal('p2', 'p1');
  assert.equal(p1.score, 700);
  assert.equal(engine.privateNothingPersonalShields.has('p1'), false);
  assert.equal(engine.state.pendingZeroOut, null);
});

test('all question modifiers route their target choice to the active player, even when the host opens the question', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  engine.state.chooserId = 'p1';
  engine._enterModifierPhase('mute_player');
  assert.equal(engine.state.modifierState.actorId, 'p1');

  engine.resolveNothingPersonal('__host__', 'p2');
  assert.equal(engine.state.phase, 'nothing_personal');
  assert.equal(engine.state.activeCurse, null);

  engine.resolveNothingPersonal('p1', 'p2');
  assert.equal(engine.state.phase, 'question');
  assert.equal(engine.state.activeCurse.kind, 'mute_player');
  assert.equal(engine.state.activeCurse.targetId, 'p2');
});

test('cursed mark persists through wrong answers and other players correct answers, then clears after its target is correct', (t) => {
  const engine = makeEngine(2);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  engine.state.cursedMark = {
    kind: 'cursed_mark', targetId: 'p1', targetName: 'Игрок 1', actorId: 'p2', actorName: 'Игрок 2', clearedOnCorrect: false
  };

  engine.judgeCurrentAnswer(false);
  assert.equal(engine.state.questionRuntime.lastJudgment.delta, -600);
  assert.equal(engine.state.cursedMark.targetId, 'p1');
  assert.equal(engine.state.questionRuntime.substate, 'buzzing');

  engine.state.questionRuntime.substate = 'answering';
  engine.state.questionRuntime.activeResponderId = 'p2';
  engine.judgeCurrentAnswer(true);
  assert.equal(engine.state.cursedMark.targetId, 'p1', 'another player answering correctly does not clear the mark');

  engine.returnToBoard();
  assert.equal(engine.state.cursedMark.targetId, 'p1', 'mark persists after the question returns to the board');
  setQuestion(engine);
  engine.judgeCurrentAnswer(true);
  assert.equal(engine.state.cursedMark.clearedOnCorrect, true);
  engine.returnToBoard();
  assert.equal(engine.state.cursedMark, null);
});

test('ordinary shield still prevents the usual wrong-answer penalty', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  const player = engine.state.players.find((p) => p.id === 'p1');
  engine.state.questionRuntime.shieldUsedBy.push('p1');
  engine.state.questionRuntime.shieldChoiceBy.push('p1');
  engine.judgeCurrentAnswer(false);
  assert.equal(player.score, 1000);
  assert.equal(player.stats.wrong, 1);
  assert.equal(engine.state.questionRuntime.lastJudgment.shieldSaved, true);
});

test('video answer is withheld until the answer is revealed', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine, { image: './packs/media/images/meme-video/meme-video-01.jpg', answerVideo: './packs/media/video/meme-video/meme-video-01.mp4' });
  assert.equal(engine.buildViewFor('p2').questionView.answerVideo, '');
  engine.state.questionRuntime.substate = 'revealed';
  assert.equal(engine.buildViewFor('p2').questionView.answerVideo, './packs/media/video/meme-video/meme-video-01.mp4');
});
