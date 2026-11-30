import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

// Одна картинка — одна карточка. Кадр не должен повторяться в теме:
// иначе один и тот же вопрос встречается на доске несколько раз.
const root = new URL('..', import.meta.url).pathname;
const packs = readdirSync(path.join(root, 'packs')).filter((f) => f.endsWith('.json') && f !== 'index.json');

for (const file of packs) {
  const pack = JSON.parse(readFileSync(path.join(root, 'packs', file), 'utf8'));
  test(`${file}: no image is reused inside a theme`, () => {
    const problems = [];
    for (const round of pack.rounds || []) {
      for (const theme of round.themes || []) {
        const pool = theme.questionPool || theme.questions || [];
        const seen = new Map();
        for (const card of pool) {
          if (!card.image) continue;
          seen.set(card.image, (seen.get(card.image) || 0) + 1);
        }
        for (const [image, count] of seen) {
          if (count > 1) problems.push(`${theme.name}: ${path.basename(image)} × ${count}`);
        }
      }
    }
    assert.deepEqual(problems.slice(0, 5), [], 'кадр повторяется в теме');
  });

  test(`${file}: every theme can fill the board with distinct frames`, () => {
    const problems = [];
    for (const round of pack.rounds || []) {
      for (const theme of round.themes || []) {
        const pool = theme.questionPool || [];
        if (!Array.isArray(pool) || !pool.length) continue;
        const need = (theme.questions || []).length || 5;
        const allImages = pool.every((card) => card.image);
        if (!allImages) continue;
        const unique = new Set(pool.map((card) => card.image));
        if (unique.size < need) problems.push(`${theme.name}: ${unique.size} кадров на ${need} слотов`);
      }
    }
    assert.deepEqual(problems.slice(0, 5), [], 'в теме не хватает разных кадров');
  });
}
