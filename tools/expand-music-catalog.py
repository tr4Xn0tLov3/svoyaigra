#!/usr/bin/env python3
"""Add unique Deezer preview records to both party packs; no audio files are downloaded."""
import concurrent.futures, json, re, unicodedata, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
TARGET = 350
# Deezer chart genre IDs. Selection is balanced after filtering against existing IDs.
GENRES = {
    'rap': [116], 'rock': [152, 464, 85],
    'pop': [132, 113, 106, 165, 197, 84, 144, 169, 466, 129],
}

def norm(s):
    s = unicodedata.normalize('NFKD', str(s)).casefold()
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^\w]+', ' ', s).strip()

def song_title_key(artist, title):
    return (norm(artist), norm(title))

def music_title_keys(data):
    found = set()
    for rd in data['rounds']:
        for theme in rd['themes']:
            for q in theme.get('questionPool', []):
                audio = str(q.get('audio', ''))
                if q.get('audioType') != 'music' and not audio.startswith('deezer:'):
                    continue
                answer = str(q.get('answer', ''))
                if ' — «' in answer:
                    artist, title = answer.split(' — «', 1)
                    found.add(song_title_key(artist, title.split('»', 1)[0]))
    return found

def api(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 music-catalog-maintenance'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

def tracks_in_pack(data):
    """Return the unique song-level rotation identities used by the game."""
    found = {}
    for rd in data['rounds']:
        for theme in rd['themes']:
            for q in theme.get('questionPool', []):
                audio = str(q.get('audio', ''))
                if q.get('audioType') != 'music' and not audio.startswith('deezer:'):
                    continue
                identity = str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or audio)
                found[identity] = (norm(q.get('answer', '')), audio)
    return found

def deezer_ids(data):
    return {int(str(q.get('audio', '')).split(':', 1)[1])
            for rd in data['rounds'] for theme in rd['themes'] for q in theme.get('questionPool', [])
            if (q.get('audioType') == 'music' or str(q.get('audio', '')).startswith('deezer:'))
            and str(q.get('audio', '')).startswith('deezer:')}

base = json.loads(PACKS[0].read_text(encoding='utf-8'))
base_ids = tracks_in_pack(base)
base_deezer_ids = deezer_ids(base)
if len(base_ids) != len(tracks_in_pack(json.loads(PACKS[1].read_text(encoding='utf-8')))):
    raise SystemExit('Music pools differ across packs; refusing to proceed.')
need = TARGET - len(base_ids)
if need <= 0:
    print(f'Already at or above target: {len(base_ids)} song groups')
    raise SystemExit(0)

# Deezer's current global/genre charts provide working streaming previews. This is metadata only.
all_chart = {}
for genre, ids in GENRES.items():
    for gid in ids:
        try:
            for item in api(f'https://api.deezer.com/chart/{gid}/tracks?limit=300').get('data', []):
                if item.get('preview'):
                    all_chart.setdefault(int(item['id']), (item, genre))
        except Exception as e:
            print('Chart fetch warning', gid, e)

# Year-end 2025 chart standouts. Search only to resolve Deezer IDs and usable previews.
# The original artist/title pairing is retained in the search query; results are strict-matched.
year2025 = [
('Alex Warren','Ordinary'),('ROSÉ','APT.'),('Lady Gaga','Die With A Smile'),('Benson Boone','Beautiful Things'),
('Gracie Abrams',"That's So True"),('Lola Young','Messy'),('Billie Eilish','BIRDS OF A FEATHER'),
('Shaboozey','A Bar Song (Tipsy)'),('Teddy Swims','Lose Control'),('Ravyn Lenae','Love Me Not'),
('Kendrick Lamar','luther'),('Chappell Roan','Pink Pony Club'),('sombr','back to friends'),
('Sabrina Carpenter','Manchild'),('Ed Sheeran','Azizam'),('Lady Gaga','Abracadabra'),
('Sabrina Carpenter','Espresso'),('Disco Lines','No Broke Boys'),('Saja Boys','Soda Pop'),
('sombr','undressed'),('Doechii','Anxiety'),('Olivia Dean','Man I Need'),('The Weeknd','Timeless'),
('Tate McRae','Sports Car'),('Bad Bunny','DtMF'),('Drake','NOKIA'),('Kendrick Lamar','Not Like Us'),
('Chappell Roan','Good Luck, Babe!'),('Morgan Wallen','Love Somebody'),('RAYE','WHERE IS MY HUSBAND!'),
('BLACKPINK','JUMP'),('MOLIY','Shake It To The Max (FLY) [Remix]'),('Tyla','Water'),
('Billie Eilish','WILDFLOWER'),('Sabrina Carpenter','Please Please Please'),('Benson Boone','Slow It Down'),
('Tate McRae','greedy'),('Djo','End of Beginning'),('Hozier','Too Sweet'),('Dua Lipa','Houdini'),
('Ariana Grande','we can’t be friends (wait for your love)'),('Myles Smith','Stargazing'),
('Teddy Swims','The Door'),('Shaboozey','Good News'),('Ravyn Lenae','Genius'),
]
# Russian-language repertoire: mix of pop, rock and rap across eras, not just chart tags.
russian = [
('Кино','Группа крови','rock'),('Кино','Звезда по имени Солнце','rock'),('Кино','Перемен','rock'),
('Земфира','Искала','rock'),('Земфира','Ариведерчи','rock'),('Мумий Тролль','Владивосток 2000','rock'),
('Би-2','Полковнику никто не пишет','rock'),('Сплин','Выхода нет','rock'),('Король и Шут','Кукла колдуна','rock'),
('Король и Шут','Лесник','rock'),('ДДТ','Что такое осень','rock'),('Ария','Потерянный рай','rock'),
('Руки Вверх!','Крошка моя','pop'),('t.A.T.u.','Нас не догонят','pop'),('Дискотека Авария','Если хочешь остаться','pop'),
('Звери','Районы-кварталы','rock'),('Градусы','Режиссёр','pop'),('МакSим','Знаешь ли ты','pop'),
('Винтаж','Ева','pop'),('Ёлка','Прованс','pop'),('Zivert','Life','pop'),('Моя Мишель','Зима в сердце','pop'),
('Ленинград','Экспонат','rock'),('Каста','Вокруг шум','rap'),('Баста','Моя игра','rap'),
('Oxxxymiron','Город под подошвой','rap'),('Noize MC','Вселенная бесконечна','rap'),
('Макс Корж','Малый повзрослел','rap'),('Miyagi','Captain','rap'),('ЛСП','Монетка','rap'),
('Элджей','Розовое вино','rap'),('Morgenshtern','Cadillac','rap'),('Би-2','Мой рок-н-ролл','rock'),
('Агата Кристи','Как на войне','rock'),('Ночные Снайперы','31-я весна','rock'),('Мумий Тролль','Медведица','rock'),
]
# Electronic/dubstep additions are explicitly sought; genre charts alone often underrepresent them.
electronic = [
('Skrillex','Bangarang'),('Skrillex','Scary Monsters and Nice Sprites'),('Skrillex','Where Are Ü Now'),
('Knife Party','Bonfire'),('Knife Party','Centipede'),('Zomboy','Nuclear'),('Excision','X Up'),
('Pendulum','Witchcraft'),('Pendulum','Watercolour'),('Chase & Status','Baddadan'),
('Sub Focus','Desire'),('The Prodigy','Breathe'),('The Prodigy','Firestarter'),
('deadmau5','Ghosts ’n’ Stuff'),('Avicii','Levels'),('Calvin Harris','Summer'),
('Darude','Sandstorm'),('Basshunter','Now You’re Gone'),('Major Lazer','Lean On'),
]

def find_pair(pair):
    artist, title = pair[:2]
    want_artist, want_title = norm(artist), norm(title)
    for query in (f'{artist} {title}', f'{title} {artist}'):
        try:
            results = api('https://api.deezer.com/search?limit=50&q=' + urllib.parse.quote(query)).get('data', [])
        except Exception:
            continue
        scored = []
        for x in results:
            if not x.get('preview'):
                continue
            got_title = norm(x.get('title', ''))
            got_artist = norm(x.get('artist', {}).get('name', ''))
            if got_title != want_title:
                # allow common feature/version suffixes while requiring the requested title core
                if not (got_title.startswith(want_title + ' ') or want_title.startswith(got_title + ' ')):
                    continue
            artist_tokens = [w for w in want_artist.split() if len(w) > 2]
            if artist_tokens and not all(w in got_artist for w in artist_tokens):
                continue
            scored.append(x)
        if scored:
            return scored[0]
    return None

# Resolve Russian and electronic candidates concurrently. Keep a song's intended category.
manual = []
searches = [(x, x[2]) for x in russian] + [(x, 'pop') for x in electronic] + [(x, 'pop') for x in year2025]
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    for (pair, genre), item in zip(searches, pool.map(find_pair, [x[0] for x in searches])):
        if item:
            manual.append((item, genre, 'manual'))

# Add curated/cited candidates first, then draw a well-spread mix from genre charts.
candidates = []
seen_ids = set(base_deezer_ids)
seen_groups = set(base_ids)
seen_titles = music_title_keys(base)
for item, genre, origin in manual:
    tid = int(item['id'])
    group = f'deezer-song-{tid}'
    title_key = song_title_key(item.get('artist', {}).get('name', ''), item.get('title', ''))
    if tid not in seen_ids and group not in seen_groups and title_key not in seen_titles:
        seen_ids.add(tid); seen_groups.add(group); seen_titles.add(title_key); candidates.append((item, genre, origin))
chart_buckets = {
    genre: [(tid, item) for tid, (item, tag) in all_chart.items()
            if tag == genre and tid not in seen_ids and f'deezer-song-{tid}' not in seen_groups
            and song_title_key(item.get('artist', {}).get('name', ''), item.get('title', '')) not in seen_titles]
    for genre in ('rap', 'rock', 'pop')
}
# Round-robin the chart genres so a single chart's ordering cannot dominate the additions.
for idx in range(max(map(len, chart_buckets.values()), default=0)):
    for genre in ('rap', 'rock', 'pop'):
        if idx < len(chart_buckets[genre]):
            tid, item = chart_buckets[genre][idx]
            group = f'deezer-song-{tid}'
            title_key = song_title_key(item.get('artist', {}).get('name', ''), item.get('title', ''))
            if tid not in seen_ids and group not in seen_groups and title_key not in seen_titles:
                seen_ids.add(tid); seen_groups.add(group); seen_titles.add(title_key); candidates.append((item, genre, 'Deezer chart'))

# More precisely allocate chart-derived additions by genre while preserving chart order.
# Manual candidates are already at the front and include Russian repertoire, 2025 hits and electronic.
chosen = candidates[:need]
if len(chosen) < need:
    raise SystemExit(f'Only found {len(chosen)} eligible unique preview tracks; need {need}. No files changed.')

# Find target music pools and a usable cost sequence. Pools are the playable rotatable banks.
def find_theme(data, search_text):
    for rd in data['rounds']:
        for th in rd['themes']:
            if search_text in th['name'].lower():
                return th
    raise KeyError(search_text)

target_names = {
    'rock': 'рок-классика', 'rap': 'рэп и хип-хоп', 'pop': 'поп-хиты',
}
question_texts = {
    'rock': 'Узнай рок-группу и песню по 15-секундному фрагменту.',
    'rap': 'Назови рэп-артиста и трек по 15-секундному отрывку.',
    'pop': 'Узнай исполнителя и поп-хит по 15-секундному фрагменту.',
}
# Existing per-pack track IDs are checked again. Assignment to the pool keeps genre identity.
added_by_genre = {'rock': 0, 'rap': 0, 'pop': 0}
for pack_path in PACKS:
    data = json.loads(pack_path.read_text(encoding='utf-8'))
    existing = tracks_in_pack(data)
    existing_audio_ids = deezer_ids(data)
    existing_titles = music_title_keys(data)
    for item, genre, origin in chosen:
        tid = int(item['id'])
        group_id = f'deezer-song-{tid}'
        title_key = song_title_key(item.get('artist', {}).get('name', ''), item.get('title', ''))
        if tid in existing_audio_ids or group_id in existing or title_key in existing_titles:
            continue
        theme = find_theme(data, target_names[genre])
        pool = theme['questionPool']
        cost = [100, 200, 300, 400, 500][len(pool) % 5]
        artist = item.get('artist', {}).get('name', 'Unknown artist')
        title = item.get('title', 'Unknown title')
        q = {
            'cost': cost,
            'text': question_texts[genre],
            'answer': f'{artist} — «{title}»',
            'audio': f'deezer:{tid}',
            'audioStartSeconds': 0,
            'audioClipSeconds': 15,
            'audioType': 'music',
            'audioCredit': 'Deezer · 30-second audio preview',
            'audioCreditUrl': f'https://www.deezer.com/track/{tid}',
            'audioLicense': 'Deezer streaming preview',
            'rotationId': f'deezer-song-{tid}',
            'rotationGroup': f'deezer-song-{tid}',
            'comment': '15-second streaming excerpt from a Deezer preview; no local audio copy is included.',
            'image': ''
        }
        pool.append(q)
        alternate = dict(q)
        alternate['audioStartSeconds'] = 15
        alternate['comment'] = 'Alternate 15-second segment (15–30s) from the same Deezer preview; grouped with the same song for rotation.'
        pool.append(alternate)
        existing[group_id] = (norm(q['answer']), f'deezer:{tid}')
        existing_audio_ids.add(tid)
        existing_titles.add(title_key)
        if pack_path == PACKS[0]:
            added_by_genre[genre] += 1
    pack_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

# Save a source/change note, without implying that a Deezer preview is a redistribution licence.
note = ROOT / 'packs/media/audio/MUSIC-CATALOG-EXPANSION-SOURCES.md'
note.write_text('''# Music catalog expansion sources and handling\n\n- New streaming metadata is drawn from Deezer genre charts (`https://api.deezer.com/chart/{genre_id}/tracks?limit=300`) and track search results. The Deezer chart endpoint is dynamic; it was queried at build time.\n- The 2025 year-end candidates were cross-checked against Global Hits Chart 2025 (`https://globalhitschart.com/year-end/2025/`) and use Deezer IDs/previews when an exact match with preview was available.\n- Russian repertoire and electronic/dubstep-oriented picks were searched individually through Deezer's catalog.\n- Only Deezer track IDs, attribution links and their existing streaming previews are referenced. No preview was downloaded or bundled; this does not grant a right to copy, redistribute, publicly perform, or reverse audio. The Deezer streaming/API terms and applicable rights remain controlling.\n- Each newly cataloged song has two selectable 15-second cuts (0–15s and 15–30s) within the supplied preview. Both cuts share one rotation group, so selecting one excludes the other for that song in a game and song-level rotation remains unique. Reverse-play tasks are unchanged and must only use separately licensed/authorized audio.\n''', encoding='utf-8')
print(json.dumps({'previous_unique_songs': len(base_ids), 'target': TARGET, 'new_songs': len(chosen), 'added_by_genre': added_by_genre, 'total_unique_songs_after': len(base_ids)+len(chosen), 'manual_matches': len(manual), 'chart_candidates': len(all_chart)}, ensure_ascii=False, indent=2))
