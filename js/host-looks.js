/**
 * Образы ведущего: костюм-тройка, вязаная балаклава, очки, глиняная/мультяшная комната с большим экраном и микрофоном.
 * Образ доступен только когда персонаж ведущий — рендерится в кресле ведущего
 * (_renderHostSeat в app.js). Для видов без готового образа возвращается ''
 * и кресло показывает обычный аватар.
 */
const HOST_LOOKS = {
  fox: './packs/media/avatars/host-looks/host-fox.webp',
  cat: './packs/media/avatars/host-looks/host-cat.webp',
  shark: './packs/media/avatars/host-looks/host-shark.webp',
  rabbit: './packs/media/avatars/host-looks/host-rabbit.webp',
  hyena: './packs/media/avatars/host-looks/host-hyena.webp',
  gorilla: './packs/media/avatars/host-looks/host-gorilla.webp',
  eagle: './packs/media/avatars/host-looks/host-eagle.webp',
  penguin: './packs/media/avatars/host-looks/host-penguin.webp',
  monkey: './packs/media/avatars/host-looks/host-monkey.webp',
  goat: './packs/media/avatars/host-looks/host-goat.webp',
  elephant: './packs/media/avatars/host-looks/host-elephant.webp',
  pig: './packs/media/avatars/host-looks/host-pig.webp',
};

/** Вид зверя из пути аватара ('./packs/media/avatars/animal-goat.jpg' -> 'goat'). */
export function speciesOfAvatar(avatar) {
  return String(avatar || '').match(/animal-([a-z]+)\./i)?.[1] || '';
}

/** URL образа ведущего для аватара ведущего; '' если образа для вида нет. */
export function hostLookUrl(avatar) {
  const url = HOST_LOOKS[speciesOfAvatar(avatar)];
  return url ? `${url}?v=host-looks-3` : '';
}