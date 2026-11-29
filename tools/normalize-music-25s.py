#!/usr/bin/env python3
"""Normalize all non-reverse music questions to real 25-second clips and hints."""
import concurrent.futures
import json
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / 'packs/friends-party.json', ROOT / 'packs/absurd-party.json']
REVERSE_THEME = 'Музыка наоборот: угадай хит в реверсе'
# The three original local files are only 12 seconds. Use matching Deezer previews
# for these public-domain compositions rather than reporting a false 25-second clip.
REPLACE_SHORT_OPEN = {
    'Moonlight Sonata': ('923175682', 'Ludwig van Beethoven — «Moonlight Sonata»'),
    'In the Hall of the Mountain King': ('67343982', 'Berliner Philharmoniker — «Peer Gynt Suite No. 1, Op. 46: IV. In the Hall of the Mountain King»'),
    'Flight of the Bumblebee': ('142428239', 'London Symphony Orchestra — «Flight Of The Bumble Bee - Rimsky-Korsakov»'),
}
LOCAL_HINTS = {
    'Happy Birthday to You': 'Традиционная мелодия, которую исполняют на днях рождения; она известна во множестве языковых версий.',
    'Auld Lang Syne — traditional melody': 'Шотландская песня о старых друзьях и прошедших временах; её часто поют в новогоднюю ночь.',
    'Daisy Bell': 'Песня 1892 года, позже ставшая знаменитой как первая песня, синтезированная компьютером в фильме «2001: Космическая одиссея».',
    'Amazing Grace': 'Христианский гимн XVIII века; его текст написал бывший капитан работоргового судна Джон Ньютон.',
    'Moonlight Sonata': 'Это популярное название первой части фортепианной сонаты № 14 Бетховена; она начинается медленным триольным рисунком.',
    'In the Hall of the Mountain King': 'Оркестровая пьеса Грига из музыки к драме Ибсена «Пер Гюнт»; темп и напряжение постепенно нарастают.',
    'Flight of the Bumblebee': 'Виртуозный оркестровый эпизод из оперы Римского-Корсакова «Сказка о царе Салтане»; его выдают стремительные пассажи.',
    'Swing Has Swung': 'Это короткая лицензированная пьеса в свинговой манере: прислушайся к качающемуся ритму и духовому настроению.',
    'Speakeasy': 'Подсказка к стилю: название отсылает к тайным барам эпохи сухого закона, а аранжировка звучит как ретро-джаз.',
    'Strollin’ Cat': 'Небольшая инструментальная пьеса с кошачьим названием и лёгкой джазовой походкой; отметь её расслабленный свинг.',
    'Rockapalooza!': 'Лицензированный инструментальный рок-трек; ищи характерный гитарный рифф и концертную энергетику.',
    'Dance Dubber': 'Электронный танцевальный инструментал Джейсона Шоу; ориентируйся на клубный бит и синтезаторный грув.',
    'Occupy the Dance Floor': 'Ещё один инструментальный танцевальный трек Джейсона Шоу; подсказка — прямой клубный пульс и синтезаторная фактура.',
}


def api_track(track_id):
    url = f'https://api.deezer.com/track/{track_id}'
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent':'Mozilla/5.0 party-music-catalog/1.0'})
            with urllib.request.urlopen(req, timeout=25) as response:
                item = json.load(response)
            if item.get('error'):
                last = RuntimeError(str(item['error']))
                time.sleep(.5 * (attempt + 1))
                continue
            return item
        except Exception as exc:
            last = exc
            time.sleep(.5 * (attempt + 1))
    raise last


def norm(value):
    return re.sub(r'[^\w]+', ' ', str(value or '').casefold()).strip()


def make_hint(item, theme_name):
    title = str(item.get('title') or '')
    year = str(item.get('release_date') or '')[:4]
    album = str((item.get('album') or {}).get('title') or '').strip()
    if album and norm(album) != norm(title) and year:
        return f'Подсказка: запись вышла в {year} году и вошла в альбом «{album}» — это ориентир по эпохе и дискографии.'
    if album and norm(album) != norm(title):
        return f'Подсказка: песня вошла в альбом «{album}»; название релиза поможет сузить поиск.'
    if year:
        return f'Подсказка: используй год релиза — {year}; он помогает отнести звучание к правильной музыкальной эпохе.'
    return f'Подсказка: прислушайся к жанровым маркерам темы «{theme_name}» и к самому узнаваемому инструментальному или вокальному ходу.'


def local_duration(audio):
    path = (ROOT / str(audio).removeprefix('./')).resolve()
    try:
        import soundfile as sf
        return float(sf.info(path).duration)
    except Exception:
        try:
            from mutagen.mp4 import MP4
            return float(MP4(path).info.length)
        except Exception:
            return 0.0


def main():
    packs = [json.loads(path.read_text(encoding='utf-8')) for path in PACKS]
    reverse_before = []
    wanted_ids = set()
    for pack in packs:
        reverse = [t for r in pack.get('rounds',[]) for t in r.get('themes',[]) if t.get('name') == REVERSE_THEME]
        reverse_before.append(json.dumps(reverse, ensure_ascii=False, sort_keys=True))
        for rnd in pack.get('rounds',[]):
            for theme in rnd.get('themes',[]):
                if theme.get('name') == REVERSE_THEME:
                    continue
                for q in theme.get('questionPool',[]):
                    audio = str(q.get('audio',''))
                    if audio.startswith('deezer:') and not q.get('hint'):
                        wanted_ids.add(audio.split(':',1)[1])
    print(f'Looking up metadata for {len(wanted_ids)} tracks without an existing clue…')
    metadata = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(api_track, tid): tid for tid in wanted_ids}
        for future in concurrent.futures.as_completed(futures):
            tid = futures[future]
            try:
                metadata[tid] = future.result()
            except Exception as exc:
                print('Metadata warning', tid, str(exc)[:100])

    updated_local = set()
    for pack in packs:
        for rnd in pack.get('rounds',[]):
            for theme in rnd.get('themes',[]):
                if theme.get('name') == REVERSE_THEME:
                    continue
                pool = theme.get('questionPool',[])
                variants_by_group = {}
                for q in pool:
                    if q.get('audioType') == 'music':
                        group = str(q.get('rotationGroup') or q.get('rotationId') or q.get('musicId') or q.get('audio'))
                        variants_by_group.setdefault(group,[]).append(q)
                for group, variants in variants_by_group.items():
                    variants.sort(key=lambda q: (int(q.get('audioStartSeconds') or 0), str(q.get('audio',''))))
                    answer = str(variants[0].get('answer') or '')
                    # Substitute only the three short local open clips; reversed copies are separate files.
                    mapped = next((v for k,v in REPLACE_SHORT_OPEN.items() if k.casefold() in answer.casefold()), None)
                    if mapped and not str(variants[0].get('audio','')).startswith('deezer:'):
                        track_id, canonical_answer = mapped
                        for q in variants:
                            q['audio'] = f'deezer:{track_id}'
                            q['answer'] = canonical_answer
                            q['audioCredit'] = 'Deezer · 30-second audio preview'
                            q['audioCreditUrl'] = f'https://www.deezer.com/track/{track_id}'
                            q['audioLicense'] = 'Deezer streaming preview'
                            q['comment'] = '25-second streaming excerpt from a Deezer preview; no local audio copy is included.'
                        updated_local.add(answer)
                    # All non-reverse music snippets now play 25 seconds. Local sources are
                    # checked for actual duration; never set a clip longer than its file.
                    audio = str(variants[0].get('audio',''))
                    if audio.startswith('deezer:'):
                        clip_seconds = 25
                        start_options = (0, 5)
                    else:
                        duration = local_duration(audio)
                        clip_seconds = 25 if duration >= 24.99 else int(duration)
                        # A local 25-second file supports a 25-second clip only from 0s;
                        # use the alternate 5–30s window only when the source is >=30s.
                        start_options = (0, 5) if duration >= 29.99 else (0,)
                    for idx, q in enumerate(variants):
                        q['audioClipSeconds'] = clip_seconds
                        q['audioStartSeconds'] = start_options[idx % len(start_options)] if clip_seconds == 25 else min(start_options[idx % len(start_options)], max(0, clip_seconds-1))
                        text = str(q.get('text') or '')
                        q['text'] = re.sub(r'15[- ]секундн', '25-секундн', text, flags=re.I)
                        q['text'] = q['text'].replace('15-second', '25-second').replace('15 seconds', '25 seconds')
                        if not q.get('hint'):
                            local_hint = next((v for k,v in LOCAL_HINTS.items() if k.casefold() in answer.casefold()), None)
                            if local_hint:
                                q['hint'] = local_hint
                            elif audio.startswith('deezer:'):
                                tid = audio.split(':',1)[1]
                                item = metadata.get(tid, {})
                                q['hint'] = make_hint(item, theme.get('name','музыкальная тема'))
                            else:
                                q['hint'] = 'Подсказка: вслушайся в ритм, тембр и характерный музыкальный ход — они помогают определить эпоху и исполнителя.'
                        if 'happy birthday' in answer.casefold() and 'public-domain-happy-birthday' in audio:
                            q['audioCredit'] = 'Alexander Stephens; arrangement/production Hanns Christian Müller; uploader Sselmer'
                            q['audioCreditUrl'] = 'https://commons.wikimedia.org/wiki/File:Happy_birthday.ogg'
                            q['audioLicense'] = 'CC BY-SA 3.0'
                # Keep the question's duration wording coherent after normalization.
                theme['questionPool'] = pool

    for path, pack, before in zip(PACKS, packs, reverse_before):
        reverse_after = [t for r in pack.get('rounds',[]) for t in r.get('themes',[]) if t.get('name') == REVERSE_THEME]
        if json.dumps(reverse_after, ensure_ascii=False, sort_keys=True) != before:
            raise SystemExit(f'Reverse theme changed unexpectedly in {path}; refusing to write.')
    for path, pack in zip(PACKS, packs):
        path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Updated both packs. Replaced short local clips: {sorted(updated_local)}. Reverse theme unchanged.')

if __name__ == '__main__':
    main()
