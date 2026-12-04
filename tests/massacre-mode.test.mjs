import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine, MODIFIER_IDS } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(t, mode, subtopics = 6) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.updateSettings({ nothingPersonalMode: mode, subtopicsPerRound: subtopics });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  return engine;
}

function tally(grid, themeIndexes) {
  let total = 0;
  let modified = 0;
  let nothingPersonal = 0;
  for (const ti of themeIndexes) {
    for (const modifier of grid[ti]) {
      total += 1;
      if (modifier) modified += 1;
      if (modifier === 'nothing_personal') nothingPersonal += 1;
    }
  }
  return { total, modified, nothingPersonal };
}

test('режим бойни: 6 выбранных тем → 20 из 30 клеток с пакостями и минимум 3 «Ничего личного»', (t) => {
  const engine = makeEngine(t, 'massacre', 6);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  const picks = engine.state.categorySelection.candidateThemeIndexes.slice(0, 6);
  for (const idx of picks) engine.shootCategory('__host__', idx);
  assert.equal(engine.state.categorySelection.selectedThemeIndexes.length, 6);
  assert.equal(engine.confirmCategorySelection('__host__'), undefined);
  assert.equal(engine.state.phase, 'board');
  const { total, modified, nothingPersonal } = tally(engine.state.runtimeModifiers[0], picks);
  assert.equal(total, 30);
  assert.equal(modified, 20);
  assert.ok(nothingPersonal >= 3, `«Ничего личного»: ${nothingPersonal}`);
  for (const row of engine.state.runtimeModifiers[0]) for (const m of row) assert.ok(m === null || MODIFIER_IDS.includes(m));
});

test('режим бойни: пропуск выбора тоже даёт 20 из 30 и минимум 3 «Ничего личного»', (t) => {
  const engine = makeEngine(t, 'massacre', 6);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  assert.equal(engine.skipCategorySelection('__host__'), true);
  const picks = engine.state.selectedThemeIndexesByRound[0];
  assert.equal(picks.length, 6);
  const { total, modified, nothingPersonal } = tally(engine.state.runtimeModifiers[0], picks);
  assert.equal(total, 30);
  assert.equal(modified, 20);
  assert.ok(nothingPersonal >= 3);
});

test('режим «Вечеринка» не переназначается при выборе тем', (t) => {
  const engine = makeEngine(t, 'party', 6);
  assert.equal(engine.startCategoryBattle('__host__'), true);
  const before = JSON.stringify(engine.state.runtimeModifiers[0]);
  const picks = engine.state.categorySelection.candidateThemeIndexes.slice(0, 6);
  for (const idx of picks) engine.shootCategory('__host__', idx);
  engine.confirmCategorySelection('__host__');
  assert.equal(JSON.stringify(engine.state.runtimeModifiers[0]), before);
});
