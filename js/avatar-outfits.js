/**
 * Конструктор внешности аватаров: одежда, обувь и аксессуары.
 *
 * Хранится рядом с профилем персонажа (`characterProfiles[avatar].look`) и
 * уезжает в комнату вместе с ним, поэтому все игроки видят одну и ту же
 * фигуру в полный рост. Пустая строка / null = «ничего не надето».
 *
 * Важно: этот файл — единственный источник правды о том, что можно надеть.
 * Списки предметов совпадают с реально сгенерированными образами лиса
 * (см. js/avatar-looks.js и packs/media/avatars/outfits/fox-items/), поэтому
 * конструктор не может предложить вещь, которой нет на картинке.
 */

export const OUTFIT_SLOTS = [
  { id: 'top', label: 'Верх', icon: '👕' },
  { id: 'bottom', label: 'Низ', icon: '👖' },
  { id: 'shoes', label: 'Обувь', icon: '👟' },
  { id: 'neck', label: 'Шея', icon: '📿' },
  { id: 'eyewear', label: 'Очки', icon: '🕶️' },
  { id: 'headwear', label: 'Головное', icon: '🧢' }
];

/**
 * color/shape — из них конструктор собирает 3D-деталь (см. js/avatars3d.js)
 * для зверей без готовых образов, так что одежда рисуется объёмно и под любым
 * углом поворота фигуры. Для лиса используется готовый образ целиком.
 */
export const OUTFIT_ITEMS = {
  top: [
    { id: 'hoodie-red', color: '#c43e48', shape: 'hoodie', label: 'Красное худи' },
    { id: 'jacket-leather', color: '#26262c', shape: 'jacket', label: 'Косуха' },
    { id: 'jacket-denim', color: '#4a6c9e', shape: 'jacket', label: 'Джинсовка' },
    { id: 'jacket-tweed', color: '#8d7350', shape: 'jacket', label: 'Твидовый пиджак' },
    { id: 'coat-camel', color: '#c8a878', shape: 'coat', label: 'Пальто' },
    { id: 'jacket-bomber', color: '#2c2c34', shape: 'jacket', label: 'Бомбер' },
    { id: 'puffer-black', color: '#1e1e26', shape: 'puffer', label: 'Пуховик' },
    { id: 'vest-denim', color: '#54749e', shape: 'vest', label: 'Джинсовая жилетка' },
    { id: 'coat-trench', color: '#cbbd9a', shape: 'coat', label: 'Тренч' },
    { id: 'sweater-knit', color: '#e6ddc6', shape: 'sweater', label: 'Вязаный свитер' },
    { id: 'jacket-checked', color: '#9c3b3b', shape: 'shirt', label: 'Клетчатая рубашка' },
    { id: 'track-retro', color: '#2aa79b', shape: 'jacket', label: 'Олимпийка' },
    { id: 'tee-white', color: '#f6f4ee', shape: 'tee', label: 'Белая футболка' },
    { id: 'tee-black', color: '#33333d', shape: 'tee', label: 'Чёрная футболка' }
  ],
  bottom: [
    { id: 'jeans-blue', color: '#406098', shape: 'trousers', label: 'Синие джинсы' },
    { id: 'jeans-black', color: '#2c2e36', shape: 'trousers', label: 'Чёрные джинсы' },
    { id: 'cargo-black', color: '#31313a', shape: 'trousers', label: 'Карго чёрные' },
    { id: 'cargo-beige', color: '#c2b394', shape: 'trousers', label: 'Карго бежевые' },
    { id: 'cargo-shorts', color: '#3a3a42', shape: 'shorts', label: 'Карго-шорты' },
    { id: 'camo', color: '#5a6340', shape: 'trousers', label: 'Камуфляж' },
    { id: 'chinos-khaki', color: '#c4b084', shape: 'trousers', label: 'Чиносы' },
    { id: 'joggers-grey', color: '#848a94', shape: 'trousers', label: 'Джоггеры' },
    { id: 'leather-black', color: '#22222a', shape: 'trousers', label: 'Кожаные брюки' },
    { id: 'track-burgundy', color: '#76303c', shape: 'trousers', label: 'Треки бордо' },
    { id: 'shorts-olive', color: '#6d7345', shape: 'shorts', label: 'Шорты олива' },
    { id: 'shorts-beige', color: '#cdbb9b', shape: 'shorts', label: 'Шорты бежевые' },
    { id: 'shorts-bermuda', color: '#b9a97f', shape: 'shorts', label: 'Бермуды' }
  ],
  shoes: [
    { id: 'sneakers-white', color: '#faf8f4', shape: 'shoe', label: 'Белые кроссы' },
    { id: 'sneakers-white3', color: '#f2efe8', shape: 'shoe', label: 'Белые кроссы (низкие)' },
    { id: 'sneakers-red', color: '#c63a3e', shape: 'shoe', label: 'Красные кроссы' },
    { id: 'sneakers-red3', color: '#d43a3e', shape: 'shoe', label: 'Красные кроссы (ретро)' },
    { id: 'sneakers-suede', color: '#b0844a', shape: 'shoe', label: 'Замшевые кроссы' },
    { id: 'sneakers-hightop', color: '#2a2a32', shape: 'shoe', label: 'Высокие кроссы' },
    { id: 'sneakers-suede2', color: '#bd8f52', shape: 'shoe', label: 'Замшевые кроссы (хай)' },
    { id: 'sneakers-black', color: '#26262c', shape: 'shoe', label: 'Чёрные кроссы' },
    { id: 'sneakers-gold', color: '#d9b23c', shape: 'shoe', label: 'Кроссы золотые' },
    { id: 'shoes-gold', color: '#d6ac3e', shape: 'shoe', label: 'Золотые кроссы' },
    { id: 'boots-chelsea', color: '#3a2a22', shape: 'boot', label: 'Челси' },
    { id: 'boots-timber', color: '#b0844a', shape: 'boot', label: 'Тимберленды' },
    { id: 'boots-combat', color: '#22222a', shape: 'boot', label: 'Ботинки военные' },
    { id: 'boots-snow', color: '#c8a878', shape: 'boot', label: 'Зимние ботинки' },
    { id: 'loafers-brown', color: '#46342c', shape: 'shoe', label: 'Лоферы' },
    { id: 'crocs', color: '#8fd14a', shape: 'slipper', label: 'Кроксы' },
    { id: 'boots-rain', color: '#2f6b45', shape: 'boot', label: 'Дождевики' },
    { id: 'sandals', color: '#8a5a34', shape: 'sandal', label: 'Сандалии' },
    { id: 'slipons', color: '#e6dcc6', shape: 'shoe', label: 'Слипоны' }
  ],
  neck: [
    { id: 'chain-gold', color: '#ecc44c', shape: 'chain', label: 'Золотая цепь' },
    { id: 'silver', color: '#d2d8e2', shape: 'chain', label: 'Серебряная цепь' },
    { id: 'medallion', color: '#ecc44c', shape: 'medal', label: 'Медальон' },
    { id: 'bowtie', color: '#30303a', shape: 'bowtie', label: 'Бабочка' },
    { id: 'bowtie2', color: '#3a3a46', shape: 'bowtie', label: 'Бабочка (широкая)' },
    { id: 'scarf', color: '#d9c8a8', shape: 'scarf', label: 'Шарф' },
    { id: 'bandana', color: '#c0392b', shape: 'bandana', label: 'Бандана' },
    { id: 'headphones', color: '#40404e', shape: 'headphones', label: 'Наушники' },
    { id: 'pendant-fang', color: '#e8dcc0', shape: 'pendant', label: 'Кулон-клык' }
  ],
  eyewear: [
    { id: 'aviators', color: '#967a3c', shape: 'glasses', label: 'Авиаторы' },
    { id: 'aviators-white', color: '#f2f2f2', shape: 'glasses', label: 'Авиаторы в белой оправе' },
    { id: 'aviators-square', color: '#1e1e24', shape: 'glasses', label: 'Квадратные авиаторы' },
    { id: 'glasses-cateye', color: '#20202a', shape: 'glasses', label: 'Кошачий глаз' },
    { id: 'sport', color: '#2f8fd6', shape: 'visor', label: 'Спортивный визор' },
    { id: 'round-clear', color: '#6b4a32', shape: 'glasses', label: 'Круглые прозрачные' },
    { id: 'white-frame', color: '#f2f2f2', shape: 'glasses', label: 'Белая оправа' }
  ],
  headwear: [
    { id: 'cap-front', color: '#22222a', shape: 'cap', label: 'Кепка вперёд' },
    { id: 'cap-back', color: '#2b3a5a', shape: 'cap', label: 'Кепка назад' },
    { id: 'beanie', color: '#565e6a', shape: 'beanie', label: 'Бини' },
    { id: 'fedora', color: '#4a3626', shape: 'cowboy', label: 'Федора' },
    { id: 'bucket', color: '#cbb695', shape: 'bucket', label: 'Панама' },
    { id: 'hat-wide', color: '#7a6142', shape: 'cowboy', label: 'Широкополая шляпа' },
    { id: 'cap-camp', color: '#5b5f66', shape: 'cap', label: 'Пятипанелька' },
    { id: 'cap-trucker', color: '#2c3e63', shape: 'cap', label: 'Кепка-тракер' }
  ]
};

/** Пустой образ: ничего не надето — аватар остаётся «как есть». */
export function emptyLook() {
  return Object.fromEntries(OUTFIT_SLOTS.map((slot) => [slot.id, null]));
}

/** Индекс варианта в спрайт-листе или -1, если предмет не выбран. */
export function outfitIndex(slotId, itemId) {
  const list = OUTFIT_ITEMS[slotId] || [];
  return list.findIndex((item) => item.id === itemId);
}

export function outfitItem(slotId, itemId) {
  return (OUTFIT_ITEMS[slotId] || []).find((item) => item.id === itemId) || null;
}

/**
 * Приводит произвольный объект к валидному образу: неизвестные слоты и
 * предметы выкидываются, так что чужой (или устаревший) профиль не ломает
 * отрисовку.
 */
/** Слоты образа акулы: платье и причёска отдельно от остального. */
const EXTENDED_LOOK_IDS = ['top', 'bottom', 'dress', 'shoes', 'neck', 'eyewear', 'headwear', 'hair'];

export function normalizeLook(raw) {
  if (raw && typeof raw === 'object' && (Object.prototype.hasOwnProperty.call(raw, 'dress') || Object.prototype.hasOwnProperty.call(raw, 'hair'))) {
    // Образы с расширенным набором слотов берутся из каталога картинок,
    // поэтому значения не сверяются с OUTFIT_ITEMS (там только вещи лисы и кота).
    const extended = Object.fromEntries(EXTENDED_LOOK_IDS.map((id) => [id, null]));
    for (const id of EXTENDED_LOOK_IDS) {
      const value = raw[id];
      if (typeof value === 'string' && value !== 'none' && /^[a-z0-9][a-z0-9+-]{0,80}$/i.test(value)) extended[id] = value;
    }
    return extended;
  }
  const look = emptyLook();
  if (!raw || typeof raw !== 'object') return look;
  for (const slot of OUTFIT_SLOTS) {
    const value = raw[slot.id];
    if (typeof value === 'string' && outfitIndex(slot.id, value) >= 0) look[slot.id] = value;
  }
  return look;
}

/** Что надето — короткой строкой для заголовков и подсказок. */
export function describeLook(look) {
  return OUTFIT_SLOTS
    .map((slot) => outfitItem(slot.id, look?.[slot.id])?.label)
    .filter(Boolean)
    .join(' · ');
}
