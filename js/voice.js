// Voice chat over a WebRTC mesh.
//
// The game server is a relay, not an SFU: it forwards JSON packets between the
// host and every player, but it never touches media. So voice cannot go "through
// the server" — the browsers have to talk to each other directly. Every
// participant keeps one RTCPeerConnection per other participant, and the relay
// carries only the signaling (SDP + ICE candidates) plus tiny state changes such
// as muting.
//
// The host is the mesh hub. Every player connects to the host, and the host
// passes signaling between players that need a direct link to each other. That
// keeps a new player's join cost at one offer instead of a full mesh storm, and
// it means the host is the single place where "who is in the voice room" is
// decided.
//
// Browsers only hand out a microphone on a secure origin, so anything other than
// https:// or localhost silently fails here. `isSupported()` covers that.

const VOICE_ENABLED_KEY = 'si_voice_enabled';
const VOICE_VOLUME_KEY = 'si_voice_volume';

// STUN alone gets most home networks through NAT. Strict corporate networks and
// some mobile carriers need a TURN relay; set window.SI_TURN_URLS (and the
// credential) before the app boots to add one.
// STUN alone only works when both sides can be reached directly. Mobile carriers,
// symmetric NAT and strict corporate Wi-Fi block that, and the symptom the player
// sees is exactly "нужен TURN-сервер". So a free public TURN relay ships by
// default; window.SI_TURN_URLS still overrides it with the owner's own relay.
const DEFAULT_ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
];

export function iceServers() {
  const configured = window.SI_TURN_URLS;
  if (!configured) return DEFAULT_ICE;
  const urls = Array.isArray(configured) ? configured : [configured];
  const entry = { urls };
  if (window.SI_TURN_USERNAME) entry.username = window.SI_TURN_USERNAME;
  if (window.SI_TURN_CREDENTIAL) entry.credential = window.SI_TURN_CREDENTIAL;
  return [...DEFAULT_ICE, entry];
}

export function isSupported() {
  return Boolean(
    window.RTCPeerConnection
    && navigator.mediaDevices?.getUserMedia
    && (window.isSecureContext || location.hostname === 'localhost'),
  );
}

/** Why voice is off, in words a player can act on. */
export function unsupportedReason() {
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
    return 'Этот браузер не умеет голосовой чат. Откройте страницу в Chrome, Safari или Firefox.';
  }
  if (!(window.isSecureContext || location.hostname === 'localhost')) {
    return 'Микрофон браузер даёт только по https. Откройте сайт по защищённой ссылке https://…';
  }
  return '';
}

// Tracks are only "real" if a microphone is behind them. A muted player still
// keeps its track in the connection, which is what lets unmuting be instant
// instead of renegotiating.
export function loadVolume() {
  const raw = Number(localStorage.getItem(VOICE_VOLUME_KEY));
  return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : 0.9;
}

export function saveVolume(value) {
  try { localStorage.setItem(VOICE_VOLUME_KEY, String(value)); } catch { /* private mode */ }
}

export function loadEnabled() {
  try { return localStorage.getItem(VOICE_ENABLED_KEY) === '1'; } catch { return false; }
}

export function saveEnabled(value) {
  try { localStorage.setItem(VOICE_ENABLED_KEY, value ? '1' : '0'); } catch { /* private mode */ }
}

/**
 * Watches the local microphone and reports speech, so the UI can show who is
 * talking without decoding any audio in JS. One analyser on one stream; the
 * threshold adapts to the measured noise floor so a noisy room does not leave
 * the "speaking" light permanently on.
 */
export class SpeechMeter {
  constructor(stream, onChange, { threshold = 0.02, holdMs = 420, ratio = 2.2 } = {}) {
    this.onChange = onChange;
    this.threshold = threshold;
    this.holdMs = holdMs;
    // Adapted per room: a quiet bedroom and a loud kitchen need different floors,
    // and a fixed threshold either misses soft speakers or never turns off.
    this.ratio = ratio;
    this.noiseFloor = 0.002;
    this.speaking = false;
    this.lastLoudAt = 0;
    this.frame = null;
    this.stopped = false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !stream) return;
    try {
      this.ctx = new AudioCtx();
      this.source = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.6;
      this.source.connect(this.analyser);
      this.buffer = new Uint8Array(this.analyser.frequencyBinCount);
      this._tick();
    } catch {
      this.ctx = null;
    }
  }

  _tick() {
    if (this.stopped) return;
    this.frame = requestAnimationFrame(() => this._tick());
    if (!this.analyser) return;
    this.analyser.getByteTimeDomainData(this.buffer);
    let sum = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      const value = (this.buffer[i] - 128) / 128;
      sum += value * value;
    }
    const rms = Math.sqrt(sum / this.buffer.length);
    const now = performance.now();
    // The floor tracks the quietest recent frame and only creeps up slowly, so a
    // fan or an air conditioner raises the bar instead of triggering it.
    if (rms < this.noiseFloor) this.noiseFloor = rms;
    else this.noiseFloor += (rms - this.noiseFloor) * 0.0008;
    const bar = Math.max(this.threshold, this.noiseFloor * this.ratio);
    if (rms > bar) this.lastLoudAt = now;
    const speaking = now - this.lastLoudAt < this.holdMs;
    if (speaking !== this.speaking) {
      this.speaking = speaking;
      this.onChange?.(speaking);
    }
  }

  resume() {
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  destroy() {
    this.stopped = true;
    if (this.frame) cancelAnimationFrame(this.frame);
    try { this.source?.disconnect(); } catch { /* already gone */ }
    try { this.ctx?.close(); } catch { /* already gone */ }
    this.ctx = null;
  }
}

/**
 * One voice participant. Owns the microphone, one RTCPeerConnection per peer,
 * and the bookkeeping the mesh needs (who is connected, who is speaking, whether
 * the microphone is open).
 *
 * `send` must put a JSON payload on the game relay; the payload always has the
 * shape { type: 'VOICE_*', ... }. Incoming ones come back through `handleSignal`.
 */
export class VoiceMesh {
  /**
   * `mic: false` builds a listener-only mesh: it can join other people's voice
   * but never asks for microphone permission. Used by the solo mode, where there
   * is nobody to talk to.
   */
  constructor({ selfId, isHost, send, onChange, mic = true }) {
    this.selfId = String(selfId);
    this.isHost = Boolean(isHost);
    this.send = send;
    this.wantsMic = mic !== false;
    this.emitChange = onChange || (() => {});
    this.localStream = null;
    this.meter = null;
    this.peers = new Map(); // peerId -> { pc, audio, pending[], polite, name }
    this.muted = true;
    this.deafened = false;
    this.starting = null;
    this.started = false;
    this.error = '';
    this.volume = loadVolume();
    // While true the microphone stays closed even if the player is unmuted:
    // a music question is playing and everyone's voice would sit on top of it.
    this.forcedMute = false;
    this.forcedReason = '';
    // STUN covers most home networks. Behind a strict NAT or a corporate firewall
    // no direct path exists without a TURN relay, and the user deserves to know
    // that instead of sitting in silence.
    this.warning = '';
    this.speakingPeers = new Set();
    // Голосовое проклятие: null — обычный голос, иначе { kind, stream, dispose }.
    this.voiceEffect = null;
    this.sendStream = null;
    this.voiceEffectFactory = null;
  }

  get active() {
    return this.started && !this.error;
  }

  get micOpen() {
    return this.active && !this.muted && !this.forcedMute;
  }

  state() {
    return {
      active: this.active,
      micOpen: this.micOpen,
      muted: this.muted,
      forcedMute: this.forcedMute,
      forcedReason: this.forcedReason,
      deafened: this.deafened,
      error: this.error,
      warning: this.warning,
      volume: this.volume,
      speaking: [...this.speakingPeers],
      connectedPeers: [...this.peers.keys()].filter((id) => this.peers.get(id).audio),
    };
  }

  _changed() {
    this.emitChange(this.state());
  }

  async start() {
    if (this.started || this.starting) return this.starting;
    if (!this.wantsMic) {
      // Nothing to capture: the mesh only plays other participants.
      this.started = true;
      this.muted = true;
      this.error = '';
      this._changed();
      this.send({ type: 'VOICE_HELLO' });
      return;
    }
    if (!isSupported()) {
      this.error = 'Голосовой чат работает только на https и в браузере с поддержкой WebRTC.';
      this._changed();
      return;
    }
    this.starting = (async () => {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            // Voice-call tuning: the game already plays music, so the mic must
            // not pick it up from the speakers.
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
          video: false,
        });
      } catch (error) {
        this.error = error?.name === 'NotAllowedError'
          ? 'Микрофон запрещён. Разрешите доступ в настройках браузера.'
          : 'Не удалось включить микрофон.';
        this._changed();
        return;
      }
      // Start closed: joining the voice room must never broadcast the room
      // before the player asked for it.
      for (const track of this.localStream.getAudioTracks()) track.enabled = false;
      this.meter = new SpeechMeter(this.localStream, (speaking) => {
        if (!this.micOpen) return;
        this.send({ type: 'VOICE_SPEAKING', speaking });
      });
      this.started = true;
      this.error = '';
      this._changed();
      this.send({ type: 'VOICE_HELLO' });
    })();
    return this.starting;
  }

  /** Called by the host when it learns a player has voice enabled. */
  async addPeer(peerId, { initiator }) {
    const id = String(peerId);
    if (id === this.selfId) return null;
    if (!this.active) return null;
    const existing = this.peers.get(id);
    if (existing?.pc && existing.pc.connectionState !== 'failed' && existing.pc.connectionState !== 'closed') return existing;

    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const entry = { pc, audio: null, pending: [], polite: !initiator, name: '' };
    // A player only ever has a handful of peers; the host has one per player.
    // Keep the whole mesh on the same codec so every link renegotiates cheaply.
    this.peers.set(id, entry);

    const outgoing = this.sendStream || this.localStream;
    for (const track of outgoing?.getAudioTracks() || []) pc.addTrack(track, outgoing);
    // Grouping form rather than a bare `pc.addTransceiver()`: it forces one m-line
    // with sendrecv so the very first offer carries our microphone, even before
    // the remote side has said anything.
    if (initiator) pc.addTransceiver('audio', { direction: 'sendrecv' });

    pc.onicecandidate = (event) => {
      if (event.candidate) this.send({ type: 'VOICE_ICE', to: id, candidate: event.candidate.toJSON?.() || event.candidate });
    };
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      const audio = new Audio();
      audio.autoplay = true;
      audio.playsInline = true;
      audio.srcObject = stream;
      audio.volume = this.deafened ? 0 : this.volume;
      audio.play?.().catch(() => { /* the tap that enabled voice also unlocks playback */ });
      entry.audio = audio;
      this._changed();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        // One silent retry first: the first attempt usually fails because the NAT
        // mapping expired or the relay was picked too late, and a fresh ICE pass
        // through TURN tends to go through. Only complain when the retry fails too.
        if (!entry.iceRetried) {
          entry.iceRetried = true;
          try {
            pc.restartIce?.();
            entry.pc.createOffer({ iceRestart: true })
              .then((offer) => entry.pc.setLocalDescription(offer))
              .then(() => this.send({ type: 'VOICE_OFFER', to: id, sdp: entry.pc.localDescription }))
              .catch(() => { /* the warning below covers it */ });
          } catch { /* older browsers: fall through */ }
          this.warning = 'Связь не с первого раза — пробуем обходной канал…';
          this._changed();
          return;
        }
        this.warning = 'Не удалось пробить прямой канал: сеть слишком строгая. Нужен TURN-сервер — сообщите ведущему.';
        this._changed();
      }
      if (['failed', 'closed'].includes(pc.connectionState)) {
        this._dropPeer(id);
      } else if (pc.connectionState === 'connected') {
        this.warning = '';
        this._changed();
      }
    };
    pc.onnegotiationneeded = async () => {
      if (!initiator || pc.signalingState !== 'stable') return;
      try {
        await pc.setLocalDescription(await pc.createOffer());
        this.send({ type: 'VOICE_OFFER', to: id, sdp: pc.localDescription });
      } catch { /* the peer will retry on the next ICE restart */ }
    };

    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.send({ type: 'VOICE_OFFER', to: id, sdp: pc.localDescription });
    }
    this._changed();
    return entry;
  }

  // Perfect negotiation: the mesh can produce glare when two sides offer at the
  // same moment. The "polite" side yields and rolls back instead of failing.
  async handleSignal(payload) {
    if (!this.active) return;
    const from = String(payload.from || '');
    if (!from || from === this.selfId) return;

    if (payload.type === 'VOICE_OFFER') {
      const entry = this.peers.get(from) || await this.addPeer(from, { initiator: false });
      if (!entry) return;
      const { pc } = entry;
      const collision = pc.signalingState !== 'stable';
      if (collision && !entry.polite) return;
      try {
        if (collision) await pc.setLocalDescription({ type: 'rollback' });
        await pc.setRemoteDescription(payload.sdp);
        await this._flushIce(entry);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send({ type: 'VOICE_ANSWER', to: from, sdp: pc.localDescription });
      } catch { /* peer will retry */ }
      return;
    }

    if (payload.type === 'VOICE_ANSWER') {
      const entry = this.peers.get(from);
      if (!entry) return;
      try {
        await entry.pc.setRemoteDescription(payload.sdp);
        await this._flushIce(entry);
      } catch { /* stale answer from a renegotiation that already moved on */ }
      return;
    }

    if (payload.type === 'VOICE_ICE') {
      const entry = this.peers.get(from);
      if (!entry) return;
      if (entry.pc.remoteDescription) {
        try { await entry.pc.addIceCandidate(payload.candidate); } catch { /* gone */ }
      } else {
        entry.pending.push(payload.candidate);
      }
      return;
    }

    if (payload.type === 'VOICE_SPEAKING') {
      if (payload.speaking) this.speakingPeers.add(from);
      else this.speakingPeers.delete(from);
      this._changed();
      return;
    }

    if (payload.type === 'VOICE_STATE') {
      // The host tells the room who has voice on, so avatars can show it before
      // the media connection is even up.
      const entry = this.peers.get(from);
      if (entry) entry.name = payload.name || entry.name;
      if (payload.enabled) this.speakingPeers.delete(from);
      this._changed();
    }
  }

  async _flushIce(entry) {
    const queued = entry.pending.splice(0);
    for (const candidate of queued) {
      try { await entry.pc.addIceCandidate(candidate); } catch { /* gone */ }
    }
  }

  _dropPeer(peerId) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try { entry.pc.close(); } catch { /* already closed */ }
    try { entry.audio?.pause(); } catch { /* already gone */ }
    if (entry.audio) entry.audio.srcObject = null;
    this.peers.delete(peerId);
    this.speakingPeers.delete(peerId);
    this._changed();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyMic();
    this.send({ type: 'VOICE_MUTE', muted: this.muted });
    if (this.meter && this.micOpen) this.meter.resume();
    this._changed();
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setDeafened(deafened) {
    this.deafened = Boolean(deafened);
    for (const entry of this.peers.values()) {
      if (entry.audio) entry.audio.volume = this.deafened ? 0 : this.volume;
    }
    this._changed();
  }

  setVolume(value) {
    const next = Math.min(1, Math.max(0.05, Number(value) || 0.9));
    this.volume = next;
    saveVolume(next);
    for (const entry of this.peers.values()) {
      if (entry.audio) entry.audio.volume = this.deafened ? 0 : next;
    }
    this._changed();
  }

  /**
   * Auto-mute during music and sound questions. The track is the question, so
   * open microphones would both leak the answer and bury the audio.
   */
  setForcedMute(forced, reason = '') {
    const next = Boolean(forced);
    if (next === this.forcedMute && reason === this.forcedReason) return;
    this.forcedMute = next;
    this.forcedReason = next ? reason : '';
    this._applyMic();
    this.send({ type: 'VOICE_MUTE', muted: !this.micOpen, forced: this.forcedMute, reason: this.forcedReason });
    this._changed();
  }

  /**
   * Голосовое проклятие модификатора. Поток с эффектом встаёт вместо микрофонного
   * у всех уже подключённых пиров, а новые соединения берут его сразу.
   * `factory` инжектируется в тестах; в браузере берётся из voice-effects.js.
   */
  async setVoiceEffect(kind, factory = this.voiceEffectFactory) {
    const wanted = kind || null;
    if (wanted === (this.voiceEffect?.kind || null)) return this.state();
    this._disposeVoiceEffect();
    if (!wanted || !this.localStream) {
      this.voiceEffect = null;
      await this._swapOutgoingStream(this.localStream);
      this._changed();
      return this.state();
    }
    const build = factory || (await import('./voice-effects.js')).createVoiceEffectStream;
    let effected = null;
    try {
      effected = build(this.localStream, { kind: wanted });
    } catch {
      effected = null;
    }
    // Модуль эффектов ещё не готов — вернёмся к этой пакости на следующем sync.
    if (!effected && !factory) return this.state();
    // Эффект не собрался — голос остаётся обычным, играть можно дальше.
    if (!effected?.stream) return this.state();
    this.voiceEffect = { kind: wanted, stream: effected.stream, dispose: effected.dispose };
    const track = effected.stream.getAudioTracks()[0];
    // Микрофон закрыт — эффект ждёт, но уходит пирам уже в новой версии.
    if (track) track.enabled = this.micOpen;
    await this._swapOutgoingStream(effected.stream);
    this._changed();
    return this.state();
  }

  _disposeVoiceEffect() {
    const previous = this.voiceEffect;
    this.voiceEffect = null;
    try { previous?.dispose?.(); } catch { /* уже закрыт */ }
  }

  /** Подменяет трек во всех отправляющих трансиверах и в localStream. */
  async _swapOutgoingStream(nextStream) {
    this.sendStream = nextStream || null;
    const track = nextStream?.getAudioTracks?.()[0] || null;
    for (const entry of this.peers.values()) {
      const sender = entry.pc?.getSenders?.().find((item) => item.track?.kind === 'audio' || item.track === null);
      if (!sender || typeof sender.replaceTrack !== 'function') continue;
      try { await sender.replaceTrack(track); } catch { /* пир отвалится сам */ }
    }
  }

  _applyMic() {
    const open = this.micOpen;
    for (const track of this.localStream?.getAudioTracks() || []) track.enabled = open;
    // Трек с эффектом живёт отдельно: у него свой флаг enabled.
    for (const track of this.sendStream?.getAudioTracks() || []) track.enabled = open;
    if (!open) this.send({ type: 'VOICE_SPEAKING', speaking: false });
  }

  destroy() {
    this._disposeVoiceEffect();
    for (const id of [...this.peers.keys()]) this._dropPeer(id);
    this.meter?.destroy();
    this.meter = null;
    for (const track of this.localStream?.getTracks() || []) track.stop();
    this.localStream = null;
    this.started = false;
    this.send({ type: 'VOICE_LEAVE' });
    this._changed();
  }
}

/**
 * Host-side membership book. The host is the hub, so it decides which pairs get
 * a direct link and forwards their signaling.
 */
export class VoiceRoom {
  constructor({ sendToPlayer }) {
    this.sendToPlayer = sendToPlayer;
    this.members = new Map(); // playerId -> { enabled, muted, forced, name }
  }

  /** A player turned voice on (or off). */
  setMember(playerId, { enabled, name }) {
    const id = String(playerId);
    const was = this.members.get(id);
    if (!enabled) {
      if (was) this.removeMember(id);
      return;
    }
    // Everyone enters voice muted: enabling the chat must not open the microphone.
    this.members.set(id, { muted: true, forced: false, ...(was || {}), enabled: true, name: name || was?.name || '' });
    const others = [...this.members.keys()].filter((pid) => pid !== id);
    // Newcomer offers to everyone already in the room; the host connects to the
    // newcomer so the host's own voice is heard without waiting for a player.
    this.sendToPlayer(id, {
      type: 'VOICE_PEERS',
      peers: [{ id: 'host', initiator: true }, ...others.map((pid) => ({ id: pid, initiator: true }))],
    });
    for (const pid of others) {
      this.sendToPlayer(pid, { type: 'VOICE_PEER_JOIN', peerId: id, initiate: false, name: this.members.get(id).name });
    }
    this.broadcastState();
  }

  removeMember(playerId) {
    const id = String(playerId);
    if (!this.members.delete(id)) return;
    for (const pid of this.members.keys()) {
      this.sendToPlayer(pid, { type: 'VOICE_PEER_LEAVE', peerId: id });
    }
    this.broadcastState();
  }

  /** Forward SDP/ICE between two players (the relay only knows the host). */
  relay(fromId, toId, payload) {
    const target = String(toId);
    const from = String(fromId);
    if (target !== 'host' && !this.members.has(target)) return;
    this.sendToPlayer(target, { ...payload, from });
  }

  broadcastState() {
    const roster = [...this.members.entries()].map(([id, m]) => ({ id, muted: Boolean(m.muted), forced: Boolean(m.forced) }));
    for (const pid of this.members.keys()) {
      this.sendToPlayer(pid, { type: 'VOICE_ROSTER', members: roster });
    }
  }

  setMuted(playerId, muted, forced, reason) {
    const member = this.members.get(String(playerId));
    if (!member) return;
    member.muted = Boolean(muted);
    member.forced = Boolean(forced);
    this.broadcastState(reason);
  }
}
