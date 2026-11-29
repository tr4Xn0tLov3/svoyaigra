# Music catalog expansion sources and handling

- New streaming metadata is drawn from Deezer genre charts (`https://api.deezer.com/chart/{genre_id}/tracks?limit=300`) and track search results. The Deezer chart endpoint is dynamic; it was queried at build time.
- The 2025 year-end candidates were cross-checked against Global Hits Chart 2025 (`https://globalhitschart.com/year-end/2025/`) and use Deezer IDs/previews when an exact match with preview was available.
- Russian repertoire and electronic/dubstep-oriented picks were searched individually through Deezer's catalog.
- Only Deezer track IDs, attribution links and their existing streaming previews are referenced. No preview was downloaded or bundled; this does not grant a right to copy, redistribute, publicly perform, or reverse audio. The Deezer streaming/API terms and applicable rights remain controlling.
- Each newly cataloged song has two selectable 15-second cuts (0–15s and 15–30s) within the supplied preview. Both cuts share one rotation group, so selecting one excludes the other for that song in a game and song-level rotation remains unique. Reverse-play tasks are unchanged and must only use separately licensed/authorized audio.
