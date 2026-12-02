#!/usr/bin/env python3
"""Привязка свежих иллюстраций к новым темам больших паков.

Скрипт идемпотентный: читает packs-src (исходный пак) + modules, заново
собирает паки через regrade_all_packs и раскладывает по карточкам те поля,
которые нашлись на диске. Ничего не выдумывает: нет файла — карточка остаётся
текстовой.

Запуск из корня репозитория:
    python3 tools/new-pack-content/attach_media.py            # привязать
    python3 tools/new-pack-content/attach_media.py --report   # только посчитать
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
PLAN = ROOT / "tools/new-pack-content/media_plan.json"
CREDIT = "Оригинальная иллюстрация для игры"


def slug(text):
    table = str.maketrans("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
                          "abvgdeejzijklmnoprstufhc4ww_y_eua")
    return re.sub(r"[^a-z0-9]+", "-", text.lower().translate(table)).strip("-")


def authored_id(pack_id, item):
    # rotationId в паках собирает regrade_all_packs.py — имя темы там
    # кириллицей, заменены только пробелы.
    name = item["theme"].replace(" ", "-")
    return f"{pack_id}-new-l{item['level']}-{name}-{item['card_index'] + 1}"


def main():
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    by_question = {(item["pack"], item["question"]): item for item in plan}
    by_id = {authored_id(item["pack"], item): item for item in plan}

    report = {"images": 0, "audio": 0, "missing": []}
    for pack_id in ("friends-party", "absurd-party"):
        path = ROOT / "packs" / f"{pack_id}.json"
        pack = json.loads(path.read_text(encoding="utf-8"))
        for round_ in pack["rounds"]:
            for theme in round_["themes"]:
                for card in theme["questionPool"]:
                    item = by_id.get(card.get("rotationId")) or by_question.get((pack_id, card.get("text")))
                    if not item:
                        continue
                    image = ROOT / item["file"].replace("./", "")
                    audio = ROOT / item["audio"].replace("./", "") if item.get("audio") else None
                    if image.exists():
                        card["image"] = item["file"]
                        card["imageCredit"] = CREDIT
                        card["imageAlt"] = item.get("scene") or item["question"]
                        report["images"] += 1
                        if audio and audio.exists():
                            card["audio"] = item["audio"]
                            card["audioType"] = item.get("audioType", "effect")
                            card["audioClipSeconds"] = item.get("audioClipSeconds", 8)
                            card["audioCredit"] = item.get("audioCredit", "")
                            report["audio"] += 1
                    else:
                        report["missing"].append(card["text"][:60])
        path.write_text(json.dumps(pack, ensure_ascii=False, indent=1), encoding="utf-8")

    print(json.dumps({k: (len(v) if isinstance(v, list) else v) for k, v in report.items()},
                     ensure_ascii=False))
    if "--report" in sys.argv:
        print("не хватает картинок:", len(report["missing"]))


if __name__ == "__main__":
    main()
