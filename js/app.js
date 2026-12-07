// Главный контроллер интерфейса «Своя Игра Онлайн» (Ведущий + Игрок + Зритель)

import { sound } from './audio.js?v=trash-2';
import { selectUniqueImageQuestions } from './question-frame-rotation.js?v=frame-mixer-deezer-vfx-v2';
import { HostNetwork, PlayerNetwork, generateRoomCode, generateHostToken } from './network.js?v=host-recovery-20261128';
import { OUTFIT_SLOTS, OUTFIT_ITEMS, emptyLook, normalizeLook, outfitItem } from './avatar-outfits.js?v=outfit-16';
import { decodeLookKey, exactLookKey, lookImageUrl, pickLookKey } from './avatar-looks.js?v=pig-looks-1';
import { hostLookUrl } from './host-looks.js?v=host-looks-3';
import { GameEngine, AVATARS, COLORS, MODIFIER_CATALOG, ACHIEVEMENTS, SCORE_ZERO_VFX_DURATION_MS, SCORE_ZERO_CHARGE_MS, SCORE_ZERO_PAUSE_MS } from './state.js?v=party-all-1';
import { PackBuilderModal } from './editor.js';
import { startSnow, startLiveScene } from './seasonal.js?v=live-4';
import { initButtonFx } from './fx.js?v=fx-1';
import { REALTIME_WS_URL } from './config.js';
import { VoiceMesh, VoiceRoom, isSupported as voiceSupported, unsupportedReason as voiceUnsupportedReason } from './voice.js?v=voice-fix-2';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Конвейер тем: плитки раскладываются по лентам (1–3 ленты по числу тем).
// Каждая лента — бесконечная петля: набор плиток повторяется, пока его хватает
// на ширину экрана, и удваивается для бесшовного прокручивания.
const CONVEYOR_SLOT_PX = 192;      // ширина плитки + зазор
const CONVEYOR_MIN_PER_LOOP = 12;  // столько плиток в одной петле, чтобы лента не пустела
function conveyorLanes(tiles) {
  const laneCount = tiles.length <= 7 ? 1 : tiles.length <= 15 ? 2 : 3;
  const lanes = Array.from({ length: laneCount }, () => []);
  tiles.forEach((tile, index) => lanes[index % laneCount].push({ tile, index }));
  // Порядок одинаковый у всех игроков: генератор засевается набором тем на ленте.
  const seedOf = (items) => items.reduce((acc, { index, tile }) => {
    const key = `${index}:${tile?.name || ''}`;
    for (let i = 0; i < key.length; i += 1) acc = Math.imul(acc ^ key.charCodeAt(i), 16777619) >>> 0;
    return acc;
  }, 2166136261);
  const shuffleWith = (items, rand) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return lanes.filter((lane) => lane.length).map((items, laneIndex) => {
    const repeats = Math.max(1, Math.ceil(CONVEYOR_MIN_PER_LOOP / items.length));
    let state = seedOf(items) + laneIndex * 7919;
    const rand = () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    // Каждый круг ленты — свой случайный порядок тем, без одной и той же темы подряд.
    const loop = [];
    for (let r = 0; r < repeats; r += 1) {
      let round = shuffleWith(items, rand);
      for (let tries = 0; tries < 6 && items.length > 1
        && (round[0].index === loop.at(-1)?.index || (r === repeats - 1 && round.at(-1).index === loop[0]?.index)); tries += 1) {
        round = shuffleWith(items, rand);
      }
      loop.push(...round);
    }
    // Ленты едут в разные стороны и с разной скоростью — как цеховые конвейеры.
    const speed = [58, 50, 66][laneIndex % 3];
    const loopPx = loop.length * CONVEYOR_SLOT_PX;
    const firstAt = new Map();
    loop.forEach((item, i) => { if (!firstAt.has(item.index)) firstAt.set(item.index, i); });
    return { laneIndex, loop, firstAt, loopPx, speed, duration: loopPx / speed, reverse: laneIndex % 2 === 1 };
  });
}

// Повторная отправка «тяну карту», если ответ хоста не пришёл (обрыв связи).
const SHUFFLER_DRAW_RETRY_MS = 2500;
// «Грабёж»: поток монет со шлейфами (кадры готовит tools/build-steal-coins.py).
const SCORE_STEAL_COINS_SRC = './packs/media/ui/score-steal-coins.webp?v=steal-coins-2';

const AVATAR_META = {
  './packs/media/avatars/animal-cat.jpg': { name: 'Кошка', glyph: '🐱' },
  './packs/media/avatars/animal-fox.jpg': { name: 'Лиса', glyph: '🦊' },
  './packs/media/avatars/animal-hyena.jpg': { name: 'Гиена', glyph: '🐾' },
  './packs/media/avatars/animal-gorilla.jpg': { name: 'Горилла', glyph: '🦍' },
  './packs/media/avatars/animal-eagle.jpg': { name: 'Орёл', glyph: '🦅' },
  './packs/media/avatars/animal-monkey.jpg': { name: 'Обезьяна', glyph: '🐒' },
  './packs/media/avatars/animal-goat.jpg': { name: 'Коза', glyph: '🐐' },
  './packs/media/avatars/animal-pig.jpg': { name: 'Свинка', glyph: '🐷' },
  './packs/media/avatars/animal-elephant.jpg': { name: 'Слон', glyph: '🐘' },
  './packs/media/avatars/animal-rabbit.jpg': { name: 'Кролик', glyph: '🐰' },
  './packs/media/avatars/animal-penguin.jpg': { name: 'Пингвин', glyph: '🐧' },
  './packs/media/avatars/animal-shark.jpg': { name: 'Акула', glyph: '🦈' }
};


const CHARACTER_PROFILES = {
  './packs/media/avatars/animal-cat.jpg': { name: 'Барсук Петрович', bio: 'Ночной инспектор холодильника. Собирает улики в виде пустых упаковок и не признаёт вины без адвоката.' },
  './packs/media/avatars/animal-fox.jpg': { name: 'Веста', bio: 'Следопыт северных лесов. Спокойно читает следы, замечает детали и никогда не делает выводов раньше времени.' },
  './packs/media/avatars/animal-hyena.jpg': { name: 'Хохотун', bio: 'Комик и переговорщик. Умеет рассмешить даже очередь в поликлинике, но шутки про его причёску считает личным вызовом.' },
  './packs/media/avatars/animal-gorilla.jpg': { name: 'Оскар Тихий', bio: 'Хранитель горной библиотеки. Говорит мало, запоминает много и всегда готов помочь тем, кто ищет верный путь.' },
  './packs/media/avatars/animal-eagle.jpg': { name: 'Аэро', bio: 'Пилот спасательной службы. Видит ситуацию целиком и прилетает на помощь раньше, чем кто-либо успеет запаниковать.' },
  './packs/media/avatars/animal-monkey.jpg': { name: 'Бобо Шумов', bio: 'Изобретатель, каскадёр и чемпион по случайному нажатию красных кнопок. Уверен, что план сработает со второй попытки.' },
  './packs/media/avatars/animal-goat.jpg': { name: 'Сэр Козмо', bio: 'Горный философ. Поднимается выше всех, чтобы подумать о важном, а потом забывает, зачем вообще туда шёл.' },
  './packs/media/avatars/animal-pig.jpg': { name: 'Профессор Хрюмов', bio: 'Учёный-гурман. Исследует вкус, аромат и загадку исчезновения последнего пирожка со стола.' },
  './packs/media/avatars/animal-elephant.jpg': { name: 'Элла', bio: 'Архивариус саванны. Помнит каждую историю своего стада и бережно хранит рассказы о дальних путешествиях.' },
  './packs/media/avatars/animal-rabbit.jpg': { name: 'Пломбир', bio: 'Курьер экспресс-доставки. Утверждает, что бегает быстро не из-за дедлайна, а потому что так веселее.' },
  './packs/media/avatars/animal-penguin.jpg': { name: 'Арктик', bio: 'Полярный метеоролог и исследователь. Ведёт дневник экспедиций, уважает точные наблюдения и горячий чай.' },
  './packs/media/avatars/animal-shark.jpg': { name: 'Марина Глубина', bio: 'Исследовательница океана. Изучает подводные течения и знает: даже в самой мутной воде можно найти направление.' }
};

function avatarGlyph(avatar) {
  return AVATAR_META[avatar]?.glyph || String(avatar || '');
}

function avatarMarkup(avatar, className = '') {
  const meta = AVATAR_META[avatar];
  if (meta) {
    return `<img loading="lazy" decoding="async" src="${escapeHtml(avatar)}" alt="${meta.name}" title="${meta.name}" class="animal-avatar ${className}">`;
  }
  return `<span class="avatar-emoji ${className}">${escapeHtml(avatar || '')}</span>`;
}

/**
 * Импульс отвечающего бежит по всему контуру карточки: SVG получает реальные
 * размеры карточки в пикселях, а скругление берётся из её border-radius.
 * Без этого (процентный viewBox) углы искажаются и импульс идёт по квадратному контуру.
 */
function fitPodiumFrameRunners(root) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll('.podium-frame-runner').forEach((svg) => {
    const card = svg.parentElement;
    const w = card?.offsetWidth || 0;
    const h = card?.offsetHeight || 0;
    if (!w || !h) return;
    const cs = getComputedStyle(card);
    // Смещение SVG относительно внешнего края рамки карточки (SVG-элементы не имеют offsetLeft).
    const cardBox = card.getBoundingClientRect();
    const svgBox = svg.getBoundingClientRect();
    const offsetX = svgBox.left - cardBox.left;
    const offsetY = svgBox.top - cardBox.top;
    const svgW = svgBox.width || w;
    const svgH = svgBox.height || h;
    // Импульс идёт по центральной линии рамки (≈1px от внешнего края), скругление — как у карточки.
    const radius = Math.max(0, (parseFloat(cs.borderTopLeftRadius) || 16) - 1);
    svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.querySelectorAll('rect').forEach((rect) => {
      rect.setAttribute('x', String(1 - offsetX));
      rect.setAttribute('y', String(1 - offsetY));
      rect.setAttribute('width', String(Math.max(0, w - 2)));
      rect.setAttribute('height', String(Math.max(0, h - 2)));
      rect.setAttribute('rx', String(radius));
    });
  });
}

/** Мини-иконка предмета гардероба: силуэт по типу слота. */
function outfitItemIcon(slotId, item) {
  const icons = {
    top: '👕', bottom: '👖', shoes: '👟', neck: '📿', eyewear: '🕶️', headwear: '🧢'
  };
  return icons[slotId] || '🎽';
}

function formatScore(num) {
  const n = Number(num) || 0;
  return n.toLocaleString('ru-RU');
}

function getTabPlayerId() {
  let id = sessionStorage.getItem('si_tab_player_id');
  if (!id) {
    id = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    sessionStorage.setItem('si_tab_player_id', id);
  }
  return id;
}

// Склонение слова «тема» для счётчика выбора: 1 тему, 2–4 темы, 5+ тем.
function pluralThemes(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'тему';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'темы';
  return 'тем';
}

// Иконки главного экрана (линейные, цвет — currentColor).
const UI_ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" fill="currentColor"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  host: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.5" r="3.5" fill="currentColor"/><path d="M5 20a7 7 0 0 1 14 0z" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5v1c-4.6.6-6.9 2.9-7.5 7.5h-1c-.6-4.6-2.9-6.9-7.5-7.5v-1C8.1 9.4 10.4 7.1 11 2.5z" fill="currentColor"/></svg>',
  dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 21 7.3v9.6L12 21.6 3 16.9V7.3z" fill="#e9d6d0"/><path d="M12 2.6 21 7.3 12 12 3 7.3z" fill="#fff4ef"/><path d="M12 12v9.6L3 16.9V7.3z" fill="#e3c9c2"/><path d="M12 12l9-4.7v9.6L12 21.6z" fill="#cfb0a8"/><ellipse cx="12" cy="7.3" rx="1.5" ry=".85" fill="#3a2422"/><circle cx="5.6" cy="10.4" r="1" fill="#3a2422"/><circle cx="9.4" cy="17.4" r="1" fill="#3a2422"/><circle cx="7.5" cy="13.9" r="1" fill="#3a2422"/><circle cx="14.6" cy="18.3" r="1" fill="#3a2422"/><circle cx="18.4" cy="11.3" r="1" fill="#3a2422"/><circle cx="16.5" cy="14.8" r="1" fill="#3a2422"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 4.5 13.5H11L9.5 22l10-12.5H13z" fill="currentColor"/></svg>',
  crown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5l4.5 4L12 4.5l4.5 7 4.5-4-2 10.5H5z" fill="currentColor"/><rect x="5" y="19" width="14" height="2" rx="1" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor"/></svg>',
  users: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="currentColor"/><circle cx="16.5" cy="9" r="2.6" fill="currentColor" opacity=".75"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0z" fill="currentColor"/><path d="M14.5 19.5a5.5 5.5 0 0 0-1.6-3.9A5 5 0 0 1 21.5 19.5z" fill="currentColor" opacity=".75"/></svg>',
  chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="5.5" y="11" width="3" height="7" rx="1" fill="currentColor"/><rect x="10.5" y="6" width="3" height="12" rx="1" fill="currentColor"/><rect x="15.5" y="9" width="3" height="9" rx="1" fill="currentColor"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21a8 8 0 0 1 16 0z" fill="currentColor"/></svg>'
};

class SvoyaIgraApp {
  constructor() {
    this.root = document.getElementById('app');
    this.role = null; // null | 'host' | 'player'
    this.playerId = getTabPlayerId();
    this.sitePresenceId = this._getSitePresenceId();
    this.siteOnlineCount = null;
    this.sitePresenceState = 'connecting';
    this.sitePresenceSocket = null;
    this.sitePresenceReconnectTimer = null;
    this.sitePresenceRetryMs = 1000;
    this.isSpectator = false;

    const savedAvatar = localStorage.getItem('si_player_avatar');
    const savedColor = localStorage.getItem('si_player_color');
    const currentAvatar = AVATARS.includes(savedAvatar) ? savedAvatar : AVATARS[Math.floor(Math.random() * AVATARS.length)];
    let storedCharacterProfiles = {};
    try { storedCharacterProfiles = JSON.parse(localStorage.getItem('si_character_profiles') || '{}') || {}; } catch (_) {}
    const legacyName = localStorage.getItem('si_player_name') || '';
    this.characterProfiles = Object.fromEntries(AVATARS.map((avatar) => {
      const defaults = CHARACTER_PROFILES[avatar] || { name: 'Игрок', bio: '' };
      const stored = storedCharacterProfiles[avatar] || {};
      return [avatar, {
        name: String(stored.name || (avatar === currentAvatar && legacyName) || defaults.name).slice(0, 22),
        bio: String(Object.prototype.hasOwnProperty.call(stored, 'bio') ? stored.bio : ((avatar === currentAvatar && localStorage.getItem('si_player_bio')) || defaults.bio)).slice(0, 320),
        // Образ (одежда/аксессуары) хранится у персонажа: у каждого своя фигура.
        look: normalizeLook(stored.look)
      }];
    }));
    const currentCharacter = this.characterProfiles[currentAvatar];
    this.profile = {
      name: currentCharacter.name,
      bio: currentCharacter.bio,
      look: normalizeLook(currentCharacter.look),
      avatar: currentAvatar,
      color: /^#[0-9a-f]{6}$/i.test(savedColor || '') ? savedColor : COLORS[Math.floor(Math.random() * COLORS.length)]
    };
    this.profileEditingDrafts = null;
    this.profileEditorOrigin = null;
    this.profileEditingDrafts = null;
    this.profileEditorOrigin = null;
    this.homeView = 'menu';
    this.homeReturnView = 'menu';

    this.repoPacks = [];
    this.selectedPackMeta = null;
    this.loadedPackCache = new Map();
    this.customUploadedPack = null;

    this.engine = null;
    this.hostNet = null;
    this.playerNet = null;
    // Voice chat: mesh over WebRTC, signaling rides the game relay.
    this.voice = null;
    this.voiceRoom = null;
    // Одиночная игра: тот же движок, но локально, без ведущего и без сети.
    this.soloMode = false;
    this._lastSoloVerdict = null;
    this.voiceOn = false;
    this.voiceState = { active: false, micOpen: false, muted: true, forcedMute: false, forcedReason: '', error: '', speaking: [] };
    this.netStatus = { connected: false, mode: 'idle', text: '' };
    this.chatMessages = [];
    // Свёрнутая плашка чата — компактная «пилюля» в углу; развёрнутый вид прежний.
    this.chatOpen = false;
    this.chatUnreadCount = 0;
    this.lastChatSentAt = 0;
    this.hostDisplayName = 'Ведущий';
    this.hostDisplayAvatar = '';
    this.lastGameChatSignature = '';
    this.chatBubbles = new Map();
    this.chatBubbleTimers = new Map();
    this.categorySkipChoiceOpen = false;
    this.categoryPassChoiceOpen = false;

    this.view = null;
    // Голос отсчёта предзагружаем на старте: к первому вопросу файлы уже в кэше.
    this._primeTimerVoiceOnFirstGesture();
    this.timerSync = { kind: '', durationMs: 0, remainingMs: 0, running: false, syncedAt: 0 };
    this.scoreValues = new Map();
    this.lastPlayedSoundSeq = 0;
    this.lastBannerTs = 0;
    this.lastAnimatedQuestionKey = null;
    this.mudOverlayKey = null;
    this.mudWipeSnapshot = null;
    this.mudCompletionSentKey = null;
    this.mudTransitionStartedAt = 0;
    this.mudTransitionTimer = null;
    this.lastZeroOutVfxKey = '';
    this.lastWrongAnswerVfxKey = '';
    this.lastScoreStealVfxKey = '';
    this.scoreStealVfxOverlay = null;
    this.scoreStealVfxTimer = null;
    this.scoreStealVfxRetryTimer = null;
    this.scoreStealVfxRetryKey = '';
    this.scoreStealVfxRetryCount = 0;
    // Заранее подгружаем анимацию кражи, чтобы она сразу играла у всех.
    this.scoreStealCoinsPreload = typeof Image === 'function' ? Object.assign(new Image(), { src: SCORE_STEAL_COINS_SRC }) : null;
    this.scoreZeroVfxOverlay = null;
    this.scoreZeroVfxTimers = [];
    this.scoreZeroVfxBlobUrl = null;
    this.scoreZeroBlastAssetPromise = null;

    // Постоянный аудиоплеер для вопросов «Угадай звук» (не сбивается при ререндере DOM!)
    this.qAudio = new Audio();
    this.deezerPreviewCache = new Map();
    this.qAudioKey = null;
    this.qAudioPlaying = false;
    this.qAudioPausedByBuzz = false;
    this.qAudioClipStart = 0;
    this.qAudioClipSeconds = 0;
    this.qAudioLoading = false;
    this.qAudioError = '';
    this.qAudioPlayRequested = false;
    this.qAudioRawSource = '';
    this.qAudioAutoRetryKey = '';
    this.qAudioVolume = 0.85;
    this.qAudio.volume = this.qAudioVolume;
    this.qAudio.addEventListener('play', () => this._updateAudioUiBadge(true));
    this.qAudio.addEventListener('pause', () => this._updateAudioUiBadge(false));
    this.qAudio.addEventListener('ended', () => this._updateAudioUiBadge(false));
    this.qAudio.addEventListener('canplay', () => {
      this.qAudioLoading = false;
      this._setQuestionAudioStatus('');
    });
    this.qAudio.addEventListener('error', () => {
      this.qAudioLoading = false;
      const isDeezer = /^deezer:\d+$/.test(this.qAudioRawSource);
      if (this.qAudio.error && isDeezer && this.qAudioKey && this.qAudioAutoRetryKey !== this.qAudioKey) {
        // Signed Deezer preview URLs can expire or fail transiently. Refresh once per question,
        // then leave the manual «Сначала» retry available if the fresh URL also fails.
        this.qAudioAutoRetryKey = this.qAudioKey;
        if (this._retryQuestionAudioLoad()) return;
      }
      this._setQuestionAudioStatus('Не удалось загрузить аудио. Нажмите «Сначала» или попробуйте ещё раз.');
    });
    this.qAudio.addEventListener('timeupdate', () => this._updateAudioProgressUi());
    this.qAudio.addEventListener('loadedmetadata', () => {
      if (this.qAudioClipStart > 0 && Math.abs(this.qAudio.currentTime - this.qAudioClipStart) > 0.5) {
        this.qAudio.currentTime = this.qAudioClipStart;
      }
      this._updateAudioProgressUi();
    });

    // Зум картинки по клику
    this.zoomedImageUrl = null;

    // VFX попадания по категории: одноразовый взрыв на клиенте после синхронизации выстрела.
    this.categoryShotTracker = null;
    this.categoryExplosions = new Map();
    this.categoryExplosionTimers = new Map();
    // Fetch once, then create a fresh Blob URL for every hit so one-shot APNG playback restarts per target.
    this.categoryExplosionAssetPromise = fetch(new URL('../packs/media/vfx/category-explosion.png', import.meta.url))
      .then((response) => response.ok ? response.blob() : null)
      .catch(() => null);

    // Локальное состояние пакостей у жертвы (оттирание грязи и увороты убегающей кнопки)
    this.curseQuestionKey = null;
    this.localWipesDone = 0;
    this.localBuzzerDodges = 0;
    this.localDodgePoint = null;
    this.runawayBuzzerFxOverlay = null;
    this.runawayBuzzerFxTimer = null;
    this.lastMuteGagVfxKey = '';

    this.drafts = {
      joinCode: '',
      answerText: '',
      auctionBid: '',
      catChoiceCost: null,
      finalBet: '',
      finalAnswer: ''
    };

    this.hostModalOpen = false;
    this.packBuilder = new PackBuilderModal({
      onUsePack: (packObj) => this._applyCustomPackObject(packObj)
    });

    // Keep a same-device recovery copy so a host refresh or mobile tab suspension can resume the room.
    window.addEventListener('pagehide', () => this._saveHostBackup());
    window.addEventListener('offline', () => this._saveHostBackup());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this._saveHostBackup();
    });
    this._startSitePresence();
    window.addEventListener('online', () => this._startSitePresence());
    this._init();
  }

  _getSitePresenceId() {
    const key = 'si_site_presence_id';
    try {
      const saved = localStorage.getItem(key);
      if (/^[a-zA-Z0-9_-]{8,80}$/.test(saved || '')) return saved;
      const created = window.crypto?.randomUUID?.() || `v_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
      localStorage.setItem(key, created);
      return created;
    } catch (_) {
      return `v_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    }
  }

  _startSitePresence() {
    if (!window.WebSocket || (this.sitePresenceSocket && this.sitePresenceSocket.readyState < WebSocket.CLOSING)) return;
    clearTimeout(this.sitePresenceReconnectTimer);
    try {
      const url = new URL(REALTIME_WS_URL, window.location.href);
      url.searchParams.set('presence', '1');
      url.searchParams.set('visitor', this.sitePresenceId);
      const socket = new WebSocket(url.toString());
      this.sitePresenceSocket = socket;
      socket.addEventListener('message', (event) => {
        let packet;
        try { packet = JSON.parse(event.data); } catch (_) { return; }
        if (packet?.type !== 'ONLINE_COUNT' || !Number.isFinite(Number(packet.count))) return;
        this.siteOnlineCount = Math.max(0, Math.floor(Number(packet.count)));
        this.sitePresenceState = 'online';
        this.sitePresenceRetryMs = 1000;
        this._updateSiteOnlineBadge();
      });
      socket.addEventListener('close', () => {
        if (this.sitePresenceSocket !== socket) return;
        this.sitePresenceSocket = null;
        this.siteOnlineCount = null;
        this.sitePresenceState = 'offline';
        this._updateSiteOnlineBadge();
        const delay = this.sitePresenceRetryMs;
        this.sitePresenceRetryMs = Math.min(30000, Math.round(delay * 1.8));
        this.sitePresenceReconnectTimer = setTimeout(() => this._startSitePresence(), delay);
      });
      socket.addEventListener('error', () => {
        this.sitePresenceState = 'offline';
        this._updateSiteOnlineBadge();
      });
    } catch (_) {
      this.sitePresenceState = 'offline';
      this._updateSiteOnlineBadge();
    }
  }

  _updateSiteOnlineBadge() {
    const text = this.siteOnlineCount === null ? 'Онлайн: —' : `Онлайн: ${this.siteOnlineCount}`;
    const title = this.sitePresenceState === 'online'
      ? 'Число уникальных браузеров с открытым сайтом; обновляется в реальном времени.'
      : 'Онлайн-счётчик временно не подключён.';
    document.querySelectorAll('[data-site-online]').forEach((badge) => {
      badge.textContent = text;
      badge.title = title;
      badge.classList.toggle('connected', this.sitePresenceState === 'online');
    });
  }

  async _init() {
    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get('room') || '').trim().toUpperCase();
    if (roomParam) {
      this.drafts.joinCode = roomParam;
      this.homeView = 'player';
    }

    await this._loadRepoPacksIndex();

    // Refreshing the host tab restores its last engine snapshot and reconnects
    // with the same room code instead of silently starting a new game.
    if (sessionStorage.getItem('si_host_room_active') === '1' && !params.get('fresh')) {
      try {
        const backup = JSON.parse(localStorage.getItem('si_host_room_backup') || 'null');
        const backupIsFresh = backup?.roomCode && backup?.hostToken && backup?.pack && backup?.state
          && Date.now() - backup.savedAt < 12 * 60 * 60 * 1000;
        const roomMatches = !roomParam || roomParam === backup?.roomCode;
        if (backupIsFresh && roomMatches) {
          await this._createHostRoom(backup);
          this._startSmoothTimerLoop();
          this._bindGlobalKeys();
          return;
        }
        // Do not hijack a different room invite; keep the backup for manual recovery.
        if (!backupIsFresh || !roomMatches) sessionStorage.removeItem('si_host_room_active');
      } catch (err) {
        console.warn('Не удалось восстановить комнату ведущего:', err);
        sessionStorage.removeItem('si_host_room_active');
      }
    }

    const savedSession = sessionStorage.getItem('si_active_player_session');
    if (savedSession && !params.get('fresh')) {
      try {
        const parsed = JSON.parse(savedSession);
        if (parsed.roomCode && (!roomParam || roomParam === parsed.roomCode)) {
          this.profile.name = parsed.name || this.profile.name;
          this.profile.avatar = AVATARS.includes(parsed.avatar) ? parsed.avatar : this.profile.avatar;
          this.profile.bio = String(parsed.bio || this.profile.bio || '');
          this.profile.color = parsed.color || this.profile.color;
          this.isSpectator = Boolean(parsed.isSpectator);
          this._joinRoomAsPlayer(parsed.roomCode);
          this._startSmoothTimerLoop();
          this._bindGlobalKeys();
          return;
        }
      } catch (_) {}
    }

    this.render();
    this._startSmoothTimerLoop();
    this._bindGlobalKeys();
  }

  async _loadRepoPacksIndex() {
    try {
      const res = await fetch('./packs/index.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      this.repoPacks = Array.isArray(data.packs) ? data.packs : [];
      if (this.repoPacks.length > 0) {
        this.selectedPackMeta = this.repoPacks[0];
      }
    } catch (err) {
      console.warn('Не удалось загрузить packs/index.json:', err);
      this.repoPacks = [];
    }
  }

  async _fetchPackJson(packMeta) {
    if (!packMeta?.file) return null;
    if (this.loadedPackCache.has(packMeta.file)) {
      return this.loadedPackCache.get(packMeta.file);
    }
    const res = await fetch(packMeta.file, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Не удалось загрузить файл пака: ${packMeta.file}`);
    const json = await res.json();
    this.loadedPackCache.set(packMeta.file, json);
    return json;
  }

  _preparePackForGame(rawPack) {
    const pack = JSON.parse(JSON.stringify(rawPack));
    const packId = pack.id || 'custom-pack';
    const musicHistoryKey = `bb_music_rotation:${packId}:all-rounds`;
    const usedMusicThisGame = new Set();
    const usedArtistsThisGame = new Set();
    const usedImageFramesThisGame = new Set();
    const isFriendsPartyPack = packId === 'friends-party';
    // Alternate excerpts, karaoke, instrumental and reversed editions share one song ID.
    const getMusicId = (question) => String(question.rotationGroup || question.rotationId || question.musicId || question.audio || question.text || '');
    const normalizeArtistId = (value) => String(value || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9а-яё]+/gi, ' ').trim();
    const getMusicArtistId = (question) => {
      if (question.artistRotationGroup) return normalizeArtistId(question.artistRotationGroup);
      const answer = String(question.answer || '');
      const quotedArtist = answer.match(/[»”]\s*[—–-]\s*«([^»]+)»/);
      const leadingArtist = answer.match(/^(.+?)\s+[—–-]\s+«/);
      const artist = quotedArtist ? quotedArtist[1] : (leadingArtist ? leadingArtist[1] : '');
      const leadArtist = artist.split(/\s+(?:feat(?:uring)?\.?|ft\.?|with)\s+|\s*&\s*|,|\s+x\s+/i)[0];
      return normalizeArtistId(leadArtist) || normalizeArtistId(question.musicId || question.rotationGroup || question.rotationId || answer);
    };
    const isMusicQuestion = (question) => Boolean(question.audio)
      && !['voice', 'sfx'].includes(String(question.audioType || '').toLowerCase());
    const musicThemes = (pack.rounds || []).flatMap((round) => (round.themes || []).filter((theme) => {
      const pool = theme.questionPool;
      return Array.isArray(pool) && pool.length > (theme.questions?.length || 5) && pool.every(isMusicQuestion);
    }));
    const musicCycleIds = new Set(musicThemes.flatMap((theme) => theme.questionPool.map(getMusicId)));
    const musicCycleArtistIds = new Set(musicThemes.flatMap((theme) => theme.questionPool.map(getMusicArtistId)));
    let previousMusicIds = [];
    let previousArtistIds = [];
    try {
      const savedMusic = JSON.parse(localStorage.getItem(musicHistoryKey) || '{}');
      previousMusicIds = Array.isArray(savedMusic.ids) ? savedMusic.ids : [];
      previousArtistIds = Array.isArray(savedMusic.artists) ? savedMusic.artists : [];
    } catch (_) {}
    // Preserve the tail of each cycle across games; reset only after every song or
    // credited lead artist in this pack has appeared at least once.
    if ([...musicCycleIds].every((id) => previousMusicIds.includes(id))) previousMusicIds = [];
    if ([...musicCycleArtistIds].every((id) => previousArtistIds.includes(id))) previousArtistIds = [];

    // Reserve distinct artists for every music cell before filling the board. This
    // prevents a popular performer from being picked in an early theme and then
    // returning in another theme later in the same game.
    const artistCandidatesByTheme = new Map();
    const musicSlots = [];
    for (const theme of musicThemes) {
      const artists = new Set(theme.questionPool.map(getMusicArtistId));
      const orderedArtists = [...artists];
      for (let i = orderedArtists.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [orderedArtists[i], orderedArtists[j]] = [orderedArtists[j], orderedArtists[i]];
      }
      orderedArtists.sort((a, b) => Number(previousArtistIds.includes(a)) - Number(previousArtistIds.includes(b)));
      artistCandidatesByTheme.set(theme, orderedArtists);
      const count = theme.questions?.length || 5;
      for (let i = 0; i < count; i += 1) musicSlots.push({ theme, candidates: orderedArtists });
    }
    musicSlots.sort((a, b) => a.candidates.length - b.candidates.length);
    const artistOwner = new Map();
    const artistByMusicSlot = new Map();
    const reserveArtistForSlot = (slot, visited) => {
      for (const artist of slot.candidates) {
        if (visited.has(artist)) continue;
        visited.add(artist);
        const owner = artistOwner.get(artist);
        if (!owner || reserveArtistForSlot(owner, visited)) {
          artistOwner.set(artist, slot);
          artistByMusicSlot.set(slot, artist);
          return true;
        }
      }
      return false;
    };
    for (const slot of musicSlots) reserveArtistForSlot(slot, new Set());
    const reservedArtistsByTheme = new Map();
    for (const slot of musicSlots) {
      const artist = artistByMusicSlot.get(slot);
      if (!artist) continue;
      if (!reservedArtistsByTheme.has(slot.theme)) reservedArtistsByTheme.set(slot.theme, []);
      reservedArtistsByTheme.get(slot.theme).push(artist);
    }
    pack.rounds?.forEach((round, roundIndex) => {
      round.themes?.forEach((theme, themeIndex) => {
        const pool = theme.questionPool;
        const count = theme.questions?.length || 5;
        if (!Array.isArray(pool) || pool.length <= count) {
          const fixedQuestions = theme.questions || [];
          if (isFriendsPartyPack && fixedQuestions.length >= count && fixedQuestions.every((question) => question.image)
            && !fixedQuestions.every(isMusicQuestion)) {
            theme.questions = selectUniqueImageQuestions(fixedQuestions, count, usedImageFramesThisGame);
          }
          return;
        }
        const storageKey = `bb_question_rotation:${packId}:${roundIndex}:${themeIndex}`;
        const legacyMusicStorageKey = `bb_music_rotation:${packId}:${roundIndex}:${themeIndex}`;
        const getId = (question) => String(question.rotationGroup || question.rotationId || question.musicId || question.audio || question.text || '');
        const isMusicPool = pool.length > count && pool.every(isMusicQuestion);
        // Тема, целиком собранная из кадров (мемы, фильмы, персонажи), должна
        // выдавать на доску разные картинки — одна картинка, одна карточка.
        const isImagePool = !isMusicPool && pool.every((question) => question.image);
        let previousIds = [];
        if (isMusicPool) {
          previousIds = previousMusicIds;
        } else {
          try {
            const saved = JSON.parse(localStorage.getItem(storageKey) || localStorage.getItem(legacyMusicStorageKey) || '{}');
            previousIds = Array.isArray(saved.ids) ? saved.ids : [];
          } catch (_) {}
        }

        const groupedPool = pool.every((question) => typeof question.rotationGroup === 'string' && question.rotationGroup);
        let selectedQuestions = [];
        let hadEnoughFreshQuestions = false;
        if (isImagePool) {
          selectedQuestions = selectUniqueImageQuestions(pool, count, usedImageFramesThisGame);
          hadEnoughFreshQuestions = true;
        } else if (groupedPool) {
          const groupMap = new Map();
          for (const question of pool) {
            if (!groupMap.has(question.rotationGroup)) groupMap.set(question.rotationGroup, []);
            groupMap.get(question.rotationGroup).push(question);
          }
          const groupKeys = [...groupMap.keys()];
          if (groupKeys.length >= count) {
            let chosenGroupKeys;
            if (isMusicPool) {
              const assignedArtists = reservedArtistsByTheme.get(theme) || [];
              chosenGroupKeys = assignedArtists.map((artistId) => {
                const artistGroups = groupKeys.filter((key) => groupMap.get(key).some((question) => getMusicArtistId(question) === artistId));
                const unusedGroups = artistGroups.filter((key) => !usedMusicThisGame.has(getId(groupMap.get(key)[0])));
                const freshGroups = unusedGroups.filter((key) => !previousIds.includes(getId(groupMap.get(key)[0])));
                const choices = freshGroups.length ? freshGroups : unusedGroups;
                for (let i = choices.length - 1; i > 0; i -= 1) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [choices[i], choices[j]] = [choices[j], choices[i]];
                }
                return choices[0];
              }).filter(Boolean);
            } else if (groupMap.has('kitten') && groupKeys.length > count) {
              const optionalKeys = groupKeys.filter((key) => key !== 'kitten');
              for (let i = optionalKeys.length - 1; i > 0; i -= 1) {
                const j = Math.floor(Math.random() * (i + 1));
                [optionalKeys[i], optionalKeys[j]] = [optionalKeys[j], optionalKeys[i]];
              }
              chosenGroupKeys = ['kitten', ...optionalKeys.slice(0, count - 1)];
            } else {
              chosenGroupKeys = groupKeys.slice();
              for (let i = chosenGroupKeys.length - 1; i > 0; i -= 1) {
                const j = Math.floor(Math.random() * (i + 1));
                [chosenGroupKeys[i], chosenGroupKeys[j]] = [chosenGroupKeys[j], chosenGroupKeys[i]];
              }
              chosenGroupKeys = chosenGroupKeys.slice(0, count);
            }
            selectedQuestions = chosenGroupKeys.map((key) => {
              const group = groupMap.get(key);
              const freshInGroup = group.filter((question) => !previousIds.includes(getId(question)));
              const choices = freshInGroup.length ? freshInGroup : group;
              return choices[Math.floor(Math.random() * choices.length)];
            });
            hadEnoughFreshQuestions = selectedQuestions.every((question) => !previousIds.includes(getId(question)));
          }
        }
        if (selectedQuestions.length !== count) {
          let candidates;
          if (isMusicPool) {
            const selectedArtistIds = new Set(selectedQuestions.map(getMusicArtistId));
            const remainingArtists = [...new Set(pool.map(getMusicArtistId))]
              .filter((artistId) => !usedArtistsThisGame.has(artistId) && !selectedArtistIds.has(artistId));
            for (let i = remainingArtists.length - 1; i > 0; i -= 1) {
              const j = Math.floor(Math.random() * (i + 1));
              [remainingArtists[i], remainingArtists[j]] = [remainingArtists[j], remainingArtists[i]];
            }
            remainingArtists.sort((a, b) => Number(previousArtistIds.includes(a)) - Number(previousArtistIds.includes(b)));
            candidates = [...selectedQuestions];
            for (const artistId of remainingArtists) {
              const artistQuestions = pool.filter((question) => getMusicArtistId(question) === artistId
                && !usedMusicThisGame.has(getId(question))
                && !candidates.some((selected) => getMusicArtistId(selected) === artistId));
              const freshQuestions = artistQuestions.filter((question) => !previousIds.includes(getId(question)));
              const choices = freshQuestions.length ? freshQuestions : artistQuestions;
              if (choices.length) candidates.push(choices[Math.floor(Math.random() * choices.length)]);
              if (candidates.length >= count) break;
            }
            hadEnoughFreshQuestions = candidates.length >= count
              && candidates.slice(0, count).every((question) => !previousIds.includes(getId(question))
                && !previousArtistIds.includes(getMusicArtistId(question)));
          } else {
            candidates = pool.filter((question) => !previousIds.includes(getId(question)));
            hadEnoughFreshQuestions = candidates.length >= count;
            if (!hadEnoughFreshQuestions) candidates = pool.slice();
          }
          for (let i = candidates.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
          }
          selectedQuestions = candidates.slice(0, count);
        }
        for (let i = selectedQuestions.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [selectedQuestions[i], selectedQuestions[j]] = [selectedQuestions[j], selectedQuestions[i]];
        }
        if (!isMusicPool && !hadEnoughFreshQuestions && pool.length > count && previousIds.length) {
          const previousSet = [...previousIds].sort().join('|');
          const selectedSet = selectedQuestions.map(getId).sort().join('|');
          if (selectedSet === previousSet) {
            const replacement = pool.find((question) => !previousIds.includes(getId(question))
              && !selectedQuestions.some((selected) => getId(selected) === getId(question)));
            if (replacement) selectedQuestions[count - 1] = replacement;
          }
        }
        let visibleCosts = (theme.questions || []).map((question) => Number(question.cost) || 0);
        const hasAscendingStakes = visibleCosts.length >= count
          && visibleCosts.slice(0, count).every((cost, index, all) => cost > 0 && (index === 0 || cost > all[index - 1]));
        if (!hasAscendingStakes) {
          const roundBase = [100, 500, 1000][roundIndex] || 100;
          visibleCosts = Array.from({ length: count }, (_, index) => roundBase * (index + 1));
        }
        // Если в теме есть проиллюстрированные карточки, хотя бы одна должна попасть на доску:
        // картинка и есть шутка, ради неё тема и сделана.
        const fixedQuestions = theme.questions || [];
        const illustratedPool = (pool.length ? pool : fixedQuestions)
          .filter((question) => question.image && !isMusicQuestion(question));
        if (illustratedPool.length && !selectedQuestions.some((question) => question.image)) {
          const fresh = illustratedPool.filter((question) => !selectedQuestions.includes(question)
            && !previousIds.includes(getId(question)));
          const candidatesForImage = fresh.length ? fresh : illustratedPool.filter((question) => !selectedQuestions.includes(question));
          if (candidatesForImage.length) {
            const pick = candidatesForImage[Math.floor(Math.random() * candidatesForImage.length)];
            const slot = selectedQuestions.length - 1;
            if (slot >= 0) selectedQuestions[slot] = pick;
            else selectedQuestions.push(pick);
          }
        }
        theme.questions = selectedQuestions.map((question, index) => ({
          ...question,
          // Keep the original board's ascending stakes even when different prompts are selected.
          cost: visibleCosts[index] ?? ((index + 1) * 100)
        }));
        try {
          localStorage.setItem(storageKey, JSON.stringify({ ids: theme.questions.map(getId), updatedAt: Date.now() }));
          if (isMusicPool) {
            for (const question of selectedQuestions) {
              usedMusicThisGame.add(getId(question));
              usedArtistsThisGame.add(getMusicArtistId(question));
            }
            // Keep both song and performer history across rounds and successive games.
            localStorage.setItem(musicHistoryKey, JSON.stringify({
              ids: [...new Set([...previousMusicIds, ...usedMusicThisGame])],
              artists: [...new Set([...previousArtistIds, ...usedArtistsThisGame])],
              updatedAt: Date.now()
            }));
          }
        } catch (_) {}
        delete theme.questionPool;
      });
    });
    return pack;
  }

  // --- Управление звуковым фрагментом вопроса («Угадай звук») ---

  _resetFalseStartLock() {
    if (this._falseStartTicker) clearInterval(this._falseStartTicker);
    this._falseStartTicker = null;
    this._falseStartLocalUntil = null;
  }

  _syncCurseProgress(v) {
    if (!v || v.phase !== 'question' || !v.questionView) {
      this._resetFalseStartLock();
      this.curseQuestionKey = null;
      this.localWipesDone = 0;
      this.localBuzzerDodges = 0;
      this.localDodgePoint = null;
      this.lastMuteGagVfxKey = '';
      this._clearRunawayBuzzerFx();
      return;
    }
    const key = v.questionView.questionKey || `${v.questionView.themeName}::${v.questionView.nominalCost}`;
    if (this.curseQuestionKey !== key) {
      this._resetFalseStartLock();
      this.curseQuestionKey = key;
      this.localWipesDone = 0;
      this.localBuzzerDodges = 0;
      this.localDodgePoint = null;
      this.lastMuteGagVfxKey = '';
      this._clearRunawayBuzzerFx();
    }
  }

  // Перерисовывает кнопку, пока идёт блокировка за фальстарт, и отпускает её,
  // когда срок вышел, — без этого игрок оставался с заблокированной кнопкой.
  _startFalseStartTicker() {
    if (this._falseStartTicker) clearInterval(this._falseStartTicker);
    const tick = () => {
      const localLeft = Number.isFinite(this._falseStartLocalUntil) ? this._falseStartLocalUntil - Date.now() : 0;
      const viewLeft = Number(this.view?.questionView?.runtime?.falseStartRemainingMs) || 0;
      if (localLeft > 0 || viewLeft > 0) {
        this.render();
        return;
      }
      clearInterval(this._falseStartTicker);
      this._falseStartTicker = null;
      this._falseStartLocalUntil = null;
      this.render();
    };
    this._falseStartTicker = setInterval(tick, 250);
    setTimeout(tick, 300);
  }

  _autoFocusAnswerField(activeDataKey) {
    if (this.role !== 'player' || this.isSpectator) return;
    const rt = this.view?.questionView?.runtime;
    const myTurn = Boolean(rt) && (rt.substate === 'answering' || rt.substate === 'special_answering')
      && rt.activeResponderId === this.playerId;
    if (!myTurn) {
      this._answerAutoFocused = false;
      return;
    }
    if (activeDataKey || (document.activeElement && document.activeElement !== document.body)) return;
    const field = this.root.querySelector('[data-keep-focus="answerText"]');
    if (!field) return;
    this._answerAutoFocused = true;
    field.focus();
    const len = this.drafts?.answerText?.length || 0;
    if (typeof field.setSelectionRange === 'function') {
      try { field.setSelectionRange(len, len); } catch (_) {}
    }
  }

  _submitPlayerAnswerText(raw) {
    const typed = String(raw || '').trim();
    if (!typed) return;
    this.drafts.answerText = typed;
    this._act('SUBMIT_ANSWER_TEXT', { text: typed });
    // В одиночке судить некому — проверяем ответ сами и сразу показываем итог.
    if (this.soloMode) this._judgeSoloAnswer(typed);
  }

  _focusPlayerAnswerInput() {
    const input = document.getElementById('inp-player-answer') || document.getElementById('inp-final-answer');
    if (!input) return false;
    input.focus();
    const len = input.value?.length || 0;
    if (typeof input.setSelectionRange === 'function') {
      try { input.setSelectionRange(len, len); } catch (_) {}
    }
    return true;
  }

  _handlePlayerBuzzAttempt() {
    if (this.role !== 'player' || this.isSpectator || !this.view) return;
    sound.init();
    // Фальстарт: нажатие до открытия кнопки блокирует её и запускает свой
    // таймер — рамка краснеет, в кольце идёт обратный отсчёт.
    if (this.view.questionView?.runtime?.substate === 'reading') {
      const lockMs = Math.max(1, Number(this.engine?.settings?.falseStartLockSec) || 3) * 1000;
      this._falseStartLocalUntil = Date.now() + lockMs;
      sound.playFalseStart?.();
      this._startFalseStartTicker();
      this.render();
    }
    const curse = this.view.activeCurse;
    const sub = this.view.questionView?.runtime?.substate;

    // On a runaway-buzzer curse, make three dramatic hops across the player's game area.
    if (curse?.kind === 'runaway_buzzer' && curse.targetId === this.playerId && sub === 'buzzing') {
      const required = curse.dodgesCount || 3;
      if (this.localBuzzerDodges < required) {
        const button = this.root?.querySelector('#btn-big-buzzer');
        const buttonRect = button?.getBoundingClientRect();
        const shellRect = this.root?.querySelector('.studio-shell')?.getBoundingClientRect();
        const zoneRect = this.root?.querySelector('.buzzer-zone')?.getBoundingClientRect();
        const width = window.innerWidth;
        const height = window.innerHeight;
        const from = buttonRect
          ? { x: buttonRect.left + buttonRect.width / 2, y: buttonRect.top + buttonRect.height / 2 }
          : { x: width / 2, y: height * 0.72 };
        const isFinalDodge = this.localBuzzerDodges + 1 >= required;
        const minButtonWidth = width < 640 ? 264 : 370;
        const targetButtonWidth = Math.min(minButtonWidth, width - 32);
        let to;

        if (isFinalDodge && zoneRect) {
          // The last fake-out lands back on its home spot, ready for a real answer.
          to = { x: zoneRect.left + zoneRect.width / 2, y: zoneRect.top + zoneRect.height / 2 };
        } else {
          const areaTop = Math.max(72, (shellRect?.top ?? 0) + 82);
          const areaBottom = Math.min(height - 76, shellRect?.bottom ?? height - 20);
          const minX = Math.min(targetButtonWidth / 2 + 12, width / 2);
          const maxX = Math.max(width - targetButtonWidth / 2 - 12, minX);
          const minY = Math.min(areaTop + 56, height / 2);
          const maxY = Math.max(areaBottom - 56, minY);
          const minHop = Math.min(250, Math.min(width, height) * 0.34);
          let best = { x: width / 2, y: height * 0.55, distance: -1 };
          for (let i = 0; i < 18; i += 1) {
            const candidate = {
              x: minX + Math.random() * Math.max(0, maxX - minX),
              y: minY + Math.random() * Math.max(0, maxY - minY)
            };
            candidate.distance = Math.hypot(candidate.x - from.x, candidate.y - from.y);
            if (candidate.distance > best.distance) best = candidate;
            if (candidate.distance >= minHop) { best = candidate; break; }
          }
          to = { x: best.x, y: best.y };
        }

        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const normal = { x: -dy / distance, y: dx / distance };
        const bendSign = dx >= 0 ? -1 : 1;
        const bend = Math.max(32, Math.min(116, distance * 0.14)) * bendSign;
        const mid = {
          x: (from.x + to.x) / 2 + normal.x * bend,
          y: (from.y + to.y) / 2 + normal.y * bend
        };
        this.localBuzzerDodges += 1;
        this.localDodgePoint = {
          fromX: from.x, fromY: from.y, midX: mid.x, midY: mid.y,
          x: to.x, y: to.y, seq: this.localBuzzerDodges,
          width: targetButtonWidth, fromWidth: buttonRect?.width || targetButtonWidth
        };
        this._playRunawayBuzzerFx(from, to, this.localBuzzerDodges);
        sound.playClownDodge();
        this.render();
        const jumpedButton = this.root?.querySelector('#btn-big-buzzer.runaway-jumped');
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
        if (jumpedButton?.animate && !reduceMotion) {
          jumpedButton.classList.add('runaway-waapi');
          jumpedButton.animate([
            { left: `${from.x}px`, top: `${from.y}px`, width: `${buttonRect?.width || targetButtonWidth}px`, transform: 'translate(-50%,-50%) scale(1) rotate(0)', filter: 'brightness(1)' },
            { offset: .12, transform: 'translate(-50%,-50%) scale(.84,.94) rotate(-7deg)', filter: 'brightness(1.25)' },
            { offset: .54, left: `${mid.x}px`, top: `${mid.y}px`, width: `${targetButtonWidth}px`, transform: 'translate(-50%,-50%) scale(.92,1.08) rotate(7deg)', filter: 'brightness(1.15)' },
            { offset: .78, left: `${to.x}px`, top: `${to.y}px`, transform: 'translate(-50%,-50%) scale(1.08,.78) rotate(-3deg)', filter: 'brightness(1.3)' },
            { offset: .88, left: `${to.x}px`, top: `${to.y}px`, transform: 'translate(-50%,-50%) scale(.94,1.08) rotate(2deg)', filter: 'brightness(1.05)' },
            { left: `${to.x}px`, top: `${to.y}px`, width: `${targetButtonWidth}px`, transform: 'translate(-50%,-50%) scale(1) rotate(0)', filter: 'brightness(1)' }
          ], { duration: 720, easing: 'cubic-bezier(.16,.76,.22,1)', fill: 'forwards' });
        }
        return;
      }
    }

    this._act('BUZZ');
  }

  _clearRunawayBuzzerFx() {
    if (this.runawayBuzzerFxTimer) clearTimeout(this.runawayBuzzerFxTimer);
    this.runawayBuzzerFxTimer = null;
    this.runawayBuzzerFxOverlay?.remove();
    this.runawayBuzzerFxOverlay = null;
  }

  _playRunawayBuzzerFx(from, to, sequence) {
    this._clearRunawayBuzzerFx();
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
    const overlay = document.createElement('div');
    overlay.className = 'runaway-fx-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.classList.add('runaway-fx-trails');
    svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const addSvg = (tag, attrs = {}, parent = svg) => {
      const node = document.createElementNS(svgNS, tag);
      Object.entries(attrs).forEach(([name, value]) => node.setAttribute(name, String(value)));
      parent.appendChild(node);
      return node;
    };
    const defs = addSvg('defs');
    const id = `runaway-fx-${Date.now()}-${sequence}`;
    const gradient = addSvg('linearGradient', { id, x1: from.x, y1: from.y, x2: to.x, y2: to.y, gradientUnits: 'userSpaceOnUse' }, defs);
    [['0%', '#75baff', '.08'], ['30%', '#fff1ad', '1'], ['66%', '#ffd05b', '.95'], ['100%', '#85dfff', '.12']].forEach(([offset, color, opacity]) => {
      addSvg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, gradient);
    });
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    const normal = { x: -dy / distance, y: dx / distance };
    const bendSign = dx >= 0 ? -1 : 1;
    const curve = (extra) => {
      const bend = (Math.max(28, Math.min(102, distance * 0.12)) + extra) * bendSign;
      const c1 = { x: from.x + dx * .28 + normal.x * bend, y: from.y + dy * .28 + normal.y * bend };
      const c2 = { x: from.x + dx * .72 + normal.x * bend, y: from.y + dy * .72 + normal.y * bend };
      return `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
    };
    const paths = [curve(0), curve(23), curve(-19)];
    paths.forEach((d, index) => {
      addSvg('path', { d, fill: 'none', stroke: `url(#${id})`, 'stroke-width': index ? 5 : 11, 'stroke-linecap': 'round', opacity: index ? '.16' : '.26', class: 'runaway-trail-glow' });
      addSvg('path', { d, fill: 'none', stroke: `url(#${id})`, 'stroke-width': index ? 1.4 : 2.2, 'stroke-linecap': 'round', opacity: index ? '.42' : '.8', class: 'runaway-trail-line' });
    });
    if (!reduceMotion) {
      paths.slice(0, 2).forEach((d, index) => addSvg('path', {
        d, fill: 'none', stroke: `url(#${id})`, 'stroke-width': index ? 2 : 3,
        'stroke-linecap': 'round', 'stroke-dasharray': index ? '1 18' : '2 15',
        class: `runaway-trail-dash${index ? ' alt' : ''}`
      }));
      for (let i = 0; i < 7; i += 1) {
        const orb = addSvg('circle', { r: i % 3 === 0 ? 4.2 : 2.7, fill: i % 2 ? '#ffd66a' : '#fff2bd', class: 'runaway-trail-orb' });
        addSvg('animateMotion', { dur: `${.48 + i * .025}s`, begin: `${i * .055}s`, fill: 'freeze', path: paths[i % 3] }, orb);
      }
    }
    overlay.appendChild(svg);

    const addBurst = (point, kind, delay) => {
      const burst = document.createElement('span');
      burst.className = `runaway-fx-burst ${kind}`;
      burst.style.left = `${point.x}px`;
      burst.style.top = `${point.y}px`;
      burst.style.setProperty('--burst-delay', `${delay}ms`);
      const ring = document.createElement('i');
      ring.className = 'runaway-fx-ring';
      burst.appendChild(ring);
      const puff = document.createElement('i');
      puff.className = 'runaway-fx-puff';
      burst.appendChild(puff);
      if (!reduceMotion) {
        for (let i = 0; i < 10; i += 1) {
          const angle = (360 / 10) * i + (sequence * 19);
          const spark = document.createElement('i');
          spark.className = `runaway-fx-spark${i % 3 === 0 ? ' bright' : ''}`;
          spark.style.setProperty('--spark-angle', `${angle}deg`);
          spark.style.setProperty('--spark-distance', `${30 + (i % 4) * 11}px`);
          spark.style.animationDelay = `${delay + (i % 4) * 18}ms`;
          burst.appendChild(spark);
        }
        for (let i = 0; i < 8; i += 1) {
          const ray = document.createElement('i');
          ray.className = 'runaway-fx-ray';
          ray.style.setProperty('--ray-angle', `${i * 45 + sequence * 13}deg`);
          ray.style.setProperty('--ray-length', `${22 + (i % 3) * 8}px`);
          ray.style.animationDelay = `${delay + (i % 3) * 24}ms`;
          burst.appendChild(ray);
        }
      }
      overlay.appendChild(burst);
    };
    addBurst(from, 'takeoff', 0);
    addBurst(to, 'landing', 500);
    document.body.appendChild(overlay);
    this.runawayBuzzerFxOverlay = overlay;
    this.runawayBuzzerFxTimer = setTimeout(() => {
      if (this.runawayBuzzerFxOverlay === overlay) this.runawayBuzzerFxOverlay = null;
      this.runawayBuzzerFxTimer = null;
      overlay.remove();
    }, 1150);
  }

  _resolveDeezerPreview(trackId) {
    const id = String(trackId || '').trim();
    if (!/^\d+$/.test(id)) return Promise.reject(new Error('Invalid Deezer track ID'));
    const now = Date.now();
    const previewExpiry = (url) => {
      const match = String(url || '').match(/exp=(\d{9,})/);
      if (!match) return Date.now() + 3 * 60 * 1000;
      const signedExpiry = Number(match[1]) * 1000 - 60 * 1000;
      return Math.max(Date.now() + 15 * 1000, Math.min(signedExpiry, Date.now() + 24 * 60 * 60 * 1000));
    };
    const cached = this.deezerPreviewCache.get(id);
    if (cached && cached.expiresAt > now) return cached.promise;
    this.deezerPreviewCache.delete(id);

    const storageKey = `bb_deezer_preview_${id}`;
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (stored?.url && stored.expiresAt > now) {
        const storedPromise = Promise.resolve(stored.url);
        this.deezerPreviewCache.set(id, { promise: storedPromise, expiresAt: stored.expiresAt });
        return storedPromise;
      }
    } catch (_) { /* Storage may be disabled in private browsing. */ }

    const lookupDirect = () => new Promise((resolve, reject) => {
      let attempt = 0;
      const request = () => {
        const callbackName = `__bbDeezer_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const script = document.createElement('script');
        let timer;
        const cleanup = () => {
          delete window[callbackName];
          script.remove();
          clearTimeout(timer);
        };
        const retryOrReject = (error) => {
          cleanup();
          if (attempt < 2) {
            attempt += 1;
            setTimeout(request, attempt * 700);
          } else reject(error);
        };
        timer = setTimeout(() => retryOrReject(new Error('Deezer preview lookup timed out')), 8000);
        window[callbackName] = (data) => {
          cleanup();
          if (data?.preview) {
            resolve(data.preview);
            return;
          }
          const reason = String(data?.error?.message || 'No playable Deezer preview');
          if (/quota/i.test(reason) && attempt < 2) {
            attempt += 1;
            setTimeout(request, attempt * 1200);
          } else reject(new Error(reason));
        };
        script.async = true;
        script.onerror = () => retryOrReject(new Error('Deezer preview lookup failed'));
        script.src = `https://api.deezer.com/track/${encodeURIComponent(id)}?output=jsonp&callback=${encodeURIComponent(callbackName)}`;
        document.head.appendChild(script);
      };
      request();
    });

    const lookupRelay = () => {
      const origin = new URL(REALTIME_WS_URL, window.location.href).origin
        .replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');
      const endpoint = `${origin}/api/deezer-preview/${encodeURIComponent(id)}`;
      let timeoutId;
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Preview relay timed out')), 8000);
      });
      return Promise.race([
        fetch(endpoint, { cache: 'no-store' }).then(async (response) => {
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data?.preview) throw new Error(data?.error || 'Preview relay unavailable');
          return data.preview;
        }),
        timeout,
      ]).finally(() => clearTimeout(timeoutId));
    };

    // Deezer can omit playable previews in the relay's server region even when the
    // browser's region has them. Try client-region JSONP first; the room relay is fallback.
    const promise = lookupDirect().catch(() => lookupRelay()).then((previewUrl) => {
      const expiresAt = previewExpiry(previewUrl);
      this.deezerPreviewCache.set(id, { promise, expiresAt });
      try { sessionStorage.setItem(storageKey, JSON.stringify({ url: previewUrl, expiresAt })); } catch (_) {}
      return previewUrl;
    });
    this.deezerPreviewCache.set(id, { promise, expiresAt: now + 20 * 1000 });
    promise.catch(() => {
      if (this.deezerPreviewCache.get(id)?.promise === promise) this.deezerPreviewCache.delete(id);
    });
    return promise;
  }

  _syncQuestionAudio(v) {
    const qv = v?.phase === 'question' ? v.questionView : null;
    const audioSrc = qv?.audio || '';
    if (!audioSrc) {
      if (this.qAudioKey) {
        this.qAudio.pause();
        this.qAudio.src = '';
        this.qAudioKey = null;
        this.qAudioPlaying = false;
      }
      this.qAudioLoading = false;
      this.qAudioPlayRequested = false;
      this.qAudioRawSource = '';
      this._setQuestionAudioStatus('');
      this.qAudioClipStart = 0;
      this.qAudioClipSeconds = 0;
      return;
    }

    const questionKey = qv.questionKey || `${qv.themeName}::${qv.nominalCost}::${qv.text || ''}`;
    const audioKey = `${questionKey}::${audioSrc}`;
    const substate = qv.runtime?.substate;
    this.qAudioSubstate = substate;

    if (this.qAudioKey !== audioKey) {
      this.qAudioKey = audioKey;
      this.qAudioRawSource = audioSrc;
      this.qAudioPausedByBuzz = false;
      this.qAudioPlayRequested = false;
      this.qAudioLoading = true;
      this._setQuestionAudioStatus('Загружаю аудиофрагмент…');
      this.qAudioClipStart = Math.max(0, Number(qv.audioStartSeconds) || 0);
      this.qAudioClipSeconds = Math.max(0, Number(qv.audioClipSeconds) || 0);
      this.qAudio.volume = this.qAudioVolume;
      const trackMatch = audioSrc.match(/^deezer:(\d+)$/);
      const setAndPlay = (src) => {
        if (this.qAudioKey !== audioKey) return;
        this.qAudio.src = src;
        let metadataHandled = false;
        const onMetadata = () => {
          if (metadataHandled || this.qAudioKey !== audioKey) return;
          metadataHandled = true;
          try {
            if (this.qAudioClipStart > 0) this.qAudio.currentTime = this.qAudioClipStart;
          } catch (_) { /* Some streams become seekable just after metadata is reported. */ }
          this.qAudioLoading = false;
          this._setQuestionAudioStatus('');
          if (this.qAudioSubstate === 'answering' || this.qAudioSubstate === 'special_answering') {
            this.qAudioPausedByBuzz = true;
          } else if (this.qAudioPlayRequested || (!sound.muted && this.qAudioSubstate !== 'revealed')) {
            this.qAudioPlayRequested = false;
            this.qAudio.play().catch((error) => {
              const message = error?.name === 'NotAllowedError'
                ? 'Нажмите «Включить трек», чтобы разрешить воспроизведение.'
                : 'Браузер не смог воспроизвести этот фрагмент. Попробуйте ещё раз.';
              this._setQuestionAudioStatus(message);
            });
          }
        };
        this.qAudio.addEventListener('loadedmetadata', onMetadata, { once: true });
        this.qAudio.load();
        if (this.qAudio.readyState >= 1) onMetadata();
      };
      if (trackMatch) {
        this.qAudio.src = '';
        this._resolveDeezerPreview(trackMatch[1]).then(setAndPlay).catch((error) => {
          if (this.qAudioKey === audioKey) {
            this.qAudioLoading = false;
            this._setQuestionAudioStatus('Не удалось получить превью песни. Проверьте интернет и нажмите «Сначала».');
          }
          console.warn('Не удалось загрузить аудиопревью Deezer:', error);
        });
      } else {
        setAndPlay(audioSrc);
      }
    } else if (substate === 'answering' || substate === 'special_answering') {
      // Музыкальный фрагмент ставится на паузу, пока игрок отвечает.
      if (!this.qAudio.paused) {
        this.qAudioPausedByBuzz = true;
        this.qAudio.pause();
      }
    } else if (substate === 'buzzing' && this.qAudioPausedByBuzz) {
      // После неверного ответа возвращаем музыку с того же места.
      this.qAudioPausedByBuzz = false;
      if (!sound.muted) this.qAudio.play().catch(() => {});
    } else if (substate === 'revealed') {
      this.qAudioPausedByBuzz = false;
      if (!this.qAudio.paused) this.qAudio.pause();
    }
  }

  _setQuestionAudioStatus(message = '') {
    this.qAudioError = message;
    const status = document.getElementById('q-audio-status');
    if (!status) return;
    const text = message || (this.qAudioLoading ? 'Загружаю аудиофрагмент…' : '');
    status.textContent = text;
    status.hidden = !text;
    status.classList.toggle('audio-status-error', Boolean(message));
  }

  _formatAudioTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const rem = String(s % 60).padStart(2, '0');
    return `${m}:${rem}`;
  }

  _audioElapsedForUi() {
    const current = this.qAudio.currentTime || 0;
    return this.qAudioClipSeconds
      ? Math.min(this.qAudioClipSeconds, Math.max(0, current - this.qAudioClipStart))
      : current;
  }

  _audioDurationForUi() {
    return this.qAudioClipSeconds || this.qAudio.duration || 30;
  }

  _updateAudioProgressUi() {
    const cur = this.qAudio.currentTime || 0;
    const end = this.qAudioClipStart + this.qAudioClipSeconds;
    if (this.qAudioClipSeconds > 0 && cur >= end) {
      this.qAudio.pause();
      return;
    }
    const elapsed = this._audioElapsedForUi();
    const duration = this._audioDurationForUi();
    const pct = duration > 0 ? Math.min(100, Math.max(0, (elapsed / duration) * 100)) : 0;
    const fill = document.getElementById('q-audio-progress-fill');
    const timeEl = document.getElementById('q-audio-time-label');
    if (fill) fill.style.width = `${pct.toFixed(1)}%`;
    if (timeEl) timeEl.textContent = `${this._formatAudioTime(elapsed)} / ${this._formatAudioTime(duration)}`;
  }

  _retryQuestionAudioLoad() {
    const match = this.qAudioRawSource.match(/^deezer:(\d+)$/);
    if (!match || !this.qAudioKey) return false;
    const trackId = match[1];
    const audioKey = this.qAudioKey;
    const retrySubstate = this.qAudioSubstate;
    const shouldResume = !sound.muted && !['answering', 'special_answering', 'revealed'].includes(retrySubstate);
    this.deezerPreviewCache.delete(trackId);
    try { sessionStorage.removeItem(`bb_deezer_preview_${trackId}`); } catch (_) {}
    this.qAudio.pause();
    this.qAudio.src = '';
    this.qAudioLoading = true;
    this.qAudioPlayRequested = true;
    this._setQuestionAudioStatus('Обновляю превью Deezer…');
    this._resolveDeezerPreview(trackId).then((src) => {
      if (this.qAudioKey !== audioKey) return;
      this.qAudio.src = src;
      let metadataHandled = false;
      const onMetadata = () => {
        if (metadataHandled || this.qAudioKey !== audioKey) return;
        metadataHandled = true;
        try { this.qAudio.currentTime = this.qAudioClipStart; } catch (_) {}
        this.qAudioLoading = false;
        this._setQuestionAudioStatus('');
        this.qAudioPlayRequested = false;
        if (retrySubstate === 'answering' || retrySubstate === 'special_answering') {
          this.qAudioPausedByBuzz = true;
        } else if (retrySubstate === 'revealed') {
          this.qAudio.pause();
        } else if (shouldResume) {
          this.qAudio.play().catch((error) => {
            this._setQuestionAudioStatus(error?.name === 'NotAllowedError'
              ? 'Нажмите «Включить трек», чтобы разрешить воспроизведение.'
              : 'Не удалось воспроизвести этот фрагмент. Попробуйте ещё раз.');
          });
        }
      };
      this.qAudio.addEventListener('loadedmetadata', onMetadata, { once: true });
      this.qAudio.load();
      if (this.qAudio.readyState >= 1) onMetadata();
    }).catch((error) => {
      if (this.qAudioKey === audioKey) {
        this.qAudioLoading = false;
        this.qAudioPlayRequested = false;
        this._setQuestionAudioStatus('Не удалось обновить превью песни. Проверьте интернет и попробуйте ещё раз.');
      }
      console.warn('Не удалось обновить аудиопревью Deezer:', error);
    });
    return true;
  }

  _replayQuestionAudio() {
    if (!this.qAudio.src) {
      if (this.qAudioKey && this.qAudioLoading) {
        this.qAudioPlayRequested = true;
        this._setQuestionAudioStatus('Загружаю фрагмент для повтора…');
      } else if (this.qAudioKey && !this._retryQuestionAudioLoad()) {
        this._setQuestionAudioStatus('Аудиофайл недоступен для повтора.');
      }
      return;
    }
    if (this.qAudio.error && this._retryQuestionAudioLoad()) return;
    try { this.qAudio.currentTime = this.qAudioClipStart; } catch (_) {}
    this.qAudio.play().catch((error) => {
      this._setQuestionAudioStatus(error?.name === 'NotAllowedError'
        ? 'Нажмите «Включить трек», чтобы разрешить воспроизведение.'
        : 'Не удалось воспроизвести этот фрагмент. Попробуйте ещё раз.');
    });
  }

  _toggleQuestionAudio() {
    if (!this.qAudio.src) {
      if (this.qAudioKey && this.qAudioLoading) {
        this.qAudioPlayRequested = true;
        this._setQuestionAudioStatus('Запросил воспроизведение — жду загрузку аудио…');
      } else if (this.qAudioKey && !this._retryQuestionAudioLoad()) {
        this._setQuestionAudioStatus('Аудиофайл недоступен для запуска.');
      }
      return;
    }
    if (this.qAudio.error && this._retryQuestionAudioLoad()) return;
    if (this.qAudio.paused) {
      if (this.qAudioClipSeconds > 0 && this.qAudio.currentTime >= this.qAudioClipStart + this.qAudioClipSeconds) {
        try { this.qAudio.currentTime = this.qAudioClipStart; } catch (_) {}
      }
      this.qAudio.play().catch((error) => {
        this._setQuestionAudioStatus(error?.name === 'NotAllowedError'
          ? 'Нажмите «Включить трек», чтобы разрешить воспроизведение.'
          : 'Не удалось воспроизвести этот фрагмент. Попробуйте ещё раз.');
      });
    } else {
      this.qAudio.pause();
    }
  }

  _updateAudioUiBadge(isPlaying) {
    this.qAudioPlaying = isPlaying;
    const currentAudioType = String(this.view?.questionView?.audioType || 'music').toLowerCase();
    document.body.classList.toggle('music-disco-active', isPlaying && !['voice', 'sfx'].includes(currentAudioType));
    const eq = document.getElementById('q-audio-visualizer');
    const btn = document.getElementById('btn-toggle-q-audio');
    if (eq) eq.classList.toggle('playing', isPlaying);
    if (btn) btn.innerHTML = isPlaying ? '⏸️ Пауза' : '▶️ Включить звук';
  }

  // --- Создание комнаты (Ведущий) ---

  async _createHostRoom(restore = null) {
    sound.init();
    const roomCode = (restore?.roomCode || generateRoomCode(5)).toUpperCase();
    const hostToken = restore?.hostToken || generateHostToken();
    this.hostToken = hostToken;
    this.role = 'host';
    sessionStorage.setItem('si_host_room_active', '1');

    this.engine = new GameEngine({
      roomCode,
      onChange: () => {},
      onSound: (soundName) => this._playSoundByName(soundName)
    });

    if (restore?.pack && restore?.state) {
      this.engine.pack = restore.pack;
      this.engine.settings = { ...this.engine.settings, ...(restore.settings || {}) };
      this.engine.state = restore.state;
      this.engine.state.roomCode = roomCode;
      this.engine.resumePendingZeroOut();
      this.engine.resumeCellPreview();
      this.engine.resumeShuffleReveal();
      this.selectedPackMeta = this.repoPacks.find((p) => p.id === restore.pack.id) || this.selectedPackMeta;
      this.engine.onChange = () => this._onHostEngineChange();
    } else {
      this.engine.onChange = () => this._onHostEngineChange();
      try {
        if (this.customUploadedPack) {
          this.engine.setPack(this._preparePackForGame(this.customUploadedPack));
        } else if (this.selectedPackMeta) {
          const packJson = await this._fetchPackJson(this.selectedPackMeta);
          if (packJson) this.engine.setPack(this._preparePackForGame(packJson));
        }
      } catch (err) {
        this._toast('Ошибка загрузки пака: ' + err.message, 'red');
      }
    }

    this.hostNet = new HostNetwork({
      roomCode,
      hostToken,
      onPlayerMessage: (playerId, payload) => this._handlePlayerActionOnHost(playerId, payload),
      onPeerConnectionChange: (playerId, online) => {
        if (this.engine) this.engine.setPlayerOnline(playerId, online);
      },
      onStatusChange: (st) => {
        if (st.mode === 'code_changed' && st.roomCode && this.engine) {
          this.engine.roomCode = st.roomCode;
          this.engine.state.roomCode = st.roomCode;
        }
        this.netStatus = st;
        this._updateNetBadgeOnly();
      }
    });
    this.hostNet.start();
    this.voiceRoom = new VoiceRoom({ sendToPlayer: (pid, payload) => this.hostNet.sendToPlayer(pid, payload) });
    this._voiceSelfId = () => 'host';

    this._onHostEngineChange();
  }

  _renderHostRecoveryCallout(recovery) {
    return `<section class="host-recovery-callout"><span class="recovery-icon ui-icon">${UI_ICONS.host}</span><div><strong>Комната ведущего сохранена</strong><span>Код ${escapeHtml(recovery.roomCode)} · можно восстановить в этом браузере</span></div><button class="btn btn-secondary btn-with-icon" id="btn-resume-host-room"><span class="ui-icon">${UI_ICONS.back}</span>Вернуться в комнату</button></section>`;
  }

  _markHostBackupExited() {
    try {
      const backup = JSON.parse(localStorage.getItem('si_host_room_backup') || 'null');
      if (!backup) return;
      localStorage.setItem('si_host_room_backup', JSON.stringify({ ...backup, exited: true }));
    } catch (err) {
      console.warn('Не удалось пометить комнату как покинутую:', err);
    }
  }

  _getHostRecoveryBackup() {
    try {
      const backup = JSON.parse(localStorage.getItem('si_host_room_backup') || 'null');
      const ageMs = Date.now() - Number(backup?.savedAt);
      return backup?.roomCode && backup?.hostToken && backup?.pack && backup?.state
        && Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 12 * 60 * 60 * 1000
        ? backup : null;
    } catch { return null; }
  }

  async _resumeHostRoom() {
    const backup = this._getHostRecoveryBackup();
    if (!backup) {
      this._toast('Сохранённая комната не найдена или устарела.', 'red');
      this.render();
      return;
    }
    try {
      await this._createHostRoom(backup);
    } catch (err) {
      console.warn('Не удалось восстановить комнату ведущего:', err);
      this._toast('Не удалось восстановить комнату: ' + (err?.message || 'ошибка'), 'red');
    }
  }

  _saveHostBackup() {
    if (this.role !== 'host' || !this.engine?.pack) return;
    try {
      const state = this.engine.state;
      // falseStartUntil is an absolute per-player clock: replaying a stale copy
      // would leave a player unable to buzz after the host restores the room.
      const players = (state.players || []).map((player) => ({ ...player, falseStartUntil: undefined }));
      const questionRuntime = state.questionRuntime
        ? { ...state.questionRuntime, falseStartUntil: {} }
        : state.questionRuntime || null;
      localStorage.setItem('si_host_room_backup', JSON.stringify({
        roomCode: this.engine.roomCode,
        hostToken: this.hostNet?.hostToken || this.hostToken || null,
        pack: this.engine.pack,
        settings: this.engine.settings,
        state: { ...state, players, questionRuntime },
        savedAt: Date.now()
      }));
    } catch (err) {
      console.warn('Не удалось сохранить резервное состояние комнаты:', err);
    }
  }

  _scheduleHostBackup() {
    if (this.hostBackupTimer || this.role !== 'host') return;
    this.hostBackupTimer = setTimeout(() => {
      this.hostBackupTimer = null;
      this._saveHostBackup();
    }, 1000);
  }

  _onHostEngineChange() {
    if (!this.engine) return;
    this._scheduleHostBackup();
    this.view = this.engine.buildViewFor('__host__');
    this._syncLocalTimerFromView();
    this._syncQuestionAudio(this.view);
    this._syncCurseProgress(this.view);

    if (this.view.phase !== 'question') {
      this.zoomedImageUrl = null;
    }

    if (this.hostNet) {
      const playerIds = this.engine.state.players.map((p) => p.id);
      this.hostNet.broadcastCustom((pid) => this.engine.buildViewFor(pid), playerIds);
    }

    if (this.view.eventBanner && this.view.eventBanner.ts !== this.lastBannerTs) {
      this.lastBannerTs = this.view.eventBanner.ts;
      this._toast(this.view.eventBanner.text, this.view.eventBanner.tone);
    }

    this.render();
    this._syncWrongAnswerVfx(this.view);
    this._syncScoreZeroCharge(this.view);
    this._syncScoreZeroVfx(this.view);
    this._syncScoreStealVfx(this.view);
    // Host layouts can finish measuring avatar podiums one frame after the state render.
    requestAnimationFrame(() => this._syncScoreStealVfx(this.view));
  }

  _syncScoreStealVfx(view) {
    const event = view?.scoreStealEvent;
    if (!event || !Number.isFinite(Number(event.seq))) return;
    const eventKey = `${event.seq}:${event.ts || ''}`;
    if (eventKey === this.lastScoreStealVfxKey) return;
    if (this.scoreStealVfxRetryKey !== eventKey) {
      if (this.scoreStealVfxRetryTimer) clearTimeout(this.scoreStealVfxRetryTimer);
      this.scoreStealVfxRetryTimer = null;
      this.scoreStealVfxRetryKey = eventKey;
      this.scoreStealVfxRetryCount = 0;
    }

    const stages = [...(this.root?.querySelectorAll('[data-avatar-stage]') || [])];
    const podiums = [...(this.root?.querySelectorAll('.player-podium[data-player-id]') || [])];
    const stageFor = (playerId) => {
      const avatarStage = stages.find((stage) => stage.dataset.playerId === String(playerId));
      const avatarRect = avatarStage?.getBoundingClientRect();
      if (avatarRect?.width > 0 && avatarRect?.height > 0) return avatarStage;
      return podiums.find((podium) => podium.dataset.playerId === String(playerId));
    };
    const thiefId = event.actorId || view.chooserId;
    const thiefStage = stageFor(thiefId);
    const victimStage = stageFor(event.targetId);
    if (String(thiefId) === String(event.targetId)) {
      this.lastScoreStealVfxKey = eventKey;
      return;
    }
    if (!thiefStage || !victimStage) {
      if (this.scoreStealVfxRetryCount < 20) {
        this.scoreStealVfxRetryCount += 1;
        if (!this.scoreStealVfxRetryTimer) {
          this.scoreStealVfxRetryTimer = setTimeout(() => {
            this.scoreStealVfxRetryTimer = null;
            if (this.scoreStealVfxRetryKey !== eventKey) return;
            const latest = this.view?.scoreStealEvent;
            if (latest && `${latest.seq}:${latest.ts || ''}` === eventKey) this._syncScoreStealVfx(this.view);
          }, 90);
        }
      } else {
        this.lastScoreStealVfxKey = eventKey;
        this.scoreStealVfxRetryKey = '';
        this.scoreStealVfxRetryCount = 0;
      }
      return;
    }
    if (this.scoreStealVfxRetryTimer) clearTimeout(this.scoreStealVfxRetryTimer);
    this.scoreStealVfxRetryTimer = null;
    this.scoreStealVfxRetryKey = '';
    this.scoreStealVfxRetryCount = 0;

    const getAvatarPoint = (stage) => {
      const anchor = stage.matches?.('[data-avatar-stage]')
        ? stage
        : (stage.querySelector?.('[data-avatar-stage], .podium-avatar-stage') || stage);
      const rect = anchor.getBoundingClientRect();
      const diameter = Math.min(rect.width * 0.82, 220);
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height * 0.43,
        radius: diameter / 2,
        rect
      };
    };
    const victim = getAvatarPoint(victimStage);
    const thief = getAvatarPoint(thiefStage);
    const dx = thief.x - victim.x;
    const dy = thief.y - victim.y;
    const distance = Math.hypot(dx, dy);
    if (!Number.isFinite(distance) || distance < 1) return;

    // Route the loot from the robbed avatar to the thief, grazing both avatar rims.
    const ux = dx / distance;
    const uy = dy / distance;
    const fromOffset = Math.min(victim.radius * 0.88, distance * 0.3);
    const toOffset = Math.min(thief.radius * 0.88, distance * 0.3);
    const from = { x: victim.x + ux * fromOffset, y: victim.y + uy * fromOffset };
    const to = { x: thief.x - ux * toOffset, y: thief.y - uy * toOffset };
    const travelX = to.x - from.x;
    const travelY = to.y - from.y;
    const travelDistance = Math.hypot(travelX, travelY);
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
    const amountText = formatScore(event.amount);

    if (this.scoreStealVfxTimer) clearTimeout(this.scoreStealVfxTimer);
    this.scoreStealVfxOverlay?.remove();
    const overlay = document.createElement('div');
    overlay.className = 'score-steal-vfx';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-label', `Кража: ${event.actorName} украл ${amountText} очков у ${event.targetName}`);

    // Поток монет со шлейфами (анимация пользователя): монеты в кадре летят слева
    // направо, поэтому кадр растягивается от жертвы к вору и поворачивается по линии.
    // Если вор левее жертвы, кадр ещё и отражается по вертикали — монеты не вверх ногами.
    if (!reduceMotion) {
      const angle = Math.atan2(travelY, travelX);
      const width = Math.max(220, travelDistance * 1.12);
      const height = Math.max(120, Math.min(210, width * 0.42));
      const coins = document.createElement('img');
      coins.className = 'score-steal-coins';
      coins.alt = '';
      coins.setAttribute('aria-hidden', 'true');
      coins.src = SCORE_STEAL_COINS_SRC;
      coins.style.left = `${from.x + travelX / 2}px`;
      coins.style.top = `${from.y + travelY / 2}px`;
      coins.style.width = `${width}px`;
      coins.style.height = `${height}px`;
      coins.style.transform = `translate(-50%,-50%) rotate(${angle}rad)${Math.abs(angle) > Math.PI / 2 ? ' scaleY(-1)' : ''}`;
      overlay.appendChild(coins);
    }

    const makeAmount = (kind, text, point) => {
      const chip = document.createElement('div');
      chip.className = `score-steal-amount ${kind}`;
      chip.textContent = text;
      chip.style.left = `${point.x}px`;
      chip.style.top = `${point.y - Math.max(50, point.rect.height * 0.38)}px`;
      return chip;
    };
    overlay.appendChild(makeAmount('loss', `−${amountText}`, victim));
    overlay.appendChild(makeAmount('gain', `+${amountText}`, thief));
    document.body.appendChild(overlay);
    this.lastScoreStealVfxKey = eventKey;
    this.scoreStealVfxOverlay = overlay;
    this.scoreStealVfxTimer = setTimeout(() => {
      if (this.scoreStealVfxOverlay === overlay) this.scoreStealVfxOverlay = null;
      this.scoreStealVfxTimer = null;
      overlay.remove();
    }, 3000);
  }

  _syncWrongAnswerVfx(view) {
    const question = view?.questionView;
    const judgment = question?.runtime?.lastJudgment;
    if (view?.phase !== 'question' || !judgment || judgment.correct || !judgment.playerId) return;

    const questionKey = question.questionKey || `${question.themeName || ''}:${question.nominalCost || ''}`;
    const eventKey = `${questionKey}:${judgment.playerId}:${judgment.delta}:${judgment.shieldSaved ? 'shield' : 'plain'}`;
    if (eventKey === this.lastWrongAnswerVfxKey) return;

    const playerId = String(judgment.playerId);
    const stage = [...(this.root?.querySelectorAll('.podium-avatar-stage[data-player-id]') || [])]
      .find((node) => node.dataset.playerId === playerId);
    const podium = [...(this.root?.querySelectorAll('.player-podium[data-player-id]') || [])]
      .find((node) => node.dataset.playerId === playerId);
    const target = stage || podium;
    if (!target) return;
    this.lastWrongAnswerVfxKey = eventKey;

    const overlay = document.createElement('div');
    overlay.className = 'wrong-answer-vfx';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `<svg class="wrong-vfx-skull" viewBox="0 0 240 240" focusable="false" aria-hidden="true">
      <path class="wrong-vfx-flame" d="M120 18 134 42 157 28 159 57 187 51 178 78 207 84 188 106 215 123 183 136 197 164 166 162 156 193 134 174 119 207 105 176 82 196 77 164 46 170 60 141 30 127 58 108 36 85 67 78 60 48 89 59 94 30 111 48Z"/>
      <circle class="wrong-vfx-orbit" cx="120" cy="120" r="91"/>
      <path class="wrong-vfx-face" d="M120 61c-31 0-53 23-53 54 0 22 11 39 28 48v20h50v-20c17-9 28-26 28-48 0-31-22-54-53-54Z"/>
      <path class="wrong-vfx-jaw" d="M92 164h56v21c0 7-5 12-12 12h-32c-7 0-12-5-12-12Z"/>
      <ellipse class="wrong-vfx-eye" cx="99" cy="119" rx="12" ry="17"/><ellipse class="wrong-vfx-eye" cx="141" cy="119" rx="12" ry="17"/>
      <path class="wrong-vfx-nose" d="m120 128-8 14h16Z"/>
      <path class="wrong-vfx-teeth" d="M102 170v18m12-18v19m12-19v19m12-19v18"/>
      <g class="wrong-vfx-sparks"><path d="m44 67 9 18 18 8-18 8-9 18-8-18-18-8 18-8Zm150 71 6 12 13 6-13 6-6 13-6-13-13-6 13-6Z"/><circle cx="55" cy="157" r="4"/><circle cx="187" cy="58" r="3"/></g>
    </svg>`;
    target.appendChild(overlay);
    setTimeout(() => overlay.remove(), 1800);
  }

  // Огненная рамка на карточке жертвы. Идёт ПЕРЕД взрывом, чтобы все успели
  // увидеть, на кого летит пакость. Шар вырезан из референса пользователя.
  _syncScoreZeroCharge(view) {
    const event = view?.zeroOutEvent;
    if (!event || !Number.isFinite(Number(event.seq))) return;
    const chargeKey = `charge:${event.seq}`;
    if (chargeKey === this.lastZeroOutChargeKey) return;
    if (view.phase !== 'nothing_personal' || !view.modifierState?.resolving
      || view.modifierState.targetId !== event.targetId) return;
    this.lastZeroOutChargeKey = chargeKey;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = Math.max(0, Number(event.ts || Date.now()) - Date.now());
    document.querySelectorAll('.score-zero-charge').forEach((node) => node.remove());

    const charge = () => {
      // Рамка вешается на карточку игрока на табло, а не на кнопку выбора
      // жертвы: кнопка исчезает сразу после выбора, и рамку никто не видел.
      const card = document.querySelector(`.player-podium[data-player-id="${CSS.escape(String(event.targetId))}"]`)
        || document.querySelector(`[data-np-target="${CSS.escape(String(event.targetId))}"]`);
      if (!card) return;
      const ring = document.createElement('span');
      ring.className = 'score-zero-charge';
      ring.setAttribute('aria-hidden', 'true');
      if (!reduceMotion) {
        const orb = document.createElement('video');
        orb.className = 'score-zero-charge-orb';
        orb.src = './packs/media/vfx/score-zero-orb-loop.webm?v=zero-orb-v1';
        orb.muted = true;
        orb.loop = true;
        orb.autoplay = true;
        orb.playsInline = true;
        ring.appendChild(orb);
        orb.play().catch(() => {});
      }
      ring.appendChild(Object.assign(document.createElement('span'), { className: 'score-zero-charge-ring' }));
      card.appendChild(ring);
      card.classList.add('is-zero-charging');
      this._playSoundByName('zeroCharge');
      this.scoreZeroVfxTimers.push(setTimeout(() => {
        card.classList.remove('is-zero-charging');
        ring.remove();
      }, SCORE_ZERO_CHARGE_MS + SCORE_ZERO_PAUSE_MS));
    };

    if (delay < 120) charge();
    else this.scoreZeroVfxTimers.push(setTimeout(charge, delay));
  }

  _syncScoreZeroVfx(view) {
    const event = view?.zeroOutEvent;
    if (!event || !Number.isFinite(Number(event.seq))) return;
    const eventKey = `${event.seq}:${event.ts || ''}`;
    if (eventKey === this.lastZeroOutVfxKey) return;
    this.lastZeroOutVfxKey = eventKey;
    // Use the replicated event on every screen; don't compare host and client clocks.
    if (view.phase !== 'nothing_personal' || !view.modifierState?.resolving
      || view.modifierState.targetId !== event.targetId) return;

    for (const timer of this.scoreZeroVfxTimers) clearTimeout(timer);
    this.scoreZeroVfxTimers = [];
    this.scoreZeroVfxOverlay?.remove();
    if (this.scoreZeroVfxBlobUrl) URL.revokeObjectURL(this.scoreZeroVfxBlobUrl);
    this.scoreZeroVfxBlobUrl = null;
    document.querySelectorAll('.score-zero-charge').forEach((node) => {
      node.closest('.is-zero-charging')?.classList.remove('is-zero-charging');
      node.remove();
    });

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const overlay = document.createElement('div');
    overlay.className = 'score-zero-vfx';
    overlay.setAttribute('aria-hidden', 'true');
    const blast = document.createElement('img');
    blast.className = 'score-zero-blast';
    blast.alt = '';
    blast.decoding = 'async';
    overlay.appendChild(blast);
    document.body.appendChild(overlay);
    this.scoreZeroVfxOverlay = overlay;

    // Взрыв стартует не в момент выбора жертвы, а после огненной рамки и паузы,
    // чтобы звук удара совпал с первым кадром анимации на всех экранах.
    const blastDelay = Math.max(0, Number(event.chargeAt || event.ts || Date.now())
      + SCORE_ZERO_PAUSE_MS - Date.now());

    const finish = () => {
      if (this.scoreZeroVfxOverlay !== overlay) return;
      this.scoreZeroVfxOverlay = null;
      for (const timer of this.scoreZeroVfxTimers) clearTimeout(timer);
      this.scoreZeroVfxTimers = [];
      if (this.scoreZeroVfxBlobUrl) URL.revokeObjectURL(this.scoreZeroVfxBlobUrl);
      this.scoreZeroVfxBlobUrl = null;
      overlay.remove();
    };
    let armed = blastDelay <= 0;
    let assetReady = false;
    const ignite = () => {
      if (!armed || !assetReady) return;
      if (this.scoreZeroVfxOverlay !== overlay || !overlay.isConnected) return;
      this._playSoundByName('zeroedOut');
      overlay.classList.add('is-active');
      this.scoreZeroVfxTimers.push(setTimeout(finish, reduceMotion ? 1500 : 3100));
    };
    blast.onload = () => {
      assetReady = true;
      ignite();
    };
    blast.onerror = finish;
    const safetyTimer = setTimeout(finish, 7000);
    this.scoreZeroVfxTimers.push(safetyTimer);

    if (!armed) {
      this.scoreZeroVfxTimers.push(setTimeout(() => {
        armed = true;
        ignite();
      }, blastDelay));
    }

    if (reduceMotion) {
      blast.src = './packs/media/vfx/score-zero-impact-still.webp?v=score-zero-v3';
      return;
    }
    this.scoreZeroBlastAssetPromise ||= fetch(new URL('../packs/media/vfx/score-zero-impact.webp?v=score-zero-v3', import.meta.url))
      .then((response) => response.ok ? response.blob() : null)
      .catch(() => null);
    this.scoreZeroBlastAssetPromise.then((assetBlob) => {
      if (this.scoreZeroVfxOverlay !== overlay || !overlay.isConnected) return;
      this.scoreZeroVfxBlobUrl = assetBlob && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(assetBlob)
        : null;
      blast.src = this.scoreZeroVfxBlobUrl || './packs/media/vfx/score-zero-impact.webp?v=score-zero-v3';
    });
  }

  _handlePlayerActionOnHost(playerId, msg) {
    if (!this.engine || !msg || !msg.action) return;

    switch (msg.action) {
      case 'JOIN':
        this.engine.handlePlayerJoin(playerId, {
          name: msg.name,
          bio: msg.bio,
          avatar: msg.avatar,
          color: msg.color,
          look: msg.look,
          isSpectator: msg.isSpectator
        });
        // Новый игрок сразу должен видеть имя ведущего в доке.
        this._broadcastHostName();
        break;
      case 'LEAVE':
        // Игрок вышел сам: убираем его так же, как кнопкой ✕, без подтверждения.
        this.engine.removePlayer(playerId);
        break;
      case 'SELECT_CELL':
        this.engine.selectCell(playerId, Number(msg.themeIndex), Number(msg.qIndex));
        break;
      case 'SHOOT_CATEGORY':
        this.engine.shootCategory(playerId, Number(msg.themeIndex));
        break;
      case 'CHAT_MESSAGE':
        this._receiveChatFromPlayer(playerId, msg.text);
        break;
      case 'VOICE_SIGNAL':
        this._voiceOnHostPacket(playerId, msg.signal);
        break;
      case 'RESOLVE_NOTHING_PERSONAL':
        this.engine.resolveNothingPersonal(playerId, msg.targetId);
        break;
      case 'WIPE_MUD_SCREEN':
        this.engine.wipeMudScreen(playerId, Number(msg.erasedPercent));
        break;
      case 'APPEAL':
        this.engine.requestAppeal(playerId);
        break;
      case 'ROLL_DICE':
        this.engine.rollDice(playerId);
        break;
      case 'WARD_ACK':
        this.engine.ackWardReveal(playerId);
        break;
      case 'SLOT_ACTION':
        this.engine.slotAction(playerId, String(msg.slotAction || ''), Number(msg.amount));
        break;
      case 'BUZZ':
        // В окне окончательного ответа кнопка не открывает обычный ответ:
        // иначе время ответа продлевается и табличка «пропадает».
        if (this.engine.isFinalAnswerWindow?.()) break;
        this.engine.handleBuzz(playerId);
        break;
      case 'USE_HINT':
        this.engine.useHint(playerId, msg.hintKind);
        break;
      case 'SUBMIT_ANSWER_TEXT':
        this.engine.submitPlayerAnswerText(playerId, msg.text);
        break;
      case 'ANSWER_DONE':
        this.engine.markPlayerAnswerDone(playerId);
        break;
      case 'SUBMIT_FINAL_ANSWER':
        this.engine.submitFinalAnswer(playerId, msg.text);
        break;
      case 'ASSIGN_CAT':
        this.engine.assignCatTarget(playerId, msg.targetId, msg.cost);
        break;
      case 'AUCTION_ACTION':
        this.engine.handleAuctionAction(playerId, { type: msg.type, amount: msg.amount });
        break;
      case 'ELIMINATE_FINAL_THEME':
        this.engine.eliminateFinalTheme(playerId, Number(msg.themeIndex));
        break;
      case 'SUBMIT_FINAL_BET':
        this.engine.submitFinalBet(playerId, msg.amount);
        break;
      case 'FINAL_DRAFT':
        this.engine.updateFinalDraft(playerId, msg.text);
        break;
      default:
        break;
    }
  }

  // --- Вход в комнату (Игрок / Зритель) ---

  /** В одиночной игре сеть не нужна: действие уходит прямо в локальный движок. */
  _act(action, extra = {}) {
    if (this.soloMode && this.engine) {
      this._handlePlayerActionOnHost(String(this.playerId), { action, ...extra });
      this._refreshSoloView();
      return;
    }
    this.playerNet?.send({ action, ...extra });
  }

  /** После локального действия пересобираем вид и запускаем все синхронизации. */
  _refreshSoloView() {
    if (!this.engine) return;
    this.view = this.engine.buildViewFor(String(this.playerId));
    this._syncLocalTimerFromView();
    this._syncQuestionAudio(this.view);
    this._syncCurseProgress(this.view);
    this.render();
    this._syncWrongAnswerVfx(this.view);
    this._syncScoreZeroCharge(this.view);
  }

  /**
   * Одиночная игра: тот же движок, но в роли ведущего выступает сам браузер —
   * без сети, без релея и без второго человека. Вопросы показываются игроку,
   * ответ он вводит сам, и игра сама решает, верно ли.
   */
  async _startSoloGame() {
    if (!this.profile.name.trim()) {
      this._toast('Сначала укажите имя персонажа в настройках', 'red');
      return;
    }
    sound.init();
    this.soloMode = true;
    this.role = 'player';
    this.isSpectator = false;
    this.netStatus = { connected: true, text: 'Одиночная игра' };

    const roomCode = `SOLO${Math.floor(Math.random() * 900 + 100)}`;
    const packJson = this.customUploadedPack || (this.selectedPackMeta ? await this._fetchPackJson(this.selectedPackMeta) : null);
    if (!packJson) {
      this._toast('Не удалось загрузить пак вопросов', 'red');
      this.soloMode = false;
      return;
    }
    const engine = new GameEngine({ roomCode, onChange: () => {}, onSound: (name) => this._playSoundByName(name) });
    engine.onChange = () => this._onSoloEngineChange();
    this.engine = engine;

    // В одиночке пакости били бы по единственному игроку: выбор жертвы без
    // ведущего просто вешает игру. Настройки применяются к паку, поэтому задаём
    // их до загрузки пака — иначе они не успевают отфильтровать модификаторы.
    engine.updateSettings({ nothingPersonalMode: '0', modifiersPerRound: [], hintsMode: 'standard' });
    engine.setPack(this._preparePackForGame(packJson));
    engine.handlePlayerJoin(String(this.playerId), {
      name: this.profile.name.trim(),
      bio: this.profile.bio || '',
      avatar: this.profile.avatar,
      color: this.profile.color,
      look: this.profile.look
    });
    this.soloModeEngine = engine;
    engine.startGame();
    // Рулетку подтем настраивает ведущий; в одиночке его нет, поэтому берём
    // весь набор подтем раунда и идём прямо к табло.
    if (engine.state.phase === 'category_select') {
      // skipCategorySelection требует розданного боезапаса — без него молча
      // ничего не делает. Раздаём и сразу пропускаем конвейер.
      engine.distributeCategoryAmmo('__host__');
      engine.startCategoryBattle('__host__');
      engine.skipCategorySelection('__host__');
    }
    this._startSoloTicker();
    this._refreshSoloView();
    // Голосовой чат работает в режиме «только слушать»: микрофон не спрашиваем,
    // но если позже зайдёт друг — его будет слышно.
    if (voiceSupported()) this._ensureSoloVoice();
  }

  _ensureSoloVoice() {
    if (this.voice) return;
    this.voice = new VoiceMesh({
      selfId: String(this.playerId),
      isHost: false,
      mic: false,
      turnUrl: REALTIME_WS_URL,
      send: (packet) => this.playerNet?.send({ action: 'VOICE_SIGNAL', signal: packet }),
      onChange: (state) => this._onVoiceState(state)
    });
  }

  /**
   * Судит ответ в одиночной игре. `judgeCurrentAnswer` требует паузы
   * `judgeAvailableAt` — она нужна, чтобы ведущий не нажал раньше времени;
   * здесь ждать некого, поэтому вызываем сразу и показываем вердикт.
   */
  _judgeSoloAnswer(typedText) {
    if (!this.engine || !this.soloMode) return;
    const verdict = this.engine.checkSoloAnswer(typedText);
    const rt = this.engine.state.questionRuntime;
    if (rt) rt.judgeAvailableAt = 0;
    this.engine.judgeCurrentAnswer(verdict.correct);
    this._lastSoloVerdict = { typed: typedText, ...verdict };
    this._refreshSoloView();
    if (verdict.correct) {
      this._toast(`✅ Верно! «${verdict.key}»`, 'gold');
    } else {
      const truth = this.engine.pack?.rounds?.[this.engine.state.roundIndex]
        ?.themes?.[this.engine.state.activeCell?.themeIndex]
        ?.questions?.[this.engine.state.activeCell?.qIndex]?.answer;
      this._toast(`❌ Не то. Правильный ответ: «${truth || '—'}»`, 'red');
    }
  }

  /**
   * В одиночке после выбора ячейки нет ведущего, который нажмёт «Показать
   * вопрос», а кнопка ответа заблокирована до прихода вопроса. Поэтому после
   * короткой паузы с подсветкой ячейки открываем вопрос сами.
   */
  _soloConfirmCell() {
    clearTimeout(this._soloCellTimer);
    this._soloCellTimer = setTimeout(() => {
      if (!this.soloMode || !this.engine) return;
      if (this.engine.state.phase !== 'cell_preview') return;
      // resumeCellPreview() and resume() share the same guard rail: the engine
      // knows how to leave the preview phase, so reuse it instead of guessing.
      this.engine.resumeCellPreview();
      this._refreshSoloView();
    }, 900);
  }

  /** Финал: в одиночке ставка и ответ проверяются без ведущего. */
  _submitSoloFinal() {
    if (!this.engine || !this.soloMode) return;
    const text = String(this.drafts.finalAnswer || '').trim();
    if (!text) return;
    this._act('SUBMIT_ANSWER_TEXT', { text });
    const fs = this.engine.state.finalState;
    if (!fs) return;
    const question = this._soloFinalQuestion();
    const verdict = this._checkFinalText(text, question);
    // Дальше игрока ведёт тикер: он покажет ответ и засчитает его.
    this._toast(verdict.correct ? '✅ Похоже на правду — открываем ответ…' : '❌ Мимо — сейчас увидите правильный ответ', verdict.correct ? 'gold' : 'red');
  }

  _soloFinalQuestion() {
    const fin = this.engine?.pack?.final;
    if (!fin) return { answer: '' };
    const fs = this.engine.state.finalState;
    const themeIndex = fs?.chosenThemeIndex ?? 0;
    return fin.themes?.[themeIndex] || fin.themes?.[0] || { answer: '' };
  }

  _checkFinalText(text, question) {
    const keys = GameEngine.answerKeys(question.answer);
    const typed = GameEngine.normalizeAnswer(text);
    if (!typed) return { correct: false };
    for (const key of keys) {
      if (typed === key || (typed.length >= 4 && (key.includes(typed) || typed.includes(key)))) return { correct: true, key };
    }
    return { correct: false };
  }

  /**
   * В сетевой игре обратный отсчёт рисует каждый клиент сам по времени из вида.
   * В одиночке клиент и движок — одно и то же окно, поэтому запускаем тот же
   * локальный тик, что и у игрока в комнате.
   */
  _startSoloTicker() {
    clearInterval(this._soloTicker);
    // Обратный отсчёт уже рисует _startSmoothTimerLoop для игрока, а истечение
    // времени движок обрабатывает у себя в _onTick. Здесь достаточно следить,
    // чтобы вид не отставал от состояния: сам движок зовёт onChange только на
    // осмысленных переходах, а таймер меняется каждые 200 мс.
    this._soloTicker = setInterval(() => {
      if (!this.soloMode || !this.engine) return;
      // Рулетка подтем открывается в каждом раунде — в одиночке её некому
      // настраивать, поэтому проходим её сами, как только она появляется.
      if (this.engine.state.phase === 'category_select' && !this._soloSkippingCategories) {
        this._soloSkippingCategories = true;
        this.engine.distributeCategoryAmmo('__host__');
        this.engine.startCategoryBattle('__host__');
        this.engine.skipCategorySelection('__host__');
        this._soloSkippingCategories = false;
        this._refreshSoloView();
      }
      // Финал: ведущего нет, поэтому ответ раскрывается и судится сам.
      this._soloDriveFinalReveal();
      const phaseBefore = this.view?.phase;
      const substateBefore = this.view?.questionView?.runtime?.substate;
      this.view = this.engine.buildViewFor(String(this.playerId));
      this._syncLocalTimerFromView();
      const sub = this.view.questionView?.runtime?.substate;
      if (this.soloModeEngine?.state?.phase === 'question' && this.soloModeEngine.state.questionRuntime?.readingReady
        && (sub === 'reading' || sub === 'special_reading')) {
        // В комнате кнопку открывает ведущий. В одиночке открываем сами, как
        // только вопрос прочитан.
        this.soloModeEngine.unlockBuzzing?.();
      }
      if (this.view.phase !== phaseBefore || sub !== substateBefore) {
        this.render();
      }
    }, 300);
  }

  /** Ведёт финальное раскрытие в одиночке: показать ответ → засчитать → следующий. */
  _soloDriveFinalReveal() {
    if (!this.soloMode || !this.engine) return;
    const e = this.engine;
    if (e.state.phase !== 'final_reveal' || !e.state.finalState) return;
    const fs = e.state.finalState;
    const pid = fs.revealOrder?.[fs.revealCursor];
    if (!pid) return;
    const judgment = fs.judgments?.[pid] || {};
    if (judgment.judged) return;
    const now = Date.now();
    if (this._soloFinalStepAt && now - this._soloFinalStepAt < 1400) return;
    this._soloFinalStepAt = now;
    if (!judgment.answerOpened) {
      e.revealNextFinalistAnswer();
      this._refreshSoloView();
      return;
    }
    // Пак хранит вопрос финала внутри выбранной темы, а не на верхнем уровне.
    const question = this._soloFinalQuestion();
    const verdict = this._checkFinalText(fs.answers?.[pid]?.text || '', question);
    e.judgeFinalist(verdict.correct);
    this._refreshSoloView();
    this._toast(verdict.correct ? '✅ Ответ верный' : `❌ Правильный ответ: «${question.answer || '—'}»`, verdict.correct ? 'gold' : 'red');
  }

  _stopSoloTicker() {
    clearInterval(this._soloTicker);
    this._soloTicker = null;
  }

  _onSoloEngineChange() {
    if (!this.soloMode) return;
    this._refreshSoloView();
    this._syncVoiceForcedMute(this.view);
  }

  _joinRoomAsPlayer(rawCode) {
    const code = (rawCode || '').trim().toUpperCase();
    if (code.length < 3) {
      this._toast('Введите корректный код комнаты', 'red');
      return;
    }
    if (!this.isSpectator && !this.profile.name.trim()) {
      this._toast('Пожалуйста, укажите ваше имя', 'red');
      return;
    }

    sound.init();
    this.characterProfiles[this.profile.avatar] = { name: this.profile.name.trim(), bio: this.profile.bio || '' };
    localStorage.setItem('si_character_profiles', JSON.stringify(this.characterProfiles));
    localStorage.setItem('si_player_name', this.profile.name.trim());
    localStorage.setItem('si_player_avatar', this.profile.avatar);
    localStorage.setItem('si_player_color', this.profile.color);
    localStorage.setItem('si_player_bio', this.profile.bio || '');
    localStorage.removeItem('si_player_frame');

    sessionStorage.setItem('si_active_player_session', JSON.stringify({
      roomCode: code,
      name: this.profile.name.trim(),
      bio: this.profile.bio || '',
      avatar: this.profile.avatar,
      color: this.profile.color,
      isSpectator: this.isSpectator
    }));

    this.role = 'player';
    this.netStatus = { connected: false, text: 'Подключение к ведущему…' };

    this.playerNet = new PlayerNetwork({
      roomCode: code,
      playerId: this.playerId,
      onHostMessage: (payload) => this._onPlayerReceiveSync(payload),
      onStatusChange: (st) => {
        const wasConnected = Boolean(this.netStatus?.connected);
        this.netStatus = st;
        this._updateNetBadgeOnly();
        // Связь вернулась (обрыв сокета или ведущий перезагрузил вкладку и
        // забыл, кто в голосе) — представляемся заново. Ведущий пересоберёт
        // только те каналы, что не поднялись.
        if (!wasConnected && st?.connected && this.voiceOn && this.voice?.active) {
          this.playerNet?.send({ action: 'VOICE_SIGNAL', signal: { type: 'VOICE_HELLO' } });
        }
      }
    });

    this.playerNet.start();
    this.playerNet.sendHello({
      name: this.profile.name.trim() || 'Зритель',
      bio: this.profile.bio || '',
      avatar: this.profile.avatar,
      color: this.profile.color,
      // Образ уезжает вместе с профилем: иначе остальные видят игрока без одежды.
      look: normalizeLook(this.profile.look),
      isSpectator: this.isSpectator
    });

    this.render();
  }

  _onPlayerReceiveSync(payload) {
    if (payload?.type?.startsWith?.('VOICE_')) {
      // Ведущий пересылает сигналинг между игроками с полем from: без него
      // оффер другого игрока выглядел как оффер ведущего и ломал канал до него.
      this._handleVoicePacket(String(payload.from || 'host'), payload);
      return;
    }
    if (payload?.type === 'CHAT_HOST') {
      if (payload.name) this.hostDisplayName = String(payload.name).slice(0, 24);
      if (payload.avatar) this.hostDisplayAvatar = String(payload.avatar);
      this.render();
      return;
    }
    if (payload?.type === 'HOST_CHAT_ECHO') {
      this._handleHostChatEcho(payload.message);
      return;
    }
    if (payload?.type === 'CHAT_MESSAGE') {
      this._appendChatMessage(payload.message);
      this.render();
      return;
    }
    if (!payload || payload.type !== 'STATE_SYNC') return;

    const prevPhase = this.view?.phase;
    const prevSubstate = this.view?.questionView?.runtime?.substate;
    this.view = payload;
    this._syncLocalTimerFromView();
    this._syncQuestionAudio(this.view);
    this._syncCurseProgress(this.view);

    if (payload.phase !== 'question') {
      this.zoomedImageUrl = null;
    }

    if (payload.lastSound && payload.lastSound.seq !== this.lastPlayedSoundSeq) {
      const lastHeard = Number(this.lastPlayedSoundSeq);
      const queue = Array.isArray(payload.recentSounds) ? payload.recentSounds : [];
      // Все звуки, пришедшие между рассылками (например, открытие вопроса и сразу
      // пакость). При первом подключении или после сброса счётчика — только последний.
      const fresh = Number.isFinite(lastHeard) && lastHeard < payload.lastSound.seq
        ? queue.filter((item) => item && item.seq > lastHeard)
        : [];
      this.lastPlayedSoundSeq = payload.lastSound.seq;
      (fresh.length ? fresh : [payload.lastSound]).forEach((item) => this._playSoundByName(item.name));
    }

    if (payload.eventBanner && payload.eventBanner.ts !== this.lastBannerTs) {
      this.lastBannerTs = payload.eventBanner.ts;
      this._toast(payload.eventBanner.text, payload.eventBanner.tone);
    }

    if (prevPhase !== payload.phase || (prevSubstate === 'revealed' && payload.questionView?.runtime?.substate !== 'revealed')) {
      if (payload.phase !== 'question') this.drafts.answerText = '';
      if (payload.phase !== 'final_question') this.drafts.finalAnswer = '';
    }

    this.render();
    this._syncWrongAnswerVfx(this.view);
    this._syncScoreZeroCharge(this.view);
    this._syncScoreZeroVfx(this.view);
    this._syncScoreStealVfx(this.view);
  }

  _leaveRoom() {
    const wasHost = this.role === 'host';
    this._stopSoloTicker();
    this.soloMode = false;
    sessionStorage.removeItem('si_active_player_session');
    if (wasHost) {
      // Копию комнаты не удаляем: по ссылке-приглашению ведущий сможет вернуться.
      // Помечаем как вышедшую, чтобы главный экран её не предлагал.
      sessionStorage.removeItem('si_host_room_active');
      this._markHostBackupExited();
    }
    clearTimeout(this.hostBackupTimer);
    this.hostBackupTimer = null;
    this.qAudio.pause();
    this.qAudio.src = '';
    this.qAudioKey = null;
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }
    if (this.hostNet) {
      this.hostNet.destroy();
      this.hostNet = null;
    }
    if (this.playerNet) {
      // Добровольный выход: ведущий сам убирает аватар игрока, без кика вручную.
      if (!wasHost) {
        try { this.playerNet.send({ action: 'LEAVE' }); } catch { /* сеть уже недоступна */ }
      }
      this.playerNet.destroy();
      this.playerNet = null;
    }
    this.role = null;
    this.homeView = 'menu';
    this.homeReturnView = 'menu';
    this.hostToken = null;
    this.view = null;
    window.history.replaceState({}, '', window.location.pathname);
    this.render();
  }

  _applyCustomPackObject(packObj) {
    this.customUploadedPack = packObj;
    this.selectedPackMeta = null;
    if (this.engine && this.role === 'host') {
      try {
        this.engine.setPack(packObj);
        this._toast(`Загружен пакет «${packObj.title}»`, 'emerald');
      } catch (err) {
        this._toast('Ошибка формата пака: ' + err.message, 'red');
      }
    } else {
      this.render();
      this._toast(`Пакет «${packObj.title}» выбран! Создайте комнату.`, 'emerald');
    }
  }

  // --- Таймер 60fps и звуки ---

  /** Голос таймера грузим заранее: отсчёт не должен начинаться с тишины. */
  _primeTimerVoice() {
    if (this._timerVoicePrimed) return;
    this._timerVoicePrimed = true;
    sound.primeTimerVoice();
  }

  _syncLocalTimerFromView() {
    if (!this.view?.timer) return;
    // Новый таймер (новый вопрос, чтение, ответ) — это новый отсчёт: сбрасываем
    // звуковую память круга, иначе тревога срабатывает в первую же секунду.
    const nextKey = `${this.view.timer.kind || ''}:${this.view.timer.durationMs || 0}`;
    if (nextKey !== this._dialKey) {
      this._dialKey = nextKey;
      this._dialAudio = { danger: false, stopped: false, warmAt: performance.now() };
      this._dialTick = 0;
    }
    this.timerSync = {
      kind: this.view.timer.kind || '',
      durationMs: this.view.timer.durationMs || 0,
      remainingMs: this.view.timer.remainingMs || 0,
      running: Boolean(this.view.timer.running),
      syncedAt: performance.now()
    };
  }

  _startSmoothTimerLoop() {
    const step = () => {
      const ring = this._dialVfxRing || (this._dialVfxRing = document.getElementById('live-timer-fill'));
      if (!this._dialAudio) this._dialAudio = { danger: false, lastSec: 0, stopped: false };
      // Вид приносит новый отсчёт (новый вопрос, чтение, ответ) — опорную точку
      // нужно переставить, иначе кольцо продолжает считать от прошлого таймера
      // и стартует почти пустым.
      const vt = this.view?.timer;
      if (vt && this.timerSync
        && (vt.kind !== this.timerSync.kind
          || Boolean(vt.running) !== Boolean(this.timerSync.running)
          || (Number(vt.remainingMs) || 0) > (Number(this.timerSync.remainingMs) || 0) + 400)) {
        this._syncLocalTimerFromView();
      }
      const dial = this._dialVfxDial || (this._dialVfxDial = document.getElementById('live-timer-dial'));
      const label = this._dialVfxLabel || (this._dialVfxLabel = document.getElementById('live-timer-sec'));
      const caption = this._dialVfxCaption || (this._dialVfxCaption = document.getElementById('live-timer-caption'));
      // Между вопросами карточка перерисовывается — кэш узлов сбрасываем.
      if (ring && !ring.isConnected) { this._dialVfxRing = this._dialVfxDial = this._dialVfxLabel = this._dialVfxCaption = null; }
      const card = this.root.querySelector('.question-card.giant-question-window');
      const duration = this.timerSync.durationMs;
      let rem = this.timerSync.remainingMs;
      if (this.timerSync.running && duration > 0) {
        rem = Math.max(0, rem - (performance.now() - this.timerSync.syncedAt));
      }
      const ratio = duration > 0 ? Math.max(0, Math.min(1, rem / duration)) : 1;
      const timerActive = Boolean(card && this.view?.phase === 'question' && this.timerSync.running && duration > 0);

      if (ring && duration > 0) {
        // Дуга живёт на окружности радиуса 42: длина полного кольца — это длина
        // видимой части, поэтому время буквально «съедает» линию от правой
        // точки против часовой стрелки и она тает справа налево.
        const circumference = 2 * Math.PI * 42;
        ring.style.strokeDasharray = `${circumference * ratio} ${circumference}`;
        // Первые десять секунд — красная зона: кольцо раскаляется, цифра
        // пульсирует, вокруг кольца вспыхивают искры.
        // Красная зона включается только если она подтвердилась несколькими
        // кадрами подряд: в момент перехода между вопросами остаток на кадр
        // бывает «чужим», и без этой проверки тревога пищит на старте.
        const dangerNow = rem <= 10000 && rem > 0;
        const audioState = this._dialAudio || (this._dialAudio = { danger: false, stopped: false, warmAt: performance.now() });
        audioState.dangerFrames = dangerNow ? (audioState.dangerFrames || 0) + 1 : 0;
        const danger = dangerNow && audioState.dangerFrames >= 4;
        const seconds = Math.max(0, Math.ceil(rem / 1000));
        ring.classList.toggle('urgent', danger);
        dial?.classList.toggle('urgent', danger);
        dial?.classList.toggle('final', rem <= 3000 && rem > 0);
        // Первые полсекунды нового отсчёта кольцо просто «прогревается»: в этот
        // момент синхронизация ещё догоняет и остаток может выглядеть нулевым.
        const warming = !this._dialAudio || performance.now() - (this._dialAudio.warmAt || 0) < 600;
        // Один тик на секунду и только из движка (штатный тик последних секунд),
        // иначе он слышен дважды: и здесь, и из игрового состояния.
        // Тревога — только для настоящих отсчётов (вопрос/ответ), а не для
        // короткого «чтения», которое само по себе длится три секунды.
        const longRun = (this.timerSync.durationMs || 0) >= 8000;
        // Кольцо тихое: никакого тика, райзера и голоса. Хозяин попросил убрать
        // озвучку таймера целиком — журнал последних секунд остаётся визуальным.
        if (!warming && !this.timerSync.running) sound.stopTimerVoice();
        if (!danger) this._dialAudio.danger = false;
        // Звук «время вышло» — только у отсчёта, который закрывает вопрос.
        const closingKind = ['buzzing', 'answering', 'final_think'].includes(this.timerSync.kind);
        if (rem <= 0 && closingKind && !this._dialAudio.stopped) {
          this._dialAudio.stopped = true;
          // Движок пришлёт свой «timeUp», звук круга — только подстраховка.
          // Взрыв/голос в ноль тоже убраны: таймер больше не звучит.

        }
        if (rem > 0) this._dialAudio.stopped = false;
        if (!this.timerSync.running) sound.stopTimerVoice();
        if (danger && this.timerSync.running) {
          // Перезапускаем анимацию искры и «прыжок» цифры на каждой смене.
          const spark = this._dialVfxSpark || (this._dialVfxSpark = document.getElementById('live-timer-spark'));
          if (label && seconds !== this._dialTick) {
            label.textContent = String(seconds);
            label.classList.remove('digit-pop');
            void label.offsetWidth;
            label.classList.add('digit-pop');
            spark?.classList.remove('spark-flash');
            void spark?.offsetWidth;
            spark?.classList.add('spark-flash');
            this._dialTick = seconds;
          }
        } else if (label) {
          if (label.textContent !== String(seconds)) {
            label.textContent = String(seconds);
            if (this.timerSync.running) {
              label.classList.remove('digit-pop');
              void label.offsetWidth;
              label.classList.add('digit-pop');
            }
          }
          this._dialTick = 0;
        }
        if (caption) caption.textContent = this.timerSync.running ? (danger ? 'успей!' : 'осталось') : 'пауза';
      }

      if (card) {
        card.classList.toggle('timer-active', timerActive);
        card.classList.toggle('timer-critical', timerActive && ratio <= 0.25);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Сопоставление видеоклипа и его звуковой дорожки. Большинство видеомемов и
  // клипов «Что было дальше?» существуют только как беззвучные файлы: дорожки
  // в исходниках физически нет. Здесь перечислены те, у которых она есть.
  static VIDEO_AUDIO_TRACKS = {
    'what-next-what-next-cheer-stunt': './packs/media/video/what-next/audio/cheer-stunt.mp3',
    'what-next-what-next-dog-cat-play': './packs/media/video/what-next/audio/dog-cat-play.mp3'
  };

  _videoAudioFor(videoSrc) {
    if (!videoSrc) return '';
    const clean = String(videoSrc).split('?')[0].replace(/\\/g, '/');
    const base = clean.split('/').pop().replace(/\.(webm|mp4|mov|m4v|ogv)$/i, '');
    const key = `what-next-${base.replace(/-answer|-joined/g, '')}`;
    return this.constructor.VIDEO_AUDIO_TRACKS[key] || '';
  }

  // Звук в видеомемах. Клип маленький и локальный, поэтому звучит сразу —
  // если только игрок сам не выключил звук игры.
  get gameMuted() {
    return typeof sound !== 'undefined' && Boolean(sound.muted);
  }

  _renderVideoAudioToggle() {
    return `<button type="button" class="video-audio-toggle" data-video-audio-toggle
      aria-pressed="${this.gameMuted ? 'false' : 'true'}"
      title="${this.gameMuted ? 'Включить звук видео' : 'Выключить звук видео'}">${this.gameMuted ? '🔇' : '🔊'}</button>`;
  }

  _bindVideoAudioToggles() {
    for (const shell of this.root?.querySelectorAll('[data-video-audio]') || []) {
      const video = shell.querySelector('video');
      const toggle = shell.querySelector('[data-video-audio-toggle]');
      if (!video || !toggle || toggle.dataset.bound === '1') continue;
      toggle.dataset.bound = '1';

      // Голосовые дорожки идут отдельным mp3 и повторяют воспроизведение клипа
      // один в один: play/pause/перемотка/громкость. Если дорожки нет, кнопка
      // просто управляет звуком видеофайла.
      const trackSrc = video.dataset.videoAudioTrack || '';
      const track = trackSrc ? new Audio(trackSrc) : null;
      if (track) {
        track.preload = 'auto';
        track.muted = sound.muted;
        video.addEventListener('play', () => { track.currentTime = video.currentTime || 0; track.play().catch(() => {}); });
        video.addEventListener('pause', () => track.pause());
        video.addEventListener('seeking', () => { track.currentTime = video.currentTime || 0; });
        video.addEventListener('ratechange', () => { track.playbackRate = video.playbackRate; });
        video.addEventListener('ended', () => track.pause());
        video.addEventListener('volumechange', () => { track.volume = video.muted ? 0 : video.volume; });
        track.volume = video.muted ? 0 : video.volume;
      }
      const sync = () => {
        const on = !video.muted && video.volume !== 0;
        toggle.textContent = on ? '🔊' : '🔇';
        toggle.setAttribute('aria-pressed', String(on));
        toggle.title = on ? 'Выключить звук видео' : 'Включить звук видео';
      };
      toggle.addEventListener('click', () => {
        const on = video.muted || video.volume === 0;
        video.muted = !on;
        // Громкость поднимаем сами: если браузер приглушил ролик при
        // автозапуске, одного muted=false недостаточно.
        if (on && video.volume < 0.2) video.volume = 1;
        if (track) {
          track.muted = !on;
          if (on) { track.volume = 1; track.currentTime = video.currentTime || 0; track.play().catch(() => {}); }
        }
        if (on) video.play().catch(() => {});
        sync();
      });
      video.addEventListener('volumechange', sync);
      sync();
    }
  }

  _playSoundByName(name) {
    if (typeof name === 'string' && name.startsWith('modifier:')) {
      sound.playModifierSound(name.slice('modifier:'.length));
      return;
    }
    const map = {
      cellOpen: () => sound.playCellOpen(),
      categoryShot: () => sound.playTargetShot(),
      buzzReady: () => sound.playBuzzReady(),
      buzz: () => sound.playBuzz(),
      falseStart: () => sound.playFalseStart(),
      correct: () => sound.playCorrect(),
      wrong: () => sound.playWrong(),
      cat: () => sound.playCat(),
      auction: () => sound.playAuction(),
      nothingPersonal: () => sound.playNothingPersonal(),
      zeroedOut: () => sound.playZeroedOut(),
      zeroCharge: () => sound.playZeroCharge(),
      sabotage: () => sound.playSabotage(),
      effectApplied: () => sound.playEffectApplied(),
      steal: () => sound.playSteal(),
      strikeTheme: () => sound.playStrikeTheme(),
      hint: () => sound.playHint(),
      // VFX-режим: разряд. Голосовой режим оставляет только голос, без щелчков.
      tick: () => {},
      // Голос «время вышло» уже звучит из кольца — второй сигнал только мешает.
      timeUp: () => sound.playDialStop(),
      roundStart: () => sound.playRoundStart(),
      victory: () => sound.playVictory()
    };
    if (map[name]) map[name]();
  }

  _primeTimerVoiceOnFirstGesture() {
    const run = () => this._primeTimerVoice();
    document.addEventListener('pointerdown', run, { once: true, passive: true });
    document.addEventListener('keydown', run, { once: true });
    this._primeTimerVoice();
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.zoomedImageUrl) {
        this.zoomedImageUrl = null;
        this.render();
        return;
      }

      const active = document.activeElement;
      const tag = active?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable;

      if (this.role === 'player' && !this.isSpectator && this.view) {
        // Горячие клавиши игрока: Пробел/Enter — жать кнопку ответа,
        // Esc в поле ввода — вернуться к кнопке, Enter в поле — отправить.
        const sub = this.view.questionView?.runtime?.substate;
        const answering = this.view.phase === 'question' && (sub === 'answering' || sub === 'special_answering');
        const isMyAnswerInput = active?.id === 'inp-player-answer' || active?.id === 'inp-final-answer';
        if (e.key === 'Escape' && isMyAnswerInput) {
          e.preventDefault();
          active.blur();
          return;
        }
        const canTypeNow = answering || sub === 'final_answer';
        if (canTypeNow && (e.key === 'Enter' || e.code === 'NumpadEnter') && !isMyAnswerInput && !inField) {
          e.preventDefault();
          this._focusPlayerAnswerInput();
          return;
        }
        if (inField) return;
        if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter' || e.code === 'NumpadEnter') {
          if (this.view.phase === 'question' && (sub === 'buzzing' || sub === 'reading' || sub === 'answering')) {
            e.preventDefault();
            this._handlePlayerBuzzAttempt();
            return;
          }
        }
      }

      if (inField) return;
      if (!this.view) return;

      if (this.role === 'host' && this.engine) {
        const sub = this.view.questionView?.runtime?.substate;
        if (e.code === 'Space') {
          if (this.view.phase === 'question' && sub === 'reading') {
            e.preventDefault();
            this.engine.unlockBuzzing();
          } else if (this.view.phase === 'question' && sub === 'revealed') {
            e.preventDefault();
            this.engine.returnToBoard();
          }
        } else if ((e.key === '1' || e.key.toLowerCase() === 'y') && (sub === 'answering' || sub === 'special_answering')) {
          e.preventDefault();
          this.engine.judgeCurrentAnswer(true);
        } else if ((e.key === '2' || e.key.toLowerCase() === 'n') && (sub === 'answering' || sub === 'special_answering')) {
          e.preventDefault();
          this.engine.judgeCurrentAnswer(false);
        } else if ((e.key.toLowerCase() === 'h' || e.key.toLowerCase() === 'р') && (this.view.phase === 'question' || this.view.phase === 'final_question')) {
          e.preventDefault();
          this.engine.revealPublicHint();
        } else if (e.key.toLowerCase() === 'p' && this.view.timer?.kind) {
          e.preventDefault();
          this.engine.togglePauseTimer();
        }
      }
    });
  }

  _toast(text, tone = 'gold') {
    let box = document.getElementById('toast-container');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toast-container';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `toast-item tone-${tone}`;
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 350);
    }, 3800);
  }

  _getInviteUrl(roomCode) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('room', roomCode);
    return url.toString();
  }

  async _copyInviteLink() {
    if (!this.view?.roomCode) return;
    const link = this._getInviteUrl(this.view.roomCode);
    try {
      await navigator.clipboard.writeText(link);
      this._toast('🔗 Ссылка на комнату скопирована! Кидайте друзьям', 'emerald');
    } catch (_) {
      prompt('Скопируйте ссылку для друзей:', link);
    }
  }

  _openTestPlayerTab() {
    if (!this.view?.roomCode) return;
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('room', this.view.roomCode);
    url.searchParams.set('fresh', String(Date.now()).slice(-4));
    window.open(url.toString(), '_blank');
  }

  _updateNetBadgeOnly() {
    const badge = document.getElementById('net-status-pill');
    if (!badge) return;
    if (this.role === 'host') {
      const online = this.netStatus.mode === 'online';
      badge.className = `net-pill ${online ? 'ok' : 'warn'}`;
      badge.textContent = online ? '● Онлайн · сервер' : `● ${this.netStatus.text || 'Подключаем сервер…'}`;
    } else if (this.role === 'player') {
      badge.className = `net-pill ${this.netStatus.connected ? 'ok' : 'warn'}`;
      badge.textContent = this.netStatus.connected ? '● В комнате' : `● ${this.netStatus.text || 'Подключение…'}`;
    }
  }

  // =========================================================================
  // РЕНДЕРИНГ ИНТЕРФЕЙСА
  // =========================================================================

  // Хаос вечеринки: все окна летают по экрану, поверх — туман. Позиции зависят от индекса окна
  // и глобального времени, поэтому частая перерисовка не сбрасывает движение.
  _applyPartyFlight() {
    const on = document.body.classList.contains('party-chaos-active');
    let fog = document.getElementById('party-fog');
    if (!on) {
      fog?.remove();
      sound.stopPartyClip();
      sound.resetPartyBeat();
      document.body.style.removeProperty('--tdelay');
      document.body.style.removeProperty('--tdur');
      return;
    }
    // Музыка вечеринки играет у всех, кто видит вечеринку: и у игроков, и у
    // переподключившихся посреди вопроса, — даже если сигнал звука не дошёл.
    sound.ensurePartyClip();
    if (!fog) {
      fog = document.createElement('div');
      fog.id = 'party-fog';
      fog.setAttribute('aria-hidden', 'true');
      document.body.appendChild(fog);
    }
    const sel = '.studio-topbar, .player-podium, .question-card, .studio-audio-card, .buzzer-zone, .actions-row, .event-panel, .voice-bar, .dock-extras, .room-chat';
    // Окна верхнего уровня; кнопки подсказок летают отдельно, даже внутри карточки вопроса.
    const nodes = [...this.root.querySelectorAll(sel)].filter((el) => !el.parentElement?.closest(sel));
    nodes.push(...this.root.querySelectorAll('.btn-lifeline'));
    // Всё движение привязано к сетке долей песни (0.375 с): поворотные точки окон и смена света — на долях.
    const beat = sound.partyBeat();
    const BEAT = beat.beatMs / 1000;
    const GLOW = 4 * BEAT;   // половина цикла свечения (alternate) — 4 доли
    const TILT = 28 * BEAT;  // половина цикла наклона сцены — 28 долей
    const mod = (a, b) => ((a % b) + b) % b;
    const beatS = beat.ms / 1000;
    nodes.forEach((el, i) => {
      const rnd = (k) => {
        const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
        return x - Math.floor(x);
      };
      // Полный цикл — 6, 9, 12 или 15 долей (2.25–5.6 с); треть цикла тоже на доле.
      const dur = (6 + Math.floor(rnd(0) * 4) * 3) * BEAT;
      el.classList.add('party-flight');
      el.style.setProperty('--fd', `${dur.toFixed(2)}s`);
      el.style.setProperty('--fdelay', `-${mod(beatS, dur).toFixed(3)}s`);
      el.style.setProperty('--kbeat', `${BEAT.toFixed(3)}s`);
      el.style.setProperty('--gdur', `${GLOW.toFixed(3)}s`);
      el.style.setProperty('--gdelay', `-${mod(beatS, 2 * GLOW).toFixed(3)}s`);
      el.style.setProperty('--kdelay', `-${mod(beatS, BEAT).toFixed(3)}s`);
      for (let k = 0; k < 3; k += 1) {
        el.style.setProperty(`--fx${k}`, `${((rnd(1 + k * 2) - 0.5) * 18).toFixed(2)}vw`);
        el.style.setProperty(`--fy${k}`, `${((rnd(2 + k * 2) - 0.5) * 14).toFixed(2)}vh`);
        el.style.setProperty(`--fr${k}`, `${((rnd(9 + k) - 0.5) * 16).toFixed(2)}deg`);
      }
    });
    document.body.style.setProperty('--tdur', `${TILT.toFixed(3)}s`);
    document.body.style.setProperty('--tdelay', `-${mod(beatS, 2 * TILT).toFixed(3)}s`);
  }

  render() {
    // Карточка вопроса перерисовывается целиком — кэш узлов кольца устаревает.
    this._dialVfxRing = this._dialVfxDial = this._dialVfxLabel = this._dialVfxCaption = this._dialVfxSpark = null;
    const activeEl = document.activeElement;
    const activeDataKey = activeEl?.dataset?.keepFocus || null;
    const activeValue = activeDataKey && 'value' in (activeEl || {}) ? activeEl.value : null;
    const selStart = activeDataKey && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
    const selEnd = activeDataKey && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

    if (!this.role) {
      this.root.innerHTML = this._renderHomeScreen();
      this._bindHomeEvents();
    } else {
      this._resetChatForNewGame(this.view);
      this.root.innerHTML = this._renderRoomShell();
      if (this._isLobbyProfileVisible()) this.root.insertAdjacentHTML('beforeend', `<div class="lobby-profile-overlay">${this._renderProfileEditorPanel(true)}</div>`);
      this._bindRoomEvents();
    }
    // Хаос вечеринки (фон, покачивание вопроса, прыгающая кнопка) живёт только пока открыт её вопрос.
    document.body.classList.toggle('party-chaos-active', !!this.role && !!this.view?.questionView?.runtime?.effects?.party);
    this._applyPartyFlight();

    // Переход между экранами: только при смене экрана или фазы игры, а не на каждой перерисовке.
    const screenKey = !this.role ? `home:${this.homeView || 'menu'}` : `room:${this.role}:${this.view?.phase || '-'}`;
    const screenChanged = this._lastScreenKey !== undefined && this._lastScreenKey !== screenKey;
    this._lastScreenKey = screenKey;
    if (screenChanged) this._playScreenTransition();

    this._animateScoreValues();
    this._syncPlayerAvatarStages();
    fitPodiumFrameRunners(this.root);
    if (!this._podiumRunnerResizeBound) {
      this._podiumRunnerResizeBound = true;
      window.addEventListener('resize', () => fitPodiumFrameRunners(this.root));
    }
    this._syncMudOverlay();
    this._bindVideoAudioToggles();
    this._updateSiteOnlineBadge();

    // На компьютере в свой ход сразу ставим курсор в поле ответа:
    // игрок жмёт Пробел, печатает и отправляет по Enter.
    this._autoFocusAnswerField(activeDataKey);

    if (activeDataKey) {
      const restored = this.root.querySelector(`[data-keep-focus="${activeDataKey}"]`);
      if (restored) {
        if (activeValue !== null && 'value' in restored) restored.value = activeValue;
        restored.focus();
        if (selStart !== null && typeof restored.setSelectionRange === 'function') {
          try { restored.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
      }
    }
  }

  _playScreenTransition() {
    const target = this.role ? this.root?.querySelector('.studio-stage') : this.root?.firstElementChild;
    if (!target) return;
    clearTimeout(this._screenFxTimer);
    target.classList.remove('fx-screen-in');
    void target.offsetWidth;
    target.classList.add('fx-screen-in');
    this._screenFxTimer = setTimeout(() => target.classList.remove('fx-screen-in'), 800);
  }

  _syncMudOverlay() {
    const overlay = this.root?.querySelector('.mud-vfx-overlay');
    if (this.mudTransitionTimer) clearTimeout(this.mudTransitionTimer);
    this.mudTransitionTimer = null;
    if (!overlay) {
      this.mudOverlayKey = null;
      this.mudWipeSnapshot = null;
      this.mudCompletionSentKey = null;
      this.mudTransitionStartedAt = 0;
      if (this.mudResizeHandler) window.removeEventListener('resize', this.mudResizeHandler);
      this.mudResizeHandler = null;
      return;
    }

    const key = overlay.dataset.mudKey;
    if (key !== this.mudOverlayKey) {
      this.mudOverlayKey = key;
      this.mudWipeSnapshot = null;
      this.mudCompletionSentKey = null;
      this.mudTransitionStartedAt = Date.now();
    }
    const done = Number(overlay.dataset.wipesDone) || 0;
    const intro = overlay.querySelector('.mud-vfx-transition');
    const canvas = overlay.querySelector('.mud-vfx-canvas');
    const hold = overlay.querySelector('.mud-vfx-hold-source');
    const updateProgress = (percent) => {
      const value = Math.max(0, Math.min(100, Math.round(percent)));
      const label = overlay.querySelector('.mud-progress-percent');
      const bar = overlay.querySelector('.mud-progress-track');
      if (label) label.textContent = `${value}%`;
      if (bar) {
        bar.setAttribute('aria-valuenow', String(value));
        const fill = bar.querySelector('i');
        if (fill) fill.style.width = `${value}%`;
      }
    };
    const measureProgress = () => {
      const sample = document.createElement('canvas');
      sample.width = 64;
      sample.height = 64;
      const sampleCtx = sample.getContext('2d', { willReadFrequently: true });
      sampleCtx.drawImage(canvas, 0, 0, 64, 64);
      const pixels = sampleCtx.getImageData(0, 0, 64, 64).data;
      let cleared = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 24) cleared++;
      return Math.round((cleared / 4096) * 100);
    };
    const remaining = Math.max(0, 2300 - (Date.now() - this.mudTransitionStartedAt));
    if (remaining > 0) {
      intro.hidden = false;
      canvas.hidden = true;
      this.mudTransitionTimer = setTimeout(() => {
        this.mudTransitionTimer = null;
        if (this.mudOverlayKey === key) this.render();
      }, remaining + 20);
      return;
    }

    intro.hidden = true;
    canvas.hidden = false;
    canvas.style.pointerEvents = 'none';
    const drawHold = () => {
      if (!hold.complete || !hold.naturalWidth) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.max(1, window.innerWidth);
      const height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scale = Math.max(width / hold.naturalWidth, height / hold.naturalHeight);
      const drawWidth = hold.naturalWidth * scale;
      const drawHeight = hold.naturalHeight * scale;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(hold, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
      canvas.style.pointerEvents = this.mudCompletionSentKey === key ? 'none' : 'auto';
      updateProgress(0);
      const snapshot = this.mudWipeSnapshot;
      if (snapshot?.key === key && snapshot.done === done && snapshot.dataUrl) {
        const savedCanvas = new Image();
        canvas.style.pointerEvents = 'none';
        savedCanvas.onload = () => {
          if (!canvas.isConnected || this.mudOverlayKey !== key) return;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(savedCanvas, 0, 0, width, height);
          updateProgress(measureProgress());
          if (this.mudCompletionSentKey !== key) canvas.style.pointerEvents = 'auto';
        };
        savedCanvas.onerror = () => {
          if (this.mudCompletionSentKey !== key) canvas.style.pointerEvents = 'auto';
        };
        savedCanvas.src = snapshot.dataUrl;
      } else if (snapshot && (snapshot.key !== key || snapshot.done !== done)) {
        this.mudWipeSnapshot = null;
      }
    };
    if (hold.complete) drawHold();
    else hold.addEventListener('load', drawHold, { once: true });
    if (this.mudResizeHandler) window.removeEventListener('resize', this.mudResizeHandler);
    this.mudResizeHandler = () => {
      try { this.mudWipeSnapshot = { key, done, dataUrl: canvas.toDataURL('image/png') }; } catch (_) {}
      drawHold();
    };
    window.addEventListener('resize', this.mudResizeHandler, { passive: true });

    if (canvas.dataset.wipeBound === 'true') return;
    canvas.dataset.wipeBound = 'true';
    const ctx = canvas.getContext('2d');
    let lastPoint = null;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      lastPoint = { x: event.clientX, y: event.clientY };
      try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = Math.max(54, Math.min(window.innerWidth, window.innerHeight) * 0.14);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(lastPoint.x + 0.1, lastPoint.y + 0.1);
      ctx.stroke();
      event.preventDefault();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!lastPoint) return;
      const next = { x: event.clientX, y: event.clientY };
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      lastPoint = next;
      event.preventDefault();
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!lastPoint) return;
      lastPoint = null;
      try { canvas.releasePointerCapture(event.pointerId); } catch (_) {}
      const percent = measureProgress();
      updateProgress(percent);
      try { this.mudWipeSnapshot = { key, done, dataUrl: canvas.toDataURL('image/png') }; } catch (_) {}
      sound.init();
      sound.playWipeSqueak();
      if (percent >= 80 && this.mudCompletionSentKey !== key) {
        this.mudCompletionSentKey = key;
        canvas.style.pointerEvents = 'none';
        this._act('WIPE_MUD_SCREEN', { erasedPercent: percent });
      }
      event.preventDefault();
    });
    canvas.addEventListener('pointercancel', () => { lastPoint = null; });
  }

  _syncPlayerAvatarStages() {
    // Синхронизируем все контейнеры сцен: в лобби подиумы стоят раньше оверлея редактора,
    // и предпросмотр образа без этого не получал картинку.
    const rows = [...this.root.querySelectorAll('.podiums-row, [data-avatar-stages-container]')];
    if (!rows.length) {
      this.avatarStageManager?.sync(null);
      return;
    }
    if (!this.avatarStageManagerPromise) {
      // Сначала готовые образы (лис нарисован целиком), и только для зверей без
      // образов грузится тяжёлая 3D-сцена.
      this.avatarStageManagerPromise = import('./standing-looks.js?v=leader-firelight-2')
        .then(({ StandingLookManager }) => {
          this.avatarStageManager = new StandingLookManager();
          return this.avatarStageManager;
        })
        .catch((error) => {
          console.warn('Не удалось загрузить готовые образы:', error);
          return null;
        });
    }
    this.avatarStageManagerPromise.then((manager) => {
      if (!manager) return;
      // Менеджер мог дочитаться между кадрами: отдаём ему контейнер ещё раз,
      // иначе только что переключённая вещь не попадёт в подбор образа.
      if (typeof manager.sync === 'function') {
        const liveRows = [...this.root.querySelectorAll('.podiums-row, [data-avatar-stages-container]')];
        liveRows.forEach((liveRow) => manager.sync(liveRow));
      }
    });
  }

  _animateScoreValues() {
    const nodes = this.root.querySelectorAll('[data-score-player]');
    nodes.forEach((node) => {
      const playerId = node.dataset.scorePlayer;
      const target = Number(node.dataset.scoreValue) || 0;
      const previous = this.scoreValues.get(playerId);
      this.scoreValues.set(playerId, target);
      if (previous === undefined || previous === target) return;

      const direction = target > previous ? 'score-up' : 'score-down';
      node.classList.remove('score-up', 'score-down');
      void node.offsetWidth;
      node.classList.add(direction);

      const startedAt = performance.now();
      const duration = 560;
      const animate = (now) => {
        if (!node.isConnected) return;
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const value = Math.round(previous + (target - previous) * eased);
        node.textContent = formatScore(value);
        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          node.textContent = formatScore(target);
          setTimeout(() => node.classList.remove('score-up', 'score-down'), 260);
        }
      };
      requestAnimationFrame(animate);
    });
  }

  _renderProfileEditorPanel(lobbyMode = false) {
    const selectedAvatar = this.profile.avatar;
    const safeColor = /^#[0-9a-f]{6}$/i.test(this.profile.color || '') ? this.profile.color : '#f5c451';
    const profilePreview = `
      <div class="profile-preview-frame profile-preview-3d-frame" style="--profile-accent:${safeColor}">
        <div class="profile-preview-stage-shell" data-avatar-stages-container>
          <div class="podium-avatar-stage profile-avatar-stage" data-avatar-stage data-player-id="profile-preview"
            data-avatar="${escapeHtml(selectedAvatar)}" data-color="${safeColor}" data-look="${escapeHtml(JSON.stringify(normalizeLook(this.profile.look)))}" data-score="0" data-answering="false" data-rotatable="true">
            <div class="podium-stage-glow" aria-hidden="true"></div>
            ${avatarMarkup(selectedAvatar, 'avatar-3d-fallback')}
          </div>
        </div>
      </div>
    `;
    let content = '';
      const speciesNow = this._speciesOfAvatar(selectedAvatar);
      const colorControl = `<div class="profile-color-control"><div><span class="field-label">Цвет рамки</span><div class="profile-color-swatches">${COLORS.map((color) => `<button type="button" class="profile-color-swatch ${safeColor.toLowerCase() === color.toLowerCase() ? 'selected' : ''}" data-profile-color="${color}" style="--swatch-color:${color}" aria-label="Цвет ${color}" title="${color}"></button>`).join('')}</div></div>
                <label class="custom-color-label">Свой цвет<input type="color" id="inp-profile-color" value="${safeColor}" aria-label="Выбрать свой цвет рамки"></label></div>`;
      content = `
        <section class="home-flow-panel glass-panel profile-settings-panel${lobbyMode ? ' lobby-profile-panel' : ''}">
          ${lobbyMode ? '<button class="btn btn-ghost btn-sm home-back-button" id="btn-lobby-profile-close">✕ Закрыть</button>' : '<button class="btn btn-ghost btn-sm home-back-button" id="btn-profile-back">' + (this.profileEditorReturnView && this.profileEditorReturnView !== 'menu' ? '← Назад' : '← На главную') + '</button>'}
          <div class="panel-tag">🎭 РЕДАКТОР ПЕРСОНАЖА</div><h2>Выбери героя и его образ</h2>
          <div class="cp-layout">
            <nav class="cp-rail" aria-label="Персонажи">
              ${AVATARS.map((av) => { const character = this._getProfileDraft(av); return `<button type="button" class="cp-rail-btn ${selectedAvatar === av ? 'selected' : ''}" data-pick-avatar="${escapeHtml(av)}" aria-label="${escapeHtml(character.name)}" title="${escapeHtml(character.name)}">${avatarMarkup(av, 'cp-rail-image')}</button>`; }).join('')}
            </nav>
            <aside class="cp-history">
              <div class="cp-history-head">
                <span class="field-label">История персонажа</span>
                <strong id="profile-character-preview-name">${escapeHtml(this.profile.name)}</strong>
              </div>
              <label class="profile-name-field"><span>Имя</span><input type="text" maxlength="22" id="inp-profile-name" data-keep-focus="profileName" placeholder="Имя вашего героя" value="${escapeHtml(this.profile.name)}"></label>
              <label class="profile-name-field"><span>Биография</span><textarea rows="7" maxlength="320" id="inp-profile-bio" data-keep-focus="profileBio" placeholder="Кто этот персонаж? Чем он известен?">${escapeHtml(this.profile.bio || '')}</textarea></label>
              ${colorControl}
              ${lobbyMode ? '<div class="profile-editor-actions"><button class="btn btn-ghost" id="btn-lobby-profile-cancel">Отмена</button><button class="btn btn-gold" id="btn-lobby-profile-done">✅ Готово</button></div>' : '<div class="profile-editor-actions"><button class="btn btn-ghost" id="btn-profile-cancel">Отмена</button><button class="btn btn-gold" id="btn-profile-save">💾 Сохранить</button></div>'}
            </aside>
            <section class="cp-stage-col">
              <div class="cp-preview">${profilePreview}</div>
              <div class="cp-conveyor" data-species="${escapeHtml(speciesNow)}">
                <button type="button" class="cp-arrow" id="cp-prev" aria-label="Предыдущий образ">‹</button>
                <div class="cp-viewport" id="cp-viewport" tabindex="0" aria-label="Конвейер образов: стрелки влево и вправо">
                  <div class="cp-track" id="cp-track"></div>
                </div>
                <button type="button" class="cp-arrow" id="cp-next" aria-label="Следующий образ">›</button>
              </div>
              <div class="cp-caption" id="cp-caption">Загружаем образы…</div>
            </section>
          </div>
        </section>
      `;
    return content;
  }

  _bindProfileEditorInputs() {
    const profileName = document.getElementById('inp-profile-name');
    profileName?.addEventListener('input', () => {
      this.profile.name = profileName.value;
      this._updateActiveCharacterDraft();
      const previewName = document.getElementById('profile-character-preview-name');
      if (previewName) previewName.textContent = this.profile.name;
      document.querySelectorAll('[data-pick-avatar]').forEach((button) => {
        if (button.dataset.pickAvatar === this.profile.avatar) {
          const label = button.querySelector('.avatar-character-name');
          if (label) label.textContent = this.profile.name;
        }
      });
    });
    const profileBio = document.getElementById('inp-profile-bio');
    profileBio?.addEventListener('input', () => {
      this.profile.bio = profileBio.value;
      this._updateActiveCharacterDraft();
      const previewBio = document.getElementById('profile-character-preview-bio');
      if (previewBio) previewBio.textContent = this.profile.bio;
    });
    document.querySelectorAll('[data-pick-avatar]').forEach((button) => {
      button.addEventListener('click', () => {
        this._updateActiveCharacterDraft();
        this.profile.avatar = button.dataset.pickAvatar;
        const character = this._getProfileDraft(this.profile.avatar);
        this.profile.name = character.name;
        this.profile.bio = character.bio;
        this.profile.look = normalizeLook(character.look);
        this.render();
      });
    });
    this._initConveyor();
    document.getElementById('cp-prev')?.addEventListener('click', () => this._conveyorStep(-1));
    document.getElementById('cp-next')?.addEventListener('click', () => this._conveyorStep(1));
    document.getElementById('cp-viewport')?.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); this._conveyorStep(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); this._conveyorStep(1); }
    });
    const applyProfileColor = (color) => {
      if (!/^#[0-9a-f]{6}$/i.test(color || '')) return;
      this.profile.color = color;
      document.querySelectorAll('.profile-preview-frame').forEach((node) => node.style.setProperty('--profile-accent', color));
      document.querySelectorAll('[data-player-id="profile-preview"]').forEach((node) => { node.dataset.color = color; });
      if (document.querySelector('[data-player-id="profile-preview"]')) this._syncPlayerAvatarStages();
      const picker = document.getElementById('inp-profile-color');
      if (picker) picker.value = color;
      document.querySelectorAll('[data-profile-color]').forEach((node) => node.classList.toggle('selected', node.dataset.profileColor.toLowerCase() === color.toLowerCase()));
    };
    document.getElementById('inp-profile-color')?.addEventListener('input', (event) => applyProfileColor(event.target.value));
    document.querySelectorAll('[data-profile-color]').forEach((button) => button.addEventListener('click', () => applyProfileColor(button.dataset.profileColor)));

  }

  _isLobbyProfileVisible() {
    return Boolean(this.lobbyProfileOpen && this.role);
  }

  _openLobbyProfile() {
    this.lobbyProfileSnapshot = { ...this.profile };
    this.profileEditingDrafts = JSON.parse(JSON.stringify(this.characterProfiles));
    this.lobbyProfileOpen = true;
    this.render();
  }

  _bindLobbyProfilePanel() {
    this._bindProfileEditorInputs();
    document.getElementById('btn-lobby-profile-close')?.addEventListener('click', () => this._closeLobbyProfile(false));
    document.getElementById('btn-lobby-profile-cancel')?.addEventListener('click', () => this._closeLobbyProfile(false));
    document.getElementById('btn-lobby-profile-done')?.addEventListener('click', () => {
      if (!this.profile.name.trim()) {
        document.getElementById('inp-profile-name')?.focus();
        this._toast('У персонажа должно быть имя.', 'red');
        return;
      }
      this._closeLobbyProfile(true);
    });
  }

  // Сохранение в лобби не выводит из комнаты: скин уходит ведущему и остальным.
  _closeLobbyProfile(saveChanges) {
    if (saveChanges) {
      this._updateActiveCharacterDraft();
      this.characterProfiles = { ...this.characterProfiles, ...this.profileEditingDrafts };
      localStorage.setItem('si_character_profiles', JSON.stringify(this.characterProfiles));
      localStorage.setItem('si_player_name', this.profile.name.trim());
      localStorage.setItem('si_player_avatar', this.profile.avatar);
      localStorage.setItem('si_player_color', this.profile.color);
      localStorage.setItem('si_player_bio', this.profile.bio || '');
      localStorage.setItem('si_player_look', JSON.stringify(normalizeLook(this.profile.look)));
    } else if (this.lobbyProfileSnapshot) {
      this.profile = { ...this.lobbyProfileSnapshot };
    }
    this.lobbyProfileSnapshot = null;
    this.profileEditingDrafts = null;
    this.lobbyProfileOpen = false;
    if (saveChanges) this._pushLobbyProfile();
    this.render();
  }

  _pushLobbyProfile() {
    const p = this.profile;
    if (this.role === 'player' && this.playerNet) {
      this.playerNet.sendHello({
        name: p.name.trim() || 'Зритель',
        bio: p.bio || '',
        avatar: p.avatar,
        color: p.color,
        look: normalizeLook(p.look),
        isSpectator: this.isSpectator
      });
    } else if (this.role === 'host') {
      this._broadcastHostName();
    }
  }

  _openProfileEditor(fromView = 'menu') {
    // Редактор возвращает туда же, откуда открыт: создание комнаты не сбрасывается.
    this.profileEditorReturnView = fromView === 'settings' ? 'menu' : fromView;
    this.homeReturnView = 'menu';
    this.profileEditorOrigin = { ...this.profile };
    this.profileEditingDrafts = JSON.parse(JSON.stringify(this.characterProfiles));
    this.homeView = 'settings';
    this.render();
  }

  _speciesOfAvatar(avatar) {
    return String(avatar || '').match(/animal-([a-z]+)\./i)?.[1] || '';
  }

  _getProfileDraft(avatar) {
    return this.profileEditingDrafts?.[avatar] || this.characterProfiles[avatar] || CHARACTER_PROFILES[avatar] || { name: 'Игрок', bio: '' };
  }

  _updateActiveCharacterDraft() {
    if (!this.profileEditingDrafts) return;
    this.profileEditingDrafts[this.profile.avatar] = {
      name: String(this.profile.name || '').slice(0, 22),
      bio: String(this.profile.bio || '').slice(0, 320),
      look: normalizeLook(this.profile.look)
    };
  }

  _returnFromProfileEditor(saveChanges) {
    const origin = this.profileEditorReturnView || 'menu';
    this.profileEditorReturnView = null;
    if (saveChanges) {
      this._updateActiveCharacterDraft();
      this.characterProfiles = { ...this.characterProfiles, ...this.profileEditingDrafts };
      localStorage.setItem('si_character_profiles', JSON.stringify(this.characterProfiles));
      localStorage.setItem('si_player_name', this.profile.name.trim());
      localStorage.setItem('si_player_avatar', this.profile.avatar);
      localStorage.setItem('si_player_color', this.profile.color);
      localStorage.setItem('si_player_bio', this.profile.bio || '');
      localStorage.setItem('si_player_look', JSON.stringify(normalizeLook(this.profile.look)));
      this.profileEditorOrigin = null;
      this.profileEditingDrafts = null;
    } else {
      if (this.profileEditorOrigin) this.profile = { ...this.profileEditorOrigin };
      this.profileEditorOrigin = null;
      this.profileEditingDrafts = null;
    }
    this.homeView = origin;
    this.homeReturnView = 'menu';
    this.render();
  }

  // --- 1. Главный экран ---

  _renderHomeScreen() {
    const view = this.homeView || 'menu';
    const safeColor = /^#[0-9a-f]{6}$/i.test(this.profile.color || '') ? this.profile.color : '#f5c451';
    const selectedAvatar = this.profile.avatar;
    const profilePreview = `
      <div class="profile-preview-frame profile-preview-3d-frame" style="--profile-accent:${safeColor}">
        <div class="profile-preview-stage-shell" data-avatar-stages-container>
          <div class="podium-avatar-stage profile-avatar-stage" data-avatar-stage data-player-id="profile-preview"
            data-avatar="${escapeHtml(selectedAvatar)}" data-color="${safeColor}" data-look="${escapeHtml(JSON.stringify(normalizeLook(this.profile.look)))}" data-score="0" data-answering="false" data-rotatable="true">
            <div class="podium-stage-glow" aria-hidden="true"></div>
            ${avatarMarkup(selectedAvatar, 'avatar-3d-fallback')}
          </div>
        </div>
      </div>
    `;
    const topbar = `
      <header class="home-topbar">
        <div class="brand-logo">
          <div><h1>Broken Brain</h1>
            <p class="subtitle">Викторина, где здравый смысл — необязательный участник</p></div>
        </div>
        <div class="topbar-actions">
          <span class="site-online-pill" data-site-online aria-live="polite" title="Счётчик активных посетителей">Онлайн: —</span>
          <button class="btn btn-ghost btn-sm btn-with-icon" id="btn-open-profile"><span class="ui-icon">${UI_ICONS.gear}</span>Настройки</button>
          <button class="btn-icon home-sound-toggle" id="btn-mute-home" title="Звук" aria-label="${sound.muted ? 'Включить звук' : 'Выключить звук'}">${sound.muted ? UI_ICONS.soundOff : UI_ICONS.soundOn}</button>
        </div>
      </header>
    `;
    let content = '';

    const recovery = this._getHostRecoveryBackup();
    if (view === 'menu') {
      content = `
        ${recovery && !recovery.exited ? this._renderHostRecoveryCallout(recovery) : ''}
        <section class="game-menu-hero glass-panel">
          <div class="game-menu-copy">
            <div class="panel-tag hero-chip"><span class="ui-icon">${UI_ICONS.sparkle}</span>ВЫБЕРИ СВОЮ РОЛЬ</div>
            <h2>Собирай друзей.<br><span>Разрушай логику.</span></h2>
            <p class="panel-desc">Один ведёт игру, остальные спорят, жмут на кнопку и доказывают, что «так тоже можно».</p>
            ${this.drafts.joinCode ? `<button type="button" class="invite-banner invite-banner-action" id="btn-invite-join" title="Войти в комнату ${escapeHtml(this.drafts.joinCode)}">Вас позвали в комнату <strong>${escapeHtml(this.drafts.joinCode)}</strong> · Войти →</button>` : ''}
            <div class="menu-cta-row">
              <button class="btn btn-gold btn-lg menu-play-button" id="btn-menu-play"><span class="ui-icon play-icon">${UI_ICONS.play}</span><span>Играть</span><span class="ui-icon arrow-icon">${UI_ICONS.arrow}</span></button>
              <button class="btn btn-ghost menu-builder-link" id="btn-open-builder"><span class="ui-icon dice-icon">${UI_ICONS.dice}</span><span>Собрать свой пак вопросов</span></button>
            </div>
          </div>
          <div class="game-menu-side">
            <div class="game-menu-art" aria-hidden="true">
              <img loading="eager" fetchpriority="high" decoding="async" src="./packs/media/avatars/host-looks/host-fox.webp" alt="Ведущий-лис с микрофоном">
              <div class="game-menu-art-badge"><strong>КОМАНДА ХАОСА</strong><span class="art-badge-row"><span><i class="ui-icon">${UI_ICONS.user}</i>15 подтем</span><span><i class="ui-icon">${UI_ICONS.bolt}</i>Лимит задаёт ведущий</span></span></div>
            </div>
            <div class="menu-feature-list">
              <span><i class="ui-icon feat-bolt">${UI_ICONS.bolt}</i>15 подтем: лимит задаёт ведущий перед конвейером</span><span><i class="ui-icon feat-dice">${UI_ICONS.dice}</i>Боезапас раздаётся на каждый раунд</span><span><i class="ui-icon feat-crown">${UI_ICONS.crown}</i>Друзья играют со своих устройств</span>
            </div>
          </div>
        </section>
        <footer class="home-footer"><div class="rules-pills"><span><i class="ui-icon">${UI_ICONS.star}</i>Ведущий создаёт комнату</span><span><i class="ui-icon">${UI_ICONS.users}</i>Игроки заходят по ссылке или коду</span><span><i class="ui-icon">${UI_ICONS.chart}</i>Имя, биография и аватар героя</span></div></footer>
      `;
    } else if (view === 'role') {
      content = `
        <section class="home-flow-panel glass-panel">
          <button class="btn btn-ghost btn-sm home-back-button" data-home-view="menu">← В меню</button>
          <div class="panel-tag">🎮 НОВАЯ ПАРТИЯ</div><h2>Как будем играть?</h2>
          <p class="panel-desc">Создай комнату и веди игру или подключись к друзьям по коду.</p>
          <div class="role-choice-grid">
            <button class="role-choice-card" data-home-view="host"><span class="role-choice-icon">🎙️</span><strong>Я — хост</strong><span>Выберу пак и создам комнату для друзей</span><b>Создать комнату →</b></button>
            <button class="role-choice-card" data-home-view="player"><span class="role-choice-icon">🎯</span><strong>Я — игрок</strong><span>Введу код комнаты и присоединюсь к игре</span><b>Войти в комнату →</b></button>
          </div>
        </section>
      `;
    } else if (view === 'settings') {
      content = this._renderProfileEditorPanel(false);
    } else if (view === 'player') {
      const joinRoom = String(this.drafts.joinCode || '').trim().toUpperCase();
      const ownRoom = joinRoom && recovery && recovery.roomCode === joinRoom;
      content = `
        ${ownRoom ? this._renderHostRecoveryCallout(recovery) : ''}
        <section class="home-flow-panel glass-panel">
          <button class="btn btn-ghost btn-sm home-back-button" data-home-view="role">← Выбор роли</button>
          <div class="panel-tag">🎯 ИГРАТЬ</div><h2>Один или с компанией?</h2>
          <p class="panel-desc">Можно играть сразу, без ведущего: игра сама показывает вопросы и засчитывает ответы.</p>
          <div class="solo-lobby-card">
            <div class="solo-lobby-copy">
              <strong>🙋 Одиночная игра</strong>
              <p>Ведущий не нужен. Выбираете подтемы, читаете вопрос и вводите ответ — игра проверяет сама. Пакости и модификаторы в одиночке отключены, чтобы не мешали себе же.</p>
            </div>
            <button class="btn btn-gold btn-lg" id="btn-start-solo">Играть одному</button>
          </div>
          <div class="player-entry-layout" style="margin-top:18px"><div class="player-entry-form form-stack">
            <span class="field-label">Или подключиться к комнате ведущего</span>
            <label><span>Код комнаты</span><input type="text" maxlength="8" class="code-input" id="inp-join-code" data-keep-focus="joinCode" placeholder="K7M4P" value="${escapeHtml(this.drafts.joinCode)}"></label>
            <label class="checkbox-row"><input type="checkbox" id="chk-spectator" ${this.isSpectator ? 'checked' : ''}><span>Зайти просто посмотреть (зритель)</span></label>
            <button class="btn btn-primary btn-lg full-w" id="btn-join-room">🚀 Влететь в комнату</button>
          </div><div class="player-profile-summary">${profilePreview}<div class="character-summary"><strong>${escapeHtml(this.profile.name)}</strong><p>${escapeHtml(this.profile.bio || '')}</p></div><button class="btn btn-secondary full-w" id="btn-player-profile">✏️ Редактор персонажа</button><p class="muted-sm">Персонаж будет показан в игре с этим именем.</p></div></div>
        </section>
      `;
    } else {
      content = `
        <section class="home-flow-panel glass-panel host-setup-panel">
          <button class="btn btn-ghost btn-sm home-back-button" data-home-view="role">← Выбор роли</button>
          <div class="panel-tag">🎙️ СОЗДАНИЕ КОМНАТЫ</div><h2>Я — ведущий</h2>
          <p class="panel-desc">Выбери набор вопросов. После создания комнаты появится ссылка для друзей.</p>
          <div class="packs-section-head"><span class="field-label">Пакеты вопросов (${this.repoPacks.length})</span><button class="btn-link" id="btn-upload-custom-json">📂 Загрузить свой .json</button></div>
          ${this.customUploadedPack ? `<div class="custom-pack-active-card"><div><strong>📦 ${escapeHtml(this.customUploadedPack.title)}</strong><div class="muted-sm">Автор: ${escapeHtml(this.customUploadedPack.author || 'Свой файл')} · Раундов: ${this.customUploadedPack.rounds?.length || 0}</div></div><button class="btn-tiny" id="btn-clear-custom-pack">Сбросить</button></div>` : ''}
          <div class="pack-cards-list">${this.repoPacks.map((pk) => {
            const isSel = !this.customUploadedPack && this.selectedPackMeta?.id === pk.id;
            return `<button type="button" class="pack-card ${isSel ? 'selected' : ''}" data-select-pack="${escapeHtml(pk.id)}"><span class="pack-card-top"><strong>${escapeHtml(pk.title)}</strong><span class="pack-badge">${escapeHtml(pk.duration || '30 мин')}</span></span><span class="pack-desc">${escapeHtml(pk.description || '')}</span><span class="pack-meta-row"><span>📊 ${escapeHtml(pk.difficulty || 'Лёгкая')}</span><span>❓ Вопросов: ${pk.questionsCount || '—'}</span></span></button>`;
          }).join('')}</div>
          ${(this.customUploadedPack?.rules || this.selectedPackMeta?.rules) ? `<div class="readonly-rules-summary pack-rules-note"><strong>📖 Как играть в этот пак</strong><div>${escapeHtml(this.customUploadedPack?.rules || this.selectedPackMeta?.rules)}</div></div>` : ''}
          <div class="host-profile-row">${profilePreview}<div class="character-summary"><strong>${escapeHtml(this.profile.name)}</strong><p>${escapeHtml(this.profile.bio || '')}</p><button class="btn btn-secondary" id="btn-host-profile">✏️ Редактор персонажа</button></div></div>
          <button class="btn btn-gold btn-lg full-w" id="btn-create-room">✨ Создать комнату и получить ссылку</button>
        </section>
      `;
    }

    return `<div class="home-page home-view-${view}">${topbar}<main class="home-content">${content}</main></div>`;
  }

  /** Конвейер образов: каталог готовых образов выбранного персонажа в ленте. */
  async _initConveyor() {
    const track = document.getElementById('cp-track');
    if (!track) return;
    const species = this._speciesOfAvatar(this.profile.avatar);
    const caption = document.getElementById('cp-caption');
    this.conveyor = null;
    const { hasStandingLooks, loadLookCatalog } = await import('./standing-looks.js?v=leader-firelight-2');
    if (!hasStandingLooks(species)) {
      track.innerHTML = '';
      if (caption) caption.textContent = 'Готовые образы для этого персонажа ещё не опубликованы.';
      document.getElementById('cp-prev')?.setAttribute('disabled', '');
      document.getElementById('cp-next')?.setAttribute('disabled', '');
      return;
    }
    const keys = await loadLookCatalog(species);
    const liveTrack = document.getElementById('cp-track');
    if (!liveTrack || this._speciesOfAvatar(this.profile.avatar) !== species) return;
    if (!keys.length) {
      if (caption) caption.textContent = 'Список образов пуст.';
      return;
    }
    const current = exactLookKey(keys, normalizeLook(this.profile.look)) || pickLookKey(keys, normalizeLook(this.profile.look));
    this.conveyor = { keys, species, index: Math.max(0, keys.indexOf(current)), width: 124 };
    liveTrack.innerHTML = keys.map((key, i) => `<button type="button" class="cp-item" data-cp-index="${i}" aria-label="Образ ${i + 1}" title="Образ ${i + 1}"><img loading="lazy" decoding="async" src="${escapeHtml(lookImageUrl(key, species))}" alt=""></button>`).join('');
    liveTrack.addEventListener('click', (event) => {
      const item = event.target.closest('[data-cp-index]');
      if (item) this._conveyorGo(Number(item.dataset.cpIndex), true);
    });
    this._conveyorGo(this.conveyor.index, false);
  }

  _conveyorStep(delta) {
    if (!this.conveyor) return;
    this._conveyorGo(this.conveyor.index + delta, true);
  }

  /** Ставит ленту на образ и применяет его к превью. */
  _conveyorGo(index, apply) {
    const st = this.conveyor;
    const track = document.getElementById('cp-track');
    const viewport = document.getElementById('cp-viewport');
    if (!st || !track || !viewport) return;
    const n = st.keys.length;
    const next = ((index % n) + n) % n;
    const wrapped = Math.abs(next - st.index) > 1 && Math.abs(next - st.index) < n - 1;
    st.index = next;
    track.style.transition = wrapped || !apply ? 'none' : '';
    track.style.transform = `translateX(${viewport.clientWidth / 2 - (next * st.width + st.width / 2 - 4)}px)`;
    track.querySelectorAll('.cp-item').forEach((node, i) => {
      node.classList.toggle('is-current', i === next);
      node.setAttribute('aria-current', i === next ? 'true' : 'false');
    });
    const caption = document.getElementById('cp-caption');
    if (caption) caption.textContent = `Образ ${next + 1} из ${n}`;
    if (!apply) return;
    // Образ в ленте всегда точный: нормализация по каталогу одежды сохраняет его целиком.
    this.profile.look = normalizeLook(decodeLookKey(st.keys[next]));
    this._updateActiveCharacterDraft();
    const stage = document.querySelector('[data-player-id="profile-preview"]');
    if (stage) {
      stage.dataset.look = JSON.stringify(normalizeLook(this.profile.look));
      delete stage.dataset.lookFocus;
      delete stage.dataset.lookPinned;
    }
    this._syncPlayerAvatarStages();
  }

  _bindHomeEvents() {
    document.getElementById('btn-mute-home')?.addEventListener('click', () => {
      const muted = sound.toggleMute();
      if (muted) this.qAudio.pause();
      this.render();
    });
    document.getElementById('btn-open-profile')?.addEventListener('click', () => {
      this._openProfileEditor();
    });
    document.getElementById('btn-player-profile')?.addEventListener('click', () => {
      this._openProfileEditor('player');
    });
    document.getElementById('btn-host-profile')?.addEventListener('click', () => {
      this._openProfileEditor('host');
    });
    document.getElementById('btn-profile-back')?.addEventListener('click', () => this._returnFromProfileEditor(false));
    document.getElementById('btn-profile-cancel')?.addEventListener('click', () => this._returnFromProfileEditor(false));
    document.getElementById('btn-profile-save')?.addEventListener('click', () => {
      if (!this.profile.name.trim()) {
        document.getElementById('inp-profile-name')?.focus();
        this._toast('У персонажа должно быть имя.', 'red');
        return;
      }
      this._returnFromProfileEditor(true);
    });
    document.getElementById('btn-menu-play')?.addEventListener('click', () => {
      this.homeView = 'role'; this.render();
    });
    document.getElementById('btn-resume-host-room')?.addEventListener('click', () => this._resumeHostRoom());
    document.querySelectorAll('[data-home-view]').forEach((button) => {
      button.addEventListener('click', () => {
        this.homeView = button.dataset.homeView;
        this.render();
      });
    });
    document.getElementById('btn-open-builder')?.addEventListener('click', () => this.packBuilder.open());

    const codeInp = document.getElementById('inp-join-code');
    codeInp?.addEventListener('input', () => { this.drafts.joinCode = codeInp.value.toUpperCase(); });
    codeInp?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this._joinRoomAsPlayer(this.drafts.joinCode);
    });
    document.getElementById('chk-spectator')?.addEventListener('change', (event) => { this.isSpectator = event.target.checked; });
    document.getElementById('btn-join-room')?.addEventListener('click', () => this._joinRoomAsPlayer(this.drafts.joinCode));
    document.getElementById('btn-invite-join')?.addEventListener('click', () => this._joinRoomAsPlayer(this.drafts.joinCode));
    document.getElementById('btn-start-solo')?.addEventListener('click', () => this._startSoloGame());

    this._bindProfileEditorInputs();
    document.querySelectorAll('[data-select-pack]').forEach((card) => {
      card.addEventListener('click', () => {
        this.selectedPackMeta = this.repoPacks.find((pack) => pack.id === card.dataset.selectPack) || null;
        this.customUploadedPack = null;
        this.render();
      });
    });
    document.getElementById('btn-clear-custom-pack')?.addEventListener('click', () => {
      this.customUploadedPack = null;
      this.selectedPackMeta = this.repoPacks[0] || null;
      this.render();
    });
    document.getElementById('btn-upload-custom-json')?.addEventListener('click', () => this._promptUploadJsonFile());
    document.getElementById('btn-create-room')?.addEventListener('click', () => this._createHostRoom());
  }

  _promptUploadJsonFile() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const json = JSON.parse(txt);
        if (!Array.isArray(json.rounds)) {
          throw new Error('В JSON отсутствует массив rounds.');
        }
        this._applyCustomPackObject(json);
      } catch (err) {
        this._toast('Ошибка JSON: ' + err.message, 'red');
      }
    };
    inp.click();
  }

  // До ответа подпись источника не должна выдавать трек или героя: оставляем
  // только имя сервиса («Deezer · 30-second preview», «MyInstants»).
  _redactCredit(credit, url) {
    const raw = String(credit || '').trim();
    if (!raw) return '';
    const keep = raw.split(/\s+[·—–-]\s+|\s*:\s+|\s*\/\s*/)[0].trim();
    let label = keep.slice(0, 40);
    // «MyInstants · Ahri voice clip» → «MyInstants», «Deezer — трек» → «Deezer».
    if (!label || label.toLowerCase() === raw.toLowerCase()) {
      label = /deezer/i.test(raw) ? 'Deezer' : (/myinstants/i.test(raw) ? 'MyInstants' : 'закрытый источник');
    }
    return label;
  }

  _appendChatMessage(message) {
    if (!message || typeof message.text !== 'string') return;
    const entry = {
      senderId: String(message.senderId || ''),
      senderName: String(message.senderName || 'Игрок').slice(0, 24),
      text: message.text.slice(0, 240),
      ts: Number(message.ts) || Date.now()
    };
    this.chatMessages.push(entry);
    this.chatMessages = this.chatMessages.slice(-100);
    const ownId = this.role === 'host' ? '__host__' : this.playerId;
    if (entry.senderId !== ownId && !this.chatOpen) this.chatUnreadCount += 1;
    if (entry.senderId && entry.senderId !== '__host__') {
      clearTimeout(this.chatBubbleTimers.get(entry.senderId));
      this.chatBubbles.set(entry.senderId, entry);
      const timer = setTimeout(() => {
        if (this.chatBubbles.get(entry.senderId) === entry) {
          this.chatBubbles.delete(entry.senderId);
          this.chatBubbleTimers.delete(entry.senderId);
          if (this.view) this.render();
        }
      }, 6000);
      this.chatBubbleTimers.set(entry.senderId, timer);
    }
  }

  _broadcastHostName() {
    if (!this.hostNet) return;
    const packet = {
      type: 'CHAT_HOST',
      name: (this.profile?.name || '').trim() || this.hostDisplayName || 'Ведущий',
      // Игроки видят в доке того же ведущего, что и он сам в профиле.
      avatar: this.profile?.avatar || './packs/media/avatars/animal-eagle.jpg',
      color: this.profile?.color || '#f5c451'
    };
    for (const member of (this.engine?.state.players || [])) this.hostNet.sendToPlayer(member.id, packet);
    this.hostNet.sendToPlayer('__spectator__', packet);
  }

  _receiveChatFromPlayer(playerId, rawText) {
    if (!this.engine || !this.hostNet) return;
    const player = this.engine.state.players.find((item) => item.id === playerId);
    if (!player || typeof rawText !== 'string') return;
    const text = rawText.trim().slice(0, 240);
    if (!text) return;
    const message = { senderId: playerId, senderName: player.name || 'Игрок', text, ts: Date.now() };
    this._appendChatMessage(message);
    this.render();
    const packet = { type: 'HOST_CHAT_ECHO', message };
    for (const member of this.engine.state.players) this.hostNet.sendToPlayer(member.id, packet);
    this.hostNet.sendToPlayer('__spectator__', packet);
  }

  // Игроки не видят чат друг друга напрямую: сообщение уходит ведущему, а он
  // рассылает его всей комнате уже проверенным. Этот пакет — та самая рассылка.
  _handleHostChatEcho(message) {
    if (!message || typeof message.text !== 'string') return;
    const ownId = this.role === 'host' ? '__host__' : this.playerId;
    if (this.chatMessages.some((item) => item.ts === message.ts && item.senderId === String(message.senderId))) return;
    this._appendChatMessage(message);
    this.render();
  }

  _sendChatText(rawText) {
    const text = String(rawText || '').trim().slice(0, 240);
    if (!text) return;
    if (this.role === 'host') {
      const message = { senderId: '__host__', senderName: 'Ведущий', text, ts: Date.now() };
      this._appendChatMessage(message);
      this.render();
      const packet = { type: 'CHAT_MESSAGE', message };
      for (const member of (this.engine?.state.players || [])) this.hostNet?.sendToPlayer(member.id, packet);
      this.hostNet?.sendToPlayer('__spectator__', packet);
    } else if (this.role === 'player') {
      this.playerNet?.send({ action: 'CHAT_MESSAGE', text });
    }
  }

  // После партии чат начинает новый лист: старое обсуждение не тянется в
  // следующую игру. Срабатывает при возврате в лобби (ведущий и игроки).
  _resetChatForNewGame(v) {
    if (!v || v.phase !== 'lobby') {
      this.lastGameChatSignature = '';
      return;
    }
    const signature = `${v.roomCode || ''}:${v.roundIndex || 0}:${(v.players || []).length}`;
    if (this.lastGameChatSignature === signature) return;
    this.lastGameChatSignature = signature;
    if (!this.chatMessages.length) return;
    this.chatMessages = [];
    this.chatBubbles.clear();
    for (const timer of this.chatBubbleTimers.values()) clearTimeout(timer);
    this.chatBubbleTimers.clear();
    this.chatUnreadCount = 0;
  }

  _renderRoomChat() {
    const rows = this.chatMessages.slice(-60).map((message) => `
      <div class="room-chat-message ${message.senderId === (this.role === 'host' ? '__host__' : this.playerId) ? 'mine' : ''}">
        <span class="chat-author">${escapeHtml(message.senderName)}</span>
        <span class="chat-text">${escapeHtml(message.text)}</span>
        <time>${new Date(message.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
      </div>`).join('');
    return `
      <aside class="room-chat ${this.chatOpen ? 'is-open' : 'is-closed'}" aria-label="Чат комнаты">
        <button type="button" class="room-chat-toggle" id="btn-chat-toggle" aria-label="Чат комнаты${this.chatUnreadCount ? `, ${this.chatUnreadCount} новых сообщений` : ''}">
          💬${this.chatOpen
            ? ` Чат <span>${this.chatMessages.length ? `· ${this.chatMessages.length} сообщений` : '· общий'}</span>`
            : ` <span class="chat-toggle-caption">Чат</span>`}
          <i class="chat-unread-dot ${this.chatUnreadCount && !this.chatOpen ? 'is-on' : ''}" aria-hidden="true"></i>
          ${this.chatUnreadCount ? `<b class="chat-unread-badge" aria-live="polite">${this.chatUnreadCount > 99 ? '99+' : this.chatUnreadCount}</b>` : ''}
          <span class="chat-toggle-chevron" aria-hidden="true">${this.chatOpen ? '⌄' : '⌃'}</span>
        </button>
        ${this.chatOpen ? `
          <div class="room-chat-body">
            <div class="room-chat-messages" id="room-chat-messages">${rows || '<div class="chat-empty">Поздоровайтесь с компанией 👋</div>'}</div>
            <div class="chat-emoji-row" aria-label="Быстрые эмодзи">${['😀','😂','🔥','👏','❤️','🤔','🎉','👍'].map((emoji) => `<button type="button" data-chat-emoji="${emoji}">${emoji}</button>`).join('')}</div>
            <form class="room-chat-form" id="room-chat-form">
              <input id="room-chat-input" data-keep-focus="chat" maxlength="240" autocomplete="off" placeholder="Напишите сообщение…" aria-label="Сообщение в чат">
              <button type="submit" aria-label="Отправить">➤</button>
            </form>
          </div>` : ''}
      </aside>`;
  }

  // --- 2. Игровая студия: ИГРОКИ СВЕРХУ -> ТАЙМЕР -> БОЛЬШОЕ ОКНО ВОПРОСА СНИЗУ! ---

  _renderRoomShell() {
    const v = this.view;
    if (!v) {
      return `
        <div class="connecting-screen">
          <div class="spinner-ring"></div>
          <h2>Подключение к комнате…</h2>
          <p class="muted-sm">${escapeHtml(this.netStatus.text || 'Ищем ведущего…')} Проверьте ссылку-приглашение или введённый код.</p>
          <span class="site-online-pill" data-site-online aria-live="polite" title="Счётчик активных посетителей">Онлайн: —</span>
          <button class="btn btn-ghost" id="btn-cancel-connect">← На главную</button>
        </div>
      `;
    }

    const isHost = this.role === 'host';
    const roundTitle = this._getStageTitle(v);
    const buzzGlowing = v.phase === 'question' && v.questionView?.runtime?.substate === 'buzzing';

    return `
      <div class="studio-shell ${buzzGlowing ? 'buzz-open-frame' : ''}">
        <!-- Верхняя шапка комнаты -->
        <header class="studio-topbar">
          <div class="topbar-left">
            <span class="role-chip ${isHost ? 'host' : 'player'}">
              ${isHost ? '🎙️ Ведущий' : this.isSpectator ? '👁️ Зритель' : '🕹️ Игрок'}
            </span>
            ${isHost && v.phase === 'lobby' ? `<button class="room-code-btn" id="btn-copy-invite" title="Скопировать ссылку для друзей">Код: <strong>${escapeHtml(v.roomCode)}</strong> 📋</button>` : ''}
            ${v.phase !== 'lobby' && v.roomCode ? `<button class="room-code-btn" id="btn-invite-in-game" title="Скопировать ссылку, чтобы позвать друзей в игру">🔗 Пригласить</button>` : ''}
            <span id="net-status-pill" class="net-pill ok">
              ${isHost ? (this.netStatus.mode === 'online' ? '● Онлайн · сервер' : `● ${escapeHtml(this.netStatus.text || 'Подключаем сервер…')}`) : (this.netStatus.connected ? '● В комнате' : '● Связь…')}
            </span>
          </div>

          <div class="topbar-center">
            <span class="stage-round-badge">${escapeHtml(roundTitle)}</span>
          </div>

          <div class="topbar-right">
            <span class="site-online-pill" data-site-online aria-live="polite" title="Счётчик активных посетителей">Онлайн: —</span>
            <button class="btn btn-sm btn-ghost" id="btn-open-lobby-profile" title="Сменить скин, не выходя из комнаты">🎭 Сменить скин</button>
            ${isHost ? `<button class="btn btn-sm btn-secondary" id="btn-host-tools">⚙️ Пульт</button>` : ''}
            <button class="btn-icon" id="btn-mute-room" title="Вкл/выкл звук">${sound.muted ? '🔇' : '🔊'}</button>
            <button class="btn-icon danger-hover" id="btn-leave-room" title="Выйти из комнаты">🚪</button>
          </div>
        </header>

        <!-- ИГРОКИ И ИХ БАЛЛЫ ПРЯМО НАД ОКНОМ ВОПРОСА И НАД ТАБЛО! -->
        <section class="players-top-dock" aria-label="Счёт игроков">
          ${this._renderPlayerPodiums(v)}
          <div class="dock-extras">
            ${this.soloMode ? '' : this._renderVoiceBar()}
          </div>
        </section>

        <!-- Полоса таймера между игроками и большим окном вопроса -->
        <div class="timer-dock" data-timer-dock hidden aria-hidden="true"></div>

        <!-- Огромная центральная сцена с окном вопроса / табло -->
        <main class="studio-stage">
          ${!isHost && v.timer?.kind && !v.timer.running ? `
            <div class="player-paused-overlay" role="status" aria-live="polite">
              <span>⏸ На паузе</span>
            </div>
          ` : ''}
          <div class="stage-main-col">
            ${this._renderMainStage(v)}
            ${v.phase === 'board' || v.phase === 'cell_preview' ? '' : `<div class="actions-row">${this._renderEventPanel(v, isHost)}</div>`}
          </div>
        </main>

        ${this.soloMode ? '' : this._renderRoomChat()}
        ${isHost && this.hostModalOpen ? this._renderHostToolsModal(v) : ''}

        ${this.zoomedImageUrl ? `
          <div class="lightbox-backdrop" id="lightbox-close">
            <img src="${escapeHtml(this.zoomedImageUrl)}" alt="Увеличенный кадр" class="lightbox-img">
            <span class="lightbox-hint">Нажмите в любое место, чтобы закрыть</span>
          </div>
        ` : ''}
        ${this._renderMudOverlay(v)}
      </div>
    `;
  }

  _renderMudOverlay(v) {
    if (this.role !== 'player' || this.isSpectator || v?.phase !== 'question' || !v.questionView || v.questionView.runtime?.substate === 'revealed') return '';
    const curse = v.activeCurse;
    const isTarget = curse?.kind === 'mud_screen'
      && (curse.targetForViewer === true || String(curse.targetId || '') === String(this.playerId));
    if (!isTarget) return '';
    const done = Math.max(0, Number(curse.wipesDone) || 0);
    const key = `${curse.kind}:${curse.targetId}:${v.questionView.questionKey || v.questionView.themeName}:${v.questionView.nominalCost}`;
    return `
      <div class="mud-vfx-overlay" data-mud-key="${escapeHtml(key)}" data-wipes-done="${done}" role="dialog" aria-label="Экран заляпан грязью">
        <img class="mud-vfx-transition" src="./packs/media/ui/mud-screen-transition.gif" alt="" aria-hidden="true">
        <img class="mud-vfx-hold-source" src="./packs/media/ui/mud-wipe-hold.png" alt="" aria-hidden="true">
        <canvas class="mud-vfx-canvas" aria-label="Проведите пальцем или мышью, чтобы протереть экран"></canvas>
        <div class="mud-vfx-hud"><strong>🧽 ОТТИРАЙ ЭКРАН</strong><span>Очисти не менее 80% · открыто: <b class="mud-progress-percent">0%</b></span><div class="mud-progress-track" role="progressbar" aria-label="Очищенная область" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div></div>
      </div>
    `;
  }

  _getStageTitle(v) {
    if (v.phase === 'lobby') return `Лобби · ${v.packMeta?.title || 'Ожидание'}`;
    if (v.phase === 'category_select') return `Выбор подтем · ${v.categorySelection?.roundName || 'Раунд'}`;
    if (v.phase === 'board' || v.phase === 'cell_preview' || v.phase === 'question' || v.phase === 'cat_select' || v.phase === 'auction' || v.phase === 'nothing_personal' || v.phase === 'slot_machine' || v.phase === 'ward_reveal') {
      return v.board?.name || 'Раунд';
    }
    if (v.phase.startsWith('final_')) return 'ФИНАЛЬНЫЙ РАУНД';
    if (v.phase === 'podium') return 'ИТОГИ ИГРЫ';
    return 'Своя Игра';
  }

  // Пункты 3a и 3b: журнал очков и апелляция. Виден всем, решает ведущий.
  _renderEventPanel(v, isHost, inline = false) {
    const log = Array.isArray(v.eventLog) ? v.eventLog : [];
    const ap = v.appeal;
    const judged = v.questionView?.runtime?.lastJudgment;
    const canAppeal = !isHost && !ap && judged && judged.playerId === this.playerId && !judged.appealed;
    // Апелляция стоит вне свёрнутого списка: игроку кнопка и ведущему запрос видны сразу.
    const appealRow = ap ? `
      <div class="event-appeal">
        <strong>⚖️ Апелляция: ${escapeHtml(ap.name)}</strong>
        ${isHost ? `<div class="btn-row wrap">
          <button type="button" class="btn btn-gold" data-appeal="accept">Принять — вернуть очки</button>
          <button type="button" class="btn btn-secondary" data-appeal="reject">Отклонить</button>
        </div>` : '<span class="muted-sm">Ждём решения ведущего</span>'}
      </div>` : (canAppeal ? `<button type="button" class="btn btn-secondary" id="btn-appeal">⚖️ Апелляция</button>` : '');
    const me = v.players?.find((x) => x.id === this.playerId);
    const diceButton = !isHost && me && !me.diceUsed && v.phase !== 'podium'
      ? '<button type="button" class="btn btn-secondary" id="btn-dice">🎲 Бросить кубики (раз за игру)</button>' : '';
    const rows = log.slice().reverse().map((e) => (e.kind === 'action'
      ? `<li class="ev-action">${escapeHtml(e.text)}</li>`
      : `
      <li><span class="${e.delta > 0 ? 'ev-plus' : 'ev-minus'}">${e.delta > 0 ? '+' : ''}${escapeHtml(String(e.delta))}</span>
        ${escapeHtml(e.name)} <span class="muted-sm">${escapeHtml(e.reason || '')}</span></li>`)).join('');
    return `
      <div class="event-wrap">
        ${appealRow}
        <details class="event-panel${inline ? ' event-panel-inline' : ''}" ${inline || ap ? 'open' : ''}>
          <summary>📋 Список действий${log.length ? ` · ${log.length}` : ''}</summary>
          ${diceButton}
          <ul class="event-list">${rows || '<li class="muted-sm">Пока пусто</li>'}</ul>
        </details>
      </div>`;
  }

  _renderMainStage(v) {
    const html = this._renderMainStageInner(v);
    // Ведущий может пропустить пакость, пока она на экране.
    // Кнопка показывается, только пока пропуск реально возможен: у шулера —
    // до переворота карты, у остальных — пока пакость не начала срабатывать.
    if (this.role === 'host' && this.engine?.canSkipModifier?.('__host__')) {
      return `<div class="modifier-stage-wrap">${html}<div class="host-skip-modifier"><button type="button" class="btn btn-secondary btn-lg" data-skip-modifier>⏭️ Пропустить модификатор</button></div></div>`;
    }
    return html;
  }

  _renderMainStageInner(v) {
    switch (v.phase) {
      case 'lobby':
        return this._renderLobbyStage(v);
      case 'category_select':
        return this._renderCategorySelectionStage(v);
      case 'board':
      case 'cell_preview':
        return this._renderBoardStage(v);
      case 'nothing_personal':
        return this._renderNothingPersonalStage(v);
      case 'slot_machine':
        return this._renderSlotMachineStage(v);
      case 'ward_reveal':
        return this._renderWardRevealStage(v);
      case 'cat_select':
        return this._renderCatSelectStage(v);
      case 'auction':
        return this._renderAuctionStage(v);
      case 'question':
        return this._renderQuestionStage(v);
      case 'final_no_players':
        return this._renderFinalNoPlayersStage(v);
      case 'final_themes':
        return this._renderFinalThemesStage(v);
      case 'final_bets':
        return this._renderFinalBetsStage(v);
      case 'final_question':
        return this._renderFinalQuestionStage(v);
      case 'final_reveal':
        return this._renderFinalRevealStage(v);
      case 'podium':
        return this._renderPodiumStage(v);
      default:
        return '';
    }
  }

  // --- Сцена: Лобби ---

  _renderLobbyStage(v) {
    const isHost = this.role === 'host';
    const inviteUrl = this._getInviteUrl(v.roomCode);

    return `
      <div class="lobby-stage-card">
        <div class="lobby-columns">
          <div class="lobby-invite-col">
            <div class="section-eyebrow">${isHost ? 'ПОЗВАТЬ ДРУЗЕЙ' : 'КОМНАТА'}</div>
            ${isHost ? `
              <div class="big-room-code">${escapeHtml(v.roomCode)}</div>
              <p class="muted-sm">Киньте эту ссылку в общий чат Discord / Telegram — друзья зайдут с телефонов или ПК:</p>
              <div class="invite-url-box">
                <input type="text" readonly value="${escapeHtml(inviteUrl)}" id="readonly-invite-url">
                <button class="btn btn-gold" id="btn-lobby-copy">Скопировать</button>
              </div>
            ` : ''}

            ${isHost ? `
              <div class="lobby-quick-actions">
                <button class="btn btn-secondary btn-sm" id="btn-test-tab">🧪 Открыть вкладку тестового игрока</button>
                <button class="btn btn-ghost btn-sm" id="btn-lobby-builder">🛠️ Конструктор паков</button>
              </div>
            ` : `
              <div class="player-waiting-banner">
                ✅ Вы в игре! Ваша тумба уже горит сверху — ждём старта от ведущего…
              </div>
            `}
          </div>

          <div class="lobby-settings-col">
            <div class="section-eyebrow">ПАКЕТ И ПРАВИЛА ВЕЧЕРА</div>
            <div class="selected-pack-banner">
              <div>
                <strong>📦 ${escapeHtml(v.packMeta?.title || 'Не выбран')}</strong>
                <div class="muted-sm">Раундов: ${v.packMeta?.roundsCount || 0}${v.packMeta?.hasFinal ? ' + Финал' : ''} · ${escapeHtml(v.packMeta?.difficulty || '')}</div>
              </div>
              ${isHost ? `
                <select id="sel-lobby-pack" class="compact-select">
                  ${this.customUploadedPack ? `<option value="__custom__" selected>Свой файл: ${escapeHtml(this.customUploadedPack.title)}</option>` : ''}
                  ${this.repoPacks.map((pk) => `
                    <option value="${escapeHtml(pk.id)}" ${!this.customUploadedPack && v.packMeta?.id === pk.id ? 'selected' : ''}>
                      ${escapeHtml(pk.title)}
                    </option>
                  `).join('')}
                </select>
              ` : ''}
            </div>

            ${isHost ? `
              <div class="settings-grid">
                <label>
                  <span>😈 Пакостные модификаторы</span>
                  <select id="set-np-mode">
                    <option value="party" ${(v.settings.nothingPersonalMode === 'party' || v.settings.nothingPersonalMode === 'auto') ? 'selected' : ''}>🎉 Вечеринка! (случайные пакости)</option>
                    <option value="chaos" ${v.settings.nothingPersonalMode === 'chaos' ? 'selected' : ''}>🔥 Полный ХАОС! (случайные пакости)</option>
                    <option value="massacre" ${v.settings.nothingPersonalMode === 'massacre' ? 'selected' : ''}>🩸 Режим бойни! (2/3 вопросов с пакостями, минимум 3 «Ничего личного»)</option>
                    <option value="pack_only" ${v.settings.nothingPersonalMode === 'pack_only' ? 'selected' : ''}>📦 Только те, что прописаны в JSON</option>
                    <option value="0" ${v.settings.nothingPersonalMode === '0' ? 'selected' : ''}>🚫 Выключить пакости (классика)</option>
                  </select>
                </label>

                <label>
                  <span>📈 Цены вопросов (камбэк)</span>
                  <select id="set-price-scale">
                    <option value="comeback" ${v.settings.priceScaleMode !== 'pack' ? 'selected' : ''}>Ур.1 от 100 → Ур.2 от 500 → Ур.3 от 1000</option>
                    <option value="pack" ${v.settings.priceScaleMode === 'pack' ? 'selected' : ''}>Оставить цены из JSON-файла</option>
                  </select>
                </label>

                <label>
                  <span>💡 Подсказки в игре</span>
                  <select id="set-hints-mode">
                    <option value="standard" ${(v.settings.hintsMode || 'standard') === 'standard' ? 'selected' : ''}>💡 Стандарт (по 3 игроку + подсказка ведущего)</option>
                    <option value="generous" ${v.settings.hintsMode === 'generous' ? 'selected' : ''}>🎁 Щедрый вечер (по 6 игроку + ведущий)</option>
                    <option value="host_only" ${v.settings.hintsMode === 'host_only' ? 'selected' : ''}>🎙️ Только общая подсказка от ведущего</option>
                    <option value="off" ${v.settings.hintsMode === 'off' ? 'selected' : ''}>🚫 Выключить подсказки</option>
                  </select>
                </label>

                <label>
                  <span>Режим кнопки ответа</span>
                  <select id="set-buzz-mode">
                    <option value="immediate" ${v.settings.buzzMode === 'immediate' ? 'selected' : ''}>Авто после короткого предпросмотра (2,6 сек)</option>
                    <option value="auto_delay" ${v.settings.buzzMode === 'auto_delay' ? 'selected' : ''}>Авто после чтения (3–6,5 сек)</option>
                    <option value="host_manual" ${v.settings.buzzMode === 'host_manual' ? 'selected' : ''}>Ведущий открывает после 2,6 сек предпросмотра</option>
                  </select>
                </label>

                <label>
                  <span>Штраф за неправильный ответ</span>
                  <select id="set-penalty">
                    <option value="full" ${v.settings.wrongPenalty === 'full' ? 'selected' : ''}>Классика (−100% цены вопроса)</option>
                    <option value="half" ${v.settings.wrongPenalty === 'half' ? 'selected' : ''}>Щадящий (−50% цены вопроса)</option>
                    <option value="none" ${v.settings.wrongPenalty === 'none' ? 'selected' : ''}>Без минусов (очки не отнимаются!)</option>
                  </select>
                </label>

                <label>
                  <span>Время подумать и нажать (сек)</span>
                  <input type="number" min="5" max="120" id="set-buzz-sec" value="${v.settings.buzzTimeSec}">
                </label>

                <label>
                  <span>Время дать ответ (сек)</span>
                  <input type="number" min="5" max="120" id="set-ans-sec" value="${v.settings.answerTimeSec}">
                </label>
              </div>

              <p class="muted-sm category-ammo-lobby-note">Лимит подтем и раздачу патронов ведущий настроит на экране конвейера после старта.</p>

              <div class="round-modifier-counts">
                <strong>Количество пакостей по раундам</strong>
                <div class="round-modifier-count-grid">
                  ${Array.from({ length: v.packMeta?.roundsCount || 0 }, (_, roundIndex) => `
                    <label>Уровень ${roundIndex + 1}
                      <input type="number" min="0" max="15" step="1" inputmode="numeric" data-modifier-round="${roundIndex}"
                        value="${v.settings.modifiersPerRound?.[roundIndex] ?? 5}"
                        ${['pack_only', '0', 'massacre'].includes(v.settings.nothingPersonalMode) ? 'disabled' : ''}
                        aria-label="Количество модификаторов в раунде ${roundIndex + 1}">
                    </label>
                  `).join('')}
                </div>
                <small>Задайте отдельно для каждого уровня: от 0 до 15 (режимы «Вечеринка» и «Хаос»). Прописанные в паке модификаторы входят в это общее количество; «Только из JSON» сохраняет содержимое пака без изменений.</small>
              </div>

              <div class="modifiers-showcase-strip">
                <span title="Обнулить счёт соперника в 0">🕶️ Ничего личного</span>
                <span title="Отключить кнопку сопернику">🤐 Кляп</span>
                <span title="Перевернуть вопрос на 180°">🙃 Вверх дном</span>
                <span title="Заляпать экран — нужно тереть 8 раз">🧽 Грязь</span>
                <span title="Кнопка упрыгивает 3 раза">🤡 Убегающая кнопка</span>
                <span title="Украсть 25% баллов соперника">🧛 Грабёж</span>
                <span title="+2× за ответ, −2× за ошибку">💣 Проклятая метка</span>
                <span title="Ставка очков на барабан: тройка ×3, два одинаковых — возврат, мимо — ставка сгорает">🎰 Слот-машина</span>
              </div>

              <button class="btn btn-gold btn-lg full-w start-game-cta" id="btn-start-game">
                🎯 Перейти к конвейеру (${v.players.length} игр.)
              </button>
            ` : `
              <div class="readonly-rules-summary">
                <div>😈 Модификаторы-пакости: <b>${v.settings.nothingPersonalMode === '0' ? 'Выключены' : v.settings.nothingPersonalMode === 'chaos' ? '🔥 ПОЛНЫЙ ХАОС!' : v.settings.nothingPersonalMode === 'massacre' ? '🩸 РЕЖИМ БОЙНИ! 2/3 вопросов, минимум 3 «Ничего личного»' : 'Включены все 7 пакостей!'}</b></div>
                <div>💡 Подсказки: <b>${v.settings.hintsMode === 'off' ? 'Выключены' : v.settings.hintsMode === 'host_only' ? 'Только от ведущего' : v.settings.hintsMode === 'generous' ? 'По 6 подсказок каждому!' : 'По 3 подсказки каждому (💡 Наводка, 🔤 Буквы, 🛡️ Страховка)'}</b></div>
                <div>📈 Шкала камбэка: <b>${v.settings.priceScaleMode !== 'pack' ? '100 → 500 → 1000+' : 'По паку'}</b></div>
                <div>⏱️ Подумать: <b>${v.settings.buzzTimeSec} сек</b> · На ответ: <b>${v.settings.answerTimeSec} сек</b></div>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  // --- Сцена: Игровое табло ---

  _renderCategorySelectionStage(v) {
    const selection = v.categorySelection;
    if (!selection) return '';
    this._syncCategoryExplosion(selection);
    const isHost = this.role === 'host';
    const count = selection.selectedThemeIndexes.length;
    const required = selection.requiredCount;
    const isShooter = this.role === 'host' || (this.role === 'player' && !this.isSpectator);
    const myId = this.role === 'host' ? '__host__' : this.playerId;
    const shotsLeft = Number(selection.ammoRemainingByPlayer?.[myId]) || 0;
    const shotsTotal = Number(selection.ammoTotalByPlayer?.[myId]) || 0;
    const ammoDistributed = Boolean(v.categoryAmmoDistributed);
    const hasPlayers = v.players.some((player) => !player.isSpectator);
    const soloMode = !hasPlayers;
    const canConfigureAmmo = isHost && selection.roundIndex === 0 && !ammoDistributed;
    const hasShooters = v.players.some((player) => !player.isSpectator);
    const canDistributeAmmo = canConfigureAmmo && hasPlayers;
    const canStartSolo = canConfigureAmmo && soloMode;
    const activeShooterId = selection.activeShooterId;
    const activeShooterName = activeShooterId === '__host__'
      ? 'Ведущий'
      : (v.players.find((player) => player.id === activeShooterId)?.name || 'Игрок');
    const eligibleStarterIds = selection.turnPlayerIds.filter((id) =>
      (Number(selection.ammoTotalByPlayer?.[id]) || 0) > (Number(selection.ammoUsedByPlayer?.[id]) || 0)
    );
    const selectedStarterId = eligibleStarterIds.includes(selection.starterPlayerId) ? selection.starterPlayerId : eligibleStarterIds[0];
    const selectedStarterName = selectedStarterId === '__host__'
      ? 'Ведущий'
      : (v.players.find((player) => player.id === selectedStarterId)?.name || 'Игрок');
    const starterOptions = eligibleStarterIds.map((id) => {
      const player = id === '__host__' ? { name: 'Ведущий' } : v.players.find((item) => item.id === id);
      return player ? `<option value="${escapeHtml(id)}" ${id === selectedStarterId ? 'selected' : ''}>${escapeHtml(player.name)}</option>` : '';
    }).join('');
    const canUndo = isHost && selection.battleStarted && (count > 0 || (Number(selection.undoCount) || 0) > 0);
    const canPassShot = isHost && selection.battleStarted && activeShooterId === '__host__' && count < required
      && v.players.some((player) => !player.isSpectator);
    const canStart = isHost && selection.battleStarted && count >= 1;
    const canSkip = isHost && selection.battleStarted && count < required;
    const hostAmmo = Number(v.categoryAmmoTotalByPlayer?.__host__) || 0;
    const ammoRoster = v.players
      .filter((player) => !player.isSpectator)
      .map((player) => `${escapeHtml(player.name)} — ${Number(v.categoryAmmoTotalByPlayer?.[player.id]) || 0}`)
      .join(' · ');
    const shooterRows = (selection.turnPlayerIds || []).map((id) => {
      const player = id === '__host__' ? { id, name: 'Ведущий', avatar: '🎙️' } : v.players.find((p) => p.id === id);
      if (!player) return '';
      const remaining = Number(selection.ammoRemainingByPlayer?.[id]) || 0;
      const total = Number(selection.ammoTotalByPlayer?.[id]) || 0;
      return `<span class="magazine-chip ${remaining === 0 ? 'empty' : ''} ${selection.battleStarted && id === activeShooterId ? 'active-turn' : ''}">${escapeHtml(avatarGlyph(player.avatar))} ${escapeHtml(player.name)} <b>${remaining}/${total}</b>${selection.battleStarted && id === activeShooterId ? ' 🎯' : ''}</span>`;
    }).join('');

    const wheelTiles = (selection.themeGroups && selection.themeGroups.length)
      ? selection.themeGroups
      : selection.themes;
    const lanes = conveyorLanes(wheelTiles);
    // Позиция ленты считается от общего времени: при перерисовке экрана плитки
    // не прыгают в начало, а едут дальше.
    const conveyorNow = Date.now() / 1000;

    return `
      <section class="category-select-screen">
        <header class="category-select-header">
          <div class="category-select-intro">
            <div class="panel-tag">🎯 ПОДГОТОВКА ${escapeHtml(selection.roundName)}</div>
            <h2>${count >= required
              ? `Выбрано ${count} из ${required}. Можно начинать`
              : `Выберите ещё ${required - count} ${pluralThemes(required - count)} из ${wheelTiles.length}`}</h2>
            <p>Каждая плитка — тема, внутри неё несколько подтем и разные вопросы. Начать можно уже с одной. Боезапас выдаётся отдельно на этот раунд: после выстрелов первого участника очередь полностью переходит следующему.</p>
            ${ammoDistributed ? `<p class="category-personal-ammo">У вас осталось ${shotsLeft} из ${shotsTotal} патронов.</p><p class="category-active-turn">${selection.battleStarted ? `Сейчас стреляет: <strong>${escapeHtml(activeShooterName)}</strong>.` : 'Ведущий выбирает, кто начнёт.'}</p><div class="category-magazines">${shooterRows}</div>` : ''}
            ${selection.rules ? `<div class="readonly-rules-summary pack-rules-note"><strong>📖 Правила этого пака</strong><div>${escapeHtml(selection.rules)}</div></div>` : ''}
          </div>
          <aside class="category-select-tools">
            <div class="category-hit-counter"><strong>${count}</strong><span>из ${required}</span></div>
            ${canConfigureAmmo ? `
              <div class="subtopic-slider-setting category-select-ammo-setup">
                <label for="set-subtopics-per-round">🔫 Патронов в раунде: <output id="set-subtopics-per-round-value">${required}</output></label>
                <input type="range" class="subtopic-count-range" id="set-subtopics-per-round" min="${hasShooters ? 2 : 1}" max="25" step="1" value="${required}" data-shot-offset="${hasShooters ? 1 : 0}" aria-label="Сколько патронов (выбираемых тем) в этом раунде">
                <small>На конвейере будет <output id="set-conveyor-size-value">${required + 1}</output> тем — на одну больше, чем патронов. Темы каждый раз случайные. Боезапас раздаётся на каждый раунд отдельно.</small>
                ${soloMode
                  ? `<button type="button" class="btn btn-gold" id="btn-start-category-battle" ${canStartSolo ? '' : 'disabled'}>🎮 Играть соло</button><small class="muted-sm">Весь боезапас этого раунда автоматически достанется ведущему.</small>`
                  : `<button type="button" class="btn btn-gold" id="btn-distribute-ammo" ${canDistributeAmmo ? '' : 'disabled'}>🔫 Раздать патроны</button><small class="muted-sm">Сначала подключите игроков, затем раздайте боезапас.</small>`}
              </div>
            ` : ammoDistributed ? soloMode ? `
              <div class="category-ammo-summary"><strong>🕹️ Соло-режим</strong><span>Боезапас ведущего на этот раунд: ${hostAmmo}.</span></div>
            ` : `
              <div class="category-ammo-summary"><strong>🔫 Патроны розданы</strong><span>Ведущий — ${hostAmmo}; ${ammoRoster || 'игроков нет'}.</span></div>
            ` : `<div class="category-ammo-summary">Ждём, когда ведущий настроит конвейер.</div>`}
          </aside>
        </header>

        <div class="category-conveyor" aria-label="Конвейер тем">
          ${lanes.map((lane) => {
            const renderTile = ({ tile: theme }, copy) => {
              const isGroup = Array.isArray(theme.themeIndexes);
              const hit = isGroup ? theme.fullySelected : theme.selected;
              const themeIndex = isGroup ? (theme.nextThemeIndex ?? theme.themeIndexes[0]) : theme.themeIndex;
              const activeExplosion = this.categoryExplosions.get(themeIndex);
              const exploding = hit && activeExplosion && activeExplosion.roundIndex === selection.roundIndex;
              // Сбитая плитка оставляет пустое место на ленте — остальные не сдвигаются.
              if (hit && !exploding) return '<span class="conveyor-slot conveyor-gap" aria-hidden="true"></span>';
              const canShoot = !hit && isShooter && selection.battleStarted && activeShooterId === myId && shotsLeft > 0 && count < required;
              const subtopicNote = isGroup && theme.themeIndexes.length > 1
                ? `${theme.themeIndexes.length} подтем`
                : 'подтема';
              return `
                <span class="conveyor-slot">
                  <button type="button" class="category-target conveyor-item ${hit ? 'target-hit target-exploding' : ''}"
                    data-shoot-theme="${themeIndex}" ${canShoot ? '' : 'disabled'} ${copy ? 'tabindex="-1" aria-hidden="true"' : ''}
                    aria-label="${hit ? 'Попадание: ' : 'Выбрать тему: '}${escapeHtml(theme.name)}">
                    <span class="category-target-content">
                      <span class="target-art" aria-hidden="true">
                        <span class="target-rings">◎</span>
                        ${hit ? '<span class="target-bullet-hole">●</span>' : '<span class="target-crosshair">＋</span>'}
                      </span>
                      <span class="target-label">${escapeHtml(theme.name)}</span>
                      <span class="target-state">${hit ? 'ПОПАДАНИЕ' : subtopicNote}</span>
                    </span>
                    ${exploding && activeExplosion.objectUrl ? `
                      <span class="category-vfx-overlay" aria-hidden="true">
                        <img src="${activeExplosion.objectUrl}" alt="" class="category-explosion-vfx">
                      </span>
                    ` : ''}
                  </button>
                </span>`;
            };
            const delay = -((conveyorNow + lane.laneIndex * 1.7) % lane.duration);
            return `
              <div class="conveyor-lane ${lane.reverse ? 'is-reverse' : ''}" style="--loop-px:${lane.loopPx}px;--dur:${lane.duration.toFixed(2)}s;--delay:${delay.toFixed(2)}s;--belt-dur:${(24 / lane.speed).toFixed(3)}s">
                <span class="conveyor-roller left" aria-hidden="true"></span>
                <div class="conveyor-belt">
                  <div class="conveyor-strip">
                    ${lane.loop.map((item, i) => renderTile(item, lane.firstAt.get(item.index) !== i)).join('')}
                    ${lane.loop.map((item) => renderTile(item, true)).join('')}
                  </div>
                </div>
                <span class="conveyor-roller right" aria-hidden="true"></span>
              </div>`;
          }).join('')}
        </div>

        <footer class="category-select-actions">
          <div class="category-select-note">${!selection.battleStarted ? 'Выбор начнётся после раздачи патронов.' : count === 0 ? 'Выберите хотя бы одну подтему, чтобы начать.' : `Выбрано ${count} из ${required} · можно начать в любой момент.`}</div>
          ${isHost ? selection.battleStarted ? `
            <div class="category-action-buttons">
              ${canPassShot ? '<button type="button" class="btn btn-secondary" id="btn-pass-category-shot">🎁 Передать свой патрон</button>' : ''}
              <button type="button" class="btn btn-secondary" id="btn-undo-category-shot" ${canUndo ? '' : 'disabled'}>↶ Отменить последний выстрел</button>
              ${canSkip ? '<button type="button" class="btn btn-secondary" id="btn-skip-category-select">⏭️ Пропустить</button>' : ''}
              <button type="button" class="btn btn-gold btn-lg" id="btn-confirm-categories" ${canStart ? '' : 'disabled'}>Начать раунд${count ? ` · ${count} ${count === 1 ? 'подтема' : count < 5 ? 'подтемы' : 'подтем'}` : ''} →</button>
            </div>
          ` : `<div class="muted-sm">${soloMode ? 'Выберите лимит и нажмите «Играть соло».' : 'Сначала настройте лимит и раздайте патроны справа.'}</div>` : `<div class="muted-sm">${selection.battleStarted ? (activeShooterId === myId ? 'Стреляйте по плиткам на конвейере — попадите в тему, пока она едет мимо.' : shotsLeft ? `Сейчас стреляет ${escapeHtml(activeShooterName)}; дождитесь своей очереди.` : 'Ваш боезапас на этот раунд исчерпан.') : 'Ведущий готовит конвейер и боезапас.'}</div>`}
        </footer>
        ${ammoDistributed && !selection.battleStarted ? `
          <div class="modal-backdrop category-battle-backdrop" id="category-battle-backdrop">
            <section class="modal-card category-battle-modal" role="dialog" aria-modal="true" aria-labelledby="category-battle-title">
              <div class="modal-header"><h3 id="category-battle-title">⚔️ Да начнётся битва!</h3></div>
              <p class="muted-sm">Боезапас на этот раунд: ведущему — ${hostAmmo}; ${ammoRoster || 'игроков нет.'} Каждый стреляет, пока не израсходует свои патроны, затем ход переходит дальше.</p>
              ${isHost ? `
                ${eligibleStarterIds.length > 1
                  ? `<label class="category-starter-picker"><span>Кто начнёт стрелять?</span><select id="sel-category-starter">${starterOptions}</select></label>`
                  : `<p class="category-starter-picker">Первым стреляет: <strong>${escapeHtml(selectedStarterName)}</strong>.</p>`}
                <button type="button" class="btn btn-gold btn-lg full-w" id="btn-start-category-battle">⚔️ Начать битву</button>
              ` : '<div class="waiting-note">Ждём сигнала ведущего…</div>'}
            </section>
          </div>
        ` : ''}
        ${isHost && this.categoryPassChoiceOpen ? `
          <div class="modal-backdrop" id="category-pass-backdrop">
            <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="category-pass-title">
              <div class="modal-header"><h3 id="category-pass-title">🎁 Кому отдать свой патрон?</h3></div>
              <p class="muted-sm">Получатель стреляет сразу, один дополнительный выстрел. Общее число выстрелов раунда не меняется.</p>
              <div class="btn-row wrap">
                ${v.players.filter((player) => !player.isSpectator && (selection.turnPlayerIds || []).includes(player.id)).map((player) => `
                  <button type="button" class="btn btn-gold" data-pass-shot-to="${escapeHtml(player.id)}">${escapeHtml(player.name)}</button>`).join('')}
                <button type="button" class="btn btn-ghost" id="btn-pass-cancel">Отмена</button>
              </div>
            </section>
          </div>
        ` : ''}
        ${isHost && this.categorySkipChoiceOpen ? `
          <div class="modal-backdrop" id="category-skip-backdrop">
            <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="category-skip-title">
              <div class="modal-header"><h3 id="category-skip-title">⏭️ Пропустить выбор подтем?</h3></div>
              <p class="muted-sm">Выбрано ${count} из ${required}. Можно сыграть только выбранные подтемы или случайно добрать остальные до лимита.</p>
              <div class="btn-row wrap">
                <button type="button" class="btn btn-secondary" id="btn-skip-selected" ${count ? '' : 'disabled'}>Начать только с выбранными (${count})</button>
                <button type="button" class="btn btn-gold" id="btn-skip-all">Начать со всеми (${required})</button>
                <button type="button" class="btn btn-ghost" id="btn-skip-cancel">Вернуться к выбору</button>
              </div>
            </section>
          </div>
        ` : ''}
      </section>
    `;
  }

  _syncCategoryExplosion(selection) {
    const roundIndex = Number(selection.roundIndex) || 0;
    const shotSeq = Number(selection.shotSeq) || 0;
    const selected = selection.selectedThemeIndexes || [];
    const selectedCount = selected.length;
    const previous = this.categoryShotTracker;

    const releaseExplosionAsset = (explosion) => {
      if (explosion?.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(explosion.objectUrl);
    };
    const clearExplosions = () => {
      for (const timer of this.categoryExplosionTimers.values()) clearTimeout(timer);
      for (const explosion of this.categoryExplosions.values()) releaseExplosionAsset(explosion);
      this.categoryExplosionTimers.clear();
      this.categoryExplosions.clear();
    };

    if (!previous || previous.roundIndex !== roundIndex || shotSeq < previous.shotSeq) {
      clearExplosions();
      this.categoryShotTracker = { roundIndex, shotSeq, selectedCount };
      return;
    }

    const newHit = shotSeq > previous.shotSeq
      && selectedCount > previous.selectedCount
      && selection.lastShotThemeIndex !== null
      && selection.lastShotThemeIndex !== undefined;

    if (newHit) {
      const themeIndex = selection.lastShotThemeIndex;
      clearTimeout(this.categoryExplosionTimers.get(themeIndex));
      const priorExplosion = this.categoryExplosions.get(themeIndex);
      releaseExplosionAsset(priorExplosion);
      const explosion = { roundIndex, shotSeq, themeIndex, objectUrl: null };
      this.categoryExplosions.set(themeIndex, explosion);
      this.categoryExplosionAssetPromise.then((assetBlob) => {
        if (this.categoryExplosions.get(themeIndex) !== explosion) return;
        // A unique Blob URL forces browsers to restart this one-shot APNG on every hit.
        explosion.objectUrl = assetBlob && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(assetBlob)
          : `./packs/media/vfx/category-explosion.png?shot=${roundIndex}-${shotSeq}`;
        this.render();
      });
      const timer = setTimeout(() => {
        if (this.categoryExplosions.get(themeIndex) !== explosion) return;
        this.categoryExplosions.delete(themeIndex);
        this.categoryExplosionTimers.delete(themeIndex);
        releaseExplosionAsset(explosion);
        this.render();
      }, 980);
      this.categoryExplosionTimers.set(themeIndex, timer);
    } else if (selectedCount < previous.selectedCount) {
      // Если ведущий отменил последний выстрел, остановить только взрыв снятой мишени.
      for (const [themeIndex, explosion] of this.categoryExplosions) {
        if (explosion.roundIndex === roundIndex && !selected.includes(themeIndex)) {
          clearTimeout(this.categoryExplosionTimers.get(themeIndex));
          this.categoryExplosionTimers.delete(themeIndex);
          this.categoryExplosions.delete(themeIndex);
          releaseExplosionAsset(explosion);
        }
      }
    }

    this.categoryShotTracker = { roundIndex, shotSeq, selectedCount };
  }

  _renderBoardStage(v) {
    const b = v.board;
    if (!b) return '';
    const isHost = this.role === 'host';
    const isMyChooseTurn = this.role === 'player' && !this.isSpectator && v.chooserId === this.playerId;
    const canClickCells = isHost || isMyChooseTurn;
    const chooser = v.players.find((p) => p.id === v.chooserId);

    const maxCols = Math.max(1, ...b.themes.map((t) => t.cells.length));

    return `
      <div class="board-wrapper">
        <div class="board-Prompt-bar">
          ${chooser
            ? (isMyChooseTurn
                ? `<span class="turn-highlight mine">👑 ВАШ ВЫБОР! Нажмите на любую ячейку с очками</span>`
                : `<span>Выбирает вопрос: <strong class="gold-text">👑 ${avatarMarkup(chooser.avatar, 'inline-player-avatar')} ${escapeHtml(chooser.name)}</strong></span>`)
            : `<span>Ведущий выбирает вопрос на табло</span>`
          }
          ${isHost ? `<button class="btn btn-tiny-outline" id="btn-skip-round">Следующий этап →</button>` : ''}
        </div>
        <div class="actions-row">${this._renderEventPanel(v, isHost, true)}</div>

        <div class="si-board-grid" style="--cols: ${maxCols}">
          ${b.themes.map((theme, tIdx) => `
            <div class="si-theme-cell">${escapeHtml(theme.name)}</div>
            ${theme.cells.map((cell, qIdx) => {
              if (cell.played && !cell.selected) {
                return `<div class="si-price-cell played" aria-disabled="true"></div>`;
              }
              let secretIcons = '';
              if (isHost) {
                if (cell.hostHintModifier && MODIFIER_CATALOG[cell.hostHintModifier]) {
                  secretIcons += MODIFIER_CATALOG[cell.hostHintModifier].icon;
                }
                if (cell.hostHintType === 'cat') secretIcons += '🐈';
                else if (cell.hostHintType === 'auction') secretIcons += '🔨';
                else if (cell.hostHintType === 'noRisk') secretIcons += '🛡️';
              }
              if (cell.ward) secretIcons += '👁️';
              // Квадрат варда у вскрывшего игрока: иконка пакости на клетке, видна только ему
              const wardMark = cell.wardIcon ? `<span class="ward-cell-mark" title="${escapeHtml(cell.wardTitle || '')}" aria-hidden="true">${escapeHtml(cell.wardIcon)}</span>` : '';
              return `
                <button type="button"
                  class="si-price-cell ${cell.selected ? 'selected-preview' : ''} ${cell.wardIcon ? 'has-ward' : ''} ${canClickCells && !cell.selected ? 'clickable' : 'readonly'}"
                  ${canClickCells && !cell.selected ? `data-cell="${theme.themeIndex ?? tIdx}:${qIdx}"` : 'disabled'}>
                  <span class="price-digits">${cell.cost}</span>
                  ${wardMark}
                  ${secretIcons ? `<span class="host-cell-secret" title="Секрет ячейки (видно только ведущему)">${secretIcons}</span>` : ''}
                </button>
              `;
            }).join('')}
            ${Array.from({ length: Math.max(0, maxCols - theme.cells.length) }, () => '<div class="si-cell-pad" aria-hidden="true"></div>').join('')}
          `).join('')}
        </div>
      </div>
    `;
  }

  /**
   * Веер карт шулера (референс — анимация Dribbble «Choose a card»):
   * стопка раскрывается веером, центральная карта переворачивается лицом,
   * и на ней виден выпавший модификатор. Кадры держатся до конца сцены.
   */
  _renderShufflerFan(ms, { stayOnScreen = false, clickable = false } = {}) {
    const drawnKind = ms?.drawnKind || null;
    const drawn = drawnKind && MODIFIER_CATALOG[drawnKind];
    const revealed = Boolean(drawn);
    // После переворота лишние карты слетают вниз, а вытянутая остаётся одна.
    const collapsed = revealed && stayOnScreen;
    // Ключ сцены: по нему DOM пересобирается ровно один раз — на перевороте,
    // поэтому анимация веера и «слёт» карт проигрываются от начала.
    const stageKey = revealed ? `revealed-${drawnKind}` : 'fan';
    // Лицом открывается карта, которую игрок выбрал кликом (по умолчанию — центральная).
    const pick = this._shufflerPick && this._shufflerPick.actorId === ms?.actorId ? this._shufflerPick.index : 2;
    const chosen = revealed ? pick : 2;
    const cards = [-2, -1, 0, 1, 2].map((offset, slot) => {
      const isCenter = slot === chosen;
      const rot = offset * 11;
      const lift = Math.abs(offset) * 9;
      const face = isCenter && drawn
        ? `<span class="scard-face">
             <span class="scard-icon">${escapeHtml(drawn.icon)}</span>
             <span class="scard-name">${escapeHtml(drawn.shortName.split('(')[0].trim())}</span>
           </span>`
        : '';
      return `
        <div class="scard ${isCenter ? 'scard-center' : ''} ${revealed && isCenter ? 'is-chosen' : ''}" data-pick="${slot}" style="--rot:${rot}deg; --lift:${lift}px; --i:${Math.abs(offset)}; z-index:${5 - Math.abs(offset)}" aria-hidden="${isCenter ? 'false' : 'true'}">
          <div class="scard-inner">
            <span class="scard-shirt"></span>
            ${face}
          </div>
        </div>`;
    }).join('');

    return `
      <div class="shuffler-stage ${revealed ? 'is-revealed' : ''} ${collapsed ? 'is-collapsed' : ''} ${clickable ? 'is-clickable' : ''}" data-shuffler-stage="${stageKey}" role="img"
        ${clickable ? `tabindex="0" data-shuffler-draw="${escapeHtml(ms.actorId || '')}" role="button" aria-label="Вытянуть карту из веера"` : ''}
        aria-label="${revealed ? `Выпала карта: ${escapeHtml(drawn.shortName)}` : 'Колода раскрывается веером'}">
        <div class="shuffler-fan">${cards}</div>
        ${revealed ? `<div class="shuffler-reveal">Перевёрнутая карта: <b>${escapeHtml(drawn.badge)}</b></div>` : ''}
      </div>
    `;
  }

  // --- Сцена: Розыгрыш пакостного модификатора (все 7 видов!) ---

  // Барабан слот-машины: три колонки символов. Анимация прокрутки — только при
  // первом показе результата (по seq), чтобы повторные перерисовки не дёргали барабан.
  _renderWardRevealStage(v) {
    const wr = v.wardReveal;
    if (!wr) return '';
    const actor = v.players.find((p) => p.id === wr.actorId);
    const name = actor ? actor.name : 'Ведущий';
    const canAct = this.role === 'host' || (this.role === 'player' && !this.isSpectator && wr.actorId === this.playerId);
    const items = Array.isArray(wr.items) ? wr.items : null;
    let body;
    if (!items) {
      body = `<p class="waiting-note">${escapeHtml(name)} смотрит пакости рядом с вопросом…</p>`;
    } else if (items.length === 0) {
      body = '<p class="muted-sm">Рядом с этим вопросом пакостей нет.</p>';
    } else {
      const grid = Array.isArray(wr.grid) ? wr.grid : null;
      const tiles = grid ? `<div class="ward-grid" role="img" aria-label="Квадрат 3 на 3 вокруг вопроса">${(() => {
        let k = 0;
        return grid.map((cell) => {
          if (cell?.center) return '<div class="ward-tile is-center"><span class="ward-tile-icon">?</span><small>вопрос</small></div>';
          if (!cell) return '<div class="ward-tile is-empty"></div>';
          const delay = k++ * 110;
          return `<div class="ward-tile has-mod" style="animation-delay:${delay + 180}ms" title="${escapeHtml(cell.title)} · ${escapeHtml(cell.themeName)} · ${formatScore(cell.cost)}"><span class="ward-tile-icon" aria-hidden="true">${escapeHtml(cell.icon || '😈')}</span><small>${escapeHtml(cell.title)}</small></div>`;
        }).join('');
      })()}</div>` : '';
      body = `${tiles}<ul class="ward-list">${items.map((it) => `
        <li><span class="ward-icon" aria-hidden="true">${escapeHtml(it.icon || '😈')}</span>
          <span><strong>${escapeHtml(it.title)}</strong> · ${escapeHtml(it.themeName)} · ${formatScore(it.cost)}</span></li>`).join('')}</ul>`;
    }
    const action = canAct && items
      ? '<div class="slot-actions"><button class="btn btn-gold btn-lg" data-ward-ack>👁️ Понятно, к вопросу</button></div>'
      : (canAct ? '' : `<p class="waiting-note">Ждём, пока ${escapeHtml(name)} посмотрит…</p>`);
    return `
      <div class="special-event-card ward-card tone-amber">
        <div class="panel-tag">👁️ ВАРД</div>
        <h2>Что рядом с этим вопросом</h2>
        <p class="special-sub">Все пакости в квадрате 3×3 вокруг вопроса</p>
        ${body}
        ${action}
      </div>`;
  }

  _renderSlotMachineStage(v) {
    const ss = v.slotState;
    if (!ss) return '';
    const symbols = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'];
    const actor = v.players.find((p) => p.id === ss.actorId);
    const name = actor ? actor.name : 'Ведущий';
    const balance = Math.max(0, Math.floor(Number(actor?.score) || 0));
    const canAct = (this.role === 'player' && !this.isSpectator && ss.actorId === this.playerId)
      || (this.role === 'host' && ss.actorId === '__host__');
    const animate = ss.status === 'result' && this._slotShownSeq !== ss.seq;
    if (ss.status === 'result') this._slotShownSeq = ss.seq;

    const reel = (i) => {
      const finalIdx = ss.reels ? Math.max(0, symbols.indexOf(ss.reels[i])) : 0;
      const idx = ss.reels ? 12 + finalIdx : 0;
      const strip = [];
      for (let c = 0; c < 3; c += 1) for (const s of symbols) strip.push(`<span>${s}</span>`);
      return `<div class="slot-reel"><div class="slot-strip ${animate ? 'is-spinning' : (ss.reels ? 'is-final' : 'is-idle')}"
        style="--slot-final:calc(var(--slot-cell) * ${-idx});animation-delay:${i * 0.3}s">${strip.join('')}</div></div>`;
    };

    let resultLine = '';
    if (ss.status === 'choose') {
      resultLine = `${escapeHtml(name)} решает: поставить очки, крутить или отказаться.`;
    } else if (ss.status === 'bet') {
      resultLine = `Ставка: <b>${formatScore(ss.stake)}</b>. Крутим барабан?`;
    } else if (ss.status === 'result') {
      if (ss.outcome === 'triple') resultLine = `🎉 Тройка! Ставка ×3: <b>+${formatScore(ss.delta)}</b>`;
      else if (ss.outcome === 'pair') resultLine = `Два одинаковых — ставка <b>${formatScore(ss.stake)}</b> возвращается.`;
      else resultLine = `💸 Мимо! Ставка <b>${formatScore(ss.stake)}</b> сгорает.`;
      if (ss.questionPassed) resultLine += '<br>Вопрос уходит другому игроку.';
    }

    let controls = '';
    if (canAct && ss.status === 'choose' && balance < 1) {
      // Очков нет: ставки не будет. Модификатор пропускается, вопрос остаётся у этого игрока.
      controls = `
        <p class="slot-result-line">Очков нет, ставка невозможна.</p>
        <div class="slot-actions">
          <button class="btn btn-gold btn-lg" data-slot-action="refuse">⏭️ Пропустить и отвечать</button>
        </div>`;
    } else if (canAct && ss.status === 'choose') {
      controls = `
        <label class="slot-stake-label">Ставка (1–${formatScore(balance)})
          <input type="number" id="slot-stake" min="1" max="${balance}" step="1" inputmode="numeric"
            value="${Math.min(100, balance) || ''}">
        </label>
        <div class="slot-actions">
          <button class="btn btn-gold" data-slot-action="bet">🪙 Поставить</button>
          <button class="btn" data-slot-action="refuse">🙅 Отказаться и отвечать на вопрос</button>
        </div>`;
    } else if (canAct && ss.status === 'bet') {
      controls = `<div class="slot-actions"><button class="btn btn-gold btn-lg" data-slot-action="spin">🎰 Крутить</button></div>`;
    } else if (canAct && ss.status === 'result') {
      controls = `<div class="slot-actions"><button class="btn btn-gold btn-lg" data-slot-action="continue">➡️ Дальше: вопрос</button></div>`;
    } else {
      controls = `<p class="waiting-note">Ждём решение игрока ${escapeHtml(name)}…</p>`;
    }

    return `
      <div class="special-event-card slot-machine-card tone-amber">
        <div class="panel-tag">🎰 МОДИФИКАТОР ВОПРОСА</div>
        <div class="np-badge">🎰 СЛОТ-МАШИНА</div>
        <h2>Рискнём очками на барабане?</h2>
        <p class="special-sub">
          ${actor ? `Игрок <strong class="gold-text">${avatarMarkup(actor.avatar, 'inline-player-avatar')} ${escapeHtml(name)}</strong>` : 'Ведущий'}
          · Счёт: <b>${formatScore(balance)}</b>
        </p>
        <div class="slot-machine ${escapeHtml(ss.status)}">
          <div class="slot-window">${[0, 1, 2].map(reel).join('')}</div>
        </div>
        <p class="slot-result-line">${resultLine}</p>
        ${controls}
      </div>`;
  }

  _renderNothingPersonalStage(v) {
    const ms = v.modifierState;
    if (!ms) return '';
    if (ms.kind === 'nothing_personal' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.scoreZeroBlastAssetPromise ||= fetch(new URL('../packs/media/vfx/score-zero-impact.webp?v=score-zero-v3', import.meta.url))
        .then((response) => response.ok ? response.blob() : null)
        .catch(() => null);
    }
    const meta = MODIFIER_CATALOG[ms.kind] || MODIFIER_CATALOG.nothing_personal;
    const actor = v.players.find((p) => p.id === ms.actorId);
    const isSoloHostChoice = this.role === 'host' && ms.actorId === '__host__' && !v.players.some((player) => !player.isSpectator);
    const isMyChoice = this.role === 'player' && !this.isSpectator && ms.actorId === this.playerId;
    // Ведущий тоже может выбрать жертву за игрока (кроме шулера: там жертву не выбирают).
    const isHostPick = this.role === 'host' && !isSoloHostChoice && Boolean(actor) && meta.id !== 'shuffler';
    const canDecide = (isMyChoice || isSoloHostChoice || isHostPick) && !ms.resolving;
    // Шулер: карту тянет тот, кем выпал модификатор, — жертву не выбирают.
    // Исключение — «Грабёж»: только он позволяет выбрать соперника.
    const selfDraw = meta.id === 'shuffler';
    const drawnMeta = ms.drawnKind ? MODIFIER_CATALOG[ms.drawnKind] : null;
    // Жертву выбирают только у «Грабежа»: он единственный бьёт по сопернику.
    const needsVictim = Boolean(selfDraw && ms.drawnKind === 'score_steal' && v.players.length >= 2);

    const targetList = meta.allowSelf
      ? v.players
      : (v.players.length >= 2 ? v.players.filter((p) => p.id !== ms.actorId) : v.players);

    const renderTargetPreview = (p) => {
      if (meta.id === 'nothing_personal') {
        return `Было: <b>${formatScore(p.score)}</b> → Станет: <b class="zero-tag">0</b>`;
      }
      if (meta.id === 'score_steal') {
        const minSteal = Math.max(100, Math.round((v.questionView?.nominalCost || 200) * 0.4 / 50) * 50);
        const amt = p.score > 0 ? Math.min(p.score, Math.max(minSteal, Math.round((p.score * 0.25) / 50) * 50)) : minSteal;
        return `Откусим: <b class="zero-tag">−${formatScore(amt)}</b> к вам!`;
      }
      if (meta.id === 'mute_player') {
        return `Счёт: <b>${formatScore(p.score)}</b> · 🤐 Без кнопки`;
      }
      if (meta.id === 'upside_down') {
        return `Счёт: <b>${formatScore(p.score)}</b> · 🙃 Экран 180°`;
      }
      if (meta.id === 'mud_screen') {
        return `Счёт: <b>${formatScore(p.score)}</b> · 🧽 8 протирок`;
      }
      if (meta.id === 'runaway_buzzer') {
        return `Счёт: <b>${formatScore(p.score)}</b> · 🤡 3 уворота`;
      }
      if (meta.id === 'shuffler') {
        return `Счёт: <b>${formatScore(p.score)}</b> · 🃏 Карта из колоды`;
      }
      if (meta.id === 'cursed_mark') {
        const isSelf = p.id === ms.actorId;
        return isSelf ? `🎲 НА СЕБЯ: <b>+2× куш / −2× штраф</b>` : `На соперника: <b>+2× / −2×</b>`;
      }
      return `Счёт: <b>${formatScore(p.score)}</b>`;
    };

    return `
      <div class="special-event-card np-theme tone-${escapeHtml(meta.tone || 'crimson')}">
        <div class="panel-tag">🎲 МОДИФИКАТОР ВОПРОСА</div>
        <div class="np-badge">${escapeHtml(meta.badge)}</div>
        <h2>${escapeHtml(meta.title)}</h2>
        <p class="special-sub">
          ${actor
            ? `Игрок <strong class="gold-text">${avatarMarkup(actor.avatar, 'inline-player-avatar')} ${escapeHtml(actor.name)}</strong> вытянул пакость перед вопросом <b>«${escapeHtml(v.questionView?.themeName || '')}» (${formatScore(v.questionView?.nominalCost || 0)})</b>!<br>${escapeHtml(meta.desc)}`
            : isSoloHostChoice ? `Ведущий играет соло — модификатор можно пропустить.<br>${escapeHtml(meta.desc)}` : escapeHtml(meta.desc)}
        </p>

        ${meta.id === 'shuffler' ? this._renderShufflerFan(ms, {
          // Шулер всегда бьёт по тянувшему: после переворота карты остальные слетают вниз.
          stayOnScreen: Boolean(ms.drawnKind),
          clickable: canDecide && !ms.drawnKind && !ms.revealedCard,
        }) : ''}
        ${ms.resolving ? `
          <div class="waiting-note np-pulse">🔥 Снаряд уже летит к жертве. Счёт обнулится после взрыва.</div>
        ` : selfDraw ? `
          <div class="shuffler-hint ${canDecide ? '' : 'is-waiting'}">
            ${!ms.drawnKind
              ? (canDecide ? '👆 Коснись карты, чтобы вытянуть её из веера' : `${escapeHtml(actor?.name || 'Игрок')} тянет карту из веера…`)
              : (needsVictim
                ? `Вытянулась «${escapeHtml(drawnMeta.badge)}» — выбери, у кого заберём очки:`
                : 'Колода перевёрнута — пакость легла на тебя. Вопрос откроется сам.')}
          </div>
          ${needsVictim ? `
          <div class="target-players-grid">
            ${targetList.map((p) => `
              <button type="button" class="target-player-btn np-victim-btn" data-np-target="${escapeHtml(p.id)}">
                <span class="tp-avatar">${avatarMarkup(p.avatar, 'target-avatar-image')}</span>
                <span class="tp-name">${escapeHtml(p.name)}</span>
                <span class="np-score-preview">${renderTargetPreview(p)}</span>
                <span class="np-kill-cta">${escapeHtml(drawnMeta.cta || 'Забрать очки')}</span>
              </button>
            `).join('')}
          </div>` : ''}
        ` : canDecide ? isSoloHostChoice ? `
          <div class="solo-modifier-skip">
            <p class="muted-sm">Целей нет — пропустите модификатор кнопкой ниже и переходите к вопросу.</p>
            ${this.engine?.canSkipModifier?.('__host__') ? '' : '<button type="button" class="btn btn-secondary btn-lg" data-np-target="__spare__">⏭️ Пропустить модификатор</button>'}
          </div>
        ` : `
          ${isHostPick ? `
          <div class="host-pick-note">🎙️ Вы ведущий — можете сами выбрать, кому достанется пакость игрока <strong>${escapeHtml(actor.name)}</strong>. Кто нажмёт первым — тот и решил.</div>
          ` : ''}
          <div class="target-players-grid">
            ${targetList.map((p) => `
              <button type="button" class="target-player-btn np-victim-btn" data-np-target="${escapeHtml(p.id)}">
                <span class="tp-avatar">${avatarMarkup(p.avatar, 'target-avatar-image')}</span>
                <span class="tp-name">${escapeHtml(p.name)}${p.id === ms.actorId ? (isHostPick ? ' (сам себе)' : ' (Вы!)') : ''}</span>
                <span class="np-score-preview">${renderTargetPreview(p)}</span>
                <span class="np-kill-cta">${escapeHtml(meta.cta)}</span>
              </button>
            `).join('')}
          </div>

          ${isHostPick ? '' : `
          <div class="mt-md">
            <button type="button" class="btn btn-secondary btn-lg" data-np-target="__spare__">
              😇 Пощадить всех и сразу открыть вопрос
            </button>
          </div>`}
        ` : `
          <div class="waiting-note np-pulse">
            😨 Затаили дыхание! Сейчас <strong>${escapeHtml(actor?.name || 'выбирающий')}</strong> или ведущий выбирает жертву для пакости «${escapeHtml(meta.badge)}»…
          </div>
        `}
      </div>
    `;
  }

  // --- Сцена: Кот в мешке ---

  _renderCatSelectStage(v) {
    const cs = v.catState;
    if (!cs) return '';
    const isHost = this.role === 'host';
    const isGiver = this.role === 'player' && cs.giverId === this.playerId;
    const canPick = isHost || isGiver;
    const giver = v.players.find((p) => p.id === cs.giverId);

    const eligibleTargets = v.players.length >= 2
      ? v.players.filter((p) => p.id !== cs.giverId)
      : v.players;

    const activeCost = this.drafts.catChoiceCost || cs.chosenCost;

    return `
      <div class="special-event-card cat-theme">
        <div class="special-badge">🐈 КОТ В МЕШКЕ!</div>
        <h2>Нельзя отвечать самому — отдайте вопрос другу!</h2>
        <p class="special-sub">
          Секретная тема: <strong class="gold-text">«${escapeHtml(cs.secretTheme)}»</strong>
          ${!cs.costOptions ? ` · Цена вопроса: <strong>${cs.chosenCost}</strong>` : ''}
        </p>

        ${cs.costOptions && canPick ? `
          <div class="cost-choice-row">
            <span>Выберите стоимость Кота:</span>
            ${cs.costOptions.map((c) => `
              <button class="btn btn-sm ${activeCost === c ? 'btn-gold' : 'btn-secondary'}" data-cat-cost="${c}">${c}</button>
            `).join('')}
          </div>
        ` : ''}

        ${canPick ? `
          <div class="target-players-grid">
            ${eligibleTargets.length > 0 ? eligibleTargets.map((p) => `
              <button class="target-player-btn" data-cat-target="${escapeHtml(p.id)}">
                <span class="tp-avatar">${avatarMarkup(p.avatar, 'target-avatar-image')}</span>
                <span class="tp-name">${escapeHtml(p.name)}</span>
                <span class="tp-score">${formatScore(p.score)}</span>
              </button>
            `).join('') : `
              <button class="btn btn-gold btn-lg" data-cat-target="__demo__">Открыть вопрос Кота</button>
            `}
          </div>
        ` : `
          <div class="waiting-note">
            Ждём, кому <strong>${escapeHtml(giver?.name || 'игрок')}</strong> подкинет Кота в мешке…
          </div>
        `}
      </div>
    `;
  }

  // --- Сцена: Вопрос-аукцион ---

  _renderAuctionStage(v) {
    const auc = v.auctionState;
    if (!auc) return '';
    const isHost = this.role === 'host';
    const turnPlayer = v.players.find((p) => p.id === auc.turnPlayerId);
    const highBidder = v.players.find((p) => p.id === auc.highBidderId);
    const isMyTurn = this.role === 'player' && !this.isSpectator && auc.turnPlayerId === this.playerId;

    const myPlayer = v.players.find((p) => p.id === this.playerId);
    const activeBidderObj = isHost ? turnPlayer : myPlayer;
    const minBid = auc.mode === 'sole_bidder'
      ? auc.nominalCost
      : (auc.currentBid === 0 ? auc.nominalCost : auc.currentBid + 100);
    const maxBid = activeBidderObj ? activeBidderObj.score : minBid;
    const currentInputBid = this.drafts.auctionBid || minBid;

    return `
      <div class="special-event-card auction-theme">
        <div class="special-badge">🔨 ВОПРОС-АУКЦИОН!</div>
        <h2>Тема: «${escapeHtml(v.questionView?.themeName || '')}» · Номинал: ${auc.nominalCost}</h2>

        <div class="auction-status-board">
          <div class="auc-stat">
            <span>Текущая ставка</span>
            <strong>${auc.currentBid > 0 ? formatScore(auc.currentBid) : `Старт от ${auc.nominalCost}`} ${auc.isAllIn ? '🔥 ВА-БАНК' : ''}</strong>
          </div>
          <div class="auc-stat">
            <span>Лидер торгов</span>
            <strong>${highBidder ? `${avatarMarkup(highBidder.avatar, 'inline-player-avatar')} ${escapeHtml(highBidder.name)}` : '—'}</strong>
          </div>
        </div>

        ${auc.history?.length ? `
          <div class="auction-log">
            ${auc.history.slice(-4).map((h) => `<span class="auc-log-chip">${escapeHtml(h.text)}</span>`).join('')}
          </div>
        ` : ''}

        ${auc.mode === 'auto_nominal' ? `
          <p class="muted-sm">Ни у кого нет ${auc.nominalCost} очков для повышения ставки — играет выбирающий за номинал!</p>
          ${(isHost || isMyTurn) ? `<button class="btn btn-gold btn-lg" id="btn-auc-auto-open">Открыть вопрос за ${auc.nominalCost}</button>` : ''}
        ` : (isMyTurn || isHost) && turnPlayer ? `
          <div class="auction-controls-box">
            <div class="turn-banner">
              Ход в торгах: <strong>${avatarMarkup(turnPlayer.avatar, 'inline-player-avatar')} ${escapeHtml(turnPlayer.name)}</strong> (в банке: ${formatScore(turnPlayer.score)})
            </div>
            <div class="bid-input-row">
              ${!auc.isAllIn && minBid < maxBid ? `
                <input type="number" step="100" min="${minBid}" max="${maxBid}"
                  data-keep-focus="auctionBid" id="inp-auc-bid" value="${currentInputBid}">
                <button class="btn btn-primary" id="btn-auc-bid">Поставить</button>
              ` : ''}
              <button class="btn btn-gold" id="btn-auc-allin">🔥 Ва-банк (${formatScore(maxBid)})</button>
              ${auc.mode === 'bidding' ? `<button class="btn btn-secondary" id="btn-auc-pass">Пас</button>` : ''}
            </div>
          </div>
        ` : `
          <div class="waiting-note">
            Сейчас делает ставку <strong>${escapeHtml(turnPlayer?.name || 'соперник')}</strong>…
          </div>
        `}

        ${isHost && v.players.length > 0 ? `
          <details class="host-auc-override">
            <summary>⚡ Быстро назначить победителя торгов вручную (голосом)</summary>
            <div class="override-inline">
              <select id="sel-force-auc-player">
                ${v.players.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === (auc.highBidderId || v.chooserId) ? 'selected' : ''}>${escapeHtml(p.name)} (${p.score})</option>`).join('')}
              </select>
              <input type="number" step="100" id="inp-force-auc-stake" value="${Math.max(auc.nominalCost, auc.currentBid || auc.nominalCost)}">
              <button class="btn btn-sm btn-gold" id="btn-force-auc-go">Открыть вопрос</button>
            </div>
          </details>
        ` : ''}
      </div>
    `;
  }

  // --- Сцена: БОЛЬШОЕ ОКНО ВОПРОСА! ---

  _renderQuestionStage(v) {
    const qv = v.questionView;
    const rt = qv?.runtime;
    if (!qv || !rt) return '';

    const isHost = this.role === 'host';
    const responder = v.players.find((p) => p.id === rt.activeResponderId);
    const curse = v.activeCurse;
    const isRevealed = rt.substate === 'revealed';
    const noOneAnswered = isRevealed && !rt.lastJudgment;
    const openingQuestion = this.lastAnimatedQuestionKey !== qv.questionKey;
    if (openingQuestion) this.lastAnimatedQuestionKey = qv.questionKey;
    const isCursedVictim = this.role === 'player' && !this.isSpectator
      && (curse?.targetForViewer === true || String(curse?.targetId || '') === String(this.playerId))
      && !isRevealed;

    const isUpsideDownMe = isCursedVictim && curse.kind === 'upside_down';
    const mudWipesRequired = curse?.wipesRequired || 8;
    const mudWipesLeft = (isCursedVictim && curse.kind === 'mud_screen')
      ? Math.max(0, mudWipesRequired - (Number(curse.wipesDone) || 0))
      : 0;

    const badges = [];
    if (qv.modifier && MODIFIER_CATALOG[qv.modifier]) {
      const m = MODIFIER_CATALOG[qv.modifier];
      badges.push(`<span class="q-special-pill np">${escapeHtml(m.icon)} ${escapeHtml(m.badge.replace(/^[^\s]+\s*/, ''))}</span>`);
    }
    const cursedMark = v.cursedMark || (curse?.kind === 'cursed_mark' ? curse : null);
    if (cursedMark?.targetName) {
      badges.push(`<span class="q-special-pill np">${cursedMark.clearedOnCorrect ? '💣 Метка снята — правильный ответ ×2' : `💣 Метка ×2: ${escapeHtml(cursedMark.targetName)} · до верного ответа`}</span>`);
    }
    if (rt.specialKind === 'cat') {
      badges.push('<span class="q-special-pill cat">🐈 Кот в мешке</span>');
    } else if (rt.specialKind === 'auction') {
      badges.push('<span class="q-special-pill auction">🔨 Аукцион</span>');
    } else if (rt.specialKind === 'noRisk') {
      badges.push('<span class="q-special-pill norisk">🛡️ Без риска</span>');
    }

    return `
      <div class="question-stage-layout">
        <div class="question-card giant-question-window ${rt.substate === 'buzzing' ? 'buzz-ready-glow' : ''} ${openingQuestion ? 'question-opening' : ''} ${noOneAnswered ? 'no-answer-revealed' : ''}">
          <div class="question-header">
            <div class="q-theme-title">
              ${badges.join('')}
              <span>${escapeHtml(qv.themeName)}</span>
            </div>
            <div class="question-head-right">
              ${v.timer?.kind && (v.timer.kind !== 'reading' || rt.falseStartRemainingMs > 0) ? `
                <div class="timer-dial-inline ${v.timer.running ? 'running' : 'paused'}" id="live-timer-dial" role="timer" aria-live="off">
                  <span class="timer-dial-halo" aria-hidden="true"></span>
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle class="timer-dial-track" cx="50" cy="50" r="42"></circle>
                    <circle id="live-timer-fill" class="timer-dial-fill" cx="50" cy="50" r="42"></circle>
                    <circle id="live-timer-spark" class="timer-dial-spark" cx="50" cy="50" r="42"></circle>
                  </svg>
                  <span id="live-timer-sec" class="timer-dial-sec">${Math.ceil((v.timer.remainingMs || 0) / 1000)}</span>
                  <span class="timer-dial-ember ember-1" aria-hidden="true"></span>
                  <span class="timer-dial-ember ember-2" aria-hidden="true"></span>
                  <span class="timer-dial-ember ember-3" aria-hidden="true"></span>
                  <span class="timer-dial-caption" id="live-timer-caption">${v.timer.running ? 'осталось' : 'пауза'}</span>
                </div>
              ` : ''}
              <div class="q-cost-badge">${formatScore(qv.effectiveCost)}</div>
            </div>
          </div>

          ${isUpsideDownMe ? `
            <div class="curse-victim-alert">🙃 ПРОКЛЯТИЕ «ВВЕРХ ДНОМ» от ${escapeHtml(curse.actorName)}! Читайте вопрос вверх ногами!</div>
          ` : ''}

          <div class="question-body-wrap">
            <div class="question-body ${isUpsideDownMe ? 'cursed-upside-down' : ''}"
              ${mudWipesLeft > 0 ? `style="filter: blur(${(mudWipesLeft * 2.4).toFixed(1)}px); user-select: none;"` : ''}>
              ${qv.versus ? `
                <div class="versus-grid">
                  ${qv.versus.sides.map((side, index) => `
                    <figure class="versus-side">
                      <img src="${escapeHtml(side.image)}" alt="${escapeHtml(side.caption)}" class="versus-img">
                      <figcaption class="versus-caption">${escapeHtml(side.caption)}</figcaption>
                    </figure>
                    ${index === 0 ? `<div class="versus-middle">${escapeHtml(qv.versus.middle)}</div>` : ''}
                  `).join('')}
                </div>
              ` : ''}
              ${qv.image && !qv.versus ? `
                <div class="q-media-box q-image-box">
                  <img src="${escapeHtml(qv.image)}" alt="Кадр к вопросу" class="q-image zoomable" id="btn-zoom-q-img" title="Нажмите, чтобы развернуть картинку на весь экран">
                  ${qv.videoCredit ? `<a class="audio-credit" href="${escapeHtml(qv.videoSourceUrl || '#')}" target="_blank" rel="noopener">Источник кадра: ${escapeHtml(qv.videoCredit)} ↗</a>` : ''}
                </div>
              ` : ''}

              ${qv.audio ? `
                <div class="studio-audio-card">
                  <div class="audio-visualizer ${this.qAudioPlaying ? 'playing' : ''}" id="q-audio-visualizer">
                    <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
                  </div>
                  <div class="audio-card-info">
                    <div class="audio-card-head-row">
                      <strong>${qv.audioType === 'voice' ? '🎙️ Голосовая загадка — кто говорит?' : (qv.audioType === 'sfx' ? '🔊 Звуковая загадка — угадайте чемпиона!' : (/только мелодия/i.test(qv.themeName) || qv.audio.includes('melody-') ? '🎹 Только мелодия (без слов) — угадайте хит!' : '🎵 Музыкальный вопрос — угадайте трек!'))}</strong>
                      <span class="audio-time-label" id="q-audio-time-label">${this._formatAudioTime(this._audioElapsedForUi())} / ${this._formatAudioTime(this._audioDurationForUi())}</span>
                    </div>
                    <div class="audio-progress-track">
                      <div class="audio-progress-fill" id="q-audio-progress-fill" style="width:${this._audioDurationForUi() ? Math.min(100, (this._audioElapsedForUi() / this._audioDurationForUi()) * 100).toFixed(1) : 0}%"></div>
                    </div>
                    <span class="muted-sm">При нажатии кнопки ответа аудио ставится на паузу</span>
                    <span id="q-audio-status" class="audio-status" role="status" aria-live="polite" ${this.qAudioLoading || this.qAudioError ? '' : 'hidden'}>${escapeHtml(this.qAudioError || (this.qAudioLoading ? 'Загружаю аудиофрагмент…' : ''))}</span>
                    ${(() => {
                      if (!qv.audioCredit) return '';
                      // Подпись источника видна до ответа, поэтому название трека или
                      // героя из неё вырезаем — иначе ответ написан прямо в вопросе.
                      // Полная подпись вернётся после раскрытия ответа.
                      const creditText = qv.answer ? qv.audioCredit : this._redactCredit(qv.audioCredit, qv.audioCreditUrl);
                      const creditUrl = qv.answer ? (qv.audioCreditUrl || '#') : null;
                      const brand = String(qv.audio).startsWith('deezer:') ? '<img src="./packs/media/audio/deezer-brand-logo.png" alt="Deezer" style="height:12px;width:auto;vertical-align:middle;margin-right:4px">' : '';
                      const license = (qv.answer && qv.audioLicense) ? ` · ${escapeHtml(qv.audioLicense)}` : '';
                      return creditUrl
                        ? `<a class="audio-credit" href="${escapeHtml(creditUrl)}" target="_blank" rel="noopener">${brand}Источник: ${escapeHtml(creditText)}${license}</a>`
                        : `<span class="audio-credit">${brand}Источник: ${escapeHtml(creditText)}${license}</span>`;
                    })()}
                  </div>
                  <div class="audio-card-btns">
                    <button type="button" class="btn btn-gold" id="btn-toggle-q-audio">
                      ${this.qAudioPlaying ? '⏸️ Пауза' : (qv.audioType === 'voice' ? '▶️ Прослушать реплику' : '▶️ Включить трек')}
                    </button>
                    <button type="button" class="btn btn-secondary" id="btn-replay-q-audio" title="Включить отрывок сначала">
                      🔁 Сначала
                    </button>
                    <label class="audio-vol-wrap" title="Громкость музыки">
                      <span>🔊</span>
                      <input type="range" id="inp-q-audio-vol" min="0.05" max="1" step="0.05" value="${this.qAudioVolume}">
                    </label>
                  </div>
                </div>
              ` : ''}

              ${qv.videoEmbedUrl && !qv.image ? `
                <div class="q-media-box q-video-embed-box">
                  <iframe class="q-video-embed" src="${escapeHtml(qv.videoEmbedUrl)}" title="Видеофрагмент вопроса" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
                  ${qv.videoCredit ? `<a class="audio-credit" href="${escapeHtml(qv.videoSourceUrl || qv.videoEmbedUrl)}" target="_blank" rel="noopener">${escapeHtml(qv.videoCredit)} ↗</a>` : ''}
                </div>
              ` : qv.video && !qv.image ? `
                <div class="q-media-box">
                  <div class="video-audio-shell" data-video-audio>
                    <video controls autoplay playsinline preload="metadata" src="${escapeHtml(qv.video)}" class="q-video"${this.gameMuted ? ' muted' : ''}
                      data-video-audio-track="${escapeHtml(this._videoAudioFor(qv.video))}"></video>
                    ${this._renderVideoAudioToggle()}
                  </div>
                  ${qv.videoCredit ? `<a class="audio-credit" href="${escapeHtml(qv.videoSourceUrl || '#')}" target="_blank" rel="noopener">Видео: ${escapeHtml(qv.videoCredit)} ↗</a>` : ''}
                </div>
              ` : ''}

              ${qv.difficulty === 'pro' ? '<div class="q-difficulty-badge">🧠 Для профи</div>' : ''}
              <div class="q-text ${qv.runtime?.effects?.party ? 'party-blur' : ''}">${escapeHtml(qv.text)}</div>
            </div>

          </div>

          ${this._renderQuestionHintsZone(v, qv, rt)}

          ${this._renderQuestionStatusBanner(v, qv, rt, responder)}

          ${rt.substate === 'revealed' ? `
            <div class="revealed-answer-banner ${noOneAnswered ? 'no-answer-center' : ''}">
              <div class="ans-label">${qv.answerVideo ? '🎬 ПРОДОЛЖЕНИЕ С МЕСТА ОСТАНОВКИ:' : 'ПРАВИЛЬНЫЙ ОТВЕТ:'}</div>
              ${qv.answerVideo ? `
                <div class="answer-video-frame">
                  <div class="video-audio-shell" data-video-audio>
                    <video controls autoplay playsinline preload="metadata" src="${escapeHtml(qv.answerVideo)}" class="q-video answer-reveal-video"${this.gameMuted ? ' muted' : ''}
                      data-video-audio-track="${escapeHtml(this._videoAudioFor(qv.answerVideo))}"></video>
                    ${this._renderVideoAudioToggle()}
                  </div>
                </div>
              ` : ''}
              <div class="ans-value">${escapeHtml(qv.answer || '')}</div>
              ${qv.answerImage ? `
                <div class="ans-reveal-media">
                  <img loading="lazy" decoding="async" src="${escapeHtml(qv.answerImage)}" alt="Изображение персонажа из ответа" class="ans-reveal-image zoomable" id="btn-zoom-ans-img" title="Нажмите, чтобы увеличить фото ответа">
                </div>
              ` : ''}
              ${qv.comment ? `<div class="ans-comment">💡 ${escapeHtml(qv.comment)}</div>` : ''}
              ${(isHost || this.soloMode) ? `
                <button class="btn btn-gold btn-lg mt-sm" id="btn-back-to-board">
                  Вернуться на табло${isHost ? ' (Пробел)' : ''} →
                </button>
              ` : ''}
            </div>
          ` : ''}
        </div>

        ${isHost ? this._renderHostQuestionPanel(qv, rt, responder) : this._renderPlayerQuestionControls(qv, rt)}
      </div>
    `;
  }

  _renderQuestionHintsZone(v, qv, rt) {
    const h = qv.hints;
    if (!h || !h.enabled) return '';

    const isHost = this.role === 'host';
    const me = (!isHost && this.role === 'player' && !this.isSpectator)
      ? v.players.find((p) => p.id === this.playerId)
      : null;
    const isLocked = me ? Boolean(rt.lockedPlayerIds?.includes(me.id)) : false;
    const canUseLifelines = Boolean(
      me &&
      me.hints &&
      h.playerHintsEnabled &&
      rt.substate !== 'revealed' &&
      !isLocked &&
      (!rt.specialKind || rt.activeResponderId === me.id)
    );

    const hasCursedMarkOnMe = Boolean(
      me &&
      (v.cursedMark?.targetId === me.id || (v.activeCurse?.kind === 'cursed_mark' && v.activeCurse.targetId === me.id))
    );
    const noRiskAlreadySafe = rt.specialKind === 'noRisk' && !hasCursedMarkOnMe;

    const banners = [];
    if (h.publicHintText) {
      banners.push(`
        <div class="hint-banner public-hint">
          <span class="hint-chip">💡 ПОДСКАЗКА ВЕДУЩЕГО ДЛЯ ВСЕХ</span>
          <div class="hint-body">${escapeHtml(h.publicHintText)}</div>
        </div>
      `);
    }
    if (!h.publicHintText && h.myClueText) {
      banners.push(`
        <div class="hint-banner private-hint">
          <span class="hint-chip">💡 ВАША ЛИЧНАЯ НАВОДКА (видите только вы)</span>
          <div class="hint-body">${escapeHtml(h.myClueText)}</div>
        </div>
      `);
    }
    if (h.myLettersMask) {
      banners.push(`
        <div class="hint-banner mask-hint">
          <span class="hint-chip">🔤 МАСКА ОТВЕТА (видите только вы)</span>
          <div class="hint-body hint-mask-code">${escapeHtml(h.myLettersMask)}</div>
        </div>
      `);
    }
    if (h.myShieldActive && rt.substate !== 'revealed') {
      banners.push(`
        <div class="hint-banner shield-hint">
          <span class="hint-chip">🛡️ СТРАХОВКА АКТИВНА</span>
          <div class="hint-body">Если вы ошибётесь на этом вопросе, очки с вас не спишутся (0 вместо минуса)!</div>
        </div>
      `);
    }
    if (h.myNothingPersonalShieldActive) {
      banners.push(`
        <div class="hint-banner private-hint">
          <span class="hint-chip">🛡️ ТАЙНЫЙ ЩИТ АКТИВЕН (видите только вы)</span>
          <div class="hint-body">Следующее «Ничего личного» против вас не обнулит счёт.</div>
        </div>
      `);
    }
    if (isHost && h.hostNothingPersonalShieldPlayers?.length) {
      const protectedNames = h.hostNothingPersonalShieldPlayers
        .map((id) => v.players.find((player) => String(player.id) === String(id))?.name || 'Игрок')
        .join(', ');
      banners.push(`
        <div class="hint-banner private-hint">
          <span class="hint-chip">🛡️ ТАЙНЫЙ ЩИТ (видно только ведущему)</span>
          <div class="hint-body">Защита от следующего «Ничего личного»: ${escapeHtml(protectedNames)}.</div>
        </div>
      `);
    }

    let controlsHtml = '';
    if (canUseLifelines) {
      const clueLeft = me.hints.clue || 0;
      const lettersLeft = me.hints.letters || 0;
      const shieldLeft = me.hints.shield || 0;

      const clueDisabled = clueLeft <= 0 || h.publicHintRevealed || Boolean(h.myClueText);
      const lettersDisabled = lettersLeft <= 0 || Boolean(h.myLettersMask);
      const shieldDisabled = shieldLeft <= 0 || Boolean(h.myShieldChoiceMade) || noRiskAlreadySafe;
      const npShieldDisabled = shieldLeft <= 0 || Boolean(h.myShieldChoiceMade) || Boolean(h.myNothingPersonalShieldActive)
        || rt.substate !== 'answering' || String(rt.activeResponderId) !== String(me.id);

      controlsHtml = `
        <div class="player-hints-toolbar" aria-label="Ваши подсказки">
          <span class="hints-toolbar-label">💡 Подсказки:</span>
          <button type="button" class="btn-lifeline ${h.myClueText ? 'used-now' : ''}" data-use-hint="clue"
            ${clueDisabled ? 'disabled' : ''} title="Показать текстовую наводку только вам">
            💡 Наводка <span class="lifeline-cnt">${clueLeft}</span>
          </button>
          <button type="button" class="btn-lifeline ${h.myLettersMask ? 'used-now' : ''}" data-use-hint="letters"
            ${lettersDisabled ? 'disabled' : ''} title="Открыть первые буквы слов и длину ответа только вам">
            🔤 Первые буквы <span class="lifeline-cnt">${lettersLeft}</span>
          </button>
          <button type="button" class="btn-lifeline ${h.myShieldActive ? 'used-now' : ''}" data-use-hint="shield"
            ${shieldDisabled ? 'disabled' : ''} title="Обычная защита: при ошибке на этом вопросе не теряете очки">
            🛡️ От ошибки <span class="lifeline-cnt">${shieldLeft}</span>
          </button>
          <button type="button" class="btn-lifeline ${h.myNothingPersonalShieldActive ? 'used-now' : ''}" data-use-hint="shield_np"
            ${npShieldDisabled ? 'disabled' : ''} title="Тайная защита от следующего «Ничего личного»: текущий ответ сразу считается неправильным и списывается цена клетки">
            🕶️ Тайный щит от «Ничего личного» <span class="lifeline-cnt">${shieldLeft}</span>
          </button>
        </div>
      `;
    }

    if (banners.length === 0 && !controlsHtml) return '';
    return `
      <div class="question-hints-zone">
        ${banners.join('')}
        ${controlsHtml}
      </div>
    `;
  }

  _renderQuestionStatusBanner(v, qv, rt, responder) {
    if (rt.substate === 'reading' || rt.substate === 'special_reading') return '';
    if (rt.substate === 'buzzing') {
      return `
        <div class="q-live-status buzzing">
          🟢 КНОПКА ОТКРЫТА — МОЖНО ОТВЕЧАТЬ!
          ${rt.lastJudgment && !rt.lastJudgment.correct
            ? `<span class="prev-miss-chip">${rt.lastJudgment.shieldSaved ? '🛡️' : '❌'} ${escapeHtml(rt.lastJudgment.name)} (${rt.lastJudgment.delta})</span>`
            : ''}
        </div>
      `;
    }
    if ((rt.substate === 'answering' || rt.substate === 'special_answering') && responder) {
      const respHasShield = Boolean(qv.hints?.shieldUsedBy?.includes(responder.id));
      return `
        <div class="responder-spotlight">
          <div class="resp-main">
            <span class="resp-avatar">${avatarMarkup(responder.avatar, 'responder-avatar-image')}</span>
            <div>
              <div class="resp-title">Отвечает: <strong>${escapeHtml(responder.name)}</strong>
                ${respHasShield ? `<span class="reaction-chip">🛡️ Страховка 0−</span>` : ''}
                ${rt.reactionMs ? `<span class="reaction-chip">⚡ ${(rt.reactionMs / 1000).toFixed(2)} с</span>` : ''}
              </div>
              ${rt.submittedText
                ? `<div class="submitted-answer-bubble">💬 «${escapeHtml(rt.submittedText)}»</div>`
                : `<div class="muted-sm">Говорите ответ в голос или напишите текстом…</div>`}
            </div>
          </div>
          ${rt.lateBuzzes?.length ? `
            <div class="late-buzz-row">
              Чуть позже нажали:
              ${rt.lateBuzzes.map((lb) => `<span>${escapeHtml(lb.name)} (+${(lb.deltaMs / 1000).toFixed(2)} с)</span>`).join(' · ')}
            </div>
          ` : ''}
        </div>
      `;
    }
    if (rt.substate === 'revealed' && rt.lastJudgment) {
      return `
        <div class="q-live-status ${rt.lastJudgment.correct ? 'correct' : 'wrong'}">
          ${rt.lastJudgment.correct
            ? `✅ Красавчик! Верно ответил ${escapeHtml(rt.lastJudgment.name)} (+${formatScore(rt.lastJudgment.delta)})!`
            : `❌ Никто не дал точного ответа`}
        </div>
      `;
    }
    return '';
  }

  _renderHostQuestionPanel(qv, rt) {
    if (rt.substate === 'revealed') return '';
    const judgeWaitMs = Math.max(0, (rt.judgeAvailableAt || 0) - Date.now());
    return `
      <div class="host-control-bar">
        <div class="host-secret-answer">
          <span class="secret-tag">🔒 Правильный ответ (видно только ведущему):</span>
          <strong>${escapeHtml(qv.answer || '')}</strong>
          ${qv.comment ? `<div class="secret-comment">💬 ${escapeHtml(qv.comment)}</div>` : ''}
          ${qv.hints?.enabled && qv.hints?.hostHintPreview ? `
            <div class="secret-comment host-hint-preview">
              💡 Подсказка ${qv.hints.publicHintRevealed ? '(открыта всем)' : '(скрыта)'}: ${escapeHtml(qv.hints.hostHintPreview)}
            </div>
          ` : ''}
        </div>

        <div class="host-judge-buttons">
          ${rt.substate === 'final_answer' || rt.substate === 'final_review' ? `
            <div class="final-answer-host">
              <span class="secret-tag">🗳️ Окончательные ответы (${(rt.finalAnswer?.answers || []).length})</span>
              ${(rt.finalAnswer?.answers || []).length === 0 ? `
                <p class="final-answer-empty">Пока никто не написал. Окно закроется само — или закройте вручную.</p>
              ` : (rt.finalAnswer?.answers || []).map((a) => `
                <div class="final-answer-row ${a.judged === true ? 'ok' : a.judged === false ? 'no' : ''}">
                  <div class="final-answer-row-copy">
                    <strong>${escapeHtml(a.name)}</strong>
                    <span>«${escapeHtml(a.text)}»</span>
                  </div>
                  <div class="final-answer-row-actions">
                    <button class="btn btn-correct btn-sm" data-judge-final="${escapeHtml(a.id)}" data-correct="1">✅ +${formatScore(qv.effectiveCost)}</button>
                    <button class="btn btn-wrong btn-sm" data-judge-final="${escapeHtml(a.id)}" data-correct="0">❌ Мимо</button>
                  </div>
                </div>
              `).join('')}
              <button class="btn btn-secondary btn-sm" id="btn-final-answer-close">Закрыть окно и показать ответ</button>
            </div>
          ` : ''}
          ${rt.substate === 'reading' ? `
            <button class="btn btn-gold btn-lg" id="btn-host-unlock" ${rt.readingReady ? '' : 'disabled'}>
              ${rt.readingReady ? '🔓 Открыть кнопку (Пробел)' : '👀 Игроки читают вопрос…'}
            </button>
          ` : ''}

          ${(rt.substate === 'answering' || rt.substate === 'special_answering') ? `
            <button class="btn btn-correct btn-lg" id="btn-judge-yes" ${judgeWaitMs > 0 ? 'disabled' : ''}>
              ✅ Засчитать (+${formatScore(qv.effectiveCost)}) <kbd>1</kbd>
            </button>
            <button class="btn btn-wrong btn-lg" id="btn-judge-no" ${judgeWaitMs > 0 ? 'disabled' : ''}>
              ❌ Неверно <kbd>2</kbd>
            </button>
            ${judgeWaitMs > 0 ? `<span class="judge-wait-note">⏳ Подождите 1,5 с перед оценкой ответа</span>` : ''}
          ` : ''}

          ${qv.hints?.enabled && !qv.hints?.publicHintRevealed ? `
            <button class="btn btn-secondary btn-sm" id="btn-host-public-hint" title="Открыть подсказку сразу всем игрокам (клавиша H)">
              💡 Подсказка всем <kbd>H</kbd>
            </button>
          ` : ''}

          <button class="btn btn-ghost btn-sm" id="btn-pause-timer" title="Пауза таймера (P)">⏯️ Пауза</button>
          <button class="btn btn-ghost btn-sm" id="btn-skip-question">Показать ответ</button>
        </div>
      </div>
    `;
  }

  _renderPlayerQuestionControls(qv, rt) {
    if (this.isSpectator || rt.substate === 'revealed') return '';

    // Окно «Ваш окончательный ответ»: время на кнопку вышло, но шанс остался.
    const fa = rt.finalAnswer;
    if (fa && (rt.substate === 'final_answer' || rt.substate === 'final_review')) {
      if (rt.substate === 'final_review') {
        return `
          <div class="final-answer-box final-answer-done">
            <div class="final-answer-head">🗳️ Окончательные ответы у ведущего</div>
            <p class="final-answer-hint">Ждём вердикт: правильный ответ получит полные очки, неправильный — без штрафа.</p>
            ${fa.myText ? `<div class="final-answer-mine">Ваш ответ: <strong>«${escapeHtml(fa.myText)}»</strong></div>` : ''}
          </div>
        `;
      }
      return `
        <div class="final-answer-box ${fa.myText ? 'is-sent' : ''}">
          <div class="final-answer-head">✍️ Ваш окончательный ответ</div>
          <p class="final-answer-hint">${fa.myText ? 'Ответ принят. Можно исправить, пока окно открыто.' : 'Время на кнопку истекло, но ответ ещё принимается. Успейте написать!'} <span class="hotkey-inline">Enter — отправить</span></p>
          <form id="form-final-answer" class="answer-input-row">
            <input type="text" data-keep-focus="finalAnswerText" id="inp-final-answer"
              placeholder="Ваш окончательный ответ…"
              value="${escapeHtml(fa.myText || this.drafts.finalAnswerText || '')}">
            <button type="submit" class="btn btn-gold">Отправить</button>
          </form>
          <div class="final-answer-meter">
            <span>Ответов сдано: <strong>${fa.submittedCount || 0}</strong></span>
            <span id="final-answer-countdown">окно закрывается…</span>
          </div>
        </div>
      `;
    }

    const isMeAnswering = rt.activeResponderId === this.playerId &&
      (rt.substate === 'answering' || rt.substate === 'special_answering');
    const isLocked = rt.lockedPlayerIds?.includes(this.playerId);
    // Блокировка за фальстарт: считаем по оставшимся миллисекундам, чтобы
    // расхождение часов клиента и ведущего не растягивало наказание.
    const readableRem = Number(rt.falseStartRemainingMs) || 0;
    const fallbackRem = Number.isFinite(this._falseStartLocalUntil) ? this._falseStartLocalUntil - Date.now() : 0;
    const falseStartRem = Math.max(readableRem, fallbackRem, 0);
    const isFalseStartLocked = falseStartRem > 0;

    if (isMeAnswering) {
      return `
        <div class="player-answer-box">
          <div class="your-turn-shout">🎤 ВАШ ОТВЕТ! Скажите голосом в Discord или напишите здесь:</div>
          <form id="form-player-answer" class="answer-input-row">
            <input type="text" data-keep-focus="answerText" id="inp-player-answer"
              placeholder="Напишите ответ и нажмите Enter…"
              value="${escapeHtml(this.drafts.answerText)}"
              autocomplete="off" spellcheck="false">
            <button type="submit" class="btn btn-gold">Отправить</button>
          </form>
          <div class="answer-hotkey-note">⌨️ Enter — отправить · Esc — вернуться к кнопке · Пробел — жать кнопку</div>
          <button type="button" class="btn btn-secondary btn-sm answer-done-btn" id="btn-player-answer-done">
            🎙️ Закончил отвечать — подождать 1,5 с
          </button>
        </div>
      `;
    }

    if (isFalseStartLocked) {
      const secLeft = Math.max(1, Math.ceil(falseStartRem / 1000));
      const lockTotal = Math.max(1, Number(this.engine?.settings?.falseStartLockSec) || 3);
      return `<div class="buzzer-btn falsestart" role="status" aria-live="polite">
        <span class="fs-timer-dial" aria-hidden="true">
          <svg viewBox="0 0 100 100">
            <circle class="fs-dial-track" cx="50" cy="50" r="42"></circle>
            <circle class="fs-dial-fill" cx="50" cy="50" r="42"
              style="stroke-dasharray:264;stroke-dashoffset:${(264 * (1 - Math.min(1, falseStartRem / (lockTotal * 1000)))).toFixed(1)}"></circle>
          </svg>
          <span class="fs-dial-sec">${secLeft}</span>
        </span>
        <span class="fs-copy">⚡ ФАЛЬСТАРТ! КНОПКА ВЕРНЁТСЯ ЧЕРЕЗ ${secLeft} СЕК…</span>
      </div>`;
    }

    if (rt.substate === 'special_reading') {
      return `<div class="player-passive-note">👀 Прочитайте вопрос — выбранный игрок начнет отвечать после паузы.</div>`;
    }
    if (rt.specialKind) {
      return `<div class="player-passive-note">Сейчас на спецвопрос отвечает выбранный игрок.</div>`;
    }

    const curse = this.view?.activeCurse;
    const isMutedMe = curse?.kind === 'mute_player' && curse.targetId === this.playerId;

    if (isMutedMe) {
      const gagKey = `${this.view?.questionView?.questionKey || ''}:${curse.actorId || ''}:${curse.targetId || ''}`;
      const isNewGag = this.lastMuteGagVfxKey !== gagKey;
      this.lastMuteGagVfxKey = gagKey;
      return `
        <div class="buzzer-btn locked gagged-buzzer ${isNewGag ? 'gagged-enter' : ''}" role="status" aria-disabled="true" aria-label="Кнопка ответа заглушена игроком ${escapeHtml(curse.actorName)}">
          <span class="gagged-copy"><strong>ГОЛОС ЗАПЕЧАТАН</strong><small>${escapeHtml(curse.actorName)} повесил заглушку на вашу кнопку</small></span>
          <span class="gag-seal-vfx" aria-hidden="true">
            <i class="gag-aura"></i><i class="gag-ribbon ribbon-a"></i><i class="gag-ribbon ribbon-b"></i>
            <i class="gag-impact-ring"></i><i class="gag-lock">🔒</i>
            ${Array.from({ length: 8 }, (_, i) => `<i class="gag-spark" style="--gag-angle:${i * 45 + 12}deg;--gag-distance:${30 + (i % 3) * 12}px;--gag-delay:${360 + (i % 4) * 35}ms">✦</i>`).join('')}
          </span>
        </div>
      `;
    }

    if (isLocked) {
      return `<div class="buzzer-btn locked" aria-disabled="true">ВЫ УЖЕ ПРОБОВАЛИ ОТВЕТИТЬ НА ЭТОТ ВОПРОС</div>`;
    }


    const waitingRead = rt.substate === 'reading';
    const someoneElseAnswering = rt.substate === 'answering';
    const isRunawayMe = curse?.kind === 'runaway_buzzer' && curse.targetId === this.playerId && rt.substate === 'buzzing';
    const dodgesLeft = isRunawayMe ? Math.max(0, (curse.dodgesCount || 3) - this.localBuzzerDodges) : 0;
    const hasJumped = Boolean(isRunawayMe && this.localBuzzerDodges > 0 && this.localDodgePoint);
    const point = hasJumped ? this.localDodgePoint : null;
    const dodgeStyle = point
      ? `style="--runaway-from-x:${point.fromX}px;--runaway-from-y:${point.fromY}px;--runaway-mid-x:${point.midX}px;--runaway-mid-y:${point.midY}px;--runaway-x:${point.x}px;--runaway-y:${point.y}px;--runaway-width:${point.width}px;--runaway-from-width:${point.fromWidth}px;"`
      : '';
    const jumpClass = hasJumped ? `runaway-jumped${dodgesLeft === 0 ? ' runaway-returned' : ''}` : '';
    const zoneClass = dodgesLeft > 0 || hasJumped ? 'runaway-zone' : '';

    return `
      <div class="buzzer-zone ${zoneClass}">
        <button type="button" id="btn-big-buzzer" ${dodgeStyle}
          class="buzzer-btn ${waitingRead ? 'armed-wait' : someoneElseAnswering ? 'late-try' : 'ready'} ${dodgesLeft > 0 ? 'runaway-active' : ''} ${jumpClass}">
          <span class="buzzer-main-text">
            ${waitingRead
              ? 'ЖДИТЕ РАМКУ…'
              : someoneElseAnswering
                ? 'ОТВЕЧАЕТ ДРУГОЙ ИГРОК'
                : (this.localBuzzerDodges > 0 && dodgesLeft > 0)
                  ? `🤡 ХОБА, МИМО! ЛОВИ ЕЩЁ ${dodgesLeft} РАЗА!`
                  : 'Я ЗНАЮ! ОТВЕТИТЬ!'}
          </span>
          <span class="buzzer-sub-text">
            ${dodgesLeft > 0 ? '🤡 Проклятие «Убегающая кнопка» активно!' : 'Тапните по кнопке или нажмите ПРОБЕЛ / ENTER'}
          </span>
        </button>
      </div>
    `;
  }

  // --- Сцены Финального раунда ---

  _renderFinalNoPlayersStage(v) {
    const isHost = this.role === 'host';
    return `
      <div class="special-event-card">
        <div class="special-badge">🏆 ПЕРЕД ФИНАЛОМ</div>
        <h2>Ни у кого нет плюсового счёта (все ушли в ноль или минус)!</h2>
        <p class="special-sub">Но вечер портить не будем — ведущий может выдать всем стартовые очки на Финал!</p>
        ${isHost ? `
          <div class="btn-row center">
            <button class="btn btn-gold btn-lg" id="btn-rescue-final">🎁 Выдать всем по 500 очков и сыграть Финал!</button>
            <button class="btn btn-secondary btn-lg" id="btn-end-no-final">Подвести итоги сейчас</button>
          </div>
        ` : `<div class="waiting-note">Ведущий решает судьбу Финального раунда…</div>`}
      </div>
    `;
  }

  _renderFinalThemesStage(v) {
    const fv = v.finalView;
    if (!fv) return '';
    const isHost = this.role === 'host';
    const eliminator = v.players.find((p) => p.id === fv.currentEliminatorId);
    const isMyEliminate = this.role === 'player' && !this.isSpectator && fv.currentEliminatorId === this.playerId;
    const canStrike = isHost || isMyEliminate;

    return `
      <div class="final-stage-card">
        <div class="special-badge">🏆 ФИНАЛ · УБИРАЕМ ТЕМЫ</div>
        <h2>По очереди вычёркиваем страшные темы, пока не останется одна!</h2>
        <p class="special-sub">
          ${isMyEliminate
            ? `<strong class="gold-text">👉 ВАША ОЧЕРЕДЬ! Нажмите на тему, которую хотите вычеркнуть</strong>`
            : `Сейчас тему убирает: <strong>${eliminator ? `${avatarMarkup(eliminator.avatar, 'inline-player-avatar')} ${escapeHtml(eliminator.name)}` : 'Ведущий'}</strong>`}
        </p>

        <div class="final-themes-grid">
          ${fv.themes.map((t) => `
            <button type="button"
              class="final-theme-card ${t.eliminated ? 'eliminated' : canStrike ? 'clickable' : ''}"
              ${!t.eliminated && canStrike ? `data-strike-theme="${t.index}"` : 'disabled'}>
              <span class="ft-title">${escapeHtml(t.name)}</span>
              ${t.eliminated ? `<span class="ft-struck-by">✕ Убрал: ${escapeHtml(t.eliminatedBy)}</span>` : ''}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  _renderFinalBetsStage(v) {
    const fv = v.finalView;
    if (!fv) return '';
    const isHost = this.role === 'host';
    const isFinalist = fv.finalistIds.includes(this.playerId);
    const me = v.players.find((p) => p.id === this.playerId);
    const maxBet = me ? Math.max(1, me.score) : 1;
    const draftBetVal = this.drafts.finalBet || Math.max(1, Math.floor(maxBet / 2));

    return `
      <div class="final-stage-card">
        <div class="special-badge">🔒 ФИНАЛ · СЕКРЕТНЫЕ СТАВКИ</div>
        <h2>Тема финала: <span class="gold-text">«${escapeHtml(fv.chosenThemeName || '')}»</span></h2>

        <div class="finalists-status-pills">
          ${fv.finalistIds.map((id) => {
            const p = v.players.find((x) => x.id === id);
            const done = fv.betStatusByPlayer?.[id];
            return `
              <div class="fin-status-chip ${done ? 'done' : ''}">
                <span>${avatarMarkup(p?.avatar || '', 'inline-player-avatar')} ${escapeHtml(p?.name || '')}</span>
                <strong>${done ? '🔒 Ставка принята' : '⏳ Ставит…'}</strong>
              </div>
            `;
          }).join('')}
        </div>

        ${this.role === 'player' && isFinalist ? (
          fv.myBet !== null ? `
            <div class="locked-confirm-card">
              ✅ Ваша секретная ставка <strong>${formatScore(fv.myBet)}</strong> принята! Ждём остальных…
            </div>
          ` : `
            <div class="bet-form-card">
              <p>У вас <strong>${formatScore(maxBet)}</strong> очков. Сколько ставите?</p>
              <div class="quick-bets-row">
                <button type="button" class="btn btn-sm btn-secondary" data-qbet="1">Минимум (1)</button>
                <button type="button" class="btn btn-sm btn-secondary" data-qbet="${Math.max(1, Math.floor(maxBet * 0.5))}">Половина (${formatScore(Math.max(1, Math.floor(maxBet * 0.5)))})</button>
                ${maxBet > 2 ? `<button type="button" class="btn btn-sm btn-secondary" data-qbet="${maxBet - 1}">Ва-банк − 1 (${formatScore(maxBet - 1)})</button>` : ''}
                <button type="button" class="btn btn-sm btn-gold" data-qbet="${maxBet}">🔥 Ва-банк (${formatScore(maxBet)})</button>
              </div>
              <div class="bid-input-row">
                <input type="number" min="1" max="${maxBet}" data-keep-focus="finalBet" id="inp-final-bet" value="${draftBetVal}">
                <button type="button" class="btn btn-gold btn-lg" id="btn-submit-final-bet">Поставить</button>
              </div>
            </div>
          `
        ) : (!isHost && this.role === 'player' ? `
          <div class="waiting-note">В Финале делают ставки игроки с плюсовым счётом.</div>
        ` : '')}

        ${isHost ? `
          <div class="mt-sm">
            <button class="btn btn-gold" id="btn-host-force-final-q">Открыть финальный вопрос →</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  _renderFinalQuestionStage(v) {
    const fv = v.finalView;
    if (!fv) return '';
    const isHost = this.role === 'host';
    const isFinalist = fv.finalistIds.includes(this.playerId);
    const myAnsLocked = Boolean(fv.myAnswer?.locked);

    return `
      <div class="final-stage-card">
        <div class="special-badge">⏱️ ФИНАЛЬНЫЙ ВОПРОС · «${escapeHtml(fv.chosenThemeName || '')}»</div>

        ${fv.questionImage ? `
          <div class="q-media-box">
            <img loading="lazy" decoding="async" src="${escapeHtml(fv.questionImage)}" alt="Финал" class="q-image">
          </div>
        ` : ''}

        <div class="q-text final-q-text">${escapeHtml(fv.questionText || '')}</div>

        ${fv.publicHintText ? `
          <div class="hint-banner public-hint mt-sm">
            <span class="hint-chip">💡 ПОДСКАЗКА ВЕДУЩЕГО ДЛЯ ВСЕХ</span>
            <div class="hint-body">${escapeHtml(fv.publicHintText)}</div>
          </div>
        ` : ''}

        <div class="finalists-status-pills">
          ${fv.finalistIds.map((id) => {
            const p = v.players.find((x) => x.id === id);
            const done = fv.answerStatusByPlayer?.[id];
            return `
              <div class="fin-status-chip ${done ? 'done' : ''}">
                <span>${avatarMarkup(p?.avatar || '', 'inline-player-avatar')} ${escapeHtml(p?.name || '')}</span>
                <strong>${done ? '✍️ Сдал ответ' : '✍️ Думает (60 сек)…'}</strong>
              </div>
            `;
          }).join('')}
        </div>

        ${this.role === 'player' && isFinalist ? (
          myAnsLocked ? `
            <div class="locked-confirm-card">
              ✅ Ваш ответ <strong>«${escapeHtml(fv.myAnswer?.text || '')}»</strong> принят!
            </div>
          ` : `
            <form id="form-final-answer" class="bet-form-card">
              <label><span>Напишите ваш финальный ответ (у вас целая минута!):</span></label>
              <div class="answer-input-row">
                <input type="text" maxlength="160" data-keep-focus="finalAnswer" id="inp-final-answer"
                  placeholder="Ваш ответ…" value="${escapeHtml(this.drafts.finalAnswer)}">
                <button type="submit" class="btn btn-gold btn-lg">Отправить ответ</button>
              </div>
            </form>
          `
        ) : ''}

        ${isHost ? `
          <div class="host-control-bar mt-sm">
            <div class="host-secret-answer">
              <span class="secret-tag">🔒 Правильный ответ финала:</span>
              <strong>${escapeHtml(fv.correctAnswer || '')}</strong>
              ${fv.hostHintPreview ? `
                <div class="secret-comment host-hint-preview">
                  💡 Подсказка ${fv.publicHintRevealed ? '(открыта всем)' : '(скрыта)'}: ${escapeHtml(fv.hostHintPreview)}
                </div>
              ` : ''}
            </div>
            <div class="host-judge-buttons">
              ${!fv.publicHintRevealed && v.settings?.hintsMode !== 'off' ? `
                <button class="btn btn-secondary btn-sm" id="btn-host-public-hint">💡 Подсказка всем <kbd>H</kbd></button>
              ` : ''}
              <button class="btn btn-gold" id="btn-host-force-reveal">Перейти к открытию ответов →</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  _renderFinalRevealStage(v) {
    const fv = v.finalView;
    if (!fv) return '';
    const isHost = this.role === 'host';
    const currentPid = fv.revealOrder[fv.revealCursor];
    const currentPlayer = v.players.find((p) => p.id === currentPid);

    return `
      <div class="final-stage-card">
        <div class="special-badge">🎭 ФИНАЛ · ПРОВЕРКА ОТВЕТОВ</div>
        <h2>Тема: «${escapeHtml(fv.chosenThemeName || '')}»</h2>
        <p class="muted-sm">${escapeHtml(fv.questionText || '')}</p>

        <div class="final-reveal-cards">
          ${fv.revealOrder.map((pid, idx) => {
            const p = v.players.find((x) => x.id === pid);
            const rd = fv.revealedData?.[pid] || {};
            const isCurrent = idx === fv.revealCursor && fv.revealStep !== 'done';
            return `
              <div class="reveal-player-card ${isCurrent ? 'spotlight' : ''} ${rd.judged ? (rd.correct ? 'judged-ok' : 'judged-bad') : ''}">
                <div class="rpc-head">
                  <span>${avatarMarkup(p?.avatar || '', 'inline-player-avatar')} <strong>${escapeHtml(p?.name || '')}</strong></span>
                  <span class="rpc-score">${formatScore(p?.score || 0)}</span>
                </div>
                <div class="rpc-answer">
                  ${rd.answerOpened
                    ? `Ответ: <strong>«${escapeHtml(rd.answerText || '—')}»</strong>`
                    : `<span class="muted-sm">🔒 Ответ закрыт</span>`}
                </div>
                <div class="rpc-bet">
                  ${rd.judged
                    ? `${rd.correct ? '✅ Верно' : '❌ Мимо'} · Ставка: <strong>${formatScore(rd.bet || 0)}</strong> (${rd.delta >= 0 ? '+' : ''}${formatScore(rd.delta)})`
                    : `<span class="muted-sm">🔒 Ставка скрыта</span>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        ${isHost && !fv.allAnswersOpened && fv.revealStep !== 'done' && fv.revealStep !== 'hidden' ? `
          <div class="btn-row center mt-sm">
            <button class="btn btn-secondary" id="btn-reveal-all-fin-ans-2">📢 Открыть ответы у всех сразу</button>
          </div>
        ` : ''}

        ${fv.revealStep === 'done' ? `
          <div class="revealed-answer-banner mt-sm">
            <div class="ans-label">ПРАВИЛЬНЫЙ ОТВЕТ ФИНАЛА:</div>
            <div class="ans-value">${escapeHtml(fv.correctAnswer || '')}</div>
            ${fv.comment ? `<div class="ans-comment">💡 ${escapeHtml(fv.comment)}</div>` : ''}
            ${(isHost || this.soloMode) ? `<button class="btn btn-gold btn-lg mt-sm" id="btn-show-podium">🏆 Показать победителя!</button>` : ''}
          </div>
        ` : isHost && currentPlayer ? `
          <div class="host-control-bar mt-sm">
            <div class="host-secret-answer">
              <span class="secret-tag">🔒 Правильный ответ:</span>
              <strong>${escapeHtml(fv.correctAnswer || '')}</strong>
            </div>
            <div class="host-judge-buttons">
              ${fv.revealStep === 'hidden' ? `
                <button class="btn btn-gold btn-lg" id="btn-reveal-fin-ans">
                  👁️ Открыть ответ игрока ${escapeHtml(currentPlayer.name)}
                </button>
                <button class="btn btn-secondary btn-lg" id="btn-reveal-all-fin-ans" title="Показать ответы всех финалистов сразу">
                  📢 Открыть ответы у всех
                </button>
              ` : `
                <button class="btn btn-correct btn-lg" id="btn-fin-judge-yes">✅ Верно!</button>
                <button class="btn btn-wrong btn-lg" id="btn-fin-judge-no">❌ Неверно</button>
              `}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  // --- Сцена: Пьедестал ---

  _renderPodiumStage(v) {
    const sorted = [...v.players].sort((a, b) => b.score - a.score);
    const winner = sorted[0];
    const awards = [
      { icon: '🍀', title: 'Самый везучий неудачник', value: (p) => p.stats?.wrong || 0, eligible: (p) => p.score > 0, suffix: 'ошибок' },
      { icon: '⚡', title: 'Молния', value: (p) => p.stats?.fastestReactionMs != null ? -p.stats.fastestReactionMs : 0, eligible: (p) => p.stats?.fastestReactionMs != null, allowNegative: true, format: (p) => `${(p.stats.fastestReactionMs / 1000).toFixed(2)} с` },
      { icon: '🔘', title: 'Кнопкодав', value: (p) => p.stats?.buzzWins || 0, suffix: 'побед в нажатии' },
      { icon: '🔨', title: 'Аукционист', value: (p) => p.stats?.auctionsWon || 0, suffix: 'выигранных аукционов' },
      { icon: '💡', title: 'Любитель подсказок', value: (p) => p.stats?.hintsUsed || 0, suffix: 'подсказок' },
      { icon: '🎯', title: 'Мишень судьбы', value: (p) => p.stats?.sabotagedCount || p.stats?.wasZeroed || 0, suffix: 'пакостей получено' }
    ];
    const awardWinners = awards.map((award) => {
      const eligible = v.players.filter((p) => award.eligible ? award.eligible(p) : award.value(p) > 0);
      if (!eligible.length) return null;
      const max = Math.max(...eligible.map(award.value));
      if (!award.allowNegative && max <= 0) return null;
      const winners = eligible.filter((p) => award.value(p) === max);
      return { ...award, winners, formatted: award.format ? award.format(winners[0]) : `${max} ${award.suffix}` };
    }).filter(Boolean);

    return `
      <div class="podium-stage-card">
        <div class="special-badge">🏆 ИГРА ОКОНЧЕНА!</div>
        ${winner ? `
          <div class="champion-hero">
            <div class="champ-crown">👑</div>
            <div class="champ-avatar">${avatarMarkup(winner.avatar, 'champion-avatar-image')}</div>
            <h2>Победитель: ${escapeHtml(winner.name)}!</h2>
            <div class="champ-score">${formatScore(winner.score)} очков</div>
          </div>
        ` : `<h2>Партия завершена!</h2>`}

        <div class="leaderboard-list">
          ${sorted.map((p, idx) => {
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
            return `
              <div class="leader-row ${idx === 0 ? 'first' : ''}">
                <span class="leader-rank">${medal}</span>
                <span class="leader-name">${avatarMarkup(p.avatar, 'leader-avatar-image')} ${escapeHtml(p.name)}</span>
                <span class="leader-stats">✅ ${p.stats?.correct || 0} · ❌ ${p.stats?.wrong || 0} · 💡 ${p.stats?.hintsUsed || 0}</span>
                <strong class="leader-points">${formatScore(p.score)}</strong>
              </div>
            `;
          }).join('')}
        </div>

        ${awardWinners.length ? `<div class="awards-row">
          ${awardWinners.map((award) => `<div class="award-chip"><span>${award.icon} ${award.title}:</span> <strong>${award.winners.map((p) => `${avatarMarkup(p.avatar || '', 'award-avatar-image')} ${escapeHtml(p.name)}`).join(' / ')}</strong> <small>(${award.formatted})</small></div>`).join('')}
        </div>` : ''}

        ${(this.role === 'host' || this.soloMode) ? `
          <div class="btn-row center mt-sm">
            <button class="btn btn-gold btn-lg" id="btn-play-again-lobby">${this.soloMode ? '🔄 Сыграть ещё раз' : '🔄 Выбрать следующий пак в этой же комнате'}</button>
          </div>
        ` : `<p class="muted-sm mt-sm">Ведущий может запустить следующий пак прямо в этой комнате!</p>`}
      </div>
    `;
  }

  // --- Верхняя панель игроков с баллами (НАД окном вопроса!) ---

  // ── Голосовой чат ────────────────────────────────────────────────────────
  // Каждый участник держит прямой WebRTC-канал до остальных; игровой сервер
  // пересылает только сигналинг. Хост — центр mesh: он сводит новых игроков
  // с остальными и следит, у кого микрофон вообще включён.
  _voiceSelfId() {
    return this.role === 'host' ? 'host' : String(this.playerId || '');
  }

  _voiceSend(packet) {
    if (this.role === 'host') {
      if (!this.hostNet) return;
      if (packet.to) {
        this.hostNet.sendToPlayer(String(packet.to), { ...packet, from: 'host' });
      } else if (packet.type === 'VOICE_SPEAKING') {
        // Индикатор «говорит» у ведущего тоже должны видеть игроки.
        this.voiceRoom?.broadcastFromHost(packet);
      } else if (packet.type === 'VOICE_MUTE') {
        // Игроки видят на кресле ведущего, открыт ли у него микрофон.
        this.voiceRoom?.setHostMuted(Boolean(packet.muted));
      }
      return;
    }
    this.playerNet?.send({ action: 'VOICE_SIGNAL', signal: packet });
  }

  /** Хост: пакет от игрока — либо сигналинг для пересылки, либо состояние. */
  _voiceOnHostPacket(fromId, signal) {
    if (!signal || !this.voiceRoom) return;
    if (signal.type === 'VOICE_HELLO') {
      this.voiceRoom.setMember(fromId, { enabled: true, name: this._voiceNameOf(fromId) });
      this._syncVoiceChrome();
      return;
    }
    if (signal.type === 'VOICE_LEAVE') {
      this.voiceRoom.removeMember(fromId);
      this._syncVoiceChrome();
      return;
    }
    if (signal.type === 'VOICE_MUTE') {
      this.voiceRoom.setMuted(fromId, signal.muted, signal.forced, signal.reason);
      this._handleVoicePacket(fromId, signal);
      return;
    }
    if (signal.type === 'VOICE_SPEAKING') {
      for (const pid of this.voiceRoom.members.keys()) {
        if (pid !== fromId) this.hostNet?.sendToPlayer(pid, { ...signal, from: fromId });
      }
      this._handleVoicePacket(fromId, signal);
      return;
    }
    if (signal.to === 'host') {
      this._handleVoicePacket(fromId, signal);
      return;
    }
    if (signal.to) this.voiceRoom.relay(fromId, signal.to, signal);
  }

  _voiceNameOf(playerId) {
    if (playerId === 'host') return this.profile?.name || 'Ведущий';
    const player = this.engine?.state?.players?.find((p) => String(p.id) === String(playerId));
    return player?.name || 'Игрок';
  }

  /** Любая сторона: входящий голосовой пакет из сети. */
  _handleVoicePacket(fromId, payload) {
    const signal = { ...payload, from: fromId };
    if (signal.type === 'VOICE_PEERS') {
      for (const peer of signal.peers || []) {
        this.voice?.addPeer(peer.id, { initiator: Boolean(peer.initiator) });
      }
      return;
    }
    if (signal.type === 'VOICE_PEER_JOIN') {
      this.voice?.addPeer(signal.peerId, { initiator: Boolean(signal.initiate) });
      return;
    }
    if (signal.type === 'VOICE_PEER_LEAVE') {
      this.voice?._dropPeer(signal.peerId);
      return;
    }
    if (signal.type === 'VOICE_ROSTER') {
      this.voiceRoster = signal.members || [];
      this._syncVoiceChrome();
      return;
    }
    this.voice?.handleSignal(signal);
  }

  _ensureVoice() {
    if (this.voice) return this.voice;
    this.voice = new VoiceMesh({
      selfId: this._voiceSelfId(),
      isHost: this.role === 'host',
      turnUrl: REALTIME_WS_URL,
      send: (packet) => this._voiceSend(packet),
      onChange: (state) => this._onVoiceState(state)
    });
    return this.voice;
  }

  _onVoiceState(state) {
    this.voiceState = state;
    this._syncVoiceChrome();
    if (state.error) this._toast(state.error, 'warn');
    if (state.warning && !this._voiceWarned) {
      this._voiceWarned = true;
      this._toast(state.warning, 'warn');
    }
    if (!state.warning) this._voiceWarned = false;
  }

  async _toggleVoice() {
    if (!voiceSupported()) {
      this._toast('Голосовой чат требует https и браузер с поддержкой WebRTC.', 'warn');
      return;
    }
    if (!this.voiceOn) {
      if (this._voiceStarting) return;
      this._voiceStarting = true;
      this.voiceOn = true;
      const voice = this._ensureVoice();
      try {
        await voice.start();
      } finally {
        this._voiceStarting = false;
      }
      if (voice.error || !voice.active) {
        // Микрофон не дали — сносим mesh целиком, чтобы следующий клик
        // спросил разрешение заново, а не вернул старую ошибку.
        this.voiceOn = false;
        voice.destroy();
        if (this.voice === voice) this.voice = null;
        this.voiceState = { active: false, micOpen: false, muted: true, forcedMute: false, forcedReason: '', error: '', speaking: [] };
        this.render();
        return;
      }
      // Игрок входит с закрытым микрофоном: вход в чат не должен сразу
      // транслировать комнату. Ведущий — наоборот: он ведёт партию голосом,
      // и раньше игроки его не слышали, пока он не находил кнопку 🔇.
      const hostSpeaks = this.role === 'host';
      voice.setMuted(!hostSpeaks);
      if (hostSpeaks) this._toast('🎙️ Микрофон включён — игроки вас слышат. Выключить — кнопкой 🎙️', 'gold');
      this._refreshMicList();
      if (!this._micWatch && navigator.mediaDevices?.addEventListener) {
        this._micWatch = () => this._refreshMicList();
        navigator.mediaDevices.addEventListener('devicechange', this._micWatch);
      }
      if (this.role === 'host' && this.voiceRoom) {
        // Ведущий сам звонит всем, кто уже в голосе: игроки получили
        // VOICE_PEER_JOIN и ждут оффер ведущего.
        for (const pid of this.voiceRoom.setHostEnabled(true)) {
          voice.addPeer(pid, { initiator: true });
        }
      }
      this._syncVoiceForcedMute(this.view);
    } else {
      this.voiceOn = false;
      if (this.role === 'host') this.voiceRoom?.setHostEnabled(false);
      this.voice?.destroy();
      this.voice = null;
      this.voiceState = { active: false, micOpen: false, muted: true, forcedMute: false, forcedReason: '', error: '', speaking: [] };
    }
    this.render();
  }

  _toggleMic() {
    if (!this.voiceOn) { this._toggleVoice(); return; }
    const muted = this.voice.toggleMuted();
    this._toast(muted ? '🎙️ Микрофон выключен' : '🎙️ Микрофон включён — вас слышно');
  }

  /**
   * Автоглушение на музыкальных и звуковых вопросах: трек — это и есть вопрос,
   * поэтому открытые микрофоны и подсказывают ответ, и перекрывают звук.
   */
  _syncVoiceForcedMute(v) {
    if (!this.voiceOn || !this.voice) return;
    const qv = v?.phase === 'question' ? v.questionView : null;
    const hasAudioQuestion = Boolean(qv?.audio);
    const revealing = qv?.runtime?.substate === 'revealed';
    // Ведущего не глушим: он объявляет, кто отвечает, и судит ответы. Раньше
    // его микрофон молчал весь музыкальный вопрос — игроки не слышали ведущего.
    const reason = this.role !== 'host' && hasAudioQuestion && !revealing
      ? (qv.audioType === 'voice' ? 'Голосовая загадка — микрофоны приглушены' : 'Играет музыка — микрофоны приглушены')
      : '';
    this.voice.setForcedMute(Boolean(reason), reason);
    this._syncVoiceCurse(v);
  }

  /**
   * Голосовое проклятие: если на этом игроке висит «писклявый голос», его
   * микрофон уходит соперникам через питч-шифтер. В соло и без голосового
   * чата делать нечего — эффект живёт только там, где есть кому слушать.
   */
  _syncVoiceCurse(v) {
    if (!this.voiceOn || !this.voice) return;
    const curse = v?.activeCurse;
    const selfId = this._voiceSelfId();
    const mine = curse && curse.targetId != null && String(curse.targetId) === selfId
      && v?.phase === 'question';
    const kind = mine ? curse.kind : null;
    if (kind === (this._voiceCurseKind || null)) return;
    this._voiceCurseKind = kind;
    Promise.resolve(this.voice.setVoiceEffect(kind)).catch(() => {});
  }

  /** Перерисовывает только голосовые элементы, не весь экран (не рвёт видео и 3D). */
  _refreshVoiceRoster() {
    if (this.role === 'host' && this.voiceRoom) {
      this.voiceRoster = [...this.voiceRoom.members.keys()].map((id) => ({ id }));
    }
  }

  _syncVoiceChrome() {
    this._refreshVoiceRoster();
    const state = this.voiceState || {};
    const speaking = new Set((state.speaking || []).map(String));
    const micOpen = Boolean(state.micOpen);

    const bar = document.querySelector('.voice-bar');
    if (bar) {
      bar.classList.toggle('voice-forced', Boolean(state.forcedMute));
      bar.classList.toggle('voice-deaf', Boolean(this.voice?.deafened));
    }
    const micBtn = document.querySelector('[data-voice-mic]');
    if (micBtn) {
      micBtn.classList.toggle('voice-open', micOpen);
      micBtn.setAttribute('aria-pressed', micOpen ? 'true' : 'false');
      micBtn.title = micOpen ? 'Выключить микрофон' : 'Включить микрофон';
      micBtn.textContent = micOpen ? '🎙️' : '🔇';
    }
    const label = document.querySelector('.voice-label');
    if (label && this.voiceOn) {
      const peers = (state.connectedPeers || []).length;
      label.textContent = state.forcedMute
        ? 'Приглушены'
        : (micOpen ? 'Вас слышно' : 'Микрофон выключен');
      label.title = peers ? `В голосовом чате: ${peers}` : 'Ждём остальных участников';
    }

    document.querySelectorAll('.player-podium').forEach((node) => {
      const id = node.hasAttribute('data-host-seat') ? 'host' : String(node.getAttribute('data-player-id'));
      const isSpeaking = speaking.has(id);
      const isMuted = this._isVoiceMuted(id);
      node.classList.toggle('voice-speaking', isSpeaking);

      const nameRow = node.querySelector('.podium-name');
      if (!nameRow) return;
      let flag = nameRow.querySelector('.podium-voice-flag');
      const inVoice = this._isInVoice(id);
      // Атрибут должен follow за состоянием голоса: иначе в лобби он остаётся
      // устаревшим от последней полной перерисовки и показывает «не в чате».
      node.setAttribute('data-voice-connected', inVoice ? 'true' : 'false');
      if (inVoice && !flag) {
        flag = document.createElement('span');
        flag.className = 'podium-voice-flag';
        nameRow.insertBefore(flag, nameRow.firstChild);
      } else if (!inVoice && flag) {
        flag.remove();
        flag = null;
      }
      if (flag) {
        flag.classList.toggle('speaking', isSpeaking);
        flag.classList.toggle('muted', !isSpeaking && isMuted);
        flag.textContent = isSpeaking ? '🔊' : (isMuted ? '🔇' : '🎙️');
        flag.title = isSpeaking ? 'Говорит сейчас' : (isMuted ? 'В голосовом чате, микрофон выключен' : 'В голосовом чате, микрофон включён');
      }
    });

    document.body.classList.toggle('voice-forced-muted', Boolean(state.forcedMute));
    const hint = document.getElementById('voice-forced-hint');
    if (hint) {
      hint.textContent = state.forcedReason || '';
      hint.classList.toggle('visible', Boolean(state.forcedReason));
    }
  }

  /** Микрофон участника закрыт (по roster от ведущего или по своему состоянию). */
  _isVoiceMuted(playerId) {
    const id = String(playerId);
    if (id === String(this._voiceSelfId())) return !this.voiceState?.micOpen;
    if (this.role === 'host') {
      const member = this.voiceRoom?.members?.get(id);
      return member ? Boolean(member.muted) : false;
    }
    const entry = (this.voiceRoster || []).find((m) => String(m.id) === id);
    return entry ? Boolean(entry.muted) : false;
  }

  /** Кто сейчас в голосовом чате — по возможно более раннему признаку. */
  _isInVoice(playerId) {
    const id = String(playerId);
    if (!this.voiceOn) return false;
    if (id === String(this._voiceSelfId())) return true;
    if ((this.voiceState?.speaking || []).includes(id)) return true;
    if ((this.voiceState?.connectedPeers || []).includes(id)) return true;
    // Хост знает состав точно; игрок получает его списком от хоста.
    if (this.voiceRoom?.members?.has(id)) return true;
    return (this.voiceRoster || []).some((m) => String(m.id) === id);
  }

  // Переключатель озвучки таймера: сочный VFX (по умолчанию) или голосовой отсчёт.
  _renderTimerAudioToggle() {
    const mode = sound.timerMode;
    const isVoice = mode === 'voice';
    return `
      <button type="button" class="timer-audio-toggle ${isVoice ? 'is-voice' : 'is-vfx'}"
        data-timer-audio-toggle
        title="${isVoice ? 'Отсчёт говорит голосом. Нажмите — будет сочный звуковой эффект' : 'Сочный звуковой отсчёт. Нажмите — будет голос'}"
        aria-label="Озвучка таймера: ${isVoice ? 'голос' : 'звуковые эффекты'}">
        ${isVoice ? '🗣️' : '⚡'} <span>${isVoice ? 'Голос' : 'VFX'}</span>
      </button>
    `;
  }

  /** Выбор микрофона: показывается, только если микрофонов больше одного. */
  _renderMicPicker() {
    const mics = this._micList || [];
    if (!this.voice?.wantsMic || mics.length < 2) return '';
    const current = this.voice.currentMicId();
    const options = mics.map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === current ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('');
    return `<label class="voice-device" title="Какой микрофон слушать"><span aria-hidden="true">🎚️</span><select data-voice-device aria-label="Микрофон">${options}</select></label>`;
  }

  async _refreshMicList() {
    if (!this.voice?.active || !this.voice.wantsMic) return;
    const list = await this.voice.listMicrophones();
    const key = list.map((m) => m.id + m.label).join('|');
    if (key === this._micListKey) return;
    this._micList = list;
    this._micListKey = key;
    this.render();
  }

  _renderVoiceBar() {
    if (!voiceSupported()) {
      return `<div class="voice-bar voice-unsupported" title="${escapeHtml(voiceUnsupportedReason() || 'Голосовой чат недоступен')}">🎧 ${escapeHtml(voiceUnsupportedReason() || 'Голосовой чат недоступен в этом браузере')}</div>`;
    }
    if (!this.voiceOn) {
      return `
        <div class="voice-bar" role="group" aria-label="Голосовой чат">
          <button type="button" class="voice-btn" data-voice-join title="Включить голосовой чат">🎧</button>
          <span class="voice-label">Голосовой чат</span>
          <span class="voice-forced" id="voice-forced-hint" aria-live="polite"></span>
        </div>
      `;
    }
    return `
      <div class="voice-bar voice-active" role="group" aria-label="Голосовой чат">
        <button type="button" class="voice-btn voice-on ${this.voiceState.micOpen ? 'voice-open' : ''}"
          data-voice-mic aria-pressed="${this.voiceState.micOpen ? 'true' : 'false'}"
          title="${this.voiceState.micOpen ? 'Выключить микрофон' : 'Включить микрофон'}">${this.voiceState.micOpen ? '🎙️' : '🔇'}</button>
        <span class="voice-label">${this.voiceState.micOpen ? 'Вас слышно' : 'Микрофон выключен'}</span>
        <label class="voice-volume" title="Громкость голоса">
          <span aria-hidden="true">🔈</span>
          <input type="range" min="5" max="100" value="${Math.round((this.voice?.volume || 0.9) * 100)}" data-voice-volume aria-label="Громкость голосов">
        </label>
        ${this._renderMicPicker()}
        <button type="button" class="voice-btn voice-deafen ${this.voice?.deafened ? 'active' : ''}" data-voice-deafen
          aria-pressed="${this.voice?.deafened ? 'true' : 'false'}"
          title="${this.voice?.deafened ? 'Включить звук' : 'Заглушить голоса, оставив игру'}">${this.voice?.deafened ? '🔇' : '🔉'}</button>
        <button type="button" class="voice-btn voice-leave" data-voice-leave title="Выйти из голосового чата">✕</button>
        <span class="voice-forced" id="voice-forced-hint" aria-live="polite"></span>
      </div>
    `;
  }

  // Ведущий стоит слева от игроков отдельной карточкой с короной: он не игрок,
  // но в доке должно быть видно, кто ведёт партию.
  _renderHostSeat(v) {
    if (this.soloMode || (this.role !== 'player' && this.role !== 'host')) return '';
    // Ведущий видит своё кресло с собственными именем и образом (как его видят игроки).
    const isHostView = this.role === 'host';
    const name = (isHostView ? (this.profile?.name || '').trim() : '') || this.hostDisplayName || 'Ведущий';
    const hostAvatar = (isHostView ? this.profile?.avatar : '') || this.hostDisplayAvatar || './packs/media/avatars/animal-eagle.jpg';
    // Образ ведущего (корона + костюм-тройка) показывается только здесь — в
    // кресле ведущего. Для видов без образа остаётся обычный аватар.
    const hostLook = hostLookUrl(hostAvatar);
    const hostImgClass = hostLook ? 'host-seat-avatar host-seat-look' : 'host-seat-avatar';
    const hostImgSrc = hostLook || hostAvatar;
    // Круглый мини-аватар у ведущего убран по просьбе пользователя: крупный
    // аватар остаётся только в рамке на своём экране.
    return `
      <div class="player-podium host-seat" data-host-seat
        data-color="#f5c451" data-score="0" style="--p-color:#f5c451">
        <img loading="lazy" decoding="async" class="${hostImgClass}" src="${escapeHtml(hostImgSrc)}" alt="">
        <span class="host-seat-crown" aria-hidden="true">👑</span>
        <span class="host-seat-tag">ВЕДУЩИЙ</span>
        <div class="podium-avatar-stage host-avatar-stage">
          <span class="online-dot on" title="Онлайн"></span>
        </div>
        <div class="podium-info-overlay">
          <div class="podium-name">${escapeHtml(name)}</div>
          <div class="host-seat-note">ведёт партию</div>
        </div>
      </div>
    `;
  }

  _renderPlayerPodiums(v) {
    const hostSeat = this._renderHostSeat(v);
    if (!v.players || v.players.length === 0) {
      return `
        <div class="podiums-row">
          ${hostSeat}
          <div class="empty-podiums-hint">
            👥 Игроки и их баллы появятся здесь сверху сразу после входа в комнату
          </div>
        </div>
      `;
    }

    const rt = v.questionView?.runtime;
    const standings = v.players.map((player) => ({ id: player.id, score: Number(player.score) || 0 }))
      .sort((a, b) => b.score - a.score);
    const leader = standings[0];
    const runnerUpScore = standings[1]?.score ?? 0;
    // Fire is a playful badge for a clear lead, not just being one point ahead.
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fireLeaderId = leader && leader.score > 0 && leader.score - runnerUpScore >= 1000 ? leader.id : null;
    const cursedFrameSrc = reduceMotion
      ? './packs/media/ui/cursed-mark-frame-still.png?v=cursed-frame-v2'
      : './packs/media/ui/cursed-mark-frame.webp?v=cursed-frame-v2';
    return `
      <div class="podiums-row">
        ${hostSeat}
        ${v.players.map((p) => {
          const isMe = this.role === 'player' && p.id === this.playerId;
          const isChooser = v.chooserId === p.id;
          const isAnswering = rt && rt.activeResponderId === p.id && (rt.substate === 'answering' || rt.substate === 'special_answering');
          // Фальстарт: рамка игрока наливается красным «стеклом», пока идёт его таймер.
          const isFalseStart = Boolean(rt?.falseStartRemainingMs > 0 && v.questionView?.runtime?.falseStartPlayerId === p.id)
            || Boolean(rt?.falseStartUntil && Number(rt.falseStartUntil[p.id]) > Date.now());
          const isLocked = rt?.lockedPlayerIds?.includes(p.id);
          const wasJustZeroed = v.lastZeroedPlayerId === p.id;
          const activeCurseOnPlayer = v.activeCurse?.targetId === p.id ? v.activeCurse : null;
          const hasCursedMark = v.cursedMark?.targetId === p.id || activeCurseOnPlayer?.kind === 'cursed_mark';
          const answeredCorrectly = rt?.substate === 'revealed' && rt.lastJudgment?.correct === true && String(rt.lastJudgment.playerId) === String(p.id);
          const showCursedFire = hasCursedMark && !answeredCorrectly;
          const showCursedAnswerVfx = hasCursedMark && answeredCorrectly;
          const curseIcon = activeCurseOnPlayer ? (MODIFIER_CATALOG[activeCurseOnPlayer.kind]?.icon || '😈') : '';
          const showHintsCount = v.settings?.hintsMode === 'standard' || v.settings?.hintsMode === 'generous';
          const totalHintsLeft = p.hints ? ((p.hints.clue || 0) + (p.hints.letters || 0) + (p.hints.shield || 0)) : 0;
          const hasShieldOnQ = Boolean(v.questionView?.hints?.shieldUsedBy?.includes(p.id) && rt?.substate !== 'revealed');
          const playerColor = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#f5c451';
          const chatBubble = this.chatBubbles.get(p.id);
          const isCategoryShooter = v.phase === 'category_select' && v.categorySelection?.battleStarted && v.categorySelection.activeShooterId === p.id;
          const isVoiceConnected = this._isInVoice(p.id);
          const isSpeaking = (this.voiceState?.speaking || []).includes(String(p.id));
          return `
            <div class="player-podium ${isFalseStart ? 'false-start' : ''} ${showCursedFire ? 'cursed-mark-active' : ''} ${isAnswering ? 'answering' : ''} ${answeredCorrectly ? 'correct-answer' : ''} ${isChooser ? 'choosing' : ''} ${wasJustZeroed || (activeCurseOnPlayer && !isAnswering) ? 'zeroed-flash' : ''} ${isMe ? 'me' : ''} ${!p.online ? 'offline' : ''} ${isCategoryShooter ? 'category-turn-active' : ''} ${fireLeaderId === p.id ? 'leader-fire' : ''}"
              data-player-id="${escapeHtml(p.id)}" style="--p-color: ${playerColor}" data-voice-connected="${isVoiceConnected ? 'true' : 'false'}">
              ${fireLeaderId === p.id ? '<span class="player-card-fire" aria-hidden="true"><img src="./packs/media/ui/player-frame-ring-v9.webp?v=frame-ring-v9" alt=""></span><span class="player-card-firelight" aria-hidden="true"></span>' : ''}
              <div class="podium-avatar-stage" data-avatar-stage data-player-id="${escapeHtml(p.id)}"
                data-avatar="${escapeHtml(p.avatar || '')}" data-color="${playerColor}" data-look="${escapeHtml(JSON.stringify(normalizeLook(p.look)))}" data-score="${Number(p.score) || 0}"
                data-answering="${isAnswering ? 'true' : 'false'}" data-leader-fire="${fireLeaderId === p.id ? 'true' : 'false'}" data-rotatable="true">
                <div class="podium-stage-glow" aria-hidden="true"></div>
                ${chatBubble ? `<div class="player-chat-bubble" role="status" aria-live="polite" title="Сообщение от ${escapeHtml(chatBubble.senderName)}">${escapeHtml(chatBubble.text)}</div>` : ''}
                ${isAnswering ? `<svg class="podium-frame-runner" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <rect class="pfr-tail" x="1" y="1" width="98" height="98" rx="4" pathLength="100" vector-effect="non-scaling-stroke"></rect>
                  <rect class="pfr-mid" x="1" y="1" width="98" height="98" rx="4" pathLength="100" vector-effect="non-scaling-stroke"></rect>
                  <rect class="pfr-head" x="1" y="1" width="98" height="98" rx="4" pathLength="100" vector-effect="non-scaling-stroke"></rect>
                </svg><span class="podium-answering-indicator" aria-label="Игрок сейчас отвечает">🎙 ОТВЕЧАЕТ</span>` : ''}
                ${avatarMarkup(p.avatar, 'avatar-3d-fallback')}
                ${activeCurseOnPlayer?.kind === 'upside_down' ? '<img class="curse-flip-overlay" src="./packs/media/ui/modifier-flip-animation.webp?v=modifier-audio-v1" alt="Экран перевёрнут" title="Вверх дном: экран перевёрнут" aria-hidden="true">' : ''}
                ${activeCurseOnPlayer?.kind === 'mute_player' ? '<img class="curse-lock-overlay" src="./packs/media/ui/modifier-lock-animation.webp?v=modifier-audio-v1" alt="Кнопка ответа заблокирована" title="Кляп: кнопка ответа заблокирована" aria-hidden="true">' : ''}
                ${activeCurseOnPlayer?.kind === 'mud_screen' ? '<span class="player-frame-splat-clip" aria-hidden="true"><img class="player-frame-splat" src="./packs/media/ui/player-frame-splat.webp?v=frame-splat-v1" alt=""></span>' : ''}
                ${showCursedFire ? `<span class="curse-fire-vfx-clip" aria-hidden="true"><img class="curse-fire-vfx" src="${cursedFrameSrc}" alt=""></span>` : ''}
                ${showCursedAnswerVfx ? '<span class="curse-answer-vfx" aria-hidden="true"><i>✚</i><i>✦</i><i></i></span>' : ''}
                <span class="online-dot ${p.online ? 'on' : 'off'}" title="${p.online ? 'Онлайн' : 'Оффлайн'}"></span>

                ${curseIcon && activeCurseOnPlayer?.kind !== 'mud_screen' && activeCurseOnPlayer?.kind !== 'mute_player' && activeCurseOnPlayer?.kind !== 'upside_down' && !hasCursedMark ? `<span class="curse-target-marker" title="${escapeHtml(MODIFIER_CATALOG[activeCurseOnPlayer.kind]?.shortName || 'Модификатор')}">${escapeHtml(curseIcon)}</span>` : ''}
              </div>
              <div class="podium-info-overlay">
                <div class="podium-name">
                  ${isChooser ? `<span class="chooser-crown" title="Выбирает вопрос">👑</span> ` : ''}
                  ${isVoiceConnected ? `<span class="podium-voice-flag ${isSpeaking ? 'speaking' : ''}" title="${isSpeaking ? 'Говорит сейчас' : 'В голосовом чате'}">${isSpeaking ? '🔊' : '🎙️'}</span>` : ''}
                  ${escapeHtml(p.name)}${isMe ? ' (Вы)' : ''}
                  ${(Number(p.streak) || 0) >= 2 ? `<span class="player-streak-badge" title="Верных подряд">🔥${Number(p.streak)}</span>` : ''}
                  ${p.catchUpTag ? '<span class="player-catchup-badge" title="Бонус отстающему: +50%">+50%</span>' : ''}
                  ${p.lohTitle ? '<span class="player-loh-badge" title="Титул: в минусе в конце раунда">🥔 лох</span>' : ''}
                  ${v.phase === 'podium' ? (p.achievements || []).map((id) => `<span class="player-ach-badge" title="${escapeHtml(ACHIEVEMENTS[id]?.title || id)}">${ACHIEVEMENTS[id]?.icon || '🏆'}</span>`).join('') : ''}
                </div>
                <div class="podium-score-card" aria-label="Счёт игрока">
                  <span class="podium-score-label">СЧЁТ</span>
                  <div class="podium-score ${p.score < 0 ? 'negative' : ''}">
                    <span class="score-value" data-score-player="${escapeHtml(p.id)}" data-score-value="${Number(p.score) || 0}">${formatScore(p.score)}</span>
                    ${showHintsCount ? `<span class="hints-left-pill" title="Осталось подсказок: 💡${p.hints?.clue || 0} · 🔤${p.hints?.letters || 0} · 🛡️${p.hints?.shield || 0}">💡${totalHintsLeft}</span>` : ''}
                    ${hasShieldOnQ ? `<span class="hints-left-pill shield-on" title="Страховка от минуса активна на этом вопросе">🛡️</span>` : ''}
                    ${wasJustZeroed ? `<span class="zeroed-pill">💥!</span>` : ''}
                    ${isLocked ? `<span class="miss-badge" title="Кнопка заблокирована / уже отвечал">✕</span>` : ''}
                  </div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  _renderHostToolsModal(v) {
    return `
      <div class="modal-backdrop" id="host-tools-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <h3>⚙️ Пульт ведущего</h3>
            <button class="btn-icon" id="btn-close-host-tools">✕</button>
          </div>

          <div class="host-tools-section">
            <h4>Игроки, баллы и право хода</h4>
            ${v.players.length === 0 ? `<p class="muted-sm">Пока нет подключённых игроков.</p>` : ''}
            <div class="host-players-table">
              ${v.players.map((p) => `
                <div class="hp-row">
                  <span class="hp-title">${avatarMarkup(p.avatar, 'inline-player-avatar')} <strong>${escapeHtml(p.name)}</strong></span>
                  <div class="hp-controls">
                    <button class="btn-tiny" data-adj-score="${escapeHtml(p.id)}:-100">−100</button>
                    <input type="number" step="100" class="hp-score-inp" data-exact-score="${escapeHtml(p.id)}" value="${p.score}">
                    <button class="btn-tiny" data-adj-score="${escapeHtml(p.id)}:100">+100</button>
                    <button class="btn-tiny" data-zero-player="${escapeHtml(p.id)}" title="Обнулить счёт">0</button>
                    <button class="btn-tiny ${v.chooserId === p.id ? 'gold-active' : ''}" data-set-chooser="${escapeHtml(p.id)}" title="Передать ход">👑 Ход</button>
                    <button class="btn-tiny ${p.goldenMouth ? 'gold-active' : ''}" data-golden="${escapeHtml(p.id)}" title="Золотой рот на раунд: чистый раунд даёт +250%">🥇 Рот</button>
                    <button class="btn-tiny" data-golden-fine="${escapeHtml(p.id)}" ${p.goldenMouth ? '' : 'disabled'} title="Мат: −250% от текущего вопроса">🤬 Штраф</button>
                    <button class="btn-tiny danger" data-kick-player="${escapeHtml(p.id)}" title="Удалить">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="host-tools-section">
            <h4>Управление игрой</h4>
            <div class="btn-row wrap">
              ${v.phase === 'question' ? `<button class="btn btn-sm btn-secondary" id="btn-ht-return-board">Вернуться на табло</button>` : ''}
              ${v.phase !== 'lobby' && v.phase !== 'podium' ? `<button class="btn btn-sm btn-secondary" id="btn-ht-next-round">Следующий раунд / Финал →</button>` : ''}
              <button class="btn btn-sm btn-danger-ghost" id="btn-ht-reset-lobby">Вернуть комнату в лобби</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // --- События игровой комнаты ---

  _bindRoomEvents() {
    document.getElementById('btn-chat-toggle')?.addEventListener('click', () => {
      this.chatOpen = !this.chatOpen;
      if (this.chatOpen) this.chatUnreadCount = 0;
      this.render();
    });
    document.getElementById('room-chat-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = document.getElementById('room-chat-input');
      if (!input) return;
      const text = input.value;
      input.value = '';
      this._sendChatText(text);
    });
    document.querySelectorAll('[data-chat-emoji]').forEach((button) => button.addEventListener('click', () => {
      const input = document.getElementById('room-chat-input');
      if (!input) return;
      input.value += button.dataset.chatEmoji;
      input.focus();
    }));
    const chatMessages = document.getElementById('room-chat-messages');
    if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
    document.getElementById('btn-cancel-connect')?.addEventListener('click', () => this._leaveRoom());
    document.getElementById('btn-leave-room')?.addEventListener('click', () => {
      if (confirm('Выйти из текущей комнаты?')) this._leaveRoom();
    });

    document.querySelector('[data-voice-join]')?.addEventListener('click', () => this._toggleVoice());
    document.querySelector('[data-voice-leave]')?.addEventListener('click', () => this._toggleVoice());
    document.querySelector('[data-voice-mic]')?.addEventListener('click', () => this._toggleMic());
    document.querySelector('[data-voice-deafen]')?.addEventListener('click', () => {
      const deaf = !this.voice?.deafened;
      this.voice?.setDeafened(deaf);
      this._toast(deaf ? '🔇 Все голоса заглушены' : '🔉 Голоса снова слышны');
    });
    document.querySelector('[data-voice-volume]')?.addEventListener('input', (event) => {
      this.voice?.setVolume(Number(event.target.value) / 100);
    });
    document.querySelector('[data-voice-device]')?.addEventListener('change', async (event) => {
      const ok = await this.voice?.switchMicrophone(event.target.value);
      if (ok) this._toast('🎚️ Микрофон переключён — скажите что-нибудь: ваша тумба должна подсветиться');
    });
    // Долгое нажатие на кнопку микрофона в доке открывает микрофон сразу,
    // без промежуточного «включить чат».
    this._syncVoiceChrome();
    this._syncVoiceForcedMute(this.view);

    document.getElementById('btn-mute-room')?.addEventListener('click', () => {
      const muted = sound.toggleMute();
      if (muted) {
        this.qAudio.pause();
      }
      this.render();
    });

    document.getElementById('btn-copy-invite')?.addEventListener('click', () => this._copyInviteLink());
    document.getElementById('btn-invite-in-game')?.addEventListener('click', () => this._copyInviteLink());
    document.getElementById('btn-open-lobby-profile')?.addEventListener('click', () => this._openLobbyProfile());
    if (this._isLobbyProfileVisible()) this._bindLobbyProfilePanel();
    document.getElementById('btn-lobby-copy')?.addEventListener('click', () => this._copyInviteLink());
    document.getElementById('btn-test-tab')?.addEventListener('click', () => this._openTestPlayerTab());
    document.getElementById('btn-lobby-builder')?.addEventListener('click', () => {
      this.packBuilder.open(this.engine?.pack || null);
    });

    // Зум картинки
    document.getElementById('btn-zoom-q-img')?.addEventListener('click', () => {
      const src = this.view?.questionView?.image;
      if (src) {
        this.zoomedImageUrl = src;
        this.render();
      }
    });
    document.getElementById('btn-zoom-ans-img')?.addEventListener('click', () => {
      const src = this.view?.questionView?.answerImage;
      if (src) {
        this.zoomedImageUrl = src;
        this.render();
      }
    });
    document.getElementById('lightbox-close')?.addEventListener('click', () => {
      this.zoomedImageUrl = null;
      this.render();
    });

    // Кнопки управления звуком в музыкальном вопросе
    document.getElementById('btn-toggle-q-audio')?.addEventListener('click', () => this._toggleQuestionAudio());
    document.getElementById('btn-replay-q-audio')?.addEventListener('click', () => this._replayQuestionAudio());
    document.getElementById('inp-q-audio-vol')?.addEventListener('input', (e) => {
      this.qAudioVolume = Math.max(0.05, Math.min(1, Number(e.target.value) || 0.85));
      this.qAudio.volume = this.qAudioVolume;
    });

    // Настройки лобби
    document.getElementById('sel-lobby-pack')?.addEventListener('change', async (e) => {
      const val = e.target.value;
      if (val === '__custom__' && this.customUploadedPack) {
        this.engine?.setPack(this.customUploadedPack);
        return;
      }
      const meta = this.repoPacks.find((p) => p.id === val);
      if (meta && this.engine) {
        this.customUploadedPack = null;
        this.selectedPackMeta = meta;
        const json = await this._fetchPackJson(meta);
        if (json) this.engine.setPack(json);
      }
    });

    document.getElementById('set-subtopics-per-round')?.addEventListener('input', (e) => {
      const output = document.getElementById('set-subtopics-per-round-value') || document.getElementById('subtopics-per-round-value');
      if (output) output.textContent = String(e.target.value);
      const size = document.getElementById('set-conveyor-size-value');
      if (size) size.textContent = String(Number(e.target.value) + 1);
    });
    document.getElementById('set-subtopics-per-round')?.addEventListener('change', (e) => {
      // Ползунок — в патронах. С игроками у каждого N+1 патрон, поэтому в настройку уходит N.
      const offset = Number(e.target.dataset.shotOffset) || 0;
      this.engine?.updateSettings({ subtopicsPerRound: Math.max(1, Number(e.target.value) - offset) });
    });
    document.getElementById('btn-distribute-ammo')?.addEventListener('click', () => {
      this.engine?.distributeCategoryAmmo('__host__');
    });
    document.getElementById('sel-category-starter')?.addEventListener('change', (e) => {
      this.engine?.setCategoryStarter('__host__', e.target.value);
    });
    document.getElementById('btn-start-category-battle')?.addEventListener('click', () => {
      this.engine?.startCategoryBattle('__host__');
    });
    document.getElementById('set-np-mode')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ nothingPersonalMode: e.target.value });
    });
    document.querySelectorAll('[data-modifier-round]').forEach((input) => {
      input.addEventListener('change', () => {
        const counts = [...(this.engine?.settings.modifiersPerRound || [])];
        const roundIndex = Number(input.dataset.modifierRound);
        const count = Math.max(0, Math.min(15, Math.floor(Number(input.value) || 0)));
        counts[roundIndex] = count;
        this.engine?.updateSettings({ modifiersPerRound: counts });
      });
    });
    document.getElementById('set-price-scale')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ priceScaleMode: e.target.value });
    });
    document.getElementById('set-hints-mode')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ hintsMode: e.target.value });
    });
    document.getElementById('set-buzz-mode')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ buzzMode: e.target.value });
    });
    document.getElementById('set-penalty')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ wrongPenalty: e.target.value });
    });
    document.getElementById('set-buzz-sec')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ buzzTimeSec: Math.max(5, Number(e.target.value) || 30) });
    });
    document.getElementById('set-ans-sec')?.addEventListener('change', (e) => {
      this.engine?.updateSettings({ answerTimeSec: Math.max(5, Number(e.target.value) || 30) });
    });

    document.getElementById('btn-start-game')?.addEventListener('click', () => {
      this.engine?.startGame();
      if (this.soloMode) this._refreshSoloView();
    });

    document.querySelectorAll('[data-shoot-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const themeIndex = Number(btn.dataset.shootTheme);
        if (this.role === 'host') this.engine?.shootCategory('__host__', themeIndex);
        else if (this.role === 'player') this._act('SHOOT_CATEGORY', { themeIndex });
      });
    });
    document.getElementById('btn-undo-category-shot')?.addEventListener('click', () => {
      this.engine?.undoLastCategoryShot('__host__');
    });
    document.getElementById('btn-pass-category-shot')?.addEventListener('click', () => {
      this.categoryPassChoiceOpen = true;
      this.render();
    });
    document.getElementById('btn-pass-cancel')?.addEventListener('click', () => {
      this.categoryPassChoiceOpen = false;
      this.render();
    });
    document.querySelectorAll('[data-pass-shot-to]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.categoryPassChoiceOpen = false;
        this.engine?.passCategoryShot('__host__', btn.dataset.passShotTo);
      });
    });
    document.getElementById('btn-skip-category-select')?.addEventListener('click', () => {
      this.categorySkipChoiceOpen = true;
      this.render();
    });
    document.getElementById('btn-skip-cancel')?.addEventListener('click', () => {
      this.categorySkipChoiceOpen = false;
      this.render();
    });
    document.getElementById('btn-skip-selected')?.addEventListener('click', () => {
      this.categorySkipChoiceOpen = false;
      this.engine?.confirmCategorySelection('__host__');
    });
    document.getElementById('btn-skip-all')?.addEventListener('click', () => {
      this.categorySkipChoiceOpen = false;
      this.engine?.skipCategorySelection('__host__');
    });
    document.getElementById('btn-confirm-categories')?.addEventListener('click', () => {
      this.engine?.confirmCategorySelection('__host__');
    });
    // Выбор ячейки на табло
    document.querySelectorAll('[data-cell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [tIdx, qIdx] = btn.dataset.cell.split(':').map(Number);
        if (this.role === 'host') {
          this.engine?.selectCell('__host__', tIdx, qIdx);
        } else if (this.role === 'player') {
          this._act('SELECT_CELL', { themeIndex: tIdx, qIndex: qIdx });
          if (this.soloMode) this._soloConfirmCell();
        }
      });
    });

    document.querySelectorAll('[data-timer-audio-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = sound.toggleTimerMode();
        this._toast(mode === 'voice' ? 'Отсчёт теперь голосом' : 'Отсчёт теперь сочным звуком', 'emerald');
        this.render();
      });
    });

    // Окно окончательного ответа может оказаться ниже линии прокрутки —
    // подводим к нему один раз, когда оно появляется.
    const faBox = document.querySelector('.final-answer-box');
    if (faBox) {
      if (!this._faShown) {
        this._faShown = true;
        faBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    } else {
      this._faShown = false;
    }

    document.getElementById('form-final-answer')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('inp-final-answer');
      const text = String(input?.value || '').trim();
      if (!text) return;
      this.drafts.finalAnswerText = text;
      this._act('SUBMIT_FINAL_ANSWER', { text });
      this._toast('Окончательный ответ отправлен', 'emerald');
    });

    document.getElementById('btn-final-answer-close')?.addEventListener('click', () => {
      this.engine?.finishFinalAnswers();
    });
    document.querySelectorAll('[data-judge-final]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine?.judgeFinalAnswer(btn.dataset.judgeFinal, btn.dataset.correct === '1');
      });
    });

    document.getElementById('btn-skip-round')?.addEventListener('click', () => {
      if (confirm('Завершить текущий раунд и перейти дальше?')) {
        this.engine?.advanceRoundOrFinal();
      }
    });

    // Шулер: карту тянут касанием по вееру, а не кнопкой.
    document.querySelectorAll('[data-shuffler-draw]').forEach((deck) => {
      const draw = (event) => {
        // Выбранная карта под курсором (по умолчанию центральная, для клавиатуры)
        // подаётся вверх, остальные гаснут; дальше её переворачивает движок.
        const pressed = event?.target?.closest?.('.scard');
        const slot = pressed ? Number(pressed.dataset.pick) : 2;
        const actorId = deck.dataset.shufflerDraw;
        this._shufflerPick = { actorId, index: Number.isFinite(slot) ? slot : 2 };
        pressed?.classList.add('is-chosen');
        sound.playShufflerPick();
        deck.classList.add('is-picking');
        if (this.role === 'host') {
          // Шулер всегда бьёт по тянувшему — ведущий лишь открывает ему карту.
          const actorId = deck.dataset.shufflerDraw;
          if (actorId) this.engine?.resolveNothingPersonal(actorId, actorId);
          return;
        }
        // Защита от двойного клика — только в пределах этой сцены и на пару секунд.
        // Раньше флаг ставился навсегда: при следующем шулере (или если сообщение
        // потерялось при переподключении) карта больше не тянулась до перезахода,
        // а ведущий шулера пропустить не может — игра вставала.
        const sceneKey = `${this.view?.questionView?.questionKey || ''}:${actorId || ''}`;
        const last = this._shufflerDrawSent;
        if (last && last.key === sceneKey && Date.now() - last.at < SHUFFLER_DRAW_RETRY_MS) return;
        this._shufflerDrawSent = { key: sceneKey, at: Date.now() };
        this._act('RESOLVE_NOTHING_PERSONAL', { targetId: this.playerId });
      };
      deck.addEventListener('click', (event) => draw(event));
      deck.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); draw(null); }
      });
    });

    document.querySelectorAll('[data-skip-modifier]').forEach((btn) => {
      btn.addEventListener('click', () => { this.engine?.skipModifier('__host__'); });
    });

    // Вард: подтверждает выбравший вопрос (или ведущий)
    document.querySelectorAll('[data-ward-ack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.role === 'host') this.engine?.ackWardReveal('__host__');
        else this._act('WARD_ACK');
      });
    });

    // Слот-машина: ставку, прокрутку и отказ шлёт только выбравший
    document.querySelectorAll('[data-slot-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.slotAction;
        const amount = Number(document.getElementById('slot-stake')?.value || 0);
        if (this.role === 'host') {
          this.engine?.slotAction('__host__', action, amount);
        } else {
          this._act('SLOT_ACTION', { slotAction: action, amount });
        }
      });
    });

    // Модификатор «Ничего личного»
    document.querySelectorAll('[data-np-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.npTarget;
        if (this.role === 'host') {
          this.engine?.resolveNothingPersonal('__host__', targetId);
        } else {
          this._act('RESOLVE_NOTHING_PERSONAL', { targetId });
        }
      });
    });

    // Кот в мешке
    document.querySelectorAll('[data-cat-cost]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.drafts.catChoiceCost = Number(btn.dataset.catCost);
        this.render();
      });
    });

    document.querySelectorAll('[data-cat-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.catTarget === '__demo__' ? null : btn.dataset.catTarget;
        const cost = this.drafts.catChoiceCost || this.view?.catState?.chosenCost;
        this.drafts.catChoiceCost = null;
        if (this.role === 'host') {
          this.engine?.assignCatTarget('__host__', targetId, cost);
        } else {
          this._act('ASSIGN_CAT', { targetId, cost });
        }
      });
    });

    // Аукцион
    const aucInp = document.getElementById('inp-auc-bid');
    aucInp?.addEventListener('input', () => {
      this.drafts.auctionBid = aucInp.value;
    });

    const sendAuc = (type, amount = null) => {
      this.drafts.auctionBid = '';
      if (this.role === 'host') {
        this.engine?.handleAuctionAction('__host__', { type, amount });
      } else {
        this._act('AUCTION_ACTION', { type, amount });
      }
    };

    document.getElementById('btn-auc-auto-open')?.addEventListener('click', () => sendAuc('bid', this.view?.auctionState?.nominalCost));
    document.getElementById('btn-auc-bid')?.addEventListener('click', () => sendAuc('bid', Number(aucInp?.value)));
    document.getElementById('btn-auc-allin')?.addEventListener('click', () => sendAuc('all_in'));
    document.getElementById('btn-auc-pass')?.addEventListener('click', () => sendAuc('pass'));

    document.getElementById('btn-force-auc-go')?.addEventListener('click', () => {
      const pid = document.getElementById('sel-force-auc-player')?.value;
      const stake = Number(document.getElementById('inp-force-auc-stake')?.value);
      if (pid) this.engine?.hostForceAuction(pid, stake);
    });

    // Native click fires once on both touch and mouse; avoid pointerdown+click double-firing.
    const buzzerBtn = document.getElementById('btn-big-buzzer');
    buzzerBtn?.addEventListener('click', (event) => {
      event.preventDefault();
      this._handlePlayerBuzzAttempt();
    });

    const pAnsInp = document.getElementById('inp-player-answer');
    pAnsInp?.addEventListener('input', () => {
      this.drafts.answerText = pAnsInp.value;
      // Страховка: любой отправленный по Enter ответ уходит в движок, даже
      // если перерисовка случилась раньше, чем обновился черновик.
      this._lastTypedAnswer = pAnsInp.value;
    });
    pAnsInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        this._submitPlayerAnswerText(pAnsInp.value);
      }
    });

    document.getElementById('form-player-answer')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this._submitPlayerAnswerText(document.getElementById('inp-player-answer')?.value ?? this.drafts.answerText);
    });
    document.getElementById('btn-player-answer-done')?.addEventListener('click', () => {
      this._act('ANSWER_DONE');
    });

    // Кнопки подсказок игроков
    document.querySelectorAll('[data-use-hint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hintKind = btn.dataset.useHint;
        if (!hintKind) return;
        sound.init();
        if (this.role === 'player') {
          this._act('USE_HINT', { hintKind });
        }
      });
    });

    // Кнопки Ведущего
    document.getElementById('btn-host-unlock')?.addEventListener('click', () => this.engine?.unlockBuzzing());
    document.getElementById('btn-host-public-hint')?.addEventListener('click', () => this.engine?.revealPublicHint());
    document.getElementById('btn-judge-yes')?.addEventListener('click', () => this.engine?.judgeCurrentAnswer(true));
    document.getElementById('btn-judge-no')?.addEventListener('click', () => this.engine?.judgeCurrentAnswer(false));
    document.getElementById('btn-pause-timer')?.addEventListener('click', () => this.engine?.togglePauseTimer());
    document.getElementById('btn-skip-question')?.addEventListener('click', () => this.engine?.skipOrRevealQuestion());
    document.getElementById('btn-back-to-board')?.addEventListener('click', () => {
      this.engine?.returnToBoard();
      if (this.soloMode) this._refreshSoloView();
    });

    // Финал
    document.getElementById('btn-rescue-final')?.addEventListener('click', () => this.engine?.grantFinalRescueBonus());
    document.getElementById('btn-end-no-final')?.addEventListener('click', () => this.engine?.finishWithoutFinal());

    document.querySelectorAll('[data-strike-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.strikeTheme);
        if (this.role === 'host') {
          this.engine?.eliminateFinalTheme('__host__', idx);
        } else {
          this._act('ELIMINATE_FINAL_THEME', { themeIndex: idx });
        }
      });
    });

    document.querySelectorAll('[data-qbet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.drafts.finalBet = btn.dataset.qbet;
        this.render();
      });
    });

    const finBetInp = document.getElementById('inp-final-bet');
    finBetInp?.addEventListener('input', () => {
      this.drafts.finalBet = finBetInp.value;
    });

    document.getElementById('btn-submit-final-bet')?.addEventListener('click', () => {
      const val = Number(finBetInp?.value || this.drafts.finalBet || 1);
      this._act('SUBMIT_FINAL_BET', { amount: val });
    });

    document.getElementById('btn-host-force-final-q')?.addEventListener('click', () => {
      this.engine?.hostForceStartFinalQuestion();
    });

    const finAnsInp = document.getElementById('inp-final-answer');
    finAnsInp?.addEventListener('input', () => {
      this.drafts.finalAnswer = finAnsInp.value;
      this._act('FINAL_DRAFT', { text: finAnsInp.value });
    });

    document.getElementById('form-final-answer')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.soloMode) { this._submitSoloFinal(); return; }
      this._act('SUBMIT_ANSWER_TEXT', { text: this.drafts.finalAnswer });
    });

    document.getElementById('btn-host-force-reveal')?.addEventListener('click', () => {
      this.engine?.hostForceFinalReveal();
    });

    const revealAllFinalAnswers = () => this.engine?.revealAllFinalistAnswers?.();
    document.getElementById('btn-reveal-all-fin-ans')?.addEventListener('click', revealAllFinalAnswers);
    document.getElementById('btn-reveal-all-fin-ans-2')?.addEventListener('click', revealAllFinalAnswers);
    document.getElementById('btn-reveal-fin-ans')?.addEventListener('click', () => {
      this.engine?.revealNextFinalistAnswer();
    });
    document.getElementById('btn-fin-judge-yes')?.addEventListener('click', () => {
      this.engine?.judgeFinalist(true);
    });
    document.getElementById('btn-fin-judge-no')?.addEventListener('click', () => {
      this.engine?.judgeFinalist(false);
    });
    document.getElementById('btn-show-podium')?.addEventListener('click', () => {
      this.engine?.finishGameToPodium();
      if (this.soloMode) this._refreshSoloView();
    });
    document.getElementById('btn-play-again-lobby')?.addEventListener('click', () => {
      if (this.soloMode) {
        // В одиночке лобби бессмысленно: сразу начинаем новый заход. Игрок
        // остаётся тем же, поэтому просто возвращаем его в состав.
        this.engine?.resetToLobby();
        this.engine?.handlePlayerJoin(String(this.playerId), {
          name: this.profile.name.trim(),
          bio: this.profile.bio || '',
          avatar: this.profile.avatar,
          color: this.profile.color,
          look: this.profile.look
        });
        this.engine?.startGame();
        this.engine?.distributeCategoryAmmo('__host__');
        this.engine?.startCategoryBattle('__host__');
        this.engine?.skipCategorySelection('__host__');
        this._refreshSoloView();
        return;
      }
      this.engine?.resetToLobby();
    });

    // Пульт ведущего
    document.getElementById('btn-host-tools')?.addEventListener('click', () => {
      this.hostModalOpen = true;
      this.render();
    });
    document.getElementById('btn-close-host-tools')?.addEventListener('click', () => {
      this.hostModalOpen = false;
      this.render();
    });
    document.getElementById('host-tools-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'host-tools-backdrop') {
        this.hostModalOpen = false;
        this.render();
      }
    });

    document.querySelectorAll('[data-adj-score]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [pid, deltaStr] = btn.dataset.adjScore.split(':');
        this.engine?.adjustScore(pid, Number(deltaStr), false);
      });
    });
    document.getElementById('btn-appeal')?.addEventListener('click', () => {
      if (this.role === 'host') return;
      if (this.role === 'player') this._act('APPEAL');
    });
    document.querySelectorAll('[data-appeal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine?.resolveAppeal('__host__', btn.dataset.appeal === 'accept');
      });
    });
    document.querySelectorAll('[data-golden]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = this.engine?.state.players.find((x) => x.id === btn.dataset.golden);
        this.engine?.setGoldenMouth('__host__', btn.dataset.golden, !p?.goldenMouth);
      });
    });
    document.querySelectorAll('[data-golden-fine]').forEach((btn) => {
      btn.addEventListener('click', () => this.engine?.fineGoldenMouth('__host__', btn.dataset.goldenFine));
    });
    document.getElementById('btn-dice')?.addEventListener('click', () => {
      if (this.role === 'player') this._act('ROLL_DICE');
    });
    document.querySelectorAll('[data-q-effect]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine?.setQuestionEffect('__host__', btn.dataset.qEffect);
      });
    });
    document.getElementById('btn-divine-curse')?.addEventListener('click', () => {
      this.engine?.divineCurse('__host__');
    });
    document.getElementById('btn-swap-scores')?.addEventListener('click', () => {
      const a = document.getElementById('swap-a')?.value;
      const b = document.getElementById('swap-b')?.value;
      this.engine?.swapScores('__host__', a, b);
    });

    document.querySelectorAll('[data-zero-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine?.adjustScore(btn.dataset.zeroPlayer, 0, true);
      });
    });

    document.querySelectorAll('[data-exact-score]').forEach((inp) => {
      inp.addEventListener('change', () => {
        this.engine?.adjustScore(inp.dataset.exactScore, Number(inp.value), true);
      });
    });

    document.querySelectorAll('[data-set-chooser]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine?.setChooser(btn.dataset.setChooser);
      });
    });

    document.querySelectorAll('[data-kick-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('Удалить игрока из комнаты?')) {
          this.engine?.removePlayer(btn.dataset.kickPlayer);
        }
      });
    });

    document.getElementById('btn-ht-return-board')?.addEventListener('click', () => {
      this.hostModalOpen = false;
      this.engine?.returnToBoard();
    });
    document.getElementById('btn-ht-next-round')?.addEventListener('click', () => {
      this.hostModalOpen = false;
      this.engine?.advanceRoundOrFinal();
    });
    document.getElementById('btn-ht-reset-lobby')?.addEventListener('click', () => {
      if (confirm('Сбросить текущую партию и вернуть всех игроков в лобби?')) {
        this.hostModalOpen = false;
        this.engine?.resetToLobby();
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__svoyaIgraApp = new SvoyaIgraApp();
  startSnow();
  startLiveScene(); // встаёт перед снегом: снег падает поверх сцены
  initButtonFx();
});
