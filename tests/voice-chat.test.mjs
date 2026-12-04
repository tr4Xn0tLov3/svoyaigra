import test from 'node:test';
import assert from 'node:assert/strict';

// js/voice.js touches window/navigator only inside classes; the VoiceRoom book
// is pure, so it can be exercised in Node directly.
const { VoiceRoom } = await import('../js/voice.js');

function makeRoom() {
  const sent = [];
  const room = new VoiceRoom({ sendToPlayer: (pid, payload) => sent.push({ pid, payload }) });
  return { room, sent, to: (pid) => sent.filter((m) => m.pid === pid).map((m) => m.payload) };
}

test('the host introduces a new voice member to everyone already in the room', () => {
  const { room, to } = makeRoom();
  room.setHostEnabled(true);
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setMember('p2', { enabled: true, name: 'Боря' });

  // p1 was alone: it only had to reach the host.
  assert.deepEqual(to('p1').find((m) => m.type === 'VOICE_PEERS').peers, [{ id: 'host', initiator: true }]);

  // p2 joins and offers to the host and to p1.
  const peers = to('p2').find((m) => m.type === 'VOICE_PEERS').peers;
  assert.deepEqual(peers.map((p) => p.id), ['host', 'p1']);
  assert.ok(peers.every((p) => p.initiator), 'the newcomer is the side that offers');

  // p1 learns about the newcomer and does NOT offer back (no glare).
  const join = to('p1').find((m) => m.type === 'VOICE_PEER_JOIN');
  assert.equal(join.peerId, 'p2');
  assert.equal(join.initiate, false);
});

test('a host that is not in voice is never offered to (no unanswered offer)', () => {
  const { room, to } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  assert.deepEqual(to('p1').find((m) => m.type === 'VOICE_PEERS').peers, []);
});

test('host joining voice later: players wait, the host offers — exactly one initiator per pair', () => {
  const { room, to } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setMember('p2', { enabled: true, name: 'Боря' });
  const mustCall = room.setHostEnabled(true);
  assert.deepEqual(mustCall, ['p1', 'p2'], 'the host offers to everyone already in voice');
  for (const pid of ['p1', 'p2']) {
    const join = to(pid).find((m) => m.type === 'VOICE_PEER_JOIN' && m.peerId === 'host');
    assert.ok(join, `${pid} is told about the host`);
    assert.equal(join.initiate, false, `${pid} waits for the host's offer`);
  }
  // Turning the host's voice off tears the host link down for players.
  room.setHostEnabled(false);
  assert.ok(to('p1').some((m) => m.type === 'VOICE_PEER_LEAVE' && m.peerId === 'host'));
  assert.deepEqual(room.setHostEnabled(false), []);
});

test('the host broadcasts its own speaking flag to players with from=host', () => {
  const { room, sent } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  sent.length = 0;
  room.broadcastFromHost({ type: 'VOICE_SPEAKING', speaking: true });
  assert.deepEqual(sent, [{ pid: 'p1', payload: { type: 'VOICE_SPEAKING', speaking: true, from: 'host' } }]);
});

test('voice TURN endpoint is derived from the realtime WebSocket URL', async () => {
  const { turnEndpoint } = await import('../js/voice.js');
  assert.equal(turnEndpoint('wss://igra.example.tech/ws'), 'https://igra.example.tech/api/turn');
  assert.equal(turnEndpoint('ws://localhost:8090/ws'), 'http://localhost:8090/api/turn');
  assert.equal(turnEndpoint(''), '');
});

test('player app keeps the real sender of relayed voice packets', async () => {
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /_handleVoicePacket\(String\(payload\.from \|\| 'host'\), payload\)/,
    'a player-to-player offer must not be treated as an offer from the host');
});

test('the shipped ICE list has no dead public relay', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/voice.js', import.meta.url), 'utf8');
  assert.ok(!/turn:openrelay\.metered\.ca/.test(src), 'openrelay.metered.ca resolves to 192.0.2.1 and never relays');
});

test('a player leaving voice tears the peer down for everyone else', () => {
  const { room, sent } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setMember('p2', { enabled: true, name: 'Боря' });
  sent.length = 0;
  room.removeMember('p2');
  assert.deepEqual(sent.filter((m) => m.pid === 'p1').map((m) => m.payload.type), ['VOICE_PEER_LEAVE', 'VOICE_ROSTER']);
  assert.ok(!room.members.has('p2'));
});

test('signaling is relayed only to known members and always carries the sender', () => {
  const { room, sent } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setMember('p2', { enabled: true, name: 'Боря' });
  sent.length = 0;

  room.relay('p1', 'p2', { type: 'VOICE_OFFER', sdp: { type: 'offer', sdp: 'v=0' } });
  room.relay('p1', 'stranger', { type: 'VOICE_OFFER', sdp: {} });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].pid, 'p2');
  assert.equal(sent[0].payload.from, 'p1');
});

test('the mute roster is broadcast so avatars can show who is quiet', () => {
  const { room, to } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setMember('p2', { enabled: true, name: 'Боря' });
  room.setMuted('p1', true, false);
  const roster = to('p2').filter((m) => m.type === 'VOICE_ROSTER').pop().members;
  assert.deepEqual(roster, [{ id: 'p1', muted: true, forced: false }, { id: 'p2', muted: true, forced: false }]);
});

test('turning voice off removes the member instead of leaving a ghost', () => {
  const { room } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setMember('p1', { enabled: false });
  assert.equal(room.members.size, 0);
});
test('players see on the host seat whether the host microphone is open', () => {
  const { room, to } = makeRoom();
  room.setMember('p1', { enabled: true, name: 'Аня' });
  room.setHostEnabled(true);
  room.setHostMuted(false);
  const roster = to('p1').filter((m) => m.type === 'VOICE_ROSTER').pop().members;
  assert.deepEqual(roster.find((m) => m.id === 'host'), { id: 'host', muted: false, forced: false, host: true });
});

test('the host speaks with an open mic and is never force-muted by music questions', async () => {
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /voice\.setMuted\(!hostSpeaks\)/, 'host joins voice with the microphone open');
  assert.match(app, /const reason = this\.role !== 'host' && hasAudioQuestion/, 'host is exempt from forced mute');
});
