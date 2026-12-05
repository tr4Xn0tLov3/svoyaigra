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
CROP = (24, 34, 456, 244)
GAIN = float(__import__('os').environ.get('COINS_GAIN', 1.2))      # плотность свечения
BRIGHT = float(__import__('os').environ.get('COINS_BRIGHT', 1.35))  # яркость относительно исходника        # поле, где летят монеты (с запасом под свечение)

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
    dmax = d.max(axis=2)
    # Ярче исходника: каждая точка светит в BRIGHT раз сильнее (рисунок монет
    # сохраняется), свечение плотнее в GAIN раз.
    a = np.clip(dmax * GAIN / 190.0, 0, 1)
    rgb = np.clip(d * BRIGHT / np.maximum(a, 1e-6)[..., None], 0, 255)
    im = Image.fromarray(np.dstack([rgb, a * 255]).astype('uint8'), 'RGBA').crop(CROP)
    out.append(im)
out[0].save(OUT, save_all=True, append_images=out[1:], duration=30, loop=0, quality=65, alpha_quality=80, method=4)
print('saved', OUT, len(out), out[0].size)
