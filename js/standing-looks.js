/**
 * Менеджер готовых образов: ставит в сцену картинку целиком.
 *
 * Работает поверх той же разметки, что и 3D-менеджер (`[data-avatar-stage]`),
 * поэтому игровые карточки, лобби и редактор профиля ничего не знают о том,
 * 2D перед ними или 3D. Если у персонажа нет набора готовых образов — сцена
 * просто не трогается, и остаётся прежний 3D-аватар.
 */

import { LOOK_SETS, decodeLookKey, lookImageUrl, lookSetOf, pickLookKey } from './avatar-looks.js?v=pig-looks-1';

const catalogPromises = new Map();

/** Список ключей образов конкретного зверя; кэшируется на всю сессию. */
export function loadLookCatalog(species = 'fox') {
  if (!catalogPromises.has(species)) {
    const { dir } = lookSetOf(species);
    catalogPromises.set(species, fetch(`${dir}index.json`, { cache: 'no-cache' })
      .then((response) => (response.ok ? response.json() : { keys: [] }))
      .then((data) => (Array.isArray(data?.keys) ? data.keys : []))
      .catch(() => []));
  }
  return catalogPromises.get(species);
}

/** Есть ли у зверя готовые образы. */
export function hasStandingLooks(species) {
  return Object.prototype.hasOwnProperty.call(LOOK_SETS, species);
}

function speciesOf(stage) {
  return String(stage.dataset.avatar || '').match(/animal-([a-z]+)\./i)?.[1] || '';
}

function lookOf(stage) {
  try { return JSON.parse(stage.dataset.look || '{}') || {}; } catch { return {}; }
}

export class StandingLookManager {
  constructor() {
    /** Кэш ключей по зверям: у лиса и кота свои наборы образов. */
    this.catalogs = new Map();
    /** Последний переключённый слот — чтобы клик по вещи всегда менял образ. */
    this.pinnedSlot = null;
    this.focusedStage = null;
    this.three3d = null;
    this.three3dPromise = null;
    loadLookCatalog('fox').then((keys) => this.catalogs.set('fox', keys));
  }

  /**
   * Звери без готовых образов остаются объёмными: 3D-сцену подгружаем лениво,
   * только если такие на экране действительно есть.
   */
  _three3dManager() {
    if (!this.three3dPromise) {
      this.three3dPromise = import('./avatars3d.js?v=leader-firelight-1')
        .then(({ AvatarStageManager }) => {
          this.three3d = new AvatarStageManager();
          return this.three3d;
        })
        .catch((error) => {
          console.warn('Не удалось загрузить 3D-сцену аватаров:', error);
          return null;
        });
    }
    return this.three3dPromise;
  }

  /** Синхронизирует все сцены в контейнере с их data-look. */
  sync(row) {
    if (!row) { this.three3d?.sync(null); return; }
    let needs3d = false;
    for (const stage of row.querySelectorAll('[data-avatar-stage]')) {
      const species = speciesOf(stage);
      if (!hasStandingLooks(species)) {
        // Чужие готовые образы убираем, фигуру рисует 3D-менеджер.
        stage.querySelector('.standing-look')?.remove();
        stage.classList.remove('has-standing-look');
        needs3d = true;
        continue;
      }
      // Клик по вещи в редакторе помечает сцену: подбор образа учитывает именно
      // тот слот, который человек только что переключил.
      if (stage.dataset.lookFocus === '1') {
        this.focusedStage = stage;
        if (stage.dataset.lookPinned) this.pinnedSlot = stage.dataset.lookPinned;
      }
      const keys = this.catalogs.get(species);
      if (!keys) {
        // Каталог ещё не приехал — дочитываем и синхронизируем заново.
        loadLookCatalog(species).then((list) => { this.catalogs.set(species, list); this.sync(row); });
        continue;
      }
      const pinned = stage === this.focusedStage ? this.pinnedSlot : null;
      const currentKey = stage.querySelector('.standing-look')?.dataset.lookKey || null;
      const key = pickLookKey(keys, lookOf(stage), {
        keepFrom: decodeLookKey(currentKey),
        onlySlotId: pinned,
        // Пока человек листает один слот, разрешаем «прыгать» только по нему;
        // после смены слота текущий образ не держим, иначе новые клики глохнут.
        skipKey: pinned ? currentKey : null
      });
      const frame = this._ensureFrame(stage);
      if (frame.dataset.lookKey !== key || frame.dataset.species !== species) {
        frame.dataset.lookKey = key;
        frame.dataset.species = species;
        frame.src = lookImageUrl(key, species);
        frame.alt = '';
      }
      stage.classList.add('has-standing-look');
      this._syncFireLight(stage, frame, stage.dataset.leaderFire === 'true');
    }
    if (needs3d) this._three3dManager().then((manager) => manager && manager.sync(row));
    else this.three3d?.sync(null);
  }

  /**
   * Огонь лидера освещает фигуру: поверх картинки лежат слои, вырезанные по её
   * силуэту. Тёплый свет с боков и яркая кайма по левому и правому контуру
   * мерцают как пламя — края персонажа «загораются» от огня рядом.
   */
  _syncFireLight(stage, frame, on) {
    let box = stage.querySelector('.look-firelight-box');
    if (!on) { box?.remove(); return; }
    if (!box) {
      box = document.createElement('span');
      box.className = 'look-firelight-box';
      box.setAttribute('aria-hidden', 'true');
      box.innerHTML = '<i class="look-firelight side"></i><i class="look-firelight rim left"></i><i class="look-firelight rim right"></i>';
      stage.appendChild(box);
    }
    const fit = () => {
      if (frame.naturalWidth && frame.naturalHeight) box.style.aspectRatio = `${frame.naturalWidth} / ${frame.naturalHeight}`;
    };
    if (frame.complete) fit(); else frame.addEventListener('load', fit, { once: true });
    const src = frame.getAttribute('src');
    if (!src) return;
    const url = new URL(src, document.baseURI).href;
    if (box.dataset.src === url) return;
    box.dataset.src = url;
    const mask = `url("${url}")`;
    box.querySelectorAll('.look-firelight').forEach((layer) => {
      const value = layer.classList.contains('rim') ? `${mask}, ${mask}` : mask;
      layer.style.webkitMaskImage = value;
      layer.style.maskImage = value;
    });
  }

  _ensureFrame(stage) {
    let frame = stage.querySelector('.standing-look');
    if (!frame) {
      frame = document.createElement('img');
      frame.className = 'standing-look';
      frame.decoding = 'async';
      frame.loading = 'lazy';
      frame.draggable = false;
      stage.appendChild(frame);
    }
    return frame;
  }
}

/** Собирает подпись «что надето» по ключу образа. */
export function describeLookKey(key) {
  const parts = String(key || '').split('__');
  if (parts.length !== LOOK_SLOTS.length) return '';
  return LOOK_SLOTS.map((slot, i) => `${slot.label}: ${parts[i]}`).join(' · ');
}
