#!/usr/bin/env python3
"""Add 50 Shazam-familiar, Deezer-preview tracks to each remaining music theme.

The reverse-play theme is deliberately excluded. Track audio is never downloaded;
only Deezer's own 30-second preview references are used. Each added question carries
25-second cuts at 0s and 5s, plus a metadata-based factual hint.
"""
import argparse
import concurrent.futures
import html
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
BATCH = 'hits-plus-50-final-2026-11'
OLD_BATCHES = {'hits-plus-50-2026-11', 'hits-plus-50-final-2026-11'}
BAD_VERSION = re.compile(r'\b(?:live|demo|acoustic|synthesis|karaoke|instrumental|cover|remix|radio edit|extended mix)\b', re.I)
TRACK_DETAIL_CACHE = {}
TARGET = 50

# Artist-based retrieval deliberately mixes globally recognizable chart staples,
# long-lived hits, and artists explicitly requested by the user. Deezer artist top
# tracks provide a popularity signal; every selected item must also have a preview.
THEMES = {
    'Рок-классика: громкие гитары и большие припевы': {
        'kind': 'rock', 'artists': ['Queen','The Beatles','The Rolling Stones','AC/DC','Nirvana','Bon Jovi','Aerosmith','Guns N\' Roses','Scorpions','Led Zeppelin','Pink Floyd','U2','David Bowie','The Police','Oasis','Fleetwood Mac','Bryan Adams','Europe','The Who','Deep Purple','Metallica','Journey','Toto','Dire Straits','The Cranberries','R.E.M.','The Doors','The Eagles','Elton John','Def Leppard','Van Halen','Foo Fighters']},
    'Русский рок и поп: хиты на родном языке': {
        'kind': 'ru_rock', 'artists': ['Кино','Земфира','Би-2','Сплин','Мумий Тролль','Король и Шут','ДДТ','Звери','Агата Кристи','Наутилус Помпилиус','Чайф','Ария','Ночные Снайперы','Машина времени','Город 312','Руки Вверх!','МакSим','Ёлка','Zivert','Моя Мишель','Дискотека Авария','Винтаж','t.A.T.u.','Градусы','Ленинград','Иванушки International','Алиса','Пилот','Браво','Любэ','Смысловые Галлюцинации','Чиж & Co']},
    'EDM и дабстеп: электронный разгон': {
        'kind': 'electro', 'artists': ['The Prodigy','Skrillex','Avicii','David Guetta','Calvin Harris','The Chemical Brothers','Daft Punk','Swedish House Mafia','Martin Garrix','deadmau5','Tiesto','Armin van Buuren','Darude','Basshunter','Major Lazer','Disclosure','Marshmello','Alan Walker','Benny Benassi','Pendulum','Chase & Status','Knife Party','Zedd','Faithless','Paul Oakenfold','Eric Prydz','Above & Beyond','Dimitri Vegas & Like Mike','Lost Frequencies','Robin Schulz','ATB','Bob Sinclar']},
    'Свежие хиты мировых чартов 2025–2026': {
        'kind': 'fresh', 'artists': []},
    'Ню-метал и рок 2000-х: Rammstein, Limp Bizkit, Linkin Park': {
        'kind': 'nu_metal', 'artists': ['Linkin Park','Limp Bizkit','Rammstein','Korn','System of a Down','Evanescence','Papa Roach','Deftones','Disturbed','Slipknot','P.O.D.','Three Days Grace','Breaking Benjamin','Static-X','Rob Zombie','Crazy Town','Drowning Pool','Seether','Audioslave','Incubus','Rage Against the Machine','Hoobastank','Adema','Coal Chamber','Mudvayne','Orgy','Taproot','Saliva','Trust Company','Alien Ant Farm']},
    'Хип-хоп золотой эры: 90-е и 2000-е': {
        'kind': 'classic_rap', 'artists': ['Eminem','2Pac','The Notorious B.I.G.','Dr. Dre','Snoop Dogg','50 Cent','Jay-Z','N.W.A.','Outkast','Nas','Missy Elliott','Timbaland','DMX','Wu-Tang Clan','Coolio','Fugees','Lauryn Hill','LL Cool J','Beastie Boys','Run-D.M.C.','Busta Rhymes','Nelly','Ludacris','Akon','Black Eyed Peas','The Game','D12','T.I.']},
    'Русский рэп: от классики до сейчас': {
        'kind': 'ru_rap', 'artists': ['Скриптонит','Баста','Каста','Мияги','Эндшпиль','Макс Корж','Oxxxymiron','Noize MC','Гуф','ЛСП','Би-2','Кровосток','Morgenshtern','Баста 40','Мот','Три дня дождя','ATL','Бобу','Хаски','Каспийский Груз','АК-47','Кравц','Джиган','Словетский','Антоха МС','Лок Дог','Тимати','Элджей','PHARAOH','Feduk','Miyagi & Эндшпиль']},
    'Альтернатива и гранж: гитарные хиты': {
        'kind': 'alternative', 'artists': ['Nirvana','Foo Fighters','Radiohead','Green Day','The Smashing Pumpkins','Pearl Jam','Soundgarden','Alice in Chains','The Cranberries','The Offspring','Red Hot Chili Peppers','Muse','The Killers','Oasis','Blur','The White Stripes','The Strokes','Weezer','Placebo','Garbage','Paramore','Arctic Monkeys','Kings of Leon','R.E.M.','Rage Against the Machine','Fall Out Boy','My Chemical Romance','The Cure','Franz Ferdinand','The Black Keys','Evanescence']},
    'Стадионный рок: громкие припевы': {
        'kind': 'stadium', 'artists': ['Queen','Bon Jovi','AC/DC','Journey','Europe','Survivor','Bryan Adams','Scorpions','Guns N\' Roses','Def Leppard','The Rolling Stones','Bruce Springsteen','U2','Aerosmith','Van Halen','Kiss','Toto','Foreigner','Kansas','The Who','Meat Loaf','Phil Collins','Elton John','David Bowie','The Police','Pink Floyd','Dire Straits','Whitesnake','Deep Purple','Boston']},
    'Рэп и хип-хоп: от 90-х до сегодняшнего дня': {
        'kind': 'rap', 'artists': ['Kendrick Lamar','Eminem','Drake','Kanye West','Travis Scott','Snoop Dogg','50 Cent','2Pac','The Notorious B.I.G.','Dr. Dre','Jay-Z','Nicki Minaj','Doja Cat','Cardi B','Post Malone','Lil Wayne','J. Cole','Tyler, The Creator','A$AP Rocky','21 Savage','Macklemore','Outkast','Missy Elliott','Kendrick Lamar','Skriptonit','Lil Peep','6ix9ine','Eminem','Megan Thee Stallion','Ice Cube']},
    'Современный рэп и трэп: новые голоса': {
        'kind': 'modern_rap', 'artists': ['Kendrick Lamar','Drake','Travis Scott','Lil Peep','6ix9ine','Doja Cat','Post Malone','21 Savage','Tyler, The Creator','Lil Uzi Vert','Playboi Carti','Future','Metro Boomin','Central Cee','Juice WRLD','XXXTENTACION','Lil Baby','Gunna','Lil Durk','Don Toliver','A$AP Rocky','Cardi B','Megan Thee Stallion','Ice Spice','Ski Mask the Slump God','Roddy Ricch','Jack Harlow','JID','Baby Keem','Skriptonit','Yeat','Polo G']},
    'Поп на танцполе: диско, синт-поп и EDM': {
        'kind': 'dance_pop', 'artists': ['Rihanna','Lady Gaga','Dua Lipa','Madonna','Britney Spears','Katy Perry','Beyonce','The Weeknd','Calvin Harris','Avicii','Daft Punk','ABBA','Michael Jackson','Whitney Houston','Kylie Minogue','Black Eyed Peas','Shakira','Tate McRae','Sabrina Carpenter','Ariana Grande','Tyla','Zivert','t.A.T.u.','Robyn','Cascada','LMFAO','Pitbull','David Guetta','Jennifer Lopez','Rihanna']},
    'Соул, R&B и фанк: грув-классика': {
        'kind': 'soul', 'artists': ['Stevie Wonder','Aretha Franklin','Marvin Gaye','Michael Jackson','Prince','Whitney Houston','TLC','Beyonce','Rihanna','Alicia Keys','Adele','Usher','Mary J. Blige','Etta James','James Brown','Earth, Wind & Fire','Chic','The Temptations','The Supremes','Janet Jackson','Sade','Amy Winehouse','Lauryn Hill','Bruno Mars','The Weeknd','Teddy Pendergrass','Diana Ross','Lionel Richie','Otis Redding','Sam Cooke']},
    'Инди-поп и альтернатива: свежие имена': {
        'kind': 'indie', 'artists': ['Tame Impala','The 1975','Djo','Lorde','Lana Del Rey','The xx','Clairo','Mitski','Arctic Monkeys','Florence + The Machine','Glass Animals','Hozier','M83','Vampire Weekend','The Killers','Imagine Dragons','Cage the Elephant','The Neighbourhood','Teddy Swims','Ravyn Lenae','Olivia Dean','sombr','Lola Young','Noah Kahan','Myles Smith','Alex Warren','Benson Boone','Chappell Roan','Gracie Abrams','Billie Eilish','Sabrina Carpenter']},
    'Тяжёлый рок и ню-метал: громче гитар': {
        'kind': 'heavy', 'artists': ['Metallica','Iron Maiden','Black Sabbath','Judas Priest','Slayer','Pantera','System of a Down','Slipknot','Rammstein','Korn','Megadeth','Motörhead','Disturbed','Linkin Park','Limp Bizkit','Avenged Sevenfold','Bring Me the Horizon','Ghost','Deftones','Sepultura','Tool','Five Finger Death Punch','Alice in Chains','Soundgarden','Rob Zombie','Ozzy Osbourne','Rage Against the Machine','Scorpions','AC/DC','Nirvana']},
    'Поп-хиты мирового радио: танцы и электроника': {
        'kind': 'pop', 'artists': ['Rihanna','The Weeknd','Taylor Swift','Dua Lipa','Sabrina Carpenter','Lady Gaga','Katy Perry','Ariana Grande','Bruno Mars','Ed Sheeran','Billie Eilish','Beyonce','Shakira','Adele','Justin Bieber','Michael Jackson','Madonna','Whitney Houston','Coldplay','Avicii','Calvin Harris','Eminem','Kendrick Lamar','RAYE','Tate McRae','Tyla','Miley Cyrus','OneRepublic','Backstreet Boys','ABBA','Britney Spears']},
}

TEXTS = {
    'rock':'Узнай рок-группу и песню по 25-секундному фрагменту.',
    'ru_rock':'Узнай русскоязычного исполнителя и песню по 25-секундному фрагменту.',
    'electro':'Узнай электронного артиста и трек по 25-секундному фрагменту.',
    'fresh':'Узнай исполнителя и свежий хит по 25-секундному фрагменту.',
    'nu_metal':'Узнай группу и рок-хит нулевых по 25-секундному фрагменту.',
    'classic_rap':'Узнай рэп-артиста и трек золотой эры хип-хопа по 25-секундному отрывку.',
    'ru_rap':'Узнай русского рэп-исполнителя и трек по 25-секундному отрывку.',
    'alternative':'Узнай альтернативную группу и песню по 25-секундному фрагменту.',
    'stadium':'Узнай стадионный рок-хит по 25-секундному фрагменту.',
    'rap':'Назови рэп-артиста и трек по 25-секундному отрывку.',
    'modern_rap':'Узнай современного рэп-исполнителя и трек по 25-секундному отрывку.',
    'dance_pop':'Узнай танцевальный поп-хит и исполнителя по 25-секундному фрагменту.',
    'soul':'Узнай исполнителя и соул/R&B-хит по 25-секундному фрагменту.',
    'indie':'Узнай инди-исполнителя и песню по 25-секундному фрагменту.',
    'heavy':'Узнай метал-группу и тяжёлый рок-хит по 25-секундному фрагменту.',
    'pop':'Узнай исполнителя и мировой поп-хит по 25-секундному фрагменту.',
}


def api(url):
    last_error = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent':'Mozilla/5.0 party-music-catalog/1.0'})
            with urllib.request.urlopen(req, timeout=25) as r:
                data = json.load(r)
            if isinstance(data, dict) and data.get('error'):
                last_error = RuntimeError(str(data['error']))
                time.sleep(.5 * (attempt + 1))
                continue
            return data
        except Exception as exc:
            last_error = exc
            time.sleep(.5 * (attempt + 1))
    if last_error:
        raise last_error
    return {}


def artist_id(name):
    data = api('https://api.deezer.com/search/artist?limit=10&q=' + urllib.parse.quote(name))
    hits = data.get('data', [])
    want = re.sub(r'[^a-z0-9а-яё]+',' ',name.casefold()).strip()
    for item in hits:
        got = re.sub(r'[^a-z0-9а-яё]+',' ',item.get('name','').casefold()).strip()
        if got == want:
            return item['id'], item['name']
    # Do not silently substitute an unrelated first search result. Allow only
    # straightforward spelling variants after the exact match attempt.
    fuzzy = []
    for item in hits:
        got = re.sub(r'[^a-z0-9а-яё]+',' ',item.get('name','').casefold()).strip()
        if len(want) >= 4 and (want in got or got in want):
            fuzzy.append((abs(len(got)-len(want)), item))
    if fuzzy:
        item = min(fuzzy, key=lambda pair: pair[0])[1]
        return item['id'], item['name']
    return None, name


def track_key(item):
    return str(item.get('id') or '')


def release_details(item):
    tid = str(item.get('id') or '')
    year = str(item.get('release_date') or '')[:4]
    album = (item.get('album') or {}).get('title') or ''
    if tid in TRACK_DETAIL_CACHE:
        full, cached_year, cached_album = TRACK_DETAIL_CACHE[tid]
        year = year or cached_year
        album = album or cached_album
        item = {**item, **full, 'artist': item.get('artist') or full.get('artist'),
                'album': full.get('album') or item.get('album'),
                'preview': item.get('preview') or full.get('preview'),
                '_seed_artist': item.get('_seed_artist'),
                '_canonical_artist': item.get('_canonical_artist'),
                '_shazam_rank': item.get('_shazam_rank')}
    elif not year or not album:
        try:
            full = api(f"https://api.deezer.com/track/{tid}")
            year = year or str(full.get('release_date') or '')[:4]
            album = album or (full.get('album') or {}).get('title') or ''
            TRACK_DETAIL_CACHE[tid] = (full, year, album)
            item = {**item, **full, 'artist': item.get('artist') or full.get('artist'),
                    'album': full.get('album') or item.get('album'),
                    'preview': item.get('preview') or full.get('preview'),
                    '_seed_artist': item.get('_seed_artist'),
                    '_canonical_artist': item.get('_canonical_artist'),
                    '_shazam_rank': item.get('_shazam_rank')}
        except Exception:
            pass
    return item, year, album


def make_hint(item, year, album, kind):
    title = str(item.get('title') or '')
    album = str(album or '').strip()
    same_title = norm(album) == norm(title) if album else False
    date_is_reissue = bool(re.search(r'remaster|anniversary|deluxe|live|demo|synthesis', str(item.get('title_version') or ''), re.I))
    genre_label = {
        'rock':'гитарного рока', 'ru_rock':'русского рока и поп-рока',
        'electro':'электронной музыки', 'fresh':'мировых чартов',
        'nu_metal':'ню-метала и рока нулевых', 'classic_rap':'хип-хопа 90-х и 2000-х',
        'ru_rap':'русского рэпа', 'alternative':'альтернативного рока и гранжа',
        'stadium':'стадионного рока', 'rap':'хип-хопа', 'modern_rap':'современного рэпа',
        'dance_pop':'танцевального попа', 'soul':'соула и R&B', 'indie':'инди-попа',
        'heavy':'тяжёлого рока', 'pop':'мирового попа',
    }.get(kind, 'популярной музыки')
    if album and not same_title:
        if year and not date_is_reissue:
            return f'Подсказка: запись вышла в {year} году и вошла в альбом «{album}»; это ориентир по эпохе и дискографии.'
        return f'Подсказка: песня вошла в альбом «{album}» — название альбома поможет сузить поиск.'
    if year and not date_is_reissue:
        return f'Подсказка: это хит {year} года из направления {genre_label}; попробуй вспомнить звучание и песни этой эпохи.'
    return f'Подсказка: это узнаваемый трек из направления {genre_label}; вслушайся в темп, инструменты и характерный припев.'


def fetch_artist_tracks(names):
    resolved = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(artist_id, n): n for n in names}
        for fut in concurrent.futures.as_completed(futures):
            name = futures[fut]
            try:
                ident, canonical = fut.result()
                if ident:
                    resolved.append((name, ident, canonical))
                else:
                    print('No exact Deezer artist result:', name)
            except Exception as e:
                print('Artist search failed:', name, str(e)[:120])
    tracks = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        future_map = {pool.submit(api, f'https://api.deezer.com/artist/{ident}/top?limit=100'): (seed, canonical)
                      for seed, ident, canonical in resolved}
        for fut in concurrent.futures.as_completed(future_map):
            seed, canonical = future_map[fut]
            try:
                for item in fut.result().get('data', []):
                    if item.get('preview'):
                        item = dict(item)
                        item['_seed_artist'] = seed
                        item['_canonical_artist'] = canonical
                        tracks.append(item)
            except Exception as e:
                print('Artist top failed:', canonical, str(e)[:120])
    return tracks


def fetch_fresh_tracks():
    found = {}
    # Current chart feeds are combined; exact 2025/2026 releases are checked below.
    for genre in [0, 132, 116, 152, 113, 106, 165, 85, 464]:
        try:
            for item in api(f'https://api.deezer.com/chart/{genre}/tracks?limit=300').get('data', []):
                if item.get('preview'):
                    found[str(item['id'])] = item
        except Exception as e:
            print('Chart warning', genre, str(e)[:100])
    candidates = list(found.values())
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        futures = {pool.submit(release_details, item): item for item in candidates}
        result = []
        for fut in concurrent.futures.as_completed(futures):
            try:
                item, year, album = fut.result()
                if year in {'2025','2026'}:
                    item = dict(item); item['_year'] = year; item['_album_title'] = album
                    result.append(item)
            except Exception:
                pass
    # Keep the current chart ordering where available; later stable sort breaks ties by id.
    chart_order = {ident:i for i,ident in enumerate(found)}
    result.sort(key=lambda x: chart_order.get(str(x['id']), 10**9))
    return result


def norm(s):
    return re.sub(r'[^\w]+',' ',str(s or '').casefold()).strip()


def song_signature(artist, title):
    title = re.sub(r'\s*\((?:live|demo|acoustic|remaster(?:ed)?|remix|radio edit|extended mix)[^)]*\)\s*$', '', str(title), flags=re.I)
    title = re.sub(r'\s*\[(?:live|demo|acoustic|remaster(?:ed)?|remix|radio edit|extended mix)[^]]*\]\s*$', '', title, flags=re.I)
    return norm(artist), norm(title)


def answer_parts(answer):
    match = re.match(r'^(.*?)\s+—\s+«(.*?)»', str(answer or ''))
    return (match.group(1), match.group(2)) if match else ('', str(answer or ''))


def fetch_shazam_ranks():
    """Read Russia's current Shazam Top 200 and use it as a ranking boost."""
    url = 'https://kworb.net/charts/shazam/ru.html'
    req = urllib.request.Request(url, headers={'User-Agent':'Mozilla/5.0 party-music-catalog/1.0'})
    with urllib.request.urlopen(req, timeout=30) as response:
        page = response.read().decode('utf-8', 'replace')
    ranks = {}
    for row in re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.I | re.S):
        cells = re.findall(r'<td[^>]*>(.*?)</td>', row, re.I | re.S)
        if len(cells) < 3:
            continue
        pos = re.sub(r'<[^>]+>', '', cells[0]).strip()
        label = html.unescape(re.sub(r'<[^>]+>', '', cells[2])).strip()
        m = re.match(r'^(\d+)\s+(.+?)\s*[-–]\s*(.+)$', pos + ' ' + label)
        if not m:
            # The position is in the first cell; keep the title/artist extraction separate.
            try:
                position = int(pos)
            except ValueError:
                continue
            parts = re.split(r'\s+[-–]\s+', label, maxsplit=1)
            if len(parts) != 2:
                continue
            artist, title = parts
        else:
            position, artist, title = int(m.group(1)), m.group(2), m.group(3)
        ranks[(norm(artist), norm(title))] = int(position)
    return ranks


def mark_shazam_tracks(tracks, ranks):
    for item in tracks:
        artist = norm((item.get('artist') or {}).get('name', ''))
        title = norm(item.get('title', ''))
        rank = ranks.get((artist, title))
        if rank is None:
            # Deezer versions often add a remaster suffix absent from Shazam.
            for (a, t), pos in ranks.items():
                if a == artist and (title.startswith(t + ' ') or t.startswith(title + ' ')):
                    rank = pos
                    break
        item['_shazam_rank'] = rank if rank is not None else 10000
    tracks.sort(key=lambda x: (x.get('_shazam_rank', 10000), -int(x.get('rank') or 0)))
    return tracks


def current_theme_ids(theme):
    return {str(q.get('audio','')).split(':',1)[1] for q in theme.get('questionPool',[])
            if str(q.get('audio','')).startswith('deezer:')}


def get_group(q):
    return str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--target', type=int, default=TARGET)
    parser.add_argument('--refresh', action='store_true', help='replace the completed batch with a freshly selected set')
    args = parser.parse_args()
    packs = [json.loads(p.read_text(encoding='utf-8')) for p in PACKS]
    if not args.refresh:
        complete = True
        for theme_name in THEMES:
            targets = [t for data in packs for r in data.get('rounds',[]) for t in r.get('themes',[]) if t.get('name') == theme_name]
            for theme in targets:
                count = len({get_group(q) for q in theme.get('questionPool',[]) if q.get('catalogBatch') == BATCH})
                if count < args.target:
                    complete = False
        if complete:
            print(f'All remaining-theme batches are already complete ({args.target} groups each); no files changed.')
            return
    for p in packs:
        for rnd in p.get('rounds', []):
            for theme in rnd.get('themes', []):
                if theme.get('name') != 'Музыка наоборот: угадай хит в реверсе':
                    theme['questionPool'] = [q for q in theme.get('questionPool', []) if q.get('catalogBatch') not in OLD_BATCHES]
    for p in packs:
        names = {t['name'] for r in p.get('rounds',[]) for t in r.get('themes',[])}
        if 'Музыка наоборот: угадай хит в реверсе' not in names:
            print('Warning: reverse-play theme not found in this pack')

    artist_names = sorted({a for info in THEMES.values() for a in info['artists']})
    print(f'Resolving {len(artist_names)} curated artists via Deezer…')
    all_artist_tracks = fetch_artist_tracks(artist_names)
    try:
        shazam_ranks = fetch_shazam_ranks()
        all_artist_tracks = mark_shazam_tracks(all_artist_tracks, shazam_ranks)
        print(f'Russia Shazam Top 200 ranking signal loaded ({len(shazam_ranks)} songs).')
    except Exception as exc:
        print('Shazam chart unavailable; fall back to Deezer artist popularity:', str(exc)[:150])
    fresh = fetch_fresh_tracks()
    print(f'Fetched {len(all_artist_tracks)} previewable artist-top entries; {len(fresh)} exact 2025–2026 chart entries.')

    # Union existing groups across the two packs, so the same theme gets identical additions.
    selected_by_theme = {}
    for theme_name, info in THEMES.items():
        targets = []
        for p in packs:
            th = next((t for r in p.get('rounds',[]) for t in r.get('themes',[]) if t['name']==theme_name), None)
            if th:
                targets.append(th)
        if not targets:
            print('Theme absent from both packs:', theme_name)
            continue
        existing = set()
        existing_songs = set()
        for th in targets:
            existing.update(current_theme_ids(th))
            for q in th.get('questionPool', []):
                if q.get('audioType') == 'music':
                    artist0, title0 = answer_parts(q.get('answer'))
                    existing_songs.add(song_signature(artist0, title0))
        done = set()
        for th in targets:
            for q in th.get('questionPool',[]):
                if q.get('catalogBatch') == BATCH:
                    done.add(get_group(q))
        if len(done) >= args.target:
            print(f'{theme_name}: batch already complete ({len(done)}).')
            continue
        need = args.target - len(done)
        if info['kind'] == 'fresh':
            pool = fresh
        else:
            pool = all_artist_tracks
        # Preserve catalog's popularity order as much as the asynchronous harvest allows.
        chosen, seen, seen_songs, per_artist = [], set(existing), set(existing_songs), {}
        for raw in pool:
            tid = track_key(raw)
            if not tid or tid in seen:
                continue
            title = str(raw.get('title') or '').strip()
            artist = str((raw.get('artist') or {}).get('name') or '').strip()
            version = str(raw.get('title_version') or '')
            if not title or not artist or raw.get('readable') is False or BAD_VERSION.search(version):
                continue
            sig = song_signature(artist, title)
            if sig in seen_songs:
                continue
            if info['kind'] != 'fresh':
                # All non-fresh categories are constrained to their curated artist roster.
                seed = str(raw.get('_seed_artist') or '')
                if seed not in info['artists']:
                    continue
            if info['kind'] == 'fresh':
                year = raw.get('_year') or str(raw.get('release_date') or '')[:4]
                if year not in {'2025','2026'}:
                    continue
            elif info['kind'] in {'classic_rap','nu_metal'}:
                raw, year, _album = release_details(raw)
                try:
                    year_number = int(year[:4])
                except (ValueError, TypeError):
                    continue
                if info['kind'] == 'classic_rap' and not (1990 <= year_number <= 2009):
                    continue
                if info['kind'] == 'nu_metal' and not (1998 <= year_number <= 2012):
                    continue
            artist_key = norm(artist)
            # Limit any one lead performer so each 50-track pool stays varied.
            cap = 8 if info['kind'] != 'fresh' else 3
            if per_artist.get(artist_key,0) >= cap:
                continue
            seen.add(tid); seen_songs.add(sig); per_artist[artist_key] = per_artist.get(artist_key,0)+1
            chosen.append(raw)
            if len(chosen) >= need:
                break
        if len(chosen) < need:
            print(f'INSUFFICIENT {theme_name}: found {len(chosen)}/{need} additional songs.')
            continue
        selected_by_theme[theme_name] = chosen
        print(f'{theme_name}: {len(chosen)} additional groups ready.')

    # Do not write a partial pack: all remaining themes must have a full batch first.
    missing = [n for n in THEMES if any(t.get('name')==n for p in packs for r in p.get('rounds',[]) for t in r.get('themes',[])) and n not in selected_by_theme and not all(
        len({get_group(q) for r in p.get('rounds',[]) for t in r.get('themes',[]) if t.get('name')==n for q in t.get('questionPool',[]) if q.get('catalogBatch')==BATCH}) >= args.target for p in packs)]
    if missing:
        raise SystemExit('No files changed. Need a better/expanded candidate list for: ' + '; '.join(missing))
    if args.dry_run:
        print('Dry run successful: no files changed.')
        return

    for p, path in zip(packs, PACKS):
        for theme_name, chosen in selected_by_theme.items():
            theme = next((t for r in p.get('rounds',[]) for t in r.get('themes',[]) if t.get('name')==theme_name), None)
            if not theme:
                continue
            pool = theme.setdefault('questionPool', [])
            existing = current_theme_ids(theme)
            ordinal = len({get_group(q) for q in pool if q.get('audioType')=='music'})
            for item in chosen:
                tid = str(item['id'])
                if tid in existing:
                    continue
                item, year, album = release_details(item)
                artist = str((item.get('artist') or {}).get('name') or '').strip()
                title = str(item.get('title') or '').strip()
                kind = THEMES[theme_name]['kind']
                hint = make_hint(item, year, album, kind)
                group = f'deezer-song-{tid}'
                common = {
                    'cost': [100,200,300,400,500][ordinal % 5],
                    'text': TEXTS[kind],
                    'answer': f'{artist} — «{title}»',
                    'audio': f'deezer:{tid}',
                    'audioClipSeconds': 25,
                    'audioType': 'music',
                    'audioCredit': 'Deezer · 30-second audio preview',
                    'audioCreditUrl': f'https://www.deezer.com/track/{tid}',
                    'audioLicense': 'Deezer streaming preview',
                    'rotationId': group,
                    'rotationGroup': group,
                    'artistRotationGroup': norm(artist),
                    'hint': hint,
                    'comment': '25-second streaming excerpt from Deezer preview; no local audio copy is included.',
                    'image': '',
                    'catalogBatch': BATCH,
                    'catalogSource': ('Deezer 2025–2026 global charts' if kind == 'fresh' else 'Deezer artist popularity, prioritized against Russia Shazam Top 200'),
                }
                for offset in (0,5):
                    q = dict(common, audioStartSeconds=offset)
                    pool.append(q)
                existing.add(tid); ordinal += 1
        path.write_text(json.dumps(p, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('Wrote all complete batches to both packs. Reverse-play theme was not modified.')

if __name__ == '__main__':
    main()
