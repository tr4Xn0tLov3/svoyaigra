#!/usr/bin/env python3
"""Apply all currently ready Wordshlak cards to both party packs.

The 120-card manifest is validated in full, but only cards marked ready and with
an image on disk are activated. Re-run after each image batch; pools grow safely
from the initial five board cards up to 60 per theme.
"""
import copy, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'tools/wordshlak-pairs.json'
PACK_FILES = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
CARDS = json.loads(MANIFEST.read_text(encoding='utf-8'))

def overlap_len(left, right):
    return max((n for n in range(1, min(len(left), len(right)) + 1)
                if left[-n:].casefold() == right[:n].casefold()), default=0)

if len(CARDS) != 120:
    raise SystemExit(f'Expected a 120-card catalog, found {len(CARDS)}')
for theme_no in (1, 2):
    if sum(c['theme'] == theme_no for c in CARDS) != 60:
        raise SystemExit(f'Theme {theme_no} does not contain exactly 60 manifest cards.')
for c in CARDS:
    n = overlap_len(c['left'], c['right'])
    if not n or c['word'] != c['left'] + c['right'][n:] or c['overlap'] != c['left'][-n:]:
        raise SystemExit(f'Invalid overlap rule in card: {c}')
    if c.get('status') == 'ready' and not (ROOT / c['image'].removeprefix('./')).is_file():
        raise SystemExit(f'Marked ready but image is missing: {c["image"]}')
READY = [c for c in CARDS if c.get('status') == 'ready' and (ROOT / c['image'].removeprefix('./')).is_file()]
# The pool grows as each verified batch is added; rejected/missing images remain pending.
POOLS = {n: [c for c in READY if c['theme'] == n] for n in (1, 2)}
for theme_no, cards in POOLS.items():
    if len(cards) < 5:
        raise SystemExit(f'Theme {theme_no} needs at least five approved images before applying.')
    if len({c['word'] for c in cards}) != len(cards):
        raise SystemExit(f'Theme {theme_no} has duplicate hybrids in its active pool.')
    if len({c['image'] for c in cards}) != len(cards):
        raise SystemExit(f'Theme {theme_no} has duplicate images in its active pool.')

def find_theme(data, name):
    matches = [t for r in data['rounds'] for t in r['themes'] if t['name'] == name]
    if len(matches) != 1:
        raise SystemExit(f'Expected one theme named {name!r}; found {len(matches)}')
    return matches[0]

for pack_path in PACK_FILES:
    data = json.loads(pack_path.read_text(encoding='utf-8'))
    pack_id = data.get('id', 'pack')
    for theme, theme_no in [
        (find_theme(data, 'Шлакоблокунь: угадай гибрид'), 1),
        (find_theme(data, 'Шлакоблокунь: фантастическая фауна'), 2),
    ]:
        cards = POOLS[theme_no]
        board_costs = [int(q.get('cost', (i + 1) * 100)) for i, q in enumerate(theme.get('questions', [])[:5])]
        if len(board_costs) != 5:
            board_costs = [100, 200, 300, 400, 500]
        pool = []
        for i, card in enumerate(cards, 1):
            answer = f'{card["word"].capitalize()} — {card["left"]} + {card["right"]}'
            # Stable identifier: adding later batches must not renumber existing cards.
            image_id = Path(card['image'].removeprefix('./')).stem
            pool.append({
                'cost': 100 * ((i - 1) % 5 + 1),
                'text': 'Что это?',
                'answer': answer,
                'difficulty': card.get('difficulty', 'standard'),
                'image': card['image'],
                'imageCredit': 'Оригинальная иллюстрация для игры',
                'comment': f'Общий фрагмент «{card["overlap"]}» записан один раз: {card["left"]} + {card["right"]}.',
                'rotationId': f'{pack_id}-wordshlak-v6-{theme_no}-{image_id}',
                'rotationGroup': f'{pack_id}-wordshlak-v6-{theme_no}-{image_id}',
            })
        theme['questionPool'] = pool
        theme['questions'] = [dict(pool[i], cost=board_costs[i]) for i in range(5)]
    total_ready = sum(len(cards) for cards in POOLS.values())
    object_ready = len(POOLS[1])
    animal_ready = len(POOLS[2])
    desc = data.get('description', '')
    prefix = desc.split('Две темы «Шлакоблокунь»', 1)[0].rstrip()
    data['description'] = (prefix + ' ' if prefix else '') + (
        f'Две темы «Шлакоблокунь» — словошлаки по правилу общей склейки: '
        f'животные + предметы — {object_ready}/60, животные + животные — {animal_ready}/60 карточек готовы.'
    )
    pool_count = sum(len(t.get('questionPool', t.get('questions', []))) for r in data['rounds'] for t in r['themes'])
    data['description'] = re.sub(r'^\d+ вопросов в пулах\.', f'{pool_count} вопросов в пулах.', data['description'])
    pack_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Applied verified pools: {len(POOLS[1])}/60 animal+object and {len(POOLS[2])}/60 animal+animal cards to {pack_id}')
