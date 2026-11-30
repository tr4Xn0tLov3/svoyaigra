import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameEngine, MODIFIER_IDS } from '../js/state.js';

const AUDIO_DIR = new URL('../packs/media/audio/effects/modifiers/', import.meta.url).pathname;

function engineWithSounds() {
  const sounds = [];
  const engine = new GameEngine({ roomCode: 'SOUNDS', onSound: (name) => sounds.push(name) });
  engine.handlePlayerJoin('actor', { name: 'Атакующий' });
  engine.handlePlayerJoin('victim', { name: 'Жертва' });
  engine.state.phase = 'nothing_personal';
  engine.state.chooserId = 'actor';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тема',
    nominalCost: 100, question: { cost: 100, text: 'Вопрос', answer: 'Ответ' }
  };
  engine.state.players[0].score = 1000;
  engine.state.players[1].score = 800;
  return { engine, sounds };
}

function applyModifier(kind) {
  const { engine, sounds } = engineWithSounds();
  engine.state.modifierState = { kind, actorId: 'actor' };
  engine.resolveNothingPersonal('actor', 'victim');
  return { engine, sounds };
}

test('every modifier has its own audio file in the repository', () => {
  const files = new Set(fs.readdirSync(AUDIO_DIR).filter((f) => f.endsWith('.mp3')));
  assert.ok(files.size >= MODIFIER_IDS.length, `ожидали минимум ${MODIFIER_IDS.length} файлов, нашли ${files.size}`);

  const source = fs.readFileSync(new URL('../js/audio.js', import.meta.url).pathname, 'utf8');
  for (const kind of MODIFIER_IDS) {
    const match = source.match(new RegExp(`${kind}:\\s*'([^']+\\.mp3)'`));
    assert.ok(match, `для модификатора ${kind} не задан файл в audio.js`);
    assert.ok(files.has(match[1]), `файл ${match[1]} для ${kind} отсутствует в packs/media/audio/effects/modifiers/`);
  }
});

test('every modifier plays its own sound instead of a shared clip', () => {
  const played = new Map();
  for (const kind of MODIFIER_IDS) {
    const { engine, sounds } = applyModifier(kind);
    const modifierSounds = sounds.filter((name) => String(name).startsWith('modifier:'));
    played.set(kind, modifierSounds);
    engine.destroy();
  }

  for (const [kind, sounds] of played) {
    assert.deepEqual(sounds, [`modifier:${kind}`], `${kind} должен играть ровно свой звук, а сыграл ${JSON.stringify(sounds)}`);
  }
  assert.equal(new Set([...played.values()].flat()).size, MODIFIER_IDS.length, 'все звуки разные');
});

test('the zero-out shell impact is audible right after the animation, not a voice clip', () => {
  const { engine, sounds } = applyModifier('nothing_personal');
  // Снаряд уже запущен: звук модификатора сыграл на старте полёта.
  assert.ok(sounds.includes('modifier:nothing_personal'), 'рык должен звучать на старте полёта снаряда');

  engine._finishPendingZeroOut(engine.state.pendingZeroOut.seq);
  assert.ok(sounds.includes('zeroedOut'), 'после анимации должен быть слышен удар');
  assert.ok(!sounds.includes('effectApplied'), 'общий голосовой клип больше не используется');
  engine.destroy();
});

test('the score steal plays the coin clip when the wallet flies', () => {
  const { engine, sounds } = applyModifier('score_steal');
  assert.ok(sounds.includes('steal'), 'грабёж должен звенеть монетами');
  engine.destroy();
});

test('audio files stay small enough for a slow mobile connection', () => {
  for (const file of fs.readdirSync(AUDIO_DIR).filter((f) => f.endsWith('.mp3'))) {
    const size = fs.statSync(path.join(AUDIO_DIR, file)).size;
    assert.ok(size < 60 * 1024, `${file} весит ${Math.round(size / 1024)} КБ — слишком много для эффекта`);
  }
});
