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
const VOICE_DEVICE_KEY = 'si_voice_mic_device';

function loadMicDevice() {
  try { return localStorage.getItem(VOICE_DEVICE_KEY) || ''; } catch { return ''; }
}

function saveMicDevice(id) {
  try { localStorage.setItem(VOICE_DEVICE_KEY, id || ''); } catch { /* private mode */ }
}

/** Voice-call capture settings; a chosen microphone is preferred, not forced. */
function micConstraints(deviceId, exact = false) {
  const audio = {
    // Voice-call tuning: the game already plays music, so the mic must
    // not pick it up from the speakers.
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
  };
  if (deviceId) audio.deviceId = exact ? { exact: deviceId } : { ideal: deviceId };
  return { audio, video: false };
}

// ICE servers.
//
// STUN gets most home networks through NAT. Mobile carriers, symmetric NAT and
// strict Wi-Fi need a TURN relay, and the symptom there is "voice chat silently
// never connects". The free openrelay.metered.ca relay that used to ship here is
// gone (its DNS now points at 192.0.2.1, a reserved documentation address), so
// relays are fetched from the game server instead: GET /api/turn returns
// short-lived credentials (Cloudflare Realtime TURN or a static relay configured
// through env vars on the server). window.SI_TURN_URLS still adds a relay by hand.
const DEFAULT_ICE = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
  { urls: 'stun:stun1.l.google.com:19302' },
];

let fetchedIce = null;      // iceServers from /api/turn, once loaded
let fetchedIceAt = 0;
let iceRequest = null;
const ICE_CACHE_MS = 30 * 60 * 1000;

/** https://host/api/turn, derived from the realtime WebSocket URL. */
export function turnEndpoint(wsUrl) {
  if (!wsUrl) return '';
  try {
    const base = typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost/';
    const url = new URL(wsUrl, base);
    url.protocol = url.protocol === 'wss:' ? 'https:' : (url.protocol === 'ws:' ? 'http:' : url.protocol);
    url.pathname = url.pathname.replace(/\/ws\/?$/, '') + '/api/turn';
    url.search = '';
    url.hash = '';
    return url.toString().replace(/([^:])\/\/+/g, '$1/');
  } catch {
    return '';
  }
}

/**
 * Loads TURN credentials from the game server. Never throws and never blocks
 * voice for long: without an answer in 4 s the call goes on STUN only.
 */
export function loadIceServers(wsUrl) {
  if (fetchedIce && Date.now() - fetchedIceAt < ICE_CACHE_MS) return Promise.resolve(fetchedIce);
  if (iceRequest) return iceRequest;
  const endpoint = turnEndpoint(wsUrl);
  if (!endpoint || typeof fetch !== 'function') return Promise.resolve(null);
  iceRequest = (async () => {
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => controller?.abort(), 4000);
      const response = await fetch(endpoint, { cache: 'no-store', signal: controller?.signal });
      clearTimeout(timer);
      if (!response.ok) return null;
      const data = await response.json();
      const servers = Array.isArray(data?.iceServers) ? data.iceServers.filter((s) => s && s.urls) : [];
      if (servers.length) {
        fetchedIce = servers;
        fetchedIceAt = Date.now();
      }
      return fetchedIce;
    } catch {
      return null;
    } finally {
      iceRequest = null;
    }
  })();
  return iceRequest;
}

export function hasRelay() {
  const all = iceServers();
  return all.some((s) => [].concat(s.urls || []).some((u) => /^turns?:/i.test(String(u))));
}

export function iceServers() {
  const list = [...DEFAULT_ICE, ...(fetchedIce || [])];
  const configured = typeof window !== 'undefined' ? window.SI_TURN_URLS : null;
  if (!configured) return list;
  const urls = Array.isArray(configured) ? configured : [configured];
  const entry = { urls };
  if (window.SI_TURN_USERNAME) entry.username = window.SI_TURN_USERNAME;
  if (window.SI_TURN_CREDENTIAL) entry.credential = window.SI_TURN_CREDENTIAL;
  return [...list, entry];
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
  constructor({ selfId, isHost, send, onChange, mic = true, turnUrl = '' }) {
    // Realtime WebSocket URL; /api/turn on the same server hands out TURN.
    this.turnUrl = turnUrl;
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
    this.pendingIce = new Map(); // peerId -> ICE candidates that beat the introduction
    this.selfSpeaking = false;
    this._needsGesture = false;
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
      // Свой индикатор тоже: по нему видно, что микрофон реально ловит голос.
      speaking: this.selfSpeaking && this.micOpen ? [...this.speakingPeers, this.selfId] : [...this.speakingPeers],
      micLabel: this.localStream?.getAudioTracks?.()[0]?.label || '',
      connectedPeers: [...this.peers.keys()].filter((id) => this.peers.get(id).audio),
    };
  }

  _changed() {
    this.emitChange(this.state());
  }

  async start() {
    if (this.started || this.starting) return this.starting;
    // TURN credentials load while the browser asks for the microphone, so the
    // relay is already known when the first connection is built.
    const iceReady = loadIceServers(this.turnUrl);
    if (!this.wantsMic) {
      // Nothing to capture: the mesh only plays other participants.
      await iceReady;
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
        this.localStream = await navigator.mediaDevices.getUserMedia(micConstraints(loadMicDevice()));
      } catch (error) {
        const name = error?.name || '';
        this.error = name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Микрофон запрещён. Разрешите доступ к микрофону для этого сайта (значок замка в адресной строке) и включите чат снова.'
          : (name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'Микрофон не найден. Подключите микрофон или гарнитуру и включите чат снова.'
            : (name === 'NotReadableError'
              ? 'Микрофон занят другой программой (Discord, Zoom…). Освободите его и включите чат снова.'
              : 'Не удалось включить микрофон.'));
        // Allow a retry after the player fixes the permission.
        this.starting = null;
        this._changed();
        return;
      }
      // Start closed: joining the voice room must never broadcast the room
      // before the player asked for it.
      for (const track of this.localStream.getAudioTracks()) track.enabled = false;
      this._startMeter();
      await iceReady;
      this.started = true;
      this.error = '';
      this._changed();
      this.send({ type: 'VOICE_HELLO' });
    })();
    return this.starting;
  }

  /**
   * Opens (or reuses) the link to one peer.
   *
   * Exactly one side of every pair is the `initiator`; the protocol in VoiceRoom
   * guarantees that (a newcomer offers to everyone already in voice, the host
   * offers to everyone when it turns voice on). The initiator adds the audio
   * transceiver, which fires `negotiationneeded`, which sends the offer. The
   * other side attaches its microphone to the transceiver the offer created.
   * That way only one offer ever exists per pair and nobody waits on an answer
   * that cannot come.
   *
   * A fresh introduction for a peer whose link never came up replaces the
   * half-open connection: the other side has rebuilt its end, so waiting on the
   * old one would deadlock forever.
   */
  async addPeer(peerId, { initiator = false } = {}) {
    const id = String(peerId || '');
    if (!id || id === this.selfId) return null;
    if (!this.active) return null;
    const existing = this.peers.get(id);
    if (existing) {
      const state = existing.pc.connectionState;
      const healthy = state !== 'failed' && state !== 'closed';
      if (healthy && (state === 'connected' || !initiator)) return existing;
      this._dropPeer(id, { quiet: true });
    }

    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const entry = {
      pc,
      audio: null,
      pending: [],
      polite: !initiator,
      initiator: Boolean(initiator),
      makingOffer: false,
      ignoreOffer: false,
      iceRetried: false,
      name: '',
    };
    this.peers.set(id, entry);
    const early = this.pendingIce.get(id);
    if (early) {
      entry.pending.push(...early);
      this.pendingIce.delete(id);
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) this.send({ type: 'VOICE_ICE', to: id, candidate: event.candidate.toJSON?.() || event.candidate });
    };
    pc.ontrack = (event) => this._attachRemoteAudio(id, entry, event);
    pc.onnegotiationneeded = async () => {
      if (this.peers.get(id) !== entry) return;
      try {
        entry.makingOffer = true;
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        this.send({ type: 'VOICE_OFFER', to: id, sdp: pc.localDescription });
      } catch { /* the next negotiationneeded or ICE restart retries */ } finally {
        entry.makingOffer = false;
      }
    };
    pc.onconnectionstatechange = () => this._onConnectionState(id, entry);

    if (initiator) {
      const stream = this.sendStream || this.localStream;
      const track = stream?.getAudioTracks?.()[0] || null;
      // sendrecv even without a microphone, so a listener-only side still gets
      // the other person's voice and can start sending later via replaceTrack.
      pc.addTransceiver(track || 'audio', { direction: 'sendrecv', streams: stream ? [stream] : [] });
    }
    this._changed();
    return entry;
  }

  _onConnectionState(id, entry) {
    const { pc } = entry;
    if (this.peers.get(id) !== entry) return;
    const state = pc.connectionState;
    if (state === 'connected') {
      entry.iceRetried = false;
      if (this.warning && !this._needsGesture) this.warning = '';
      this._changed();
      return;
    }
    if (state === 'failed') {
      if (!entry.iceRetried) {
        // One retry first: the NAT mapping may have expired or the relay was
        // picked too late. Only the impolite side restarts, so both ends do not
        // race each other with two ICE-restart offers.
        entry.iceRetried = true;
        if (!entry.polite) {
          try { pc.restartIce?.(); } catch { /* older browsers: fall through */ }
        }
        this.warning = 'Голосовая связь не с первого раза — пробуем ещё раз…';
        this._changed();
        return;
      }
      this.warning = hasRelay()
        ? 'Не удалось соединиться голосом даже через TURN-релей. Попробуйте выйти из голосового чата и зайти снова.'
        : 'Не удалось соединиться голосом: сеть слишком строгая и нужен TURN-релей. Ведущему стоит настроить TURN на игровом сервере.';
      this._dropPeer(id);
      return;
    }
    if (state === 'closed') this._dropPeer(id);
  }

  /** Remote voice goes into a real <audio> element in the DOM (Safari needs it). */
  _attachRemoteAudio(id, entry, event) {
    if (this.peers.get(id) !== entry) return;
    const stream = event.streams?.[0] || (typeof MediaStream === 'function' ? new MediaStream([event.track]) : null);
    if (!stream) return;
    if (!entry.audio) {
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.dataset.voicePeer = id;
      this._audioRoot()?.appendChild(audio);
      entry.audio = audio;
    }
    if (entry.audio.srcObject !== stream) entry.audio.srcObject = stream;
    entry.audio.volume = this.deafened ? 0 : this.volume;
    this._playAudio(entry.audio);
    this._changed();
  }

  _audioRoot() {
    if (typeof document === 'undefined') return null;
    let root = document.getElementById('voice-audio-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'voice-audio-root';
      root.hidden = true;
      // Outside #app on purpose: the app re-renders #app wholesale.
      document.body.appendChild(root);
    }
    return root;
  }

  /**
   * Autoplay policy: a remote voice that arrives long after the last click can
   * be refused. Then the next tap anywhere on the page starts every voice.
   */
  _playAudio(audio) {
    let result;
    try { result = audio.play?.(); } catch { result = null; }
    if (!result?.catch) return;
    result.catch(() => {
      if (this._needsGesture) return;
      this._needsGesture = true;
      this.warning = 'Нажмите в любом месте страницы, чтобы услышать голоса.';
      this._changed();
      const unlock = () => {
        document.removeEventListener('pointerdown', unlock, true);
        document.removeEventListener('keydown', unlock, true);
        this._needsGesture = false;
        if (this.warning.startsWith('Нажмите')) this.warning = '';
        for (const entry of this.peers.values()) entry.audio?.play?.().catch(() => {});
        this._changed();
      };
      document.addEventListener('pointerdown', unlock, true);
      document.addEventListener('keydown', unlock, true);
    });
  }

  /** Answering side: put our microphone on the transceiver the offer created. */
  async _attachLocalTrack(pc) {
    const stream = this.sendStream || this.localStream;
    const track = stream?.getAudioTracks?.()[0] || null;
    if (!track) return;
    for (const transceiver of pc.getTransceivers?.() || []) {
      if (transceiver.stopped || transceiver.receiver?.track?.kind !== 'audio') continue;
      if (!transceiver.sender.track) {
        try { await transceiver.sender.replaceTrack(track); } catch { continue; }
        try { transceiver.sender.setStreams?.(stream); } catch { /* optional API */ }
      }
      if (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive') {
        transceiver.direction = 'sendrecv';
      }
      return;
    }
  }

  /** Perfect negotiation: returns false when the description cannot apply at all. */
  async _applyDescription(id, entry, description) {
    const { pc } = entry;
    const isOffer = description?.type === 'offer';
    const collision = isOffer && (entry.makingOffer || pc.signalingState !== 'stable');
    entry.ignoreOffer = !entry.polite && collision;
    if (entry.ignoreOffer) return true;
    try {
      if (collision) await pc.setLocalDescription({ type: 'rollback' });
      await pc.setRemoteDescription(description);
      await this._flushIce(entry);
      if (isOffer) {
        await this._attachLocalTrack(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send({ type: 'VOICE_ANSWER', to: id, sdp: pc.localDescription });
      }
      return true;
    } catch {
      // A stale answer is harmless. A rejected offer means the other side built
      // a brand-new connection (reload, rejoin): the caller rebuilds ours.
      return !isOffer;
    }
  }

  async handleSignal(payload) {
    if (!this.active) return;
    const from = String(payload.from || '');
    if (!from || from === this.selfId) return;

    if (payload.type === 'VOICE_OFFER') {
      let entry = this.peers.get(from) || await this.addPeer(from, { initiator: false });
      if (!entry) return;
      const ok = await this._applyDescription(from, entry, payload.sdp);
      if (!ok) {
        this._dropPeer(from, { quiet: true });
        entry = await this.addPeer(from, { initiator: false });
        if (entry) await this._applyDescription(from, entry, payload.sdp);
      }
      return;
    }

    if (payload.type === 'VOICE_ANSWER') {
      const entry = this.peers.get(from);
      if (!entry || entry.pc.signalingState !== 'have-local-offer') return;
      await this._applyDescription(from, entry, payload.sdp);
      return;
    }

    if (payload.type === 'VOICE_ICE') {
      if (!payload.candidate) return;
      const entry = this.peers.get(from);
      if (!entry) {
        // Candidates can overtake the introduction; keep them for addPeer.
        const queue = this.pendingIce.get(from) || [];
        if (queue.length < 64) queue.push(payload.candidate);
        this.pendingIce.set(from, queue);
        return;
      }
      if (entry.pc.remoteDescription) {
        try { await entry.pc.addIceCandidate(payload.candidate); } catch { /* ignored offer or gone */ }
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

  _dropPeer(peerId, { quiet = false } = {}) {
    const id = String(peerId);
    const entry = this.peers.get(id);
    if (!entry) return;
    this.peers.delete(id);
    try { entry.pc.onconnectionstatechange = null; entry.pc.close(); } catch { /* already closed */ }
    if (entry.audio) {
      try { entry.audio.pause(); } catch { /* already gone */ }
      entry.audio.srcObject = null;
      entry.audio.remove?.();
    }
    this.speakingPeers.delete(id);
    if (!quiet) this._changed();
  }

  _startMeter() {
    this.meter?.destroy();
    this.selfSpeaking = false;
    this.meter = new SpeechMeter(this.localStream, (speaking) => {
      const was = this.selfSpeaking && this.micOpen;
      this.selfSpeaking = speaking;
      if (this.micOpen) this.send({ type: 'VOICE_SPEAKING', speaking });
      if (was !== (speaking && this.micOpen)) this._changed();
    });
  }

  /** Микрофоны компьютера (подписи доступны после разрешения на микрофон). */
  async listMicrophones() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, i) => ({ id: d.deviceId, label: d.label || `Микрофон ${i + 1}` }));
    } catch {
      return [];
    }
  }

  currentMicId() {
    return this.localStream?.getAudioTracks?.()[0]?.getSettings?.().deviceId || loadMicDevice();
  }

  /**
   * Сменить микрофон на ходу: у всех собеседников подменяется трек, соединения
   * не пересобираются. Частая причина «меня не слышно» — браузер взял не тот
   * микрофон (выключенная веб-камера, «Стерео микшер», гарнитура в другом ПК).
   */
  async switchMicrophone(deviceId) {
    if (!this.active || !this.wantsMic) return false;
    let next;
    try {
      next = await navigator.mediaDevices.getUserMedia(micConstraints(deviceId, true));
    } catch {
      this.warning = 'Не удалось переключиться на этот микрофон.';
      this._changed();
      return false;
    }
    const previous = this.localStream;
    this.localStream = next;
    saveMicDevice(deviceId);
    for (const track of next.getAudioTracks()) track.enabled = this.micOpen;
    this._startMeter();
    const curse = this.voiceEffect?.kind || null;
    if (curse) {
      this._disposeVoiceEffect();
      await this.setVoiceEffect(curse);
    } else {
      await this._swapOutgoingStream(next);
    }
    for (const track of previous?.getTracks() || []) track.stop();
    this._applyMic();
    this._changed();
    return true;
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
    for (const id of [...this.peers.keys()]) this._dropPeer(id, { quiet: true });
    this.pendingIce.clear();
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
 * Host-side membership book. The host is the signaling hub: it decides which
 * pairs get a direct link and forwards their signaling.
 *
 * Who offers is fixed so that every pair has exactly one initiator:
 *  - a player joining voice offers to every player already in voice, and to the
 *    host if the host's own voice is on;
 *  - the host turning its voice on offers to every player already in voice.
 * The host is only a voice peer while its own voice is on. Introducing a host
 * that is not listening used to leave the player's offer unanswered forever, and
 * when the host joined later both sides sat in "have-local-offer" — the chat
 * never connected.
 */
export class VoiceRoom {
  constructor({ sendToPlayer }) {
    this.sendToPlayer = sendToPlayer;
    this.members = new Map(); // playerId -> { enabled, muted, forced, name }
    this.hostEnabled = false;
    this.hostMuted = true;
  }

  setHostMuted(muted) {
    const next = Boolean(muted);
    if (next === this.hostMuted) return;
    this.hostMuted = next;
    this.broadcastState();
  }

  /**
   * The host's own voice went on or off. Returns the players the host must now
   * offer to (they were told to wait for the host's offer).
   */
  setHostEnabled(enabled) {
    const next = Boolean(enabled);
    const ids = [...this.members.keys()];
    if (next === this.hostEnabled) return next ? ids : [];
    this.hostEnabled = next;
    for (const pid of ids) {
      this.sendToPlayer(pid, next
        ? { type: 'VOICE_PEER_JOIN', peerId: 'host', initiate: false, name: '' }
        : { type: 'VOICE_PEER_LEAVE', peerId: 'host' });
    }
    this.broadcastState();
    return next ? ids : [];
  }

  /** A player turned voice on (or off). Re-sending HELLO re-introduces safely. */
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
    // Tell the others first, so they expect the newcomer's offer.
    for (const pid of others) {
      this.sendToPlayer(pid, { type: 'VOICE_PEER_JOIN', peerId: id, initiate: false, name: this.members.get(id).name });
    }
    const peers = others.map((pid) => ({ id: pid, initiator: true }));
    if (this.hostEnabled) peers.unshift({ id: 'host', initiator: true });
    this.sendToPlayer(id, { type: 'VOICE_PEERS', peers });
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
    if (target === 'host' || !this.members.has(target)) return;
    this.sendToPlayer(target, { ...payload, from });
  }

  /** Host's own speaking/mute flags go to every player in voice. */
  broadcastFromHost(payload) {
    for (const pid of this.members.keys()) this.sendToPlayer(pid, { ...payload, from: 'host' });
  }

  roster() {
    const list = [...this.members.entries()].map(([id, m]) => ({ id, muted: Boolean(m.muted), forced: Boolean(m.forced) }));
    if (this.hostEnabled) list.push({ id: 'host', muted: Boolean(this.hostMuted), forced: false, host: true });
    return list;
  }

  broadcastState() {
    const roster = this.roster();
    for (const pid of this.members.keys()) {
      this.sendToPlayer(pid, { type: 'VOICE_ROSTER', members: roster });
    }
  }

  setMuted(playerId, muted, forced) {
    const member = this.members.get(String(playerId));
    if (!member) return;
    member.muted = Boolean(muted);
    member.forced = Boolean(forced);
    this.broadcastState();
  }
}
