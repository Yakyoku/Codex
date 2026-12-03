"""アクロベロイデス・ナヌス（Acrobeloides nanus）：細菌を食べる線虫（メス成体。本種はメスだけでふえる）。
形の根拠は Docs/REFERENCE/species/acrobeloides.md（△ は仮の値）。単位：1 = 10µm。
向き：+Y が頭、体はまっすぐのばした姿で書き出す。くねる動き（頭から尾へ送る波）はゲーム側で、
頂点色 G（頭 0 → 尾 1）を使って曲げる（線虫は体の長さを変えない。仕様書）。
実行: python3 assets/blender/creatures/acrobeloides.py [--no-preview]
出力: assets/out/creatures/acrobeloides.glb → public/models/creatures/ に最適化版
GLB の中身:
  acrobeloides_body_LOD0/1   体（体長 400µm × 太さ 21µm、前の端 7.5µm、尾は短い円錐で先が丸い）。
                             LOD0 は輪のすじ（幅 2µm）を形に入れる。頂点色 R=輪郭の暗さの重み、G=頭からの位置、B=0
  acrobeloides_lips          唇の 3 つの突起（低い円錐、先が丸い）
  acrobeloides_pharynx       口の筒と食道（前から 118µm まで）、終わりに食道の球（食べるときに脈打たせる）
  acrobeloides_intestine     腸の管（少しでこぼこ）
  acrobeloides_gut           腸の粒（灰色〜薄い茶色）。頂点色 B=粒ごとの乱数
  acrobeloides_egg           体の中の卵（45 × 18µm △）1 個
仕様書の「足してはいけないもの」（目、オス、頭を持ち上げる動き、伸び縮み、色）は作らない。"""
import bpy, sys, os, math, time, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_common import *

args = sys.argv[1:]
PREVIEWS = '--no-preview' not in args

BL = 40.0          # 体長 400µm
R = 1.05           # 太さ 21µm の半分
R_HEAD = 0.375     # 前の端の幅 7.5µm の半分
TAIL = 2.3         # 尾の円錐 23µm
PHAR = 11.8        # 口から食道の終わりまで 118µm
ANN = 0.2          # 輪のすじの幅 2µm

def radius(t):
    """t：頭 0 → 尾 1。体の半径。前へゆるやかに細く、肛門の手前で少し細く（太さ 13µm）、尾は短い円錐で先が丸い"""
    y = np.asarray(t, float) * BL; ty = BL - y
    r = R_HEAD + (R - R_HEAD) * sstep(0.0, 9.0, y) ** 0.7
    r = r - (R - 0.65) * sstep(TAIL + 3.0, TAIL, ty)
    cone = 0.65 * np.clip(ty / TAIL, 0, 1) ** 0.75 + 0.12 * (1 - np.clip(ty / TAIL, 0, 1))
    r = np.where(ty < TAIL, np.minimum(r, cone), r)
    tip = np.sqrt(np.clip(ty / 0.12, 0, 1))
    return r * np.where(ty < 0.12, tip, 1.0)

def build_body(n_len, sides, ann, name):
    t = warp(n_len, lambda x: 1 + 3 * np.exp(-(x / 0.04) ** 2) + 3 * np.exp(-((1 - x) / 0.05) ** 2), 0.0, 1.0)
    r = radius(t)
    if ann:
        y = t * BL; r = r * (1 - 0.018 * (0.5 + 0.5 * np.cos(2 * np.pi * y / ANN)) ** 4)
    pts = np.stack([0 * t, (1 - t) * BL - BL / 2, 0 * t], 1)
    V = tube(pts, np.maximum(r, 0.02), sides)
    F, G = tube_tris(n_len, sides); F, G = orient(V, F, G)
    ob = make_mesh(name, V, F, grid_uv(G, sides, n_len))
    tt = np.concatenate([np.repeat(t, sides), [0.0, 1.0]])
    set_colors(ob, np.stack([0.6 + 0 * tt, tt, 0 * tt], 1)); return ob

def spheres(name, items, nu, nv):
    Vs, Fs, cols = [], [], []; base = 0
    for (c, r, sc, b) in items:
        V = sphere(c, r, nu, nv, sc); F, G = tube_tris(nv, nu); F, G = orient(V, F, G)
        Vs.append(V); Fs.append(F + base); base += len(V); cols.append(np.tile([1.0, 1.0, b], (len(V), 1)))
    ob = make_mesh(name, np.concatenate(Vs), np.concatenate(Fs)); set_colors(ob, np.concatenate(cols)); return ob

def mesh_tubes(name, tubes, sides):
    Vs, Fs, cols = [], [], []; base = 0
    for pts, rr in tubes:
        n = len(pts); V = tube(pts, rr, sides); F, G = tube_tris(n, sides); F, G = orient(V, F, G)
        Vs.append(V); Fs.append(F + base); base += len(V)
        y = V[:, 1]; cols.append(np.stack([1 + 0 * y, (BL / 2 - y) / BL, 0 * y], 1))
    ob = make_mesh(name, np.concatenate(Vs), np.concatenate(Fs)); set_colors(ob, np.concatenate(cols)); return ob

def main():
    t0 = time.time(); C.reset(); top = BL / 2
    b0 = build_body(420, 20, True, 'acrobeloides_body_LOD0'); b1 = build_body(90, 10, False, 'acrobeloides_body_LOD1')
    # 唇の突起：前の端に 3 つ、低い円錐で先が丸い
    lips = []
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.3; d = np.array([math.cos(a), 0, math.sin(a)]) * 0.2
        base = np.array([0, top - 0.02, 0]) + d
        lips.append(([base, base + np.array([0, 0.12, 0]) + d * 0.15, base + np.array([0, 0.2, 0]) + d * 0.25], np.array([0.11, 0.08, 0.04])))
    lp = mesh_tubes('acrobeloides_lips', lips, 8)
    # 口の筒（細い）→ 食道（体の中心を通る管）→ 終わりに球
    ys = np.linspace(top - 0.05, top - PHAR, 40); yy = top - ys
    rr = np.where(yy < 1.4, 0.07, 0.22 + 0.06 * sstep(3.0, 6.0, yy) - 0.08 * sstep(7.0, 9.5, yy))
    bulb_c = top - PHAR + 0.6
    rr = np.maximum(rr, 0.5 * np.exp(-((ys - bulb_c) / 0.45) ** 2))
    ph = mesh_tubes('acrobeloides_pharynx', [(np.stack([0 * ys, ys, 0 * ys], 1), rr)], 12)
    # 腸の粒：食道の後ろから肛門の手前まで。前の食道のあたりは粒がなく明るい（仕様書）
    rng = random.Random(4); gut = []
    while len(gut) < 420:
        y = rng.uniform(-top + TAIL + 1.0, top - PHAR - 0.9); rad = radius(np.array([(top - y) / BL]))[0] * 0.62
        a = rng.uniform(0, 6.28); q = rng.uniform(0, 1) ** 0.5 * rad
        gut.append(((q * math.cos(a), y, q * math.sin(a)), rng.uniform(0.06, 0.13), (1, 1, 1), rng.random()))
    g0 = spheres('acrobeloides_gut', gut, 5, 3)
    # 腸の管：粒の入った、少しでこぼこした管（粒はこの中と表面に散る）
    yg = np.linspace(top - PHAR - 0.7, -top + TAIL + 0.6, 160)
    rg = radius((top - yg) / BL) * 0.58 * (1 + 0.08 * np.sin(yg * 3.7) + 0.05 * np.sin(yg * 9.1 + 1.0))
    xg = 0.12 * np.sin(yg * 0.9)
    gt = mesh_tubes('acrobeloides_intestine', [(np.stack([xg, yg, 0 * yg], 1), rg)], 12)
    egg = spheres('acrobeloides_egg', [((0.0, -3.0, 0.0), 1.0, (0.85, 2.25, 0.85), 0.0)], 16, 12)
    objs = [b0, b1, lp, ph, gt, g0, egg]
    for o in objs: print(f'  {o.name}: verts {len(o.data.vertices)} tris {len(o.data.polygons)}')
    export_glb('acrobeloides', objs)
    if PREVIEWS:
        b0.data.materials.append(mat_micro('pv_body', (0.86, 0.86, 0.84), 0.08, 0.95, 0.3))
        lp.data.materials.append(mat_micro('pv_lip', (0.8, 0.8, 0.78), 0.2, 0.9, 0.4))
        ph.data.materials.append(mat_micro('pv_ph', (0.76, 0.76, 0.73), 0.2, 0.9, 0.45))
        g0.data.materials.append(mat_micro('pv_gut', (0.62, 0.58, 0.50), 0.55, 0.9, 0.55))
        gt.data.materials.append(mat_micro('pv_int', (0.74, 0.71, 0.64), 0.3, 0.9, 0.4))
        egg.data.materials.append(mat_micro('pv_egg', (0.8, 0.79, 0.74), 0.25, 0.95, 0.35))
        show = [b0, lp, ph, gt, g0, egg]
        render_views(os.path.join(PREV, 'creature_acrobeloides_full'), show, ['top'], (0, 0, 0), 42.0, size=640)
        render_views(os.path.join(PREV, 'creature_acrobeloides_head'), show, ['top'], (0, top - 6.5, 0), 13.0)
        render_views(os.path.join(PREV, 'creature_acrobeloides_tail'), show, ['top'], (0, -top + 4.0, 0), 9.0)
    print(f'[acrobeloides] done {time.time()-t0:.1f}s')

main()
