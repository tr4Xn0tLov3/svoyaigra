#!/usr/bin/env python3
"""Собирает packs/puzzles-party.json из готового арта и текстов из tools/puzzle-texts.json."""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEXTS = json.loads((ROOT / "tools" / "puzzle-texts.json").read_text(encoding="utf-8"))

MODIFIERS = ["nothing_personal", "mute_player", "upside_down", "mud_screen",
             "runaway_buzzer", "score_steal", "cursed_mark"]

LEVELS = [
    {"name": "Уровень 1. Разгон (цены 100–500)", "costs": [100, 200, 300, 400, 500]},
    {"name": "Уровень 2. Жара (цены 500–2500)", "costs": [500, 1000, 1500, 2000, 2500]},
    {"name": "Уровень 3. КАМБЭК! (цены 1000–5000)", "costs": [1000, 2000, 3000, 4000, 5000]},
]

QUESTION_TEXTS = {
    "rebus_easy": [
        "Что зашифровано на этой картинке?",
        "Какое слово спрятано в ребусе?",
        "Сложите два предмета — какое слово получится?",
        "Разгадайте ребус: что здесь за слово?",
    ],
    "rebus_hard": [
        "Что зашифровано? Смотрите только на предметы.",
        "Какое слово получится, если сложить эти два предмета?",
        "Разгадайте ребус: два предмета дают одно слово.",
        "Что здесь за слово? Вторая половина — отдельный предмет.",
    ],
    "rebus_comma": [
        "Что зашифровано? Не забудьте про запятые.",
        "Разгадайте ребус с запятыми: что за слово?",
        "Запятая убирает букву. Какое слово получится?",
        "Что здесь зашифровано? Считайте запятые.",
    ],
    "odd_easy": [
        "Кто лишний?",
        "Один предмет здесь лишний. Какой?",
        "Найдите лишний предмет.",
        "Что здесь не подходит к остальным?",
    ],
    "odd_hard": [
        "Кто лишний? Присмотритесь внимательно.",
        "Один предмет выпадает из ряда. Какой?",
        "Найдите лишний — ответ не на поверхности.",
        "Что здесь лишнее? Придётся подумать.",
    ],
    "ads_easy": [
        "Что рекламируют в этом ролике?",
        "Какой товар здесь продают?",
        "Что за чудо-товар показывают в рекламе?",
        "Назовите товар из этого рекламного кадра.",
    ],
    "ads_hard": [
        "Какой товар рекламируют? И что пошло не так?",
        "Что здесь продают? Назовите товар.",
        "Угадайте товар из безумной рекламы.",
        "Что рекламируют? Побочный эффект подскажет.",
    ],
}

# 15 тем (по 5 на каждую механику) × 10 карточек. В каждом раунде все 15 тем,
# поэтому движок не добирает темы из соседних уровней.
PLAN = [
    {
        "id": "rebus", "folder": "rebus", "texts_key": "rebus",
        "themes": [
            ("Ребусы: простые пары", "rebus_easy", [
                "rebus-kotleta-sample", "rebus-rakushka", "rebus-barsuk", "rebus-kompot",
                "rebus-muhomor", "rebus-vinograd", "rebus-nosorog", "rebus-utkonos",
                "rebus-sadovod", "rebus-myasorubka"]),
            ("Ребусы: воз, вал и кол", "rebus_hard", [
                "rebus-parovoz", "rebus-senoval", "rebus-molokovoz", "rebus-lesovoz",
                "rebus-uglevoz", "rebus-vodovoz", "rebus-hlebovoz", "rebus-musorovoz",
                "rebus-ledokol", "rebus-rybak"]),
            ("Ребусы: ход и лаз", "rebus_hard", [
                "rebus-snegohod", "rebus-lunohod", "rebus-parohod", "rebus-kanathod",
                "rebus-morehod", "rebus-marsohod", "rebus-ledohod", "rebus-vodolaz",
                "rebus-skalolaz", "rebus-samokat"]),
            ("Ребусы: сено, лёд и хитрости", "rebus_hard", [
                "rebus-senokos", "rebus-strelkoza", "rebus-shepot", "rebus-griboed",
                "rebus-lovkost", "rebus-rassvet", "rebus-snegir", "rebus-vodoprovod",
                "rebus-pylesos", "rebus-borsh"]),
            ("Ребусы: запятая съедает букву", "rebus_comma", [
                "rebus-koster", "rebus-kozel", "rebus-moryak", "rebus-sovok",
                "rebus-rybolov", "rebus-kotel", "rebus-balkon", "rebus-stol",
                "rebus-ugol", "rebus-osel"]),
        ],
    },
    {
        "id": "odd", "folder": "odd-one-out", "texts_key": "odd",
        "themes": [
            ("Кто лишний: разминка", "odd_easy", [
                "odd-sample", "odd-fruits", "odd-floats", "odd-instruments", "odd-spoon",
                "odd-tomato", "odd-mirror", "odd-eraser", "odd-watering", "odd-bow"]),
            ("Кто лишний: вода и огонь", "odd_hard", [
                "odd-holds-water", "odd-floats2", "odd-sinks", "odd-half-full",
                "odd-in-water", "odd-hot-food", "odd-cold", "odd-day", "odd-noisy",
                "odd-sweet"]),
            ("Кто лишний: посчитай", "odd_hard", [
                "odd-three-legs", "odd-three-wheel", "odd-button-holes", "odd-key-teeth",
                "odd-petals", "odd-windows", "odd-six-legs", "odd-pairs", "odd-round",
                "odd-tall"]),
            ("Кто лишний: материал", "odd_hard", [
                "odd-metal", "odd-ice-glass", "odd-magnet", "odd-inflatable", "odd-doors",
                "odd-shadow", "odd-breaks", "odd-transparent", "odd-wool", "odd-cutlery"]),
            ("Кто лишний: живое и факты", "odd_hard", [
                "odd-lays-eggs", "odd-hibernates", "odd-sleeves", "odd-tails",
                "odd-fruit-veg", "odd-thirsty", "odd-land", "odd-wings", "odd-slow",
                "odd-not-food"]),
        ],
    },
    {
        "id": "ads", "folder": "ads", "texts_key": "ads",
        "themes": [
            ("Реклама: чудо-техника", "ads_easy", [
                "ads-sample", "ads-catvacuum", "ads-toaster-shout", "ads-self-stirring-pot",
                "ads-bouncing-chair", "ads-wifi-mushroom", "ads-socks-tv",
                "ads-whistling-kettle-alarm", "ads-growing-sponge", "ads-bread-crumbs-cleaner"]),
            ("Реклама: одежда и тело", "ads_easy", [
                "ads-hat", "ads-wiperumbrella", "ads-navigationsocks", "ads-instantbeard",
                "ads-rain-boots-flippers", "ads-umbrella-hat", "ads-growing-boots",
                "ads-mice-gloves", "ads-rope-soap", "ads-sock-shield"]),
            ("Реклама: еда и кухня", "ads_easy", [
                "ads-souppills", "ads-singingfridge", "ads-non-melting-ice-cream",
                "ads-instant-soup-cube", "ads-worm-spaghetti", "ads-edible-phone",
                "ads-hatch-eggs", "ads-clockwork-spoon", "ads-air-in-jar",
                "ads-bear-bee-perfume"]),
            ("Реклама: побочный эффект", "ads_hard", [
                "ads-alarmpillow", "ads-capybara-mattress", "ads-mushroom-spray",
                "ads-cat-alarm", "ads-toothpaste-toothbrush", "ads-teleporting-rug",
                "ads-hair-growth-foam", "ads-talking-carpet", "ads-instant-tan-spray",
                "ads-self-clean-broom"]),
            ("Реклама: невозможное", "ads_hard", [
                "ads-mirror-truth", "ads-cat-piano", "ads-growing-beard-comb",
                "ads-waterproof-paper", "ads-thermal-slippers", "ads-applause-machine",
                "ads-chameleon-wallpaper", "ads-squeaky-floor", "ads-hedgehog-pillow",
                "ads-hedgehog-comb"]),
        ],
    },
]

def build_comment(family, base, meta):
    if family == "rebus":
        return f"Разбор: {meta['parts']}."
    if family == "odd":
        return f"Лишний предмет — {meta['answer']}. {meta['why']}"
    return meta.get("comment", "")


def build():
    rounds = []
    for level_idx, level in enumerate(LEVELS):
        themes = []
        for family in PLAN:
            for theme_name, text_kind, files in family["themes"]:
                texts_src = TEXTS[family["texts_key"]]
                texts = QUESTION_TEXTS[text_kind]
                theme_id = theme_name.lower().replace(" ", "-").replace(",", "")
                pool = []
                for i, base in enumerate(files):
                    meta = texts_src[base]
                    image = f"./packs/media/images/{family['folder']}/{base}.jpg"
                    q = {
                        "cost": level["costs"][0],
                        "text": texts[i % len(texts)],
                        "image": image,
                        "hint": meta["hint"],
                        "answer": meta["answer"],
                        "comment": meta.get("comment") or build_comment(family["id"], base, meta),
                        "rotationId": f"{base}-r{level_idx + 1}",
                        "rotationGroup": f"{base}-r{level_idx + 1}",
                    }
                    if i in (2, 4) and level_idx >= 1:
                        q["modifier"] = MODIFIERS[(i + level_idx + len(files)) % len(MODIFIERS)]
                    pool.append(q)
                board = [{**q, "cost": level["costs"][i]} for i, q in enumerate(pool[:5])]
                themes.append({
                    "name": theme_name,
                    "description": THEME_HINTS[family["id"]],
                    "questions": board,
                    "questionPool": pool,
                })
        rounds.append({"name": level["name"], "themes": themes})

    return {
        "id": "puzzles-party",
        "title": "🧩 Ребусы, «Кто лишний?» и безумная реклама",
        "author": "Своя Игра Online",
        "difficulty": "Для компании — картинки, логика и чувство юмора",
        "description": (
            "150 авторских карточек в пластилиновом стиле: ребусы с запятыми, "
            "наборы «кто лишний» с подвохом и пародийные рекламные ролики. "
            "15 тем в каждом уровне и у каждой карточки есть ответ, подсказка и разбор."
        ),
        "rules": (
            "Смотрите на картинку вместе и отвечайте одним словом. "
            "В ребусах запятая после предмета убирает последнюю букву, две запятые — две буквы. "
            "В «Кто лишний?» лишний предмет определяется скрытым свойством: считайте ноги, окна, "
            "лепестки, смотрите на материал и на тень. В рекламе отвечает тот, кто быстрее назовёт товар."
        ),
        "rounds": rounds,
    }


THEME_HINTS = {
    "rebus": "Два предмета складываются в одно слово, запятая убирает последнюю букву.",
    "odd": "Одна плитка выпадает из ряда по скрытому признаку.",
    "ads": "Назовите товар, который рекламируют в этом безумном ролике.",
}

SPLIT_NAMES = {
    ("rebus", 0): ["Ребусы: простые пары", "Ребусы: слова подлиннее"],
    ("rebus", 1): ["Ребусы: воз и ход", "Ребусы: лаз и прочее"],
    ("rebus", 2): ["Ребусы: одна запятая", "Ребусы: две запятые"],
    ("odd", 0): ["Кто лишний: живность", "Кто лишний: вещи"],
    ("odd", 1): ["Кто лишний: посчитай", "Кто лишний: свойства"],
    ("odd", 2): ["Кто лишний: материал", "Кто лишний: факты"],
    ("ads", 0): ["Реклама: чудо-техника", "Реклама: товары для тела"],
    ("ads", 1): ["Реклама: побочный эффект", "Реклама: после применения"],
    ("ads", 2): ["Реклама: невозможное", "Реклама: абсурдные изобретения"],
}

SPLIT_DESCRIPTIONS = {
    ("rebus", 0): ["Два предмета — одно слово. Запятых нет.", "Вторая половина длиннее первой, смотрите в оба."],
    ("rebus", 1): ["Второй предмет — телега или арка-проход.", "Второй предмет — люк, крючок или жующий рот."],
    ("rebus", 2): ["Одна запятая убирает одну букву.", "Две запятые убирают две буквы. Считайте точно."],
    ("odd", 0): ["Лишний отличается тем, живой он или нет.", "Бытовые предметы и их скрытые свойства."],
    ("odd", 1): ["Считайте ноги, колёса, дырки, зубцы и уровень жидкости.", "Физические свойства: тонет, бьётся, горит."],
    ("odd", 2): ["Материал: лёд, керамика, резина, металл.", "Биология и факты: кто рожает, кто спит, что магнитится."],
    ("ads", 0): ["Пылесосы, тостеры и прочая техника из девяностых.", "Зонты, носки, шапки и прочие странные аксессуары."],
    ("ads", 1): ["Главное — что случилось после применения товара.", "Смотрите на последствия: кого залило, кого унесло."],
    ("ads", 2): ["Товары, которых не существует и не должно.", "Самые безумные изобретения из рекламных пауз."],
}

if __name__ == "__main__":
    pack = build()
    (ROOT / "packs" / "puzzles-party.json").write_text(
        json.dumps(pack, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    total = sum(len(t["questionPool"]) for r in pack["rounds"] for t in r["themes"])
    print("тем:", sum(len(r["themes"]) for r in pack["rounds"]), "карточек:", total)
