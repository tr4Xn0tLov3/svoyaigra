import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../js/state.js';

// The solo mode has no host, so the engine itself has to decide whether a typed
// answer is right. These are the cases real players hit: partial answers, the
// artist instead of the track, «ё» and Latin letters typed on a Cyrillic layout.
const { normalizeAnswer, answerKeys } = GameEngine;

test('answers ignore case, «ё» and punctuation', () => {
  assert.equal(normalizeAnswer('«Bad Guy»'), normalizeAnswer('bad guy'));
  assert.equal(normalizeAnswer('Ёжик'), normalizeAnswer('ежик'));
  assert.equal(normalizeAnswer('  Dolly   Parton! '), normalizeAnswer('dolly parton'));
});

test('Latin answers typed on a Cyrillic layout still match the Latin original', () => {
  // normalizeAnswer folds look-alike letters, so compare through it.
  assert.equal(
    normalizeAnswer(normalizeAnswer('Bad Guy')),
    normalizeAnswer('Вad Guy'),
  );
});

test('a music answer accepts the track, the artist or the whole line', () => {
  const truth = 'Billie Eilish — «Bad Guy» (мелодия)';
  const keys = answerKeys(truth);
  assert.ok(keys.some((k) => normalizeAnswer(k) === normalizeAnswer('bad guy')), 'track name must be a key');
  assert.ok(keys.some((k) => normalizeAnswer(k).startsWith(normalizeAnswer('billie eilish'))), 'artist must be a key');
  assert.ok(keys.includes(normalizeAnswer(truth)), 'the full line must be a key');
  assert.ok(!keys.some((k) => normalizeAnswer(k) === normalizeAnswer('мелодия')), 'the bracketed aside must not stand alone as a key');
});

test('solo judging accepts a fragment and rejects a wrong guess', () => {
  const engine = new GameEngine({ roomCode: 'SOLO', onChange() {}, onSound() {} });
  t_place(engine, 'Dramatic Chipmunk');
  assert.equal(engine.checkSoloAnswer('chipmunk').correct, true);
  assert.equal(engine.checkSoloAnswer('Dramatic Chipmunk').correct, true);
  assert.equal(engine.checkSoloAnswer('бурундук').correct, false);
  assert.equal(engine.checkSoloAnswer('').correct, false);
  engine.destroy();
});

test('a one-letter answer never counts as a hit', () => {
  const engine = new GameEngine({ roomCode: 'SOLO', onChange() {}, onSound() {} });
  t_place(engine, 'Nyan Cat');
  assert.equal(engine.checkSoloAnswer('a').correct, false);
  engine.destroy();
});

test('the final question lives inside the chosen theme, not on the pack root', async () => {
  // Guards the bug that made solo finals score as "wrong": the pack keeps the
  // final answer on final.themes[i], so reading final.answer yields undefined.
  const pack = JSON.parse(await import('node:fs/promises').then((fs) => fs.readFile(new URL('../packs/friends-party.json', import.meta.url), 'utf8')));
  assert.ok(Array.isArray(pack.final.themes) && pack.final.themes.length > 0);
  assert.equal(pack.final.answer, undefined);
  assert.ok(pack.final.themes.every((theme) => typeof theme.answer === 'string' && theme.answer.length > 0));
});

function t_place(engine, answer) {
  engine.pack = {
    rounds: [{ name: 'R', themes: [{ name: 'T', questions: [
      { cost: 100, type: 'normal', text: 'q', answer }
    ] }] }],
    final: { name: 'F', themes: [{ name: 'FT', text: 'f', answer }] }
  };
  engine.state.roundIndex = 0;
  engine.state.activeCell = { roundIndex: 0, themeIndex: 0, qIndex: 0 };
}
