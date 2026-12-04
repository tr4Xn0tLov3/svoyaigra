/**
 * Цельные образы персонажа (image-based аватары).
 *
 * Каждый образ — готовая полноростовая картинка `fox-<верх>__<низ>__<обувь>__
 * <шея>__<очки>__<шапка>.webp`, нарисованная от одной и той же базы. Поэтому
 * конструктор не собирает персонажа из слоёв (они просвечивают и дают швы), а
 * подбирает ближайший готовый образ к выбранной комбинации.
 *
 * Логика подбора: если точного образа нет — ищем максимально близкий по числу
 * совпавших слотов. Обычно совпадает 4–6 слотов, так что переключение любого
 * одного слота всегда даёт видимый результат.
 */

export const LOOK_SLOTS = [
  { id: 'top', label: 'Верх' },
  { id: 'bottom', label: 'Низ' },
  { id: 'shoes', label: 'Обувь' },
  { id: 'neck', label: 'Шея' },
  { id: 'eyewear', label: 'Очки' },
  { id: 'headwear', label: 'Головной убор' }
];

/**
 * У акулы (Марина Глубина) слоты шире: платье и причёска выделены отдельно.
 * Порядок частей в ключе: верх, низ, платье, обувь, украшения, очки, убор, причёска.
 */
export const SHARK_LOOK_SLOTS = [
  { id: 'top', label: 'Верх' },
  { id: 'bottom', label: 'Низ' },
  { id: 'dress', label: 'Платье' },
  { id: 'shoes', label: 'Обувь' },
  { id: 'neck', label: 'Украшения' },
  { id: 'eyewear', label: 'Очки' },
  { id: 'headwear', label: 'Головной убор' },
  { id: 'hair', label: 'Причёска' }
];

/** Набор слотов по образу: есть платье или причёска — это образ с расширенным набором. */
export function slotsFor(look) {
  const extended = look && (Object.prototype.hasOwnProperty.call(look, 'dress') || Object.prototype.hasOwnProperty.call(look, 'hair'));
  return extended ? SHARK_LOOK_SLOTS : LOOK_SLOTS;
}

/** У каждого зверя своя папка готовых образов. */
export const LOOK_SETS = {
  fox: { dir: './packs/media/avatars/outfits/fox-items/', prefix: 'fox-' },
  cat: { dir: './packs/media/avatars/outfits/cat-items/', prefix: 'cat-' },
  shark: { dir: './packs/media/avatars/outfits/shark-items/', prefix: 'shark-' },
  rabbit: { dir: './packs/media/avatars/outfits/rabbit-items/', prefix: 'rabbit-' },
  hyena: { dir: './packs/media/avatars/outfits/hyena-items/', prefix: 'hyena-' },
  gorilla: { dir: './packs/media/avatars/outfits/gorilla-items/', prefix: 'gorilla-' },
  eagle: { dir: './packs/media/avatars/outfits/eagle-items/', prefix: 'eagle-' },
  penguin: { dir: './packs/media/avatars/outfits/penguin-items/', prefix: 'penguin-' },
  monkey: { dir: './packs/media/avatars/outfits/monkey-items/', prefix: 'monkey-' },
  goat: { dir: './packs/media/avatars/outfits/goat-items/', prefix: 'goat-' },
  elephant: { dir: './packs/media/avatars/outfits/elephant-items/', prefix: 'elephant-' },
  pig: { dir: './packs/media/avatars/outfits/pig-items/', prefix: 'pig-' }
};
export const LOOK_IMAGE_EXT = '.webp';
/** Безопасный запасной образ, если в папке ничего не нашлось. */
export const LOOK_FALLBACK_KEY = 'hoodie-red__cargo-beige__sneakers-black2__bowtie__round-clear__fedora';

/** Каталог образов конкретного зверя (с откатом на лиса). */
export function lookSetOf(species) {
  return LOOK_SETS[species] || LOOK_SETS.fox;
}

/** Ключ образа = имя файла без префикса и расширения. */
export function lookImageUrl(key, species = 'fox') {
  const set = lookSetOf(species);
  return `${set.dir}${set.prefix}${key}${LOOK_IMAGE_EXT}`;
}

/** 'fox-a__b__c__d__e__f' → { top: 'a', bottom: 'b', ... } */
export function decodeLookKey(key) {
  const parts = String(key || '').split('__');
  const slots = parts.length === SHARK_LOOK_SLOTS.length ? SHARK_LOOK_SLOTS : LOOK_SLOTS;
  if (parts.length !== slots.length) return null;
  const look = {};
  slots.forEach((slot, index) => { look[slot.id] = parts[index]; });
  return look;
}

export function encodeLookKey(look) {
  return slotsFor(look).map((slot) => (look && look[slot.id]) || 'none').join('__');
}

/**
 * В части образов у одинаковых вещей разные хвостики в имени файла
 * (`sneakers-white`, `sneakers-white3`). Для подбора это одна и та же вещь.
 */
export function canonicalItemId(id) {
  return String(id || '').replace(/\d+$/, '');
}

/** Насколько слот влияет на выбор: верх и низ виднее всего. */
const SLOT_WEIGHT = { top: 5, bottom: 4, dress: 5, shoes: 3, neck: 2, eyewear: 2, headwear: 2, hair: 2 };

/** Ищет ближайший готовый образ к желаемой комбинации. */
export function closestLookKey(keys, wanted) {
  const want = wanted || {};
  let best = null;
  let bestScore = -1;
  for (const key of keys) {
    const look = decodeLookKey(key);
    if (!look) continue;
    let score = 0;
    for (const slot of slotsFor(want)) {
      if (want[slot.id] && canonicalItemId(want[slot.id]) === canonicalItemId(look[slot.id])) {
        score += SLOT_WEIGHT[slot.id] || 1;
      }
    }
    if (score > bestScore) { best = key; bestScore = score; }
  }
  return best;
}

/** Точное совпадение (без учёта регистра/порядка пробелов) или null. */
export function exactLookKey(keys, wanted) {
  const key = encodeLookKey(wanted);
  if (keys.includes(key)) return key;
  const want = wanted || {};
  return keys.find((candidate) => {
    const look = decodeLookKey(candidate);
    return look && slotsFor(want).every((slot) => canonicalItemId(want[slot.id] || 'none') === canonicalItemId(look[slot.id]));
  }) || null;
}

/**
 * @param keys       все готовые образы (из index.json)
 * @param wanted     желаемая комбинация слотов
 * @param onlySlotId слот, который игрок только что переключил: его совпадение
 *                   получает большой бонус, чтобы клик всегда был заметен
 * @param skipKey    текущий образ: при равенстве берём другой
 */
export function pickLookKey(keys, wanted, { onlySlotId = null, skipKey = null, keepFrom = null } = {}) {
  if (!Array.isArray(keys) || !keys.length) return LOOK_FALLBACK_KEY;
  const want = wanted || {};
  const exact = exactLookKey(keys, want);
  if (exact && (!onlySlotId || canonicalItemId(want[onlySlotId]) === canonicalItemId(decodeLookKey(exact)?.[onlySlotId])) && exact !== skipKey) {
    return exact;
  }
  const scored = keys
    .filter((key) => key !== skipKey)
    .map((key) => {
      const look = decodeLookKey(key);
      let score = 0;
      for (const slot of slotsFor(want)) {
        if (want[slot.id] && canonicalItemId(want[slot.id]) === canonicalItemId(look?.[slot.id])) {
          score += SLOT_WEIGHT[slot.id] || 1;
        }
      }
      if (onlySlotId && look && canonicalItemId(want[onlySlotId]) === canonicalItemId(look[onlySlotId])) score += 14;
      // Держимся за текущую картинку: переключили очки — не должно заодно
      // поменяться худи, штаны и обувь.
      if (keepFrom && look) {
        for (const slot of slotsFor(want)) {
          if (slot.id === onlySlotId) continue;
          if (keepFrom[slot.id] && canonicalItemId(keepFrom[slot.id]) === canonicalItemId(look[slot.id])) score += 1;
        }
      }
      return { key, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0]?.key || exact || LOOK_FALLBACK_KEY;
}

/**
 * Что можно выбрать в каждом слоте — собирается из самих картинок, поэтому
 * конструктор никогда не предложит предмет, которого нет в образах.
 */
export function buildLookCatalog(keys) {
  const catalog = Object.fromEntries(LOOK_SLOTS.map((slot) => [slot.id, new Set()]));
  for (const key of keys) {
    const look = decodeLookKey(key);
    if (!look) continue;
    for (const slot of LOOK_SLOTS) {
      if (look[slot.id] && look[slot.id] !== 'none') catalog[slot.id].add(look[slot.id]);
    }
  }
  return Object.fromEntries(Object.entries(catalog).map(([id, set]) => [id, [...set].sort()]));
}

/** Цвет «нет предмета» в каталоге остаётся как отдельный вариант выбора. */
export const NOTHING = 'none';
