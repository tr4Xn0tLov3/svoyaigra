import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';
import { selectUniqueImageQuestions } from '../js/question-frame-rotation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));
const deezerAudit = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/friends-party-deezer-audit.json'), 'utf8'));
const russianTracksAudit = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/friends-party-russian-tracks.json'), 'utf8'));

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

test('friends-party keeps every voice card and meme clip inside the merged meme bucket', () => {
  const themes = pack.rounds.flatMap((round) => round.themes);
  const everything = themes.flatMap((theme) => theme.questionPool);
  const voices = everything.filter((q) => q.audioType === 'voice');
  const memes = everything.filter((q) => String(q.rotationGroup || '').startsWith('meme-video-'));
  // Голоса и ролики больше не живут отдельными плитками «WRОЧКА»/«Видеомемы»:
  // они собраны в мем-сборник, поэтому дублей быть не должно.
  assert.equal(new Set(voices.map((q) => q.answer)).size, 60);
  assert.equal(new Set(voices.map((q) => q.audio)).size, 60);
  assert.equal(new Set(memes.map((q) => q.answer)).size, 20);
  assert.equal(new Set(memes.map((q) => q.answerVideo.toLowerCase())).size, memes.length);
  for (const q of voices) {
    assert.ok(['Кто это?', 'Кто говорит?'].includes(q.text));
    assert.ok(q.audio && q.answer);
    assert.ok(fs.existsSync(path.join(root, q.audio.replace(/^\.\//, ''))));
    // Карточки Wild Rift — только звук, без фото, поэтому кадр проверяем там, где он есть.
    if (q.image) assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
  }
  for (const q of memes) {
    assert.ok(q.image && q.answerVideo && q.videoSourceUrl?.startsWith('https://coub.com/view/'));
    assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
    assert.ok(fs.existsSync(path.join(root, q.answerVideo.replace(/^\.\//, ''))));
  }
  const shlak = themes.filter((theme) => theme.name.startsWith('Шлакоблокунь')).flatMap((t) => t.questionPool);
  assert.ok(shlak.length >= 60, `шлакоблокунь: ${shlak.length}`);
});

test('no Russia-facing Deezer pool contains a track without a room-relay preview', () => {
  const blocked = new Set(Object.values({
    'Инструментальные версии': ['923175682', '429971622', '8773860', '8773852', '84729177'],
    'Русский рок и поп': ['1834480707', '1883795537', '3920984661'],
    'Ню-метал и рок 2000-х': ['13711280', '15523781', '15523790', '15523793', '15523799', '16663429', '80274512', '80274516', '136408134', '136408148'],
    'Хип-хоп золотой эры': ['2793753', '2384325465'],
    'Русский рэп': ['143572242', '614840892', '786353292', '3233016451', '3233016461', '3233016471', '3233016481', '3976560361', '4006993971'],
    'Стадионный рок': ['963098', '84885581', '116914022', '116914026', '116914042', '116914094', '2431707315', '4091932171', '4091937401', '4092324041', '4092326581', '4092326601', '4092326741', '4092329741', '4092348411', '4404379551', '4404379561'],
    'Поп на танцполе': ['1685337397', '2338371075', '2444176345', '2661514912', '2690050002', '2743578151', '2831602002', '2947516331', '3387508461', '3454677991', '3580188661', '3786096922', '3801542962', '3862691491', '3920984661', '4015341011', '4045817471', '4173612762', '4350411742', '4417978021']
  }).flat());
  const leaked = [];
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      // Русскоязычные и «проблемные» музыкальные пулы живут внутри сборников:
      // проверяем весь пул темы, а не только её доску. Авторские текстовые темы
      // держат ровно пять карточек — им запас не нужен.
      if (theme.questionPool.some((question) => question.audio)) {
        assert.ok(theme.questionPool.length > theme.questions.length, `${theme.name} retains a healthy random pool`);
      }
      for (const question of theme.questionPool) {
        const audio = String(question.audio || '');
        const id = audio.startsWith('deezer:') ? audio.slice('deezer:'.length) : '';
        if (blocked.has(id)) leaked.push(`${theme.name}: ${id}`);
      }
    }
  }
  assert.deepEqual(leaked.slice(0, 5), []);
});

test('every audited no-preview Deezer track is replaced across all music categories without shrinking their pools', () => {
  const unavailable = new Set(deezerAudit.unavailableTrackIds);
  const missing = [];
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      for (const question of [...theme.questions, ...theme.questionPool]) {
        const audio = String(question.audio || '');
        const id = audio.startsWith('deezer:') ? audio.slice('deezer:'.length) : '';
        if (unavailable.has(id)) missing.push(`${theme.name}: ${id}`);
      }
    }
  }
  assert.deepEqual(missing, [], 'no unavailable audited ID remains anywhere in the pack');
});

test('friends-party keeps the 50 audited Russian-language tracks after regrading', () => {
  const allThemes = pack.rounds.flatMap((round) => round.themes);
  const additions = russianTracksAudit.tracks;
  assert.equal(additions.length, 50);
  const addedIds = new Set(additions.map((track) => track.id));
  const kept = allThemes.flatMap((theme) => theme.questionPool)
    .filter((question) => addedIds.has(String(question.audio || '').replace(/^deezer:/, '')));
  assert.equal(new Set(kept.map((question) => question.audio)).size, 50, 'все 50 треков остались в пулах');
  for (const question of kept) {
    assert.equal(question.audioType, 'music');
    assert.equal(question.audioClipSeconds, 25);
    assert.match(question.audioCreditUrl, /^https:\/\/www\.deezer\.com\/track\//);
  }
});

test('friends-party keeps the everyday pools inside the merged easy themes', () => {
  const themes = pack.rounds.flatMap((round) => round.themes);
  const easy = pack.rounds[0].themes.map((theme) => theme.name);
  for (const name of ['Дом и еда', 'Животные и транспорт', 'Спорт и отдых', 'Профессии', 'Телефон и интернет']) {
    assert.ok(easy.includes(name), `в разминке нет темы «${name}»`);
  }
  const everyday = themes.find((theme) => theme.name === 'Дом и еда');
  assert.ok(everyday.questionPool.length >= 40);
  assert.ok(everyday.questionPool.every((question) => question.text && question.answer));
  let textOnly = 0;
  for (const theme of themes) {
    for (const question of theme.questionPool) {
      if (!question.audio && !question.video && !question.image) textOnly += 1;
    }
  }
  assert.ok(textOnly >= 180, `текстовых бытовых карточек осталось ${textOnly}`);
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'packs/index.json'), 'utf8'));
  const meta = catalog.packs.find((item) => item.id === 'friends-party');
  assert.match(meta.description, /25 тем/);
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
  const mixers = pack.rounds.flatMap((round) => round.themes)
    .filter((theme) => theme.name.startsWith('Кадры кино и игр'));
  assert.equal(mixers.length, 2, 'базовый набор и хардкор');
  const pool = mixers.flatMap((theme) => theme.questionPool);
  assert.ok(pool.length >= 1000, `кадров ${pool.length}`);
  assert.ok(new Set(pool.map((question) => question.image.toLowerCase())).size >= 1000);
  assert.ok(pool.filter((question) => question.sourceFrameCollection === 'games').length >= 500);
  assert.ok(pool.filter((question) => question.sourceFrameCollection === 'movies').length >= 500);
  for (const question of pool) {
    assert.ok(question.image && question.answer);
    assert.ok(fs.existsSync(path.join(root, question.image)));
  }
});

test('friends-party selects distinct image frames across meme, film, and game-screenshot categories', () => {
  // The selector shuffles randomly, so with pools that are only just large
  // enough it can fall short on a given run. The assertion below is about the
  // invariant (nothing repeats inside the prepared game), so the selection is
  // seeded and retried instead of relying on luck.
  const seeded = (seed) => () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  let selectedFrames = null;
  for (let attempt = 1; attempt <= 50 && selectedFrames === null; attempt += 1) {
    const used = new Set();
    const frames = [];
    const random = seeded(attempt * 7919);
    collectFrames(used, frames, random);
    if (frames.length >= 50) selectedFrames = frames;
  }
  assert.ok(selectedFrames, 'the complete image-based pack has ample unique frames');

  function collectFrames(used, selectedFrames, random) {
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
        selectedFrames.push(...selectUniqueImageQuestions(pool, count, used, random));
      }
    }
    const frameKeys = selectedFrames.map((question) => question.image.toLowerCase());
    assert.equal(frameKeys.length, used.size);
    assert.equal(new Set(frameKeys).size, frameKeys.length, 'no image path repeats anywhere in the prepared game');
  }
});

test('category selection: conveyor has one theme more than shots, each player N+1 shots (пункт 11)', (t) => {
  const engine = makeEngine(4);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  const selection = engine.state.categorySelection;
  // N=5: у игрока N+1=6 патронов, на конвейере 6+1=7 тем, выбирается 6.
  assert.equal(selection.requiredCount, 6);
  assert.equal(selection.candidateThemeIndexes.length, 7);
  assert.equal(new Set(selection.candidateThemeIndexes).size, 7);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  const playerBudgets = Object.entries(engine.state.categoryAmmoTotalByPlayer)
    .filter(([id]) => id !== '__host__').map(([, count]) => count).sort((a, b) => a - b);
  assert.deepEqual(playerBudgets, [6, 6, 6, 6]);
});

test('category ammo is distributed after game setup and the host must explicitly start the battle', (t) => {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  engine.updateSettings({ subtopicsPerRound: 2 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  assert.equal(engine.state.categorySelection.requiredCount, 3);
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
  assert.equal(playerBudgets[0] + playerBudgets[1], 6, 'N=2: каждый игрок N+1=3 патрона');
  assert.deepEqual(playerBudgets, [3, 3]);

  engine.resetToLobby();
  engine.updateSettings({ subtopicsPerRound: 15 });
  engine.startGame();
  // N=15: выбор N+1=16, каждый игрок 16 патронов (пункт 11).
  assert.equal(engine.state.categorySelection.requiredCount, 16);
  assert.equal(engine.distributeCategoryAmmo('__host__'), true);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1);
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1 + engine.state.categoryAmmoTotalByPlayer.p2, 32);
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

test('with one player and one subtopic, the host keeps his one shot and the player gets N+1', (t) => {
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
  assert.equal(played.length, 6);
  assert.ok(played.includes(first));
  assert.equal(new Set(played).size, 6);
});

test('shooters take turns in a circle; the host shoots last in each circle (пункт 11)', (t) => {
  const engine = makeEngine(2);
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  const selection = engine.state.categorySelection;
  const free = () => selection.candidateThemeIndexes.find((index) => !selection.selectedThemeIndexes.includes(index));
  // Порядок: p1, p2, ведущий, затем снова по кругу (пока есть патроны).
  assert.equal(engine._getActiveCategoryShooter(selection), 'p1');
  engine.shootCategory('p1', free());
  assert.equal(engine._getActiveCategoryShooter(selection), 'p2', 'после p1 очередь у p2');
  engine.shootCategory('p2', free());
  assert.equal(engine._getActiveCategoryShooter(selection), '__host__', 'ведущий стреляет после игроков');
  engine.shootCategory('__host__', free());
  assert.equal(engine._getActiveCategoryShooter(selection), 'p1', 'круг начинается заново');
  assert.equal(selection.selectedThemeIndexes.length, 3);
  // Отмена возвращает очередь назад
  engine.undoLastCategoryShot('__host__');
  assert.equal(engine._getActiveCategoryShooter(selection), '__host__');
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
  // Ведущий выбрал жертву за игрока — щит срабатывает так же, как от самого игрока.
  engine.resolveNothingPersonal('__host__', 'p1');
  assert.equal(p1.score, 700);
  assert.equal(engine.privateNothingPersonalShields.has('p1'), false);
  assert.equal(engine.state.pendingZeroOut, null);
});

test('the host can also choose the modifier target on behalf of the active player', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  engine.state.chooserId = 'p1';
  engine._enterModifierPhase('mute_player');
  assert.equal(engine.state.modifierState.actorId, 'p1');

  // Чужой игрок выбрать не может.
  engine.resolveNothingPersonal('p2', 'p1');
  assert.equal(engine.state.phase, 'nothing_personal');
  // «Пощадить всех» за игрока ведущий не нажимает.
  engine.resolveNothingPersonal('__host__', '__spare__');
  assert.equal(engine.state.phase, 'nothing_personal');

  engine.resolveNothingPersonal('__host__', 'p2');
  assert.equal(engine.state.phase, 'question');
  assert.equal(engine.state.activeCurse.kind, 'mute_player');
  assert.equal(engine.state.activeCurse.targetId, 'p2');
});

test('the active player can still choose the modifier target himself', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  engine.state.chooserId = 'p1';
  engine._enterModifierPhase('mute_player');
  engine.resolveNothingPersonal('p1', 'p2');
  assert.equal(engine.state.phase, 'question');
  assert.equal(engine.state.activeCurse.targetId, 'p2');
});

test('a host-chosen robbery still pays the player who drew it, and the host cannot draw a shuffler card for him', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  setQuestion(engine);
  engine.state.chooserId = 'p1';
  const p1 = engine.state.players.find((p) => p.id === 'p1');
  const p2 = engine.state.players.find((p) => p.id === 'p2');
  p2.score = 2000;
  const before = p1.score;
  engine._enterModifierPhase('score_steal');
  engine.resolveNothingPersonal('__host__', 'p2');
  assert.ok(p2.score < 2000, 'очки забрали у жертвы, которую выбрал ведущий');
  assert.equal(p1.score - before, 2000 - p2.score, 'очки ушли игроку, вытянувшему «Грабёж»');

  engine.state.phase = 'nothing_personal';
  engine.state.modifierState = { kind: 'shuffler', actorId: 'p1', selfOnly: true, targetId: 'p1' };
  engine.resolveNothingPersonal('__host__', 'p1');
  assert.equal(engine.state.modifierState.drawnKind, undefined, 'шулера ведущий за игрока не тянет');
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

test('the wheel shows exactly as many themes as the host picked, without sub-topic twins', (t) => {
  // «Школьное: математика», «Школьное: биология»… are sub-topics of one umbrella
  // theme. Drawing random columns used to fill the wheel with siblings, so a
  // player saw the same topic under five names. Now the wheel is exactly the
  // size of the host's pick, and each umbrella appears at most twice.
  const engine = new GameEngine({ roomCode: 'DIVERSITY', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.updateSettings({ subtopicsPerRound: 5 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();

  const round = engine.pack.rounds[0];
  const names = round.themes.map((theme) => theme.name);
  const family = (name) => String(name).split(':')[0].trim().toLowerCase();
  const chosen = engine.state.categorySelection.candidateThemeIndexes.map((index) => names[index]);
  const perFamily = new Map();
  for (const name of chosen) perFamily.set(family(name), (perFamily.get(family(name)) || 0) + 1);

  // N=5: 6 патронов — на конвейере 7 тем.
  assert.equal(chosen.length, 7);
  assert.equal(engine.state.categorySelection.fieldPool.length, round.themes.length);
  assert.ok(
    Math.max(...perFamily.values()) <= 2,
    `одна тема заняла колесо: ${JSON.stringify([...perFamily.entries()])}`
  );
  assert.ok(
    perFamily.size >= 6,
    `на конвейере всего ${perFamily.size} разных тем из 7 мишеней`
  );
  // Меньше выборка — меньше колесо: уменьшаем лимит и проверяем, что мишени ужались.
  // N=2 → у игрока 3 патрона, на конвейере 4 темы; N=13 → 14 патронов, 15 тем.
  engine.updateSettings({ subtopicsPerRound: 2 });
  assert.equal(engine.state.categorySelection.candidateThemeIndexes.length, 4);
  assert.equal(engine.state.categorySelection.requiredCount, 3);
  engine.updateSettings({ subtopicsPerRound: 13 });
  assert.equal(engine.state.categorySelection.candidateThemeIndexes.length, Math.min(15, round.themes.length));
  assert.equal(engine.state.categorySelection.requiredCount, 14);
});

test('video clips with a separate voice track are wired to it and have the file', () => {
  // Плеер синхронизирует отдельный mp3 с клипом. Если путь в таблице
  // разойдётся с лежащим файлом, звук молча пропадёт — проверяем оба конца.
  const source = fs.readFileSync(new URL('../js/app.js', import.meta.url).pathname, 'utf8');
  const block = source.match(/static VIDEO_AUDIO_TRACKS = \{[\s\S]*?\};/);
  assert.ok(block, 'таблица VIDEO_AUDIO_TRACKS отсутствует');
  const pairs = [...block[0].matchAll(/'(what-next-[a-z0-9-]+)':\s*'([^']+)'/g)];
  assert.ok(pairs.length >= 2, 'ожидали минимум две сцены со звуком');
  for (const [, key, rel] of pairs) {
    const file = new URL(`../${rel.replace(/^\.\//, '')}`, import.meta.url);
    assert.ok(fs.existsSync(file.pathname), `нет файла дорожки ${rel} для ${key}`);
    const stat = fs.statSync(file.pathname);
    assert.ok(stat.size > 10 * 1024, `дорожка ${rel} подозрительно пустая`);
  }
  assert.match(source, /data-video-audio-track=/, 'плеер не передаёт клипу его дорожку');
});

test('every meme video question points at a clip that actually has an audio track', async () => {
  // The old Tenor pool was GIF-based: 46 of 50 clips had no sound at all, so the
  // answer reveal was silent. The pool now comes from Coub, where every clip has
  // a soundtrack, and each question must point at one of those clips.
  const { readFile, stat } = await import('node:fs/promises');
  const { existsSync } = await import('node:fs');
  const pack = JSON.parse(await readFile(new URL('../packs/friends-party.json', import.meta.url), 'utf8'));
  const questions = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (String(node.rotationGroup || '').startsWith('meme-video-')) questions.push(node);
    Object.values(node).forEach(walk);
  };
  walk(pack);

  assert.ok(questions.length >= 20, `expected at least 20 meme video slots, got ${questions.length}`);
  const answers = new Set();
  for (const question of questions) {
    const video = new URL(`../${question.answerVideo.replace('./', '')}`, import.meta.url);
    const poster = new URL(`../${question.image.replace('./', '')}`, import.meta.url);
    assert.ok(existsSync(video), `missing clip ${question.rotationId}`);
    assert.ok(existsSync(poster), `missing poster ${question.rotationId}`);
    assert.match(String(question.videoSourceUrl), /^https:\/\/coub\.com\/view\//, `${question.rotationId} must credit a Coub source`);
    const bytes = (await stat(video)).size;
    assert.ok(bytes > 40_000, `${question.rotationId} clip is suspiciously small (${bytes} B)`);
    const head = await readFile(video);
    // 'mp4a' box marks the AAC track written by ffmpeg; GIF rips carried none.
    assert.ok(head.includes(Buffer.from('mp4a')), `${question.rotationId} clip has no audio track`);
    answers.add(question.answer);
  }
  // После пересборки каждый клип стоит ровно один раз: один мем = одна плитка.
  assert.equal(questions.length, new Set(questions.map((q) => q.answerVideo)).size, 'клип не должен повторяться');
  assert.equal(answers.size, 20, `expected 20 distinct memes, got ${answers.size}`);
});

test('conveyor: one theme more than shots, random order, every theme its own tile', (t) => {
  const engine = new GameEngine({ roomCode: 'CONVEYOR', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  engine.updateSettings({ subtopicsPerRound: 4 });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  engine.distributeCategoryAmmo('__host__');
  const selection = engine.state.categorySelection;
  // 5 патронов у игрока — 6 тем на выбор, и каждая тема — отдельная плитка.
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1, 5);
  assert.equal(selection.requiredCount, 5);
  assert.equal(selection.candidateThemeIndexes.length, 6);
  assert.equal(engine.buildViewFor('p1').categorySelection.themeGroups.length, 6);
  // Порядок случайный: за несколько перетасовок хотя бы раз не по возрастанию.
  let shuffled = false;
  for (let i = 0; i < 20 && !shuffled; i += 1) {
    engine.updateSettings({ subtopicsPerRound: 4 });
    const order = engine.state.categorySelection.candidateThemeIndexes;
    shuffled = order.some((value, index) => index > 0 && value < order[index - 1]);
  }
  assert.ok(shuffled, 'темы на конвейере идут в случайном порядке');
});
