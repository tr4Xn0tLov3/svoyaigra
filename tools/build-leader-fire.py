#!/usr/bin/env python3
"""Огонь лидера: прежняя анимация пламени (v4) без обрезки.

В исходных кадрах v4 языки пламени срезаны прямоугольником, а внутрь шёл
полупрозрачный тёмно-красный градиент («размытие»). Скрипт берёт те же
40 кадров и:
  1. оставляет только сами языки пламени — полностью непрозрачными
     (тёмный фон между ними становится прозрачным, градиент убран);
  2. заканчивает языки естественными кончиками: огонь гасится движущимся
     «языковым» контуром, который всегда короче места обрезки исходника,
     поэтому прямой срез нигде не виден.

Исходник: git show 33d5bcc:packs/media/ui/player-frame-ring-v4.webp > /tmp/v4.webp
Запуск:   python3 tools/build-leader-fire.py /tmp/v4.webp
Результат: packs/media/ui/player-frame-ring-v7.webp
"""
import math
import os
import sys
import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/v4.webp'
OUT = os.environ.get('FIRE_OUT', 'packs/media/ui/player-frame-ring-v7.webp')
LIMIT = float(os.environ.get('FIRE_LIMIT', 40))   # дальше этого (px) языки не заходят
ONLY = os.environ.get('FIRE_ONLY')                # отладка: номера кадров через запятую

src = Image.open(SRC)
W, H = src.size
N = src.n_frames
rng = np.random.default_rng(7)

yy, xx = np.mgrid[0:H, 0:W].astype(np.float64) + 0.5
cx, cy = W / 2, H / 2
r = 0.08 * W
qx = np.abs(xx - cx) - (W / 2 - r)
qy = np.abs(yy - cy) - (H / 2 - r)
outside = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)
d = np.maximum(0.0, r - outside)                  # px от края внутрь

PERIM = 2 * (W + H)
theta = np.arctan2((yy - cy) / H, (xx - cx) / W)
u = (theta / (2 * math.pi) + 0.5) * PERIM

def tile_noise(u, v, cell, pu, pv, grid):
    gu, gv = u / cell, v / cell
    iu, iv = np.floor(gu).astype(int), np.floor(gv).astype(int)
    fu, fv = gu - iu, gv - iv
    su, sv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    a = grid[iu % pu, iv % pv]
    b = grid[(iu + 1) % pu, iv % pv]
    c = grid[iu % pu, (iv + 1) % pv]
    e = grid[(iu + 1) % pu, (iv + 1) % pv]
    return (a * (1 - su) + b * su) * (1 - sv) + (c * (1 - su) + e * su) * sv

OCTAVES = [(20.0, 2.4, 1.0), (10.0, 2.0, 0.5), (5.0, 1.6, 0.25)]
LOOP_V = 192.0
grids = []
for cell, stretch, amp in OCTAVES:
    pu = max(1, round(PERIM / cell)); cu = PERIM / pu
    pv = max(1, round(LOOP_V / (cell * stretch))); cv = LOOP_V / pv
    grids.append((cu, cv, pu, pv, rng.random((pu, pv)), amp))

def fbm(v):
    acc = np.zeros_like(u); tot = 0.0
    for cu, cv, pu, pv, grid, amp in grids:
        acc += amp * tile_noise(u, v * (cu / cv), cu, pu, pv, grid); tot += amp
    return acc / tot

def tongue_field(t):
    """Поле языков: >0 внутри пламени. Даже самые длинные кончики (при
    минимуме шума) сходят на нет раньше LIMIT — жёсткого среза нет."""
    n = fbm(d - LOOP_V * t)
    reach = LIMIT / 1.3
    return (1 - d / reach) * 1.3 - (n - 0.5) * 1.5 - 0.3

frames, durs = [], []
idx = range(N) if not ONLY else [int(i) for i in ONLY.split(',')]
for i in idx:
    src.seek(i)
    durs.append(src.info.get('duration', 30))
    a = np.array(src.convert('RGBA')).astype(np.float64)
    rgb, al = a[:, :, :3], a[:, :, 3]
    lum = 0.3 * rgb[:, :, 0] + 0.59 * rgb[:, :, 1] + 0.11 * rgb[:, :, 2]
    flame = np.clip((lum - 70) / 40, 0, 1); flame = flame * flame * (3 - 2 * flame)
    valid = np.clip(al / 3, 0, 1)                       # где у исходника есть пиксели
    tf = tongue_field(i / N)
    alpha = flame * valid * np.clip(tf / 0.03, 0, 1)
    # Где контур языка срезает пламя исходника — тёмно-красная обводка,
    # как у остальных языков: кончик выглядит нарисованным, а не обрезанным.
    rim = (tf < 0.09)[..., None]
    rgb = np.where(rim, np.array([196.0, 34.0, 6.0]), rgb)
    frames.append(Image.fromarray(np.dstack([rgb, alpha * 255]).astype('uint8'), 'RGBA'))

frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=durs,
               loop=0, quality=88, method=6)
print('saved', OUT, len(frames))
