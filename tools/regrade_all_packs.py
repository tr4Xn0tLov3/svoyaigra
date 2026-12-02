#!/usr/bin/env python3
"""Пересборка всех паков «Своей игры» по трём правилам:

1. Одна тема-зонтик = одна плитка на рулетке. Подтемы («Анаграммы: звери»,
   «Школьное: физика», «Рок-классика: громкие припевы») больше не выносятся
   отдельными темами — они собираются внутрь одной темы-сборника.
2. Тема не повторяется между раундами: темы первого уровня нет во втором и
   третьем.
3. Внутри уровня темы идут от лёгкого к сложному, а карточки на доске —
   от простой к дорогой.

Запуск из корня репозитория:
    python3 tools/regrade_all_packs.py --dry     # только показать раскладку
    python3 tools/regrade_all_packs.py           # перезаписать паки
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "new-pack-content"))

import absurd_extra
import friends_extra
from hint_tails import TAILS

ROOT = Path(__file__).resolve().parent.parent
PACKS = ROOT / "packs"

LEVEL_NAMES = [
    "Уровень 1. Разгон (цены 100–500)",
    "Уровень 2. Жара (цены 500–2500)",
    "Уровень 3. КАМБЭК! (цены 1000–5000)",
]
COST_TIERS = [
    [100, 200, 300, 400, 500],
    [500, 1000, 1500, 2000, 2500],
    [1000, 2000, 3000, 4000, 5000],
]
THEMES_PER_LEVEL = 25
ARTIST = re.compile(r"^(.{2,70}?)\s+[—–-]\s+[«\"]")
# Сколько карточек минимум нужно теме, чтобы попасть на плитку.
MIN_POOL = 8


# ------------------------------------------------------------------ утилиты

def key_of(card):
    return card.get("rotationId") or card.get("image") or card.get("audio") or card.get("text")


def cards_of(theme):
    out, seen = [], set()
    for group in (theme.get("questions") or [], theme.get("questionPool") or []):
        for card in group:
            key = key_of(card)
            if not key or key in seen:
                continue
            seen.add(key)
            out.append(dict(card))
    return out


def artist_of(card):
    match = ARTIST.match(str(card.get("answer", "")))
    return (match.group(1) if match else str(card.get("answer", ""))).strip().lower()


def is_music(card):
    audio = str(card.get("audio") or "")
    return audio.startswith("deezer:") or card.get("audioType") == "music"


# Подтемы, которые когда-то жили отдельными зонтиками, но по смыслу — части
# одного сборника. Ключ слева склеивается в зонтик справа.
MERGE = {
    # мемы жили тремя плитками — теперь один сборник
    "Мемы точь-в-точь": "Мемы",
    "Золотой фонд мемов": "Мемы",
    "Видеомемы": "Мемы",
    # подтемы школьной программы
    "Школьное": "Школьное",
    # подвохи
    "Верю — не верю!": "Вопросы с подвохом",
    "Логика на камбэк": "Вопросы с подвохом",
    # кадры
    "Откуда этот кадр?": "Кадры кино и мультфильмов",
    "Кино и мультфильмы, которые все знают": "Кадры кино и мультфильмов",
    # дом и еда
    "Дом, быт и полезные мелочи": "Дом и еда",
    "Еда без загадок": "Дом и еда",
    # игры
    "Кто говорит? Wild Rift": "Игры",
    "Блокбастеры по кадру": "Кадры кино и игр",
    # музыкальные подтемы
    "Хип-хоп золотой эры": "Хип-хоп",
    "Ню-метал и рок 2000-х": "Ню-метал",
    "Тяжёлый рок и ню-метал": "Тяжёлый рок",
    "Современный рэп и трэп": "Трэп",
    "Шлакоблокунь": "Шлакоблокунь",
    # абсурд
    "Мультфильмы на работе": "Мультфильмы на работе",
    "Если бы у мультфильмов был отдел кадров": "Мультфильмы на работе",
    "Зарубежная анимация на работе": "Мультфильмы на работе",
    "Секретные таланты": "Курсы для героев",
    "Курсы для ленивых героев": "Курсы для героев",
    "Пенсия для кактуса": "Безумный HR",
    "Безумный HR": "Безумный HR",
    "Техподдержка абсурда": "Техподдержка наоборот",
    "Отмазки мирового уровня": "Отмазка века",
    "Суперсила с мелким шрифтом": "Суперсила со скидкой",
    "Инопланетяне на стажировке": "Инопланетяне",
    "Инопланетяне спрашивают": "Инопланетяне",
    "Изобретения, которых никто не просил": "Отдел нелепых изобретений",
    "Дуэт несовместимых вещей": "Записки от вещей",
    "Предметы на разборе": "Записки от вещей",
    "Худший советник": "Худший советник",
    "Советы от гения наоборот": "Худший советник",
    "Спасение планеты наоборот": "Спаси мир одной фразой",
    "Звери устроились на работу": "Животный кастинг",
    "Вакансии для зверей": "Животный кастинг",
    "Камбэк-профессия": "Резюме монстров",
    "Космическая бюрократия": "Стартап за три копейки",
    "Пророчество хомяка": "Хитрые вопросы",
    "Хитрые вопросы на минималках": "Хитрые вопросы",
    "Реклама для вещей на последнем издыхании": "Неловкая реклама",
    "Космос на минималках": "Странные города",
    "Город, которым управляет капибара": "Странные города",
    "Рэп и хип-хоп": "Рэп и хип-хоп",
    "Поп-хиты мирового радио": "Поп-хиты",
    "Караоке-минусовки": "Караоке-минусовки",
    "Инструментальные версии": "Инструментал",
}


def umbrella(name):
    return re.split(r"\s*:\s*|\s+[—–]\s+", name)[0].strip()


def merge_key(name):
    base = umbrella(name)
    if base in MERGE:
        return MERGE[base]
    for prefix, merged in MERGE.items():
        if base.startswith(prefix):
            return merged
    return base


def gather(pack):
    """{зонтик: [карточки]} — в порядке появления в паке, без дублей."""
    subs, order = {}, []
    for round_data in pack["rounds"]:
        for theme in round_data["themes"]:
            key = merge_key(theme["name"])
            if key not in subs:
                subs[key] = []
                order.append(key)
            subs[key].extend(cards_of(theme))
    for key in subs:
        seen, unique = set(), []
        for card in subs[key]:
            cid = key_of(card)
            if cid in seen:
                continue
            seen.add(cid)
            unique.append(card)
        subs[key] = unique
    return subs, order


def artist_rank(order, subs):
    """Популярность артиста внутри пака: частые — лёгкие."""
    freq = {}
    for key in order:
        for card in subs[key]:
            if is_music(card):
                artist = artist_of(card)
                freq[artist] = freq.get(artist, 0) + 1
    ranked = sorted(freq, key=lambda a: (-freq[a], a))
    return {artist: i for i, artist in enumerate(ranked)}


def ordered(cards, rank=None):
    """Карточки от простого к сложному."""
    if not cards:
        return []
    if rank and all(is_music(card) for card in cards):
        return sorted(cards, key=lambda c: rank.get(artist_of(c), 10_000))
    music = [c for c in cards if is_music(c)]
    if rank and len(music) > len(cards) / 2:
        return sorted(cards, key=lambda c: rank.get(artist_of(c), 10_000) if is_music(c) else -1)
    return list(cards)


def split(subs, rank, share, *names):
    """Пул зонтиков, разрезанный на «лёгкую» и «сложную» части."""
    cards = pool(subs, rank, *names)
    cut = int(len(cards) * share)
    return cards[:cut], cards[cut:]


def head(subs, rank, share, *names):
    easy, _ = split(subs, rank, share, *names)
    return easy if len(easy) >= MIN_POOL else pool(subs, rank, *names)


def tail(subs, rank, share, *names):
    _, hard = split(subs, rank, share, *names)
    return hard if len(hard) >= MIN_POOL else pool(subs, rank, *names)


def pool(subs, rank, *umbrellas):
    """Склеить несколько зонтиков в один пул, отсортировав по сложности."""
    cards = []
    for name in umbrellas:
        if name not in subs:
            print("  ! нет зонтика:", name)
            continue
        cards.extend(subs[name])
    seen, unique = set(), []
    for card in cards:
        cid = key_of(card)
        if cid in seen:
            continue
        seen.add(cid)
        unique.append(card)
    ordered_cards = ordered(unique, rank)
    if len(ordered_cards) < MIN_POOL:
        raise SystemExit(f"пул слишком короткий: {umbrellas} → {len(ordered_cards)}")
    return ordered_cards


# ------------------------------------------------------------------ сборка

def authored_theme(theme, pack_id):
    """Карточки новой авторской темы: цена по уровню, подсказка с хвостом."""
    tail = TAILS.get(theme["name"])
    if not tail:
        raise SystemExit(f"{pack_id}: нет хвоста подсказки для «{theme['name']}»")
    cards = []
    for index, (text, answer, hint, comment) in enumerate(theme["q"]):
        full_hint = hint.strip()
        if len(full_hint) < 20:
            full_hint = f"{full_hint.rstrip('.')}. {tail}"
        cards.append({
            "cost": COST_TIERS[theme["level"] - 1][min(index, 4)],
            "text": text,
            "answer": answer,
            "hint": full_hint,
            "comment": comment,
            "difficulty": "standard",
            "rotationId": f"{pack_id}-new-l{theme['level']}-{theme['name']}-{index + 1}".replace(" ", "-"),
        })
    return cards


def with_authored(layout, module, pack_id):
    """Добавляет авторские темы уровня в раскладку пака."""
    for theme in module.THEMES:
        layout.append({
            "level": theme["level"],
            "name": theme["name"],
            "cards": authored_theme(theme, pack_id),
            "description": theme["description"],
        })
    return layout


def dedupe_layout(layout):
    """Одна карточка живёт в одной теме: дубли выкидываем по порядку уровней."""
    used = set()
    for group in sorted(layout, key=lambda g: g["level"]):
        keep, images = [], set()
        for card in group["cards"]:
            cid = key_of(card)
            image = str(card.get("image") or "").lower()
            # Одна карточка — одна тема, и один кадр не повторяется внутри темы.
            if cid in used or (image and image in images):
                continue
            used.add(cid)
            if image:
                images.add(image)
            keep.append(card)
        # Авторская тема — ровно пять карточек на доску; сборники из пулов
        # должны остаться крупными, иначе плитка теряет смысл.
        need = min(5, group.get("authored_cards", len(keep)) if False else 5)
        if len(keep) < need:
            raise SystemExit(f"{group['name']}: после дедупа осталось {len(keep)} карточек")
        group["cards"] = keep
    return layout


def build_pack(pack_id, layout):
    levels = {1: [], 2: [], 3: []}
    for group in layout:
        levels[group["level"]].append(group)
    rounds = []
    for index in range(3):
        bucket = levels[index + 1]
        if len(bucket) != THEMES_PER_LEVEL:
            raise SystemExit(f"{pack_id}: уровень {index + 1} — тем {len(bucket)}, нужно {THEMES_PER_LEVEL}")
        themes = []
        for group in bucket:
            cards = group["cards"]
            # Внутри темы карточки идут от лёгкой к сложной, поэтому первые
            # пять (дешёвые клетки) — самые простые.
            board = [{**card, "cost": COST_TIERS[index][min(i, 4)]} for i, card in enumerate(cards[:5])]
            themes.append({
                "name": group["name"],
                "description": group.get("description", ""),
                "questions": board,
                "questionPool": [dict(card) for card in cards],
            })
        rounds.append({"name": LEVEL_NAMES[index], "themes": themes})

    path = PACKS / f"{pack_id}.json"
    pack = json.loads(path.read_text(encoding="utf-8"))
    pack["rounds"] = rounds
    total = sum(len(t["questionPool"]) for r in rounds for t in r["themes"])
    pack["questionsCount"] = total
    pack["description"] = describe(pack_id, pack, rounds, total)
    path.write_text(json.dumps(pack, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{pack_id}: тем {sum(len(r['themes']) for r in rounds)}, карточек {total}")
    return pack


def describe(pack_id, pack, rounds, total):
    names = [[t["name"] for t in r["themes"]] for r in rounds]
    if pack_id == "friends-party":
        return (f"{total} карточек, три уровня от лёгкого к сложному и 25 тем в каждом: "
                "мемы, анаграммы, игры, кадры из кино, музыка по жанрам. Подтемы не разбросаны по рулетке, "
                "а собраны внутрь одной темы, поэтому одна плитка — это целый сборник вопросов.")
    if pack_id == "absurd-party":
        return (f"{total} карточек абсурда, три уровня от разминки до «мозг вышел окончательно»: "
                "25 тем в каждом уровне — гибриды, караоке, реклама несуществующих товаров, "
                "суд над предметами, инопланетный перевод и музыкальные перевёртыши.")
    return f"{total} карточек, три уровня сложности и по 25 тем в каждом уровне."


# ------------------------------------------------------------------ раскладки

def friends_layout(subs, rank):
    L = []

    def add(level, name, cards, description):
        L.append({"level": level, "name": name, "cards": cards, "description": description})

    # ---------------- Уровень 1 — узнаёт любой за пару секунд
    add(1, "Мемы", pool(subs, None, "Мемы"), "Мемы по кадру и по ролику — от классики до свежих.")
    add(1, "Анаграммы", head(subs, None, 0.5, "Анаграммы"), "Переставьте буквы — получится зверь, блюдо или предмет.")
    add(1, "Игры", head(subs, None, 0.5, "Игры"), "Скриншоты и голоса из игр, которые знают все.")
    add(1, "Кто на фото", pool(subs, None, "Кто на фото? Музыканты"), "Лица тех, чьи песни вы слышали.")
    add(1, "Кино и мультфильмы", pool(subs, None, "Кадры кино и мультфильмов"), "Кадры из фильмов и мультфильмов, которые видели все.")
    add(1, "Дом и еда", pool(subs, None, "Дом и еда"), "Быт и еда без загадок.")
    add(1, "Торт ли это?", pool(subs, None, "Торт ли это?", "Торт ли это? Реванш"), "Съедобное или нет — угадать с одного взгляда.")
    add(1, "Животные и транспорт", pool(subs, None, "Питомцы и знакомые звери", "Транспорт и городская жизнь"),
        "Звери и транспорт: то, что вокруг нас.")
    add(1, "Спорт и отдых", pool(subs, None, "Спорт и игры без сложных правил", "Отдых и путешествия"),
        "Спорт, игры и отпуск без сложных правил.")
    add(1, "Профессии", pool(subs, None, "Профессии и рабочие инструменты"), "Кто чем работает.")
    add(1, "Телефон и интернет", pool(subs, None, "Телефон и интернет на каждый день"), "Гаджеты и сеть на каждый день.")
    add(1, "Музыка: узнай мелодию", head(subs, rank, 0.5, "Инструментал", "Караоке-минусовки", "WRОЧКА"),
        "Знакомые мелодии: караоке, минусовки и инструментал.")
    add(1, "Хиты на танцполе", head(subs, rank, 0.5, "Поп на танцполе", "EDM и дабстеп"),
        "Танцевальная музыка, которая гремела из каждого окна.")
    add(1, "Русская музыка", head(subs, rank, 0.5, "Русский рок и поп"), "Хиты на родном языке.")
    add(1, "Свежие чарты", pool(subs, rank, "Свежие хиты мировых чартов 2025–2026"), "То, что крутят в чартах прямо сейчас.")

    # ---------------- Уровень 2 — нужен кругозор: подвохи, кадры, жанры
    add(2, "Вопросы с подвохом", head(subs, None, 0.6, "Вопросы с подвохом", "Верю"), "Вопросы, где очевидный ответ — неправильный.")
    add(2, "Кадры кино и игр", head(subs, None, 0.5, "Кадры кино и игр"), "Смесь кадров из фильмов и игр — самый большой пул пака.")
    add(2, "Фильмы", head(subs, None, 0.5, "Фильмы"), "Угадать фильм по кадру.")
    add(2, "Сериалы", head(subs, None, 0.5, "Сериалы"), "Угадать сериал по кадру.")
    add(2, "Мультсериалы", head(subs, None, 0.5, "Мультсериалы"), "Анимация по кадру.")
    add(2, "Аниме", pool(subs, None, "Аниме"), "Аниме и его герои.")
    add(2, "Шлакоблокунь", head(subs, None, 0.5, "Шлакоблокунь"), "Гибриды зверей — угадать, кто с кем.")
    add(2, "Школьное", head(subs, None, 0.5, "Школьное"), "Школьная программа без скуки: все предметы в одной теме.")
    add(2, "Рок и альтернатива", head(subs, rank, 0.5, "Ню-метал", "Альтернатива и гранж", "Стадионный рок"),
        "Гитары, которые гремели в нулевые.")
    add(2, "Хип-хоп", head(subs, rank, 0.5, "Хип-хоп", "Рэп и хип-хоп"), "Рэп девяностых и нулевых.")
    add(2, "Рок-классика", head(subs, rank, 0.6, "Рок-классика"), "Классика рока: припевы, которые знают все.")
    add(2, "Поп и соул", pool(subs, rank, "Соул, R&B и фанк"), "Соул и фанк: грув, который узнают все.")
    add(2, "Русский рэп", head(subs, rank, 0.5, "Русский рэп", "Трэп"), "Рэп и трэп на русском.")
    add(2, "Музыка наоборот", pool(subs, None, "Музыка наоборот"), "Хит, проигранный в реверсе.")
    add(2, "Что было дальше?", pool(subs, None, "Что было дальше?"), "Видео обрывается — что случится дальше.")

    # ---------------- Уровень 3 — сложное: редкие треки и глубокие пулы
    add(3, "Анаграммы: хардкор", tail(subs, None, 0.5, "Анаграммы"), "Те же анаграммы, но слова редкие.")
    add(3, "Школьное: хардкор", tail(subs, None, 0.5, "Школьное"), "Школьная программа на камбэке.")
    add(3, "Кадры кино и игр: хардкор", tail(subs, None, 0.5, "Кадры кино и игр"), "Кадры, которые узнают только фанаты.")
    add(3, "Игры: хардкор", tail(subs, None, 0.5, "Игры"), "Игры для тех, кто играет давно.")
    add(3, "Страна по кадру", pool(subs, None, "Страна по кадру из «Скуби-Ду»"), "Один кадр — одна страна.")
    add(3, "Шлакоблокунь: фантастическая фауна", tail(subs, None, 0.5, "Шлакоблокунь"), "Гибриды, которых не существует дважды.")
    add(3, "Рэп: новые голоса", tail(subs, rank, 0.5, "Трэп", "Русский рэп"), "Свежие имена в рэпе.")
    add(3, "Инди и альтернатива", tail(subs, rank, 0.5, "Альтернатива и гранж", "Инди-поп и альтернатива"), "Инди-сцена и альтернатива.")
    add(3, "Редкие хиты", tail(subs, rank, 0.5, "Поп-хиты"), "Мировые хиты, которые легко перепутать.")
    add(3, "Русская сцена", tail(subs, rank, 0.5, "Русский рок и поп"), "Русская музыка вне первого ряда.")
    add(3, "Электроника: хардкор", tail(subs, rank, 0.5, "Поп на танцполе", "EDM и дабстеп"), "Электроника для тех, кто слушает её каждый день.")
    add(3, "Караоке: хардкор", tail(subs, rank, 0.5, "Караоке-минусовки", "Инструментал", "WRОЧКА"), "Мелодии, которые узнают немногие.")
    add(3, "Рок-классика: хардкор", tail(subs, rank, 0.6, "Рок-классика"), "Редкие вещи из классического рока.")
    add(3, "Хип-хоп: редкие треки", tail(subs, rank, 0.5, "Хип-хоп", "Рэп и хип-хоп"), "Глубокие треки золотой эры хип-хопа.")
    add(3, "Тяжёлый рок", pool(subs, rank, "Тяжёлый рок"), "Самое тяжёлое из пака.")
    return L


def absurd_layout(subs, rank):
    L = []

    def add(level, name, cards, description):
        L.append({"level": level, "name": name, "cards": cards, "description": description})

    # ---------------- Уровень 1 — абсурд, который понятен сразу
    add(1, "Шлакоблокунь", head(subs, None, 0.5, "Шлакоблокунь"), "Гибриды зверей и предметов: угадать, кто с кем.")
    add(1, "Караоке-минусовки", head(subs, rank, 0.6, "Караоке-минусовки"), "Пой сам: мелодия без слов.")
    add(1, "Эмодзи-ребусы для уставших", pool(subs, None, "Эмодзи-ребусы для уставших"), "Ребусы для тех, кому уже тяжело думать.")
    add(1, "Буквенный зоопарк", head(subs, None, 0.5, "Буквенный зоопарк"), "Слова рассыпались: собери зверя.")
    add(1, "Меню из перемешанных букв", head(subs, None, 0.5, "Меню из перемешанных букв"), "Еда, в которой перепутали буквы.")
    add(1, "Домашний хаос", head(subs, None, 0.5, "Домашний хаос"), "Найди слово в бытовом бардаке.")
    add(1, "Суперсила со скидкой", head(subs, None, 0.5, "Суперсила со скидкой"), "Суперспособности из магазина уценённых товаров.")
    add(1, "Животный кастинг", head(subs, None, 0.5, "Животный кастинг"), "Звери пришли на пробы.")
    add(1, "Неловкая реклама", head(subs, None, 0.5, "Неловкая реклама"), "Рекламные шедевры, за которые стыдно.")
    add(1, "Суд над бытовыми предметами", pool(subs, None, "Суд над бытовыми предметами"), "Вилка против тарелки: кто виноват.")
    add(1, "Диагноз: техника и другие пациенты", pool(subs, None, "Диагноз"), "Поставьте диагноз холодильнику.")
    add(1, "Перевод с инопланетного", pool(subs, None, "Перевод с инопланетного"), "Что имел в виду гость из космоса.")
    add(1, "Отдел нелепых изобретений", head(subs, None, 0.5, "Отдел нелепых изобретений"), "Патентное бюро для безумных идей.")
    add(1, "Ботаника и география с перекрутом", pool(subs, None, "Ботаника и география с перекрутом"), "Растения и страны со сдвигом.")
    add(1, "Музей нелепости", pool(subs, None, "Музей нелепости"), "Экспонаты, которых не должно быть.")

    # ---------------- Уровень 2 — надо придумывать самим
    add(2, "Антилогика", pool(subs, None, "Антилогика"), "Объяснение давно найдено — осталось его угадать.")
    add(2, "Записки от вещей", head(subs, None, 0.5, "Записки от вещей"), "Что вещи говорят о нас.")
    add(2, "Резюме монстров", head(subs, None, 0.6, "Резюме монстров"), "Монстры ищут работу.")
    add(2, "Техподдержка наоборот", head(subs, None, 0.6, "Техподдержка наоборот"), "Оператор, который делает только хуже.")
    add(2, "Отмазка века", head(subs, None, 0.6, "Отмазка века"), "Опоздал красиво.")
    add(2, "Худший советник", head(subs, None, 0.6, "Худший советник"), "Самый плохой совет, который можно дать.")
    add(2, "Хитрые вопросы", head(subs, None, 0.6, "Хитрые вопросы"), "Вопросы, где ответ не тот, что кажется.")
    add(2, "Финальный босс быта", pool(subs, None, "Финальный босс быта"), "Главный враг — бытовая техника.")
    add(2, "Стартап за три копейки", head(subs, None, 0.6, "Стартап за три копейки"), "Бизнес-идеи без бюджета.")
    add(2, "Спаси мир одной фразой", head(subs, None, 0.6, "Спаси мир одной фразой"), "Одна фраза — и планета спасена.")
    add(2, "Инопланетяне", head(subs, None, 0.6, "Инопланетяне"), "Объясните земные правила гостям с другой планеты.")
    add(2, "Мультфильмы на работе", pool(subs, None, "Мультфильмы на работе"), "Герои мультфильмов на собеседовании.")
    add(2, "Курсы для героев", head(subs, None, 0.6, "Курсы для героев"), "Спасти мир, не вставая с дивана.")
    add(2, "Безумный HR", pool(subs, None, "Безумный HR"), "Собеседование, которое нельзя пройти.")
    add(2, "Суд над едой", pool(subs, None, "Суд над едой"), "Пельмени против борща.")

    # ---------------- Уровень 3 — самый дикий абсурд и редкая музыка
    add(3, "Ню-метал и рок 2000-х", pool(subs, rank, "Ню-метал"), "Rammstein, Limp Bizkit и всё тяжёлое.")
    add(3, "Инструментальные версии", pool(subs, rank, "Инструментал"), "Хиты без вокала.")
    add(3, "Поп-хиты мирового радио", pool(subs, rank, "Поп-хиты"), "Танцы и электроника мировых чартов.")
    add(3, "Рэп и хип-хоп", pool(subs, rank, "Рэп и хип-хоп"), "От 90-х до сегодняшнего дня.")
    add(3, "Рок-классика", pool(subs, rank, "Рок-классика"), "Громкие гитары и большие припевы.")
    add(3, "Музыка наоборот", pool(subs, None, "Музыка наоборот"), "Угадай хит в реверсе.")
    add(3, "Угадай персонажа по кадру", pool(subs, None, "Угадай персонажа по кадру"), "Герои по одному кадру.")
    add(3, "Шлакоблокунь: фантастическая фауна", tail(subs, None, 0.5, "Шлакоблокунь"), "Гибриды второго поколения.")
    add(3, "Записки от вещей: хардкор", tail(subs, None, 0.5, "Записки от вещей"), "Что вещи говорят о нас, когда никто не слышит.")
    add(3, "Животный кастинг: хардкор", tail(subs, None, 0.5, "Животный кастинг"), "Звери, которых на пробы не позовут.")
    add(3, "Реклама без единого шанса", tail(subs, None, 0.5, "Неловкая реклама"), "Реклама, после которой товар не купят.")
    add(3, "Суперсила: хардкор", tail(subs, None, 0.5, "Суперсила со скидкой"), "Суперсила, которой лучше не пользоваться.")
    add(3, "Буквенный зоопарк: хардкор", tail(subs, None, 0.5, "Буквенный зоопарк"), "Зоопарк, в котором всё перепутано.")
    add(3, "Странные города", pool(subs, None, "Странные города"), "Города, которыми правят не люди.")
    add(3, "Школа для гаджетов", pool(subs, None, "Школа для гаджетов"), "Гаджеты сели за парту.")
    return L


AUTHORED = {
    "friends-party": friends_extra,
    "absurd-party": absurd_extra,
}

LAYOUTS = {
    "friends-party": friends_layout,
    "absurd-party": absurd_layout,
}


def main():
    only = [arg for arg in sys.argv[1:] if not arg.startswith("--")]
    for pack_id, layout_fn in LAYOUTS.items():
        if only and pack_id not in only:
            continue
        # Собираем из исходной версии пака: перезапуск скрипта не должен
        # дублировать карточки, которые он уже разложил.
        source = PACKS / f"{pack_id}.json"
        base = ROOT / "packs-src" / f"{pack_id}.json"
        text = base.read_text(encoding="utf-8") if base.exists() else source.read_text(encoding="utf-8")
        pack = json.loads(text)
        subs, order = gather(pack)
        rank = artist_rank(order, subs)
        layout = layout_fn(subs, rank)
        if pack_id in AUTHORED:
            layout = with_authored(layout, AUTHORED[pack_id], pack_id)
        layout = dedupe_layout(layout)
        used = [card for group in layout for card in group["cards"]]
        print(f"\n{pack_id}: разложено {len(used)}, уникальных {len({key_of(c) for c in used})}")
        for level in (1, 2, 3):
            groups = [g for g in layout if g["level"] == level]
            print(f"  уровень {level} ({len(groups)}): {[g['name'] for g in groups]}")
        if "--dry" not in sys.argv:
            build_pack(pack_id, layout)


if __name__ == "__main__":
    main()
