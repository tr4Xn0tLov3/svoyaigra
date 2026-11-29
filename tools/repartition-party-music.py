#!/usr/bin/env python3
"""Split the friends-party music bank into more genre-led blocks and replace shared non-music themes."""
import concurrent.futures, copy, json, re, time, unicodedata, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRIENDS = ROOT / 'packs/friends-party.json'
ABSURD = ROOT / 'packs/absurd-party.json'
INDEX = ROOT / 'packs/index.json'

OLD_TO_NEW = {
    # Round 1: three shared non-music slots, replaced by music.
    'Эмодзи-ребусы для уставших': 'Русский рок и поп: хиты на родном языке',
    'Антилогика: объяснение найдено': 'EDM и дабстеп: электронный разгон',
    'Реклама для вещей на последнем издыхании': 'Свежие хиты мировых чартов 2025–2026',
    # Round 2: four shared non-music slots.
    'Звери устроились на работу': 'Хип-хоп золотой эры: 90-е и 2000-е',
    'Суперсила с мелким шрифтом': 'Русский рэп: от классики до сейчас',
    'Советы от гения наоборот': 'Альтернатива и гранж: гитарные хиты',
    'Изобретения, которых никто не просил': 'Стадионный рок: громкие припевы',
    # Round 3: five shared non-music slots. Keep both active Shlakoblockun themes.
    'Суд над бытовыми предметами': 'Современный рэп и трэп: новые голоса',
    'Техподдержка абсурда': 'Поп на танцполе: диско, синт-поп и EDM',
    'Стартап за три копейки': 'Соул, R&B и фанк: грув-классика',
    'Инопланетяне спрашивают — ты выкручивайся': 'Инди-поп и альтернатива: свежие имена',
    'Отмазки мирового уровня': 'Тяжёлый рок и ню-метал: громче гитар',
}

SOURCE_THEME = {
    'rock': 'Рок-классика: громкие гитары и большие припевы',
    'metal': 'Ню-метал и рок 2000-х: Rammstein, Limp Bizkit, Linkin Park',
    'rap': 'Рэп и хип-хоп: от 90-х до сегодняшнего дня',
    'pop': 'Поп-хиты мирового радио: танцы и электроника',
}
ELECTRONIC = {'skrillex','knife party','zomboy','excision','pendulum','chase status','sub focus','deadmau5','avicii','calvin harris','darude','basshunter','major lazer','benny benassi','david guetta','the prodigy'}
CLASSIC_RAP = {'2pac','50 cent','dr dre','snoop dogg','the notorious b i g','eminem','fugees','beastie boys','run d m c','coolio','jay z','missy elliott','outkast','q tip','house of pain','rob base','ludacris'}
RUSSIAN_RAP_LATIN = {'miyagi','morgenshtern','noize mc','oxxxymiron','max korzh','гуф','баста','каста','кровосток','макс корж'}
ALT_ROCK = {'nirvana','foo fighters','green day','muse','radiohead','blur','the offspring','red hot chili peppers','the cranberries','paramore','the killers','the white stripes','oasis','kings of leon','deftones','system of a down','the strokes','the kooks','the beaches','babe rainbow','the band camino'}
STADIUM_ROCK = {'queen','bon jovi','bryan adams','ac dc','aerosmith','scorpions','guns n roses','def leppard','van halen','europe','the rolling stones','the police','survivor','bruce springsteen','pink floyd'}
SOUL_RNB = {'tlc','etta james','marvin gaye','soul ii soul','nxworries','bacao rhythm','stevie wonder','sza','beyonce','mary j blige','janet jackson','luther vandross','tinashe','doja cat','the weeknd'}
INDIE_POP = {'djo','myles smith','ravyn lenae','the beaches','babe rainbow','the kooks','sombr','teddy swims','olivia dean','gigi perez','clairo','mitski','noah kahan','lola young','stella lefty','alex warren','benson boone'}
DANCE_POP = {'dua lipa','lady gaga','sabrina carpenter','ariana grande','tate mcrae','katy perry','miley cyrus','britney spears','rihanna','blackpink','moliy','zivert','t a t u','disco lines','major lazer','calvin harris','avicii','daft punk','lmfao','pitbull','shakira'}


def norm(value):
    value = unicodedata.normalize('NFD', str(value or '')).casefold()
    value = ''.join(c for c in value if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9а-яё]+', ' ', value).strip()

def artist_for(q, group):
    answer = str(q.get('answer', ''))
    # Most records are Artist — «Title»; instrumentals may be «Title» — «Artist».
    match = re.search(r'[»”]\s*[—–-]\s*«([^»]+)»', answer)
    leading = re.match(r'^(.+?)\s+[—–-]\s+«', answer)
    raw = match.group(1) if match else (leading.group(1) if leading else '')
    raw = re.split(r'\s+(?:feat(?:uring)?\.?|ft\.?|with)\s+|\s*&\s*|,|\s+x\s+', raw, flags=re.I)[0]
    return norm(raw) or norm(q.get('musicId') or group)

def is_music_pool(theme):
    pool = theme.get('questionPool', [])
    return bool(pool) and all(q.get('audioType') == 'music' for q in pool)

def song_library(data):
    lib = {}
    for rd in data['rounds']:
        for theme in rd['themes']:
            if not is_music_pool(theme):
                continue
            for q in theme['questionPool']:
                group = str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))
                entry = lib.setdefault(group, {'variants': [], 'themes': set(), 'artist': artist_for(q, group), 'artistText': ''})
                entry['themes'].add(theme['name'])
                if q not in entry['variants']:
                    entry['variants'].append(q)
                if not entry['artistText']:
                    entry['artistText'] = str(q.get('answer', '')).split(' — «', 1)[0]
    return lib

def release_year(group, entry):
    deezer_variant = next((q for q in entry['variants'] if str(q.get('audio', '')).startswith('deezer:')), None)
    if not deezer_variant:
        return ''
    audio = str(deezer_variant.get('audio', ''))
    tid = audio.split(':', 1)[1]
    for attempt in range(3):
        try:
            req = urllib.request.Request(f'https://api.deezer.com/track/{tid}', headers={'User-Agent': 'music-catalog-maintenance'})
            data = json.load(urllib.request.urlopen(req, timeout=20))
            return str(data.get('release_date', ''))[:4]
        except Exception:
            time.sleep(.25 * (attempt + 1))
    return ''

friends = json.loads(FRIENDS.read_text(encoding='utf-8'))
absurd = json.loads(ABSURD.read_text(encoding='utf-8'))
absurd_names = {t['name'] for r in absurd['rounds'] for t in r['themes']}
lib = song_library(friends)
if len(lib) < 350:
    raise SystemExit(f'Expected at least the original 350-song rotation bank; found {len(lib)} groups.')
# Make sure only the intended duplicate non-music blocks are replaced, and the fauna themes remain.
for old_name in OLD_TO_NEW:
    if old_name not in absurd_names:
        raise SystemExit(f'Expected shared theme no longer exists in brain pack: {old_name}')

# Fetch release years for Deezer groups in parallel, using IDs only; no audio is downloaded.
ids = [(group, entry) for group, entry in lib.items() if str(entry['variants'][0].get('audio', '')).startswith('deezer:')]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    years = dict(zip((g for g, _ in ids), pool.map(lambda item: release_year(item[0], item[1]), ids)))


def has_cyrillic(text):
    return any('\u0400' <= c <= '\u04ff' for c in str(text))

def from_theme(key):
    return lambda g, e: SOURCE_THEME[key] in e['themes']

# Category selectors use the existing pool's credited artist/genre and the live release dates.
def candidate(group, entry, category):
    a = entry['artist']
    q = next((item for item in entry['variants'] if str(item.get('audio', '')).startswith('deezer:')), None)
    if not q:
        return False
    text = str(q.get('answer', ''))
    has_cyr = has_cyrillic(text)
    rock = SOURCE_THEME['rock'] in entry['themes']
    metal = SOURCE_THEME['metal'] in entry['themes']
    rap = SOURCE_THEME['rap'] in entry['themes']
    pop = SOURCE_THEME['pop'] in entry['themes']
    year = years.get(group, '')
    if category == 'russian_rock': return (rock or pop) and has_cyr
    if category == 'electronic': return a in ELECTRONIC
    if category == 'recent': return year in {'2025','2026'} and a != 'evanescence'
    if category == 'classic_rap': return rap and a in CLASSIC_RAP
    if category == 'russian_rap': return rap and (has_cyr or a in RUSSIAN_RAP_LATIN)
    if category == 'alt_rock': return rock and a in ALT_ROCK
    if category == 'stadium_rock': return rock and a in STADIUM_ROCK
    if category == 'modern_rap': return rap and a not in CLASSIC_RAP
    if category == 'dance_pop': return pop and a in DANCE_POP
    if category == 'soul_rnb': return a in SOUL_RNB
    if category == 'indie_pop': return (rock or pop) and a in INDIE_POP
    if category == 'heavy_rock': return metal
    return False

BLOCKS = [
    ('Русский рок и поп: хиты на родном языке', 'russian_rock'),
    ('EDM и дабстеп: электронный разгон', 'electronic'),
    ('Свежие хиты мировых чартов 2025–2026', 'recent'),
    ('Хип-хоп золотой эры: 90-е и 2000-е', 'classic_rap'),
    ('Русский рэп: от классики до сейчас', 'russian_rap'),
    ('Альтернатива и гранж: гитарные хиты', 'alt_rock'),
    ('Стадионный рок: громкие припевы', 'stadium_rock'),
    ('Современный рэп и трэп: новые голоса', 'modern_rap'),
    ('Поп на танцполе: диско, синт-поп и EDM', 'dance_pop'),
    ('Соул, R&B и фанк: грув-классика', 'soul_rnb'),
    ('Инди-поп и альтернатива: свежие имена', 'indie_pop'),
    ('Тяжёлый рок и ню-метал: громче гитар', 'heavy_rock'),
]

# Build each new block with one track per performer; keep additional excerpt variants
# under the same song group so the app randomizes the cut without counting a new song.
block_pools = {}
block_boards = {}
for name, category in BLOCKS:
    chosen_groups = []
    seen_artists = set()
    for group, entry in lib.items():
        if candidate(group, entry, category) and entry['artist'] not in seen_artists:
            chosen_groups.append(group)
            seen_artists.add(entry['artist'])
    if len(chosen_groups) < 6:
        raise SystemExit(f'{name}: only {len(chosen_groups)} distinct performers; refusing undersized music block.')
    block_boards[name] = chosen_groups[:5]
    pool = []
    for group in chosen_groups:
        entry = lib[group]
        variants = [q for q in entry['variants'] if str(q.get('audio', '')).startswith('deezer:')]
        # Use only licensed-service preview references: one 15-second opening excerpt
        # and one alternate 15-second window from the same Deezer preview.
        base = next((q for q in variants if int(q.get('audioStartSeconds', 0) or 0) == 0), variants[0])
        main = copy.deepcopy(base)
        main['artistRotationGroup'] = entry['artist']
        if str(main.get('audio', '')).startswith('deezer:'):
            main['audioStartSeconds'] = 0
            main['audioClipSeconds'] = 15
        pool.append(main)
        if str(main.get('audio', '')).startswith('deezer:'):
            alternate = copy.deepcopy(main)
            alternate['audioStartSeconds'] = 15
            alternate['comment'] = 'Alternate 15-second excerpt from the same Deezer preview; same artist/song rotation group.'
            pool.append(alternate)
    block_pools[name] = pool

# Apply the 12 replacement themes in-place, keeping the original board sizes/costs.
replaced = 0
for round_data in friends['rounds']:
    for theme in round_data['themes']:
        new_name = OLD_TO_NEW.get(theme['name'])
        if not new_name:
            continue
        old_costs = [int(q.get('cost', 0)) for q in theme.get('questions', [])[:5]]
        if len(old_costs) != 5:
            old_costs = [100,200,300,400,500]
        pool = copy.deepcopy(block_pools[new_name])
        theme['name'] = new_name
        theme['questionPool'] = pool
        theme['questions'] = []
        for i, group in enumerate(block_boards[new_name]):
            variants = [q for q in pool if str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio')) == group]
            question = copy.deepcopy(variants[0])
            question['cost'] = old_costs[i]
            theme['questions'].append(question)
        replaced += 1
if replaced != 12:
    raise SystemExit(f'Expected 12 replacement slots, changed {replaced}.')

# Attach a stable lead-artist key to every music record in both packs; legacy tracks
# without a separate artist label get a stable unique fallback based on their song ID.
for pack_path in (FRIENDS, ABSURD):
    data = friends if pack_path == FRIENDS else absurd
    for rd in data['rounds']:
        for theme in rd['themes']:
            if not is_music_pool(theme):
                continue
            for q in theme['questionPool']:
                group = str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))
                q['artistRotationGroup'] = artist_for(q, group)
            for q in theme.get('questions', []):
                group = str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))
                q['artistRotationGroup'] = artist_for(q, group)
    pack_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

print(json.dumps({'replaced_shared_nonmusic_slots': replaced,
                  'new_music_blocks': {name: {'unique_performers': len({q['artistRotationGroup'] for q in pool}), 'question_variants': len(pool)} for name,pool in block_pools.items()}}, ensure_ascii=False, indent=2))
