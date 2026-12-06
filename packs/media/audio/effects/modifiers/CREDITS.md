# Звуки модификаторов-пакостей

Каждый модификатор звучит по-своему. Все файлы выровнены по громкости (**−16 LUFS**),
пережаты в mp3 128 kbps mono 44.1 kHz и обрезаны так, чтобы не тянуться дольше вопроса.

| Модификатор | Файл | Источник | Лицензия |
|---|---|---|---|
| 🤐 Кляп | `mute-shh.mp3` | [Wikimedia Commons — LL-Q1860 (eng) shh](https://commons.wikimedia.org/wiki/File:LL-Q1860_(eng)-Wodencafe-shh.wav), автор Wodencafe | **CC0** |
| 🙃 Вверх дном | `upside-down-whoosh.mp3` | [Mixkit 1714 — Fast rocket whoosh](https://mixkit.co/free-sound-effects/whoosh/) | Mixkit Free License |
| 🧽 Грязь в экран | `mud-splat.mp3` | [Mixkit 2889 — Funny cartoon fast splat](https://mixkit.co/free-sound-effects/cartoon/) | Mixkit Free License |
| 💣 Проклятая метка | `cursed-mark-trailer.mp3` | [Mixkit 561 — Horror trailer sweep](https://mixkit.co/free-sound-effects/horror/) | Mixkit Free License |
| 🕶️ Ничего личного | `nothing-personal-growl.mp3` | [Mixkit 288 — Dark demon monster voice](https://mixkit.co/free-sound-effects/dark/) | Mixkit Free License |
| 🤡 Убегающая кнопка | `runaway-laugh.mp3` | [Mixkit 414 — Laughing cartoon creature](https://mixkit.co/free-sound-effects/cartoon/) | Mixkit Free License |
| 🐿️ Писклявый голос | `voice-chipmunk.mp3` | Синтезирован для игры (три восходящих писка с формантой) | Собственная запись, можно использовать свободно |
| 🃏 Шулер | `shuffler-shuffle.mp3` | Синтезирован для игры (шелест колоды, глиссандо переворота, звон карты) | Собственная запись, можно использовать свободно |
| 🧛 Грабёж | `steal-coins.mp3` | [Mixkit 1993 — Clinking coins](https://mixkit.co/free-sound-effects/coin/) | Mixkit Free License |

## Что сделано с файлами

- «Кляп»: исходник — одна запись произношения «shh» (0.57 с). Растянут до ~1 с
  наложением трёх слоёв с задержками 0/230/470 мс, чтобы звучало как шипение,
  а не как один короткий выдох.
- Остальные обрезаны до 0.9–2.0 с с затуханием (fade-out), чтобы не перекрывать
  следующий звук — открытие вопроса.
- Выравнивание громкости: `loudnorm=I=-16:TP=-1.5:LRA=11`.

## Mixkit Free License — что можно и нельзя

Разрешено: бесплатное использование, в том числе коммерческое, **без указания автора**.
Нельзя: перепродавать сам звук как товар и включать его в другую библиотеку звуков.
Для игры, публикуемой на GitHub Pages, подходит полностью.

## Писклявый голос — как работает

Сам эффект — не файл, а Web Audio-граф в `js/voice-effects.js`: микрофон игрока
идёт в питч-шифтер (+7 полутонов) и уже оттуда уходит соперникам
(`RTCRtpSender.replaceTrack` в `js/voice.js`). Свой голос игрок слышит обычным.
Файл `voice-chipmunk.mp3` — только звук применения пакости.

## Где звучит

- при применении пакости (`state.js`, `resolveNothingPersonal` → `_sound('modifier:<kind>')`);
- «Ничего личного» даёт рык **на старте полёта снаряда**, а в момент попадания —
  взрыв (`zeroedOut`), который раньше отсутствовал: анимация длится 1.6 с и была беззвучной;
- «Грабёж» звенит монетами в момент полёта кошелька (`steal`).

## Синтезированные звуки (автор: проект)
- modifier-inversion.mp3, modifier-not-proven.mp3,
  modifier-divine-curse.mp3, modifier-swap.mp3 — простые тоны и свипы,
  сгенерированы скриптом (numpy + soundfile), без сторонних записей.

## Музыка вечеринки
- modifier-party.mp3 — 12-секундный фрагмент (с 40-й секунды) трека «Dubstep Restoration» из альбома «Mystified – Dubstep Odyssey» (треки Treetrunk Netlabels, 2013), [Internet Archive](https://archive.org/details/Dubstep_Odyssey). Лицензия: **Public Domain Mark 1.0** (общественное достояние), указание автора не требуется. Повторяется, пока открыт вопрос с вечеринкой. Обрезан до 12 кГц, моно, 32 kbps, с плавным входом и выходом.
