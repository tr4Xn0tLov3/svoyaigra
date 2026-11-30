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

async function waitForHealth(port) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) });
      if (response.ok) return response.json();
    } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error('Realtime server did not become healthy');
}

function connect(port, visitorId) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?presence=1&visitor=${visitorId}`);
  ws.counts = [];
  ws.on('message', (raw) => {
    const packet = JSON.parse(raw.toString());
    if (packet.type === 'ONLINE_COUNT') ws.counts.push(packet.count);
  });
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

async function waitForCount(ws, expected) {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (ws.counts.at(-1) === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  assert.fail(`Expected online count ${expected}; received ${JSON.stringify(ws.counts)}`);
}

async function closeSocket(ws) {
  if (ws.readyState === WebSocket.CLOSED) return;
  await new Promise((resolve) => {
    ws.once('close', resolve);
    ws.close();
  });
}

// ws emits 'close' on the client before the server has finished its own
// close handler, so reading /health straight after close() is a race: the
// presence map may still hold the visitor for a few milliseconds.
async function waitForOnline(port, expected) {
  const deadline = Date.now() + 3000;
  let last = null;
  while (Date.now() < deadline) {
    last = await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json());
    if (last.online === expected) return last;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  assert.equal(last?.online, expected, `health online must settle at ${expected}`);
  return last;
}

test('site online counter counts unique browser IDs across tabs and removes disconnected visitors', async (t) => {
  const port = await unusedPort();
  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore'
  });
  const sockets = [];
  t.after(async () => {
    for (const socket of sockets) if (socket.readyState < WebSocket.CLOSING) await closeSocket(socket);
    server.kill('SIGTERM');
    await new Promise((resolve) => server.once('exit', resolve));
  });

  await waitForHealth(port);
  const firstTab = await connect(port, 'visitor_test_001'); sockets.push(firstTab);
  await waitForCount(firstTab, 1);
  const secondTab = await connect(port, 'visitor_test_001'); sockets.push(secondTab);
  await waitForCount(secondTab, 1);
  const otherBrowser = await connect(port, 'visitor_test_002'); sockets.push(otherBrowser);
  await waitForCount(firstTab, 2);
  await waitForCount(secondTab, 2);
  await waitForCount(otherBrowser, 2);

  await closeSocket(firstTab);
  await waitForOnline(port, 2);
  await closeSocket(secondTab);
  await waitForCount(otherBrowser, 1);
  await closeSocket(otherBrowser);
  await waitForOnline(port, 0);
});
