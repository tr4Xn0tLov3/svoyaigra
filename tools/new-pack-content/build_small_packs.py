#!/usr/bin/env python3
"""Собирает express-party, pop-culture и classic-mix из авторского контента:
3 уровня × 15 тем-сборников × 5 карточек, с ценами по уровню и подсказками,
которые реально помогают, но не выдают ответ.

Запуск из корня репозитория:
    python3 tools/new-pack-content/build_small_packs.py --dry
    python3 tools/new-pack-content/build_small_packs.py
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import classic_mix
import express_party
import pop_culture
from hint_tails import TAILS

ROOT = Path(__file__).resolve().parent.parent.parent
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

SOURCES = {
    "express-party": express_party,
    "pop-culture": pop_culture,
    "classic-mix": classic_mix,
}

PACK_COPY = {
    "express-party": dict(
        title="⚡ Быстрая катка: три уровня, 45 тем-сборников",
        difficulty="Три уровня: разминка → логика и факты → загадки на камбэк",
        description=(
            "225 авторских карточек, три уровня от лёгкого к сложному и по 15 тем-сборников в каждом уровне. "
            "Одна плитка рулетки — одна тема: на разминке еда, животные, транспорт и профессии, в середине — "
            "подвохи, городские легенды и языки, на камбэке — обманки, забытые слова и наука на грани. "
            "Каждая карточка с подсказкой и разбором."
        ),
    ),
    "pop-culture": dict(
        title="🎬 Кино, Игры, Мемы и Музыка: 45 тем-сборников",
        difficulty="Три уровня: игры и мемы → режиссёры и жанры → лор, теории и индустрия",
        description=(
            "225 авторских карточек про игры, кино, сериалы, аниме и сеть, три уровня от лёгкого к сложному "
            "и по 15 тем-сборников в каждом уровне. Одна плитка рулетки — одна тема: от «Кинохитов» до "
            "«Кино: звук и монтаж», от «Мемов и интернета» до «Мемов: глубокие слои»."
        ),
    ),
    "classic-mix": dict(
        title="🏛️ Классический эрудит-микс: 45 тем-сборников",
        difficulty="Три уровня: школьная база → история, наука и литература → философия и рекорды",
        description=(
            "225 авторских карточек для эрудитов, три уровня от лёгкого к сложному и по 15 тем-сборников "
            "в каждом уровне: космос, география, пословицы и быт на разминке, физика и химия с литературой "
            "в середине, философия, психология и инженерия на камбэке."
        ),
    ),
}

ANSWER_WORDS = re.compile(r"[0-9a-zA-Zа-яёА-ЯЁ]+")
STOP = {"the", "and", "of", "for", "a", "an", "in", "on", "to", "de", "la", "le"}


def norm(text):
    return re.sub(r"[^0-9a-zа-яе]", "", text.lower().replace("ё", "е"))


def leaks(answer, hint):
    hint_norm = norm(hint)
    for word in ANSWER_WORDS.findall(answer):
        if len(word) >= 4 and word.lower() not in STOP and norm(word) in hint_norm:
            return word
    return None


def build_theme(theme, level, pack_id):
    tail = TAILS.get(theme["name"])
    if not tail:
        raise SystemExit(f"{pack_id}: нет хвоста подсказки для темы «{theme['name']}»")
    cards = []
    for index, (text, answer, hint, comment) in enumerate(theme["q"]):
        full_hint = hint.strip()
        if len(full_hint) < 20:
            full_hint = f"{full_hint.rstrip('.')}. {tail}"
        word = leaks(answer, full_hint)
        if word:
            raise SystemExit(f"{pack_id} / {theme['name']}: подсказка выдаёт «{word}»: {full_hint}")
        cards.append({
            "cost": COST_TIERS[level - 1][min(index, 4)],
            "text": text,
            "answer": answer,
            "hint": full_hint,
            "comment": comment,
            "difficulty": "standard",
            "rotationId": f"{pack_id}-l{level}-{slug(theme['name'])}-{index + 1}",
        })
    return {
        "name": theme["name"],
        "description": theme["description"],
        "questions": cards,
        "questionPool": [dict(card) for card in cards],
    }


def slug(name):
    table = {
        "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh",
        "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o",
        "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "h", "ц": "c",
        "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    }
    out = "".join(table.get(char, char) for char in name.lower())
    return re.sub(r"[^a-z0-9]+", "-", out).strip("-")


def build_pack(pack_id, module, dry):
    rounds = []
    for level in (1, 2, 3):
        themes = [theme for theme in module.THEMES if theme["level"] == level]
        if len(themes) != 15:
            raise SystemExit(f"{pack_id}: уровень {level} — тем {len(themes)}, нужно 15")
        rounds.append({
            "name": LEVEL_NAMES[level - 1],
            "themes": [build_theme(theme, level, pack_id) for theme in themes],
        })

    path = PACKS / f"{pack_id}.json"
    pack = json.loads(path.read_text(encoding="utf-8"))
    pack["rounds"] = rounds
    pack.update(PACK_COPY[pack_id])
    pack["questionsCount"] = sum(len(t["questionPool"]) for r in rounds for t in r["themes"])
    if not dry:
        path.write_text(json.dumps(pack, ensure_ascii=False, indent=1), encoding="utf-8")
    names = [[t["name"] for t in r["themes"]] for r in rounds]
    print(f"{pack_id}: {pack['questionsCount']} карточек, тем по уровням "
          f"{[len(n) for n in names]}, пересечений {len(set(names[0]) & set(names[1])) + len(set(names[1]) & set(names[2]))}")
    return pack


def main():
    dry = "--dry" in sys.argv
    only = [arg for arg in sys.argv[1:] if not arg.startswith("--")]
    for pack_id, module in SOURCES.items():
        if only and pack_id not in only:
            continue
        build_pack(pack_id, module, dry)
    if dry:
        print("(dry run — файлы не изменены)")


if __name__ == "__main__":
    main()
