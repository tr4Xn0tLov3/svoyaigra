import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';
import { selectUniqueImageQuestions } from '../js/question-frame-rotation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(playerCount = 2) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  for (let i = 1; i <= playerCount; i += 1) engine.handlePlayerJoin(`p${i}`, { name: `Игрок ${i}` });
  engine.startGame();
  engine.distributeCategoryAmmo('__host__');
  engine.setCategoryStarter('__host__', 'p1');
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
  assert.equal(new Set(memes.map((q) => q.answer)).size, 50);
  assert.equal(new Set(memes.map((q) => q.image.toLowerCase())).size, 50);
  assert.equal(new Set(memes.map((q) => q.answerVideo.toLowerCase())).size, 50);
  assert.equal(new Set(voices.map((q) => q.answer)).size, 50);
  for (const q of voices) {
    assert.equal(q.text, 'Кто это?');
    assert.equal(q.audioType, 'voice');
    assert.ok(q.audio && q.image && q.answer);
    assert.ok(fs.existsSync(path.join(root, q.audio.replace(/^\.\//, ''))));
    assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
  }
  for (const q of memes) {
    assert.ok(q.image && q.answerVideo && !q.video && q.videoSourceUrl?.startsWith('https://tenor.com/'));
    assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
    assert.ok(fs.existsSync(path.join(root, q.answerVideo.replace(/^\.\//, ''))));
  }
  const shlak = pack.rounds.flatMap((round) => round.themes).filter((theme) => theme.name.startsWith('Шлакоблокунь'));
  assert.deepEqual(shlak.map((theme) => theme.questionPool.length), [31, 42]);
});

test('Russia-facing Deezer pools exclude tracks with no preview in the room relay', () => {
  const blockedByTheme = {
    'Инструментальные версии': ['923175682', '429971622', '8773860', '8773852', '84729177'],
    'Русский рок и поп': ['1834480707', '1883795537', '3920984661'],
    'Ню-метал и рок 2000-х': ['13711280', '15523781', '15523790', '15523793', '15523799', '16663429', '80274512', '80274516', '136408134', '136408148'],
    'Хип-хоп золотой эры': ['2793753', '2384325465'],
    'Русский рэп': ['143572242', '614840892', '786353292', '3233016451', '3233016461', '3233016471', '3233016481', '3976560361', '4006993971'],
    'Стадионный рок': ['963098', '84885581', '116914022', '116914026', '116914042', '116914094', '2431707315', '4091932171', '4091937401', '4092324041', '4092326581', '4092326601', '4092326741', '4092329741', '4092348411', '4404379551', '4404379561'],
    'Поп на танцполе': ['1685337397', '2338371075', '2444176345', '2661514912', '2690050002', '2743578151', '2831602002', '2947516331', '3387508461', '3454677991', '3580188661', '3786096922', '3801542962', '3862691491', '3920984661', '4015341011', '4045817471', '4173612762', '4350411742', '4417978021']
  };
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      const group = Object.keys(blockedByTheme).find((name) => theme.name.toLowerCase().includes(name.toLowerCase()));
      if (!group) continue;
      const blocked = new Set(blockedByTheme[group]);
      assert.ok(theme.questionPool.length > theme.questions.length, `${theme.name} retains a healthy random pool`);
      for (const question of [...theme.questions, ...theme.questionPool]) {
        const audio = String(question.audio || '');
        const id = audio.startsWith('deezer:') ? audio.slice('deezer:'.length) : '';
        assert.ok(!blocked.has(id), `${theme.name} must not select unavailable Deezer ID ${id}`);
      }
    }
  }
  const russianRap = pack.rounds.flatMap((round) => round.themes).find((theme) => theme.name === 'Русский рэп: от классики до сейчас');
  const stadiumRock = pack.rounds.flatMap((round) => round.themes).find((theme) => theme.name === 'Стадионный рок: громкие припевы');
  assert.equal(russianRap.questions[4].audio, 'deezer:119494040');
  assert.equal(stadiumRock.questions[4].audio, 'deezer:858371');
});

test('image-frame deduplication normalizes URL suffixes and Windows path separators', () => {
  const used = new Set();
  const first = selectUniqueImageQuestions([
    { image: './frames/shot-a.jpg?cache=1' },
    { image: './frames/shot-b.jpg' }
  ], 1, used, () => 0);
  const windowsAlias = `.${String.fromCharCode(92)}frames${String.fromCharCode(92)}shot-a.jpg#poster`;
  const second = selectUniqueImageQuestions([
    { image: windowsAlias },
    { image: './frames/shot-c.jpg' }
  ], 1, used, () => 0);
  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.equal(second[0].image, './frames/shot-c.jpg');
});

test('film and game frame mixer draws from the existing full movie and game screenshot pools', () => {
  const mixer = pack.rounds.flatMap((round) => round.themes).find((theme) => theme.name === 'Кадры кино и игр');
  assert.ok(mixer);
  assert.ok(mixer.questionPool.length >= 1000);
  assert.equal(new Set(mixer.questionPool.map((question) => question.image.toLowerCase())).size, mixer.questionPool.length);
  assert.ok(mixer.questionPool.filter((question) => question.sourceFrameCollection === 'games').length >= 500);
  assert.ok(mixer.questionPool.filter((question) => question.sourceFrameCollection === 'movies').length >= 500);
  for (const question of mixer.questionPool) {
    assert.ok(question.image && question.answer);
    assert.ok(fs.existsSync(path.join(root, question.image)));
  }
});

test('friends-party selects distinct image frames across meme, film, and game-screenshot categories', () => {
  const used = new Set();
  const selectedFrames = [];
  const isMusicQuestion = (question) => Boolean(question.audio)
    && !['voice', 'sfx'].includes(String(question.audioType || '').toLowerCase());
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      const count = theme.questions?.length || 5;
      const pool = Array.isArray(theme.questionPool) && theme.questionPool.length > count
        ? theme.questionPool
        : theme.questions || [];
      const isMusicPool = pool.length > count && pool.every(isMusicQuestion);
      if (pool.length < count || !pool.every((question) => question.image) || isMusicPool) continue;
      selectedFrames.push(...selectUniqueImageQuestions(pool, count, used));
    }
  }
  const frameKeys = selectedFrames.map((question) => question.image.toLowerCase());
  assert.equal(frameKeys.length, used.size);
  assert.equal(new Set(frameKeys).size, frameKeys.length, 'no image path repeats anywhere in the prepared game');
  assert.ok(selectedFrames.length >= 50, 'the complete image-based pack has ample unique frames');
});

test('category selection offers 15 options and allocates this round’s five shots as one per shooter', (t) => {
  const engine = makeEngine(4);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  const selection = engine.state.categorySelection;
  assert.equal(selection.requiredCount, 5);
  assert.equal(selection.candidateThemeIndexes.length, 15);
  assert.equal(new Set(selection.candidateThemeIndexes).size, 15);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  const playerBudgets = Object.entries(engine.state.categoryAmmoTotalByPlayer)
    .filter(([id]) => id !== '__host__').map(([, count]) => count).sort((a, b) => a - b);
  assert.deepEqual(playerBudgets, [1, 1, 1, 1]);
  assert.equal(playerBudgets.reduce((sum, count) => sum + count, 0), 4);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__ + playerBudgets.reduce((sum, count) => sum + count, 0), 5);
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
  assert.equal(playerBudgets[0] + playerBudgets[1], 1);
  assert.deepEqual(playerBudgets, [0, 1]);

  engine.resetToLobby();
  engine.updateSettings({ subtopicsPerRound: 15 });
  engine.startGame();
  assert.equal(engine.state.categorySelection.requiredCount, 15);
  assert.equal(engine.distributeCategoryAmmo('__host__'), true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 + engine.state.categoryAmmoTotalByPlayer.p2, 14);
});

test('a solo host can start without distributing ammo and receives this round’s full budget', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.updateSettings({ subtopicsPerRound: 2 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  assert.equal(engine.state.categoryAmmoDistributed, false);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  assert.equal(engine.state.categoryAmmoDistributed, true);
  assert.equal(engine.state.categorySelection.battleStarted, true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 2, '2 shots for this round');
  const target = engine.state.categorySelection.candidateThemeIndexes[0];
  engine.shootCategory('__host__', target);
  assert.equal(engine.state.categorySelection.selectedThemeIndexes.length, 1);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 1);
});

test('with one player and one subtopic, the round’s only shot is reserved for the host', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.updateSettings({ subtopicsPerRound: 1 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  assert.equal(engine.distributeCategoryAmmo('__host__'), true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1, 0);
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

test('each shooter spends their full per-round magazine before the next shooter acts', (t) => {
  const engine = makeEngine(2);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  let selection = engine.state.categorySelection;
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1, 2);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p2, 2);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  const targets = selection.candidateThemeIndexes;

  engine.shootCategory('p1', targets[0]);
  engine.shootCategory('p1', targets[1]);
  assert.equal(selection.selectedThemeIndexes.length, 2);
  assert.equal(engine.buildViewFor('__host__').categorySelection.activeShooterId, 'p2');
  assert.equal(engine._getActiveCategoryShooter(selection), 'p2');
  engine.shootCategory('p1', targets[2]);
  assert.equal(selection.selectedThemeIndexes.length, 2, 'p1 cannot shoot after exhausting their magazine');

  engine.shootCategory('p2', targets[2]);
  engine.shootCategory('p2', targets[3]);
  assert.equal(engine._getActiveCategoryShooter(selection), '__host__');
  engine.shootCategory('__host__', targets[4]);
  assert.equal(selection.selectedThemeIndexes.length, 5);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 1);
  engine.undoLastCategoryShot('__host__');
  assert.equal(selection.selectedThemeIndexes.length, 4);
  engine.shootCategory('__host__', targets[5]);
  assert.equal(selection.selectedThemeIndexes.length, 5);
  engine.confirmCategorySelection('__host__');
  assert.equal(engine.state.phase, 'board');
  assert.equal(engine.state.selectedThemeIndexesByRound[0].length, 5);

  engine._beginCategorySelection(1);
  selection = engine.state.categorySelection;
  assert.equal(selection.requiredCount, 5);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 + engine.state.categoryAmmoTotalByPlayer.p2, 4);
  assert.deepEqual(engine.state.categoryAmmoUsedByPlayer, { p1: 0, p2: 0, __host__: 0 });
  assert.equal(selection.battleStarted, false, 'the host starts each round after the round-specific ammo is ready');
  assert.equal(engine.setCategoryStarter('__host__', 'p2'), true);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  assert.equal(engine._getActiveCategoryShooter(selection), 'p2');
  engine.shootCategory('p2', selection.candidateThemeIndexes[0]);
  engine.shootCategory('p2', selection.candidateThemeIndexes[1]);
  assert.equal(engine._getActiveCategoryShooter(selection), '__host__');
  engine.shootCategory('__host__', selection.candidateThemeIndexes[2]);
  assert.equal(engine._getActiveCategoryShooter(selection), 'p1');
  engine.shootCategory('p1', selection.candidateThemeIndexes[3]);
  assert.equal(selection.selectedThemeIndexes.length, 4);
  engine.confirmCategorySelection('__host__');
  assert.equal(engine.state.phase, 'board');
  assert.equal(engine.state.selectedThemeIndexesByRound[1].length, 4);

  engine._beginCategorySelection(2);
  selection = engine.state.categorySelection;
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 0, 'each round starts with fresh ammunition');
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 + engine.state.categoryAmmoTotalByPlayer.p2, 4);
});

test('a solo host can skip a modifier and continue to the question', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.state.chooserId = null;
  engine._enterModifierPhase('mute_player');
  assert.equal(engine.state.modifierState.actorId, '__host__');
  let continued = false;
  engine._proceedToCellQuestion = () => { continued = true; };
  engine.resolveNothingPersonal('not-the-host', '__spare__');
  assert.equal(continued, false, 'only the host acting solo can skip');
  engine.resolveNothingPersonal('__host__', '__spare__');
  assert.equal(continued, true);
  assert.equal(engine.state.modifierState, null);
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
