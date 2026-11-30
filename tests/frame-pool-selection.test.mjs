import test from 'node:test';
import assert from 'node:assert/strict';
import { selectUniqueImageQuestions } from '../js/question-frame-rotation.js';

const frame = (id) => ({ image: `./packs/media/images/frames/${id}.webp`, text: id });

test('a pool with fewer distinct frames than needed no longer throws', () => {
  // Реальный случай из friends-party: тема «Блокбастеры по кадру».
  // Пул обещал 5 вопросов, но после дедупликации осталось 4 кадра.
  const pool = [frame('a'), frame('b'), frame('c'), frame('d'), frame('a')];
  const used = new Set();

  const selected = selectUniqueImageQuestions(pool, 5, used);

  assert.equal(selected.length, 4, 'берём все доступные кадры');
  assert.equal(new Set(selected.map((q) => q.image)).size, 4, 'кадры уникальны');
  assert.equal(used.size, 4, 'использованные кадры зарегистрированы');
});

test('a short pool is topped up from the current pack before the global history', () => {
  const pool = [frame('a'), frame('b')];
  const used = new Set(['./packs/media/images/frames/b.webp']);

  const selected = selectUniqueImageQuestions(pool, 5, used);

  assert.equal(selected.length, 2, 'повторы одного пака допустимы, пак важнее');
  assert.deepEqual([...used].sort(), ['./packs/media/images/frames/a.webp', './packs/media/images/frames/b.webp']);
});

test('a full-size pool still prefers frames never used in this game', () => {
  const pool = [frame('a'), frame('b'), frame('c'), frame('d'), frame('e')];
  const used = new Set(['./packs/media/images/frames/a.webp']);

  const selected = selectUniqueImageQuestions(pool, 3, used);

  assert.equal(selected.length, 3);
  assert.ok(!selected.some((q) => q.image.includes('/a.webp')), 'кадр из истории не выбирается');
});

test('an empty pool yields an empty selection instead of throwing', () => {
  assert.deepEqual(selectUniqueImageQuestions([], 5, new Set()), []);
});

test('frames differing only by query string or backslashes count as one', () => {
  const pool = [
    { image: './packs\\media\\frames\\a.webp' },
    { image: './packs/media/frames/a.webp?v=2' },
    frame('b')
  ];

  const selected = selectUniqueImageQuestions(pool, 5, new Set());

  assert.equal(selected.length, 2, 'оба пути ведут к одному кадру');
});
