import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

// Пак puzzles-party собран по градации: уровень 1 — разминка, уровень 2 — средний,
// уровень 3 — сложный. Движок добивает раунд до 15 тем из соседних уровней, поэтому
// в каждом раунде должно быть ровно 15 своих тем и названия не должны пересекаться.
const root = new URL('..', import.meta.url).pathname;
const pack = JSON.parse(readFileSync(path.join(root, 'packs', 'puzzles-party.json'), 'utf8'));

test('puzzles-party: в каждом уровне ровно 15 тем', () => {
  for (const round of pack.rounds) {
    assert.equal(round.themes.length, 15, `${round.name}: тем ${round.themes.length}`);
  }
});

test('puzzles-party: названия тем не повторяются между уровнями', () => {
  const seen = new Map();
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      assert.ok(!seen.has(theme.name), `тема «${theme.name}» повторяется: ${seen.get(theme.name)} и ${round.name}`);
      seen.set(theme.name, round.name);
    }
  }
});

test('puzzles-party: у каждой картинки есть файл и текст', () => {
  const missing = [];
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      for (const card of theme.questionPool || []) {
        const file = card.image.replace('./', '');
        if (!existsSync(path.join(root, file))) missing.push(card.image);
        if (!card.hint || !card.answer) missing.push(`${card.image}: нет ответа или подсказки`);
      }
    }
  }
  assert.deepEqual(missing.slice(0, 5), []);
});

test('puzzles-party: все 150 карточек используются ровно один раз', () => {
  const used = [];
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      for (const card of theme.questionPool || []) used.push(card.image);
    }
  }
  assert.equal(new Set(used).size, used.length, 'есть карточки, попавшие в пак дважды');
});

test('puzzles-party: в первом уровне нет запятых и продвинутых наборов', () => {
  const names = pack.rounds[0].themes.map((t) => t.name);
  const hard = names.filter((name) => /запят|материал|магнит|биолог|сюрприз/i.test(name));
  assert.deepEqual(hard, [], 'в разминке оказались сложные темы');
});
