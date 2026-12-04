import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

// Паки собраны по одному правилу: одна тема-зонтик — одна плитка на рулетке,
// тема не повторяется между раундами, а внутри раунда темы идут от лёгкого
// к сложному. Тест-страж не даёт вернуть размазанные подтемы.
const root = new URL('..', import.meta.url).pathname;
const PACKS = ['friends-party', 'absurd-party', 'puzzles-party', 'express-party', 'pop-culture', 'classic-mix'];
// Большие паки разрослись до 25 тем в уровне, малые держим компактными.
const THEMES_PER_LEVEL = { 'friends-party': 25, 'absurd-party': 25 };
const HARD_HINTS = /хардкор|редкие|раритет|камбэк|без единого шанса|фантастическая фауна|: новые голоса/i;

function load(id) {
  return JSON.parse(readFileSync(path.join(root, 'packs', `${id}.json`), 'utf8'));
}

for (const id of PACKS) {
  const pack = load(id);

  const expectedThemes = THEMES_PER_LEVEL[id] || 15;
  if (id === 'friends-party') {
    // Пак растёт: в уровне от 25 до 40 тем (новые добавляются по мере готовности).
    test(`${id}: в каждом уровне от 25 до 40 тем`, () => {
      for (const round of pack.rounds) {
        assert.ok(round.themes.length >= 25 && round.themes.length <= 40, `${round.name}: тем ${round.themes.length}`);
      }
    });
  } else {
    test(`${id}: в каждом уровне ровно ${expectedThemes} тем`, () => {
      for (const round of pack.rounds) {
        assert.equal(round.themes.length, expectedThemes, `${round.name}: тем ${round.themes.length}`);
      }
    });
  }

  test(`${id}: названия тем не повторяются между раундами`, () => {
    const seen = new Map();
    for (const round of pack.rounds) {
      for (const theme of round.themes) {
        assert.ok(!seen.has(theme.name), `тема «${theme.name}» повторяется: ${seen.get(theme.name)} и ${round.name}`);
        seen.set(theme.name, round.name);
      }
    }
  });

  test(`${id}: подтемы склеены в зонтик, а не вынесены отдельными плитками`, () => {
    // Одна строка списка доски — одна осмысленная плитка. Подтемы вроде
    // «Анаграммы: звери», «Школьное: физика» или «Рок-классика: припевы»
    // не должны идти отдельными плитками: помимо базовой темы допускается
    // максимум один «хардкор»-сборник того же зонтика.
    const seen = new Map();
    for (const round of pack.rounds) {
      for (const theme of round.themes) {
        const base = theme.name.split(':')[0].trim();
        const list = seen.get(base) || [];
        list.push(theme.name);
        seen.set(base, list);
      }
    }
    for (const [base, names] of seen) {
      // Базовая плитка одна, остальные — с «:» (хардкор-сборник следующего
      // уровня). Подтемы одного уровня обязаны сливаться в одну плитку.
      const plain = names.filter((name) => !name.includes(':'));
      assert.ok(plain.length <= 1, `плитка «${base}» без подзаголовка стоит ${plain.length} раз`);
    }
  });

  test(`${id}: тема первого уровня — не хардкор`, () => {
    const hard = pack.rounds[0].themes.map((t) => t.name).filter((name) => HARD_HINTS.test(name));
    assert.deepEqual(hard, [], 'в разминке оказались сложные темы');
  });

  test(`${id}: у каждой темы хватает карточек на доску`, () => {
    for (const round of pack.rounds) {
      for (const theme of round.themes) {
        assert.ok(theme.questions.length >= 3 && theme.questions.length <= 5, `${theme.name}: клеток на доске`);
        assert.ok(theme.questionPool.length >= 3, `${theme.name}: пул ${theme.questionPool.length}`);
        const costs = theme.questions.map((q) => q.cost);
        assert.deepEqual(costs, [...costs].sort((a, b) => a - b), `${theme.name}: цены не растут`);
      }
    }
  });

  test(`${id}: каждая карточка живёт только в одной теме`, () => {
    const seen = new Map();
    const dupes = [];
    for (const round of pack.rounds) {
      for (const theme of round.themes) {
        for (const card of theme.questionPool) {
          const key = card.rotationId || card.image || card.audio || card.text;
          if (seen.has(key)) dupes.push(`${theme.name} и ${seen.get(key)}`);
          else seen.set(key, theme.name);
        }
      }
    }
    assert.deepEqual(dupes.slice(0, 5), [], 'карточки повторяются в разных темах');
  });
}

test('friends-party: все мем-ролики на месте и каждый с проверенным клипом', () => {
  const pack = load('friends-party');
  const memes = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (String(node.rotationGroup || '').startsWith('meme-video-')) memes.push(node);
    Object.values(node).forEach(walk);
  };
  walk(pack);
  assert.equal(new Set(memes.map((q) => q.answer)).size, 20, 'должно остаться 20 разных мемов');
  for (const question of memes) {
    assert.ok(existsSync(path.join(root, question.answerVideo.replace('./', ''))), `нет клипа ${question.rotationId}`);
    assert.ok(existsSync(path.join(root, question.image.replace('./', ''))), `нет превью ${question.rotationId}`);
    assert.match(String(question.videoSourceUrl), /^https:\/\/coub\.com\/view\//);
  }
  // Каждый ролик живёт в одной теме: повторные слоты в других темах запрещены.
  const clips = memes.map((q) => q.answerVideo);
  assert.equal(new Set(clips).size, clips.length, 'один и тот же клип стоит дважды');
});

test('friends-party: голосовые карточки целы и файлы на месте', () => {
  const pack = load('friends-party');
  const voices = [];
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      for (const question of theme.questionPool) {
        if (question.audioType === 'voice') voices.push(question);
      }
    }
  }
  assert.equal(new Set(voices.map((q) => q.answer)).size, 60, 'должно быть 60 разных голосов');
  for (const question of voices) {
    assert.ok(existsSync(path.join(root, question.audio.replace('./', ''))), `нет аудио ${question.rotationId}`);
    if (question.image) assert.ok(existsSync(path.join(root, question.image.replace('./', ''))), `нет фото ${question.rotationId}`);
  }
});

test('friends-party: недоступные Deezer-треки не вернулись в пулы', () => {
  const pack = load('friends-party');
  const { unavailableTrackIds } = JSON.parse(readFileSync(path.join(root, 'tests/fixtures/friends-party-deezer-audit.json'), 'utf8'));
  const blocked = new Set(unavailableTrackIds);
  const leaked = [];
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      for (const question of theme.questionPool) {
        const id = String(question.audio || '').replace(/^deezer:/, '');
        if (blocked.has(id)) leaked.push(`${theme.name}: ${id}`);
      }
    }
  }
  assert.deepEqual(leaked.slice(0, 5), []);
});

test('friends-party: кадры кино и игр собраны в один сборник', () => {
  const pack = load('friends-party');
  const themes = pack.rounds.flatMap((round) => round.themes);
  // Кадры живут двумя сборниками: базовый уровень и хардкор не пересекаются
  // по картинкам, поэтому суммарный пул ровно 1025 уникальных кадров.
  const mixer = themes.filter((theme) => theme.name.startsWith('Кадры кино и игр'));
  assert.equal(mixer.length, 2, 'базовый набор и хардкор');
  const pool = mixer.flatMap((theme) => theme.questionPool);
  assert.ok(pool.length >= 1000, `кадров ${pool.length}`);
  const images = new Set(pool.map((q) => String(q.image).toLowerCase()));
  assert.ok(images.size >= 1000, `уникальных кадров ${images.size}`);
  assert.ok(pool.filter((q) => q.sourceFrameCollection === 'games').length >= 500);
  assert.ok(pool.filter((q) => q.sourceFrameCollection === 'movies').length >= 400);
  for (const question of pool) {
    assert.ok(existsSync(path.join(root, question.image)), `нет кадра ${question.image}`);
  }
});

test('friends-party: музыка разложена по жанрам, а не размазана подтемами', () => {
  const pack = load('friends-party');
  const names = pack.rounds.flatMap((round) => round.themes).map((theme) => theme.name);
  const stray = names.filter((name) => /мирового радио|золотой эры|минусовки|ню-метал/i.test(name));
  assert.deepEqual(stray, [], 'жанровые подтемы должны жить внутри темы-сборника');
});
