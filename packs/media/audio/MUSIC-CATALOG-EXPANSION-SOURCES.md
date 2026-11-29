# Music catalog expansion sources and handling

## Source and selection

- Every new mainstream song is referenced by Deezer track ID and played from Deezer's own 30-second streaming preview. No Deezer preview is downloaded or bundled. This is not a redistribution or derivative-work license; Deezer terms and applicable rights remain controlling.
- The selection combines Deezer artist-top/chart popularity with the current Russia Shazam Top 200 at `https://kworb.net/charts/shazam/ru.html`. Shazam positions were used to prioritize exact title/artist matches where available; the rest were drawn from popularity-ranked artist catalogs and screened for a playable preview.
- New global-chart entries for “Свежие хиты мировых чартов 2025–2026” were checked against Deezer global genre charts and track release metadata. Era-specific pools (“Хип-хоп золотой эры: 90-е и 2000-е” and “Ню-метал и рок 2000-х”) were restricted to their stated years and stripped of live/demo/acoustic variants.
- Russian repertoire and electronic/dubstep-oriented picks were searched individually through Deezer's catalog. User-requested artists represented in the new batches include Скриптонит, Kendrick Lamar, Lil Peep, 6ix9ine, Rihanna, and Eminem.

## Excerpts and rotation

- Each new Deezer song has two playable 25-second cuts, starting at 0 and 5 seconds within its 30-second preview. The cuts share one rotation group so alternate excerpts do not count as different songs.
- On 2026-11-27, the 50-song Deezer karaoke batch was added to “Караоке-минусовки: пой сам” in both packs; those same 50 groups were added to “Инструментальные версии: без вокала”.
- A further 50 unique song groups were added to each of the 16 remaining music themes present in `friends-party.json`; the four of those themes shared with `absurd-party.json` received matching pools there. Existing pools and rotation IDs remain synchronized wherever the theme exists in both packs.
- All non-reversed music questions now have a 25-second clip and a factual hint. Hints use a verified release year and/or album metadata when available; local open/licensed tracks have track-specific clues.
- The reverse-play theme and its audio files were deliberately left unchanged. Three short local classical snippets were replaced only in the non-reversed instrumental theme by 25-second Deezer preview references; the reverse copies remain as they were.

## Local open/licensed audio

- CC BY 4.0 instrumentals are from Shane Ivers at Silverman Sound and Jason Shaw at Audionautix; the game cards retain attribution and license links. Their source tracks were trimmed to 25-second excerpts.
- The public-domain/open recordings are documented in `packs/media/audio/tracks/OPEN-MUSIC-CREDITS.md`. One local “Happy Birthday” file uses a CC BY-SA 3.0 recording by Alexander Stephens / Hanns Christian Müller; the separate reversed copy and its card were not modified.
