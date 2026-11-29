#!/usr/bin/env python3
"""Make repeated song titles share the same rotation identity across themes/packs."""
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
REVERSE_THEME = 'Музыка наоборот: угадай хит в реверсе'
NEW_BATCH = 'hits-plus-50-final-2026-11'


def norm(value):
    return re.sub(r'[^\w]+', ' ', str(value or '').casefold()).strip()


def split_answer(answer):
    match = re.match(r'^(.*?)\s+—\s+«(.*?)»', str(answer or ''))
    if match:
        artist, title = match.groups()
        artist = re.split(r'\s+(?:feat(?:uring)?\.?|ft\.?|with)\s+', artist, flags=re.I)[0]
        title = re.sub(r'\s*\((?:clean|explicit version|album version|single version|original version|bonus track|\d{4} remaster|remastered?[^)]*)\)\s*$', '', title, flags=re.I)
        title = re.sub(r'\s*\[(?:clean|explicit version|album version|single version|original version|bonus track|\d{4} remaster|remastered?[^]]*)\]\s*$', '', title, flags=re.I)
        return norm(artist), norm(title)
    return '', norm(answer)


def main():
    packs = [json.loads(path.read_text(encoding='utf-8')) for path in PACKS]
    # Existing, non-batch music groups are authoritative when a fresh edition of the
    # same recording/title is reintroduced under a different Deezer track ID.
    existing = defaultdict(set)
    for pack in packs:
        for rd in pack.get('rounds', []):
            for theme in rd.get('themes', []):
                if theme.get('name') == REVERSE_THEME:
                    continue
                for q in theme.get('questionPool', []):
                    if q.get('audioType') != 'music' or q.get('catalogBatch') == NEW_BATCH:
                        continue
                    sig = split_answer(q.get('answer'))
                    if sig != ('', ''):
                        group = str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))
                        existing[sig].add(group)
    chosen = {sig: next(iter(groups)) for sig, groups in existing.items() if len(groups) == 1}
    changed = 0
    ambiguous = 0
    for pack in packs:
        for rd in pack.get('rounds', []):
            for theme in rd.get('themes', []):
                if theme.get('name') == REVERSE_THEME:
                    continue
                for q in theme.get('questionPool', []):
                    if q.get('audioType') != 'music' or q.get('catalogBatch') != NEW_BATCH:
                        continue
                    sig = split_answer(q.get('answer'))
                    if sig == ('', ''):
                        continue
                    groups = existing.get(sig, set())
                    if len(groups) > 1:
                        ambiguous += 1
                        continue
                    group = chosen.setdefault(sig, str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio')))
                    for field in ('rotationGroup', 'rotationId', 'musicId'):
                        if q.get(field) != group:
                            q[field] = group
                            changed += 1
    for path, pack in zip(PACKS, packs):
        path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Unified fresh-song rotation fields: {changed} field updates; {ambiguous} ambiguous legacy identities left unchanged.')

if __name__ == '__main__':
    main()
