"""アカントアメーバ（Acanthamoeba castellanii）：はう栄養体と、休眠シスト。
形の根拠は Docs/REFERENCE/species/acanthamoeba.md（△ は仮の値）。単位：1 = 10µm。
向き：+Y がそのとき進んでいる側（決まった前はない）、Z が厚みの方向（平たく、面にはりつく）。
実行: python3 assets/blender/creatures/acanthamoeba.py [--no-preview]
出力: assets/out/creatures/acanthamoeba.glb → public/models/creatures/ に最適化版
GLB の中身:
  acanthamoeba_body_LOD0/1   体。頂点色 R=厚み、G=透明な仮足の重み（粒のない明るい帯）、B=0。
                             シェイプキー flow＝仮足を前へ流し出した形（0→1→0 をくり返して、はう）
  acanthamoeba_spines        とげ状の突起（アカントポディア）。進む側のふちに 30 本。シェイプキー flow は体と同じ
  acanthamoeba_vacuoles      食胞（中に細菌）。頂点色 B=粒ごとの乱数
  acanthamoeba_granules      体の中の細かい粒（ざらついて見える）
  acanthamoeba_cv            収縮胞（ゲーム側で拡大縮小して、ふくらんでは縮む）
  acanthamoeba_nucleus       核（明視野ではほとんど見えない。ごく薄く描くか、隠す）
  acanthamoeba_cyst_outer、acanthamoeba_cyst_inner、acanthamoeba_cyst_cell   休眠シスト（外の壁、星形の内の壁、中の細胞）
仕様書の「足してはいけないもの」（目・口・鞭毛・太い指のような仮足・色）は作らない。"""
import bpy, sys, os, math, time, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_common import *

args = sys.argv[1:]
PREVIEWS = '--no-preview' not in args

# ---- 寸法（1 = 10µm）。仕様書の推奨値 ----
RX, RY = 1.1, 1.4      # さしわたし 22 × 28µm の半分
HT = 0.32              # 中央の厚さの半分（厚さ約 6µm △）
CYST_R = 0.8           # シストの直径 16µm（△。範囲 13〜23µm の中ほど）
N_SPINE = 30           # とげの本数（15〜30 △）
rng0 = random.Random(11)
PH = [rng0.uniform(0, 6.28) for _ in range(6)]

def lobe(th):
    """進む側（+Y、θ=π/2）の重み"""
    d = (th - math.pi / 2 + math.pi) % (2 * math.pi) - math.pi
    return np.exp(-(d / 0.75) ** 2)

def outline(th, s):
    """輪郭の半径の倍率。s=0 ふだん、s=1 仮足を流し出した形"""
    base = 1.0 + 0.07 * np.sin(3 * th + PH[0]) + 0.05 * np.sin(5 * th + PH[1]) + 0.03 * np.sin(9 * th + PH[2]) + 0.015 * np.sin(17 * th + PH[3]) + 0.012 * np.sin(31 * th + PH[4]) + 0.008 * np.sin(47 * th + PH[5])
    d = (th + math.pi / 2 + math.pi) % (2 * math.pi) - math.pi
    rear = np.exp(-(d / 1.0) ** 2)
    return base + s * (0.38 * lobe(th) - 0.08 * rear)

def body_verts(nu, nv, s):
    V = sphere((0, 0, 0), 1.0, nu, nv)
    th = np.arctan2(V[:, 1], V[:, 0]); rho = np.hypot(V[:, 0], V[:, 1])
    k = outline(th, s); lw = lobe(th) * np.clip((rho - 0.35) / 0.65, 0, 1)
    x = V[:, 0] * RX * k; y = V[:, 1] * RY * k
    # 厚み：中央がふくらみ、進む側の仮足は薄い。下側は面にはりついて平ら
    h = HT * (1 - 0.75 * lw * (0.4 + 0.6 * s))
    z = np.where(V[:, 2] > 0, V[:, 2] * h, V[:, 2] * h * 0.35)
    return np.stack([x, y, z], 1), lw

def build_body(nu, nv, name):
    V0, lw = body_verts(nu, nv, 0.0); V1, _ = body_verts(nu, nv, 1.0)
    F, G = tube_tris(nv, nu); F, G = orient(V0, F, G)
    ob = make_mesh(name, V0, F, grid_uv(G, nu, nv))
    set_colors(ob, np.stack([thickness(V0, F, HT * 2), lw, 0 * lw], 1))
    add_key(ob, 'flow', V1); print('[flow] max move', float(np.abs(V1 - V0).max())); return ob, V0, F

def spine_ring():
    """進む側のふちに、細く短いとげ（長さ 2〜4µm、根もとの太さ 0.5µm △）"""
    rng = random.Random(5); out = []
    for i in range(N_SPINE):
        th = math.pi / 2 + rng.gauss(0, 0.75)
        out.append((th, rng.uniform(0.14, 0.3), rng.uniform(-0.25, 0.25), rng.uniform(-0.3, 0.5)))
    return out

def spines_verts(items, s, sides=5, n=4):
    Vs = []
    for th, ln, tilt, zl in items:
        k = float(outline(np.array(th), s)); h = HT * (1 - 0.75 * float(lobe(np.array(th))) * (0.4 + 0.6 * s))
        root = np.array([math.cos(th) * RX * k * 0.97, math.sin(th) * RY * k * 0.97, h * 0.1 * zl])
        out = np.array([math.cos(th + tilt), math.sin(th + tilt) * RY / RX, zl * 0.3]); out /= np.linalg.norm(out)
        pts = [root + out * ln * t for t in np.linspace(0, 1, n)]
        Vs.append(tube(pts, np.linspace(0.025, 0.006, n), sides))
    return Vs

def build_spines(name):
    items = spine_ring(); sides, n = 5, 4
    V0 = spines_verts(items, 0.0, sides, n); V1 = spines_verts(items, 1.0, sides, n)
    Ft = []
    for j in range(n - 1):
        for i in range(sides):
            a, b = j * sides + i, j * sides + (i + 1) % sides; Ft += [(a, b, b + sides), (a, b + sides, a + sides)]
    cap0, cap1 = n * sides, n * sides + 1
    for i in range(sides):
        Ft += [(cap0, (i + 1) % sides, i), (cap1, (n - 1) * sides + i, (n - 1) * sides + (i + 1) % sides)]
    Ft = np.array(Ft); per = n * sides + 2
    F = np.concatenate([Ft + per * k for k in range(len(items))])
    ob = make_mesh(name, np.concatenate(V0), F); set_colors(ob, np.tile([0.2, 0.0, 0.0], (per * len(items), 1)))
    add_key(ob, 'flow', np.concatenate(V1)); return ob

def spheres(name, items, nu, nv):
    Vs, Fs, UVs, cols = [], [], [], []; base = 0
    for (c, r, sc, b) in items:
        V = sphere(c, r, nu, nv, sc); F, G = tube_tris(nv, nu); F, G = orient(V, F, G)
        Vs.append(V); Fs.append(F + base); UVs.append(grid_uv(G, nu, nv)); base += len(V)
        cols.append(np.tile([1.0, 1.0, b], (len(V), 1)))
    ob = make_mesh(name, np.concatenate(Vs), np.concatenate(Fs), np.concatenate(UVs)); set_colors(ob, np.concatenate(cols)); return ob

def inside(p, margin):
    """ふだんの体の、仮足でない奥の部分に入っているか"""
    th = math.atan2(p[1], p[0]); k = float(outline(np.array(th), 0.0)) - 0.08
    e = (p[0] / (RX * k)) ** 2 + (p[1] / (RY * k)) ** 2
    return e < (1 - margin) ** 2 and float(lobe(np.array(th))) * math.sqrt(e) < 0.35

def scatter(seed, count, rlo, rhi, keep, zf=0.45):
    rng = random.Random(seed); out = []; tries = 0
    while len(out) < count and tries < 40000:
        tries += 1; r = rng.uniform(rlo, rhi)
        p = np.array([rng.uniform(-RX, RX), rng.uniform(-RY, RY * 0.6), 0.0])
        if not inside(p, 0.18 + r): continue
        p[2] = rng.uniform(-0.2, 1.0) * HT * zf
        if all(np.linalg.norm(p - q) > r + rr + 0.02 for q, rr in keep + [(o[0], o[1]) for o in out]): out.append((p, r, rng.random()))
    return out

def main():
    t0 = time.time(); C.reset()
    b0, V0, F0 = build_body(64, 40, 'acanthamoeba_body_LOD0'); b1, _, F1 = build_body(28, 16, 'acanthamoeba_body_LOD1')
    print('[acanthamoeba] body bbox', V0.min(0).round(2), V0.max(0).round(2), 'tris', len(F0), len(F1))
    sp = build_spines('acanthamoeba_spines')
    CV_C, CV_R = np.array([-0.45, -0.55, 0.05]), 0.24
    NU_C, NU_R = np.array([0.15, -0.15, 0.04]), 0.22
    keep = [(CV_C, CV_R), (NU_C, NU_R)]
    vac = scatter(3, 10, 0.12, 0.22, keep)
    gran = scatter(9, 70, 0.025, 0.05, keep + [(p, r) for p, r, _ in vac], zf=0.6)
    v0 = spheres('acanthamoeba_vacuoles', [(tuple(p), r, (1, 1, 0.8), b) for p, r, b in vac], 10, 6)
    g0 = spheres('acanthamoeba_granules', [(tuple(p), r, (1, 1, 1), b) for p, r, b in gran], 6, 3)
    cv = spheres('acanthamoeba_cv', [(tuple(CV_C), CV_R, (1, 1, 0.7), 0.0)], 16, 10)
    nu = spheres('acanthamoeba_nucleus', [(tuple(NU_C), NU_R, (1, 1, 0.75), 0.0)], 14, 8)
    # ---- 休眠シスト：二重の壁。外はゆるく波打つ、内は五〜六角の星形（角が外の壁に届き、辺は内へくぼむ） ----
    def cyst(nu_, nv_, name, fn):
        V = sphere((0, 0, 0), 1.0, nu_, nv_); d = V / np.linalg.norm(V, axis=1, keepdims=True)
        V = d * fn(d)[:, None]; F, G = tube_tris(nv_, nu_); F, G = orient(V, F, G)
        ob = make_mesh(name, V, F, grid_uv(G, nu_, nv_)); set_colors(ob, np.tile([0.3, 0.0, 0.0], (len(V), 1))); return ob
    def outer(d):
        th = np.arctan2(d[:, 1], d[:, 0])
        return CYST_R * (1 + 0.025 * np.sin(7 * th + 1.0) * np.cos(d[:, 2] * 5) + 0.015 * np.sin(11 * th + d[:, 2] * 4))
    def inner(d):
        th = np.arctan2(d[:, 1], d[:, 0]); eq = np.sqrt(np.clip(1 - d[:, 2] ** 2, 0, 1))
        star = (0.5 + 0.5 * np.cos(6 * th + 0.4)) ** 1.6
        return CYST_R * (0.70 + 0.22 * star * eq ** 3) * np.where(np.abs(d[:, 2]) > 0, 0.92, 1.0)
    co = cyst(48, 24, 'acanthamoeba_cyst_outer', outer)
    ci = cyst(72, 24, 'acanthamoeba_cyst_inner', inner)
    cc = spheres('acanthamoeba_cyst_cell', [((0, 0, 0), CYST_R * 0.6, (1, 1, 0.9), 0.0)], 24, 14)
    objs = [b0, b1, sp, v0, g0, cv, nu, co, ci, cc]
    for o in objs: print(f'  {o.name}: verts {len(o.data.vertices)} tris {len(o.data.polygons)}')
    export_glb('acanthamoeba', objs, morph=True)
    if PREVIEWS:
        b0.data.materials.append(mat_micro('pv_body', (0.82, 0.82, 0.80), 0.10, 0.9, 0.35))
        sp.data.materials.append(mat_micro('pv_sp', (0.6, 0.6, 0.58), 0.5, 0.9, 0.5))
        v0.data.materials.append(mat_micro('pv_vac', (0.67, 0.66, 0.61), 0.5, 0.9, 0.55))
        g0.data.materials.append(mat_micro('pv_gr', (0.6, 0.6, 0.57), 0.6, 0.9, 0.6))
        cv.data.materials.append(mat_micro('pv_cv', (0.95, 0.95, 0.95), 0.03, 0.7, 0.5))
        nu.data.materials.append(mat_micro('pv_nu', (0.84, 0.84, 0.82), 0.08, 0.4, 0.7))
        co.data.materials.append(mat_micro('pv_co', (0.85, 0.85, 0.82), 0.06, 0.9, 0.3))
        ci.data.materials.append(mat_micro('pv_ci', (0.55, 0.55, 0.52), 0.15, 0.97, 0.2))
        cc.data.materials.append(mat_micro('pv_cc', (0.75, 0.75, 0.72), 0.45, 0.9, 0.4))
        show = [b0, sp, v0, g0, cv, nu]
        render_views(os.path.join(PREV, 'creature_acanthamoeba_rest'), show, ['top', 'side'], (0, 0.1, 0), 4.2)
        set_keys(b0, flow=1.0); set_keys(sp, flow=1.0)
        render_views(os.path.join(PREV, 'creature_acanthamoeba_flow'), show, ['top'], (0, 0.1, 0), 4.2)
        set_keys(b0, flow=0.0); set_keys(sp, flow=0.0)
        render_views(os.path.join(PREV, 'creature_acanthamoeba_cyst'), [co, ci, cc], ['top', 'side'], (0, 0, 0), 2.2)
    print(f'[acanthamoeba] done {time.time()-t0:.1f}s')

main()
