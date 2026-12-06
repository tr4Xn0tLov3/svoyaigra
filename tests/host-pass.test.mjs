import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(t, playerCount = 2) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  for (let i = 1; i <= playerCount; i += 1) engine.handlePlayerJoin(`p${i}`, { name: `Игрок ${i}` });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); });
  engine.startGame();
  engine.distributeCategoryAmmo('__host__');
  engine.setCategoryStarter('__host__', 'p1');
  engine.startCategoryBattle('__host__');
  return engine;
}

// Стреляем, пока очередь не дойдёт до ведущего (или не закончатся патроны игроков).
function drainPlayers(engine) {
  const cs = engine.state.categorySelection;
  for (let guard = 0; guard < 50; guard += 1) {
    const active = engine._getActiveCategoryShooter(cs);
    if (!active || active === '__host__') return active;
    const free = cs.candidateThemeIndexes.find((index) => !cs.selectedThemeIndexes.includes(index));
    engine.shootCategory(active, free);
  }
  throw new Error('очередь не дошла до ведущего');
}

const totalShots = (engine) => Object.values(engine.state.categoryAmmoTotalByPlayer).reduce((a, b) => a + b, 0);

test('ведущий может передать патрон только в свой ход', (t) => {
  const engine = makeEngine(t);
  assert.equal(engine.passCategoryShot('__host__', 'p2'), false, 'в начале ход не у ведущего');
  assert.equal(drainPlayers(engine), '__host__');
  assert.equal(engine.passCategoryShot('p1', 'p2'), false, 'игрок не может передавать патрон ведущего');
});

test('после передачи получатель стреляет сразу, общее число выстрелов не меняется', (t) => {
  const engine = makeEngine(t);
  const cs = engine.state.categorySelection;
  const before = totalShots(engine);
  drainPlayers(engine);
  const hostTotal = engine.state.categoryAmmoTotalByPlayer.__host__;
  const selectedBeforePass = cs.selectedThemeIndexes.length;
  assert.equal(engine.passCategoryShot('__host__', 'p2'), true);
  assert.equal(engine._getActiveCategoryShooter(cs), 'p2', 'получатель стреляет сразу');
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, hostTotal - 1, 'у ведущего патрон ушёл');
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 0, 'ведущий не стрелял');
  assert.equal(totalShots(engine), before, 'сумма патронов раунда не меняется');
  assert.equal(cs.selectedThemeIndexes.length, selectedBeforePass, 'передача не добавляет тему в выбор');
  const free = cs.candidateThemeIndexes.find((index) => !cs.selectedThemeIndexes.includes(index));
  engine.shootCategory('p2', free);
  assert.equal(cs.selectedThemeIndexes.length, selectedBeforePass + 1, 'выстрел получателя добавляет одну тему');
  assert.equal(engine.state.categoryAmmoUsedByPlayer.p2, 2, 'один выстрел в круге и один по переданному патрону');
});

test('отмена передачи возвращает патрон ведущему и забирает у получателя', (t) => {
  const engine = makeEngine(t);
  const cs = engine.state.categorySelection;
  drainPlayers(engine);
  const p1Total = engine.state.categoryAmmoTotalByPlayer.p1;
  assert.equal(engine.passCategoryShot('__host__', 'p1'), true);
  engine.undoLastCategoryShot('__host__');
  assert.equal(engine.state.categoryAmmoTotalByPlayer.__host__, 1, 'патрон ведущего вернулся');
  assert.equal(engine.state.categoryAmmoTotalByPlayer.p1, p1Total, 'у получателя убран лишний патрон');
  assert.equal(engine._getActiveCategoryShooter(cs), '__host__', 'очередь снова у ведущего');
});

test('отмена выстрела получателя, потом передачи: состояние совпадает с исходным', (t) => {
  const engine = makeEngine(t);
  const cs = engine.state.categorySelection;
  drainPlayers(engine);
  engine.passCategoryShot('__host__', 'p2');
  const free = cs.candidateThemeIndexes.find((index) => !cs.selectedThemeIndexes.includes(index));
  engine.shootCategory('p2', free);
  engine.undoLastCategoryShot('__host__');
  assert.equal(engine._getActiveCategoryShooter(cs), 'p2', 'после отмены выстрела получатель снова стреляет');
  engine.undoLastCategoryShot('__host__');
  assert.equal(engine._getActiveCategoryShooter(cs), '__host__');
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 0);
});

test('передать патрон нельзя неизвестному, спектатору или самому ведущему', (t) => {
  const engine = makeEngine(t);
  drainPlayers(engine);
  assert.equal(engine.passCategoryShot('__host__', '__host__'), false);
  assert.equal(engine.passCategoryShot('__host__', 'nobody'), false);
  assert.equal(engine.state.categoryAmmoUsedByPlayer.__host__, 0, 'патрон при отказе не потрачен');
});

test('после передачи у ведущего нет патронов, и ход не возвращается к нему', (t) => {
  const engine = makeEngine(t);
  const cs = engine.state.categorySelection;
  drainPlayers(engine);
  engine.passCategoryShot('__host__', 'p1');
  const free = cs.candidateThemeIndexes.find((index) => !cs.selectedThemeIndexes.includes(index));
  engine.shootCategory('p1', free);
  // По кругу дальше стреляет p2, ведущий больше не стреляет: его патрон передан.
  assert.equal(engine._getActiveCategoryShooter(cs), 'p2');
  assert.notEqual(engine._getActiveCategoryShooter(cs), '__host__');
  assert.equal(engine.passCategoryShot('__host__', 'p2'), false, 'второй передачи нет: патрон один');
});
