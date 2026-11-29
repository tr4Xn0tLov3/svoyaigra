#!/usr/bin/env python3
"""Reuse 50 newly added Deezer karaoke/instrumental masters in the instrumental quiz pool."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
SOURCE_THEME = 'Караоке-минусовки: пой сам'
TARGET_THEME = 'Инструментальные версии: без вокала'
SOURCE_BATCH = 'karaoke-plus-50-2026-11'
TARGET_BATCH = 'instrumental-plus-50-2026-11'
TARGET = 50


def find_theme(pack, name):
    return next((theme for rd in pack['rounds'] for theme in rd['themes'] if theme['name'] == name), None)


def groups(pool, marker):
    result = {}
    for q in pool:
        if q.get('catalogBatch') == marker:
            result.setdefault(str(q.get('rotationGroup') or q.get('rotationId')), []).append(q)
    return result

base = json.loads(PACKS[0].read_text(encoding='utf-8'))
source = find_theme(base, SOURCE_THEME)
target = find_theme(base, TARGET_THEME)
if not source or not target:
    raise SystemExit('Required karaoke/instrumental themes are missing.')
source_groups = groups(source['questionPool'], SOURCE_BATCH)
if len(source_groups) != TARGET:
    raise SystemExit(f'Expected {TARGET} source song groups; found {len(source_groups)}.')
if len(groups(target['questionPool'], TARGET_BATCH)) >= TARGET:
    print(f'{TARGET_THEME}: batch already applied; no files changed.')
    raise SystemExit(0)

new_questions = []
for group_id, variants in source_groups.items():
    by_start = {int(q.get('audioStartSeconds', 0) or 0): q for q in variants}
    for start in (0, 5):
        source_q = by_start.get(start)
        if not source_q:
            continue
        q = dict(source_q)
        q['text'] = 'Назови песню по 25-секундному инструментальному отрывку.'
        q['audioStartSeconds'] = start
        q['audioClipSeconds'] = 25
        q['catalogBatch'] = TARGET_BATCH
        q['comment'] = 'Official Deezer karaoke/instrumental preview streamed on demand; same rotation group as its karaoke edition.'
        new_questions.append(q)
if len(new_questions) != TARGET * 2:
    raise SystemExit(f'Expected two 25-second preview cuts per track; got {len(new_questions)} variants.')

for path in PACKS:
    pack = json.loads(path.read_text(encoding='utf-8'))
    target = find_theme(pack, TARGET_THEME)
    target['questionPool'].extend(new_questions)
    path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

print(f'Added {TARGET} instrumental song groups ({len(new_questions)} cuts) to both packs; rotation groups match karaoke editions.')
