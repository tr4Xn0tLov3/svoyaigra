#!/usr/bin/env python3
"""Add 50 distinct, Deezer-hosted karaoke/instrumental previews to both party packs."""
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
TARGET_THEME = 'Караоке-минусовки: пой сам'
TARGET = 50
QUERIES = [
    'karaoke instrumental',
    'karaoke backing track',
    'karaoke instrumental pop songs',
    'karaoke hits instrumental',
    'karaoke version instrumental',
]
KARAOKE_LABELS = {
    'karaoke jam band', 'party tyme karaoke', 'prosound karaoke band',
    'karaoke playback french', 'karaoke playback français',
    'les tubes du karaoke', 'les tubes du karaoké', 'the karaoke studio',
    'country studio crew', 'the karaoke studio band', 'bcsv orchestra',
    'joshua lemon', 'anne caroline joy',
}
ORIGINAL_ARTIST = re.compile(
    r'(?:Originally\s+Performed\s+By|In\s+the\s+Style\s+of|'
    r'Rendu\s+C[eé]l[eè]bre\s+Par|Made\s+Popular\s+By|Famous\s+By)\s+([^\]\)]+)',
    re.I,
)
KARAOKE_MARKER = re.compile(r'\s*(?:—\s*(?:Karaok|Karaoke)|\s*\[(?:Karaok|Karaoke)|\s*\((?:Karaok|Karaoke|Instrumental))', re.I)


def norm(value):
    value = unicodedata.normalize('NFKD', str(value or '')).casefold()
    value = ''.join(c for c in value if not unicodedata.combining(c))
    return re.sub(r'[^\w]+', ' ', value).strip()


def song_key(artist, title):
    return norm(artist), norm(title)


def api(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 music-catalog-maintenance'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def current_track_keys(pack):
    keys = set()
    ids = set()
    for round_data in pack.get('rounds', []):
        for theme in round_data.get('themes', []):
            for question in theme.get('questionPool', []):
                if question.get('audioType') != 'music':
                    continue
                audio = str(question.get('audio', ''))
                if audio.startswith('deezer:'):
                    ids.add(audio.split(':', 1)[1])
                match = re.match(r'^(.+?)\s+—\s+«(.+?)»$', str(question.get('answer', '')))
                if match:
                    keys.add(song_key(match.group(1), match.group(2)))
    return keys, ids


def parse_original(item):
    raw = str(item.get('title') or '').strip()
    source_artist = str((item.get('artist') or {}).get('name') or '').strip()
    if not raw or not source_artist:
        return None
    # Keep this pool genuinely sing-along: exclude ordinary songs returned by a broad search.
    if not re.search(r'karaoke|karaok[eé]|backing\s+track|minus\s+one', raw, re.I):
        return None
    original_match = ORIGINAL_ARTIST.search(raw)
    karaoke_marker = KARAOKE_MARKER.search(raw)
    if original_match:
        artist = original_match.group(1).split(' (', 1)[0].strip(' ]).')
        cut_at = karaoke_marker.start() if karaoke_marker else original_match.start()
        title = raw[:cut_at].strip(' —-([{')
    else:
        if norm(source_artist) in {norm(label) for label in KARAOKE_LABELS}:
            return None
        artist = source_artist
        title = raw[:karaoke_marker.start()].strip(' —-([{') if karaoke_marker else raw
    title = re.sub(r'\s*[\[(].*$', '', title).strip(' —-')
    if not title or not artist or norm(title) in {'karaoke', 'karaoke song', 'instrumental', 'backing track'}:
        return None
    if len(norm(title)) < 3 or len(norm(artist)) < 2:
        return None
    return artist, title


def lead_artist(value):
    value = re.split(r'\s+(?:feat(?:uring)?\.?|ft\.?|with)\s+|\s*&\s*|,|\s+x\s+', value, flags=re.I)[0]
    return norm(value)


base = json.loads(PACKS[0].read_text(encoding='utf-8'))
base_groups, base_ids = current_track_keys(base)
base_rotation_groups = {
    str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))
    for round_data in base.get('rounds', []) for theme in round_data.get('themes', [])
    for q in theme.get('questionPool', []) if q.get('audioType') == 'music'
}
base_theme = next((theme for round_data in base['rounds'] for theme in round_data['themes'] if theme['name'] == TARGET_THEME), None)
if not base_theme:
    raise SystemExit(f'Missing target theme: {TARGET_THEME}')
already_added = {
    str(q.get('rotationGroup') or q.get('rotationId') or q.get('audio'))
    for q in base_theme.get('questionPool', [])
    if q.get('catalogBatch') == 'karaoke-plus-50-2026-11'
}
if len(already_added) >= TARGET:
    print(f'{TARGET_THEME}: batch already applied ({len(already_added)} groups); no files changed.')
    raise SystemExit(0)
existing_theme_ids = {
    str(q.get('audio', '')).split(':', 1)[-1]
    for q in base_theme.get('questionPool', [])
    if str(q.get('audio', '')).startswith('deezer:')
}
existing_theme_keys = set()
for q in base_theme.get('questionPool', []):
    match = re.match(r'^(.+?)\s+—\s+«(.+?)»$', str(q.get('answer', '')))
    if match:
        existing_theme_keys.add(song_key(match.group(1), match.group(2)))

items = {}
for query in QUERIES:
    url = 'https://api.deezer.com/search?' + urllib.parse.urlencode({'q': query, 'limit': 100})
    try:
        for item in api(url).get('data', []):
            if item.get('preview'):
                items.setdefault(str(item.get('id')), item)
    except Exception as error:
        print(f'Warning: Deezer search failed for {query!r}: {error}')

chosen = []
seen_keys = set(base_groups) | existing_theme_keys
seen_ids = set(base_ids) | existing_theme_ids
for item in items.values():
    track_id = str(item.get('id') or '')
    original = parse_original(item)
    if not track_id.isdigit() or not item.get('preview') or not original:
        continue
    artist, title = original
    key = song_key(artist, title)
    if track_id in seen_ids or key in seen_keys:
        continue
    if norm(artist) in {'traditional', 'karaoke', 'karaoke band', 'ballads', 'snow white', 'grease', 'starlight'}:
        continue
    chosen.append((item, artist, title, key))
    seen_ids.add(track_id)
    seen_keys.add(key)
    if len(chosen) == TARGET:
        break

if len(chosen) < TARGET:
    raise SystemExit(f'Only {len(chosen)} new, identifiable karaoke previews found; need {TARGET}. Packs were not modified.')

if '--dry-run' in sys.argv:
    for item, artist, title, _ in chosen:
        print(f"{item['id']}\t{artist}\t{title}")
    print(f'Dry run: {len(chosen)} eligible new karaoke groups; no pack files changed.')
    raise SystemExit(0)

new_questions = []
for item, artist, title, _ in chosen:
    track_id = str(item['id'])
    group = f"song-{re.sub(r'[^a-z0-9а-яё]+', '-', norm(artist)).strip('-')}-{re.sub(r'[^a-z0-9а-яё]+', '-', norm(title)).strip('-')}"
    for start in (0, 5):
        new_questions.append({
            'cost': 100,
            'text': 'Узнай песню по 25-секундной минусовке.',
            'answer': f'{artist} — «{title}»',
            'audioType': 'music',
            'audioStartSeconds': start,
            'audioClipSeconds': 25,
            'audioCredit': 'Deezer · 30-second karaoke/instrumental preview',
            'audioCreditUrl': f'https://www.deezer.com/track/{track_id}',
            'audioLicense': 'Deezer streaming preview',
            'catalogBatch': 'karaoke-plus-50-2026-11',
            'rotationId': group,
            'rotationGroup': group,
            'musicId': group,
            'artistRotationGroup': lead_artist(artist),
            'comment': 'Officially listed karaoke/instrumental version; streamed from Deezer on demand. No audio file is bundled.',
            'audio': f'deezer:{track_id}',
            'image': '',
        })

for pack_path in PACKS:
    pack = json.loads(pack_path.read_text(encoding='utf-8'))
    theme = next((theme for round_data in pack['rounds'] for theme in round_data['themes'] if theme['name'] == TARGET_THEME), None)
    if not theme:
        raise SystemExit(f'{pack_path.name}: missing target theme {TARGET_THEME}')
    theme['questionPool'].extend(new_questions)
    pack_path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

print(json.dumps({
    'theme': TARGET_THEME,
    'added_song_groups': len(chosen),
    'added_question_variants': len(new_questions),
    'total_song_groups_in_catalog': len(base_rotation_groups) + len(chosen),
    'deezers_ids': [str(item['id']) for item, *_ in chosen],
}, ensure_ascii=False, indent=2))
