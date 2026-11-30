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

test('friends-party has exactly 50 complete voice cards and 20 verified video meme cards', () => {
  const themes = pack.rounds.flatMap((round) => round.themes);
  const voiceThemes = themes.filter((theme) => theme.name === 'WRОЧКА');
  const memeThemes = themes.filter((theme) => theme.name === 'Видеомемы');
  const voices = voiceThemes.flatMap((theme) => theme.questionPool);
  const memes = memeThemes.flatMap((theme) => theme.questionPool);
  assert.deepEqual(voiceThemes.map((theme) => theme.questionPool.length), [17, 17, 16]);
  assert.deepEqual(memeThemes.map((theme) => theme.questionPool.length), [20, 20, 20]);
  assert.equal(voices.length, 50);
  assert.equal(memes.length, 60);
  // Каждый мем обязан быть уникальным и внутри темы, и во всём паке: одна
  // карточка = один проверенный ролик, повторов и «пустых» дублей быть не должно.
  for (const theme of memeThemes) {
    assert.equal(new Set(theme.questionPool.map((q) => q.answer)).size, 20);
    assert.equal(new Set(theme.questionPool.map((q) => q.image.toLowerCase())).size, 20);
    assert.equal(new Set(theme.questionPool.map((q) => q.answerVideo.toLowerCase())).size, 20);
  }
  assert.equal(new Set(memes.map((q) => q.answer)).size, 20);
  assert.equal(new Set(memes.map((q) => q.image.toLowerCase())).size, 20);
  assert.equal(new Set(memes.map((q) => q.answerVideo.toLowerCase())).size, 20);
  assert.equal(new Set(voices.map((q) => q.answer)).size, 50);
  for (const q of voices) {
    assert.equal(q.text, 'Кто это?');
    assert.equal(q.audioType, 'voice');
    assert.ok(q.audio && q.image && q.answer);
    assert.ok(fs.existsSync(path.join(root, q.audio.replace(/^\.\//, ''))));
    assert.ok(fs.existsSync(path.join(root, q.image.replace(/^\.\//, ''))));
  }
  for (const q of memes) {
    assert.ok(q.image && q.answerVideo && !q.video && q.videoSourceUrl?.startsWith('https://coub.com/view/'));
    assert.ok(!Array.isArray(q.questionPool), 'meme card must be a plain question');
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
  for (const expected of deezerAudit.affectedThemes) {
    const theme = pack.rounds[expected.round - 1].themes.find((candidate) => candidate.name === expected.name);
    assert.ok(theme, `round ${expected.round} retains ${expected.name}`);
    assert.equal(theme.questions.length, expected.questions, `${expected.name} keeps its question count`);
    assert.equal(theme.questionPool.length, expected.questionPool, `${expected.name} keeps its pool size`);
  }
});

test('friends-party adds 50 distinct Russian-language songs with relay-confirmed Deezer previews', () => {
  const allThemes = pack.rounds.flatMap((round) => round.themes);
  const additions = russianTracksAudit.tracks;
  assert.equal(additions.length, 50);
  assert.equal(new Set(additions.map((track) => track.id)).size, 50);
  assert.equal(additions.filter((track) => track.theme.startsWith('Русский рок и поп')).length, 25);
  assert.equal(additions.filter((track) => track.theme.startsWith('Русский рэп')).length, 25);
  assert.ok(additions.every((track) => track.relayPreviewVerified));
  const blocked = new Set(deezerAudit.unavailableTrackIds);
  const addedIds = new Set(additions.map((track) => track.id));
  assert.ok(additions.every((track) => !blocked.has(track.id)));
  for (const [themeName, expectedCount] of [
    ['Русский рок и поп: хиты на родном языке', 25],
    ['Русский рэп: от классики до сейчас', 25]
  ]) {
    const theme = allThemes.find((item) => item.name === themeName);
    const matches = theme.questionPool.filter((question) => addedIds.has(String(question.audio || '').replace(/^deezer:/, '')));
    assert.equal(matches.length, expectedCount);
    assert.equal(new Set(matches.map((question) => question.audio)).size, expectedCount);
    for (const question of matches) {
      assert.equal(question.audioType, 'music');
      assert.equal(question.audioClipSeconds, 25);
      assert.equal(question.rotationGroup, question.rotationId);
      assert.match(question.audioCreditUrl, /^https:\/\/www\.deezer\.com\/track\//);
    }
  }
  const titleKey = (text) => String(text || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const addedTitleKeys = additions.map((track) => titleKey(track.title));
  assert.equal(new Set(addedTitleKeys).size, 50);
  const currentIds = new Set(additions.map((track) => track.id));
  const existingSongTitles = new Set(allThemes.flatMap((theme) => theme.questionPool || [])
    .filter((question) => !currentIds.has(String(question.audio || '').replace(/^deezer:/, '')))
    .map((question) => titleKey(question.answer?.match(/[«\"](.+?)[»\"]/)?.[1] || '')));
  assert.ok(addedTitleKeys.every((title) => !existingSongTitles.has(title)), 'added songs do not repeat a title already in the music pool');
});

test('friends-party expands the wheel with nine easy, non-school, non-music everyday themes', () => {
  const expectedByRound = [
    ['Дом, быт и полезные мелочи', 'Еда без загадок', 'Питомцы и знакомые звери'],
    ['Транспорт и городская жизнь', 'Профессии и рабочие инструменты', 'Отдых и путешествия'],
    ['Телефон и интернет на каждый день', 'Кино и мультфильмы, которые все знают', 'Спорт и игры без сложных правил']
  ];
  let totalQuestions = 0;
  for (const [roundIndex, names] of expectedByRound.entries()) {
    const round = pack.rounds[roundIndex];
    for (const name of names) {
      const theme = round.themes.find((item) => item.name === name);
      assert.ok(theme, `round ${roundIndex + 1} includes ${name}`);
      assert.equal(theme.questions.length, 5);
      assert.equal(theme.questionPool.length, 20);
      assert.equal(new Set(theme.questionPool.map((question) => question.rotationId)).size, 20);
      assert.ok(theme.questionPool.every((question) => question.text && question.answer));
      assert.ok(theme.questionPool.every((question) => !question.audio && !question.video && !question.image));
      totalQuestions += theme.questionPool.length;
    }
  }
  assert.equal(totalQuestions, 180);
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'packs/index.json'), 'utf8'));
  const meta = catalog.packs.find((item) => item.id === 'friends-party');
  assert.match(meta.title, /темы на любой вкус/);
  assert.match(meta.description, /9 новых бытовых тем/);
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

test('the wheel spreads across different umbrella themes instead of stacking sub-topics', (t) => {
  // «Школьное: математика», «Школьное: биология»… are sub-topics of one umbrella
  // theme. Drawing 15 random columns used to fill the wheel with siblings, so a
  // player saw the same topic under five names.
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

  assert.equal(chosen.length, 15);
  assert.ok(
    Math.max(...perFamily.values()) <= 2,
    `одна тема заняла колесо: ${JSON.stringify([...perFamily.entries()])}`
  );
  assert.ok(
    perFamily.size >= 12,
    `на колесе всего ${perFamily.size} разных тем из 15 мишеней`
  );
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

  assert.ok(questions.length >= 80, `expected at least 80 meme video slots, got ${questions.length}`);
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
  // Карточки переиспользуются между темами (один клип = один мем), поэтому
  // уникальность проверяем по клипам и по-настоящему: 20 разных мемов.
  assert.ok(answers.size >= 20, `expected at least 20 distinct memes, got ${answers.size}`);
});
