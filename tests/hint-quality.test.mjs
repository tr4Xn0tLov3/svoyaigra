import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

// Подсказка не должна выдавать ответ и не должна быть заглушкой в два слова.
const root = new URL('..', import.meta.url).pathname;
const normalize = (v) => String(v || '').toLowerCase().replace(/[^0-9a-zа-яё]/g, '');
const STOP = new Set(['the', 'and', 'of', 'for', 'a', 'an', 'in', 'on', 'to', 'de', 'la', 'le', 'les', 'du', 'des', 'feat', 'series', 'hits', 'karaoke', 'instrumental', 'vol']);
const answerWords = (answer) => String(answer || '')
  .replace(/\([^)]*\)/g, ' ')
  .split(/[—–«»"]|(?<=\s)-(?=\s)/)
  .flatMap((part) => part.split(/[^0-9a-zA-Zа-яёА-ЯЁ]+/))
  .filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase()));

const packs = readdirSync(path.join(root, 'packs')).filter((f) => f.endsWith('.json') && f !== 'index.json');

for (const file of packs) {
  const pack = JSON.parse(readFileSync(path.join(root, 'packs', file), 'utf8'));
  const cards = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (node.answer && node.hint) cards.push(node);
    Object.values(node).forEach(walk);
  };
  walk(pack);
  if (!cards.length) continue;

  test(`${file}: hints never contain an answer word`, () => {
    const leaks = [];
    for (const card of cards) {
      const hint = normalize(card.hint);
      for (const word of answerWords(card.answer)) {
        if (hint.includes(normalize(word))) leaks.push(`${card.answer} → ${card.hint}`);
      }
    }
    assert.deepEqual(leaks.slice(0, 5), [], 'подсказка выдаёт ответ');
  });

  test(`${file}: hints are not two-word placeholders`, () => {
    const tooShort = cards.filter((card) => card.hint.trim().length < 20)
      .map((card) => `${card.answer} → ${card.hint}`);
    assert.deepEqual(tooShort.slice(0, 5), [], 'подсказка слишком короткая');
  });
}
