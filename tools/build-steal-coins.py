#!/usr/bin/env python3
"""Анимация «Грабёж»: поток монет со шлейфами (GIF пользователя) → WebP с прозрачностью.

Исходник — GIF 480×270 на тёмном фоне, монеты летят слева направо, 100 кадров по 30 мс.
Тёмный фон вычитается (фон = минимум пикселя по всем кадрам), свечение становится
полупрозрачным, как при сложении света, так что поток ложится на любой фон.
Запуск: python3 tools/build-steal-coins.py source.gif
"""
import sys
import numpy as np
from PIL import Image

SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else 'packs/media/ui/score-steal-coins.webp'
CROP = (24, 34, 456, 244)        # поле, где летят монеты (с запасом под свечение)

src = Image.open(SRC)
frames, durs = [], []
for k in range(src.n_frames):
    src.seek(k)
    frames.append(np.array(src.convert('RGB')).astype(np.float64))
    durs.append(src.info.get('duration', 30))
bg = np.min(frames, axis=0)
out = []
for f in frames:
    d = np.clip(f - bg - 3, 0, None)
    a = np.clip(d.max(axis=2) / 190.0, 0, 1)
    rgb = np.where(a[..., None] > 0, d / np.maximum(a[..., None], 1e-6) * (190.0 / 255.0), 0)
    rgb = np.clip(rgb * 255.0 / 190.0, 0, 255)
    im = Image.fromarray(np.dstack([rgb, a * 255]).astype('uint8'), 'RGBA').crop(CROP)
    out.append(im)
out[0].save(OUT, save_all=True, append_images=out[1:], duration=30, loop=0, quality=65, alpha_quality=80, method=4)
print('saved', OUT, len(out), out[0].size)
