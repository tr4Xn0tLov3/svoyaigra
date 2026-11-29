import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine() {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  engine.startGame();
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

test('category selection offers 12 random options while still requiring 10', (t) => {
  const engine = makeEngine();
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  assert.equal(engine.state.categorySelection.requiredCount, 10);
  assert.equal(engine.state.categorySelection.candidateThemeIndexes.length, 12);
  assert.equal(new Set(engine.state.categorySelection.candidateThemeIndexes).size, 12);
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
  assert.equal(p1.score, 700);
  assert.equal(engine.privateNothingPersonalShields.has('p1'), false);
  assert.equal(engine.state.pendingZeroOut, null);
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
