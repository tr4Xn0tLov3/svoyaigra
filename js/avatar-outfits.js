/**
 * Конструктор внешности аватаров: одежда, обувь и аксессуары.
 *
 * Хранится рядом с профилем персонажа (`characterProfiles[avatar].look`) и
 * уезжает в комнату вместе с ним, поэтому все игроки видят одну и ту же
 * фигуру в полный рост. Пустая строка / null = «ничего не надето».
 */

export const OUTFIT_SLOTS = [
  { id: 'top', label: 'Верх', icon: '👕' },
  { id: 'bottom', label: 'Низ', icon: '👖' },
  { id: 'shoes', label: 'Обувь', icon: '👟' },
  { id: 'glasses', label: 'Очки', icon: '🕶️' },
  { id: 'hat', label: 'Головное', icon: '🧢' },
  { id: 'chain', label: 'Цепь', icon: '📿' }
];

/**
 * color/shape — из них конструктор собирает 3D-деталь (см. js/avatars3d.js),
 * так что одежда рисуется объёмно и под любым углом поворота фигуры.
 */
export const OUTFIT_ITEMS = {
  top: [
    { id: 'tee-white', color: '#f6f4ee', shape: 'tee', label: 'Белая майка' },
    { id: 'tee-black', color: '#33333d', shape: 'tee', label: 'Чёрная майка' },
    { id: 'hoodie-red', color: '#c43e48', shape: 'hoodie', label: 'Худи' },
    { id: 'hoodie-green', color: '#408a60', shape: 'hoodie', label: 'Худи зелёное' },
    { id: 'jacket-denim', color: '#4a6c9e', shape: 'jacket', label: 'Джинсовка' },
    { id: 'jacket-bomber', color: '#d49e3e', shape: 'jacket', label: 'Бомбер' },
    { id: 'suit-jacket', color: '#2c2e3e', shape: 'jacket', label: 'Пиджак' },
    { id: 'shirt-checked', color: '#e2e8f0', shape: 'shirt', label: 'Рубашка в клетку' },
    { id: 'polo-accent', color: '#3cbeaa', shape: 'tee', label: 'Поло в цвет' },
    { id: 'sweater-striped', color: '#eee8dc', shape: 'sweater', label: 'Полосатый свитер' }
  ],
  bottom: [
    { id: 'jeans-blue', color: '#406098', shape: 'trousers', label: 'Джинсы' },
    { id: 'jeans-black', color: '#2c2e36', shape: 'trousers', label: 'Чёрные джинсы' },
    { id: 'shorts-khaki', color: '#c4b084', shape: 'shorts', label: 'Шорты' },
    { id: 'joggers-grey', color: '#848a94', shape: 'trousers', label: 'Джоггеры' },
    { id: 'suit-trousers', color: '#2c2e3e', shape: 'trousers', label: 'Брюки' },
    { id: 'cargo-green', color: '#607656', shape: 'trousers', label: 'Карго' },
    { id: 'skirt-pleated', color: '#b04268', shape: 'skirt', label: 'Юбка' },
    { id: 'overalls', color: '#52688a', shape: 'overalls', label: 'Комбинезон' },
    { id: 'tracksuit-accent', color: '#28a08c', shape: 'trousers', label: 'Спортивные в цвет' }
  ],
  shoes: [
    { id: 'sneakers-white', color: '#faf8f4', shape: 'shoe', label: 'Кеды' },
    { id: 'sneakers-red', color: '#c63a3e', shape: 'shoe', label: 'Красные кеды' },
    { id: 'boots-black', color: '#26262c', shape: 'boot', label: 'Ботинки' },
    { id: 'boots-timber', color: '#b0844a', shape: 'boot', label: 'Тимберы' },
    { id: 'loafers', color: '#46342c', shape: 'shoe', label: 'Лоферы' },
    { id: 'sandals', color: '#96745f', shape: 'sandal', label: 'Сандалии' },
    { id: 'skates', color: '#606c8c', shape: 'skate', label: 'Ролики' },
    { id: 'slippers', color: '#d6b284', shape: 'slipper', label: 'Тапки' }
  ],
  glasses: [
    { id: 'sunglasses-black', color: '#1e2028', shape: 'glasses', label: 'Тёмные очки' },
    { id: 'sunglasses-heart', color: '#d63e5c', shape: 'glasses', label: 'Очки-сердечки' },
    { id: 'aviators', color: '#967a3c', shape: 'glasses', label: 'Авиаторы' },
    { id: 'round-gold', color: '#d6b24e', shape: 'glasses', label: 'Круглые в золоте' },
    { id: 'cyber-visor', color: '#40dcdc', shape: 'visor', label: 'Кибер-визор' },
    { id: 'monocle', color: '#d6b24e', shape: 'monocle', label: 'Монокль' },
    { id: 'ski-goggles', color: '#ec7a3e', shape: 'goggles', label: 'Лыжные очки' },
    { id: 'shot-glasses', color: '#b0844a', shape: 'glasses', label: 'Пивные очки' }
  ],
  hat: [
    { id: 'cap-red', color: '#c63a3e', shape: 'cap', label: 'Кепка' },
    { id: 'cap-black', color: '#26262e', shape: 'cap', label: 'Чёрная кепка' },
    { id: 'beanie', color: '#5676ac', shape: 'beanie', label: 'Шапка' },
    { id: 'bucket', color: '#c4b084', shape: 'bucket', label: 'Панама' },
    { id: 'top-hat', color: '#202028', shape: 'tophat', label: 'Цилиндр' },
    { id: 'cowboy', color: '#967048', shape: 'cowboy', label: 'Ковбойская шляпа' },
    { id: 'crown', color: '#ecc44c', shape: 'crown', label: 'Корона' },
    { id: 'headphones', color: '#40404e', shape: 'headphones', label: 'Наушники' }
  ],
  chain: [
    { id: 'chain-gold', color: '#ecc44c', shape: 'chain', label: 'Золотая цепь' },
    { id: 'chain-silver', color: '#d2d8e2', shape: 'chain', label: 'Серебряная цепь' },
    { id: 'chain-thick', color: '#ecc44c', shape: 'chain', label: 'Толстая цепь' },
    { id: 'pendant-star', color: '#ecc44c', shape: 'pendant', label: 'Кулон-звезда' },
    { id: 'pendant-skull', color: '#e2e2e8', shape: 'pendant', label: 'Кулон-череп' },
    { id: 'medal', color: '#ecc44c', shape: 'medal', label: 'Медаль' },
    { id: 'scarf', color: '#ba4c5c', shape: 'scarf', label: 'Шарф' },
    { id: 'bowtie', color: '#30303a', shape: 'bowtie', label: 'Бабочка' }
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
export function normalizeLook(raw) {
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
