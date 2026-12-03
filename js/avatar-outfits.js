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
    { id: 'tee-black', color: '#33333d', shape: 'tee', label: 'Чёрная футболка' },
    { id: 'hoodie-black', color: '#26262c', shape: 'hoodie', label: 'Чёрное худи' },
    { id: 'hoodie-black-zip', color: '#1f1f25', shape: 'hoodie', label: 'Худи на молнии' },
    { id: 'hoodie-cream', color: '#efe6d2', shape: 'hoodie', label: 'Кремовое худи' },
    { id: 'hoodie-mint', color: '#b8e2cf', shape: 'hoodie', label: 'Мятное худи' },
    { id: 'hoodie-mustard', color: '#d6a63a', shape: 'hoodie', label: 'Горчичное худи' },
    { id: 'hoodie-navy', color: '#2a3550', shape: 'hoodie', label: 'Тёмно-синее худи' },
    { id: 'hoodie-pink', color: '#e8a6b5', shape: 'hoodie', label: 'Розовое худи' },
    { id: 'hoodie-purple', color: '#7d5aa6', shape: 'hoodie', label: 'Фиолетовое худи' },
    { id: 'hoodie-sand', color: '#cdb896', shape: 'hoodie', label: 'Песочное худи' },
    { id: 'jacket-cargo-olive', color: '#6b7046', shape: 'jacket', label: 'Карго-куртка олива' },
    { id: 'jacket-corduroy', color: '#7a5a3a', shape: 'jacket', label: 'Вельветовая куртка' },
    { id: 'jacket-denim-cream', color: '#e9dfc8', shape: 'jacket', label: 'Кремовая джинсовка' },
    { id: 'jacket-denim-navy', color: '#2d4468', shape: 'shirt', label: 'Тёмно-синяя джинсовая рубашка' },
    { id: 'jacket-denim-teal', color: '#2e7c80', shape: 'jacket', label: 'Бирюзовая джинсовка' },
    { id: 'jacket-leather-brown', color: '#7b4a2a', shape: 'jacket', label: 'Коричневая кожанка' },
    { id: 'jacket-rust', color: '#a4532e', shape: 'shirt', label: 'Рыжая рубашка-куртка' },
    { id: 'jacket-snow-white', color: '#f2f2f0', shape: 'jacket', label: 'Белая горнолыжная куртка' },
    { id: 'jacket-snow-yellow', color: '#e8c229', shape: 'jacket', label: 'Жёлтая горнолыжная куртка' },
    { id: 'polo-pink', color: '#e7a2b4', shape: 'tee', label: 'Розовое поло' },
    { id: 'puffer-red', color: '#c0392b', shape: 'puffer', label: 'Красный пуховик' },
    { id: 'shacket-green-plaid', color: '#4a6b47', shape: 'shirt', label: 'Зелёная клетчатая рубашка' },
    { id: 'shirt-western', color: '#7a5232', shape: 'shirt', label: 'Западная рубашка' },
    { id: 'sweatshirt-grey', color: '#9da0a6', shape: 'sweater', label: 'Серый свитшот' },
    { id: 'tee-burgundy', color: '#6b2b35', shape: 'tee', label: 'Бордовая футболка' },
    { id: 'tee-green', color: '#3f6b3f', shape: 'tee', label: 'Зелёная футболка' },
    { id: 'tee-grey', color: '#9a9ca3', shape: 'tee', label: 'Серая футболка' },
    { id: 'tee-lightblue', color: '#a9c8e6', shape: 'tee', label: 'Голубая футболка' },
    { id: 'tee-navy', color: '#2b3a5c', shape: 'tee', label: 'Синяя футболка' },
    { id: 'tee-stripe', color: '#f2f2f0', shape: 'tee', label: 'Футболка в полоску' },
    { id: 'tee-white-graphic', color: '#f4f3ef', shape: 'tee', label: 'Белая футболка с графикой' },
    { id: 'tee-white-mountain', color: '#efeee9', shape: 'tee', label: 'Белая футболка с горами' },
    { id: 'tee-white-print', color: '#f4f3ef', shape: 'tee', label: 'Белая футболка с принтом' },
    { id: 'tracksuit-navy', color: '#1f2f4d', shape: 'jacket', label: 'Тёмно-синий спортивный костюм' },
    { id: 'vest-puffer-navy', color: '#2a3a5c', shape: 'vest', label: 'Тёмно-синяя пуховая жилетка' },
    { id: 'windbreaker-navy', color: '#24344f', shape: 'jacket', label: 'Синяя ветровка' },
    { id: 'windbreaker-red', color: '#b8322f', shape: 'jacket', label: 'Красная ветровка' },
    { id: 'blazer-grey', color: '#7d7f86', shape: 'jacket', label: 'Серый пиджак' },
    { id: 'bomber-black-orange', color: '#1e1e24', shape: 'jacket', label: 'Чёрный бомбер с оранжевой подкладкой' },
    { id: 'coat-cream', color: '#e6dcc4', shape: 'coat', label: 'Кремовое пальто' },
    { id: 'coat-navy', color: '#2a3550', shape: 'coat', label: 'Синее шерстяное пальто' },
    { id: 'hoodie-black-print', color: '#26262c', shape: 'hoodie', label: 'Чёрное худи с принтом' },
    { id: 'hoodie-burgundy', color: '#6e2a36', shape: 'hoodie', label: 'Бордовое худи' },
    { id: 'hoodie-charcoal-zip', color: '#3c3f45', shape: 'hoodie', label: 'Угольное худи на молнии' },
    { id: 'hoodie-grey-zip', color: '#8d9096', shape: 'hoodie', label: 'Серое худи на молнии' },
    { id: 'hoodie-olive', color: '#6b6d3e', shape: 'hoodie', label: 'Оливковое худи' },
    { id: 'hoodie-peach', color: '#f0b49a', shape: 'hoodie', label: 'Персиковое худи' },
    { id: 'hoodie-rust', color: '#a4532e', shape: 'hoodie', label: 'Рыжее худи' },
    { id: 'hoodie-white-print', color: '#f2f1ec', shape: 'hoodie', label: 'Белое худи с принтом' },
    { id: 'jacket-bomber-navy', color: '#2a3550', shape: 'jacket', label: 'Тёмно-синий бомбер' },
    { id: 'jacket-denim-patches', color: '#4a6a94', shape: 'jacket', label: 'Джинсовка с нашивками' },
    { id: 'jacket-leather-black', color: '#1e1e24', shape: 'jacket', label: 'Чёрная кожанка' },
    { id: 'jacket-suede-brown', color: '#8a5a34', shape: 'jacket', label: 'Коричневая замшевая куртка' },
    { id: 'puffer-white', color: '#efeee9', shape: 'puffer', label: 'Белый пуховик' },
    { id: 'quilted-burgundy', color: '#6b2b35', shape: 'jacket', label: 'Бордовая стёганая куртка' },
    { id: 'shirt-denim-light', color: '#9bb9d4', shape: 'shirt', label: 'Светло-джинсовая рубашка' },
    { id: 'shirt-jacket-sand', color: '#cdb896', shape: 'shirt', label: 'Песочная рубашка-куртка' },
    { id: 'shirt-white', color: '#f4f3ef', shape: 'shirt', label: 'Белая рубашка' },
    { id: 'tee-black-graphic', color: '#222228', shape: 'tee', label: 'Чёрная футболка с графикой' },
    { id: 'tee-black-print', color: '#222228', shape: 'tee', label: 'Чёрная футболка с принтом' },
    { id: 'tee-cream-print', color: '#efe6d2', shape: 'tee', label: 'Кремовая футболка с принтом' },
    { id: 'tee-lilac-print', color: '#c9a6dc', shape: 'tee', label: 'Сиреневая футболка с принтом' },
    { id: 'tee-mint', color: '#b8e2cf', shape: 'tee', label: 'Мятная футболка' },
    { id: 'tee-mint-print', color: '#b8e2cf', shape: 'tee', label: 'Мятная футболка с принтом' },
    { id: 'vest-puffer-black', color: '#1e1e24', shape: 'vest', label: 'Чёрная пуховая жилетка' },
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
    { id: 'shorts-bermuda', color: '#b9a97f', shape: 'shorts', label: 'Бермуды' },
    { id: 'bridge-beige', color: '#d6c6a3', shape: 'trousers', label: 'Бриджи бежевые' },
    { id: 'cargo-grey', color: '#7c808a', shape: 'trousers', label: 'Карго серые' },
    { id: 'cargo-joggers-black', color: '#26262c', shape: 'trousers', label: 'Карго-джоггеры чёрные' },
    { id: 'cargo-khaki', color: '#b8a679', shape: 'trousers', label: 'Карго хаки' },
    { id: 'cargo-olive', color: '#5c6340', shape: 'trousers', label: 'Карго олива' },
    { id: 'cargo-shorts-beige', color: '#c9b48a', shape: 'shorts', label: 'Карго-шорты бежевые' },
    { id: 'cargo-shorts-black', color: '#2a2a30', shape: 'shorts', label: 'Карго-шорты чёрные' },
    { id: 'cargo-shorts-cream', color: '#e0d2b0', shape: 'shorts', label: 'Карго-шорты кремовые' },
    { id: 'cargo-shorts-grey', color: '#7b7f88', shape: 'shorts', label: 'Карго-шорты серые' },
    { id: 'cargo-shorts-khaki', color: '#b8a679', shape: 'shorts', label: 'Карго-шорты хаки' },
    { id: 'cargo-shorts-navy', color: '#2c3a5a', shape: 'shorts', label: 'Карго-шорты тёмно-синие' },
    { id: 'cargo-shorts-olive', color: '#6d7345', shape: 'shorts', label: 'Карго-шорты олива' },
    { id: 'jeans-grey', color: '#7d818a', shape: 'trousers', label: 'Серые джинсы' },
    { id: 'jeans-khaki', color: '#b8a679', shape: 'trousers', label: 'Хаки-джинсы' },
    { id: 'joggers-black', color: '#2a2a30', shape: 'trousers', label: 'Джоггеры чёрные' },
    { id: 'shorts-denim', color: '#5d7aa0', shape: 'shorts', label: 'Джинсовые шорты' },
    { id: 'ski-pants-black', color: '#222228', shape: 'trousers', label: 'Горнолыжные штаны чёрные' },
    { id: 'ski-pants-grey', color: '#7d8089', shape: 'trousers', label: 'Горнолыжные штаны серые' },
    { id: 'trousers-beige', color: '#d8c9a6', shape: 'trousers', label: 'Брюки бежевые' },
    { id: 'trousers-black', color: '#1f1f25', shape: 'trousers', label: 'Брюки чёрные' },
    { id: 'cargo-joggers-navy', color: '#2c3a5a', shape: 'trousers', label: 'Карго-джоггеры тёмно-синие' },
    { id: 'chinos-olive', color: '#5c6340', shape: 'trousers', label: 'Оливковые чиносы' },
    { id: 'corduroy-brown', color: '#7a5a3a', shape: 'trousers', label: 'Вельветовые брюки коричневые' },
    { id: 'jeans-beige', color: '#cdb896', shape: 'trousers', label: 'Бежевые джинсы' },
    { id: 'shorts-grey', color: '#7b7f88', shape: 'shorts', label: 'Серые шорты' },
    { id: 'track-navy', color: '#1f2f4d', shape: 'trousers', label: 'Тёмно-синие спортивные штаны' },
    { id: 'trousers-grey', color: '#7d818a', shape: 'trousers', label: 'Серые широкие брюки' },
    { id: 'trousers-white', color: '#efeee9', shape: 'trousers', label: 'Белые широкие брюки' },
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
    { id: 'slipons', color: '#e6dcc6', shape: 'shoe', label: 'Слипоны' },
    { id: 'boots-camel', color: '#b07a4a', shape: 'boot', label: 'Замшевые ботинки' },
    { id: 'boots-cowboy', color: '#7a4a26', shape: 'boot', label: 'Ковбойские сапоги' },
    { id: 'boots-desert', color: '#a88a5a', shape: 'boot', label: 'Замшевые дезерты' },
    { id: 'boots-hiking', color: '#5a4030', shape: 'boot', label: 'Походные ботинки' },
    { id: 'boots-platform-black', color: '#1e1e24', shape: 'boot', label: 'Чёрные платформы' },
    { id: 'boots-suede-olive', color: '#6b6a40', shape: 'boot', label: 'Замшевые ботинки олива' },
    { id: 'loafers-black', color: '#1e1e24', shape: 'shoe', label: 'Чёрные лоферы' },
    { id: 'sneakers-grey', color: '#9a9ca3', shape: 'shoe', label: 'Серые скейт-кроссовки' },
    { id: 'sneakers-navy', color: '#2a3550', shape: 'shoe', label: 'Тёмно-синие high-top' },
    { id: 'boots-ankle-cream', color: '#e6dcc4', shape: 'boot', label: 'Кремовые ботинки' },
    { id: 'boots-ankle-white', color: '#efeee9', shape: 'boot', label: 'Белые ботинки' },
    { id: 'boots-chelsea-black', color: '#1e1e24', shape: 'boot', label: 'Чёрные челси' },
    { id: 'boots-chelsea-grey', color: '#7d7f86', shape: 'boot', label: 'Серые челси' },
    { id: 'boots-cowboy-black', color: '#1e1e24', shape: 'boot', label: 'Чёрные ковбойские сапоги' },
    { id: 'loafers-cream', color: '#e6dcc4', shape: 'shoe', label: 'Кремовые лоферы' },
    { id: 'sandals-black', color: '#2a2a30', shape: 'sandal', label: 'Чёрные сандалии' },
    { id: 'sandals-olive', color: '#5c6340', shape: 'sandal', label: 'Оливковые сандалии' },
    { id: 'slipons-black', color: '#1e1e24', shape: 'shoe', label: 'Чёрные слипоны' },
    { id: 'slipons-grey', color: '#7d7f86', shape: 'shoe', label: 'Серые слипоны' },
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
    { id: 'pendant-fang', color: '#e8dcc0', shape: 'pendant', label: 'Кулон-клык' },
    { id: 'bead-black', color: '#1e1e24', shape: 'chain', label: 'Чёрные бусы' },
    { id: 'bead-red', color: '#c0392b', shape: 'chain', label: 'Красные бусы' },
  ],
  eyewear: [
    { id: 'aviators', color: '#967a3c', shape: 'glasses', label: 'Авиаторы' },
    { id: 'aviators-white', color: '#f2f2f2', shape: 'glasses', label: 'Авиаторы в белой оправе' },
    { id: 'aviators-square', color: '#1e1e24', shape: 'glasses', label: 'Квадратные авиаторы' },
    { id: 'glasses-cateye', color: '#20202a', shape: 'glasses', label: 'Кошачий глаз' },
    { id: 'sport', color: '#2f8fd6', shape: 'visor', label: 'Спортивный визор' },
    { id: 'round-clear', color: '#6b4a32', shape: 'glasses', label: 'Круглые прозрачные' },
    { id: 'white-frame', color: '#f2f2f2', shape: 'glasses', label: 'Белая оправа' },
    { id: 'aviators-green', color: '#3f7a4a', shape: 'glasses', label: 'Авиаторы с зелёным зеркалом' },
    { id: 'aviators-silver', color: '#c8ccd4', shape: 'glasses', label: 'Серебряные авиаторы' },
    { id: 'aviators-yellow', color: '#e0c040', shape: 'glasses', label: 'Авиаторы жёлтые' },
    { id: 'round-brown', color: '#7a5a3a', shape: 'glasses', label: 'Круглые в коричневой оправе' },
    { id: 'round-gold', color: '#d4a64a', shape: 'glasses', label: 'Круглые золотые' },
    { id: 'round-grey', color: '#7d7f86', shape: 'glasses', label: 'Круглые серые' },
    { id: 'round-pink', color: '#e6a0b8', shape: 'glasses', label: 'Круглые розовые' },
    { id: 'round-silver', color: '#c8ccd4', shape: 'glasses', label: 'Круглые серебряные' },
    { id: 'round-yellow', color: '#e0c040', shape: 'glasses', label: 'Круглые жёлтые' },
    { id: 'ski-blue', color: '#2a7ad0', shape: 'visor', label: 'Лыжная маска синяя' },
    { id: 'ski-green', color: '#3a9a50', shape: 'visor', label: 'Лыжная маска зелёная' },
    { id: 'ski-orange', color: '#e0802a', shape: 'visor', label: 'Лыжная маска оранжевая' },
    { id: 'ski-pink', color: '#d060a0', shape: 'visor', label: 'Лыжная маска розовая' },
    { id: 'ski-silver', color: '#aeb4bc', shape: 'visor', label: 'Лыжная маска серебряная' },
    { id: 'ski-yellow', color: '#e8c229', shape: 'visor', label: 'Лыжная маска жёлтая' },
    { id: 'sport-white', color: '#f2f2f0', shape: 'visor', label: 'Белый спортивный визор' },
    { id: 'square-black', color: '#1e1e24', shape: 'glasses', label: 'Квадратные чёрные' },
    { id: 'square-blue-mirror', color: '#3a6fb0', shape: 'glasses', label: 'Квадратные с синим зеркалом' },
    { id: 'square-brown', color: '#6b4a32', shape: 'glasses', label: 'Квадратные коричневые' },
    { id: 'square-clear', color: '#d8d8d8', shape: 'glasses', label: 'Квадратные прозрачные' },
    { id: 'square-cream', color: '#efe6d2', shape: 'glasses', label: 'Квадратные кремовые' },
    { id: 'square-pink', color: '#e6a0b8', shape: 'glasses', label: 'Квадратные розовые' },
    { id: 'square-yellow', color: '#e0c040', shape: 'glasses', label: 'Квадратные жёлтые' },
    { id: 'aviators-brown', color: '#6b4a32', shape: 'glasses', label: 'Авиаторы коричневые' },
    { id: 'aviators-gold', color: '#d4a64a', shape: 'glasses', label: 'Авиаторы золотые' },
    { id: 'round-black', color: '#1e1e24', shape: 'glasses', label: 'Круглые чёрные' },
    { id: 'ski-red', color: '#c0392b', shape: 'visor', label: 'Лыжная маска красная' },
    { id: 'ski-white', color: '#f2f2f0', shape: 'visor', label: 'Лыжная маска белая' },
    { id: 'square-silver', color: '#c8ccd4', shape: 'glasses', label: 'Квадратные серебряные' },
  ],
  headwear: [
    { id: 'cap-front', color: '#22222a', shape: 'cap', label: 'Кепка вперёд' },
    { id: 'cap-back', color: '#2b3a5a', shape: 'cap', label: 'Кепка назад' },
    { id: 'beanie', color: '#565e6a', shape: 'beanie', label: 'Бини' },
    { id: 'fedora', color: '#4a3626', shape: 'cowboy', label: 'Федора' },
    { id: 'bucket', color: '#cbb695', shape: 'bucket', label: 'Панама' },
    { id: 'hat-wide', color: '#7a6142', shape: 'cowboy', label: 'Широкополая шляпа' },
    { id: 'cap-camp', color: '#5b5f66', shape: 'cap', label: 'Пятипанелька' },
    { id: 'cap-trucker', color: '#2c3e63', shape: 'cap', label: 'Кепка-тракер' },
    { id: 'hat-straw', color: '#d8c48a', shape: 'cowboy', label: 'Соломенная шляпа' },
    { id: 'beanie-black', color: '#1e1e24', shape: 'beanie', label: 'Чёрная шапка-бини' },
    { id: 'beanie-cream', color: '#e6dcc4', shape: 'beanie', label: 'Кремовая шапка-бини' },
    { id: 'beanie-grey', color: '#9a9ca3', shape: 'beanie', label: 'Серая шапка-бини' },
    { id: 'beanie-navy', color: '#2a3550', shape: 'beanie', label: 'Тёмно-синяя шапка-бини' },
    { id: 'beanie-olive', color: '#6b6d3e', shape: 'beanie', label: 'Оливковая шапка-бини' },
    { id: 'beanie-rust', color: '#a4532e', shape: 'beanie', label: 'Рыжая шапка-бини' },
    { id: 'cowboy-black', color: '#1e1e24', shape: 'cowboy', label: 'Чёрная ковбойская шляпа' },
    { id: 'cowboy-brown', color: '#7a4a26', shape: 'cowboy', label: 'Коричневая ковбойская шляпа' },
    { id: 'cowboy-cream', color: '#e6dcc4', shape: 'cowboy', label: 'Кремовая ковбойская шляпа' },
    { id: 'cowboy-tan', color: '#b8925a', shape: 'cowboy', label: 'Песочная ковбойская шляпа' },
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
