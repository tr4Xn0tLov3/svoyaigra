import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameEngine, MODIFIER_CATALOG, HIDDEN_MODIFIER_IDS } from '../js/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(fs.readFileSync(path.join(root, 'packs/friends-party.json'), 'utf8'));

function makeEngine(t) {
  const engine = new GameEngine({ roomCode: 'TEST', onChange() {}, onSound() {} });
  engine.setPack(pack);
  engine.handlePlayerJoin('p1', { name: 'Игрок 1' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  t.after(() => { engine._stopTimer(); clearInterval(engine._tickInterval); clearTimeout(engine._cellPreviewTimeout); });
  engine.startGame();
  engine.state.chooserId = 'p1';
  engine.state.phase = 'board';
  return engine;
}

test('варды: по два на раунд, не на ячейках с пакостью и не на тематических', (t) => {
  const engine = makeEngine(t);
  engine.state.runtimeWards.forEach((grid, rIdx) => {
    let count = 0;
    grid.forEach((row, tIdx) => row.forEach((isWard, qIdx) => {
      if (!isWard) return;
      count += 1;
      assert.equal(engine.state.runtimeModifiers[rIdx][tIdx][qIdx], null, 'на ячейке варда нет пакости');
      assert.equal(engine.pack.rounds[rIdx].themes[tIdx].questions[qIdx].type, 'normal');
    }));
    assert.ok(count <= 2, `в раунде не больше двух вардов (найдено ${count})`);
  });
});

test('варды: показывают пакости только из квадрата 3×3, без самой ячейки, до 5 штук', (t) => {
  const engine = makeEngine(t);
  const rIdx = 0;
  // Очищаем раунд и расставляем пакости вокруг (1,1)
  engine.state.runtimeModifiers[rIdx] = engine.state.runtimeModifiers[rIdx].map((row) => row.map(() => null));
  engine.state.runtimeModifiers[rIdx][0][0] = 'mud_screen';
  engine.state.runtimeModifiers[rIdx][1][2] = 'upside_down';
  engine.state.runtimeModifiers[rIdx][2][1] = 'score_steal';
  engine.state.runtimeModifiers[rIdx][1][1] = 'cursed_mark'; // сама ячейка: не показываем
  engine.state.runtimeModifiers[rIdx][4][4] = 'voice_chipmunk'; // далеко: не показываем
  const items = engine._wardRevealItems(rIdx, 1, 1);
  const kinds = items.map((it) => it.modifierId).sort();
  assert.deepEqual(kinds, ['mud_screen', 'score_steal', 'upside_down'].sort());
  assert.ok(items.every((it) => it.icon && it.title));
  assert.ok(items.length <= 5);
});

test('варды: выбор вопроса с вардом ведёт в ward_reveal, а не сразу к вопросу', (t) => {
  const engine = makeEngine(t);
  const rIdx = 0;
  engine.state.runtimeModifiers[rIdx] = engine.state.runtimeModifiers[rIdx].map((row) => row.map(() => null));
  engine.state.runtimeWards[rIdx] = engine.state.runtimeWards[rIdx].map((row) => row.map(() => false));
  engine.state.runtimeWards[rIdx][1][1] = true;
  engine.state.runtimeModifiers[rIdx][0][1] = 'upside_down';
  engine.selectCell('p1', 1, 1);
  assert.equal(engine.state.phase, 'cell_preview');
  engine._afterCellPreview(true);
  assert.equal(engine.state.phase, 'ward_reveal');
  assert.equal(engine.state.wardReveal.actorId, 'p1');
  assert.equal(engine.state.wardReveal.items.length, 1);
  // Другой игрок не может подтвердить
  assert.equal(engine.ackWardReveal('p2'), false);
  assert.equal(engine.state.phase, 'ward_reveal');
  // Выбравший подтверждает — дальше вопрос (с пакостью — сначала её выбор)
  assert.equal(engine.ackWardReveal('p1'), true);
  assert.notEqual(engine.state.phase, 'ward_reveal');
  assert.equal(engine.state.wardReveal, null);
});

test('варды: игрок видит список только себе, остальные — что смотрят', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'ward_reveal';
  engine.state.wardReveal = { actorId: 'p1', items: [{ icon: '🍄', title: 'Грязь', themeName: 'Т', cost: 100, modifierId: 'mud_screen' }], seq: 1 };
  const own = engine.buildViewFor('p1');
  const other = engine.buildViewFor('p2');
  const host = engine.buildViewFor('__host__');
  assert.equal(own.wardReveal.items.length, 1);
  assert.equal(host.wardReveal.items.length, 1);
  assert.equal(other.wardReveal.items, null, 'чужой игрок список не видит');
  assert.equal(other.wardReveal.actorId, 'p1');
});

test('варды: метка на доске видна только ведущему (игроки узнают о ней по клику)', (t) => {
  const engine = makeEngine(t);
  engine.state.runtimeWards[0][0][0] = true;
  const hostView = engine.buildViewFor('__host__');
  const playerView = engine.buildViewFor('p2');
  assert.equal(hostView.board.themes[0].cells[0].ward, true);
  assert.equal(playerView.board.themes[0].cells[0].ward, undefined);
});

test('ведущий стреляет последним: порядок после старта и смены стартера', (t) => {
  const engine = makeEngine(t);
  const order = ['p1', 'p2', '__host__'];
  assert.deepEqual(engine._orderShooters(order, 'p2'), ['p2', 'p1', '__host__'], 'ведущий в конце после поворота');
  assert.deepEqual(engine._orderShooters(order, 'p1'), ['p1', 'p2', '__host__']);
  assert.deepEqual(engine._orderShooters(['__host__'], '__host__'), ['__host__'], 'соло: только ведущий');
});

test('ведущий не может стать стартером, пока у игроков есть патроны', (t) => {
  const engine = makeEngine(t);
  engine.state.phase = 'category_select';
  engine.state.categorySelection = { turnPlayerIds: ['p1', 'p2', '__host__'], starterPlayerId: 'p1', battleStarted: false, roundIndex: 0, selectedThemeIndexes: [], candidateThemeIndexes: [0, 1, 2], requiredCount: 3 };
  engine.state.categoryAmmoDistributed = true;
  engine.state.categoryAmmoTotalByPlayer = { p1: 2, p2: 2, __host__: 1 };
  engine.state.categoryAmmoUsedByPlayer = { p1: 0, p2: 0, __host__: 0 };
  assert.equal(engine.setCategoryStarter('__host__', '__host__'), false);
  assert.equal(engine.setCategoryStarter('__host__', 'p2'), true);
  assert.deepEqual(engine.state.categorySelection.turnPlayerIds, ['p2', 'p1', '__host__']);
});

test('варды: квадрат 3×3 совпадает со списком, центр — сам вопрос', (t) => {
  const engine = makeEngine(t);
  const rIdx = 0;
  engine.state.runtimeModifiers[rIdx] = engine.state.runtimeModifiers[rIdx].map((row) => row.map(() => null));
  engine.state.runtimeModifiers[rIdx][0][0] = 'mud_screen';
  engine.state.runtimeModifiers[rIdx][1][2] = 'upside_down';
  engine.state.runtimeModifiers[rIdx][2][1] = 'score_steal';
  engine.state.runtimeModifiers[rIdx][1][1] = 'cursed_mark';
  const grid = engine._wardRevealGrid(rIdx, 1, 1);
  assert.equal(grid.length, 9);
  assert.equal(grid[4].center, true);
  const kinds = grid.filter((c) => c && !c.center).map((c) => c.modifierId).sort();
  assert.deepEqual(kinds, ['mud_screen', 'score_steal', 'upside_down'].sort());
  // Позиции: (0,0) — верхний левый, (1,2) — правый средний, (2,1) — нижний средний.
  assert.equal(grid[0].modifierId, 'mud_screen');
  assert.equal(grid[5].modifierId, 'upside_down');
  assert.equal(grid[7].modifierId, 'score_steal');
});

test('варды: квадрат остаётся на доске только у вскрывшего игрока до конца раунда', (t) => {
  const engine = makeEngine(t);
  engine.handlePlayerJoin('p3', { name: 'Игрок 3' });
  const rIdx = 0;
  engine.state.runtimeModifiers[rIdx] = engine.state.runtimeModifiers[rIdx].map((row) => row.map(() => null));
  engine.state.runtimeWards[rIdx] = engine.state.runtimeWards[rIdx].map((row) => row.map(() => false));
  engine.state.runtimeModifiers[rIdx][0][0] = 'mud_screen';
  engine.state.runtimeWards[rIdx][1][1] = true;
  engine.state.roundIndex = rIdx;
  engine.state.activeCell = { roundIndex: rIdx, themeIndex: 1, qIndex: 1, themeName: 'Т', nominalCost: 100, question: { cost: 100, text: 'Q', answer: 'A' }, pickedBy: 'p1' };
  engine.state.wardReveal = {
    actorId: 'p1',
    items: engine._wardRevealItems(rIdx, 1, 1),
    grid: engine._wardRevealGrid(rIdx, 1, 1),
    square: { roundIndex: rIdx, themeIndex: 1, qIndex: 1 },
    seq: 1
  };
  engine.state.phase = 'ward_reveal';
  engine.ackWardReveal('p1');

  const cellAt = (view, tIdx, qIdx) => view.board.themes.find((th) => th.themeIndex === tIdx).cells[qIdx];
  const mine = engine.buildViewFor('p1');
  assert.equal(cellAt(mine, 0, 0).wardIcon, MODIFIER_CATALOG.mud_screen.icon, 'вскрывший видит пакость на клетке');
  assert.equal(engine.buildViewFor('p2').board.themes.some((th) => th.cells.some((c) => c.wardIcon)), false, 'другой игрок не видит');
  assert.equal(engine.buildViewFor('p3').board.themes.some((th) => th.cells.some((c) => c.wardIcon)), false, 'третий игрок не видит');
  assert.equal(engine.buildViewFor('__host__').board.themes.some((th) => th.cells.some((c) => c.wardIcon)), false, 'ведущему поле не нужно: он видит всё по своей подсказке');

  // Смена раунда: квадрат пропадает
  engine.state.roundIndex = 1;
  assert.equal(engine.buildViewFor('p1').board?.themes?.some((th) => th.cells.some((c) => c.wardIcon)) || false, false);
});

test('варды: игрок видит все пакости квадрата (без лимита 5), панель на доске, у других её нет', (t) => {
  const engine = makeEngine(t);
  engine.handlePlayerJoin('p3', { name: 'Игрок 3' });
  const rIdx = 0;
  engine.state.runtimeModifiers[rIdx] = engine.state.runtimeModifiers[rIdx].map((row) => row.map(() => null));
  engine.state.runtimeWards[rIdx] = engine.state.runtimeWards[rIdx].map((row) => row.map(() => false));
  // Все восемь клеток вокруг (1,1) с пакостями
  const kinds = ['mud_screen', 'upside_down', 'score_steal', 'cursed_mark', 'voice_chipmunk', 'mud_screen', 'upside_down', 'score_steal'];
  let k = 0;
  for (let dt = -1; dt <= 1; dt += 1) for (let dq = -1; dq <= 1; dq += 1) {
    if (!dt && !dq) continue;
    engine.state.runtimeModifiers[rIdx][1 + dt][1 + dq] = kinds[k++];
  }
  engine.state.runtimeWards[rIdx][1][1] = true;
  engine.state.roundIndex = rIdx;
  engine.state.activeCell = { roundIndex: rIdx, themeIndex: 1, qIndex: 1, themeName: 'Т', nominalCost: 100, question: { cost: 100, text: 'Q', answer: 'A' }, pickedBy: 'p1' };
  engine.state.wardReveal = {
    actorId: 'p1',
    items: engine._wardRevealItems(rIdx, 1, 1),
    grid: engine._wardRevealGrid(rIdx, 1, 1),
    square: { roundIndex: rIdx, themeIndex: 1, qIndex: 1 },
    seq: 1
  };
  engine.state.phase = 'ward_reveal';
  engine.ackWardReveal('p1');

  const mine = engine.buildViewFor('p1');
  assert.ok(mine.board.wardSquare, 'у вскрывшего есть панель квадрата');
  const real = mine.board.wardSquare.grid.filter((c) => c && !c.center);
  assert.equal(real.length, 8, 'все восемь пакостей, без лимита');
  assert.equal(mine.wardReveal ?? null, null, 'сам вард после подтверждения закрыт');
  assert.equal(engine.buildViewFor('p2').board.wardSquare ?? null, null, 'второй игрок панели не видит');
  assert.equal(engine.buildViewFor('__host__').board.wardSquare ?? null, null, 'ведущему панель не нужна');
});

test('варды: квадрат берёт соседей по доске, а не по паку — пакости всех соседних выбранных тем видны на доске', (t) => {
  const engine = makeEngine(t);
  const r = 0;
  // Раскладка доски: выбраны не все темы, соседи по паку (1 и 3) на доске не стоят.
  engine.state.selectedThemeIndexesByRound[r] = [0, 2, 4, 5, 7, 8];
  const mods = engine.state.runtimeModifiers[r];
  for (const row of mods) row.fill(null);
  for (const tIdx of [0, 1, 2, 3, 4]) for (const qIdx of [1, 2, 3]) mods[tIdx][qIdx] = 'nothing_personal';
  const columns = engine._wardColumns(r, 2);
  assert.deepEqual(columns, [0, 2, 4], 'колонки квадрата — соседи на доске');
  const grid = engine._wardRevealGrid(r, 2, 2);
  const inSquare = grid.filter((c) => c && !c.center).length;
  assert.equal(inSquare, 8, 'в квадрате восемь соседних клеток: две в своей колонке и по три у соседних колонок доски');
  engine.state.wardSquare = { playerId: 'p1', roundIndex: r, themeIndex: 2, qIndex: 2, themeName: 'Т', cost: 100, grid, columns };
  const view = engine.buildViewFor('p1');
  const shown = view.board.themes.flatMap((th) => th.cells.filter((c) => c.wardIcon)).length;
  assert.equal(shown, inSquare, 'игрок видит на доске все пакости квадрата, а не только свою колонку');
  engine._stopTimer();
});
