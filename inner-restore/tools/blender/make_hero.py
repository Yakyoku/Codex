"""主人公（第7版）：写実的な人体（MakeHuman・CC0）を土台にした潜行士。作り事の存在。
   持ち主の指示：参考画像 Docs/REFERENCE/hero/reference-v3.jpg（ラベンダーのスーツ・丸いヘルメット・黒いバイザー）に沿い、
   四角を使わず曲線美を強調すること（方向は「曲線を強調した、しなやかな運動選手の女性の体」。既存作品のキャラクターの意匠は写さない）。
   作り方：
     1. tools/mh_body.py が作った体（assets/models/mh_body.npz）を読み込む。体の表面そのものが紫のボディスーツ
     2. 体の表面から「符号つき距離」を作り、体の曲線に沿う装甲の板を、表面から少し浮いた薄い殻として切り出す
        （胸・くびれに沿うコルセット・背骨に沿う背中・木の葉形の腰・肩・上腕・籠手・らせん状の太もも・ひざ・すね・ブーツ・手袋）
     3. ボーンを入れて自動の重み。板は近い体の点の重みを写す。ヘルメット・背中のユニット・手の道具はボーンに取り付け
     4. 陰（AO）を頂点の色に焼き込み、GLB で書き出す
   Blender は z が上、正面は -Y、+X が本人の左。出力: assets/models/diver.raw.glb, assets/models/diver.blend"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, bpy
from mathutils import Vector, kdtree
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator
import irlib as L
from skimage.measure import marching_cubes

T0 = time.time()
D = np.load(os.path.join(L.OUT_MODELS, "mh_body.npz"))
BV = D["verts"].astype(np.float32); BF = D["faces"]; FUV = D["fuv"]; UV = D["uv"]; J = dict(zip([str(x) for x in D["jn"]], D["jp"]))

# ---------------- 体の表面の符号つき距離（密な点と法線から） ----------------
tris = []
for f in BF:
    f = [i for i in f if i >= 0]
    tris.append((f[0], f[1], f[2]))
    if len(f) == 4: tris.append((f[0], f[2], f[3]))
tris = np.array(tris)
vn = np.zeros_like(BV)
A, B, C = BV[tris[:, 0]], BV[tris[:, 1]], BV[tris[:, 2]]
fn = np.cross(B - A, C - A)
for k in range(3): np.add.at(vn, tris[:, k], fn)
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
area = np.linalg.norm(fn, axis=1) / 2
rng = np.random.default_rng(1)
ns = np.maximum(1, (area / (0.0024 ** 2)).astype(int))
ti = np.repeat(np.arange(len(tris)), ns)
r1, r2 = rng.random(len(ti)), rng.random(len(ti)); s1 = np.sqrt(r1)
w0, w1, w2 = 1 - s1, s1 * (1 - r2), s1 * r2
SP = (A[ti] * w0[:, None] + B[ti] * w1[:, None] + C[ti] * w2[:, None]).astype(np.float32)
SN = vn[tris[ti, 0]] * w0[:, None] + vn[tris[ti, 1]] * w1[:, None] + vn[tris[ti, 2]] * w2[:, None]
SN /= np.linalg.norm(SN, axis=1, keepdims=True) + 1e-9
TREE = cKDTree(SP)
def sdf(P):
    """第8版：近い 8 点の「面までの距離」を、近さで重み付けして平均する（1点だけだと面がでこぼこし、板のふちがギザギザになった）"""
    P = np.asarray(P, np.float32); out = np.empty(len(P), np.float32)
    for k0 in range(0, len(P), 300000):
        Q = P[k0:k0 + 300000]; d, i = TREE.query(Q, k=8, workers=-1)
        pl = ((Q[:, None, :] - SP[i]) * SN[i]).sum(2); w = 1.0 / (d + 0.0015) ** 2
        out[k0:k0 + 300000] = (pl * w).sum(1) / w.sum(1)
    return out
print("SAMPLES", len(SP), round(time.time() - T0, 1))

# ---------------- 体の寸法を測る（胴の断面、くびれ・腰・胸の高さ） ----------------
# 第8版：腕の頂点を除いてから測る（これまでは腰の高さで腕・手が混ざり、胴の幅がでこぼこして板のふちがギザギザになっていた）
def _segd(P, a, b):
    a = np.asarray(a); b = np.asarray(b); ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
_arm = np.zeros(len(BV), bool)
for pre in ("l-", "r-"):
    da = np.minimum(_segd(BV, J[pre + "shoulder"], J[pre + "elbow"]), np.minimum(_segd(BV, J[pre + "elbow"], J[pre + "hand"]), _segd(BV, J[pre + "hand"], J[pre + "finger-3-4"])))
    dt = _segd(BV, J["pelvis"], J["neck"])
    _arm |= (da < dt - 0.05) & (np.abs(BV[:, 0]) > np.abs(J[pre + "shoulder"][0]) * 0.55)
zs = np.arange(0.9, 1.6, 0.01); TA, TB, TY = [], [], []
for z in zs:
    lim = 0.2 if z < 1.42 else 0.17
    m = (np.abs(BV[:, 2] - z) < 0.007) & (np.abs(BV[:, 0]) < lim) & ~_arm
    p = BV[m]; TA.append(np.abs(p[:, 0]).max()); TB.append((p[:, 1].max() - p[:, 1].min()) / 2); TY.append((p[:, 1].max() + p[:, 1].min()) / 2)
# 第8版：1cm ごとの測定値は、頂点の並びの具合で交互にばらつく（板のふちが波打つ原因）。5点のなめらかな平均にしてから曲線にする
def _sm(a, n=2):
    a = np.asarray(a, float); k = np.exp(-0.5 * (np.arange(-n * 2, n * 2 + 1) / n) ** 2); k /= k.sum()
    return np.convolve(np.pad(a, n * 2, mode="edge"), k, mode="valid")
TA, TB, TY = _sm(TA), _sm(TB), _sm(TY)
fa, fb, fy = PchipInterpolator(zs, TA), PchipInterpolator(zs, TB), PchipInterpolator(zs, TY)
def prof(z):
    zc = np.clip(z, zs[0], zs[-1]); return fa(zc).astype(np.float32), fb(zc).astype(np.float32), fy(zc).astype(np.float32)
TA = np.array(TA)
mw = (zs > 1.1) & (zs < 1.35); Z_WAIST = float(zs[mw][np.argmin(TA[mw])])
mh = (zs > 0.98) & (zs < 1.12); Z_HIP = float(zs[mh][np.argmax(TA[mh])])
mb = (BV[:, 2] > 1.3) & (BV[:, 2] < 1.55) & (np.abs(BV[:, 0]) < 0.12); Z_BUST = float(BV[mb][np.argmin(BV[mb][:, 1]), 2])
Z_SH = float(J["l-shoulder"][2]); Z_CLAV = float(J["l-clavicle"][2]); Z_NECK = float(J["neck"][2])
print("LANDMARKS waist", Z_WAIST, "hip", Z_HIP, "bust", round(Z_BUST, 3), "shoulder", round(Z_SH, 3))

S = {}
for side, pre in (("L", "l-"), ("R", "r-")):
    S[side] = dict(sh=J[pre + "shoulder"], el=J[pre + "elbow"], wr=J[pre + "hand"], hd=J[pre + "finger-3-4"],
                   hip=J[pre + "upper-leg"], kn=J[pre + "knee"], an=J[pre + "ankle"], toe=J[pre + "foot-2"])

# ---------------- 形の部品 ----------------
def ellipsoid(P, c, r):
    q = (P - np.asarray(c, np.float32)); r = np.asarray(r, np.float32)
    k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def sph(P, c, r): return np.linalg.norm(P - np.asarray(c, np.float32), axis=1) - r
def zband(P, z0, z1): return np.maximum(z0 - P[:, 2], P[:, 2] - z1)
def lerp(a, b, t): return np.asarray(a) * (1 - t) + np.asarray(b) * t
def limb_frame(P, a, b):
    """手足の軸に沿った座標：t（a=0 → b=1）、軸のまわりの角度 φ（0=外側, -π/2=前）、軸からの距離 r"""
    a = np.asarray(a, np.float32); b = np.asarray(b, np.float32); ab = b - a; L2 = float(ab @ ab); ah = ab / math.sqrt(L2)
    t = ((P - a) @ ab) / L2; c = a + t[:, None] * ab; r = P - c
    sx = 1.0 if (a[0] + b[0]) > 0 else -1.0
    out = np.array([sx, 0, 0], np.float32); out -= (out @ ah) * ah; out /= np.linalg.norm(out)
    back = np.array([0, 1, 0], np.float32); back -= (back @ ah) * ah; back -= (back @ out) * out; back /= np.linalg.norm(back)
    limb_frame.r = np.linalg.norm(r, axis=1)
    return t, np.arctan2(r @ back, r @ out)
def window(phi, c, w, scale=0.06):
    return (np.abs(np.angle(np.exp(1j * (phi - c)))) - w) * scale

# ---------------- 装甲の板の設計図（体の曲線に沿って流れる形） ----------------
PL = []
def plate(name, region, off=0.0038, th=0.0036, mat="armor", tris=1400): PL.append((name, region, off, th, mat, tris))
# 第10版：胸と胴の板を、参考画像のような「分かれた曲線の装甲」に。胸の板はまん中の細い溝で左右に分かれ、下のふちは中央が深く下がる弧（V）。
#   胴の板は砂時計形（ウエストで細く、上下で広がる）で、上のふちは胸の板の V に沿って平行に下がり、下は股へ向かってとがる
def _zb(x, a): return Z_BUST - 0.066 - 0.04 * np.clip(1 - np.abs(x) / (a * 0.7), 0, 1) ** 1.2 + 0.6 * x * x
def breast(P):
    a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]
    side = np.abs(x) - a * np.minimum(0.92, 0.76 + 1.4 * np.maximum(0, z - Z_BUST + 0.06))
    d = smax(smax(_zb(x, a) - z, z - (Z_CLAV + 0.012), 0.008), side, 0.01)
    d = smax(d, 0.0042 - np.abs(x), 0.002)                         # まん中の溝（左右の板に分ける）
    return smax(d, y - y0 + 0.012, 0.01)
plate("breast", breast, 0.0042, 0.004, tris=2600)
def corset(P):
    a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]
    zm = 0.45 * (Z_BUST - 0.12) + 0.55 * Z_HIP                      # 胴の板の高さのまん中より少し下が、いちばん細い
    w = a * np.minimum(0.8, 0.44 + 38 * (z - zm) ** 2)            # 砂時計形
    d = smax(smax(np.abs(x) - w, z - (_zb(x, a) - 0.013), 0.006), (Z_HIP - 0.01) + 2.0 * np.abs(x) - z, 0.01)
    return smax(d, y - y0 + 0.02, 0.01)
plate("corset", corset, 0.0036, 0.0036, tris=1600)
def backp(P):
    a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]
    w = 0.03 + 0.42 * np.maximum(0, z - (Z_WAIST - 0.04)) + 1.2 * np.maximum(0, z - (Z_BUST - 0.02)) ** 1.5
    return smax(smax(np.abs(x) - w, zband(P, Z_WAIST - 0.06, Z_SH + 0.05), 0.01), -(y - y0) + 0.02, 0.01)
plate("back", backp, 0.0038, 0.0036, tris=1600)
for side, sx in (("L", 1), ("R", -1)):
    Sj = S[side]
    def hipp(P, sx=sx):
        a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]
        hz = 0.075 * np.clip(1 - ((y - y0) / (b * 0.55)) ** 2, 0, 1)
        return smax(smax(a * 0.72 - x * sx, np.abs(z - (Z_HIP + 0.03)) - hz, 0.01), np.abs(y - y0) - b * 0.55, 0.01)
    plate("pauld" + side, lambda P, Sj=Sj, sx=sx: smax(sph(P, Sj["sh"] + np.array([sx * 0.02, 0, 0.02]), 0.075), Sj["sh"][2] - 0.01 - P[:, 2], 0.012), 0.0045, 0.0045, tris=900)
    def uarm(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["el"], Sj["sh"]); r = limb_frame.r
        return smax(smax(window(phi, 0.0, 1.35 + 0.35 * t, 0.05), np.maximum(0.12 - t, t - 0.8) * 0.25, 0.006), r - 0.075, 0.004)   # 第11版：外側から前後へ大きく巻く
    plate("uarm" + side, uarm, 0.0036, 0.0034, tris=700)
    def gaunt(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["wr"], Sj["el"]); r = limb_frame.r; top = 0.72 + 0.12 * np.cos(phi)
        return smax(smax(-(t - 0.06) * 0.25, (t - top) * 0.25, 0.006), r - 0.065, 0.004)
    plate("gaunt" + side, gaunt, 0.0042, 0.0042, tris=1100)
    def thigh(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["kn"], Sj["hip"]); c = -1.05 + 0.85 * t; r = limb_frame.r
        return smax(smax(window(phi, c, 1.3 + 0.3 * np.sin(np.pi * t), 0.08), np.maximum(0.12 - t, t - (0.9 - 0.1 * np.cos(phi))) * 0.4, 0.008), r - 0.13, 0.004)   # 第11版：ももの前と外側を広く。内側は紫の地を残す
    plate("thigh" + side, thigh, 0.0038, 0.0036, tris=1500)
    plate("knee" + side, lambda P, Sj=Sj: smax(ellipsoid(P, (Sj["kn"][0], Sj["kn"][1] - 0.045, Sj["kn"][2] + 0.01), (0.05, 0.05, 0.075)), P[:, 1] - Sj["kn"][1] + 0.012, 0.01), 0.0055, 0.0055, tris=800)
    def shin(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["an"], Sj["kn"]); r = limb_frame.r
        return smax(smax(window(phi, -np.pi / 2 + 0.25, 1.0 + 0.55 * t, 0.06), np.maximum(0.2 - t, t - 0.86) * 0.4, 0.008), r - 0.085, 0.004)   # 第11版：すねの前から外側へ巻く
    plate("shin" + side, shin, 0.0038, 0.0036, tris=900)
    # 第11版：後ろ姿（いつものカメラの向き）の脚。ももの裏とふくらはぎにも板（ひざの裏・内側は紫の地を残して、動く所の継ぎ目に見せる）
    def hams(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["kn"], Sj["hip"]); r = limb_frame.r
        return smax(smax(window(phi, np.pi / 2 + 0.35, 0.42 + 0.42 * np.sin(np.pi * np.clip((t - 0.14) / 0.54, 0, 1)), 0.08), np.maximum(0.16 - t, t - 0.66) * 0.4, 0.008), r - 0.15, 0.004)   # 上下が細い木の葉形
    plate("hams" + side, hams, 0.0038, 0.0036, tris=900)
    def calf(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["an"], Sj["kn"]); r = limb_frame.r
        return smax(smax(window(phi, np.pi / 2 + 0.2, 0.36 + 0.55 * np.sin(np.pi * np.clip((t - 0.26) / 0.58, 0, 1)) ** 0.7, 0.06), np.maximum(0.28 - t, t - 0.82) * 0.4, 0.008), r - 0.11, 0.004)   # ふくらはぎのふくらみまで届く距離
    plate("calf" + side, calf, 0.0038, 0.0036, tris=800)
    def glove(P, Sj=Sj):
        t, phi = limb_frame(P, Sj["wr"], Sj["hd"]); r = limb_frame.r
        return smax(smax(-(t + 0.08) * 0.2, (t - 1.15) * 0.2, 0.006), r - 0.06, 0.004)
    plate("glove" + side, glove, 0.0026, 0.003, tris=1200)

# 第8版：腰まわり。横の木の葉形の板（hipp）、後ろの濃い紫の腰当て（おしりの上半分をおおい、つやの強い面を減らす）、低い位置のベルト
for side, sx in (("L", 1), ("R", -1)):
    def hipp2(P, sx=sx):
        a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]
        hz = 0.062 * np.clip(1 - ((y - y0) / (b * 0.62)) ** 2, 0, 1)
        return smax(smax(a * 0.74 - x * sx, np.abs(z - (Z_HIP + 0.012)) - hz, 0.01), np.abs(y - y0) - b * 0.62, 0.01)
    plate("hip" + side, hipp2, 0.0045, 0.0045, tris=900)
def seat(P):
    a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    # 第13版（キャラクター⑱）：おしりの下半分のつやのある紫が広かったので、左右それぞれの丸い下のふちで、ももの付け根の近くまでおおう。
    #   まん中は上へ V に切れこむ（割れ目に沿う）
    low = np.maximum(Z_HIP - 0.1 + 3.0 * (ax - 0.055) ** 2, Z_HIP - 0.072 - 1.6 * ax)
    return smax(smax(smax(low - z, z - (Z_HIP + 0.045), 0.008), np.abs(x) - a * 0.78, 0.01), -(y - y0) + 0.01, 0.01)
plate("seat", seat, 0.0042, 0.004, mat="accent", tris=1400)
# 第12版：腰の後ろの板（キャラクター⑮）。背中の板とベルトのあいだの、つやのある紫の広い面を、淡い装甲でおおう。
#   背骨の溝で左右に分け、上のふちは外へ行くほど上がる（背中の筋に沿う形）。背中の板とは 4mm のすき間をあけ、紫の継ぎ目を残す
def lumbar(P):
    a, b, y0 = prof(P[:, 2]); x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
    d = smax(smax((Z_HIP + 0.09) - z, z - (Z_WAIST + 0.015 + 0.55 * ax), 0.008), ax - a * 0.7, 0.01)
    d = smax(d, 0.0065 - ax, 0.002)                                  # 背骨の溝
    d = smax(d, -backp(P) - 0.004, 0.003)                            # 背中の板とのすき間
    return smax(d, -(y - y0) + 0.012, 0.01)
plate("lumbar", lumbar, 0.0034, 0.0034, tris=1200)
def belt(P):
    a, b, y0 = prof(P[:, 2]); z = P[:, 2]; zc = Z_HIP + 0.062 + 0.012 * (P[:, 1] - y0) / np.maximum(b, 1e-3)   # 前が少し下がる
    return np.abs(z - zc) - 0.013
plate("belt", belt, 0.0062, 0.006, mat="accent", tris=1400)

def grid_field(fn, lo, hi, vox):
    lo = np.asarray(lo, np.float32); hi = np.asarray(hi, np.float32)
    n = (np.ceil((hi - lo) / vox)).astype(int) + 1
    xs, ys, zz = [lo[i] + np.arange(n[i], dtype=np.float32) * vox for i in range(3)]
    X, Y, Z = np.meshgrid(xs, ys, zz, indexing="ij")
    P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    return fn(P).reshape(tuple(n)), lo
def build_plate(name, region, off, th, tris, vox=0.002):
    Q = SP + SN * off                                  # 表面から off だけ浮いた点で、板のある範囲を探す
    ins = region(Q) < 0.004
    if not ins.any(): return None
    q = Q[ins]; blo = q.min(0) - 0.012; bhi = q.max(0) + 0.012
    f = lambda P: smax(np.abs(sdf(P) - off) - th / 2, region(P), 0.006)   # 第8版：ふちを丸める（面取り）。角が立つと面を減らす処理でギザギザになった
    pv, plo = grid_field(f, blo, bhi, vox)
    if pv.min() >= 0: return None
    v, fc, _, _ = marching_cubes(pv, 0.0, spacing=(vox,) * 3); v += plo
    ob = L.mesh_object(name, v, [tuple(x[::-1]) for x in fc], smooth=True)
    L.select_only(ob)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    md = ob.modifiers.new("sm", "SMOOTH"); md.factor = 0.7; md.iterations = 10
    md = ob.modifiers.new("dec", "DECIMATE"); md.ratio = min(1.0, tris * 1.25 / max(1, len(fc)))
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    return ob

# ---------------- Blender で組み立て ----------------
L.reset()
M = {}
def mat(name, col, rough, metal=0.0, coat=0.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if coat: b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.1
    if emit: b.inputs["Emission Color"].default_value = (*emit[0], 1); b.inputs["Emission Strength"].default_value = emit[1]
    m["base"] = list(col); M[name] = m; return m
mat("armor", (0.6, 0.52, 0.86), 0.28, 0.3, 0.55)
mat("suit", (0.15, 0.09, 0.4), 0.36, 0.15, 0.4)
mat("accent", (0.07, 0.04, 0.2), 0.35, 0.2, 0.3)
mat("visor", (0.004, 0.003, 0.008), 0.04, 0.0, 1.0)
mat("glow", (0.55, 0.25, 1.0), 0.4, emit=((0.58, 0.26, 1.0), 3.2))
mat("eyes", (0.7, 0.95, 1.0), 0.4, emit=((0.62, 0.92, 1.0), 2.0))   # 第8版：バイザーの目の光（ゲーム側でまばたき・にっこりを描く）
mat("lamp", (1.0, 0.7, 0.42), 0.4, emit=((1.0, 0.66, 0.36), 2.6))   # 第8版：研究室のしるし（灯の炎）。字幕の話し手のしるしと同じ色

faces = [tuple(i for i in f if i >= 0) for f in BF]
body = L.mesh_object("body", BV, faces, smooth=True)
uvl = body.data.uv_layers.new(name="UVMap")
k = 0
for p, fu in zip(body.data.polygons, FUV):
    for li, t in zip(p.loop_indices, [t for t in fu if t >= 0]): uvl.data[li].uv = tuple(UV[t])
body.data.materials.append(M["suit"])
L.select_only(body); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")

plates = []
for (nm, reg, off, th, mt, tr) in PL:
    ob = build_plate(nm, reg, off, th, tr)
    if ob is None: print("PLATE_EMPTY", nm); continue
    ob.data.materials.append(M[mt])
    if nm.startswith("boot"):
        ob.data.materials.append(M["accent"])
        for p in ob.data.polygons:
            if p.center.z < 0.02: p.material_index = 1
    plates.append(ob)
print("PLATES", len(plates), round(time.time() - T0, 1))

# 第8版：ブーツ。はだしの足の形を写した殻ではなく、足をすっぽり包む丸いブーツを、
#   「足の形を包むだ円体」と「足首から上の筒（体から 9mm 浮かせた面）」をなめらかにつないだ固い形として作る。底は平ら、靴底は濃い紫
for side, sx in (("L", 1), ("R", -1)):
    Sj = S[side]; an = np.asarray(Sj["an"], np.float32)
    fv = BV[(BV[:, 2] < an[2] + 0.015) & (BV[:, 0] * sx > 0.01)]
    flo, fhi = fv.min(0), fv.max(0); fc_ = (flo + fhi) / 2; fr = (fhi - flo) / 2
    def boot_f(P, an=an, fc_=fc_, fr=fr):
        toe = ellipsoid(P, (fc_[0], fc_[1] - fr[1] * 0.08, fc_[2] + 0.002), (fr[0] * 1.12 + 0.004, fr[1] * 1.0 + 0.005, fr[2] * 1.18 + 0.008))
        heel = ellipsoid(P, (an[0], an[1] + 0.01, an[2] - 0.02), (0.036, 0.044, 0.055))
        shaft = sdf(P) - 0.009
        f = smin(smin(toe, heel, 0.03), smax(shaft, P[:, 2] - (an[2] + 0.13), 0.012), 0.025)
        return smax(f, -P[:, 2] + 0.0005, 0.004)
    lo = np.array([fc_[0] - 0.11, flo[1] - 0.05, -0.01], np.float32); hi = np.array([fc_[0] + 0.11, fhi[1] + 0.05, an[2] + 0.16], np.float32)
    pv, plo = grid_field(boot_f, lo, hi, 0.0022)
    v, fcs, _, _ = marching_cubes(pv, 0.0, spacing=(0.0022,) * 3); v += plo
    ob = L.mesh_object("boot" + side, v, [tuple(x[::-1]) for x in fcs], smooth=True)
    L.select_only(ob); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    md = ob.modifiers.new("sm", "SMOOTH"); md.factor = 0.5; md.iterations = 4
    md = ob.modifiers.new("dec", "DECIMATE"); md.ratio = min(1.0, 2600 / max(1, len(fcs)))
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    ob.data.materials.append(M["armor"]); ob.data.materials.append(M["accent"])
    for p in ob.data.polygons:
        if p.center.z < 0.016 or (p.center.z < an[2] + 0.135 and p.center.z > an[2] + 0.112): p.material_index = 1   # 靴底と、はき口のふち
    plates.append(ob)
print("BOOTS", round(time.time() - T0, 1))

# ---------------- ボーンと重み ----------------
arm_d = bpy.data.armatures.new("rig"); rig = bpy.data.objects.new("rig", arm_d); bpy.context.scene.collection.objects.link(rig)
L.select_only(rig); bpy.ops.object.mode_set(mode="EDIT"); EB = arm_d.edit_bones
def bone(name, h, t, parent=None):
    b = EB.new(name); b.head = tuple(h); b.tail = tuple(t)
    if parent: b.parent = EB[parent]; b.use_connect = False
bone("pelvis", J["pelvis"], J["spine-3"]); bone("chest", J["spine-3"], J["neck"], "pelvis"); bone("head", J["neck"], J["head-2"], "chest")
for side in "LR":
    Sj = S[side]
    bone("upperArm" + side, Sj["sh"], Sj["el"], "chest"); bone("foreArm" + side, Sj["el"], Sj["wr"], "upperArm" + side); bone("hand" + side, Sj["wr"], Sj["hd"], "foreArm" + side)
    bone("thigh" + side, Sj["hip"], Sj["kn"], "pelvis"); bone("shin" + side, Sj["kn"], Sj["an"], "thigh" + side); bone("foot" + side, Sj["an"], Sj["toe"], "shin" + side)
bpy.ops.object.mode_set(mode="OBJECT")
for o in bpy.context.scene.objects: o.select_set(False)
body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
unw = sum(1 for v in body.data.vertices if not any(g.weight > 0.01 for g in v.groups))
print("WEIGHTS unweighted", unw, "of", len(body.data.vertices))
kd = kdtree.KDTree(len(body.data.vertices))
for v in body.data.vertices: kd.insert(v.co, v.index)
kd.balance()
gname = {g.index: g.name for g in body.vertex_groups}
bw = [{gname[g.group]: g.weight for g in v.groups} for v in body.data.vertices]
for ob in plates:
    vg = {}
    for v in ob.data.vertices:
        acc = {}; tot = 0
        for (co, i, d) in kd.find_n(v.co, 4):
            w = 1.0 / (d + 1e-4); tot += w
            for kk, x in bw[i].items(): acc[kk] = acc.get(kk, 0) + x * w
        for kk, x in acc.items():
            if x / tot > 0.01:
                if kk not in vg: vg[kk] = ob.vertex_groups.new(name=kk)
                vg[kk].add([v.index], x / tot, "REPLACE")
for o in bpy.context.scene.objects: o.select_set(False)
for o in plates: o.select_set(True)
body.select_set(True); bpy.context.view_layer.objects.active = body
bpy.ops.object.join()

# ---------------- 硬い部品：ヘルメット、背中のユニット、手の道具 ----------------
def usph(name, m, r, c, scale=(1, 1, 1), seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=tuple(c), segments=seg, ring_count=seg // 2); ob = bpy.context.object; ob.name = name; ob.scale = scale
    bpy.ops.object.transform_apply(scale=True); ob.data.materials.append(M[m])
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def torus(name, m, c, R, r, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=10, location=tuple(c)); ob = bpy.context.object; ob.name = name; ob.scale = scale
    bpy.ops.object.transform_apply(scale=True); ob.data.materials.append(M[m])
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def cyl(name, m, r, h, c, axis=(0, 0, 1), r2=None, verts=24):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r if r2 is None else r2, depth=h, location=tuple(c)); ob = bpy.context.object; ob.name = name
    ob.rotation_euler = Vector((0, 0, 1)).rotation_difference(Vector(tuple(axis))).to_euler(); bpy.ops.object.transform_apply(rotation=True); ob.data.materials.append(M[m])
    md = ob.modifiers.new("b", "BEVEL"); md.width = 0.003; md.segments = 2; md.limit_method = "ANGLE"
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def join(name, parts):
    for o in bpy.context.scene.objects: o.select_set(False)
    for p in parts:
        bpy.context.view_layer.objects.active = p
        for md in list(p.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); parts[0].name = name; parts[0].data.name = name; return parts[0]
# 頭の大きさを測って、ヘルメットを合わせる
hv = BV[BV[:, 2] > Z_NECK + 0.035]
HC = (hv.max(0) + hv.min(0)) / 2; HE = (hv.max(0) - hv.min(0)) / 2
HR = float(max(HE[0] * 1.32, HE[1] * 1.12, HE[2] * 1.1)); HC[1] += 0.008; HC[2] += 0.006
def oval_patch(name, m, ax, az, lift=0.0, r0=0.0, rings=12, seg=56, sy=1.06, sz=1.04):
    Vv, F = [], []
    for i, r in enumerate(np.linspace(r0, 1, rings + 1)):
        for j in range(seg):
            a = 2 * math.pi * j / seg; x = ax * r * math.cos(a); dz = az * r * math.sin(a)
            yy = -math.sqrt(max(1e-6, 1 - (x / HR) ** 2 - (dz / (HR * sz)) ** 2)) * HR * sy
            q = np.array([x, yy, dz]); n = q / np.linalg.norm(q)
            Vv.append((HC[0] + x + n[0] * lift, HC[1] + yy + n[1] * lift, HC[2] - 0.004 + dz + n[2] * lift))
    for i in range(rings):
        for j in range(seg):
            j2 = (j + 1) % seg; F.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + j2, i * seg + j2))
    ob = L.mesh_object(name, np.array(Vv), F); ob.data.materials.append(M[m])
    L.select_only(ob); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    return ob
def eye_patch(name, x0, z0, ax, az, lift, rings=6, seg=28):
    """バイザーの面に沿う小さなだ円。UV は中心 (0,0)、ふち 1（ゲーム側で目の形を描く）"""
    Vv, UVv, F = [], [], []
    for i, r in enumerate(np.linspace(0, 1, rings + 1)):
        for j in range(seg):
            a = 2 * math.pi * j / seg; x = x0 + ax * r * math.cos(a); dz = z0 + az * r * math.sin(a)
            yy = -math.sqrt(max(1e-6, 1 - (x / HR) ** 2 - (dz / (HR * 1.04)) ** 2)) * HR * 1.06
            q = np.array([x, yy, dz]); n = q / np.linalg.norm(q)
            Vv.append((HC[0] + x + n[0] * lift, HC[1] + yy + n[1] * lift, HC[2] - 0.004 + dz + n[2] * lift)); UVv.append((r * math.cos(a) * 0.5 + 0.5, r * math.sin(a) * 0.5 + 0.5))
    for i in range(rings):
        for j in range(seg):
            j2 = (j + 1) % seg; F.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + j2, i * seg + j2))
    ob = L.mesh_object(name, np.array(Vv), F, uvs=np.array(UVv)); ob.data.materials.append(M["eyes"])
    L.select_only(ob); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    return ob
def ridge(name, m, th0, th1, w, h, x0=0.0, n=48, k=10, sy=1.06, sz=1.04):
    """ヘルメットの面に沿って、頭頂から後頭部へ走るかまぼこ形の帯（th は真上からの角度。正の向きが後ろ）。両端は細くなる"""
    Vv, F = [], []
    for i, th in enumerate(np.linspace(th0, th1, n)):
        t = i / (n - 1); taper = min(1.0, 4 * t, 4 * (1 - t)) ** 0.6
        c = np.array([x0, HR * sy * math.sin(th), HR * sz * math.cos(th)]); nn = np.array([0, math.sin(th) / sy, math.cos(th) / sz]); nn /= np.linalg.norm(nn)
        for j in range(k):
            a = math.pi * j / (k - 1)
            Vv.append(tuple(HC + c + np.array([w * taper * math.cos(a), 0, 0]) + nn * (h * taper * math.sin(a) - 0.002)))
    for i in range(n - 1):
        for j in range(k - 1): F.append((i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j))
    F.append(tuple(range(k))[::-1]); F.append(tuple((n - 1) * k + j for j in range(k)))
    ob = L.mesh_object(name, np.array(Vv), F); ob.data.materials.append(M[m])
    L.select_only(ob); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    for p_ in ob.data.polygons: p_.use_smooth = True
    return ob
def on_back(th, ph=0.0, lift=0.0):
    """後頭部の面の点と向き（th：真上からの角度、ph：左右の角度）"""
    d = np.array([math.sin(ph) * math.sin(th), math.cos(ph) * math.sin(th) * 1.06, math.cos(th) * 1.04]); nn = np.array([d[0], d[1] / 1.06 ** 2, d[2] / 1.04 ** 2]); nn /= np.linalg.norm(nn)
    return HC + d * HR + nn * lift, nn
# 第9版：後ろ姿（いつものカメラはこちらを見る）に、頭頂から後頭部への差し色の稜線、研究室の灯のしるし（後ろの灯り）、左右の通気口
BL, BN = on_back(math.radians(104), 0.0, 0.004)
bdisc = cyl("bkD", "accent", HR * 0.23, 0.006, BL, tuple(BN)); bring = cyl("bkR", "armor", HR * 0.27, 0.004, BL - BN * 0.002, tuple(BN))
bflame = usph("bkF", "lamp", HR * 0.135, BL + BN * 0.0035, (1, 1, 1), 16)
up = np.array([0, 0, 1.0]); up -= BN * up.dot(BN); up /= np.linalg.norm(up); sx = np.cross(BN, up)
for v in bflame.data.vertices:
    q = np.array(v.co) - BL; a, b_, c_ = q.dot(sx), q.dot(up), q.dot(BN)
    b2 = b_ * 1.45 + 0.3 * HR * 0.135; a2 = a * 0.8 * (1 - 0.5 * max(0.0, b_ / (HR * 0.135)))
    v.co = tuple(BL + sx * a2 + up * b2 + BN * c_ * 0.45)
vents = []
for sgn in (1, -1):
    for i in range(3):
        P_, N_ = on_back(math.radians(84 + i * 9), sgn * math.radians(52), 0.001)
        vents.append(cyl(f"vt{sgn}{i}", "accent", HR * 0.05, 0.004, P_, tuple(N_), verts=12))
        vents[-1].scale = (1, 1, 1)
rimv = oval_patch("vrimO", "armor", HR * 0.89, HR * 0.73, lift=0.0055, r0=0.88, rings=3)
md = rimv.modifiers.new("so", "SOLIDIFY"); md.thickness = 0.006; md.offset = 1
NZ = Z_NECK + 0.02
helmet = join("helmet", [
    usph("hs", "armor", HR, HC, (1, 1.06, 1.04), 44),
    oval_patch("visor", "visor", HR * 0.81, HR * 0.66, lift=0.0045),
    eye_patch("eyeL", HR * 0.27, HR * 0.06, HR * 0.17, HR * 0.2, 0.0055), eye_patch("eyeR", -HR * 0.27, HR * 0.06, HR * 0.17, HR * 0.2, 0.0055),
    rimv,
    ridge("crest", "accent", math.radians(-18), math.radians(86), HR * 0.09, HR * 0.075),
    bdisc, bring, bflame, *vents,
    cyl("earL", "accent", HR * 0.24, 0.018, (HC[0] + HR * 0.99, HC[1] + 0.012, HC[2] - 0.01), (1, 0, 0)), cyl("earR", "accent", HR * 0.24, 0.018, (HC[0] - HR * 0.99, HC[1] + 0.012, HC[2] - 0.01), (1, 0, 0)),
    torus("neckRing", "armor", (0, float(prof(np.array([NZ]))[2][0]) if False else float(J["neck"][1]) + 0.004, NZ + 0.012), 0.058, 0.013, (1.06, 1.0, 1)),
])
a_, b_, y_ = prof(np.array([1.45], np.float32)); BACKY = float(y_[0] + b_[0])
# 第8版：背中のユニットを、潜行のための道具に見える大きさ・作りに（本体＋左右の推進筒＋光る芯＋上の通気口＋しるし）
pack = join("pack", [
    usph("pk", "armor", 0.07, (0, BACKY + 0.034, 1.43), (0.95, 0.52, 1.5), 36),
    usph("pkS", "accent", 0.024, (0, BACKY + 0.068, 1.43), (0.75, 0.32, 3.0), 24),
    usph("pkC", "glow", 0.011, (0, BACKY + 0.078, 1.43), (0.7, 0.3, 4.4), 16),
    cyl("pkL", "armor", 0.024, 0.15, (0.072, BACKY + 0.03, 1.40), (0, 0, 1), r2=0.02), cyl("pkR", "armor", 0.024, 0.15, (-0.072, BACKY + 0.03, 1.40), (0, 0, 1), r2=0.02),
    cyl("pkLn", "accent", 0.019, 0.02, (0.072, BACKY + 0.03, 1.317), (0, 0, 1), r2=0.016), cyl("pkRn", "accent", 0.019, 0.02, (-0.072, BACKY + 0.03, 1.317), (0, 0, 1), r2=0.016),
    cyl("pkV", "accent", 0.03, 0.012, (0, BACKY + 0.036, 1.535), (0, 0.25, 1), r2=0.024),
])
# 胸のしるし：研究室のしるし（灯の炎を丸で囲む）。胸の板の表面に貼る
ys = np.linspace(-0.3, 0.0, 1200, dtype=np.float32); ZE = Z_BUST + 0.07
pts = np.stack([np.zeros_like(ys), ys, np.full_like(ys, ZE)], 1); hit = ys[np.argmax(sdf(pts) < 0.0104)]   # 第14版：胸の板（厚み 約8mm）の表面より前に出す（以前は板に半分うまっていた）
EMB = np.array([0.0, float(hit) - 0.007, ZE], np.float32)
emR = torus("emR", "lamp", EMB, 0.032, 0.0034, (1, 1, 1))   # 第14版（キャラクター⑲）：遠くでも見えるよう少し大きく
emR.rotation_euler = (math.pi / 2, 0, 0); L.select_only(emR); bpy.ops.object.transform_apply(rotation=True)   # 輪を正面に向ける
emD = cyl("emD", "accent", 0.032, 0.004, EMB + np.array([0, 0.002, 0], np.float32), (0, 1, 0))
emblem = join("emblem", [emR, emD, usph("emF", "lamp", 0.018, EMB + np.array([0, -0.001, 0.002], np.float32), (0.78, 0.4, 1.3), 16)])
WR, HD = np.array(S["R"]["wr"]), np.array(S["R"]["hd"])
axis = (HD - WR) / np.linalg.norm(HD - WR)
grip = lerp(WR, HD, 0.38)
tool = join("tool", [
    cyl("hilt", "accent", 0.012, 0.12, grip, axis),
    cyl("guard", "armor", 0.022, 0.012, grip + axis * 0.064, axis),
    cyl("blade", "glow", 0.011, 0.32, grip + axis * 0.23, axis, r2=0.004, verts=12),
])
def attach(ob, bone_name):
    mw = ob.matrix_world.copy(); ob.parent = rig; ob.parent_type = "BONE"; ob.parent_bone = bone_name; ob.matrix_world = mw
attach(helmet, "head"); attach(pack, "chest"); attach(tool, "handR"); attach(emblem, "chest")
def empty(name, loc, bone_name):
    e = bpy.data.objects.new(name, None); e.location = tuple(loc); bpy.context.scene.collection.objects.link(e); bpy.context.view_layer.update(); attach(e, bone_name); return e
empty("emitterTip", grip + axis * 0.4, "handR")
empty("lampMount", (HC[0] + HR * 0.6, HC[1] - HR * 0.75, HC[2] + HR * 0.55), "head")

# ---------------- AO を頂点の色に焼き込み、材質の色と掛け合わせる ----------------
meshes = [body, helmet, pack, tool, emblem]
for ob in meshes:
    ca = ob.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT"); ob.data.color_attributes.active_color = ca
sc = bpy.context.scene; sc.render.bake.target = "VERTEX_COLORS"; sc.cycles.samples = 64
for o in bpy.context.scene.objects: o.select_set(False)
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = body
t1 = time.time(); bpy.ops.object.bake(type="AO", use_clear=True)
for ob in meshes:
    me = ob.data; n = len(me.vertices)
    ao = np.empty(n * 4, np.float32); me.color_attributes["ao"].data.foreach_get("color", ao); ao = ao.reshape(n, 4)[:, 0]
    base = np.ones((n, 3), np.float32); seen = np.zeros(n, bool)
    for p in me.polygons:
        c = np.array(me.materials[p.material_index]["base"], np.float32)
        for i in p.vertices:
            if not seen[i]: base[i] = c; seen[i] = True
    col = base * (0.38 + 0.62 * ao)[:, None]
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.concatenate([col, np.ones((n, 1), np.float32)], 1).ravel())
    me.color_attributes.remove(me.color_attributes["ao"]); me.color_attributes.active_color = me.color_attributes["Col"]
for kk, m in M.items():
    if kk in ("glow", "lamp", "eyes"): continue
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]; ca = nt.nodes.new("ShaderNodeVertexColor"); ca.layer_name = "Col"
    nt.links.new(ca.outputs["Color"], b.inputs["Base Color"])
print("TRIS", sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons), "AO_s", round(time.time() - t1, 1), "total_s", round(time.time() - T0, 1))
for o in bpy.context.scene.objects: o.select_set(False)
for o in meshes + [rig] + [o for o in bpy.context.scene.objects if o.type == "EMPTY"]: o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(filepath=os.path.join(L.OUT_MODELS, "diver.raw.glb"), export_format="GLB", use_selection=True, export_skins=True, export_animations=False,
                          export_yup=True, export_apply=False, export_attributes=False, export_vertex_color="NAME", export_vertex_color_name="Col", export_all_vertex_colors=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(L.OUT_MODELS, "diver.blend"))
print("OK")
