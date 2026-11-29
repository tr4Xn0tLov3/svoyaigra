#!/usr/bin/env python3
"""Refresh non-reversed open/licensed local clips to genuine 25-second excerpts."""
from pathlib import Path
from urllib.request import Request, urlopen
import io
import soundfile as sf
import time

ROOT = Path(__file__).resolve().parents[1]
OPEN = ROOT / 'packs/media/audio/tracks/open'
SOURCES = {
    'public-domain-happy-birthday-clip.ogg': 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Happy_birthday.ogg',
    'public-domain-auld-lang-syne-clip.ogg': 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Auld_Lang_Syne_-_Nelly_Melba_(1905).ogg',
    'public-domain-daisy-bell-clip.ogg': 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Daisy_Bell_sung_by_Edward_M._Favor.ogg',
    'public-domain-amazing-grace-clip.ogg': 'https://upload.wikimedia.org/wikipedia/commons/f/f0/Amazing_Grace_%28USAFB_jazz_vocal%29.ogg',
    'public-domain-moonlight-sonata-clip.ogg': 'https://upload.wikimedia.org/wikipedia/commons/d/d0/Moonlight_Sonata.ogg',
    'public-domain-mountain-king-clip.ogg': 'https://upload.wikimedia.org/wikipedia/commons/b/bb/Musopen_-_In_the_Hall_Of_The_Mountain_King.ogg',
    'public-domain-bumblebee-clip.ogg': 'https://upload.wikimedia.org/wikipedia/commons/7/75/Flight_of_the_Bumblebee_-_Concert_Band_-_United_States_Air_Force_Band_of_the_Rockies.mp3',
    'swing-has-swung-clip.ogg': 'https://www.silvermansound.com/wp-content/uploads/swing-has-swung.mp3',
    'speakeasy-clip.ogg': 'https://www.silvermansound.com/wp-content/uploads/speakeasy.mp3',
    'strollin-cat-clip.ogg': 'https://www.silvermansound.com/wp-content/uploads/strollin-cat.mp3',
    'rockapalooza-clip.ogg': 'https://www.silvermansound.com/wp-content/uploads/rockapalooza.mp3',
    'dance-dubber-clip.ogg': 'https://audionautix.com/Music/DanceDubber.mp3',
    'occupy-the-dance-floor-clip.ogg': 'https://audionautix.com/Music/OccupyTheDanceFloor.mp3',
}

for filename, url in SOURCES.items():
    destination = OPEN / filename
    try:
        if sf.info(destination).duration >= 24.99:
            print(f'{filename}: already 25 seconds; skipped')
            continue
    except Exception:
        pass
    raw = None
    error = None
    for attempt in range(5):
        try:
            req = Request(url, headers={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/132 Safari/537.36'})
            with urlopen(req, timeout=60) as response:
                raw = response.read()
            break
        except Exception as exc:
            error = exc
            time.sleep(2 + attempt * 2)
    if raw is None:
        print(f'{filename}: skipped for now; download failed after retries: {error}')
        continue
    with sf.SoundFile(io.BytesIO(raw)) as source:
        rate = source.samplerate
        if source.frames < 25 * rate:
            raise SystemExit(f'{filename}: source is only {source.frames/rate:.2f}s; no file changed for this item')
        excerpt = source.read(25 * rate, dtype='float32', always_2d=True)
    sf.write(destination, excerpt, rate, format='OGG', subtype='VORBIS')
    print(f'{filename}: {len(excerpt)/rate:.1f}s @ {rate} Hz ({len(raw)} source bytes)')
