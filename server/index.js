import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 80);
const HEARTBEAT_MS = 25_000;
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const rooms = new Map();
const deezerPreviewCache = new Map();
const presenceVisitors = new Map();
const presenceConnections = new Set();
const httpBuckets = new Map();

function previewExpiry(url) {
  const match = String(url || '').match(/exp=(\d{9,})/);
  if (!match) return Date.now() + 3 * 60 * 1000;
  const signedExpiry = Number(match[1]) * 1000 - 60 * 1000;
  return Math.max(Date.now() + 15 * 1000, Math.min(signedExpiry, Date.now() + 24 * 60 * 60 * 1000));
}

async function resolveDeezerPreview(trackId) {
  const now = Date.now();
  const cached = deezerPreviewCache.get(trackId);
  if (cached && cached.expiresAt > now) return cached.promise;
  deezerPreviewCache.delete(trackId);

  const promise = (async () => {
    const response = await fetch(`https://api.deezer.com/track/${encodeURIComponent(trackId)}`, {
      headers: { 'user-agent': 'svoya-igra-audio-preview-relay' },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Deezer returned HTTP ${response.status}`);
    const data = await response.json();
    if (data?.error) throw new Error(data.error.message || 'Deezer preview lookup failed');
    if (!data?.preview) throw new Error('This Deezer track has no preview');
    return { preview: data.preview, expiresAt: previewExpiry(data.preview) };
  })();
  const entry = { promise, expiresAt: now + 15_000 };
  deezerPreviewCache.set(trackId, entry);
  try {
    const result = await promise;
    entry.expiresAt = result.expiresAt;
    return result;
  } catch (error) {
    if (deezerPreviewCache.get(trackId) === entry) deezerPreviewCache.delete(trackId);
    throw error;
  }
}

// ── TURN for voice chat ───────────────────────────────────────────────────
// Browsers behind mobile carriers / symmetric NAT cannot reach each other with
// STUN alone. The game server hands out relay credentials so no secret ever
// sits in the static site. Two ways to configure it (env vars):
//  1) Cloudflare Realtime TURN (1000 GB/month free):
//       CF_TURN_KEY_ID, CF_TURN_API_TOKEN
//  2) Any TURN server with static credentials (Metered, coturn…):
//       TURN_URLS="turn:a.example:3478,turns:a.example:443?transport=tcp"
//       TURN_USERNAME, TURN_CREDENTIAL
const TURN_TTL_SEC = 12 * 60 * 60;
let turnCache = { servers: null, expiresAt: 0, promise: null };

async function fetchCloudflareTurn() {
  const keyId = process.env.CF_TURN_KEY_ID;
  const token = process.env.CF_TURN_API_TOKEN;
  if (!keyId || !token) return [];
  const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ttl: TURN_TTL_SEC }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Cloudflare TURN returned HTTP ${response.status}`);
  const data = await response.json();
  return Array.isArray(data?.iceServers) ? data.iceServers : (data?.iceServers ? [data.iceServers] : []);
}

function staticTurn() {
  const urls = String(process.env.TURN_URLS || '').split(',').map((u) => u.trim()).filter(Boolean);
  if (!urls.length) return [];
  const entry = { urls };
  if (process.env.TURN_USERNAME) entry.username = process.env.TURN_USERNAME;
  if (process.env.TURN_CREDENTIAL) entry.credential = process.env.TURN_CREDENTIAL;
  return [entry];
}

async function getTurnServers() {
  const now = Date.now();
  if (turnCache.servers && turnCache.expiresAt > now) return turnCache.servers;
  if (turnCache.promise) return turnCache.promise;
  turnCache.promise = (async () => {
    let servers = staticTurn();
    try {
      servers = [...(await fetchCloudflareTurn()), ...servers];
    } catch (error) {
      console.warn('TURN credentials failed:', error?.message || error);
    }
    // Credentials live 12 h; hand out the cached set for at most 1 h so every
    // client gets plenty of validity left.
    turnCache = { servers, expiresAt: Date.now() + (servers.length ? 60 * 60 * 1000 : 60 * 1000), promise: null };
    return servers;
  })();
  return turnCache.promise;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    const ip = clientIp(req);
    const bucket = httpBuckets.get(ip) || makeBucket(IP_RATE_LIMIT.capacity, IP_RATE_LIMIT.refillPerSec);
    httpBuckets.set(ip, bucket);
    if (!takeToken(bucket)) {
      res.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'retry-after': '5' });
      res.end(JSON.stringify({ error: 'Слишком много запросов, попробуйте через несколько секунд' }));
      return;
    }
  }
  if (url.pathname === '/api/turn') {
    const corsHeaders = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'Content-Type',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }
    const iceServers = await getTurnServers().catch(() => []);
    res.writeHead(200, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ iceServers, relay: iceServers.length > 0 }));
    return;
  }
  if (url.pathname.startsWith('/api/deezer-preview')) {
    const corsHeaders = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'Content-Type',
      'vary': 'Origin',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }
    const match = url.pathname.match(/^\/api\/deezer-preview\/(\d+)$/);
    if (req.method !== 'GET' || !match) {
      res.writeHead(400, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Expected GET /api/deezer-preview/{numeric-track-id}' }));
      return;
    }
    try {
      const result = await resolveDeezerPreview(match[1]);
      const maxAge = Math.max(0, Math.floor((result.expiresAt - Date.now()) / 1000));
      res.writeHead(200, {
        ...corsHeaders,
        'content-type': 'application/json; charset=utf-8',
        'cache-control': `public, max-age=${maxAge}`,
      });
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(502, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ error: String(error?.message || 'Deezer lookup failed') }));
    }
    return;
  }
  if (url.pathname === '/' || url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: true, service: 'svoya-igra-realtime', rooms: rooms.size, online: presenceVisitors.size }));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 });

function getRoom(code) {
  let room = rooms.get(code);
  if (!room) {
    room = { host: null, players: new Map(), views: new Map(), updatedAt: Date.now() };
    rooms.set(code, room);
  }
  room.updatedAt = Date.now();
  return room;
}

function send(ws, packet) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(packet));
}

function closeWith(ws, code, reason) {
  try { ws.close(code, reason); } catch { /* already closed */ }
}

// A public relay needs a floor against floods: one tab with a console can
// otherwise push thousands of packets per second to every player in the room.
const RATE_LIMIT = { capacity: 40, refillPerSec: 20 };
const VOICE_RATE_LIMIT = { capacity: 160, refillPerSec: 60 };
const IP_RATE_LIMIT = { capacity: 60, refillPerSec: 30 };

// Packets that carry nothing worth replaying to a reconnecting client.
function isTransient(payload) {
  const type = String(payload?.type || '');
  // Every VOICE_* packet is transport. VOICE_ROSTER / VOICE_PEERS used to be
  // saved as the player's "latest view", so a reconnecting player got a voice
  // roster instead of the game state.
  return type === 'CHAT_MESSAGE' || type.startsWith('VOICE_');
}

function makeBucket(capacity, refillPerSec) {
  return { tokens: capacity, capacity, refillPerSec, last: Date.now() };
}

function takeToken(bucket) {
  const now = Date.now();
  const refill = ((now - bucket.last) / 1000) * bucket.refillPerSec;
  if (refill > 0) {
    bucket.tokens = Math.min(bucket.capacity, bucket.tokens + refill);
    bucket.last = now;
  }
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'unknown';
}

function broadcastOnlineCount() {
  const packet = { type: 'ONLINE_COUNT', count: presenceVisitors.size };
  for (const client of presenceConnections) send(client, packet);
}

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/ws' && url.searchParams.get('presence') === '1') {
    const visitorId = url.searchParams.get('visitor') || '';
    if (!/^[a-zA-Z0-9_-]{8,80}$/.test(visitorId)) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.role = 'presence';
      ws.visitorId = visitorId;
      wss.emit('connection', ws, req);
    });
    return;
  }
  const roomCode = (url.searchParams.get('room') || '').trim().toUpperCase();
  const role = url.searchParams.get('role');
  const playerId = url.searchParams.get('pid') || '';
  const hostToken = url.searchParams.get('token') || '';
  const currentRoom = rooms.get(roomCode);
  const badRequest = url.pathname !== '/ws' || !/^[A-Z0-9]{3,12}$/.test(roomCode) || !['host', 'player'].includes(role) || (role === 'player' && !playerId) || (role === 'host' && !/^[a-f0-9]{48}$/.test(hostToken));
  const forbiddenHost = role === 'host' && currentRoom?.hostToken && currentRoom.hostToken !== hostToken;
  if (badRequest || forbiddenHost) {
    const status = forbiddenHost ? '403 Forbidden' : '400 Bad Request';
    socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.roomCode = roomCode;
    ws.role = role;
    ws.playerId = playerId;
    ws.hostToken = hostToken;
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.rateBucket = makeBucket(RATE_LIMIT.capacity, RATE_LIMIT.refillPerSec);
  // Voice signaling rides the same socket as the game, but ICE trickle can burst.
  // Media never passes through here, so a wider bucket costs the server nothing.
  ws.voiceBucket = makeBucket(VOICE_RATE_LIMIT.capacity, VOICE_RATE_LIMIT.refillPerSec);
  ws.on('pong', () => { ws.isAlive = true; });

  if (ws.role === 'presence') {
    let visitorSockets = presenceVisitors.get(ws.visitorId);
    const isNewVisitor = !visitorSockets;
    if (!visitorSockets) {
      visitorSockets = new Set();
      presenceVisitors.set(ws.visitorId, visitorSockets);
    }
    visitorSockets.add(ws);
    presenceConnections.add(ws);
    send(ws, { type: 'ONLINE_COUNT', count: presenceVisitors.size });
    if (isNewVisitor) broadcastOnlineCount();
    ws.on('close', () => {
      presenceConnections.delete(ws);
      const currentSockets = presenceVisitors.get(ws.visitorId);
      currentSockets?.delete(ws);
      if (currentSockets && currentSockets.size === 0) {
        presenceVisitors.delete(ws.visitorId);
        broadcastOnlineCount();
      }
    });
    ws.on('error', () => {});
    return;
  }

  const room = getRoom(ws.roomCode);
  if (ws.role === 'host') {
    if (room.hostToken && room.hostToken !== ws.hostToken) {
      closeWith(ws, 4003, 'Invalid host token');
      return;
    }
    room.hostToken = ws.hostToken;
    if (room.host && room.host !== ws) closeWith(room.host, 4001, 'Host reconnected');
    room.host = ws;
    send(ws, { type: 'ROOM_READY', roomCode: ws.roomCode });
    for (const client of room.players.values()) send(client, { type: 'HOST_READY' });
    // If the room already has saved individual views, immediately restore clients.
    for (const [targetId, packet] of room.views) {
      if (targetId === '__spectator__') {
        for (const client of room.players.values()) {
          if (client.isSpectator) send(client, packet);
        }
      } else {
        send(room.players.get(targetId), packet);
      }
    }
  } else {
    const previous = room.players.get(ws.playerId);
    if (previous && previous !== ws) closeWith(previous, 4001, 'Player reconnected');
    room.players.set(ws.playerId, ws);
    send(ws, { type: 'TRANSPORT_READY', roomCode: ws.roomCode });
    if (room.host) send(ws, { type: 'HOST_READY' });
    else send(ws, { type: 'HOST_OFFLINE' });
    send(room.host, { type: 'PLAYER_ONLINE', playerId: ws.playerId });
    const savedView = room.views.get(ws.playerId) || room.views.get('__spectator__');
    if (savedView) send(ws, savedView);
  }

  ws.on('message', (raw) => {
    const isVoice = raw.length && raw[0] === 0x7b && raw.includes('"VOICE_');
    if (!takeToken(isVoice ? ws.voiceBucket : ws.rateBucket)) return;
    room.updatedAt = Date.now();
    let packet;
    try { packet = JSON.parse(raw.toString()); } catch { return; }
    if (!packet || typeof packet !== 'object') return;

    if (ws.role === 'player') {
      if (packet.direction !== 'to_host') return;
      if (packet.playerId !== ws.playerId) return;
      const payload = packet.payload;
      if (payload?.action === 'JOIN') ws.isSpectator = Boolean(payload.isSpectator);
      send(room.host, packet);
      return;
    }

    if (packet.direction !== 'to_player') return;
    const targetId = packet.targetId;
    if (typeof targetId !== 'string') return;
    // Transient chat and voice signaling must not replace the persisted game view
    // for reconnecting clients. Voice packets are pure transport: a late-joining
    // player has to get STATE_SYNC, not a leftover offer.
    if (!isTransient(packet.payload)) room.views.set(targetId, packet);
    if (targetId === '__spectator__') {
      for (const client of room.players.values()) {
        if (client.isSpectator) send(client, packet);
      }
    } else {
      send(room.players.get(targetId), packet);
    }
  });

  ws.on('close', () => {
    const current = rooms.get(ws.roomCode);
    if (!current) return;
    if (ws.role === 'host' && current.host === ws) {
      current.host = null;
      for (const client of current.players.values()) send(client, { type: 'HOST_OFFLINE' });
    }
    if (ws.role === 'player' && current.players.get(ws.playerId) === ws) {
      current.players.delete(ws.playerId);
      send(current.host, { type: 'PLAYER_OFFLINE', playerId: ws.playerId });
    }
    current.updatedAt = Date.now();
  });
  ws.on('error', () => {});
});

const heartbeat = setInterval(() => {
  const now = Date.now();
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      closeWith(ws, 4000, 'Heartbeat timeout');
      continue;
    }
    ws.isAlive = false;
    try { ws.ping(); } catch { closeWith(ws, 4000, 'Heartbeat failed'); }
  }
  for (const [code, room] of rooms) {
    if (!room.host && room.players.size === 0 && now - room.updatedAt > ROOM_TTL_MS) rooms.delete(code);
  }
  // Buckets are refilled lazily, so stale IP entries can be dropped after a minute.
  if (httpBuckets.size > 5000) {
    for (const [ip, bucket] of httpBuckets) {
      if (now - bucket.last > 60_000) httpBuckets.delete(ip);
    }
  }
}, HEARTBEAT_MS);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Realtime server listening on 0.0.0.0:${PORT}`);
});

function shutdown() {
  clearInterval(heartbeat);
  for (const ws of wss.clients) closeWith(ws, 1001, 'Server restarting');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
