#!/usr/bin/env python3
"""Огненная рамка лидера: процедурная мультяшная анимация с цельными языками.

Классический «toon fire»: градиент от края карточки + бегущий внутрь
фрактальный шум, разбитый на 4 цветовых слоя. Языки пламени растут от
краёв внутрь и сами сходят на нет — без обрезок, масок и размытия.
Шум зациклен и по периметру, и по времени — анимация бесшовная.

Запуск: python3 tools/build-leader-fire.py → packs/media/ui/player-frame-ring-v6.webp
"""
import math
import os
import numpy as np
from PIL import Image

W, H = 320, 400           # пропорции карточки игрока (4:5)
SS = 2                    # суперсэмплинг для гладких краёв
FRAMES = int(os.environ.get('FIRE_FRAMES', 40))
FRAME_MS = 40
REACH = float(os.environ.get('FIRE_REACH', 62))   # макс. длина языков, px
OUT = os.environ.get('FIRE_OUT', 'packs/media/ui/player-frame-ring-v6.webp')
SEED = int(os.environ.get('FIRE_SEED', 7))

rng = np.random.default_rng(SEED)
w, h = W * SS, H * SS
yy, xx = np.mgrid[0:h, 0:w].astype(np.float64) + 0.5
cx, cy = w / 2, h / 2

# Расстояние до края карточки (скруглённый прямоугольник).
r = 0.08 * w
qx = np.abs(xx - cx) - (w / 2 - r)
qy = np.abs(yy - cy) - (h / 2 - r)
outside = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)
d = np.maximum(0.0, r - outside) / SS            # px от края внутрь (в масштабе W×H)

# Координата вдоль периметра: угол (непрерывен по кругу) → длина периметра.
PERIM = 2 * (W + H)
theta = np.arctan2((yy - cy) / h, (xx - cx) / w)
u = (theta / (2 * math.pi) + 0.5) * PERIM        # 0…PERIM, бесшовно

def tile_noise(u, v, cell, pu, pv, grid):
    """Гладкий value-noise, периодичный по u (pu клеток) и v (pv клеток)."""
    gu, gv = u / cell, v / cell
    iu, iv = np.floor(gu).astype(int), np.floor(gv).astype(int)
    fu, fv = gu - iu, gv - iv
    su, sv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    a = grid[iu % pu, iv % pv]
    b = grid[(iu + 1) % pu, iv % pv]
    c = grid[iu % pu, (iv + 1) % pv]
    e = grid[(iu + 1) % pu, (iv + 1) % pv]
    return (a * (1 - su) + b * su) * (1 - sv) + (c * (1 - su) + e * su) * sv

# Октавы шума. По v период = путь, который пламя проходит за цикл.
# Клетки вытянуты внутрь (по v) — получаются длинные языки, а не пятна.
OCTAVES = [(22.0, 2.4, 1.0), (11.0, 2.0, 0.5), (5.5, 1.6, 0.25)]
LOOP_V = 211.2           # px за цикл (кратно размерам клеток)
grids = []
for cell, stretch, amp in OCTAVES:
    cu = PERIM / max(1, round(PERIM / cell))
    cv = LOOP_V / max(1, round(LOOP_V / (cell * stretch)))
    grids.append((cu, cv, round(PERIM / cu), round(LOOP_V / cv), rng.random((round(PERIM / cu), round(LOOP_V / cv))), amp))

def fbm(u, v):
    acc = np.zeros_like(u)
    tot = 0.0
    for cu, cv, pu, pv, grid, amp in grids:
        # tile_noise работает с квадратной клеткой cu — сжимаем v под cv.
        acc += amp * tile_noise(u, v * (cu / cv), cu, pu, pv, grid)
        tot += amp
    return acc / tot

# Палитра в духе прежней анимации: тёмно-красный контур → оранжевый → жёлтый → светлое ядро.
PAL = [(0.00, (190, 30, 6)), (0.10, (245, 90, 0)), (0.30, (255, 176, 8)), (0.74, (255, 238, 150))]

frames = []
for fi in range(FRAMES):
    t = fi / FRAMES
    v = d - LOOP_V * t                                   # шум бежит от края внутрь
    n = fbm(u, v)
    # Медленная «дышащая» высота вдоль края, тоже зациклена.
    breathe = 0.85 + 0.15 * np.sin(2 * math.pi * (u / PERIM * 5 + t) + 1.3)
    shape = 1 - d / (REACH * breathe)
    val = shape * 1.3 - (n - 0.5) * 1.5 - 0.3
    rgb = np.zeros((h, w, 3))
    for lo, col in PAL:
        rgb[val > lo] = col
    alpha = np.clip(val / 0.02, 0, 1)                    # чёткая граница, без размытия
    img = Image.fromarray(np.dstack([rgb, alpha * 255]).astype('uint8'), 'RGBA')
    frames.append(img.resize((W, H), Image.LANCZOS))

frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=FRAME_MS,
               loop=0, quality=88, method=6)
print('saved', OUT, len(frames))
