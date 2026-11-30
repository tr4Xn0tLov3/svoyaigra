import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

// Ответ не должен читаться из самого вопроса: ни из имени файла картинки или
// трека, ни из подписи источника, ни из подсказки.
const root = new URL('..', import.meta.url).pathname;
const normalize = (value) => String(value || '').toLowerCase().replace(/[^0-9a-zа-яё]/g, '');
const STOP = new Set(['the', 'and', 'of', 'for', 'in', 'on', 'to', 'de', 'la', 'le', 'les', 'du', 'des']);
const answerTokens = (answer) => String(answer || '')
  .replace(/\([^)]*\)/g, ' ')
  .split(/[—–«»"]|(?<=\s)-(?=\s)/)
  .flatMap((part) => part.split(/[^0-9a-zA-Zа-яёА-ЯЁ]+/))
  .filter((word) => word.length >= 5 && !STOP.has(word.toLowerCase()));

function questions(pack) {
  const out = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (node.answer) out.push(node);
    Object.values(node).forEach(walk);
  };
  walk(pack);
  return out;
}

for (const file of ['packs/friends-party.json', 'packs/absurd-party.json', 'packs/express-party.json', 'packs/pop-culture.json']) {
  const pack = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  test(`${file}: no answer hides in a media file name`, () => {
    const leaks = [];
    for (const q of questions(pack)) {
      const answer = normalize(q.answer);
      if (answer.length < 4) continue;
      for (const field of ['image', 'audio', 'answerVideo']) {
        const value = String(q[field] || '');
        if (!value || value.startsWith('deezer:')) continue;
        if (answer.slice(0, 14) && normalize(value).includes(answer.slice(0, 14))) leaks.push(`${q.answer} → ${value}`);
        if (!value.startsWith('./') || value.includes('://')) continue;
        assert.ok(existsSync(path.join(root, value.replace(/^\.\//, ''))), `${file}: битый путь ${value}`);
      }
    }
    assert.deepEqual(leaks, [], 'файлы с ответом в имени');
  });

  test(`${file}: no hint spells out the answer`, () => {
    const leaks = [];
    for (const q of questions(pack)) {
      const hint = String(q.hint || '');
      if (!hint) continue;
      const normalizedHint = normalize(hint);
      for (const word of answerTokens(q.answer)) {
        if (normalizedHint.includes(normalize(word))) leaks.push(`${q.answer} → ${hint.slice(0, 60)}`);
      }
    }
    assert.deepEqual(leaks.slice(0, 5), [], 'подсказки с названием ответа');
  });
}
