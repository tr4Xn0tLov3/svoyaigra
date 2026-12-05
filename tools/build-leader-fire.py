#!/usr/bin/env python3
"""Огонь лидера: прежняя анимация пламени (v4), дорисованная и без обрезки.

Исходные кадры v4: языки срезаны прямоугольником, внутрь шёл размытый
полупрозрачный слой, наружу огонь упирался в край кадра. Скрипт:
  1. оставляет только сами языки — непрозрачными и чёткими;
  2. вытягивает пламя внутрь карточки (языки длиннее в STRETCH раз);
  3. языки заканчиваются движущимися кончиками с тёмно-красной обводкой —
     прямых срезов нигде нет. Наружу за рамку карточки огонь не выходит.
     Цикл бесшовный.
  4. огонь только по бокам карточки (слева и справа), сверху и снизу его нет:
     каждая боковая полоса горит от края внутрь по горизонтали.

Исходник: git show 33d5bcc:packs/media/ui/player-frame-ring-v4.webp > /tmp/v4.webp
Запуск:   python3 tools/build-leader-fire.py /tmp/v4.webp
Результат: packs/media/ui/player-frame-ring-v9.webp (ровно по карточке)
"""
import math
import os
import sys
import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/v4.webp'
OUT = os.environ.get('FIRE_OUT', 'packs/media/ui/player-frame-ring-v9.webp')
ONLY = os.environ.get('FIRE_ONLY')                 # отладка: номера кадров через запятую
STRETCH = float(os.environ.get('FIRE_STRETCH', 1.6))   # во сколько раз глубже языки внутрь
SRC_LIMIT = 40.0          # глубже этого (px исходника) у v4 уже срез
PAD = 0                   # кадр ровно по карточке: наружу огонь не выходит

src = Image.open(SRC)
CW, CH = src.size         # карточка = размер исходного кадра
N = src.n_frames
OW, OH = CW + 2 * PAD, CH + 2 * PAD
rng = np.random.default_rng(7)

yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float64) + 0.5
px, py = xx - PAD, yy - PAD                        # координаты в системе карточки
cx, cy = CW / 2, CH / 2
r = 0.08 * CW
qx = np.abs(px - cx) - (CW / 2 - r)
qy = np.abs(py - cy) - (CH / 2 - r)
sdf = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
t = -sdf                                           # >0 внутри карточки, <0 снаружи

# Огонь только по бокам: расстояние считается до левого/правого края,
# нормаль строго горизонтальная — сверху и снизу пламени нет.
left = px < cx
t = np.where(left, px, CW - px)
nx = np.where(left, 1.0, -1.0); ny = np.zeros_like(t)

# Откуда брать пиксель исходника: полоса огня исходника (0…SRC_LIMIT от края
# кадра) растягивается на полосу 0…IN_DEPTH внутри карточки — языки длиннее.
IN_DEPTH = SRC_LIMIT * STRETCH
K = (PAD + IN_DEPTH) / SRC_LIMIT
src_d = np.clip((t + PAD) / K, 0, None)
sx = px - nx * (t - src_d)
sy = py - ny * (t - src_d)
sx = np.clip(sx, 0, CW - 1.001)
sy = np.clip(sy, 0, CH - 1.001)
x0, y0 = np.floor(sx).astype(int), np.floor(sy).astype(int)
fx, fy = (sx - x0)[..., None], (sy - y0)[..., None]

def sample(img):
    a = img[y0, x0]; b = img[y0, x0 + 1]; c = img[y0 + 1, x0]; e = img[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy

PERIM = 2 * (CW + CH)
theta = np.arctan2((py - cy) / CH, (px - cx) / CW)
u = (theta / (2 * math.pi) + 0.5) * PERIM
u = np.where(left, py, CH + 60 + py)               # координата вдоль боковой стороны

def tile_noise(u, v, cell, pu, pv, grid):
    gu, gv = u / cell, v / cell
    iu, iv = np.floor(gu).astype(int), np.floor(gv).astype(int)
    fu, fv = gu - iu, gv - iv
    su, sv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    a = grid[iu % pu, iv % pv]; b = grid[(iu + 1) % pu, iv % pv]
    c = grid[iu % pu, (iv + 1) % pv]; e = grid[(iu + 1) % pu, (iv + 1) % pv]
    return (a * (1 - su) + b * su) * (1 - sv) + (c * (1 - su) + e * su) * sv

LOOP_V = 192.0
def make_grids():
    gs = []
    for cell, stretch, amp in [(20.0, 2.4, 1.0), (10.0, 2.0, 0.5), (5.0, 1.6, 0.25)]:
        pu = max(1, round(PERIM / cell)); cu = PERIM / pu
        pv = max(1, round(LOOP_V / (cell * stretch))); cv = LOOP_V / pv
        gs.append((cu, cv, pu, pv, rng.random((pu, pv)), amp))
    return gs
G_IN = make_grids()

def fbm(v, gs):
    acc = np.zeros_like(u); tot = 0.0
    for cu, cv, pu, pv, grid, amp in gs:
        acc += amp * tile_noise(u, v * (cu / cv), cu, pu, pv, grid); tot += amp
    return acc / tot

IN_REACH = IN_DEPTH / 1.3
def tongue_field(ph):
    """>0 внутри пламени. Кончики с обеих сторон сходят на нет раньше среза."""
    tin = np.maximum(t, 0)
    inner = (1 - tin / IN_REACH) * 1.3 - (fbm(tin - LOOP_V * ph, G_IN) - 0.5) * 1.5 - 0.3
    return inner

RIM = np.array([196.0, 34.0, 6.0])
frames, durs = [], []
idx = range(N) if not ONLY else [int(i) for i in ONLY.split(',')]
for i in idx:
    src.seek(i)
    durs.append(src.info.get('duration', 30))
    a = sample(np.array(src.convert('RGBA')).astype(np.float64))
    rgb, al = a[..., :3], a[..., 3]
    lum = 0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2]
    flame = np.clip((lum - 70) / 40, 0, 1); flame = flame * flame * (3 - 2 * flame)
    valid = np.clip(al / 3, 0, 1)
    tf = tongue_field(i / N)
    alpha = flame * valid * np.clip(tf / 0.03, 0, 1)
    rgb = np.where((tf < 0.09)[..., None], RIM, rgb)
    frames.append(Image.fromarray(np.dstack([rgb, alpha * 255]).astype('uint8'), 'RGBA'))

frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=durs,
               loop=0, quality=88, method=6)
print('saved', OUT, len(frames), (OW, OH), 'pad', PAD)
