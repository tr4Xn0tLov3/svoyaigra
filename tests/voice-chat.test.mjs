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
