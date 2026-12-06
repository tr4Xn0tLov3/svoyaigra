// Авторитетный игровой движок «Своей игры» (работает на стороне Ведущего)

import { normalizeLook } from './avatar-outfits.js?v=outfit-16';

// Максимум тем в раунде: пак может отдавать 25 плиток на колесо.
const MAX_ROUND_THEMES = 25;
// Варды: метки на вопросах. Игрок, открывший вопрос с вардом, видит до 5 пакостей
// в квадрате 3×3 вокруг вопроса (сам вопрос в центре).
const WARDS_PER_ROUND = 2;
// Поле колеса в раунде может вмещать до 40 тем (пак растёт); выбор ведущего — по-прежнему до 25.
const ROUND_THEME_LIMIT = 40;

// «Что больше: X или Y?» — две картинки слева и справа, «или» посередине, подписи снизу.
function normalizeVersus(v) {
  if (!v || !Array.isArray(v.sides) || v.sides.length !== 2) return null;
  return {
    middle: String(v.middle || 'или'),
    sides: v.sides.map((side) => ({ image: String(side?.image || ''), caption: String(side?.caption || '') }))
  };
}

// Перемешивает пул тем и оставляет на конвейере ровно count плиток в случайном
// порядке. Если передан familyOf, сначала берём по одной теме из разных семейств
// («Мемы: …» и «Мемы: …» склеиваются в одну плитку), чтобы плиток было ровно count.
function pickWheelThemes(pool, count, familyOf = null) {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const size = Math.max(1, Math.min(count, shuffled.length));
  if (!familyOf) return shuffled.slice(0, size);
  const seen = new Set();
  const unique = [];
  const twins = [];
  for (const index of shuffled) {
    const family = familyOf(index);
    if (seen.has(family)) twins.push(index);
    else { seen.add(family); unique.push(index); }
  }
  return [...unique, ...twins].slice(0, size);
}

export const AVATARS = [
  './packs/media/avatars/animal-cat.jpg',
  './packs/media/avatars/animal-fox.jpg',
  './packs/media/avatars/animal-hyena.jpg',
  './packs/media/avatars/animal-gorilla.jpg',
  './packs/media/avatars/animal-eagle.jpg',
  './packs/media/avatars/animal-monkey.jpg',
  './packs/media/avatars/animal-goat.jpg',
  './packs/media/avatars/animal-pig.jpg',
  './packs/media/avatars/animal-elephant.jpg',
  './packs/media/avatars/animal-rabbit.jpg',
  './packs/media/avatars/animal-penguin.jpg',
  './packs/media/avatars/animal-shark.jpg'
];
export const COLORS = ['#f5c451', '#ef4444', '#22c55e', '#ea580c', '#ec4899', '#a855f7', '#eab308', '#84cc16'];
export const SCORE_ZERO_VFX_DURATION_MS = 1620;
// Огненная рамка на карточке жертвы: столько все видят, на кого летит пакость,
// прежде чем грянет полноэкранный взрыв и счёт обнулится.
export const SCORE_ZERO_CHARGE_MS = 1600;
// Сколько карта шулера висит перевёрнутой, прежде чем откроется вопрос.
export const SHUFFLE_REVEAL_MS = 2100;
// Пауза между рамкой и взрывом.
export const SCORE_ZERO_PAUSE_MS = 800;
// Бонус отстающему: отставание от среднего на 5000+ даёт +50% за следующий верный ответ.
export const CATCH_UP_GAP = 5000;
// Пункт 23: ставка кубиков (решение: фиксированная, 500).
export const DICE_STAKE = 500;
// Пункт 24: золотой рот — +250% от самого дорогого вопроса раунда или −250% штрафом ведущего.
export const GOLDEN_MOUTH_MULT = 2.5;
// Пункт 28: ачивки (список по выбору пользователя).
export const ACHIEVEMENTS = {
  first_correct: { icon: '🥇', title: 'Первый верный ответ' },
  streak5: { icon: '🔥', title: '5 верных подряд' },
  first_five: { icon: '⚡', title: '5 верных подряд первым' },
  out_of_minus: { icon: '🧗', title: 'Выбрался из минуса' },
  shield_saved: { icon: '🛡️', title: 'Щит спас от минуса' },
  five_wrong: { icon: '🥴', title: 'Пять ошибок — щит выдан' },
  catch_up: { icon: '📈', title: 'Камбэк: бонус отстающему' }
};
// Пункт 11: патронов у игрока N+1. На конвейере тем на одну больше, чем патронов:
// 5 патронов — 6 тем на выбор.
export function playerShotsPerPlayer(subtopicsPerRound) {
  return Math.max(1, Math.floor(Number(subtopicsPerRound) || 5)) + 1;
}
export function wheelBoardSize(subtopicsPerRound) {
  return playerShotsPerPlayer(subtopicsPerRound) + 1;
}
export const CATCH_UP_BONUS = 0.5;
// Пять ошибок подряд не нужны: счётчик копится, на пятой даётся щит и обнуляется.
export const WRONG_FOR_SHIELD = 5;
// Пять верных подряд первым нажавшим → кляп на следующий вопрос.
export const FIRST_STREAK_FOR_MUTE = 5;

// Базовый шаг цены вопроса по уровням (Уровень 1 = от 100, Уровень 2 = от 500, Уровень 3 = от 1000)
export function getComebackBaseUnit(roundIndex) {
  if (roundIndex <= 0) return 100;
  if (roundIndex === 1) return 500;
  return 1000 * Math.pow(2, roundIndex - 2);
}

// Каталог весёлых пакостных модификаторов для игры с друзьями
export const MODIFIER_CATALOG = {
  slot_machine: {
    id: 'slot_machine',
    icon: '🎰',
    badge: '🎰 СЛОТ-МАШИНА',
    shortName: 'Слот-машина (ставка на барабан)',
    title: 'Рискнём очками на барабане?',
    desc: 'Выбравший ставит свои очки и крутит барабан: три одинаковых — ×3 от ставки, два — ставка возвращается, иначе ставка сгорает. Можно отказаться и отвечать на вопрос без ставки.',
    cta: '🎰 Крутить!',
    allowSelf: true,
    tone: 'amber'
  },
  nothing_personal: {
    id: 'nothing_personal',
    icon: '🕶️',
    badge: '🕶️ НИЧЕГО ЛИЧНОГО',
    shortName: 'Ничего личного (обнуление в 0)',
    title: 'Кому обнуляем все баллы в НОЛЬ?',
    desc: 'Выбирающий может превратить весь текущий счёт любого соперника в 0 ещё до показа вопроса!',
    cta: '💥 Обнулить в 0!',
    allowSelf: false,
    tone: 'crimson'
  },
  mute_player: {
    id: 'mute_player',
    icon: '🤐',
    badge: '🤐 КЛЯП НА РОТ',
    shortName: 'Кляп (блок кнопки сопернику)',
    title: 'Кому заклеим рот на этот вопрос?',
    desc: 'Выбранный соперник лишается кнопки ответа на весь текущий вопрос — главный знаток посидит в тишине!',
    cta: '🤐 Заблокировать кнопку!',
    allowSelf: false,
    tone: 'violet'
  },
  upside_down: {
    id: 'upside_down',
    icon: '🙃',
    badge: '🙃 ВВЕРХ ДНОМ',
    shortName: 'Вверх дном (переворот экрана на 180°)',
    title: 'Кому перевернём экран вверх тормашками?',
    desc: 'У выбранного игрока всё окно вопроса — и текст, и мем/кадр — перевернётся на 180° вверх ногами!',
    cta: '🙃 Перевернуть экран!',
    allowSelf: false,
    tone: 'amber'
  },
  mud_screen: {
    id: 'mud_screen',
    icon: '🧽',
    badge: '🧽 ГРЯЗЬ В ЭКРАН',
    shortName: 'Грязь в экран (нужно оттирать 8 раз)',
    title: 'Кому заляпаем экран грязью?',
    desc: 'Вопрос и картинка у жертвы замажутся густой кляксой — придётся 8 раз быстро тереть экран, теряя секунды!',
    cta: '🧽 Заляпать экран!',
    allowSelf: false,
    tone: 'emerald'
  },
  runaway_buzzer: {
    id: 'runaway_buzzer',
    icon: '🤡',
    badge: '🤡 УБЕГАЮЩАЯ КНОПКА',
    shortName: 'Убегающая кнопка (уворачивается 3 раза)',
    title: 'Чья кнопка ответа сойдёт с ума?',
    desc: 'У жертвы красная кнопка «ОТВЕТИТЬ» первые 3 нажатия будет с хохотом упрыгивать из-под пальца!',
    cta: '🤡 Подменить кнопку!',
    allowSelf: false,
    tone: 'pink'
  },
  score_steal: {
    id: 'score_steal',
    icon: '🧛',
    badge: '🧛 ГРАБЁЖ (ВАМПИР 25%)',
    shortName: 'Грабёж (кража 25% очков у соперника)',
    title: 'У кого откусим 25% баллов себе в карман?',
    desc: 'Выбирающий забирает себе четверть очков богатого соперника (или 200 баллов штрафа, если тот на нуле)!',
    cta: '🧛 Украсть очки!',
    allowSelf: false,
    tone: 'crimson'
  },
  shuffler: {
    id: 'shuffler',
    icon: '🃏',
    badge: '🃏 ШУЛЕР',
    shortName: 'Шулер (случайная пакость на себя)',
    title: 'Тянем карту из краплёной колоды!',
    desc: 'Колода сама решает, какая пакость тебе достанется: из всех модификаторов выпадает случайный. Выбирать некого — карту тянешь на себя, и вид пакости видно только после переворота.',
    cta: '🃏 Тянуть карту!',
    // Шулер всегда разыгрывается на себя, кроме кражи очков — её можно отдать сопернику.
    allowSelf: true,
    tone: 'violet'
  },
  voice_chipmunk: {
    id: 'voice_chipmunk',
    icon: '🐿️',
    badge: '🐿️ ПИСКЛЯВЫЙ ГОЛОС',
    shortName: 'Писклявый голос (соперники слышат бурундука)',
    title: 'Кому включим писклявый голос?',
    desc: 'Выбранный соперник весь текущий вопрос говорит в голосовом чате писклявым голосом — свои слова он слышит нормально, а вот остальные умирают со смеху.',
    cta: '🐿️ Включить писк!',
    allowSelf: false,
    tone: 'pink'
  },
  cursed_mark: {
    id: 'cursed_mark',
    icon: '💣',
    badge: '💣 ПРОКЛЯТАЯ МЕТКА (×2 / −2×)',
    shortName: 'Проклятая метка (×2 за ответ / −2× за ошибку)',
    title: 'На кого повесим проклятую метку двойных ставок?',
    desc: 'Проклятая метка удваивает выигрыш (+2×), но и ошибка бьёт двойным штрафом (−2×). Можно повесить её на соперника или рискнуть самому!',
    cta: '💣 Повесить проклятую метку ×2!',
    allowSelf: true,
    tone: 'amber'
  },
  // Пакости на вопросе, которые срабатывают сами (без пульта ведущего).
  // auto: 'flag' — эффект вопроса; 'curse' — божественная кара; 'swap' — обмен лидера и последнего.
  inversion: {
    id: 'inversion',
    icon: '🔄',
    badge: '🔄 ИНВЕРСИЯ',
    shortName: 'Инверсия',
    title: 'Инверсия: верный ответ отнимает очки, неверный даёт',
    desc: 'Верный ответ отнимает очки, неверный — начисляет.',
    tone: 'purple',
    auto: 'flag'
  },
  not_proven: {
    id: 'not_proven',
    icon: '🙈',
    badge: '🙈 НЕ ДОКАЗАЛИ',
    shortName: 'Не доказали',
    title: '«Не доказали»: первый, кто нажмёт, теряет очки, вопрос закрыт',
    desc: 'Первый, кто нажмёт кнопку, теряет очки, вопрос закрывается.',
    tone: 'red',
    auto: 'flag'
  },
  party: {
    id: 'party',
    icon: '🎉',
    badge: '🎉 ВЕЧЕРИНКА',
    shortName: 'Вечеринка',
    title: 'Вечеринка: текст вопроса плывёт и меняет цвета',
    desc: 'Текст вопроса плывёт и меняет цвета.',
    tone: 'amber',
    auto: 'flag'
  },
  divine_curse: {
    id: 'divine_curse',
    icon: '⚡',
    badge: '⚡ КАРА',
    shortName: 'Божественная кара',
    title: 'Божественная кара: у всех игроков минус 25% очков',
    desc: 'У всех игроков со счётом сгорает четверть очков.',
    tone: 'red',
    auto: 'curse'
  },
  swap_scores: {
    id: 'swap_scores',
    icon: '🔁',
    badge: '🔁 ОБМЕН',
    shortName: 'Обмен очками',
    title: 'Обмен: лидер и последний меняются очками',
    desc: 'Лидер и последний игрок меняются счётом.',
    tone: 'purple',
    auto: 'swap'
  }
};

export const AUTO_MODIFIER_IDS = new Set(['inversion', 'not_proven', 'party', 'divine_curse', 'swap_scores']);
// Какой флаг вопроса включает пакость (rt.effects).
const AUTO_FLAG_BY_MODIFIER = { inversion: 'inversion', not_proven: 'notProven', party: 'party' };

// Модификаторы, которые временно не выпадают в игре. Код и каталог остаются:
// чтобы вернуть, достаточно убрать id из набора.
export const HIDDEN_MODIFIER_IDS = new Set(['slot_machine']);
export const MODIFIER_IDS = Object.keys(MODIFIER_CATALOG).filter((id) => !HIDDEN_MODIFIER_IDS.has(id));

// Барабан слот-машины: символы равновероятны; тройка даёт ×3 от ставки.
export const SLOT_SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'];

export class GameEngine {
  constructor({ roomCode, onChange, onSound }) {
    this.roomCode = roomCode;
    this.onChange = onChange || (() => {});
    this.onSound = onSound || (() => {});

    this.pack = null;
    // Stored only in the host engine; never copied onto the public player state.
    this.privateNothingPersonalShields = new Set();
    this._cellPreviewTimeout = null;
    // Увеличенные комфортные таймеры и шкала камбэка (100 -> 500 -> 1000) по умолчанию!
    this.settings = {
      buzzMode: 'auto_delay',      // always preview before buzzing; auto_delay gives a longer reading pause
      buzzTimeSec: 30,              // 30 секунд подумать и нажать кнопку
      answerTimeSec: 30,            // 30 секунд спокойно сформулировать ответ
      finalTimeSec: 60,             // 60 секунд в Финале
      wrongPenalty: 'full',         // 'full' | 'half' | 'none'
      priceScaleMode: 'comeback',   // 'comeback' (Ур.1 от 100, Ур.2 от 500, Ур.3 от 1000) | 'pack'
      subtopicsPerRound: 5,
      nothingPersonalMode: 'party', // 'party' (микс всех 7 пакостей!) | 'chaos' | 'pack_only' | '0'
      modifiersPerRound: [],
      hintsMode: 'standard',        // 'standard' (по 3 игроку + ведущий) | 'generous' (по 6) | 'host_only' | 'off'
      falseStartLockSec: 3
    };

    this.state = this._createInitialState();
    this.pendingZeroOutTimer = null;
    this._tickInterval = setInterval(() => this._onTick(), 200);
    this._lastTickSecondBeep = null;
  }

  _createInitialState() {
    return {
      roomCode: this.roomCode,
      // Фазы: lobby | category_select | board | nothing_personal | cat_select | auction | question | final_no_players | final_themes | final_bets | final_question | final_reveal | podium
      phase: 'lobby',
      roundIndex: 0,
      categorySelection: null,
      categoryAmmoTotalByPlayer: {},
      categoryAmmoUsedByPlayer: {},
      categoryAmmoDistributed: false,
      lastCategoryStarterId: null,
      selectedThemeIndexesByRound: [],
      playedCells: [],
      runtimeModifiers: [], // [roundIdx][themeIdx][qIdx] = null | 'nothing_personal'
      runtimeWards: [], // [roundIdx][themeIdx][qIdx] = true | false
      eventLog: [], // пункт 3b: журнал изменений очков
      appeal: null, // пункт 3a: { playerId, name, delta, status: 'pending' }
      wardReveal: null, // { actorId, items, grid, square, seq } на фазе ward_reveal
      wardSquare: null, // квадрат варда на доске для игрока, который его вскрыл: { playerId, roundIndex, themeIndex, qIndex, grid }
      players: [],
      spectatorsCount: 0,
      chooserId: null,

      activeCell: null,    // { roundIndex, themeIndex, qIndex, themeName, nominalCost, question, modifier }
      modifierState: null, // { kind, actorId, selfOnly? }
      slotState: null, // { actorId, status: 'choose'|'bet'|'result', stake, reels, outcome, delta, questionPassed, seq }
      slotLockedPlayerId: null, // выбравший после ставки не отвечает на этот вопрос
      modifierRefusal: null, // { reason, seq } — почему цель не принята
      shuffleReveal: null, // { drawnKind, actorName, targetName, seq } — карта шулера
      // Кто и когда перевернул карту: клиенты проигрывают «слёт карт» ровно в этот момент.
      shuffleDrawnAt: null,
      // true, пока перевёрнутая карта показана и вопрос ещё не открыт
      shuffleRevealPending: false,
      activeCurse: null,   // Current modifier effect, if any.
      cursedMark: null,    // Persistent ×2 mark; remains until its target answers correctly.
      catState: null,
      auctionState: null,
      questionRuntime: null,
      finalState: null,

      timer: {
        kind: null,
        durationMs: 0,
        remainingMs: 0,
        startedAt: 0,
        running: false
      },

      lastZeroedPlayerId: null,
      zeroOutEvent: null,
      scoreStealEvent: null,
      pendingZeroOut: null,
      eventBanner: null,
      soundSeq: 0,
      lastSound: null
    };
  }

  destroy() {
    clearInterval(this._tickInterval);
    clearTimeout(this.pendingZeroOutTimer);
    clearTimeout(this._shuffleRevealTimer);
  }

  /**
   * Перевёрнутая карта должна успеть перевернуться, а остальные — слететь вниз.
   * Держим сцену ещё SHUFFLE_REVEAL_MS и только потом открываем вопрос.
   * «Ничего личного» открывает вопрос своим путём — после взрыва.
   */
  _scheduleShuffleProceed(delayMs = SHUFFLE_REVEAL_MS) {
    this.state.shuffleRevealPending = true;
    clearTimeout(this._shuffleRevealTimer);
    this._shuffleRevealTimer = setTimeout(() => this.finishShuffleReveal(), Math.max(0, delayMs));
    this._emit();
  }

  /** Карта провисела свой срок — открываем вопрос. */
  finishShuffleReveal() {
    clearTimeout(this._shuffleRevealTimer);
    this._shuffleRevealTimer = null;
    this.state.shuffleRevealPending = false;
    // Сцену могли закрыть другим путём (щит, взрыв) — тогда просто выходим.
    if (this.state.phase !== 'nothing_personal') return;
    // Карту посмотрели — сцена закрывается вместе с вопросом.
    this.state.modifierState = null;
    this._proceedToCellQuestion(true);
    this._emit();
  }

  // Хост перезагрузил вкладку, пока карта висела на экране — доводим паузу.
  resumeShuffleReveal() {
    if (!this.state.shuffleRevealPending) return false;
    this._scheduleShuffleProceed();
    return true;
  }

  _schedulePendingZeroOut(seq, delayMs) {
    clearTimeout(this.pendingZeroOutTimer);
    this.pendingZeroOutTimer = setTimeout(() => {
      this.pendingZeroOutTimer = null;
      this._finishPendingZeroOut(seq);
    }, Math.max(0, delayMs));
  }

  // The cell preview is a short setTimeout, so a host refresh during it would
  // otherwise leave the room stuck on a phase that has no exit UI.
  resumeCellPreview() {
    const cell = this.state.activeCell;
    if (this.state.phase !== 'cell_preview' || !cell) return false;
    const modifier = cell.modifier;
    clearTimeout(this._cellPreviewTimeout);
    if (modifier && MODIFIER_CATALOG[modifier]) this._enterModifierPhase(modifier);
    else this._proceedToCellQuestion(true);
    return true;
  }

  resumePendingZeroOut() {
    const pending = this.state.pendingZeroOut;
    if (pending) this._schedulePendingZeroOut(pending.seq, Number(pending.finishAt) - Date.now());
  }

  _finishPendingZeroOut(seq) {
    const pending = this.state.pendingZeroOut;
    if (!pending || pending.seq !== seq) return;
    const victim = this.state.players.find((player) => player.id === pending.targetId);
    const actor = this.state.players.find((player) => player.id === pending.actorId);
    if (victim) {
      victim.score = 0;
      victim.stats.wasZeroed = (victim.stats.wasZeroed || 0) + 1;
      this.state.lastZeroedPlayerId = victim.id;
      if (actor) actor.stats.zeroedOthers = (actor.stats.zeroedOthers || 0) + 1;
    }
    this.state.pendingZeroOut = null;
    this.state.modifierState = null;
    this._banner(`🕶️ Ничего личного! ${pending.actorName} обнулил счёт ${pending.targetName} (было ${pending.oldScore} → 0)!`, 'red');
    // Сцена модификатора закрыта взрывом — отложенный переход больше не нужен.
    clearTimeout(this._shuffleRevealTimer);
    this._shuffleRevealTimer = null;
    this.state.shuffleRevealPending = false;
    // The blast sound is fired by the client at the exact moment the full-screen
    // animation ignites, so the impact lands with the first frame everywhere.
    // Вопрос открываем, только если сцена модификатора ещё на экране: повторный
    // вход в вопрос сбросил бы уже идущий раунд ответов.
    if (this.state.phase === 'nothing_personal') this._proceedToCellQuestion(true);
    else this._emit();
  }

  setPack(packData) {
    this.pack = this._normalizePack(packData);
    if (this.state.phase === 'lobby') {
      this.state.categoryAmmoDistributed = false;
      this.state.categoryAmmoTotalByPlayer = {};
      this.state.categoryAmmoUsedByPlayer = {};
    }
    this._rebuildCellsAndModifiers();
    this._emit();
  }

  _getEffectiveCellCost(roundIndex, qIndex, rawCost) {
    if (this.settings.priceScaleMode === 'comeback') {
      return (qIndex + 1) * getComebackBaseUnit(roundIndex);
    }
    return Number(rawCost) || (qIndex + 1) * getComebackBaseUnit(roundIndex);
  }

  _rebuildCellsAndModifiers() {
    if (!this.pack) return;
    this.state.playedCells = this.pack.rounds.map((r) =>
      r.themes.map((t) => t.questions.map(() => false))
    );

    const mode = this.settings.nothingPersonalMode;
    const pool = ['nothing_personal', 'mute_player', 'upside_down', 'mud_screen', 'runaway_buzzer', 'score_steal', 'voice_chipmunk', 'cursed_mark', 'shuffler', 'inversion', 'not_proven', 'party', 'divine_curse', 'swap_scores'];

    this.state.runtimeModifiers = this.pack.rounds.map((r) => {
      const grid = r.themes.map((t) =>
        t.questions.map((q) => (mode === '0' ? null : q.modifier || null))
      );

      // Режим бойни: распределяем по всем темам раунда (на случай, если выбор тем не делался).
      // Точное распределение на выбранные темы выполняется в момент старта доски.
      if (mode === 'massacre') {
        this._assignMassacre(grid, r, r.themes.map((_, index) => index));
        return grid;
      }

      if (mode === '0' || mode === 'pack_only') return grid;

      let existingCount = 0;
      const existingCells = [];
      const candidates = [];
      r.themes.forEach((t, tIdx) => {
        t.questions.forEach((q, qIdx) => {
          if (grid[tIdx][qIdx]) {
            existingCount += 1;
            existingCells.push([tIdx, qIdx]);
          } else if (q.type === 'normal') {
            candidates.push([tIdx, qIdx]);
          }
        });
      });

      const configuredCounts = Array.isArray(this.settings.modifiersPerRound) ? this.settings.modifiersPerRound : [];
      const fallbackCount = mode === 'chaos' ? 9 : mode === '2' ? 2 : mode === '4' ? 4 : 5;
      const configuredCount = configuredCounts[this.pack.rounds.indexOf(r)];
      const targetTotal = Math.max(0, Math.min(MAX_ROUND_THEMES, configuredCount === undefined || configuredCount === '' ? fallbackCount : Number(configuredCount) || 0));

      for (let i = existingCells.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [existingCells[i], existingCells[j]] = [existingCells[j], existingCells[i]];
      }
      while (existingCount > targetTotal && existingCells.length) {
        const [ti, qi] = existingCells.pop();
        grid[ti][qi] = null;
        existingCount -= 1;
      }

      const targetExtra = Math.max(0, targetTotal - existingCount);

      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }

      // Равномерно чередуем все 7 типов весёлых пакостей
      const offset = Math.floor(Math.random() * pool.length);
      for (let k = 0; k < Math.min(targetExtra, candidates.length); k++) {
        const [ti, qi] = candidates[k];
        grid[ti][qi] = pool[(offset + k) % pool.length];
      }

      return grid;
    });
    // Варды ставятся после выбора тем (см. _placeWardsForSelection): до этого поля нет.
    this.state.runtimeWards = this.pack.rounds.map((r) => r.themes.map((t) => t.questions.map(() => false)));
  }

  // Варды на табло: ровно WARDS_PER_ROUND меток на выбранных темах каждого раунда.
  // Сначала обычные вопросы без пакости, потом с пакостью, потом любые — чтобы метки всегда были.
  _placeWardsForSelection(roundIndex, themeIndexes) {
    const round = this.pack?.rounds?.[roundIndex];
    if (!round) return;
    const mods = this.state.runtimeModifiers?.[roundIndex] || [];
    const grid = round.themes.map((t) => t.questions.map(() => false));
    const candidates = [];
    for (const ti of themeIndexes) {
      (round.themes[ti]?.questions || []).forEach((q, qi) => candidates.push([ti, qi, q]));
    }
    const tiers = [
      (ti, qi, q) => q.type === 'normal' && !mods[ti]?.[qi],
      (ti, qi, q) => q.type === 'normal',
      () => true,
    ];
    let count = 0;
    for (const accept of tiers) {
      const pool = candidates.filter(([ti, qi, q]) => accept(ti, qi, q) && !grid[ti][qi]);
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      for (const [ti, qi] of pool) {
        if (count >= WARDS_PER_ROUND) break;
        grid[ti][qi] = true;
        count += 1;
      }
      if (count >= WARDS_PER_ROUND) break;
    }
    this.state.runtimeWards ||= [];
    this.state.runtimeWards[roundIndex] = grid;
  }

  // Выбор тем подтверждён: бойня пакостей, затем варды на итоговом табло.
  _settleBoardForSelection(roundIndex, themeIndexes) {
    this._applyMassacreForSelection(roundIndex, themeIndexes);
    this._placeWardsForSelection(roundIndex, themeIndexes);
  }

  // Все пакости в квадрате 3×3 вокруг вопроса (сам вопрос не входит).
  // Квадрат 3×3 вокруг вопроса (row-major, центр — сам вопрос).
  // Все пакости квадрата, без ограничения.
  _wardRevealGrid(rIdx, themeIndex, qIndex) {
    const round = this.pack?.rounds?.[rIdx];
    const mods = this.state.runtimeModifiers?.[rIdx] || [];
    const cols = this._wardColumns(rIdx, themeIndex);
    const grid = [];
    let used = 0;
    for (let dt = -1; dt <= 1; dt += 1) {
      for (let dq = -1; dq <= 1; dq += 1) {
        if (!dt && !dq) { grid.push({ center: true }); continue; }
        const t = cols[dt + 1];
        const q = qIndex + dq;
        const theme = round?.themes?.[t];
        const question = theme?.questions?.[q];
        const kind = mods[t]?.[q] || null;
        const valid = question && kind && !HIDDEN_MODIFIER_IDS.has(kind) && MODIFIER_CATALOG[kind];
        if (!valid) { grid.push(null); continue; }
        used += 1;
        grid.push({
          themeName: theme.name,
          cost: this._getEffectiveCellCost(rIdx, q, question.cost),
          modifierId: kind,
          icon: MODIFIER_CATALOG[kind].icon,
          title: MODIFIER_CATALOG[kind].shortName || MODIFIER_CATALOG[kind].title
        });
      }
    }
    return grid;
  }

  // Порядок тем, которые реально стоят на доске раунда (как в _renderBoard / buildViewFor).
  _boardThemeOrder(rIdx) {
    const picked = this.state.selectedThemeIndexesByRound?.[rIdx];
    if (Array.isArray(picked) && picked.length) return picked;
    return (this.pack?.rounds?.[rIdx]?.themes || []).map((_, index) => index);
  }

  // Колонки квадрата варда: [левая тема, центральная, правая] — соседи по доске, а не по паку.
  // Если соседней темы на доске нет, её колонка null: пакости из неё не попадают в квадрат.
  _wardColumns(rIdx, themeIndex) {
    const order = this._boardThemeOrder(rIdx);
    const pos = order.indexOf(themeIndex);
    if (pos < 0) return [null, themeIndex, null];
    return [order[pos - 1] ?? null, themeIndex, order[pos + 1] ?? null];
  }

  // Квадрат варда, который видит именно этот игрок на доске (только в текущем раунде).
  _wardSquareFor(viewerId) {
    const sq = this.state.wardSquare;
    if (!sq || sq.playerId !== viewerId || sq.roundIndex !== this.state.roundIndex) return null;
    return sq;
  }

  // Отметка варда для клетки доски (только для вскрывшего игрока). Центр — сам вопрос, его не отмечаем.
  _wardMarkFor(sq, tIdx, qIdx) {
    if (!sq) return null;
    const cols = sq.columns || [sq.themeIndex - 1, sq.themeIndex, sq.themeIndex + 1];
    const col = cols.indexOf(tIdx);
    if (col < 0) return null;
    const dt = col - 1;
    const dq = qIdx - sq.qIndex;
    if (Math.abs(dq) > 1 || (!dt && !dq)) return null;
    const entry = sq.grid[(dt + 1) * 3 + (dq + 1)];
    return entry && !entry.center ? entry : null;
  }

  _wardRevealItems(rIdx, themeIndex, qIndex) {
    const round = this.pack?.rounds?.[rIdx];
    const mods = this.state.runtimeModifiers?.[rIdx] || [];
    const cols = this._wardColumns(rIdx, themeIndex);
    const items = [];
    for (let dt = -1; dt <= 1; dt += 1) {
      for (let dq = -1; dq <= 1; dq += 1) {
        if (!dt && !dq) continue;
        const t = cols[dt + 1];
        const q = qIndex + dq;
        const theme = round?.themes?.[t];
        const question = theme?.questions?.[q];
        const kind = mods[t]?.[q] || null;
        if (!question || !kind || HIDDEN_MODIFIER_IDS.has(kind) || !MODIFIER_CATALOG[kind]) continue;
        items.push({
          themeName: theme.name,
          cost: this._getEffectiveCellCost(rIdx, q, question.cost),
          modifierId: kind,
          icon: MODIFIER_CATALOG[kind].icon,
          title: MODIFIER_CATALOG[kind].shortName || MODIFIER_CATALOG[kind].title
        });
      }
    }
    return items;
  }

  // Режим бойни: на выбранные темы приходятся две трети клеток с пакостями,
  // из них минимум три «Ничего личного». Модификаторы, прописанные в паке, учитываются.
  _assignMassacre(grid, round, themeIndexes) {
    const share = 2 / 3;
    const minNothingPersonal = 3;
    const pool = ['nothing_personal', 'mute_player', 'upside_down', 'mud_screen', 'runaway_buzzer', 'score_steal', 'voice_chipmunk', 'cursed_mark', 'shuffler', 'inversion', 'not_proven', 'party', 'divine_curse', 'swap_scores'];
    const cells = [];
    let total = 0;
    let authored = 0;
    let authoredNothingPersonal = 0;
    for (const ti of themeIndexes) {
      const theme = round.themes[ti];
      if (!theme) continue;
      theme.questions.forEach((q, qi) => {
        total += 1;
        if (q.modifier && MODIFIER_IDS.includes(q.modifier)) {
          authored += 1;
          if (q.modifier === 'nothing_personal') authoredNothingPersonal += 1;
          grid[ti][qi] = q.modifier;
          return;
        }
        grid[ti][qi] = null;
        if (q.type === 'normal') cells.push([ti, qi]);
      });
    }
    const target = Math.round(total * share);
    const need = Math.max(0, target - authored);
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    let nothingPersonalLeft = Math.max(0, minNothingPersonal - authoredNothingPersonal);
    const offset = Math.floor(Math.random() * pool.length);
    for (let k = 0; k < Math.min(need, cells.length); k += 1) {
      const [ti, qi] = cells[k];
      if (nothingPersonalLeft > 0) {
        grid[ti][qi] = 'nothing_personal';
        nothingPersonalLeft -= 1;
      } else {
        grid[ti][qi] = pool[(offset + k) % pool.length];
      }
    }
  }

  _applyMassacreForSelection(roundIndex, themeIndexes) {
    if (this.settings.nothingPersonalMode !== 'massacre') return;
    const round = this.pack?.rounds?.[roundIndex];
    const grid = this.state.runtimeModifiers?.[roundIndex];
    if (!round || !grid) return;
    this._assignMassacre(grid, round, themeIndexes);
  }

  _normalizePack(raw) {
    if (!raw || !Array.isArray(raw.rounds) || raw.rounds.length === 0) {
      throw new Error('В пакете должен быть хотя бы один раунд (поле rounds).');
    }
    const rounds = raw.rounds.map((r, rIdx) => ({
      name: r.name || `Раунд ${rIdx + 1}`,
      themes: (r.themes || []).map((t, tIdx) => ({
        name: t.name || `Тема ${tIdx + 1}`,
        candidatePriority: t.candidatePriority === true,
        questions: (t.questions || []).map((q, qIdx) => ({
          cost: Number(q.cost) || (qIdx + 1) * getComebackBaseUnit(rIdx),
          type: ['normal', 'cat', 'auction', 'noRisk'].includes(q.type) ? q.type : 'normal',
          modifier: MODIFIER_IDS.includes(q.modifier) ? q.modifier : null,
          catTheme: q.catTheme || '',
          catCost: q.catCost !== undefined ? q.catCost : null,
          text: String(q.text || ''),
          difficulty: String(q.difficulty || ''),
          image: q.image || '',
          versus: normalizeVersus(q.versus),
          audio: q.audio || '',
          audioType: String(q.audioType || ''),
          audioStartSeconds: Number(q.audioStartSeconds) || 0,
          audioClipSeconds: Number(q.audioClipSeconds) || 0,
          audioCredit: String(q.audioCredit || ''),
          audioCreditUrl: q.audioCreditUrl || '',
          audioLicense: String(q.audioLicense || ''),
          video: q.video || '',
          videoEmbedUrl: q.videoEmbedUrl || '',
          videoSourceUrl: q.videoSourceUrl || '',
          videoCredit: String(q.videoCredit || ''),
          answerVideo: q.answerVideo || '',
          hint: String(q.hint || ''),
          answer: String(q.answer || ''),
          answerImage: q.answerImage || '',
          comment: q.comment || ''
        }))
      }))
    }));

    let final = null;
    const rawFinal = raw.final || raw.finalRound;
    if (rawFinal && Array.isArray(rawFinal.themes) && rawFinal.themes.length > 0) {
      final = {
        name: rawFinal.name || 'Финальный раунд',
        themes: rawFinal.themes.map((ft, idx) => ({
          name: ft.name || `Финальная тема ${idx + 1}`,
          text: String(ft.text || ''),
          image: ft.image || '',
          audio: ft.audio || '',
          video: ft.video || '',
          hint: String(ft.hint || ''),
          answer: String(ft.answer || ''),
          comment: ft.comment || ''
        }))
      };
    }

    return {
      id: raw.id || 'custom-pack',
      title: raw.title || 'Пользовательский пакет',
      author: raw.author || 'Автор не указан',
      difficulty: raw.difficulty || 'Средняя',
      description: raw.description || '',
      rules: String(raw.rules || ''),
      rounds,
      final
    };
  }

  _makeInitialHints() {
    const mode = this.settings.hintsMode;
    if (mode === 'generous') return { clue: 2, letters: 2, shield: 2 };
    if (mode === 'standard') return { clue: 1, letters: 1, shield: 1 };
    return { clue: 0, letters: 0, shield: 0 };
  }

  updateSettings(partial) {
    const prevNP = this.settings.nothingPersonalMode;
    const prevHints = this.settings.hintsMode;
    this.settings = { ...this.settings, ...partial };
    if (partial.subtopicsPerRound !== undefined) {
      this.settings.subtopicsPerRound = Math.max(1, Math.min(MAX_ROUND_THEMES, Math.floor(Number(partial.subtopicsPerRound) || 1)));
      this.state.categoryAmmoDistributed = false;
      this.state.categoryAmmoTotalByPlayer = {};
      this.state.categoryAmmoUsedByPlayer = {};
      const selection = this.state.categorySelection;
      if (this.state.phase === 'category_select' && selection
        && selection.selectedThemeIndexes.length === 0) {
        // Меньше выборка — меньше мишеней на колесе: пересобираем поле из пула
        // раунда и раздаём под него боезапас. Уже выбранные темы не трогаем.
        selection.requiredCount = this._categoryRequiredCount();
        selection.battleStarted = false;
        const fieldPool = selection.fieldPool
          || this.pack?.rounds?.[selection.roundIndex]?.themes?.map((_, index) => index)
          || [];
        selection.fieldPool = fieldPool;
        selection.candidateThemeIndexes = this._pickConveyorThemes(selection.roundIndex, fieldPool, selection.requiredCount);
      }
    }
    if (((partial.nothingPersonalMode !== undefined && partial.nothingPersonalMode !== prevNP) || partial.modifiersPerRound !== undefined) && this.state.phase === 'lobby') {
      this._rebuildCellsAndModifiers();
    }
    if (partial.hintsMode !== undefined && partial.hintsMode !== prevHints && this.state.phase === 'lobby') {
      for (const p of this.state.players) {
        p.hints = this._makeInitialHints();
      }
    }
    this._emit();
  }

  // --- Управление игроками ---

  handlePlayerJoin(playerId, { name, bio, avatar, color, look, isSpectator }) {
    if (isSpectator) {
      this._emit();
      return;
    }
    const cleanName = String(name || 'Игрок').trim().slice(0, 22) || 'Игрок';
    let existing = this.state.players.find((p) => p.id === playerId);
    if (existing) {
      existing.online = true;
      // Скин и имя меняются в любой фазе: игрок может сменить образ прямо во время игры.
      existing.name = cleanName;
      existing.bio = String(bio || '').trim().slice(0, 320);
      if (avatar) existing.avatar = avatar;
      if (color) existing.color = color;
      if (look !== undefined) existing.look = normalizeLook(look);
    } else {
      const idx = this.state.players.length;
      existing = {
        id: playerId,
        name: cleanName,
        bio: String(bio || '').trim().slice(0, 320),
        avatar: avatar || AVATARS[idx % AVATARS.length],
        color: color || COLORS[idx % COLORS.length],
        look: normalizeLook(look),
        score: 0,
        online: true,
        streak: 0,
        firstStreak: 0,
        wrongCount: 0,
        lohTitle: false,
        catchUpTag: false,
        hints: this._makeInitialHints(),
        stats: {
          correct: 0,
          wrong: 0,
          buzzWins: 0,
          fastestReactionMs: null,
          catsPlayed: 0,
          auctionsWon: 0,
          zeroedOthers: 0,
          sabotagedCount: 0,
          wasZeroed: 0,
          hintsUsed: 0
        }
      };
      this.state.players.push(existing);
      if (this.state.phase === 'lobby') {
        this.state.categoryAmmoDistributed = false;
        this.state.categoryAmmoTotalByPlayer = {};
        this.state.categoryAmmoUsedByPlayer = {};
      }
    }

    if (!this.state.chooserId && this.state.players.length > 0) {
      this.state.chooserId = this.state.players[0].id;
    }
    // Include a real player who joins while category selection is already open.
    // Keep the current starter stable for this round; late joiners queue behind them.
    if (this.state.phase === 'category_select' && this.state.categorySelection) {
      const cs = this.state.categorySelection;
      cs.turnPlayerIds ||= ['__host__'];
      if (!cs.turnPlayerIds.includes(playerId)) {
        const hostIndex = cs.turnPlayerIds.indexOf('__host__');
        cs.turnPlayerIds.splice(hostIndex < 0 ? cs.turnPlayerIds.length : hostIndex, 0, playerId);
      }
      this.state.categoryAmmoTotalByPlayer ||= {};
      this.state.categoryAmmoUsedByPlayer ||= {};
      this.state.categoryAmmoTotalByPlayer[playerId] ??= 0;
      this.state.categoryAmmoUsedByPlayer[playerId] ??= 0;
      cs.ammoTotalByPlayer ||= {};
      cs.ammoTotalByPlayer[playerId] = 0;
      cs.shotsByPlayer ||= {};
      cs.shotsByPlayer[playerId] = 0;
    }
    this._emit();
  }

  setPlayerOnline(playerId, online) {
    const p = this.state.players.find((x) => x.id === playerId);
    if (p && p.online !== online) {
      p.online = online;
      this._emit();
    }
  }

  removePlayer(playerId) {
    this.privateNothingPersonalShields.delete(playerId);
    const ammoTotal = this.state.categoryAmmoTotalByPlayer || {};
    const ammoUsed = this.state.categoryAmmoUsedByPlayer || {};
    const unused = Math.max(0, (Number(ammoTotal[playerId]) || 0) - (Number(ammoUsed[playerId]) || 0));
    delete ammoTotal[playerId];
    delete ammoUsed[playerId];
    this.state.players = this.state.players.filter((p) => p.id !== playerId);
    if (this.state.categorySelection) {
      const cs = this.state.categorySelection;
      cs.turnPlayerIds = (cs.turnPlayerIds || []).filter((id) => id !== playerId);
      delete cs.shotsByPlayer?.[playerId];
    }
    // Return unspent ammunition to current players, keeping total game budget intact.
    for (let bullet = 0; bullet < unused && this.state.players.length; bullet += 1) {
      const recipient = [...this.state.players].sort((a, b) => {
        const leftA = (Number(ammoTotal[a.id]) || 0) - (Number(ammoUsed[a.id]) || 0);
        const leftB = (Number(ammoTotal[b.id]) || 0) - (Number(ammoUsed[b.id]) || 0);
        return leftA - leftB;
      })[0];
      ammoTotal[recipient.id] = (Number(ammoTotal[recipient.id]) || 0) + 1;
    }
    if (this.state.phase === 'lobby') {
      this.state.categoryAmmoDistributed = false;
      this.state.categoryAmmoTotalByPlayer = {};
      this.state.categoryAmmoUsedByPlayer = {};
    }
    if (this.state.chooserId === playerId) {
      this.state.chooserId = this.state.players[0]?.id || null;
    }
    this._emit();
  }

  // Все начисления очков идут через эту функцию: титул «лох» снимается при выходе из минуса.
  _addScore(player, delta, reason = '') {
    const before = Number(player.score) || 0;
    player.score = before + delta;
    if (player.score >= 0) player.lohTitle = false;
    this._logScore(player, delta, reason);
    if (before < 0 && player.score >= 0 && delta > 0) this._unlockAchievement(player, 'out_of_minus');
  }

  _unlockAchievement(player, id) {
    if (!player || !ACHIEVEMENTS[id]) return;
    player.achievements ||= [];
    if (player.achievements.includes(id)) return;
    // Во время игры не показываем: значки выводятся только в финале (см. app.js, подиум).
    player.achievements.push(id);
  }

  // Пункт 26 и 29: эффекты, которые ведущий включает на текущем вопросе (до решения).
  setQuestionEffect(actorId, kind) {
    if (actorId !== '__host__' || this.state.phase !== 'question') return false;
    const rt = this.state.questionRuntime;
    if (!rt || rt.substate === 'revealed') return false;
    const titles = {
      inversion: '🔄 Инверсия: верный ответ отнимает очки, неверный даёт',
      notProven: '🙈 «Не доказали»: первый, кто нажмёт, теряет очки, вопрос закрыт',
      party: '🎉 Вечеринка: текст вопроса плывёт и меняет цвета'
    };
    if (!titles[kind]) return false;
    rt.effects = { ...(rt.effects || {}), [kind]: true };
    const shortTitles = { inversion: '🔄 Инверсия', notProven: '🙈 Не доказали', party: '🎉 Вечеринка' };
    this._banner(titles[kind], 'purple', shortTitles[kind]);
    this._emit();
    return true;
  }

  // Пункт 3b: журнал событий со всеми изменениями очков (последние 60).
  _logScore(player, delta, reason) {
    if (!delta) return;
    this.state.eventLog ||= [];
    this.state.eventLog.push({ seq: (this.state.eventLog.at(-1)?.seq || 0) + 1, playerId: player.id, name: player.name, delta, reason });
    if (this.state.eventLog.length > 60) this.state.eventLog.splice(0, this.state.eventLog.length - 60);
  }

  // Отстающий: средний счёт активных игроков (без зрителей) выше его на CATCH_UP_GAP и больше.
  _isCatchUpEligible(player) {
    const active = this.state.players.filter((p) => !p.isSpectator);
    if (active.length < 2) return false;
    const avg = active.reduce((sum, p) => sum + (Number(p.score) || 0), 0) / active.length;
    return avg - (Number(player.score) || 0) >= CATCH_UP_GAP;
  }

  adjustScore(playerId, value, exact = false) {
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p) return;
    const num = Number(value) || 0;
    const before = Number(p.score) || 0;
    p.score = exact ? num : before + num;
    if (p.score >= 0) p.lohTitle = false;
    const diff = p.score - before;
    this._logScore(p, diff, exact ? 'ведущий установил' : 'ведущий');
    if (diff !== 0 || exact) {
      // Пункт 10: все видят, что ведущий поменял очки и на сколько.
      this._banner(exact
        ? `🛠 Ведущий установил ${p.name}: ${p.score} очков`
        : `🛠 Ведущий ${diff > 0 ? 'добавил' : 'отнял'} ${Math.abs(diff)} очков у игрока ${p.name}`, 'gold');
    }
    this._emit();
  }

  // Пункт 30: божественная кара — положительные счета теряют 25%. Минусы не трогаем.
  divineCurse(actorId) {
    if (actorId !== '__host__' || this.state.phase === 'podium') return false;
    const active = this.state.players.filter((p) => !p.isSpectator);
    if (!active.length) return false;
    active.forEach((p) => {
      const score = Number(p.score) || 0;
      if (score > 0) {
        p.score = Math.floor(score * 0.75);
        this._logScore(p, p.score - score, 'божественная кара');
      }
    });
    this._banner('⚡ Божественная кара: у всех игроков минус 25% очков', 'red');
    this._emit();
    return true;
  }

  // Обмен очками двух игроков. Запускает только ведущий (пульт ведущего).
  swapScores(actorId, aId, bId) {
    if (actorId !== '__host__' || aId === bId) return false;
    const a = this.state.players.find((p) => p.id === aId && !p.isSpectator);
    const b = this.state.players.find((p) => p.id === bId && !p.isSpectator);
    if (!a || !b) return false;
    const aBefore = Number(a.score) || 0;
    const bBefore = Number(b.score) || 0;
    a.score = bBefore;
    b.score = aBefore;
    this._logScore(a, a.score - aBefore, 'обмен очками');
    this._logScore(b, b.score - bBefore, 'обмен очками');
    if (a.score >= 0) a.lohTitle = false;
    if (b.score >= 0) b.lohTitle = false;
    this._banner(`🔄 Обмен очками: ${a.name} и ${b.name} поменялись счётом`, 'purple');
    this._emit();
    return true;
  }

  setChooser(playerId) {
    if (this.state.players.some((p) => p.id === playerId)) {
      this.state.chooserId = playerId;
      this._emit();
    }
  }

  // --- Старт и ход игры ---

  // Сколько тем выбирается в раунде: с игроками — по числу патронов у игрока (N+1),
  // в соло — N (весь боезапас у ведущего).
  _categoryRequiredCount() {
    const n = Math.max(1, Math.min(MAX_ROUND_THEMES, Math.floor(Number(this.settings.subtopicsPerRound) || 5)));
    const playersPresent = this.state.players.some((p) => !p.isSpectator);
    return playersPresent ? Math.min(MAX_ROUND_THEMES, playerShotsPerPlayer(n)) : n;
  }

  // Конвейер: на одну тему больше, чем патронов, в случайном порядке и по
  // возможности из разных семейств, чтобы каждая плитка была отдельной темой.
  _pickConveyorThemes(roundIndex, pool, requiredCount) {
    const themes = this.pack?.rounds?.[roundIndex]?.themes || [];
    const familyOf = (index) => String(themes[index]?.name || '').split(':')[0].trim().toLowerCase() || `theme-${index}`;
    return pickWheelThemes(pool, Math.min(requiredCount + 1, pool.length), familyOf);
  }

  _allocateCategoryAmmo({ soloHost = false } = {}) {
    const playerIds = this.state.players.filter((player) => !player.isSpectator).map((player) => player.id);
    const subtopicsPerRound = Math.max(1, Math.min(MAX_ROUND_THEMES, Math.floor(Number(this.settings.subtopicsPerRound) || 5)));
    // Each round gets its own magazine budget, capped at the configured number of selected themes.
    const totalCategorySlots = subtopicsPerRound;
    const hostShots = soloHost ? totalCategorySlots : Math.min(1, totalCategorySlots);
    const totals = { __host__: hostShots };
    const used = { __host__: 0 };
    // Пункт 11: каждый игрок получает N+1 патрон (ведущий по-прежнему 1; в соло — все N).
    const perPlayer = soloHost ? 0 : playerShotsPerPlayer(subtopicsPerRound);
    playerIds.forEach((id) => {
      totals[id] = perPlayer;
      used[id] = 0;
    });
    this.state.categoryAmmoTotalByPlayer = totals;
    this.state.categoryAmmoUsedByPlayer = used;
    this.state.categoryAmmoDistributed = true;
  }

  distributeCategoryAmmo(actorId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !this.pack || !cs
      || cs.roundIndex !== 0 || cs.selectedThemeIndexes.length > 0 || this.state.categoryAmmoDistributed) return false;
    if (!this.state.players.some((player) => !player.isSpectator)) return false;
    this._allocateCategoryAmmo();
    cs.battleStarted = false;
    const firstArmedShooter = cs.turnPlayerIds.find((id) => (Number(this.state.categoryAmmoTotalByPlayer[id]) || 0) > 0);
    if (firstArmedShooter) cs.starterPlayerId = firstArmedShooter;
    const playerShots = this.state.players.reduce((sum, player) => sum + (Number(this.state.categoryAmmoTotalByPlayer[player.id]) || 0), 0);
    this._banner(`🔫 Раунд ${cs.roundIndex + 1}: ведущему ${this.state.categoryAmmoTotalByPlayer.__host__ || 0}, игрокам ${playerShots}`, 'gold');
    this._emit();
    return true;
  }

  startCategoryBattle(actorId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !cs || cs.battleStarted) return false;
    const hasPlayers = this.state.players.some((player) => !player.isSpectator);
    if (!this.state.categoryAmmoDistributed) {
      if (hasPlayers || cs.roundIndex !== 0 || cs.selectedThemeIndexes.length > 0) return false;
      this._allocateCategoryAmmo({ soloHost: true });
    }
    if (!this.state.categoryAmmoDistributed) return false;
    const eligibleStarter = (id) => (Number(this.state.categoryAmmoTotalByPlayer[id]) || 0)
      > (Number(this.state.categoryAmmoUsedByPlayer[id]) || 0);
    let starterId = eligibleStarter(cs.starterPlayerId)
      ? cs.starterPlayerId
      : (cs.turnPlayerIds || []).find(eligibleStarter);
    // Если стартером выбран ведущий, а у игроков есть патроны, начинает первый игрок.
    if (starterId === '__host__') {
      const playerStarter = (cs.turnPlayerIds || []).find((id) => id !== '__host__' && eligibleStarter(id));
      if (playerStarter) starterId = playerStarter;
    }
    if (!starterId) return false;
    cs.turnPlayerIds = this._orderShooters(cs.turnPlayerIds || [], starterId);
    cs.starterPlayerId = starterId;
    cs.battleStarted = true;
    this._banner(hasPlayers ? '⚔️ Патроны заряжены. Да начнётся битва!' : '🕹️ Соло-режим: весь боезапас у ведущего. Да начнётся битва!', 'gold');
    this._sound('roundStart');
    this._emit();
    return true;
  }

  // Живая проверка: ведущий не должен знать ответов заранее. Пак выбирает 5 карточек
  // из пула темы, а здесь мы ещё и перемешиваем их между блоками и заново
  // раздаём цены по возрастанию — место и цена вопроса меняются каждую партию.
  _reshuffleQuestionsForNewGame() {
    if (!this.pack?.rounds) return;
    const keyOf = (question) => String(
      question.rotationGroup || question.rotationId || question.musicId || question.audio || question.image || question.text || ''
    );
    for (const round of this.pack.rounds) {
      for (const theme of round.themes || []) {
        const list = Array.isArray(theme.questions) ? theme.questions : [];
        if (list.length < 2) continue;
        const seen = new Set();
        const picked = [];
        for (const question of list) {
          const key = keyOf(question);
          if (seen.has(key)) continue;
          seen.add(key);
          picked.push(question);
        }
        for (let i = picked.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [picked[i], picked[j]] = [picked[j], picked[i]];
        }
        const costs = list.map((question) => Number(question.cost) || 0).sort((a, b) => a - b);
        picked.forEach((question, index) => {
          if (costs[index]) question.cost = costs[index];
        });
        theme.questions = picked;
      }
    }
  }

  startGame() {
    if (!this.pack) return;
    this.state.players.forEach((p) => { p.diceUsed = false; p.goldenMouth = null; });
    this.state.wardSquare = null;
    this._reshuffleQuestionsForNewGame();
    this.state.roundIndex = 0;
    this.privateNothingPersonalShields.clear();
    this.state.lastCategoryStarterId = null;
    this.state.selectedThemeIndexesByRound = [];
    this.state.cursedMark = null;
    this.state.categoryAmmoDistributed = false;
    this.state.categoryAmmoTotalByPlayer = {};
    this.state.categoryAmmoUsedByPlayer = {};
    this._rebuildCellsAndModifiers();

    for (const p of this.state.players) {
      p.score = 0;
      p.hints = this._makeInitialHints();
      p.stats = {
        correct: 0,
        wrong: 0,
        buzzWins: 0,
        fastestReactionMs: null,
        catsPlayed: 0,
        auctionsWon: 0,
        zeroedOthers: 0,
        sabotagedCount: 0,
        wasZeroed: 0,
        hintsUsed: 0
      };
    }
    if (!this.state.chooserId && this.state.players.length > 0) {
      this.state.chooserId = this.state.players[0].id;
    }
    this._beginCategorySelection(0);
    this.state.activeCell = null;
    this.state.modifierState = null;
    this.state.activeCurse = null;
    this.state.catState = null;
    this.state.auctionState = null;
    this.state.questionRuntime = null;
    this.state.finalState = null;
    this.state.lastZeroedPlayerId = null;
    this._stopTimer();
    this._banner(`${this.pack.rounds[0].name}: настройте лимит, распределите боезапас на раунд и начните битву`, 'gold');
    this._emit();
  }

  _beginCategorySelection(roundIndex) {
    const round = this.pack?.rounds?.[roundIndex];
    if (!round) return;
    // A round may contain fewer than 15 themes; supplement its target list with
    // distinct themes from the same pack. Copies become real board columns in this round.
    const existing = new Set(round.themes.map((theme) => theme.name));
    const catalog = this.pack.rounds.flatMap((candidate) => candidate.themes);
    for (const theme of catalog) {
      if (round.themes.length >= MAX_ROUND_THEMES) break;
      if (existing.has(theme.name)) continue;
      existing.add(theme.name);
      const copy = JSON.parse(JSON.stringify(theme));
      const suffix = `-bonus-r${roundIndex + 1}-${round.themes.length + 1}`;
      const rotationIds = new Map();
      const rotationGroups = new Map();
      for (const list of [copy.questions, copy.questionPool]) {
        for (const question of Array.isArray(list) ? list : []) {
          const oldId = String(question.rotationId || question.id || question.text || 'question');
          if (!rotationIds.has(oldId)) rotationIds.set(oldId, `${oldId}${suffix}`);
          question.rotationId = rotationIds.get(oldId);
          if (question.rotationGroup) {
            const oldGroup = String(question.rotationGroup);
            if (!rotationGroups.has(oldGroup)) rotationGroups.set(oldGroup, `${oldGroup}${suffix}`);
            question.rotationGroup = rotationGroups.get(oldGroup);
          }
        }
      }
      round.themes.push(copy);
      this.state.playedCells[roundIndex].push(copy.questions.map(() => false));
      this.state.runtimeModifiers[roundIndex].push(copy.questions.map((q) => q.modifier || null));
      this.state.runtimeWards?.[roundIndex]?.push(copy.questions.map(() => false));
    }
    const themes = round.themes;
    let candidateThemeIndexes = themes.map((_, index) => index);
    for (let i = candidateThemeIndexes.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidateThemeIndexes[i], candidateThemeIndexes[j]] = [candidateThemeIndexes[j], candidateThemeIndexes[i]];
    }
    // A pack usually holds several sub-topics of one umbrella theme («Школьное:
    // математика», «Школьное: биология», «Анаграммы: звери»…). Drawing 15 random
    // columns used to fill the wheel with those siblings, so the player saw one
    // topic wearing five hats. Spread the draw across families first: every
    // umbrella theme gets a slot before any of them gets a second one, and none
    // gets more than two. This is what makes the wheel read as different topics.
    const familyOf = (name) => String(name || '').split(':')[0].trim().toLowerCase();
    const MAX_PER_FAMILY = 2;
    const priorityThemeIndexes = themes
      .map((theme, index) => theme.candidatePriority ? index : -1)
      .filter((index) => index >= 0)
      .slice(0, 15);
    const priorityThemeSet = new Set(priorityThemeIndexes);

    const familyBuckets = new Map();
    for (const index of candidateThemeIndexes) {
      if (priorityThemeSet.has(index)) continue;
      const family = familyOf(themes[index]?.name);
      if (!familyBuckets.has(family)) familyBuckets.set(family, []);
      familyBuckets.get(family).push(index);
    }
    // На колесо показываем ровно столько плиток, сколько тем ведущий выбрал
    // в этом раунде. Весь подходящий пул лежит в fieldPool, а колесо каждый раз
    // перемешивает его заново — так уменьшение выборки сразу уменьшает колесо,
    // и при этом темы не залипают на одни и те же позиции.
    const wheelTarget = Math.max(1, Math.min(ROUND_THEME_LIMIT, themes.length));
    const spread = [];
    const takenPerFamily = new Map();
    let placed = true;
    while (placed && priorityThemeIndexes.length + spread.length < wheelTarget) {
      placed = false;
      for (const [family, bucket] of familyBuckets) {
        if (priorityThemeIndexes.length + spread.length >= wheelTarget) break;
        if (!bucket.length) continue;
        if ((takenPerFamily.get(family) || 0) >= MAX_PER_FAMILY) continue;
        const next = bucket.shift();
        spread.push(next);
        takenPerFamily.set(family, (takenPerFamily.get(family) || 0) + 1);
        placed = true;
      }
    }
    // Anything left over still fills the target if the pack is short on families.
    const leftovers = [...familyBuckets.values()].flat();
    candidateThemeIndexes = [
      ...priorityThemeIndexes,
      ...spread,
      ...leftovers.slice(0, Math.max(0, wheelTarget - priorityThemeIndexes.length - spread.length))
    ].sort((a, b) => a - b);
    const requiredCount = this._categoryRequiredCount();
    // Пул для конвейера: всё, что подходит раунду. Конвейер берёт из него
    // на одну тему больше, чем патронов, и перемешивает при каждой настройке.
    const fieldPool = candidateThemeIndexes;
    candidateThemeIndexes = this._pickConveyorThemes(roundIndex, fieldPool, requiredCount);
    const playerIds = this.state.players.filter((p) => !p.isSpectator).map((p) => p.id);
    const shooters = [...playerIds, '__host__'];
    this.state.categoryAmmoDistributed = false;
    this.state.categoryAmmoTotalByPlayer = Object.fromEntries(shooters.map((id) => [id, 0]));
    this.state.categoryAmmoUsedByPlayer = Object.fromEntries(shooters.map((id) => [id, 0]));
    const shotsByPlayer = Object.fromEntries(shooters.map((id) => [id, 0]));
    this.state.roundIndex = roundIndex;
    this.state.categorySelection = {
      roundIndex,
      selectedThemeIndexes: [],
      candidateThemeIndexes,
      fieldPool,
      requiredCount,
      shotsByPlayer,
      ammoTotalByPlayer: Object.fromEntries(shooters.map((id) => [id, Number(this.state.categoryAmmoTotalByPlayer[id]) || 0])),
      shotActorIds: [],
      turnSeq: [], // журнал ходов: { actorId, type: 'shot' | 'pass', targetId? }
      lastShotThemeIndex: null,
      shotSeq: 0,
      turnPlayerIds: shooters,
      starterPlayerId: shooters[0] || '__host__',
      battleStarted: false
    };
    this.state.phase = 'category_select';
    if (roundIndex > 0) {
      this._allocateCategoryAmmo({ soloHost: playerIds.length === 0 });
      const firstArmedShooter = shooters.find((id) => (Number(this.state.categoryAmmoTotalByPlayer[id]) || 0) > 0);
      if (firstArmedShooter) this.state.categorySelection.starterPlayerId = firstArmedShooter;
    }
  }

  // Ведущий стреляет последним: игроки идут по кругу от стартера, ведущий в конце.
  _orderShooters(order, starterId) {
    const players = order.filter((id) => id !== '__host__');
    const index = players.indexOf(starterId);
    const rotated = index > 0 ? [...players.slice(index), ...players.slice(0, index)] : players;
    return order.includes('__host__') ? [...rotated, '__host__'] : rotated;
  }

  setCategoryStarter(actorId, starterId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !cs || cs.battleStarted) return false;
    const order = cs.turnPlayerIds || [];
    const index = order.indexOf(starterId);
    if (index < 0 || (Number(this.state.categoryAmmoTotalByPlayer?.[starterId]) || 0)
      <= (Number(this.state.categoryAmmoUsedByPlayer?.[starterId]) || 0)) return false;
    // Ведущий не может стартовать, пока у игроков есть патроны.
    if (starterId === '__host__' && order.some((id) => id !== '__host__'
      && (Number(this.state.categoryAmmoTotalByPlayer?.[id]) || 0) > (Number(this.state.categoryAmmoUsedByPlayer?.[id]) || 0))) return false;
    cs.turnPlayerIds = this._orderShooters(order, starterId);
    cs.starterPlayerId = starterId;
    this._emit();
    return true;
  }

  // Одна плитка выбора = одно семейство подтем. Внутри семейства до пяти
  // разных подтем, поэтому доска всё равно получится разнообразной.
  _buildCategoryGroups(s = this.state) {
    const cs = s.categorySelection;
    if (!cs) return [];
    const round = this.pack?.rounds?.[cs.roundIndex];
    if (!round) return [];
    const indexes = cs.candidateThemeIndexes
      || round.themes.map((_, index) => index);
    const familyOf = (name) => String(name || '').split(':')[0].trim().toLowerCase();
    const groups = new Map();
    for (const themeIndex of indexes) {
      const theme = round.themes[themeIndex];
      if (!theme) continue;
      const key = familyOf(theme.name) || `theme-${themeIndex}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          name: String(theme.name || '').split(':')[0].trim() || `Тема ${themeIndex + 1}`,
          themeIndexes: [],
          selectedCount: 0
        });
      }
      const group = groups.get(key);
      group.themeIndexes.push(themeIndex);
      if (cs.selectedThemeIndexes.includes(themeIndex)) group.selectedCount += 1;
    }
    // На колесе держим все темы раунда как отдельные плитки: пак собирается
    // ровно из 15 тем-сборников, и подтемы внутрь уже не выносятся.
    // Ограничение в восемь плиток раньше прятало половину тем от игроков.
    const all = [...groups.values()];
    return all.map((group) => ({
      ...group,
      // Что именно попадёт на доску при выборе этой плитки.
      nextThemeIndex: group.themeIndexes.find((idx) => !cs.selectedThemeIndexes.includes(idx)) ?? null,
      fullySelected: group.selectedCount >= group.themeIndexes.length
    }));
  }

  // Очередь по кругу: после каждого выстрела стреляет следующий по порядку с патронами.
  // После передачи патрона ведущего стреляет получатель.
  _getActiveCategoryShooter(cs = this.state.categorySelection) {
    if (!cs || !this.state.categoryAmmoDistributed || !cs.battleStarted) return null;
    if (cs.selectedThemeIndexes.length >= cs.requiredCount) return null;
    const order = cs.turnPlayerIds || [];
    const hasAmmo = (id) => (Number(this.state.categoryAmmoTotalByPlayer?.[id]) || 0)
      > (Number(this.state.categoryAmmoUsedByPlayer?.[id]) || 0);
    const last = cs.turnSeq?.at(-1);
    if (last?.type === 'pass' && last.targetId && hasAmmo(last.targetId)) return last.targetId;
    const lastIndex = last ? order.indexOf(last.actorId) : -1;
    for (let step = 1; step <= order.length; step += 1) {
      const id = order[(lastIndex + step + order.length) % order.length];
      if (hasAmmo(id)) return id;
    }
    return null;
  }

  shootCategory(actorId, themeIndex) {
    const cs = this.state.categorySelection;
    if (this.state.phase !== 'category_select' || !cs || !cs.battleStarted || !this.state.categoryAmmoDistributed) return;
    const themes = this.pack?.rounds?.[cs.roundIndex]?.themes || [];
    const target = Number(themeIndex);
    if (!Number.isInteger(target) || !themes[target]) return;
    if (this._getActiveCategoryShooter(cs) !== actorId) return;
    if (!(cs.candidateThemeIndexes || themes.map((_, index) => index)).includes(target)) return;
    cs.shotsByPlayer ||= Object.fromEntries((cs.turnPlayerIds || []).map((id) => [id, 0]));
    const ammoTotal = Number(this.state.categoryAmmoTotalByPlayer?.[actorId]) || 0;
    const ammoUsed = Number(this.state.categoryAmmoUsedByPlayer?.[actorId]) || 0;
    if (ammoUsed >= ammoTotal) return;
    if (cs.selectedThemeIndexes.includes(target) || cs.selectedThemeIndexes.length >= cs.requiredCount) return;
    cs.selectedThemeIndexes.push(target);
    this.state.categoryAmmoUsedByPlayer[actorId] = ammoUsed + 1;
    cs.shotsByPlayer[actorId] = ammoUsed + 1;
    cs.shotActorIds ||= [];
    cs.shotActorIds.push(actorId);
    cs.turnSeq ||= [];
    cs.turnSeq.push({ actorId, type: 'shot' });
    cs.lastShotThemeIndex = target;
    cs.shotSeq += 1;
    this._sound('categoryShot');
    this._emit();
  }

  skipCategorySelection(actorId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !cs || !cs.battleStarted || !this.state.categoryAmmoDistributed) return false;
    const themes = this.pack?.rounds?.[cs.roundIndex]?.themes || [];
    const selected = new Set(cs.selectedThemeIndexes);
    const candidates = (cs.candidateThemeIndexes || themes.map((_, index) => index))
      .filter((index) => !selected.has(index));
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const filled = [...cs.selectedThemeIndexes, ...candidates.slice(0, Math.max(0, cs.requiredCount - selected.size))];
    if (!filled.length) return false;
    this.state.selectedThemeIndexesByRound[cs.roundIndex] = filled;
    const roundName = this.pack?.rounds?.[cs.roundIndex]?.name || `Раунд ${cs.roundIndex + 1}`;
    this.state.categorySelection = null;
    this._settleBoardForSelection(cs.roundIndex, filled);
    this.state.phase = 'board';
    this._banner(`${roundName} — пропуск выбора: все ${filled.length} подтем добавлены на табло`, 'gold');
    this._sound('roundStart');
    this._emit();
    return true;
  }

  undoLastCategoryShot(actorId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !cs) return;
    cs.turnSeq ||= [];
    const entry = cs.turnSeq.pop();
    if (entry?.type === 'pass') {
      // Отмена передачи: патрон возвращается ведущему, у получателя его забираем.
      const targetId = entry.targetId;
      if (targetId) {
        this.state.categoryAmmoTotalByPlayer[targetId] = Math.max(0, (Number(this.state.categoryAmmoTotalByPlayer[targetId]) || 0) - 1);
        this.state.categoryAmmoTotalByPlayer.__host__ = (Number(this.state.categoryAmmoTotalByPlayer.__host__) || 0) + 1;
      }
      cs.shotSeq += 1;
      this._emit();
      return;
    }
    if (entry?.type !== 'shot' || !cs.selectedThemeIndexes.length) return;
    cs.selectedThemeIndexes.pop();
    const shooterId = cs.shotActorIds?.pop();
    if (shooterId) {
      this.state.categoryAmmoUsedByPlayer[shooterId] = Math.max(0, (Number(this.state.categoryAmmoUsedByPlayer[shooterId]) || 0) - 1);
      cs.shotsByPlayer[shooterId] = this.state.categoryAmmoUsedByPlayer[shooterId];
    }
    cs.lastShotThemeIndex = cs.selectedThemeIndexes.at(-1) ?? null;
    cs.shotSeq += 1;
    this._emit();
  }

  // Ведущий, когда очередь дошла до него, может отдать свой патрон игроку вместо выстрела.
  // Получатель получает +1 патрон и стреляет сразу; общее число выстрелов раунда не меняется.
  passCategoryShot(actorId, targetId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !cs || !cs.battleStarted || !this.state.categoryAmmoDistributed) return false;
    if (this._getActiveCategoryShooter(cs) !== '__host__') return false;
    if (cs.selectedThemeIndexes.length >= cs.requiredCount) return false;
    if (targetId === '__host__' || !(cs.turnPlayerIds || []).includes(targetId)) return false;
    const target = this.state.players.find((player) => player.id === targetId && !player.isSpectator);
    if (!target) return false;
    const hostRemaining = (Number(this.state.categoryAmmoTotalByPlayer.__host__) || 0)
      - (Number(this.state.categoryAmmoUsedByPlayer.__host__) || 0);
    if (hostRemaining <= 0) return false;
    // Патрон переносится: у ведущего магазин уменьшается, у получателя растёт; сумма не меняется.
    this.state.categoryAmmoTotalByPlayer.__host__ -= 1;
    this.state.categoryAmmoTotalByPlayer[targetId] = (Number(this.state.categoryAmmoTotalByPlayer[targetId]) || 0) + 1;
    cs.turnSeq ||= [];
    cs.turnSeq.push({ actorId: '__host__', type: 'pass', targetId });
    cs.shotSeq += 1;
    this._banner(`🎁 Ведущий отдал свой патрон: ${target.name} стреляет ещё раз`, 'gold');
    this._emit();
    return true;
  }

  confirmCategorySelection(actorId) {
    const cs = this.state.categorySelection;
    if (actorId !== '__host__' || this.state.phase !== 'category_select' || !cs || !cs.battleStarted || !this.state.categoryAmmoDistributed) return;
    if (cs.selectedThemeIndexes.length < 1 || cs.selectedThemeIndexes.length > cs.requiredCount) return;
    this.state.selectedThemeIndexesByRound[cs.roundIndex] = [...cs.selectedThemeIndexes];
    const roundName = this.pack?.rounds?.[cs.roundIndex]?.name || `Раунд ${cs.roundIndex + 1}`;
    this.state.categorySelection = null;
    this._settleBoardForSelection(cs.roundIndex, cs.selectedThemeIndexes);
    this.state.phase = 'board';
    this._banner(`${roundName} — играем с ${cs.selectedThemeIndexes.length} категориями!`, 'gold');
    this._sound('roundStart');
    this._emit();
  }

  resetToLobby() {
    this._stopTimer();
    this.state.phase = 'lobby';
    this.state.categorySelection = null;
    this.state.lastCategoryStarterId = null;
    this.state.selectedThemeIndexesByRound = [];
    this.state.categoryAmmoTotalByPlayer = {};
    this.state.categoryAmmoUsedByPlayer = {};
    this.state.categoryAmmoDistributed = false;
    this.state.cursedMark = null;
    this.state.activeCell = null;
    this.state.modifierState = null;
    this.state.activeCurse = null;
    this.state.catState = null;
    this.state.auctionState = null;
    this.state.questionRuntime = null;
    this.state.finalState = null;
    this._rebuildCellsAndModifiers();
    this._emit();
  }

  selectCell(actorId, themeIndex, qIndex) {
    if (this.state.phase !== 'board' || !this.pack) return;
    if (actorId !== '__host__' && actorId !== this.state.chooserId) return;

    const rIdx = this.state.roundIndex;
    const round = this.pack.rounds[rIdx];
    const theme = round?.themes[themeIndex];
    const question = theme?.questions[qIndex];
    if (!question) return;
    if (this.state.playedCells[rIdx]?.[themeIndex]?.[qIndex]) return;

    const cellModifier = this.state.runtimeModifiers[rIdx]?.[themeIndex]?.[qIndex] || null;
    const effectiveCellCost = this._getEffectiveCellCost(rIdx, qIndex, question.cost);

    this.state.playedCells[rIdx][themeIndex][qIndex] = true;
    this.state.lastZeroedPlayerId = null;
    this.state.activeCurse = null;
    this.state.activeCell = {
      roundIndex: rIdx,
      themeIndex,
      qIndex,
      themeName: theme.name,
      nominalCost: effectiveCellCost,
      question,
      modifier: cellModifier,
      pickedBy: actorId
    };
    const hasWard = Boolean(this.state.runtimeWards?.[rIdx]?.[themeIndex]?.[qIndex]);

    // Короткая пауза на табло: подсвечиваем выбранную ячейку, не показывая таймеров/индикаторов.
    this._stopTimer();
    this.state.phase = 'cell_preview';
    const activeCell = this.state.activeCell;
    this._emit();
    clearTimeout(this._cellPreviewTimeout);
    this._cellPreviewTimeout = setTimeout(() => {
      if (this.state.phase !== 'cell_preview' || this.state.activeCell !== activeCell) return;
      this._afterCellPreview(hasWard);
    }, 850);
  }

  _afterCellPreview(hasWard) {
    const cell = this.state.activeCell;
    if (!cell) return;
    // Вард: сначала показываем пакости рядом, потом всё остальное.
    if (hasWard) {
      this._enterWardReveal();
      return;
    }
    const cellModifier = cell.modifier;
    // Автоматические пакости не требуют выбора жертвы: сработают, когда вопрос откроется.
    if (AUTO_MODIFIER_IDS.has(cellModifier)) {
      this._proceedToCellQuestion();
      return;
    }
    // Если на вопросе висит пакость — сначала разыгрываем выбор жертвы.
    if (cellModifier && MODIFIER_CATALOG[cellModifier] && !HIDDEN_MODIFIER_IDS.has(cellModifier)) this._enterModifierPhase(cellModifier);
    else this._proceedToCellQuestion();
  }

  // Автоматическая пакость: кара и обмен меняют очки сразу, флаги вопроса ставятся при его создании.
  _runAutoModifier(kind) {
    const meta = MODIFIER_CATALOG[kind];
    if (!meta) return;
    this._sound(`modifier:${kind}`);
    if (meta.auto === 'curse') {
      this.divineCurse('__host__');
      return;
    }
    if (meta.auto === 'swap') {
      const active = this.state.players.filter((p) => !p.isSpectator);
      if (active.length < 2) return;
      const ranked = [...active].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
      this.swapScores('__host__', ranked[0].id, ranked[ranked.length - 1].id);
      return;
    }
    this._banner(meta.title, meta.tone, meta.badge);
  }

  _enterWardReveal() {
    const cell = this.state.activeCell;
    if (!cell) return;
    this._stopTimer();
    this.state.phase = 'ward_reveal';
    this.state.wardReveal = {
      actorId: cell.pickedBy || this.state.chooserId || '__host__',
      items: this._wardRevealItems(cell.roundIndex, cell.themeIndex, cell.qIndex),
      grid: this._wardRevealGrid(cell.roundIndex, cell.themeIndex, cell.qIndex),
      square: { roundIndex: cell.roundIndex, themeIndex: cell.themeIndex, qIndex: cell.qIndex, columns: this._wardColumns(cell.roundIndex, cell.themeIndex) },
      seq: (this.state.wardReveal?.seq || 0) + 1
    };
    this._banner('👁️ Вард: рядом с вопросом есть пакости', 'amber');
    this._emit();
  }

  // Выбравший вопрос (или ведущий) смотрит пакости и переходит к вопросу.
  ackWardReveal(actorId) {
    const wr = this.state.wardReveal;
    if (this.state.phase !== 'ward_reveal' || !wr) return false;
    if (actorId !== '__host__' && actorId !== wr.actorId) return false;
    // Квадрат остаётся на доске у игрока, который вскрыл вард, до конца раунда. Ведущий и так видит всё.
    if (wr.actorId !== '__host__' && wr.grid && wr.square) {
      this.state.wardSquare = { playerId: wr.actorId, ...wr.square, grid: wr.grid, themeName: this.state.activeCell?.themeName || '', cost: Number(this.state.activeCell?.nominalCost) || 0 };
    }
    this.state.wardReveal = null;
    this._afterCellPreview(false);
    return true;
  }

  // --- Весёлые пакостные модификаторы («Ничего личного», «Кляп», «Грязь», «Перевёртыш» и др.) ---

  _enterModifierPhase(kind) {
    if (kind === 'slot_machine') {
      this._enterSlotMachine();
      return;
    }
    const meta = MODIFIER_CATALOG[kind] || MODIFIER_CATALOG.nothing_personal;
    this._stopTimer();
    this.state.phase = 'nothing_personal';
    const activePlayers = this.state.players.filter((player) => !player.isSpectator);
    const activePlayerIds = new Set(activePlayers.map((player) => player.id));
    const chooserId = activePlayerIds.has(this.state.chooserId) ? this.state.chooserId : activePlayers[0]?.id;
    // Шулер никого не выбирает: колода сама решает, что выпадет тянущему.
    // Исключение — кража: если вытянулся «Грабёж», жертву всё-таки выбирают.
    const selfOnly = meta.id === 'shuffler';
    this.state.modifierState = {
      kind: meta.id,
      actorId: chooserId || '__host__',
      ...(selfOnly ? { selfOnly: true, targetId: chooserId || '__host__' } : {})
    };
    this._sound(meta.id === 'nothing_personal' ? 'nothingPersonal' : 'sabotage');
    this._banner(`${meta.badge}! ${meta.title}`, 'purple');
    this._emit();
  }

  // --- Слот-машина: выбравший ставит очки, крутит барабан или отказывается ---

  _enterSlotMachine() {
    this._stopTimer();
    this.state.phase = 'slot_machine';
    const activePlayers = this.state.players.filter((player) => !player.isSpectator);
    const activePlayerIds = new Set(activePlayers.map((player) => player.id));
    const chooserId = activePlayerIds.has(this.state.chooserId) ? this.state.chooserId : activePlayers[0]?.id;
    this.state.modifierState = null;
    this.state.slotState = {
      actorId: chooserId || '__host__',
      status: 'choose',
      stake: 0,
      reels: null,
      outcome: null,
      delta: 0,
      seq: (this.state.slotState?.seq || 0) + 1
    };
    this._sound('modifier:slot_machine');
    this._banner('🎰 Слот-машина! Ставка на барабан или отказ', 'amber');
    this._emit();
  }

  /**
   * Действия слот-машины: bet (ставка), spin (крутить), refuse (отказ — сразу
   * вопрос, ход не уходит), continue (после результата — вопрос).
   * Действовать может только выбравший. Соло-ведущий ставить не может: у него нет очков.
   */
  slotAction(callerId, action, amount = 0) {
    const ss = this.state.slotState;
    if (this.state.phase !== 'slot_machine' || !ss || callerId !== ss.actorId) return false;
    const actor = this.state.players.find((p) => p.id === ss.actorId);
    const balance = Math.max(0, Math.floor(Number(actor?.score) || 0));

    if (action === 'bet') {
      if (ss.status !== 'choose') return false;
      const stake = Math.floor(Number(amount));
      if (!Number.isFinite(stake) || stake < 1 || stake > balance) return false;
      ss.stake = stake;
      ss.status = 'bet';
      ss.seq += 1;
      this._emit();
      return true;
    }

    if (action === 'spin') {
      if (ss.status !== 'bet') return false;
      const reels = (typeof this.slotReelsOverride === 'function' && this.slotReelsOverride())
        || [0, 1, 2].map(() => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]);
      const counts = new Map();
      for (const symbol of reels) counts.set(symbol, (counts.get(symbol) || 0) + 1);
      const top = Math.max(...counts.values());
      let outcome = 'none';
      let delta = -ss.stake;
      if (top >= 3) { outcome = 'triple'; delta = ss.stake * 2; }
      else if (top === 2) { outcome = 'pair'; delta = 0; }
      if (actor && delta) actor.score = Math.max(0, actor.score + delta);
      // Ставка передаёт вопрос другим игрокам: выбравший заблокирован на этот вопрос.
      // Если других активных игроков нет, блокировку не ставим — иначе вопрос никому не достанется.
      const others = this.state.players.filter((p) => !p.isSpectator && p.id !== ss.actorId);
      ss.questionPassed = others.length > 0;
      this.state.slotLockedPlayerId = ss.questionPassed ? ss.actorId : null;
      ss.reels = reels;
      ss.outcome = outcome;
      ss.delta = delta;
      ss.status = 'result';
      ss.seq += 1;
      this._emit();
      return true;
    }

    if (action === 'refuse') {
      if (ss.status !== 'choose') return false;
      this.state.slotState = null;
      this._proceedToCellQuestion();
      return true;
    }

    if (action === 'continue') {
      if (ss.status !== 'result') return false;
      this.state.slotState = null;
      this._proceedToCellQuestion();
      return true;
    }
    return false;
  }

  /**
   * Ведущий пропускает модификатор: вопрос открывается без эффекта.
   * Шулер — только до переворота карты; сработавшая пакость не пропускается.
   */
  canSkipModifier(callerId) {
    if (callerId !== '__host__') return false;
    if (this.state.phase === 'slot_machine') return Boolean(this.state.slotState);
    if (this.state.phase !== 'nothing_personal') return false;
    const ms = this.state.modifierState;
    // Шулера можно пропустить, пока карта не перевёрнута: после переворота
    // пакость уже легла на игрока и отменять её нельзя.
    return Boolean(ms && !ms.resolving && !ms.drawnKind && !ms.revealedCard
      && !this.state.pendingZeroOut && !this.state.shuffleRevealPending);
  }

  skipModifier(callerId) {
    if (!this.canSkipModifier(callerId)) return false;
    if (this.state.phase === 'slot_machine') {
      this.state.slotState = null;
      this._proceedToCellQuestion();
      return true;
    }
    this.state.modifierState = null;
    this._banner('⏭️ Ведущий пропустил модификатор — играем вопрос без пакостей.', 'emerald');
    this._proceedToCellQuestion(true);
    return true;
  }

  resolveModifier(callerId, targetPlayerId) {
    this.resolveNothingPersonal(callerId, targetPlayerId);
  }

  wipeMudScreen(playerId, erasedPercent) {
    const curse = this.state.activeCurse;
    if (this.state.phase !== 'question' || curse?.kind !== 'mud_screen' || curse.targetId !== playerId) return false;
    if (!Number.isFinite(Number(erasedPercent)) || Number(erasedPercent) < 80) return false;
    this.state.activeCurse = null;
    this._banner('🧽 Экран очищен! Вопрос снова виден полностью.', 'emerald');
    this._emit();
    return true;
  }

  /**
   * Колода шулера: все пакости, кроме самого шулера. Выбор случайный, но
   * `state.shuffleDeck` позволяет тестам и повторным прогонам задать порядок.
   */
  drawShufflerCard() {
    const deck = (this.shufflerDeck?.() || MODIFIER_IDS.filter((id) => id !== 'shuffler' && id !== 'nothing_personal' && id !== 'slot_machine' && !AUTO_MODIFIER_IDS.has(id)))
      .filter((id) => id !== 'shuffler' && id !== 'slot_machine' && MODIFIER_CATALOG[id]);
    if (!deck.length) return null;
    const index = Math.floor(Math.random() * deck.length);
    return deck[index];
  }

  resolveNothingPersonal(callerId, targetPlayerId) {
    if (this.state.phase !== 'nothing_personal' || !this.state.modifierState || this.state.pendingZeroOut) return;
    let { kind, actorId } = this.state.modifierState;
    // Шулер: карта переворачивается здесь и только здесь — до этого момента
    // ни движок, ни игроки не знают, какая пакость выпадет.
    const isShuffler = kind === 'shuffler';
    // Причина недопустимой цели: карта шулера после переворота не тратится.
    const refuse = (reason) => {
      this.state.modifierRefusal = { reason, seq: (this.state.modifierRefusal?.seq || 0) + 1 };
      this._emit();
    };
    const meta = MODIFIER_CATALOG[kind] || MODIFIER_CATALOG.nothing_personal;
    // Жертву выбирает игрок, вытянувший пакость, — или ведущий за него
    // (кто первым нажал). Пакость всё равно идёт от имени игрока: «Грабёж»
    // переводит очки ему, статистика тоже его.
    const byHost = callerId === '__host__' && actorId !== '__host__';
    if (!actorId || (callerId !== actorId && !byHost)) return;
    // Шулера ведущий за игрока не тянет — там жертву не выбирают.
    if (byHost && isShuffler) return;
    // «Пощадить всех» — решение самого игрока; у ведущего есть «Пропустить модификатор».
    if (byHost && (!targetPlayerId || targetPlayerId === '__spare__')) return;

    if (isShuffler) {
      // Карта уже перевёрнута (повторный клик, повтор сообщения после
      // переподключения) — второй раз не тянем: иначе выпадает вторая пакость,
      // а таймер сцены перезапускается.
      if (this.state.modifierState.revealedCard || this.state.shuffleRevealPending) return;
      const drawn = this.drawShufflerCard();
      if (!drawn) return;
      this.state.modifierState = { ...this.state.modifierState, drawnKind: drawn };
      kind = drawn;
      this.state.activeCurse = null;
    }

    const actor = this.state.players.find((p) => p.id === actorId);
    const actorName = actor ? actor.name : 'Ведущий';

    // Шулер: всё, что вытянул, ложится на самого тянувшего. Исключение —
    // «Грабёж»: там жертву выбирают уже после переворота.
    const selfDraw = Boolean(this.state.modifierState?.selfOnly);
    const targetForDraw = selfDraw && kind !== 'score_steal' ? actorId : targetPlayerId;

    if (targetForDraw && targetForDraw !== '__spare__') {
      // Соло-ведущий играет за себя: объекта игрока нет, но карта шулера
      // должна перевернуться так же, как у обычного игрока.
      const soloSelf = isShuffler && targetForDraw === '__host__' && !this.state.players.some((p) => !p.isSpectator);
      const victim = this.state.players.find((p) => p.id === targetForDraw)
        || (soloSelf ? { id: '__host__', name: 'Ведущий', score: 0, stats: {} } : null);
      if (!victim) {
        if (isShuffler) {
          this.state.modifierState = null;
          this._proceedToCellQuestion(true);
          this._emit();
        }
        return;
      }
      // Шулер всегда бьёт по тянувшему — «нельзя на себя» к нему не относится.
      const selfAllowed = selfDraw || meta.allowSelf;
      if (!selfAllowed && victim.id === actorId && this.state.players.length >= 2) {
        if (isShuffler) refuse('self');
        return;
      }

      if (actor) actor.stats.sabotagesUsed = (actor.stats.sabotagesUsed || 0) + 1;
      victim.stats.sabotagedCount = (victim.stats.sabotagedCount || 0) + 1;

      // Карта шулера уже перевёрнута — щит её не отменяет, иначе сцена
      // модификатора закрывается, а вопрос не открывается.
      if (kind === 'nothing_personal' && this.privateNothingPersonalShields.has(victim.id)) {
        this.privateNothingPersonalShields.delete(victim.id);
        this._banner('🕶️ Ничего личного! Атака сорвалась.', 'gold');
        // Щит погасил вытянутую карту — иначе сцена модификатора зависнет.
        if (isShuffler) {
          this.state.modifierState = null;
          this._proceedToCellQuestion(true);
        }
        this._emit();
        return;
      }

      // Шулер: жертву выбрали, колода переворачивается. Обнуление и грабёж
      // тоже проходят этой веткой — иначе сцена модификатора закрывается, а
      // вопрос так и не открывается (фаза остаётся nothing_personal).
      const shuffledInto = this.state.modifierState?.drawnKind || null;
      if (shuffledInto) {
        const drawnMeta = MODIFIER_CATALOG[shuffledInto];
        this.state.shuffleDrawnAt = Date.now();
        this.state.shuffleReveal = {
          drawnKind: shuffledInto,
          actorId,
          actorName,
          targetId: victim.id,
          targetName: victim.name,
          onSelf: victim.id === actorId,
          seq: (this.state.shuffleReveal?.seq || 0) + 1
        };
        this.state.activeCurse = null;
        this._banner(`🃏 Шулер! ${actorName} тянет карту за ${victim.name}: выпало «${drawnMeta.badge}»!`, 'purple');
        // Сначала шелест колоды и переворот, следом — звук выпавшей пакости.
        this._sound('modifier:shuffler');
        // Сцена остаётся на экране: карта переворачивается, остальные слетают вниз.
        this.state.modifierState = { ...this.state.modifierState, drawnKind: shuffledInto, revealedCard: true, targetId: victim.id };
        this.applyDrawnCurse(shuffledInto, actorId, victim, actorName, { keepScene: true });
        // «Ничего личного» закрывает сцену само — после взрыва. Если запустить
        // ещё и таймер карты, вопрос откроется посреди обнуления, а взрыв потом
        // откроет его второй раз: таймер, ответ и буззеры сбрасываются.
        if (this.state.modifierState && !this.state.pendingZeroOut) this._scheduleShuffleProceed();
        return;
      }

      if (kind === 'nothing_personal') {
        const oldScore = victim.score;
        const seq = (this.state.zeroOutEvent?.seq || 0) + 1;
        const startedAt = Date.now();
        const finishAt = startedAt + SCORE_ZERO_CHARGE_MS + SCORE_ZERO_PAUSE_MS + SCORE_ZERO_VFX_DURATION_MS;
        this.state.pendingZeroOut = {
          seq,
          targetId: victim.id,
          actorId: actorId || null,
          actorName,
          targetName: victim.name,
          oldScore,
          finishAt
        };
        this.state.modifierState = { ...this.state.modifierState, resolving: true, targetId: victim.id };
        const chargeAt = startedAt + SCORE_ZERO_CHARGE_MS;
        this.state.zeroOutEvent = { seq, targetId: victim.id, actorId: actorId || null, ts: startedAt, chargeAt, finishAt };
        this._banner(`🕶️ Ничего личного! Снаряд летит к ${victim.name}…`, 'red');
        // Рык «ничего личного» теперь звучит на клиенте вместе с огненной
        // рамкой (zeroCharge), чтобы кадр и звук совпадали на всех экранах.
        this._emit();
        this._schedulePendingZeroOut(seq, finishAt - Date.now());
        return;
      } else if (kind === 'score_steal') {
        const minSteal = Math.max(100, Math.round((this.state.activeCell?.nominalCost || 200) * 0.4 / 50) * 50);
        const amount = victim.score > 0
          ? Math.max(minSteal, Math.round((victim.score * 0.25) / 50) * 50)
          : minSteal;
        const actualTaken = victim.score > 0 ? Math.min(victim.score, amount) : amount;
        const stealSeq = (this.state.scoreStealEvent?.seq || 0) + 1;
        victim.score -= actualTaken;
        if (actor && actor.id !== victim.id) {
          actor.score += actualTaken;
        }
        this.state.lastZeroedPlayerId = victim.id;
        this.state.scoreStealEvent = {
          seq: stealSeq, ts: Date.now(), amount: actualTaken,
          actorId: actorId || null, targetId: victim.id,
          actorName, targetName: victim.name
        };
        this._banner(`🧛 Грабёж! ${actorName} утащил ${actualTaken} очков у игрока ${victim.name}!`, 'red');
        this._sound('steal');
      } else if (kind === 'mute_player') {
        this.state.activeCurse = {
          kind: 'mute_player',
          targetId: victim.id,
          targetName: victim.name,
          actorId,
          actorName
        };
        this._banner(`🤐 Кляп! ${actorName} отключил кнопку игроку ${victim.name} на этот вопрос!`, 'purple');
      } else if (kind === 'upside_down') {
        this.state.activeCurse = {
          kind: 'upside_down',
          targetId: victim.id,
          targetName: victim.name,
          actorId,
          actorName
        };
        this._banner(`🙃 Вверх дном! У игрока ${victim.name} перевернулся экран на 180°!`, 'gold');
      } else if (kind === 'mud_screen') {
        this.state.activeCurse = {
          kind: 'mud_screen',
          targetId: victim.id,
          targetName: victim.name,
          actorId,
          actorName,
          wipesRequired: 8,
          wipesDone: 0
        };
        this._banner(`🧽 Грязь в экран! Игроку ${victim.name} придётся оттирать экран 8 раз!`, 'emerald');
      } else if (kind === 'runaway_buzzer') {
        this.state.activeCurse = {
          kind: 'runaway_buzzer',
          targetId: victim.id,
          targetName: victim.name,
          actorId,
          actorName,
          dodgesCount: 3
        };
        this._banner(`🤡 Убегающая кнопка! У игрока ${victim.name} кнопка ответа пустилась в бега!`, 'purple');
      } else if (kind === 'voice_chipmunk') {
        this.state.activeCurse = {
          kind: 'voice_chipmunk',
          targetId: victim.id,
          targetName: victim.name,
          actorId,
          actorName
        };
        this._banner(`🐿️ Писклявый голос! Соперники слышат ${victim.name} бурундуком до конца вопроса!`, 'purple');
      } else if (kind === 'cursed_mark') {
        this.state.activeCurse = {
          kind: 'cursed_mark',
          targetId: victim.id,
          targetName: victim.name,
          actorId,
          actorName
        };
        this.state.cursedMark = { ...this.state.activeCurse, clearedOnCorrect: false };
        const whoText = victim.id === actorId ? `рискнул сам` : `повесил проклятую метку на ${victim.name}`;
        this._banner(`💣 ${actorName} ${whoText}: +2× за верный ответ, −2× за ошибку!`, 'red');
      }

      this.state.modifierState = null;
      // Each sabotage now has its own voice clip, so the shared reaction is gone.
      this._sound(`modifier:${kind}`);
      this._proceedToCellQuestion(true);
      this._emit();
      return;
    }

    // Пощада!
    this._banner(`😇 ${actorName} пощадил всех — играем вопрос без пакостей!`, 'emerald');
    this.state.modifierState = null;
    this._proceedToCellQuestion(true);
  }

  /**
   * Применение уже известной пакости к жертве. Вызывается и обычным путём
   * (пакость выпала напрямую), и шулером — после переворота карты.
   */
  applyDrawnCurse(kind, actorId, victim, actorName = '', { keepScene = false } = {}) {
    const meta = MODIFIER_CATALOG[kind] || {};
    // Сцену перевёрнутой карты закрываем не сразу: сначала показываем карту.
    const closeScene = () => {
      if (keepScene) return;
      this.state.modifierState = null;
      this._proceedToCellQuestion(true);
    };
    if (kind === 'nothing_personal') {
      const oldScore = victim.score;
      const seq = (this.state.zeroOutEvent?.seq || 0) + 1;
      const startedAt = Date.now();
      const finishAt = startedAt + SCORE_ZERO_CHARGE_MS + SCORE_ZERO_PAUSE_MS + SCORE_ZERO_VFX_DURATION_MS;
      this.state.pendingZeroOut = {
        seq, targetId: victim.id, actorId: actorId || null, actorName,
        targetName: victim.name, oldScore, finishAt
      };
      // Клиент ждёт zeroOutEvent.chargeAt, без него огненная рамка не зажигается,
      // а полноэкранная анимация не стартует — и всем кажется, что игра зависла.
      const chargeAt = startedAt + SCORE_ZERO_CHARGE_MS;
      this.state.zeroOutEvent = { seq, targetId: victim.id, actorId: actorId || null, ts: startedAt, chargeAt, finishAt };
      // Клиенты запускают огненную рамку и взрыв только при resolving и
      // совпадающей цели — без этого у шулера обнуление проходило «молча».
      if (this.state.modifierState) {
        this.state.modifierState = { ...this.state.modifierState, resolving: true, targetId: victim.id };
      }
      this._banner(`🕶️ Ничего личного! Счёт игрока ${victim.name} сейчас обнулится!`, 'red');
      this._sound('nothingPersonal');
      this._stopTimer();
      this._emit();
      this._schedulePendingZeroOut(seq, finishAt - Date.now());
      return;
    }
    if (kind === 'score_steal') {
      const minSteal = Math.max(100, Math.round((this.state.activeCell?.nominalCost || 200) * 0.4 / 50) * 50);
      const amount = victim.score > 0
        ? Math.max(minSteal, Math.round((victim.score * 0.25) / 50) * 50)
        : minSteal;
      const actualTaken = victim.score > 0 ? Math.min(victim.score, amount) : amount;
      const stealSeq = (this.state.scoreStealEvent?.seq || 0) + 1;
      victim.score -= actualTaken;
      const actor = this.state.players.find((p) => p.id === actorId);
      if (actor && actor.id !== victim.id) actor.score += actualTaken;
      this.state.lastZeroedPlayerId = victim.id;
      this.state.scoreStealEvent = {
        seq: stealSeq, ts: Date.now(), amount: actualTaken,
        actorId: actorId || null, targetId: victim.id,
        actorName, targetName: victim.name
      };
      this._banner(`🧛 Грабёж! ${actorName} утащил ${actualTaken} очков у игрока ${victim.name}!`, 'red');
      this._sound('steal');
      // Грабёж не блокирует вопрос: сцена модификатора закрывается сразу.
      closeScene();
      this._emit();
      return;
    }
    this.state.activeCurse = {
      kind,
      targetId: victim.id,
      targetName: victim.name,
      actorId,
      actorName,
      ...(kind === 'mud_screen' ? { wipesRequired: 8, wipesDone: 0 } : {}),
      ...(kind === 'runaway_buzzer' ? { dodgesCount: 3 } : {})
    };
    if (kind === 'cursed_mark') this.state.cursedMark = { ...this.state.activeCurse, clearedOnCorrect: false };
    this._banner(`${meta.badge || '🃏 Пакость'}! Досталось игроку ${victim.name}!`, 'purple');
    this._sound(`modifier:${kind}`);
    closeScene();
    this._emit();
  }

  _proceedToCellQuestion(skipOpenSound = false) {
    if (!this.state.activeCell) return;
    const { question } = this.state.activeCell;
    if (question.type === 'cat') {
      this._enterCatInBag();
    } else if (question.type === 'auction') {
      this._enterAuction();
    } else if (question.type === 'noRisk') {
      this._enterNoRisk(skipOpenSound);
    } else {
      this._enterNormalQuestion(skipOpenSound);
    }
    // Блокировка слот-машины живёт только до входа в вопрос.
    this.state.slotLockedPlayerId = null;
    // Автопакость срабатывает, когда обычный вопрос уже открыт; один раз на клетку.
    const cell = this.state.activeCell;
    const isNormal = !['cat', 'auction', 'noRisk'].includes(question.type);
    if (cell && isNormal && AUTO_MODIFIER_IDS.has(cell.modifier) && this.state.phase === 'question' && !cell.autoFired) {
      cell.autoFired = true;
      this._runAutoModifier(cell.modifier);
      // Вопрос уже разослан игрокам до автопакости — рассылаем ещё раз, иначе её звук
      // (музыка вечеринки) и баннер доходят только до ведущего.
      this._emit();
    }
  }

  _enterNormalQuestion(skipOpenSound = false) {
    const { themeName, nominalCost } = this.state.activeCell;
    const mode = this.settings.buzzMode;

    this.state.phase = 'question';
    this.state.catState = null;
    this.state.auctionState = null;

    const initialLocked = [];
    if (this.state.activeCurse?.kind === 'mute_player' && this.state.activeCurse.targetId) {
      initialLocked.push(this.state.activeCurse.targetId);
    }
    if (this.state.slotLockedPlayerId) initialLocked.push(this.state.slotLockedPlayerId);
    for (const id of this.state.nextMuteIds || []) {
      if (!initialLocked.includes(id)) initialLocked.push(id);
    }
    this.state.nextMuteIds = [];
    this.state.players.forEach((p) => { p.catchUpTag = false; });

    const previewDelayMs = mode === 'auto_delay'
      ? Math.min(6500, Math.max(3000, this.state.activeCell.question.text.split(/\s+/).length * 220))
      : 2600;
    this.state.questionRuntime = {
      substate: 'reading',
      readingReady: false,
      specialKind: null,
      effectiveCost: nominalCost,
      displayTheme: themeName,
      buzzOpenedAt: null,
      pausedBuzzMs: null,
      judgeAvailableAt: 0,
      activeResponderId: null,
      submittedText: null,
      lockedPlayerIds: initialLocked,
      falseStartUntil: {},
      lateBuzzes: [],
      lastJudgment: null,
      publicHintRevealed: false,
      clueUsedBy: [],
      lettersUsedBy: [],
      shieldUsedBy: [],
      shieldChoiceBy: [],
      npShieldUsedBy: []
    };
    const autoFlag = AUTO_FLAG_BY_MODIFIER[this.state.activeCell?.modifier];
    if (autoFlag) this.state.questionRuntime.effects = { ...(this.state.questionRuntime.effects || {}), [autoFlag]: true };

    if (!skipOpenSound) this._sound('cellOpen');
    this._startTimer('reading', previewDelayMs);
    this._emit();
  }

  unlockBuzzing() {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    if (this.state.questionRuntime.substate !== 'reading' || this.state.questionRuntime.readingReady === false) return;
    this.state.questionRuntime.substate = 'buzzing';
    this.state.questionRuntime.buzzOpenedAt = Date.now();
    this._sound('buzzReady');
    this._startTimer('buzzing', this.settings.buzzTimeSec * 1000);
    this._emit();
  }

  // --- Кот в мешке ---

  _enterCatInBag() {
    const { question, nominalCost, themeName, roundIndex } = this.state.activeCell;
    const round = this.pack.rounds[roundIndex];
    const allCosts = round.themes.flatMap((t) =>
      t.questions.map((q, qIdx) => this._getEffectiveCellCost(roundIndex, qIdx, q.cost))
    );
    const minCost = Math.min(...allCosts, nominalCost);
    const maxCost = Math.max(...allCosts, nominalCost);

    let costOptions = null;
    let fixedCost = nominalCost;
    if (question.catCost === 'choice') {
      costOptions = minCost === maxCost ? [minCost] : [minCost, maxCost];
      fixedCost = costOptions[0];
    } else if (Number(question.catCost) > 0) {
      fixedCost = this.settings.priceScaleMode === 'comeback'
        ? Math.max(minCost, nominalCost)
        : Number(question.catCost);
    }

    this.state.phase = 'cat_select';
    this.state.catState = {
      giverId: this.state.chooserId,
      targetId: null,
      costOptions,
      chosenCost: fixedCost,
      secretTheme: question.catTheme || themeName
    };

    this._stopTimer();
    this._sound('cat');
    this._banner('🐈 КОТ В МЕШКЕ! Выберите, кому подкинуть вопрос', 'purple');
    this._emit();
  }

  assignCatTarget(actorId, targetPlayerId, chosenCost = null) {
    if (this.state.phase !== 'cat_select' || !this.state.catState) return;
    const giverId = this.state.catState.giverId;
    if (actorId !== '__host__' && actorId !== giverId) return;

    const target = this.state.players.find((p) => p.id === targetPlayerId) || this.state.players[0];
    if (!target) {
      this._openSpecialQuestion('cat', null, chosenCost || this.state.catState.chosenCost, this.state.catState.secretTheme);
      return;
    }

    if (this.state.players.length >= 2 && target.id === giverId && actorId !== '__host__') {
      return;
    }

    let finalCost = this.state.catState.chosenCost;
    if (chosenCost && this.state.catState.costOptions?.includes(Number(chosenCost))) {
      finalCost = Number(chosenCost);
    }

    target.stats.catsPlayed += 1;
    this._openSpecialQuestion('cat', target.id, finalCost, this.state.catState.secretTheme);
  }

  // --- Вопрос-аукцион ---

  _enterAuction() {
    const { nominalCost } = this.state.activeCell;
    const eligible = this.state.players.filter((p) => p.score >= nominalCost).map((p) => p.id);

    this.state.phase = 'auction';
    this._stopTimer();
    this._sound('auction');
    this._banner('🔨 ВОПРОС-АУКЦИОН! Делайте ваши ставки', 'gold');

    const orderedIds = this._getOrderedPlayerIdsFrom(this.state.chooserId);
    const orderedEligible = orderedIds.filter((id) => eligible.includes(id));

    if (orderedEligible.length === 0) {
      const fallbackPlayerId = this.state.chooserId || this.state.players[0]?.id || null;
      this.state.auctionState = {
        mode: 'auto_nominal',
        nominalCost,
        currentBid: nominalCost,
        highBidderId: fallbackPlayerId,
        isAllIn: false,
        turnPlayerId: fallbackPlayerId,
        passedIds: [],
        eligibleIds: [],
        history: [{ text: `Ни у кого нет ${nominalCost} очков — играет выбирающий за номинал` }]
      };
    } else if (orderedEligible.length === 1) {
      const soleId = orderedEligible[0];
      this.state.auctionState = {
        mode: 'sole_bidder',
        nominalCost,
        currentBid: nominalCost,
        highBidderId: soleId,
        isAllIn: false,
        turnPlayerId: soleId,
        passedIds: [],
        eligibleIds: orderedEligible,
        history: [{ text: 'Только один игрок имеет достаточно очков — он выбирает ставку' }]
      };
    } else {
      this.state.auctionState = {
        mode: 'bidding',
        nominalCost,
        currentBid: 0,
        highBidderId: null,
        isAllIn: false,
        turnPlayerId: orderedEligible[0],
        passedIds: [],
        eligibleIds: orderedEligible,
        history: []
      };
    }
    this._emit();
  }

  _getOrderedPlayerIdsFrom(startPlayerId) {
    const ids = this.state.players.map((p) => p.id);
    const idx = ids.indexOf(startPlayerId);
    if (idx <= 0) return ids;
    return [...ids.slice(idx), ...ids.slice(0, idx)];
  }

  handleAuctionAction(actorId, { type, amount }) {
    if (this.state.phase !== 'auction' || !this.state.auctionState) return;
    const auc = this.state.auctionState;

    if (auc.mode === 'auto_nominal') {
      if (actorId === '__host__' || actorId === auc.highBidderId) {
        this._openSpecialQuestion('auction', auc.highBidderId, auc.nominalCost, this.state.activeCell.themeName);
      }
      return;
    }

    if (auc.mode === 'sole_bidder') {
      if (actorId !== '__host__' && actorId !== auc.turnPlayerId) return;
      const p = this.state.players.find((x) => x.id === auc.turnPlayerId);
      const maxScore = p ? p.score : auc.nominalCost;
      const stake = type === 'all_in'
        ? maxScore
        : Math.min(maxScore, Math.max(auc.nominalCost, Number(amount) || auc.nominalCost));
      if (p) p.stats.auctionsWon += 1;
      this._openSpecialQuestion('auction', auc.turnPlayerId, stake, this.state.activeCell.themeName);
      return;
    }

    const pid = actorId === '__host__' ? auc.turnPlayerId : actorId;
    if (pid !== auc.turnPlayerId) return;
    const player = this.state.players.find((x) => x.id === pid);
    if (!player) return;

    if (type === 'pass') {
      if (!auc.passedIds.includes(pid)) {
        auc.passedIds.push(pid);
      }
      auc.history.push({ text: `${player.name}: ПАС` });
    } else if (type === 'all_in') {
      if (player.score <= auc.currentBid) return;
      auc.currentBid = player.score;
      auc.highBidderId = pid;
      auc.isAllIn = true;
      auc.history.push({ text: `🔥 ${player.name}: ВА-БАНК (${player.score})!` });
      for (const eid of auc.eligibleIds) {
        if (eid === pid) continue;
        const ep = this.state.players.find((x) => x.id === eid);
        if (!ep || ep.score <= auc.currentBid) {
          if (!auc.passedIds.includes(eid)) auc.passedIds.push(eid);
        }
      }
    } else if (type === 'bid') {
      const minAllowed = auc.currentBid === 0 ? auc.nominalCost : auc.currentBid + 100;
      // A bid can never be lower than the standing bid: a player with a small
      // bankroll must either pass or go all-in above it, otherwise the auction
      // would hand the question to the poorest bidder.
      if (player.score < minAllowed) return;
      let bidVal = Math.min(Number(amount) || minAllowed, player.score);
      if (bidVal < minAllowed) return;
      const goingAllIn = bidVal >= player.score;
      if (auc.isAllIn && !goingAllIn) return;
      if (goingAllIn) {
        auc.isAllIn = true;
        auc.history.push({ text: `🔥 ${player.name}: ВА-БАНК (${bidVal})!` });
      } else {
        auc.history.push({ text: `${player.name}: ${bidVal}` });
      }
      auc.currentBid = bidVal;
      auc.highBidderId = pid;

      for (const eid of auc.eligibleIds) {
        if (eid === pid) continue;
        const ep = this.state.players.find((x) => x.id === eid);
        if (!ep || ep.score <= auc.currentBid) {
          if (!auc.passedIds.includes(eid)) auc.passedIds.push(eid);
        }
      }
    }

    const activeContenders = auc.eligibleIds.filter((id) => !auc.passedIds.includes(id));

    if (activeContenders.length === 0) {
      const winnerId = auc.highBidderId || auc.eligibleIds[0];
      const finalStake = auc.currentBid > 0 ? auc.currentBid : auc.nominalCost;
      const winPlayer = this.state.players.find((x) => x.id === winnerId);
      if (winPlayer) winPlayer.stats.auctionsWon += 1;
      this._openSpecialQuestion('auction', winnerId, finalStake, this.state.activeCell.themeName);
      return;
    }

    if (activeContenders.length === 1 && auc.highBidderId === activeContenders[0]) {
      const winnerId = activeContenders[0];
      const winPlayer = this.state.players.find((x) => x.id === winnerId);
      if (winPlayer) winPlayer.stats.auctionsWon += 1;
      this._openSpecialQuestion('auction', winnerId, auc.currentBid, this.state.activeCell.themeName);
      return;
    }

    if (activeContenders.length === 1 && !auc.highBidderId) {
      const winnerId = activeContenders[0];
      const winPlayer = this.state.players.find((x) => x.id === winnerId);
      if (winPlayer) winPlayer.stats.auctionsWon += 1;
      this._openSpecialQuestion('auction', winnerId, auc.nominalCost, this.state.activeCell.themeName);
      return;
    }

    const curIdx = auc.eligibleIds.indexOf(pid);
    for (let offset = 1; offset <= auc.eligibleIds.length; offset++) {
      const candidate = auc.eligibleIds[(curIdx + offset) % auc.eligibleIds.length];
      if (!auc.passedIds.includes(candidate)) {
        auc.turnPlayerId = candidate;
        break;
      }
    }
    this._sound('tick');
    this._emit();
  }

  hostForceAuction(playerId, stake) {
    if (this.state.phase !== 'auction') return;
    const cleanStake = Math.max(100, Number(stake) || this.state.activeCell.nominalCost);
    const p = this.state.players.find((x) => x.id === playerId);
    if (p) p.stats.auctionsWon += 1;
    this._openSpecialQuestion('auction', playerId, cleanStake, this.state.activeCell.themeName);
  }

  // --- Вопрос без риска ---

  _enterNoRisk(skipOpenSound = false) {
    const { nominalCost, themeName } = this.state.activeCell;
    const targetId = this.state.chooserId || this.state.players[0]?.id || null;
    if (!skipOpenSound) this._banner('🛡️ ВОПРОС БЕЗ РИСКА! При ошибке очки не списываются', 'emerald');
    this._openSpecialQuestion('noRisk', targetId, nominalCost, themeName, skipOpenSound);
  }

  _openSpecialQuestion(specialKind, responderId, cost, displayTheme, skipOpenSound = false) {
    this.state.phase = 'question';
    this.state.catState = null;
    this.state.auctionState = null;
    this.state.questionRuntime = {
      substate: responderId ? 'special_reading' : 'revealed',
      readingReady: false,
      specialKind,
      effectiveCost: cost,
      displayTheme,
      buzzOpenedAt: null,
      pausedBuzzMs: null,
      judgeAvailableAt: 0,
      activeResponderId: responderId,
      submittedText: null,
      lockedPlayerIds: [],
      falseStartUntil: {},
      lateBuzzes: [],
      lastJudgment: null,
      publicHintRevealed: false,
      clueUsedBy: [],
      lettersUsedBy: [],
      shieldUsedBy: [],
      shieldChoiceBy: [],
      npShieldUsedBy: []
    };
    if (!skipOpenSound) this._sound('cellOpen');
    if (responderId) {
      this._startTimer('reading', 2600);
    } else {
      this._stopTimer();
    }
    this._emit();
  }

  // --- Нажатие кнопки (Buzzer) и ответ ---

  handleBuzz(playerId) {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    const rt = this.state.questionRuntime;
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;

    const now = Date.now();


    if (rt.substate === 'answering' && rt.activeResponderId && rt.activeResponderId !== playerId) {
      if (!rt.lockedPlayerIds.includes(playerId) && !rt.lateBuzzes.some((b) => b.playerId === playerId)) {
        const deltaMs = Math.max(10, now - (rt._firstBuzzAt || now));
        if (deltaMs <= 2500) {
          rt.lateBuzzes.push({ playerId, name: player.name, deltaMs });
          this._emit();
        }
      }
      return;
    }

    if (rt.substate === 'reading') {
      // Фальстарт: нажал до открытия кнопки — получил свой таймер блокировки.
      // Это единственный случай, когда запускается отдельный отсчёт.
      if (rt.falseStartUntil?.[playerId] && now < rt.falseStartUntil[playerId]) return;
      const lockSec = Math.max(1, Number(this.settings.falseStartLockSec) || 3);
      rt.falseStartUntil = rt.falseStartUntil || {};
      rt.falseStartUntil[playerId] = now + lockSec * 1000;
      this._sound('falseStart');
      this._banner(`⚡ Фальстарт: ${player.name} (кнопка вернётся через ${lockSec} с)`, 'red');
      this._emit();
      return;
    }

    if (rt.substate !== 'buzzing') return;
    if (rt.lockedPlayerIds.includes(playerId)) return;
    if (rt.falseStartUntil[playerId] && now < rt.falseStartUntil[playerId]) return;

    if (rt.effects?.notProven) {
      const cost = Number(rt.effectiveCost) || 0;
      rt.activeResponderId = playerId;
      this._addScore(player, -cost, 'не доказали');
      rt.lastJudgment = { playerId, name: player.name, correct: false, delta: -cost, notProven: true };
      rt.substate = 'revealed';
      this._stopTimer();
      this._banner(`🙈 ${player.name} нажал первым — «не доказали»: вопрос закрыт`, 'red');
      this._sound('wrong');
      this._emit();
      return;
    }

    const reactionMs = rt.buzzOpenedAt ? Math.max(40, now - rt.buzzOpenedAt) : null;
    player.stats.buzzWins += 1;

    rt._firstBuzzAt = now;
    rt.firstResponderId ||= playerId;
    rt.pausedBuzzMs = this._getCurrentRemainingMs();
    rt.judgeAvailableAt = now + 1500;
    rt.substate = 'answering';
    rt.activeResponderId = playerId;
    rt.submittedText = null;
    rt.reactionMs = reactionMs;

    this._sound('buzz');
    this._startTimer('answering', this.settings.answerTimeSec * 1000);
    this._emit();
    this._scheduleJudgeAvailability(rt);
  }

  _scheduleJudgeAvailability(rt) {
    const wait = Math.max(0, (rt?.judgeAvailableAt || 0) - Date.now());
    if (!wait) return;
    setTimeout(() => {
      if (this.state.phase === 'question' && this.state.questionRuntime === rt && rt.judgeAvailableAt <= Date.now()) {
        this._emit();
      }
    }, wait + 20);
  }

  markPlayerAnswerDone(playerId) {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    const rt = this.state.questionRuntime;
    if (rt.activeResponderId !== playerId || (rt.substate !== 'answering' && rt.substate !== 'special_answering')) return;
    rt.judgeAvailableAt = Date.now() + 1500;
    this._emit();
    this._scheduleJudgeAvailability(rt);
  }

  /** Сейчас идёт окно окончательного ответа? Нужно, чтобы кнопка ответа молчала. */
  isFinalAnswerWindow() {
    const rt = this.state.questionRuntime;
    return Boolean(rt?.finalAnswer && (rt.substate === 'final_answer' || rt.substate === 'final_review'));
  }

  /** Окончательный ответ после истечения времени на кнопку. */
  submitFinalAnswer(playerId, text) {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    const rt = this.state.questionRuntime;
    const fa = rt.finalAnswer;
    if (!fa || rt.substate !== 'final_answer') return;
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;
    const value = String(text || '').trim().slice(0, 180);
    if (!value) return;
    fa.answers[playerId] = { name: player.name, text: value, at: Date.now() };
    if (!fa.submittedOrder.includes(playerId)) fa.submittedOrder.push(playerId);
    rt.submittedText = value;
    this._emit();
  }

  /**
   * Ведущий разбирает окончательные ответы: правильный получает полные очки
   * (как при обычном ответе), неправильный — без штрафа, потому что время на
   * кнопку уже истекло.
   */
  judgeFinalAnswer(playerId, isCorrect) {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    const rt = this.state.questionRuntime;
    const fa = rt.finalAnswer;
    if (!fa || rt.substate !== 'final_review') return;
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player || !fa.answers[playerId]) return;
    const hasCursedMark = this.state.cursedMark?.targetId === playerId
      || (this.state.activeCurse?.kind === 'cursed_mark' && this.state.activeCurse.targetId === playerId);
    const cost = rt.effectiveCost * (hasCursedMark ? 2 : 1);
    if (isCorrect) {
      player.score += cost;
      player.stats.correct += 1;
      this.state.chooserId = player.id;
      rt.lastJudgment = { playerId, name: player.name, correct: true, delta: cost, finalAnswer: true };
      this._sound('correct');
    } else {
      player.stats.wrong = (player.stats.wrong || 0) + 1;
      rt.lastJudgment = { playerId, name: player.name, correct: false, delta: 0, finalAnswer: true, noPenalty: true };
      this._sound('wrong');
    }
    fa.answers[playerId].judged = isCorrect;
    const left = Object.values(fa.answers).some((a) => a.judged === undefined);
    this._emit();
    // Все ответы разобраны — раскрываем вопрос, как обычно.
    if (!left && isCorrect) this._revealAfterFinalAnswers();
  }

  /** Закрыть окно окончательных ответов вручную (ведущий) и раскрыть вопрос. */
  finishFinalAnswers() {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    const rt = this.state.questionRuntime;
    if (!rt.finalAnswer) return;
    this._revealAfterFinalAnswers();
  }

  _revealAfterFinalAnswers() {
    const rt = this.state.questionRuntime;
    if (!rt) return;
    rt.substate = 'revealed';
    rt.activeResponderId = null;
    this._stopTimer();
    this._emit();
  }

  submitPlayerAnswerText(playerId, text) {
    if (this.state.phase === 'question' && this.state.questionRuntime) {
      const rt = this.state.questionRuntime;
      if (rt.activeResponderId === playerId && (rt.substate === 'answering' || rt.substate === 'special_answering')) {
        rt.submittedText = String(text || '').trim().slice(0, 180);
        if (rt.submittedText) {
          rt.judgeAvailableAt = Date.now() + 1500;
          this._scheduleJudgeAvailability(rt);
        }
        this._emit();
      }
      return;
    }

    if (this.state.phase === 'final_question' && this.state.finalState) {
      const fs = this.state.finalState;
      if (!fs.finalistIds.includes(playerId)) return;
      fs.answers[playerId] = {
        text: String(text || '').trim().slice(0, 180),
        locked: true
      };
      const allLocked = fs.finalistIds.every((id) => fs.answers[id]?.locked);
      if (allLocked) {
        this._enterFinalReveal();
      } else {
        this._emit();
      }
    }
  }

  updateFinalDraft(playerId, text) {
    if (this.state.phase !== 'final_question' || !this.state.finalState) return;
    const fs = this.state.finalState;
    if (!fs.finalistIds.includes(playerId)) return;
    if (fs.answers[playerId]?.locked) return;
    fs.answers[playerId] = {
      text: String(text || '').slice(0, 180),
      locked: false
    };
  }

  judgeCurrentAnswer(isCorrect, { forceFullPenalty = false } = {}) {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    const rt = this.state.questionRuntime;
    if (rt.substate !== 'answering' && rt.substate !== 'special_answering') return;
    if ((rt.judgeAvailableAt || 0) > Date.now()) return;

    const responder = this.state.players.find((p) => p.id === rt.activeResponderId);
    const hasCursedMark = Boolean(
      responder &&
      (this.state.cursedMark?.targetId === responder.id ||
        (this.state.activeCurse?.kind === 'cursed_mark' && this.state.activeCurse.targetId === responder.id))
    );
    const mult = hasCursedMark ? 2 : 1;
    const cost = rt.effectiveCost * mult;

    if (rt.effects?.inversion && responder) {
      // Инверсия: верный ответ отнимает очки, неверный даёт. Вопрос закрывается решением.
      const delta = isCorrect ? -cost : cost;
      this._addScore(responder, delta, 'инверсия');
      rt.lastJudgment = { playerId: responder.id, name: responder.name, correct: isCorrect, delta, inverted: true };
      rt.substate = 'revealed';
      this._stopTimer();
      this._sound(isCorrect ? 'wrong' : 'correct');
      this._banner(`🔄 Инверсия: ${responder.name} ${delta > 0 ? '+' : ''}${delta}`, 'purple');
      this._emit();
      return;
    }

    if (isCorrect) {
      // Бонус отстающему только на обычных вопросах: на аукционе и «коте» ставка чужая.
      const bonus = responder && !rt.specialKind && this._isCatchUpEligible(responder)
        ? Math.round(cost * CATCH_UP_BONUS) : 0;
      const gained = cost + bonus;
      if (responder) {
        this._addScore(responder, gained, bonus ? 'верный ответ +50%' : 'верный ответ');
        responder.streak = (Number(responder.streak) || 0) + 1;
        responder.catchUpTag = bonus > 0;
        const firstAnswer = rt.firstResponderId === responder.id;
        responder.firstStreak = firstAnswer ? (Number(responder.firstStreak) || 0) + 1 : 0;
        if (responder.firstStreak >= FIRST_STREAK_FOR_MUTE) {
          this._unlockAchievement(responder, 'first_five');
          responder.firstStreak = 0;
          this.state.nextMuteIds ||= [];
          if (!this.state.nextMuteIds.includes(responder.id)) this.state.nextMuteIds.push(responder.id);
          this._banner(`🤐 ${responder.name} отвечает первым 5 раз подряд — кляп на следующий вопрос!`, 'purple');
        }
        responder.stats.correct += 1;
        if (responder.stats.correct === 1) this._unlockAchievement(responder, 'first_correct');
        if (responder.streak >= 5) this._unlockAchievement(responder, 'streak5');
        if (bonus > 0) this._unlockAchievement(responder, 'catch_up');
        if (rt.reactionMs !== null && rt.reactionMs !== undefined && (responder.stats.fastestReactionMs === null || rt.reactionMs < responder.stats.fastestReactionMs)) {
          responder.stats.fastestReactionMs = rt.reactionMs;
        }
        this.state.chooserId = responder.id;
        if (hasCursedMark && this.state.cursedMark?.targetId === responder.id) {
          this.state.cursedMark.clearedOnCorrect = true;
          this._banner(`💣 ${responder.name} ответил правильно — проклятая метка снята!`, 'gold');
        }
      }
      if (responder && bonus > 0) this._banner(`📈 ${responder.name} отстаёт — +50% за верный ответ!`, 'gold');
      rt.lastJudgment = {
        playerId: responder?.id || null,
        name: responder?.name || 'Игрок',
        correct: true,
        delta: gained,
        catchUpBonus: bonus
      };
      rt.substate = 'revealed';
      this._stopTimer();
      this._sound('correct');
      this._emit();
      return;
    }

    const hasShield = Boolean(responder && rt.shieldUsedBy?.includes(responder.id));
    let penalty = 0;
    if (forceFullPenalty) {
      penalty = -cost;
    } else if (hasShield) {
      penalty = 0;
    } else if (rt.specialKind === 'cat' || rt.specialKind === 'auction') {
      penalty = -cost;
    } else if (rt.specialKind === 'noRisk' && !hasCursedMark) {
      penalty = 0;
    } else {
      if (this.settings.wrongPenalty === 'full' || hasCursedMark) penalty = -cost;
      else if (this.settings.wrongPenalty === 'half') penalty = -Math.round(cost / 2);
      else penalty = 0;
    }

    if (responder) {
      this._addScore(responder, penalty, hasShield ? 'страховка' : 'ошибка');
      responder.streak = 0;
      responder.firstStreak = 0;
      responder.catchUpTag = false;
      // Пункт 7: пять ошибок → щит, счётчик обнуляется. Таймаут ошибкой не считается.
      responder.wrongCount = (Number(responder.wrongCount) || 0) + 1;
      if (responder.wrongCount >= WRONG_FOR_SHIELD) {
        responder.wrongCount = 0;
        responder.hints ||= this._makeInitialHints();
        responder.hints.shield = (Number(responder.hints.shield) || 0) + 1;
        this._banner(`🛡️ ${responder.name} ошибся ${WRONG_FOR_SHIELD} раз — выдан щит!`, 'gold');
        this._unlockAchievement(responder, 'five_wrong');
      }
      responder.stats.wrong += 1;
      if (!rt.lockedPlayerIds.includes(responder.id)) {
        rt.lockedPlayerIds.push(responder.id);
      }
      if (hasShield) {
        this._banner(`🛡️ Страховка спасла ${responder.name} от минуса!`, 'gold');
        this._unlockAchievement(responder, 'shield_saved');
      }
    }

    rt.lastJudgment = {
      playerId: responder?.id || null,
      name: responder?.name || 'Игрок',
      correct: false,
      delta: penalty,
      shieldSaved: hasShield
    };

    this._sound('wrong');

    if (rt.specialKind) {
      rt.substate = 'revealed';
      this._stopTimer();
      this._emit();
      return;
    }

    const remainingPlayers = this.state.players.filter((p) => !rt.lockedPlayerIds.includes(p.id));
    if (remainingPlayers.length === 0) {
      rt.activeResponderId = null;
      rt.substate = 'revealed';
      this._stopTimer();
      this._emit();
      return;
    }

    rt.activeResponderId = null;
    rt.submittedText = null;
    rt.lateBuzzes = [];
    rt.substate = 'buzzing';
    rt.buzzOpenedAt = Date.now();
    const resumeMs = Math.max(8000, rt.pausedBuzzMs || this.settings.buzzTimeSec * 1000);
    this._startTimer('buzzing', resumeMs);
    this._emit();
  }

  skipOrRevealQuestion() {
    if (this.state.phase !== 'question' || !this.state.questionRuntime) return;
    this.state.questionRuntime.substate = 'revealed';
    this.state.questionRuntime.activeResponderId = null;
    this._stopTimer();
    this._sound('timeUp');
    this._emit();
  }

  // --- Система подсказок (💡 Наводка, 🔤 Первые буквы, 🛡️ Страховка, Общая подсказка ведущего) ---

  _resolveHintText(q, themeName = '') {
    if (!q) return '';
    if (q.hint && String(q.hint).trim()) {
      return String(q.hint).trim();
    }
    const rawAns = String(q.answer || '').split(' / ')[0].replace(/\([^)]*\)/g, '').trim();
    if (q.comment && String(q.comment).trim()) {
      let masked = String(q.comment).trim();
      const ansWords = rawAns
        .split(/[\s,—–\-«»"'.!?()]+/)
        .filter((w) => w.length >= 3);
      for (const w of ansWords) {
        const stem = w.length >= 5 ? w.slice(0, Math.ceil(w.length * 0.72)) : w;
        const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        masked = masked.replace(new RegExp(escaped + '[а-яёa-z0-9]*', 'gi'), '•••');
      }
      if (masked && masked.replace(/[•\s.,!?:;—–\-]/g, '').length >= 10) {
        return masked;
      }
    }
    const words = rawAns.split(/\s+/).filter(Boolean);
    const firstChar = rawAns.charAt(0).toUpperCase() || '?';
    return `Ориентир: в ответе ${words.length} сл., начинается с «${firstChar}» (${themeName || 'общая эрудиция'}).`;
  }

  _buildAnswerMask(q, themeName = '') {
    if (!q) return '';
    const primary = String(q.answer || '')
      .split(' / ')[0]
      .replace(/\([^)]*\)/g, '')
      .trim() || String(q.answer || '').trim();

    const isBinaryCake =
      /торт\s+ли\s+это/i.test(themeName || '') ||
      /^((это\s+)?торт|не\s+торт|настоящ|да\b|нет\b|#\d|пьедестал)/i.test(primary);

    if (isBinaryCake) {
      const wordsCount = primary.split(/\s+/).filter(Boolean).length;
      return `Вопрос на выбор варианта — первая буква сразу выдаст ответ! В полной расшифровке ${wordsCount} сл.: проверь стык у подложки, текстуру пор и неестественный глянец.`;
    }

    const tokens = primary.split(/\s+/).filter(Boolean);
    let letterCount = 0;
    const maskedTokens = tokens.map((tok) => {
      let revealNext = true;
      const chars = Array.from(tok).map((ch) => {
        const isAlphaNum = /[a-zа-яё0-9]/i.test(ch);
        if (!isAlphaNum) {
          if (ch === '-' || ch === '/') revealNext = true;
          return ch;
        }
        letterCount += 1;
        if (revealNext) {
          revealNext = false;
          return ch.toUpperCase();
        }
        return '_';
      });
      return chars.join(' ');
    });

    return `${maskedTokens.join('   ')}  (${tokens.length} сл., ${letterCount} знаков)`;
  }

  useHint(playerId, hintKind) {
    if (this.settings.hintsMode === 'off' || this.settings.hintsMode === 'host_only') return;
    if (this.state.phase !== 'question' || !this.state.questionRuntime || !this.state.activeCell) return;
    const rt = this.state.questionRuntime;
    if (rt.substate === 'revealed') return;
    if (rt.lockedPlayerIds.includes(playerId)) return;

    const player = this.state.players.find((p) => p.id === playerId);
    if (!player || !player.hints) return;

    if (!['clue', 'letters', 'shield', 'shield_np'].includes(hintKind)) return;
    const inventoryKind = hintKind === 'shield_np' ? 'shield' : hintKind;
    if ((player.hints[inventoryKind] || 0) <= 0) return;

    if (hintKind === 'clue') {
      if (rt.publicHintRevealed || rt.clueUsedBy.includes(playerId)) return;
      rt.clueUsedBy.push(playerId);
      player.hints.clue -= 1;
      player.stats.hintsUsed = (player.stats.hintsUsed || 0) + 1;
      this._sound('hint');
      this._banner(`💡 ${player.name} взял(а) личную наводку!`, 'gold');
      this._emit();
      return;
    }

    if (hintKind === 'letters') {
      if (rt.lettersUsedBy.includes(playerId)) return;
      rt.lettersUsedBy.push(playerId);
      player.hints.letters -= 1;
      player.stats.hintsUsed = (player.stats.hintsUsed || 0) + 1;
      this._sound('hint');
      this._banner(`🔤 ${player.name} открыл(а) маску первых букв!`, 'gold');
      this._emit();
      return;
    }

    if (hintKind === 'shield' || hintKind === 'shield_np') {
      rt.shieldChoiceBy ||= [];
      rt.shieldUsedBy ||= [];
      rt.npShieldUsedBy ||= [];
      if (rt.shieldChoiceBy.includes(playerId)) return;

      if (hintKind === 'shield_np') {
        if (this.privateNothingPersonalShields.has(playerId)) return;
        // This mode is an explicit trade: the current answer is immediately marked wrong
        // at the full cell cost, while the one-shot immunity stays private in host memory.
        if (rt.substate !== 'answering' || String(rt.activeResponderId) !== String(playerId)) return;
        this.privateNothingPersonalShields.add(playerId);
        rt.npShieldUsedBy.push(playerId);
        rt.shieldChoiceBy.push(playerId);
        player.hints.shield -= 1;
        player.stats.hintsUsed = (player.stats.hintsUsed || 0) + 1;
        rt.judgeAvailableAt = 0;
        this.judgeCurrentAnswer(false, { forceFullPenalty: true });
        return;
      }

      if (rt.specialKind === 'noRisk' && !(this.state.cursedMark?.targetId === playerId || (this.state.activeCurse?.kind === 'cursed_mark' && this.state.activeCurse.targetId === playerId))) {
        return; // На вопросе без риска штраф уже 0 — бережём подсказку игрока!
      }
      rt.shieldUsedBy.push(playerId);
      rt.shieldChoiceBy.push(playerId);
      player.hints.shield -= 1;
      player.stats.hintsUsed = (player.stats.hintsUsed || 0) + 1;
      this._sound('hint');
      this._banner(`🛡️ ${player.name} включил(а) страховку от минуса!`, 'gold');
      this._emit();
    }
  }

  revealPublicHint() {
    if (this.state.phase === 'question' && this.state.questionRuntime && this.state.activeCell) {
      const rt = this.state.questionRuntime;
      if (rt.publicHintRevealed || rt.substate === 'revealed') return;
      rt.publicHintRevealed = true;
      this._sound('hint');
      this._banner('💡 Ведущий открыл подсказку для всех игроков!', 'gold');
      this._emit();
      return;
    }
    if (this.state.phase === 'final_question' && this.state.finalState) {
      if (this.state.finalState.publicHintRevealed) return;
      this.state.finalState.publicHintRevealed = true;
      this._sound('hint');
      this._banner('💡 Ведущий открыл финальную наводку для всех!', 'gold');
      this._emit();
    }
  }

  // Пункт 23: кубики один раз за игру. Дубль — украсть у лидера (не больше его очков),
  // иначе игрок теряет ставку. Результат виден всем.
  rollDice(playerId) {
    const p = this.state.players.find((x) => x.id === playerId && !x.isSpectator);
    if (!p || p.diceUsed || this.state.phase === 'podium') return false;
    const victim = this.state.players
      .filter((x) => !x.isSpectator && x.id !== playerId)
      .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))[0];
    const stake = DICE_STAKE;
    const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    const doubles = dice[0] === dice[1];
    p.diceUsed = true;
    let amount;
    if (doubles && victim) {
      amount = Math.min(stake, Math.max(0, Number(victim.score) || 0));
      this._addScore(victim, -amount, `кубики: украл ${p.name}`);
      this._addScore(p, amount, 'кубики: дубль');
      this._banner(`🎲 ${dice.join(' и ')} — дубль! ${p.name} крадёт ${amount} у ${victim.name}`, 'gold');
    } else {
      amount = stake;
      this._addScore(p, -stake, 'кубики: ставка потеряна');
      this._banner(`🎲 ${dice.join(' и ')} — дубля нет. ${p.name} теряет ${stake}`, 'red');
    }
    this._sound(doubles ? 'steal' : 'wrong');
    this._emit();
    return true;
  }

  // Пункт 24: ведущий выдаёт золотой рот игроку на текущий раунд (или снимает).
  setGoldenMouth(actorId, playerId, on = true) {
    if (actorId !== '__host__') return false;
    const p = this.state.players.find((x) => x.id === playerId && !x.isSpectator);
    if (!p) return false;
    p.goldenMouth = on ? true : null;
    if (on) this._banner(`🥇 ${p.name} получил золотой рот: чистый раунд — +250% от самого дорогого вопроса`, 'gold');
    this._emit();
    return true;
  }

  // Штраф за мат: −250% от стоимости текущего вопроса, и эффект снимается.
  fineGoldenMouth(actorId, playerId) {
    if (actorId !== '__host__') return false;
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p || !p.goldenMouth) return false;
    const cost = Number(this.state.activeCell?.question?.cost) || Number(this.state.activeCell?.nominalCost) || 0;
    p.goldenMouth = null;
    this._addScore(p, -Math.round(cost * GOLDEN_MOUTH_MULT), 'золотой рот: мат');
    this._banner(`🤬 ${p.name} выругался — золотой рот снят, −${Math.round(cost * GOLDEN_MOUTH_MULT)}`, 'red');
    this._emit();
    return true;
  }

  // Пункт 3a: апелляция на решение ведущего. Один запрос на решение.
  requestAppeal(playerId) {
    const rt = this.state.questionRuntime;
    const judged = rt?.lastJudgment;
    if (!judged || judged.playerId !== playerId || judged.appealed || this.state.appeal) return false;
    if (!judged.delta && !judged.correct) return false;
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p) return false;
    this.state.appeal = { playerId, name: p.name, delta: Number(judged.delta) || 0, correct: Boolean(judged.correct), status: 'pending' };
    this._banner(`⚖️ ${p.name} подал апелляцию на решение ведущего`, 'purple');
    this._emit();
    return true;
  }

  resolveAppeal(actorId, accept) {
    const ap = this.state.appeal;
    if (actorId !== '__host__' || !ap) return false;
    const rt = this.state.questionRuntime;
    if (accept) {
      const p = this.state.players.find((x) => x.id === ap.playerId);
      if (p && ap.delta) this._addScore(p, -ap.delta, 'апелляция: решение отменено');
      if (rt?.lastJudgment) rt.lastJudgment.appealed = true;
      this._banner(`⚖️ Апелляция принята: очки ${p?.name || ''} пересчитаны`, 'gold');
    } else {
      this._banner(`⚖️ Апелляция отклонена`, 'gold');
    }
    this.state.appeal = null;
    this._emit();
    return true;
  }

  returnToBoard() {
    this.state.appeal = null;
    this._stopTimer();
    if (this.state.cursedMark?.clearedOnCorrect) this.state.cursedMark = null;
    this.state.activeCell = null;
    this.state.modifierState = null;
    this.state.activeCurse = null;
    this.state.catState = null;
    this.state.auctionState = null;
    this.state.questionRuntime = null;
    this.state.lastZeroedPlayerId = null;

    const rIdx = this.state.roundIndex;
    const roundGrid = this.state.playedCells[rIdx] || [];
    const selectedThemes = this.state.selectedThemeIndexesByRound[rIdx] || roundGrid.map((_, index) => index);
    const hasUnplayed = selectedThemes.some((themeIndex) => roundGrid[themeIndex]?.some((played) => !played));

    if (hasUnplayed) {
      this.state.phase = 'board';
      this._emit();
      return;
    }

    this.advanceRoundOrFinal();
  }

  advanceRoundOrFinal() {
    this._stopTimer();
    // Пункт 24: золотой рот в конце раунда. Без штрафа — +250% от самого дорогого вопроса раунда.
    const roundQuestions = this.pack?.rounds?.[this.state.roundIndex]?.themes?.flatMap((t) => t.questions || []) || [];
    const maxCost = Math.max(0, ...roundQuestions.map((q) => Number(q.cost) || 0));
    this.state.players.forEach((p) => {
      if (p.goldenMouth && !p.isSpectator) {
        this._addScore(p, Math.round(maxCost * GOLDEN_MOUTH_MULT), 'золотой рот: чистый раунд');
      }
      p.goldenMouth = null;
    });
    // Пункт 17: в конце раунда у игроков с минусом появляется титул «лох» до выхода из минуса.
    this.state.players.forEach((p) => { p.lohTitle = !p.isSpectator && (Number(p.score) || 0) < 0; });
    if (this.state.cursedMark?.clearedOnCorrect) this.state.cursedMark = null;
    this.state.activeCell = null;
    this.state.modifierState = null;
    this.state.activeCurse = null;
    this.state.catState = null;
    this.state.auctionState = null;
    this.state.questionRuntime = null;

    if (!this.pack) return;

    if (this.state.roundIndex + 1 < this.pack.rounds.length) {
      const nextRoundIndex = this.state.roundIndex + 1;
      if (this.state.players.length > 0) {
        const lowest = [...this.state.players].sort((a, b) => a.score - b.score)[0];
        this.state.chooserId = lowest.id;
      }
      this._beginCategorySelection(nextRoundIndex);
      const nextRoundName = this.pack.rounds[nextRoundIndex].name;
      this._banner(`${nextRoundName}: патроны на раунд готовы — выберите первого стрелка и начните битву`, 'gold');
      this._emit();
      return;
    }

    if (this.pack.final && this.pack.final.themes.length > 0) {
      this._initFinalRound();
    } else {
      this._enterPodium();
    }
  }

  // --- Финальный раунд ---

  _initFinalRound(grantBonusIfAllZero = false) {
    if (grantBonusIfAllZero) {
      for (const p of this.state.players) {
        if (p.score <= 0) p.score = 500;
      }
    }

    const finalists = [...this.state.players]
      .filter((p) => p.score > 0)
      .sort((a, b) => a.score - b.score);

    if (finalists.length === 0 && this.state.players.length > 0) {
      this.state.phase = 'final_no_players';
      this._banner('Ни у одного игрока нет плюсового счёта для Финала!', 'red');
      this._emit();
      return;
    }

    const finalistIds = finalists.map((p) => p.id);
    const themes = this.pack.final.themes.map((t, idx) => ({
      index: idx,
      name: t.name,
      eliminated: false,
      eliminatedBy: null
    }));

    this.state.finalState = {
      finalistIds,
      themes,
      turnIndex: 0,
      chosenThemeIndex: themes.length === 1 ? 0 : null,
      bets: {},
      answers: {},
      revealOrder: finalistIds,
      revealCursor: 0,
      revealStep: 'answer',
      judgments: {}
    };

    this._sound('roundStart');
    if (themes.length === 1) {
      this._enterFinalBets();
    } else {
      this.state.phase = 'final_themes';
      this._banner('ФИНАЛ! По очереди убираем нежелательные темы', 'gold');
      this._emit();
    }
  }

  grantFinalRescueBonus() {
    if (this.state.phase !== 'final_no_players') return;
    this._initFinalRound(true);
  }

  finishWithoutFinal() {
    this._enterPodium();
  }

  eliminateFinalTheme(actorId, themeIndex) {
    if (this.state.phase !== 'final_themes' || !this.state.finalState) return;
    const fs = this.state.finalState;
    const currentTurnPlayerId = fs.finalistIds[fs.turnIndex % Math.max(1, fs.finalistIds.length)] || null;

    if (actorId !== '__host__' && actorId !== currentTurnPlayerId) return;

    const themeObj = fs.themes[themeIndex];
    if (!themeObj || themeObj.eliminated) return;

    const putter = this.state.players.find((p) => p.id === currentTurnPlayerId);
    themeObj.eliminated = true;
    themeObj.eliminatedBy = putter ? putter.name : 'Ведущий';
    fs.turnIndex += 1;
    this._sound('strikeTheme');

    const remaining = fs.themes.filter((t) => !t.eliminated);
    if (remaining.length <= 1) {
      fs.chosenThemeIndex = remaining[0]?.index ?? 0;
      this._enterFinalBets();
    } else {
      this._emit();
    }
  }

  _enterFinalBets() {
    const fs = this.state.finalState;
    if (!fs) return;
    this.state.phase = 'final_bets';
    const chosenName = this.pack.final.themes[fs.chosenThemeIndex]?.name || 'Финал';
    this._banner(`Тема финала: «${chosenName}» — делайте секретные ставки!`, 'gold');

    if (fs.finalistIds.length === 0) {
      this._enterFinalQuestion();
      return;
    }
    this._emit();
  }

  submitFinalBet(playerId, amount) {
    if (this.state.phase !== 'final_bets' || !this.state.finalState) return;
    const fs = this.state.finalState;
    if (!fs.finalistIds.includes(playerId)) return;
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;

    const cleanBet = Math.min(player.score, Math.max(1, Math.floor(Number(amount) || 1)));
    fs.bets[playerId] = cleanBet;

    const allBet = fs.finalistIds.every((id) => typeof fs.bets[id] === 'number');
    if (allBet) {
      this._enterFinalQuestion();
    } else {
      this._emit();
    }
  }

  hostForceStartFinalQuestion() {
    if (this.state.phase !== 'final_bets' || !this.state.finalState) return;
    const fs = this.state.finalState;
    for (const id of fs.finalistIds) {
      if (typeof fs.bets[id] !== 'number') {
        fs.bets[id] = 1;
      }
    }
    this._enterFinalQuestion();
  }

  _enterFinalQuestion() {
    if (!this.state.finalState) return;
    this.state.phase = 'final_question';
    this._sound('cellOpen');
    this._startTimer('final_think', this.settings.finalTimeSec * 1000);
    this._emit();
  }

  hostForceFinalReveal() {
    if (this.state.phase !== 'final_question') return;
    this._enterFinalReveal();
  }

  _enterFinalReveal() {
    this._stopTimer();
    const fs = this.state.finalState;
    if (!fs) return;
    for (const id of fs.finalistIds) {
      const cur = fs.answers[id];
      fs.answers[id] = {
        text: cur?.text ? cur.text.trim() : '— (нет ответа)',
        locked: true
      };
    }
    this.state.phase = 'final_reveal';
    fs.revealCursor = 0;
    fs.revealStep = fs.revealOrder.length === 0 ? 'done' : 'hidden';
    this._sound('buzzReady');
    this._emit();
  }

  /**
   * Супер-игра: ведущий может открыть ответы всех финалистов одним нажатием —
   * не по одному, а сразу. Ставки при этом остаются скрытыми до судейства.
   */
  revealAllFinalistAnswers() {
    if (this.state.phase !== 'final_reveal' || !this.state.finalState) return;
    const fs = this.state.finalState;
    for (const id of fs.revealOrder) {
      fs.judgments[id] = { ...(fs.judgments[id] || {}), answerOpened: true };
    }
    fs.allAnswersOpened = true;
    this._sound('cellOpen');
    this._emit();
  }

  revealNextFinalistAnswer() {
    if (this.state.phase !== 'final_reveal' || !this.state.finalState) return;
    const fs = this.state.finalState;
    const pid = fs.revealOrder[fs.revealCursor];
    if (!pid) return;
    fs.judgments[pid] = { ...(fs.judgments[pid] || {}), answerOpened: true };
    fs.revealStep = 'answer_shown';
    this._sound('cellOpen');
    this._emit();
  }

  judgeFinalist(isCorrect) {
    if (this.state.phase !== 'final_reveal' || !this.state.finalState) return;
    const fs = this.state.finalState;
    const pid = fs.revealOrder[fs.revealCursor];
    const player = this.state.players.find((p) => p.id === pid);
    if (!player) return;

    const bet = fs.bets[pid] || 1;
    const delta = isCorrect ? bet : -bet;
    player.score += delta;
    if (isCorrect) player.stats.correct += 1;
    else player.stats.wrong += 1;

    fs.judgments[pid] = {
      answerOpened: true,
      judged: true,
      correct: isCorrect,
      bet,
      delta
    };

    this._sound(isCorrect ? 'correct' : 'wrong');

    if (fs.revealCursor + 1 < fs.revealOrder.length) {
      fs.revealCursor += 1;
      fs.revealStep = 'hidden';
    } else {
      fs.revealStep = 'done';
    }
    this._emit();
  }

  finishGameToPodium() {
    this._enterPodium();
  }

  _enterPodium() {
    this._stopTimer();
    this.state.phase = 'podium';
    this._sound('victory');
    this._emit();
  }

  // --- Таймеры ---

  _startTimer(kind, durationMs) {
    this._lastTickSecondBeep = null;
    this.state.timer = {
      kind,
      durationMs,
      remainingMs: durationMs,
      startedAt: Date.now(),
      running: true
    };
  }

  _stopTimer() {
    this._lastTickSecondBeep = null;
    this.state.timer = {
      kind: null,
      durationMs: 0,
      remainingMs: 0,
      startedAt: 0,
      running: false
    };
  }

  togglePauseTimer() {
    const t = this.state.timer;
    if (!t.kind) return;
    if (t.running) {
      t.remainingMs = this._getCurrentRemainingMs();
      t.running = false;
    } else if (t.remainingMs > 0) {
      t.startedAt = Date.now();
      t.running = true;
    }
    this._emit();
  }

  _getCurrentRemainingMs() {
    const t = this.state.timer;
    if (!t.kind) return 0;
    if (!t.running) return t.remainingMs;
    return Math.max(0, t.remainingMs - (Date.now() - t.startedAt));
  }

  _expireFalseStarts() {
    const rt = this.state.questionRuntime;
    if (!rt || !rt.falseStartUntil) return false;
    const now = Date.now();
    let changed = false;
    for (const [playerId, until] of Object.entries(rt.falseStartUntil)) {
      if (!(until > now)) {
        delete rt.falseStartUntil[playerId];
        changed = true;
      }
    }
    return changed;
  }

  _onTick() {
    // Блокировка за фальстарт живёт ровно falseStartLockSec: по истечении срока
    // кнопка обязана снова стать доступной, иначе игрок застревает на весь вопрос.
    if (this._expireFalseStarts()) this._emit();
    const t = this.state.timer;
    if (!t.running || !t.kind) return;
    const rem = this._getCurrentRemainingMs();

    if (t.kind !== 'reading' && rem > 0 && rem <= 3200) {
      const sec = Math.ceil(rem / 1000);
      if (this._lastTickSecondBeep !== sec) {
        this._lastTickSecondBeep = sec;
        this.onSound('tick');
      }
    }

    if (rem <= 0) {
      this._handleTimerExpired(t.kind);
    }
  }

  _handleTimerExpired(kind) {
    if (kind === 'reading') {
      const rt = this.state.questionRuntime;
      if (this.state.phase !== 'question' || !['reading', 'special_reading'].includes(rt?.substate)) return;
      rt.readingReady = true;
      this._stopTimer();
      if (rt.substate === 'special_reading') {
        rt.substate = 'special_answering';
        rt.judgeAvailableAt = Date.now() + 1500;
        this._startTimer('answering', (this.settings.answerTimeSec + 10) * 1000);
        this._emit();
        this._scheduleJudgeAvailability(rt);
      } else if (this.settings.buzzMode === 'host_manual') {
        this._emit();
      } else {
        this.unlockBuzzing();
      }
      return;
    }
    if (kind === 'buzzing') {
      if (this.state.phase === 'question' && this.state.questionRuntime) {
        const rt = this.state.questionRuntime;
        // Время на кнопку вышло, но это не приговор: сначала короткая пауза,
        // затем у всех игроков открывается «Ваш окончательный ответ».
        // Окно окончательного ответа — короткий второй шанс, а не второй раунд:
        // по умолчанию 7 секунд. Если время на кнопку было мизерным (вопрос
        // открылся «на флажке»), второй таймер только тянет партию.
        const window = this.settings.finalAnswerWindowSec ?? 7;
        if (window > 0 && this._getCurrentRemainingMs() >= 0) {
          rt.substate = 'final_answer';
          rt.finalAnswer = {
            openedAt: Date.now(),
            closesAt: Date.now() + window * 1000,
            pauseMs: 350,
            answers: {},
            submittedOrder: []
          };
          this._sound('timeUp');
          // Окно и его таймер стартуют сразу: раньше между «время вышло» и
          // табличкой была пауза, и игроки успевали нажать кнопку ответа.
          this._startTimer('final_answers', window * 1000);
          this._emit();
          return;
        }
        rt.substate = 'revealed';
        rt.activeResponderId = null;
        this._stopTimer();
        this._sound('timeUp');
        this._banner('⏰ Время вышло! Никто не нажал кнопку', 'gold');
        this._emit();
      }
      return;
    }
    if (kind === 'final_answers') {
      // Окно окончательных ответов закрылось: содержимое уходит ведущему.
      const rt = this.state.questionRuntime;
      if (this.state.phase === 'question' && rt?.substate === 'final_answer') {
        rt.substate = 'final_review';
        this._stopTimer();
        this._sound('buzzReady');
        this._emit();
      }
      return;
    }
    if (kind === 'answering') {
      this._banner('⏰ Время на ответ истекло!', 'red');
      this.judgeCurrentAnswer(false);
      return;
    }
    if (kind === 'final_think') {
      this._enterFinalReveal();
    }
  }

  // --- События и анти-спойлер проекция состояния для игроков ---

  _banner(text, tone = 'gold', logText) {
    this.state.eventBanner = { text, tone, ts: Date.now() };
    // Тот же текст, что видят все, попадает и в «Список действий» (модификаторы, эффекты, кубики, вард).
    // logText — короткая запись для журнала, если баннер длинный.
    this._logAction(logText ?? text);
  }

  _logAction(text) {
    this.state.eventLog ||= [];
    this.state.eventLog.push({ seq: (this.state.eventLog.at(-1)?.seq || 0) + 1, kind: 'action', text: String(text || '') });
    if (this.state.eventLog.length > 60) this.state.eventLog.splice(0, this.state.eventLog.length - 60);
  }

  _sound(name) {
    this.state.soundSeq += 1;
    this.state.lastSound = { name, seq: this.state.soundSeq };
    // Несколько звуков между рассылками не должны теряться: игроки проигрывают
    // все, что новее последнего услышанного.
    this.state.recentSounds = [...(this.state.recentSounds || []), this.state.lastSound].slice(-6);
    this.onSound(name);
  }

  _emit() {
    this.onChange(this.state);
  }

  /**
   * Solo play: there is no host to judge, so the game answers for the player.
   * Matching is deliberately forgiving — answers are typed by hand and mixes of
   * Latin/Cyrillic, «ё» and punctuation are the norm, not the exception.
   */
  static normalizeAnswer(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[«»"'`„“”]/g, ' ')
      // Latin letters that look identical to Cyrillic ones: «Bad Guy» typed on a
      // Russian layout can arrive as «Вad Guy», and that must still count.
      .replace(/[a-z]/g, (ch) => ({ a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у' }[ch] || ch))
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  /** Key phrases of an answer: everything except bracketed asides and artist tails. */
  static answerKeys(answer) {
    const raw = String(answer || '');
    const keys = new Set();
    const push = (value) => {
      const normalized = GameEngine.normalizeAnswer(value);
      if (normalized.length >= 2) keys.add(normalized);
    };
    push(raw);
    // «Billie Eilish — «Bad Guy» (мелодия)» yields the full string, the track name
    // and the artist: any of them is a fair answer.
    raw.replace(/\([^)]*\)/g, ' ').split(/[—–-]|\bft\.?\b|\bfeat\.?\b/).forEach(push);
    return [...keys];
  }

  /**
   * Returns { correct, key } where `key` is the matched phrase, or null when the
   * answer is nothing like the real one.
   */
  checkSoloAnswer(text) {
    const q = this.pack?.rounds?.[this.state.roundIndex]?.themes?.[this.state.activeCell?.themeIndex]?.questions?.[this.state.activeCell?.qIndex];
    const truth = q?.answer;
    if (!truth) return { correct: false, key: null };
    const typed = GameEngine.normalizeAnswer(text);
    if (!typed) return { correct: false, key: null };
    for (const key of GameEngine.answerKeys(truth)) {
      if (typed === key) return { correct: true, key };
      // Typed answer may be a fragment («bad guy» for «Billie Eilish — Bad Guy»).
      if (typed.length >= 4 && (key.includes(typed) || typed.includes(key))) return { correct: true, key };
    }
    // Last resort: a single distinctive word that is long enough to be meaningful.
    const typedWords = typed.split(' ').filter((w) => w.length >= 5);
    for (const key of GameEngine.answerKeys(truth)) {
      const truthWords = key.split(' ').filter((w) => w.length >= 5);
      if (typedWords.some((w) => truthWords.includes(w))) return { correct: true, key };
    }
    return { correct: false, key: null };
  }

  buildViewFor(viewerId) {
    const isHost = viewerId === '__host__';
    const s = this.state;
    const currentRem = this._getCurrentRemainingMs();

    let currentRoundBoard = null;
    if (this.pack && this.pack.rounds[s.roundIndex]) {
      const r = this.pack.rounds[s.roundIndex];
      const pickedIndexes = s.selectedThemeIndexesByRound[s.roundIndex];
      const boardThemeIndexes = Array.isArray(pickedIndexes) && pickedIndexes.length
        ? pickedIndexes
        : r.themes.map((_, index) => index);
      const wardSq = this._wardSquareFor(viewerId);
      currentRoundBoard = {
        roundIndex: s.roundIndex,
        wardSquare: wardSq ? { themeName: wardSq.themeName, cost: wardSq.cost, grid: wardSq.grid } : null,
        totalRounds: this.pack.rounds.length,
        name: r.name,
        themes: boardThemeIndexes.map((tIdx) => {
          const t = r.themes[tIdx];
          return {
            themeIndex: tIdx,
            name: t.name,
            cells: t.questions.map((q, qIdx) => {
              const mod = s.runtimeModifiers[s.roundIndex]?.[tIdx]?.[qIdx] || null;
              return {
                cost: this._getEffectiveCellCost(s.roundIndex, qIdx, q.cost),
                played: Boolean(s.playedCells[s.roundIndex]?.[tIdx]?.[qIdx]),
                selected: s.phase === 'cell_preview' && s.activeCell?.roundIndex === s.roundIndex && s.activeCell?.themeIndex === tIdx && s.activeCell?.qIndex === qIdx,
                hostHintType: isHost ? q.type : undefined,
                hostHintModifier: isHost ? mod : undefined,
                ward: isHost ? Boolean(s.runtimeWards?.[s.roundIndex]?.[tIdx]?.[qIdx]) : undefined,
                // Квадрат варда: видит только тот, кто его вскрыл (остальным поля не уходят)
                wardIcon: wardSq ? (this._wardMarkFor(wardSq, tIdx, qIdx)?.icon || undefined) : undefined,
                wardTitle: wardSq ? (this._wardMarkFor(wardSq, tIdx, qIdx)?.title || undefined) : undefined
              };
            })
          };
        })
      };
    }

    let questionView = null;
    if (s.activeCell && (s.phase === 'question' || s.phase === 'cat_select' || s.phase === 'auction' || s.phase === 'nothing_personal')) {
      const q = s.activeCell.question;
      const rt = s.questionRuntime;
      const isRevealed = rt?.substate === 'revealed';
      const showQuestionBody = s.phase === 'question';

      const effectiveThemeName = rt?.displayTheme || s.activeCell.themeName;
      const resolvedHintText = this._resolveHintText(q, effectiveThemeName);
      const resolvedMaskText = this._buildAnswerMask(q, effectiveThemeName);

      questionView = {
        themeName: effectiveThemeName,
        questionKey: `${s.roomCode || ''}:${s.activeCell.roundIndex}:${s.activeCell.themeIndex}:${s.activeCell.qIndex}`,
        nominalCost: s.activeCell.nominalCost,
        effectiveCost: rt?.effectiveCost ?? s.activeCell.nominalCost,
        type: q.type,
        modifier: s.activeCell.modifier,
        text: showQuestionBody ? q.text : '',
        image: showQuestionBody ? q.image : '',
        versus: showQuestionBody ? (q.versus || null) : null,
        audio: showQuestionBody ? q.audio : '',
        audioType: showQuestionBody ? (q.audioType || '') : '',
        audioStartSeconds: showQuestionBody ? (q.audioStartSeconds || 0) : 0,
        audioClipSeconds: showQuestionBody ? (q.audioClipSeconds || 0) : 0,
        audioCredit: showQuestionBody ? (q.audioCredit || '') : '',
        audioCreditUrl: showQuestionBody ? (q.audioCreditUrl || '') : '',
        // Лицензия часто называет правообладателя героя — показываем только после ответа.
        audioLicense: (showQuestionBody && isRevealed) ? (q.audioLicense || '') : '',
        video: showQuestionBody ? q.video : '',
        videoEmbedUrl: showQuestionBody ? (q.videoEmbedUrl || '') : '',
        videoSourceUrl: showQuestionBody ? (q.videoSourceUrl || '') : '',
        videoCredit: showQuestionBody ? (q.videoCredit || '') : '',
        answerVideo: isRevealed ? (q.answerVideo || '') : '',
        answer: (isHost || isRevealed) ? q.answer : null,
        answerImage: (isHost || isRevealed) ? q.answerImage : null,
        comment: (isHost || isRevealed) ? q.comment : null,
        hints: showQuestionBody && rt ? {
          enabled: this.settings.hintsMode !== 'off',
          playerHintsEnabled: this.settings.hintsMode === 'standard' || this.settings.hintsMode === 'generous',
          publicHintRevealed: Boolean(rt.publicHintRevealed),
          publicHintText: rt.publicHintRevealed ? resolvedHintText : null,
          hostHintPreview: isHost ? resolvedHintText : null,
          hostMaskPreview: isHost ? resolvedMaskText : null,
          myClueText: (!isHost && rt.clueUsedBy?.includes(viewerId)) ? resolvedHintText : null,
          myLettersMask: (!isHost && rt.lettersUsedBy?.includes(viewerId)) ? resolvedMaskText : null,
          myShieldActive: Boolean(!isHost && rt.shieldUsedBy?.includes(viewerId)),
          myNothingPersonalShieldActive: Boolean(!isHost && this.privateNothingPersonalShields.has(viewerId)),
          myShieldChoiceMade: Boolean(!isHost && rt.shieldChoiceBy?.includes(viewerId)),
          hostNothingPersonalShieldPlayers: isHost ? [...this.privateNothingPersonalShields] : undefined,
          shieldUsedBy: rt.shieldUsedBy || [],
          clueUsedBy: isHost ? (rt.clueUsedBy || []) : undefined,
          lettersUsedBy: isHost ? (rt.lettersUsedBy || []) : undefined
        } : null,
        runtime: rt ? {
          substate: rt.substate,
          readingReady: Boolean(rt.readingReady),
          specialKind: rt.specialKind,
          activeResponderId: rt.activeResponderId,
          // The typed answer is only needed by the host (judging) and by the
          // responder (to see their own text); other players must not see it
          // before the answer is revealed.
          submittedText: (isHost || rt.activeResponderId === viewerId) ? rt.submittedText : null,
          lockedPlayerIds: rt.lockedPlayerIds,
          falseStartUntil: rt.falseStartUntil,
          // Оставшееся время блокировки за фальстарт — клиенту незачем сверять
          // абсолютные метки на разных часах.
          falseStartRemainingMs: Math.max(0, (rt.falseStartUntil?.[viewerId] || 0) - Date.now()),
          // Подиум подсвечивает красным рамку того, у кого идёт фальстарт, —
          // это видят все, а не только наказанный.
          falseStartUntil: rt.falseStartUntil || {},
          lateBuzzes: rt.lateBuzzes,
          reactionMs: rt.reactionMs,
          judgeAvailableAt: rt.judgeAvailableAt || 0,
          lastJudgment: rt.lastJudgment,
          effects: { ...(rt.effects || {}) },
          // Окно «Ваш окончательный ответ»: игрок видит только свой текст,
          // остальные ответы открываются ведущему для судейства.
          finalAnswer: rt.finalAnswer ? {
            openedAt: rt.finalAnswer.openedAt,
            closesAt: rt.finalAnswer.closesAt,
            pauseMs: rt.finalAnswer.pauseMs,
            myText: rt.finalAnswer.answers?.[viewerId]?.text || null,
            myJudged: rt.finalAnswer.answers?.[viewerId]?.judged,
            submittedCount: Object.keys(rt.finalAnswer.answers || {}).length,
            answers: isHost
              ? Object.entries(rt.finalAnswer.answers || {}).map(([id, a]) => ({ id, name: a.name, text: a.text, judged: a.judged }))
              : undefined
          } : null
        } : null
      };
    }

    let finalView = null;
    if (s.finalState && this.pack?.final) {
      const fs = s.finalState;
      const chosenTheme = fs.chosenThemeIndex !== null ? this.pack.final.themes[fs.chosenThemeIndex] : null;
      const showFinalQ = s.phase === 'final_question' || s.phase === 'final_reveal' || s.phase === 'podium';
      const allJudged = fs.revealStep === 'done';
      const finalHintText = chosenTheme ? this._resolveHintText(chosenTheme, chosenTheme.name) : null;

      finalView = {
        finalistIds: fs.finalistIds,
        themes: fs.themes,
        currentEliminatorId: fs.finalistIds[fs.turnIndex % Math.max(1, fs.finalistIds.length)] || null,
        chosenThemeName: chosenTheme?.name || null,
        questionText: showFinalQ && chosenTheme ? chosenTheme.text : null,
        questionImage: showFinalQ && chosenTheme ? chosenTheme.image : null,
        publicHintRevealed: Boolean(fs.publicHintRevealed),
        publicHintText: (showFinalQ && fs.publicHintRevealed) ? finalHintText : null,
        hostHintPreview: (isHost && chosenTheme) ? finalHintText : null,
        correctAnswer: (isHost || allJudged) && chosenTheme ? chosenTheme.answer : null,
        comment: (isHost || allJudged) && chosenTheme ? chosenTheme.comment : null,
        myBet: fs.bets[viewerId] ?? null,
        myAnswer: fs.answers[viewerId] ?? null,
        betStatusByPlayer: Object.fromEntries(
          fs.finalistIds.map((id) => [id, typeof fs.bets[id] === 'number'])
        ),
        answerStatusByPlayer: Object.fromEntries(
          fs.finalistIds.map((id) => [id, Boolean(fs.answers[id]?.locked)])
        ),
        revealOrder: fs.revealOrder,
        revealCursor: fs.revealCursor,
        revealStep: fs.revealStep,
        allAnswersOpened: Boolean(fs.allAnswersOpened),
        revealedData: Object.fromEntries(
          fs.revealOrder.map((id) => {
            const j = fs.judgments[id] || {};
            return [
              id,
              {
                answerOpened: Boolean(j.answerOpened || fs.allAnswersOpened),
                // Ведущий видит всегда; игрокам текст открывается, когда ведущий
                // показал ответ этого финалиста или нажал «открыть ответы у всех».
                answerText: (isHost || j.answerOpened || fs.allAnswersOpened) ? (fs.answers[id]?.text || '—') : null,
                judged: Boolean(j.judged),
                correct: j.correct ?? null,
                bet: (isHost || j.judged) ? (fs.bets[id] ?? 1) : null,
                delta: j.delta ?? null
              }
            ];
          })
        )
      };
    }

    return {
      type: 'STATE_SYNC',
      serverNow: Date.now(),
      roomCode: s.roomCode,
      phase: s.phase,
      settings: {
        ...this.settings,
        modifiersPerRound: (this.pack?.rounds || []).map((_, index) => {
          const explicit = this.settings.modifiersPerRound?.[index];
          if (explicit !== undefined && explicit !== '') return Math.max(0, Math.min(MAX_ROUND_THEMES, Number(explicit) || 0));
          const mode = this.settings.nothingPersonalMode;
          return mode === 'chaos' ? 9 : mode === '2' ? 2 : mode === '4' ? 4 : 5;
        })
      },
      categoryAmmoDistributed: Boolean(s.categoryAmmoDistributed),
      categoryAmmoTotalByPlayer: { ...(s.categoryAmmoTotalByPlayer || {}) },
      categorySelection: s.categorySelection ? {
        roundIndex: s.categorySelection.roundIndex,
        roundName: this.pack?.rounds?.[s.categorySelection.roundIndex]?.name || `Раунд ${s.categorySelection.roundIndex + 1}`,
        rules: this.pack?.rules || '',
        requiredCount: s.categorySelection.requiredCount,
        battleStarted: Boolean(s.categorySelection.battleStarted),
        activeShooterId: this._getActiveCategoryShooter(s.categorySelection),
        starterPlayerId: s.categorySelection.starterPlayerId || null,
        selectedThemeIndexes: [...s.categorySelection.selectedThemeIndexes],
        lastShotThemeIndex: s.categorySelection.lastShotThemeIndex,
        shotSeq: s.categorySelection.shotSeq,
        turnPlayerIds: [...(s.categorySelection.turnPlayerIds || [])],
        shotsByPlayer: { ...(s.categorySelection.shotsByPlayer || {}) },
        undoCount: (s.categorySelection.turnSeq || []).length,
        ammoTotalByPlayer: Object.fromEntries((s.categorySelection.turnPlayerIds || []).map((id) => [id, Number(s.categoryAmmoTotalByPlayer?.[id]) || 0])),
        ammoUsedByPlayer: Object.fromEntries((s.categorySelection.turnPlayerIds || []).map((id) => [id, Number(s.categoryAmmoUsedByPlayer?.[id]) || 0])),
        ammoRemainingByPlayer: Object.fromEntries((s.categorySelection.turnPlayerIds || []).map((id) => [id, Math.max(0, (Number(s.categoryAmmoTotalByPlayer?.[id]) || 0) - (Number(s.categoryAmmoUsedByPlayer?.[id]) || 0))])),
        themes: (s.categorySelection.candidateThemeIndexes || (this.pack?.rounds?.[s.categorySelection.roundIndex]?.themes || []).map((_, index) => index))
          .map((themeIndex) => {
            const theme = this.pack?.rounds?.[s.categorySelection.roundIndex]?.themes?.[themeIndex];
            return { themeIndex, name: theme?.name || `Тема ${themeIndex + 1}`, selected: s.categorySelection.selectedThemeIndexes.includes(themeIndex) };
          }),
        // Компактный выбор: подтемы одного семейства («Мемы: …», «Торт ли это?»)
        // собираем в одну плитку, чтобы игрок видел темы, а не 15 мелких мишеней.
        themeGroups: this._buildCategoryGroups(s)
      } : null,
      packMeta: this.pack ? {
        id: this.pack.id,
        title: this.pack.title,
        author: this.pack.author,
        difficulty: this.pack.difficulty,
        roundsCount: this.pack.rounds.length,
        hasFinal: Boolean(this.pack.final)
      } : null,
      players: s.players,
      eventLog: (s.eventLog || []).slice(-30),
      appeal: s.appeal ? { ...s.appeal } : null,
      chooserId: s.chooserId,
      lastZeroedPlayerId: s.lastZeroedPlayerId,
      zeroOutEvent: s.zeroOutEvent,
      scoreStealEvent: s.scoreStealEvent,
      board: currentRoundBoard,
      modifierState: s.modifierState,
      slotState: s.slotState ? { ...s.slotState } : null,
      wardReveal: s.wardReveal ? (viewerId === '__host__' || viewerId === s.wardReveal.actorId
        ? { ...s.wardReveal }
        : { actorId: s.wardReveal.actorId, items: null, seq: s.wardReveal.seq }) : null,
      cursedMark: s.cursedMark ? { ...s.cursedMark } : null,
      activeCurse: s.activeCurse ? {
        ...s.activeCurse,
        targetForViewer: viewerId !== '__host__' && String(s.activeCurse.targetId) === String(viewerId)
      } : null,
      catState: s.catState,
      auctionState: s.auctionState,
      questionView,
      finalView,
      timer: {
        kind: s.timer.kind,
        durationMs: s.timer.durationMs,
        remainingMs: currentRem,
        running: s.timer.running
      },
      eventBanner: s.eventBanner,
      lastSound: s.lastSound,
      recentSounds: [...(s.recentSounds || [])]
    };
  }
}
