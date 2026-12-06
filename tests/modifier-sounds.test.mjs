import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameEngine, MODIFIER_IDS, SCORE_ZERO_CHARGE_MS, SCORE_ZERO_PAUSE_MS, SCORE_ZERO_VFX_DURATION_MS } from '../js/state.js';

const AUDIO_DIR = new URL('../packs/media/audio/effects/modifiers/', import.meta.url).pathname;

function engineWithSounds() {
  const sounds = [];
  const engine = new GameEngine({ roomCode: 'SOUNDS', onSound: (name) => sounds.push(name) });
  engine.handlePlayerJoin('actor', { name: 'Атакующий' });
  engine.handlePlayerJoin('victim', { name: 'Жертва' });
  engine.state.phase = 'nothing_personal';
  engine.state.chooserId = 'actor';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тема',
    nominalCost: 100, question: { cost: 100, text: 'Вопрос', answer: 'Ответ' }
  };
  engine.state.players[0].score = 1000;
  engine.state.players[1].score = 800;
  return { engine, sounds };
}

function applyModifier(kind) {
  const { engine, sounds } = engineWithSounds();
  engine.state.modifierState = { kind, actorId: 'actor' };
  engine.resolveNothingPersonal('actor', 'victim');
  return { engine, sounds };
}

test('every modifier has its own audio file in the repository', () => {
  const files = new Set(fs.readdirSync(AUDIO_DIR).filter((f) => f.endsWith('.mp3')));
  assert.ok(files.size >= MODIFIER_IDS.length, `ожидали минимум ${MODIFIER_IDS.length} файлов, нашли ${files.size}`);

  const source = fs.readFileSync(new URL('../js/audio.js', import.meta.url).pathname, 'utf8');
  for (const kind of MODIFIER_IDS) {
    const match = source.match(new RegExp(`${kind}:\\s*'([^']+\\.mp3)'`));
    assert.ok(match, `для модификатора ${kind} не задан файл в audio.js`);
    assert.ok(files.has(match[1]), `файл ${match[1]} для ${kind} отсутствует в packs/media/audio/effects/modifiers/`);
  }
});

// «Ничего личного» звучит не в момент выбора жертвы, а вместе с огненной
// рамкой (клиентский zeroCharge), иначе кадр и звук расходятся на чужих экранах.
const ZERO_OUT_SILENT_AT_LAUNCH = 'nothing_personal';
// «Шулер» — обёртка: сначала шелест колоды, потом звук выпавшей пакости.
const WRAPPER = 'shuffler';

test('every modifier plays its own sound instead of a shared clip', () => {
  const played = new Map();
  for (const kind of MODIFIER_IDS) {
    const { engine, sounds } = applyModifier(kind);
    const modifierSounds = sounds.filter((name) => String(name).startsWith('modifier:'));
    played.set(kind, modifierSounds);
    engine.destroy();
  }

  for (const [kind, sounds] of played) {
    if (kind === ZERO_OUT_SILENT_AT_LAUNCH) {
      assert.deepEqual(sounds, [], 'обнуление молчит на старте: звук играет вместе с огненной рамкой');
      continue;
    }
    if (kind === WRAPPER) {
      assert.equal(sounds[0], 'modifier:shuffler', 'сначала шелест колоды и переворот карты');
      continue;
    }
    assert.deepEqual(sounds, [`modifier:${kind}`], `${kind} должен играть ровно свой звук, а сыграл ${JSON.stringify(sounds)}`);
  }
  const distinct = new Set([...played.entries()]
    .filter(([kind]) => kind !== ZERO_OUT_SILENT_AT_LAUNCH && kind !== WRAPPER)
    .map(([, sounds]) => sounds[0]));
  assert.equal(distinct.size, MODIFIER_IDS.length - 2, 'все остальные звуки разные');
});

test('the zero-out blast is a composed clip fired with the animation, not a voice clip', () => {
  const { engine, sounds } = applyModifier('nothing_personal');
  const event = engine.state.zeroOutEvent;
  assert.ok(event, 'событие обнуления должно быть в состоянии');
  assert.equal(
    event.finishAt - event.ts,
    SCORE_ZERO_CHARGE_MS + SCORE_ZERO_PAUSE_MS + SCORE_ZERO_VFX_DURATION_MS,
    'счёт обнуляется только после рамки, паузы и самой анимации'
  );
  assert.equal(event.chargeAt - event.ts, SCORE_ZERO_CHARGE_MS, 'момент зажигания рамки реплицируется всем');

  engine._finishPendingZeroOut(engine.state.pendingZeroOut.seq);
  assert.ok(!sounds.includes('effectApplied'), 'общий голосовой клип больше не используется');
  assert.ok(!sounds.includes('zeroedOut'), 'удар играет клиент ровно в момент вспышки, а не движок заранее');
  engine.destroy();
});

test('the client plays the composed blast file and the charge growl', () => {
  const appSource = fs.readFileSync(new URL('../js/app.js', import.meta.url).pathname, 'utf8');
  const audioSource = fs.readFileSync(new URL('../js/audio.js', import.meta.url).pathname, 'utf8');
  assert.match(appSource, /_playSoundByName\('zeroedOut'\)/, 'взрыв должен озвучиваться в момент вспышки');
  assert.match(appSource, /_playSoundByName\('zeroCharge'\)/, 'рамка должна звучать вместе с зажиганием');
  assert.match(audioSource, /effects\/zero-impact-composed\.mp3/, 'удар должен брать составной клип');
  const blast = new URL('../packs/media/audio/effects/zero-impact-composed.mp3', import.meta.url);
  assert.ok(fs.existsSync(blast.pathname), 'файл составного удара отсутствует');
  const orb = new URL('../packs/media/vfx/score-zero-orb-loop.webm', import.meta.url);
  assert.ok(fs.existsSync(orb.pathname), 'луп огненного шара для рамки отсутствует');
});

test('the score steal plays the coin clip when the wallet flies', () => {
  const { engine, sounds } = applyModifier('score_steal');
  assert.ok(sounds.includes('steal'), 'грабёж должен звенеть монетами');
  engine.destroy();
});

test('audio files stay small enough for a slow mobile connection', () => {
  for (const file of fs.readdirSync(AUDIO_DIR).filter((f) => f.endsWith('.mp3'))) {
    const size = fs.statSync(path.join(AUDIO_DIR, file)).size;
    assert.ok(size < 60 * 1024, `${file} весит ${Math.round(size / 1024)} КБ — слишком много для эффекта`);
  }
});

test('the party prank plays the full party song on loop', () => {
  const song = new URL('../packs/media/audio/party/oiia-psytrance-synth.mp3', import.meta.url).pathname;
  assert.ok(fs.existsSync(song), 'песня вечеринки лежит в packs/media/audio/party/');
  const source = fs.readFileSync(new URL('../js/audio.js', import.meta.url).pathname, 'utf8');
  assert.match(source, /packs\/media\/audio\/party\/oiia-psytrance-synth\.mp3/);
});

test('party music reaches players: the view sent after the auto prank carries its sound', (t) => {
  const views = [];
  const engine = new GameEngine({ roomCode: 'PARTYNET', onSound() {}, onChange: () => views.push(engine.buildViewFor('p1')) });
  t.after(() => engine.destroy());
  engine.handlePlayerJoin('p1', { name: 'Игрок' });
  engine.handlePlayerJoin('p2', { name: 'Игрок 2' });
  engine.state.chooserId = 'p1';
  engine.state.activeCell = {
    roundIndex: 0, themeIndex: 0, qIndex: 0, themeName: 'Тема', nominalCost: 100, modifier: 'party',
    question: { cost: 100, text: 'Вопрос', answer: 'Ответ' }
  };
  engine._proceedToCellQuestion();
  const last = views.at(-1);
  assert.ok(last, 'после открытия вопроса игрокам ушло состояние');
  assert.equal(last.questionView?.runtime?.effects?.party, true);
  assert.equal(last.lastSound?.name, 'modifier:party', 'последняя рассылка несёт звук вечеринки');
  assert.deepEqual(last.recentSounds.map((item) => item.name).slice(-2), ['cellOpen', 'modifier:party']);
});
