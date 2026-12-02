import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// VoiceMesh читает громкость из localStorage — в Node его нет.
globalThis.localStorage = globalThis.localStorage || {
  getItem: () => null, setItem: () => {}, removeItem: () => {},
};
globalThis.window = globalThis.window || {};

const { VoiceMesh } = await import('../js/voice.js');
const { MODIFIER_CATALOG, GameEngine } = await import('../js/state.js');
const { VOICE_EFFECTS, createVoiceEffectStream } = await import('../js/voice-effects.js');

// Голосовое проклятие: микрофонный поток подменяется эффектным, пиры получают
// уже изменённый трек, а снятие пакости возвращает обычный голос.

function fakeStream(label) {
  const track = { kind: 'audio', enabled: true, label };
  return { getAudioTracks: () => [track], getTracks: () => [track], track };
}

function fakeMesh() {
  const sent = [];
  const mesh = new VoiceMesh({
    selfId: 'p1', isHost: false, send: (packet) => sent.push(packet), onChange: () => {}, mic: false,
  });
  const replaced = [];
  const mic = fakeStream('mic');
  mesh.localStream = mic;
  mesh.started = true;
  mesh.muted = false;
  const pc = {
    getSenders: () => ([{ track: mic.track, replaceTrack: async (next) => replaced.push(next?.label ?? null) }]),
  };
  mesh.peers.set('p2', { pc, audio: null, pending: [], polite: true, name: 'Боря' });
  return { mesh, mic, replaced, sent };
}

test('the chipmunk curse is a real modifier with its own sound', () => {
  assert.ok(MODIFIER_IDS_HAS('voice_chipmunk'));
  assert.equal(MODIFIER_CATALOG.voice_chipmunk.allowSelf, false);
  assert.ok(fs.existsSync(new URL('../packs/media/audio/effects/modifiers/voice-chipmunk.mp3', import.meta.url)));
});

function MODIFIER_IDS_HAS(kind) {
  return Object.prototype.hasOwnProperty.call(MODIFIER_CATALOG, kind);
}

test('voice chat is offered the chipmunk curse only through the catalog pool', () => {
  const engine = new GameEngine({ roomCode: 'VOICE', onChange: () => {}, onSound: () => {} });
  try {
    const pool = engine._modifierPool ? engine._modifierPool() : null;
    if (pool) assert.ok(pool.includes('voice_chipmunk'));
  } finally {
    // У движка свой тик-интервал: без destroy тест висит до таймаута.
    engine.destroy();
  }
});

test('a cursed player sends the effected track and gets the mic back afterwards', async () => {
  const { mesh, mic, replaced } = fakeMesh();
  const effected = fakeStream('chipmunk');
  const factory = (stream) => {
    assert.equal(stream, mic, 'эффект строится из микрофонного потока');
    return { stream: effected, dispose: () => { disposals += 1; } };
  };
  let disposals = 0;

  await mesh.setVoiceEffect('chipmunk', factory);
  assert.equal(mesh.voiceEffect.kind, 'chipmunk');
  assert.deepEqual(replaced, ['chipmunk'], 'пир получил трек с эффектом');
  assert.equal(effected.track.enabled, true);

  // Микрофон закрыт — эффектный трек тоже молчит.
  mesh.setMuted(true);
  assert.equal(effected.track.enabled, false);
  mesh.setMuted(false);
  assert.equal(effected.track.enabled, true);

  // Пакость снята — возвращается обычный микрофон.
  await mesh.setVoiceEffect(null, factory);
  assert.equal(mesh.voiceEffect, null);
  assert.deepEqual(replaced, ['chipmunk', 'mic']);
  assert.equal(disposals, 1, 'аудио-граф закрыт');
});

test('a browser without Web Audio keeps the plain voice instead of breaking the call', async () => {
  const { mesh, replaced } = fakeMesh();
  const result = await mesh.setVoiceEffect('chipmunk', () => null);
  assert.equal(mesh.voiceEffect, null);
  assert.deepEqual(replaced, [], 'трек не менялся');
  assert.equal(result.active, true);
  // Без AudioContext модуль обязан отдать исходный поток, а не упасть.
  const plain = { getAudioTracks: () => [] };
  const fallback = createVoiceEffectStream(plain);
  assert.equal(fallback.stream, plain);
  assert.equal(typeof fallback.dispose, 'function');
});

test('voice effects declare the semitone shift each curse uses', () => {
  assert.ok(VOICE_EFFECTS.chipmunk.semitones > 0, 'бурундук звучит выше');
  assert.ok(VOICE_EFFECTS.monster.semitones < 0, 'монстр звучит ниже');
});


