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
    "rebus": [
        "Что зашифровано? Сложите два предмета в одно слово.",
        "Какое слово получится из этих двух предметов?",
        "Разгадайте ребус: два предмета дают слово.",
        "Что здесь зашифровано?",
    ],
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
# Градация: уровень 1 — разминка, уровень 2 — средний, уровень 3 — сложный.
# В каждом уровне ровно 15 тем, чтобы движок не подмешивал темы соседних уровней.
PLAN = {
    1: [
        ("Ребусы: кот, рак и ком", "rebus", "rebus", [
            "rebus-kotleta-sample", "rebus-rakushka", "rebus-barsuk", "rebus-kompot"]),
        ("Ребусы: живое и шумное", "rebus", "rebus", [
            "rebus-muhomor", "rebus-snegir", "rebus-utkonos", "rebus-nosorog"]),
        ("Ребусы: сад и кухня", "rebus", "rebus", [
            "rebus-vinograd", "rebus-sadovod", "rebus-senoval", "rebus-myasorubka"]),
        ("Ребусы: пар, лёд и рыба", "rebus", "rebus", [
            "rebus-parovoz", "rebus-ledokol", "rebus-rybak", "rebus-vodoprovod"]),
        ("Ребусы: молоко и сено", "rebus", "rebus", [
            "rebus-molokovoz", "rebus-pylesos", "rebus-strelkoza", "rebus-senokos"]),
        ("Кто лишний: живность", "odd", "odd_easy", [
            "odd-sample", "odd-fruits", "odd-floats"]),
        ("Кто лишний: предметы", "odd", "odd_easy", [
            "odd-instruments", "odd-spoon", "odd-eraser"]),
        ("Кто лишний: свет и вода", "odd", "odd_easy", [
            "odd-mirror", "odd-watering", "odd-tomato"]),
        ("Кто лишний: пары и формы", "odd", "odd_easy", [
            "odd-pairs", "odd-bow", "odd-round"]),
        ("Кто лишний: тепло и холод", "odd", "odd_easy", [
            "odd-hot-food", "odd-cold", "odd-sweet"]),
        ("Реклама: чудо-техника", "ads", "ads_easy", [
            "ads-sample", "ads-catvacuum", "ads-toaster-shout"]),
        ("Реклама: одежда и обувь", "ads", "ads_easy", [
            "ads-hat", "ads-rain-boots-flippers", "ads-umbrella-hat", "ads-rope-soap"]),
        ("Реклама: еда и кухня", "ads", "ads_easy", [
            "ads-souppills", "ads-non-melting-ice-cream", "ads-edible-phone"]),
        ("Реклама: гаджеты и вещи", "ads", "ads_easy", [
            "ads-navigationsocks", "ads-cat-alarm", "ads-socks-tv"]),
        ("Реклама: дом и тело", "ads", "ads_easy", [
            "ads-instantbeard", "ads-singingfridge", "ads-capybara-mattress"]),
    ],
    2: [
        ("Ребусы: воз везёт", "rebus", "rebus_hard", [
            "rebus-lesovoz", "rebus-uglevoz", "rebus-vodovoz", "rebus-hlebovoz"]),
        ("Ребусы: в путь", "rebus", "rebus_hard", [
            "rebus-snegohod", "rebus-lunohod", "rebus-marsohod", "rebus-parohod"]),
        ("Ребусы: лазы и хитрости", "rebus", "rebus_hard", [
            "rebus-vodolaz", "rebus-skalolaz", "rebus-kanathod", "rebus-samokat"]),
        ("Ребусы: ремёсла", "rebus", "rebus_hard", [
            "rebus-shepot", "rebus-griboed", "rebus-lovkost", "rebus-musorovoz"]),
        ("Ребусы: море, небо и суп", "rebus", "rebus_hard", [
            "rebus-morehod", "rebus-ledohod", "rebus-rassvet", "rebus-borsh"]),
        ("Кто лишний: посчитай", "odd", "odd_hard", [
            "odd-three-legs", "odd-three-wheel", "odd-button-holes"]),
        ("Кто лишний: вода и вес", "odd", "odd_hard", [
            "odd-sinks", "odd-holds-water", "odd-floats2"]),
        ("Кто лишний: свойства", "odd", "odd_hard", [
            "odd-breaks", "odd-transparent", "odd-wool"]),
        ("Кто лишний: время и звук", "odd", "odd_hard", [
            "odd-day", "odd-noisy", "odd-slow"]),
        ("Кто лишний: природа", "odd", "odd_hard", [
            "odd-thirsty", "odd-land", "odd-tall"]),
        ("Реклама: техника с норовом", "ads", "ads_hard", [
            "ads-self-stirring-pot", "ads-mushroom-spray", "ads-wiperumbrella"]),
        ("Реклама: побочный эффект", "ads", "ads_hard", [
            "ads-alarmpillow", "ads-bouncing-chair", "ads-mice-gloves"]),
        ("Реклама: слишком много", "ads", "ads_hard", [
            "ads-hair-growth-foam", "ads-growing-boots", "ads-growing-sponge"]),
        ("Реклама: странные деликатесы", "ads", "ads_hard", [
            "ads-worm-spaghetti", "ads-instant-soup-cube", "ads-hatch-eggs"]),
        ("Реклама: живые предметы", "ads", "ads_hard", [
            "ads-talking-carpet", "ads-cat-piano", "ads-clockwork-spoon"]),
    ],
    3: [
        ("Ребусы: запятая съедает букву", "rebus", "rebus_comma", [
            "rebus-koster", "rebus-kozel", "rebus-moryak", "rebus-sovok"]),
        ("Ребусы: снова запятая", "rebus", "rebus_comma", [
            "rebus-rybolov", "rebus-kotel", "rebus-balkon"]),
        ("Ребусы: картинка и запятая", "rebus", "rebus_comma", [
            "rebus-stol", "rebus-ugol", "rebus-osel"]),
        ("Кто лишний: материал", "odd", "odd_hard", [
            "odd-metal", "odd-ice-glass", "odd-inflatable"]),
        ("Кто лишний: точный счёт", "odd", "odd_hard", [
            "odd-key-teeth", "odd-petals", "odd-windows", "odd-six-legs"]),
        ("Кто лишний: сюрприз в кадре", "odd", "odd_hard", [
            "odd-doors", "odd-shadow", "odd-not-food"]),
        ("Кто лишний: биология", "odd", "odd_hard", [
            "odd-lays-eggs", "odd-hibernates", "odd-fruit-veg"]),
        ("Кто лишний: магнит и объём", "odd", "odd_hard", [
            "odd-magnet", "odd-half-full", "odd-in-water"]),
        ("Кто лишний: одежда и хвосты", "odd", "odd_hard", [
            "odd-sleeves", "odd-tails", "odd-wings", "odd-cutlery"]),
        ("Реклама: невозможное", "ads", "ads_hard", [
            "ads-teleporting-rug", "ads-mirror-truth", "ads-air-in-jar"]),
        ("Реклама: тело и правда", "ads", "ads_hard", [
            "ads-instant-tan-spray", "ads-growing-beard-comb", "ads-toothpaste-toothbrush"]),
        ("Реклама: полезное и странное", "ads", "ads_hard", [
            "ads-wifi-mushroom", "ads-waterproof-paper", "ads-thermal-slippers"]),
        ("Реклама: чудо-приборы", "ads", "ads_hard", [
            "ads-applause-machine", "ads-sock-shield", "ads-whistling-kettle-alarm"]),
        ("Реклама: живность и запахи", "ads", "ads_hard", [
            "ads-bear-bee-perfume", "ads-hedgehog-comb", "ads-hedgehog-pillow"]),
        ("Реклама: уборка и звуки", "ads", "ads_hard", [
            "ads-self-clean-broom", "ads-chameleon-wallpaper", "ads-squeaky-floor",
            "ads-bread-crumbs-cleaner"]),
    ],
}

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
        for theme_name, family_id, text_kind, files in PLAN[level_idx + 1]:
            texts_src = TEXTS[family_id]
            texts = QUESTION_TEXTS[text_kind]
            theme_id = f"{family_id}-{level_idx + 1}-{len(themes) + 1}"
            pool = []
            for i, base in enumerate(files):
                meta = texts_src[base]
                image = f"./packs/media/images/{FOLDERS[family_id]}/{base}.jpg"
                q = {
                    "cost": level["costs"][0],
                    "text": texts[i % len(texts)],
                    "image": image,
                    "hint": meta["hint"],
                    "answer": meta["answer"],
                    "comment": meta.get("comment") or build_comment(family_id, base, meta),
                    "rotationId": f"{base}-r{level_idx + 1}",
                    "rotationGroup": f"{base}-r{level_idx + 1}",
                }
                if i in (2, 4) and level_idx >= 1:
                    q["modifier"] = MODIFIERS[(i + level_idx + len(files)) % len(MODIFIERS)]
                pool.append(q)
            board = [{**q, "cost": level["costs"][i]} for i, q in enumerate(pool[:5])]
            themes.append({
                "name": theme_name,
                "description": THEME_HINTS[family_id],
                "questions": board,
                "questionPool": pool,
            })
        rounds.append({"name": level["name"], "themes": themes})

    return {
        "id": "puzzles-party",
        "title": "🧩 Ребусы, «Кто лишний?» и безумная реклама",
        "author": "Своя Игра Online",
        "difficulty": "Три уровня: разминка на картинках → счёт и логика → запятые и подвохи",
        "description": (
            "150 авторских карточек в пластилиновом стиле, разложенных по сложности: "
            "уровень 1 — простые ребусы и очевидный лишний предмет, уровень 2 — второй слог в ребусе, "
            "счёт и материал, уровень 3 — запятые, точный счёт и невозможные товары. "
            "15 тем в каждом уровне, у каждой карточки ответ, подсказка и разбор."
        ),
        "rules": (
            "Смотрите на картинку вместе и отвечайте одним словом. "
            "В ребусах запятая после предмета убирает последнюю букву, две запятые — две буквы. "
            "В «Кто лишний?» лишний предмет определяется скрытым свойством: считайте ноги, окна, "
            "лепестки, смотрите на материал и на тень. В рекламе отвечает тот, кто быстрее назовёт товар."
        ),
        "rounds": rounds,
    }


FOLDERS = {"rebus": "rebus", "odd": "odd-one-out", "ads": "ads"}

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
