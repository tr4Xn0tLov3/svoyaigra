import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import WebSocket from 'ws';

async function unusedPort() {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', resolve).once('error', reject));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function startRelay() {
  const port = await unusedPort();
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore'
  });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(300) });
      if (res.ok) return { port, child };
    } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  child.kill('SIGKILL');
  throw new Error('relay did not start');
}

async function stopRelay({ child }) {
  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('exit', resolve));
}

test('the relay ignores a flood instead of forwarding every packet', async (t) => {
  const relay = await startRelay();
  t.after(() => stopRelay(relay));

  const hostToken = 'a'.repeat(48);
  const host = new WebSocket(`ws://127.0.0.1:${relay.port}/ws?room=FLOOD&role=host&token=${hostToken}`);
  await new Promise((resolve, reject) => {
    host.once('open', resolve);
    host.once('error', reject);
  });

  let received = 0;
  host.on('message', (raw) => {
    const packet = JSON.parse(raw.toString());
    if (packet.direction === 'to_host') received += 1;
  });

  const player = new WebSocket(`ws://127.0.0.1:${relay.port}/ws?room=FLOOD&role=player&pid=p_flood`);
  await new Promise((resolve, reject) => {
    player.once('open', resolve);
    player.once('error', reject);
  });

  // Шлём 400 пакетов очередью — релей не должен пропустить все.
  for (let i = 0; i < 400; i += 1) {
    player.send(JSON.stringify({ direction: 'to_host', playerId: 'p_flood', payload: { action: 'CHAT_MESSAGE', text: `f${i}` } }));
  }

  await new Promise((resolve) => setTimeout(resolve, 600));

  assert.ok(received > 0, 'часть пакетов должна пройти');
  assert.ok(received < 400, `флуд должен ограничиваться, а прошло ${received} из 400`);

  player.close();
  host.close();
});

test('the deezer proxy answers 429 for a burst of requests', async (t) => {
  const relay = await startRelay();
  t.after(() => stopRelay(relay));

  const statuses = [];
  for (let i = 0; i < 90; i += 1) {
    const res = await fetch(`http://127.0.0.1:${relay.port}/api/deezer-preview/3135556`);
    statuses.push(res.status);
    if (res.status === 429) break;
  }

  assert.ok(statuses.includes(429), `ожидали 429 в серии из ${statuses.length} запросов`);
});
