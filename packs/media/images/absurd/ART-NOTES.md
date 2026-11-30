# Generated illustrations for the absurd quiz pack

These ten original images were generated for the game, then compressed to JPEG for faster loading. They are attached to the word-mashup questions (rat+bacon, rooster+tire, cat+cake, goose+thermos, fish+banana) and the courtroom-object questions. The same assets are reused by the party pack.

Second batch: five animal-at-work illustrations and five absurd-tech-support illustrations. Reused in the main party pack where those question candidates appear.

Third batch: eight new animal scenes — goose traffic cop, capybara yoga coach, penguin meeting manager, raccoon chef, owl tech support, hamster fitness coach, squirrel astronaut, and rabbit judge. Used as rotating image-question candidates in both party packs.

## Батч «пластилиновый 3D» (ноябрь)

Новые карточки абсурд-пака рисуем в стиле темы «Суд над бытовыми предметами», а не в плоском cream/navy/rust: стилизованный 3D, «пластилиновый» вид, округлые формы, огромные эмоциональные глаза, утрированно-смешные пропорции, тёплая домашняя светотень, диорама с мягкими тенями. Реализм и фотореалистичные шерсти/кожа — мимо.

Сделано: `job-hedgehog-conflict`, `job-beaver-infra`, `job-goose-museum`, `job-hamster-manager`, `job-snail-courier`, `job-turtle-hr`, `job-parrot-office`, `job-bear-tireshop`, `job-peacock-presentation`, `job-squid-universal`, `job-mole-architect`, `job-capybara-boss`, `alien-office-firstday`, `alien-earth-presentation`.

Правило: картинка иллюстрирует ситуацию, а не ответ. Каждый файл перед привязкой смотрим глазами; старые плоские `job-capybara-boss`, `job-mole-architect`, `alien-scooter-commute`, `alien-explain-alarm`, `alien-castaway-earth` заменены на 3D-версии.

## Правило шутки в кадре

Картинка должна быть смешной сама по себе, а вопрос — добивать. В кадре обязателен нелепый поступок или деталь: пришелец тушит торт огнетушителем, носок плачет под стеклом в музее, пульт спрятался за витриной, подушка сползает на кактус, тост прилетает в раскрытый зонт. Сухая иллюстрация «профессия + животное» не годится.

Заодно: если в теме есть карточки с картинками, движок гарантирует, что хотя бы одна попадёт на доску (`js/app.js`, блок `illustratedPool`), иначе шутка не показывается вообще. Картинка на карточке ограничена 330 px, чтобы вопрос оставался в кадре.

## Планка «что это вообще за х…»

Для новых кадров недостаточно «смешно»: сцена должна быть настолько нелепой, чтобы человек сначала смеялся, а потом спрашивал, что происходит. Работает, когда в кадре сталкиваются несовместимые роли и один персон��ж ведёт себя абсолютно серьёзно: утки в галстуках на совете директоров, планеты с ножками в очереди к окну, хомяк-судья с присяжными из носков, жираф-стоматолог в пасти крокодила, кот медитирует в стиральной машине, голубиная свадьба с хомяком-священником, слон в лифте с хоботом в потолочном люке, будильник на скамье подсудимых, заезд улиток на десять сантиметров.

## Тёмные темы не используем

Чёрный юмор и «чернуха» из пака убраны полностью (ад, морг, кладбище, каталог ритуальных услуг, забастовка жнецов, поминки). Пак держим на абсурде и нелепости без смерти как темы.

## Наполнение пака (ноябрь, после отказа от тёмных тем)

Добавлено три темы по одной на раунд, по 20 генераций в каждой: «Город, которым управляет капибара» (раунд 1), «Космос на минималках» (раунд 2), «Безумный HR: нанимаем на работу» (раунд 3). Плюс пять иллюстрированных карточек: корова в спа, лягушка-ведущая новостей, бобёр на сдаче плотины комиссии, пингвин-бармен на пляже, овцы с оркестром в лифте.

Технический момент: тема в `absurd-party.json` — объект с `name`, `questions` (пять карточек на доску) и `questionPool` (все генерации). Если писать `r['themes'].append([...])` через `zip`, в массив попадёт список вместо объекта — JSON останется валидным, но игра не отрисует доску. Проверять `all(isinstance(t['name'], str))`.
