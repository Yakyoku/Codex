"""全身マップ（ハブ）の人体：患者・灯（あかり）先生（第2版、キャラクターの観点 2026-12-04）。
   物語（Docs/GDD.md 第1案）：灯先生は、ナノスーツの基礎理論を作った老研究者。主人公はその最後の教え子。
   第1版は MakeHuman（CC0）の若い体をそのまま、服も髪もない人体模型だった（子ども向けとして不適切・物語と合わない）。
   第2版：
     1. MakeHuman の年齢の調整データ（old、男女半分ずつ＝性別を決めない体）で、年を重ねた体つき・顔つきに
     2. 腕を少し下ろし、ひじを軽く曲げた、楽な立ち姿に（肩のまわりで回す。わきの下はなめらかにつなぐ）
     3. 患者衣：体の表面の「符号つき距離」に、腰から下を包むスカートの形を足し、表面から少し浮いた薄い殻として切り出す
        （半そで・ふくらはぎ丈・前の打ち合わせの V の襟）
     4. 銀髪のボブと、後ろの小さなおだんご。丸い眼鏡（研究者のしるし）
     5. 部品の種類を頂点の色（R）に入れる：体 0／患者衣 0.5／髪 0.8／眼鏡 1.0（ゲーム側で色を分ける）
   出力: assets/models/hub_body.raw.glb（tools/pack-glb.mjs で public/static/models/hub_body.glb に）,
         public/static/data/hub.json（y が上、正面 +z、身長 1.7）, assets/preview/hub_body.jpg（4方向の確認用）"""
import sys, os, json, math, time
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, bpy
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import irlib as L
T0 = time.time()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MH = os.path.join(ROOT, "assets", "makehuman")
V, gf = [], {}; g = None
for line in open(os.path.join(MH, "base.obj")):
    if line.startswith("v "): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith("g "): g = line.split()[1]
    elif line.startswith("f "): gf.setdefault(g, []).append([int(p.split("/")[0]) - 1 for p in line.split()[1:]])
V = np.array(V)
# 1. 年を重ねた体（男女・人種を平均）
W = {f"{e}-{s}-old": 0.5 / 3 for e in ("caucasian", "asian", "african") for s in ("female", "male")}
W.update({"universal-female-old-averagemuscle-averageweight": 0.5, "universal-male-old-averagemuscle-averageweight": 0.5})
for name, w in W.items():
    for line in open(os.path.join(MH, "targets", name + ".target")):
        if line.startswith("#") or not line.strip(): continue
        i, dx, dy, dz = line.split(); V[int(i)] += w * np.array([float(dx), float(dy), float(dz)])
J = {k[6:]: V[sorted({i for f in fs for i in f})].mean(0) for k, fs in gf.items() if k.startswith("joint-")}
body = gf["body"]; used = sorted({i for f in body for i in f}); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
Vb = V[used]; ymin = Vb[:, 1].min(); s = 1.7 / (Vb[:, 1].max() - ymin)
norm = lambda p: ((p - [0, ymin, 0]) * s)
Vb = norm(Vb); J = {k: norm(v) for k, v in J.items()}
F = [remap[f].tolist() for f in body]

# 2. 腕を下ろす（y が上、+x が本人の左、正面 +z）
def smooth01(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def rot_about(P, c, axis, ang):
    axis = np.asarray(axis, float); axis /= np.linalg.norm(axis); q = P - c
    ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    return c + q * ca + np.cross(axis, q) * sa + axis * (q @ axis)[:, None] * (1 - ca)
def seg_dist(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - (a + t[:, None] * ab), axis=1), ((P - a) @ ab) / (ab @ ab)
d_body = np.minimum.reduce([seg_dist(Vb, J["pelvis"], J["neck"])[0] - 0.06] + [seg_dist(Vb, J[p + "upper-leg"], J[p + "knee"])[0] for p in ("l-", "r-")] + [seg_dist(Vb, J[p + "knee"], J[p + "ankle"])[0] for p in ("l-", "r-")])
ARMV = np.zeros(len(Vb), bool)   # 腕の頂点（患者衣のそでを切るのに使う）
V0 = Vb.copy()   # 腕を動かす前（胴の太さを測るのに使う）
ARM_DOWN, ELBOW = math.radians(35), math.radians(-6)
for side in (1, -1):
    pre = "l-" if side > 0 else "r-"
    sh = J[pre + "shoulder"].copy(); tip = J[pre + "hand"] + (J[pre + "hand"] - J[pre + "elbow"]) * 0.45
    d_arm, t = seg_dist(Vb, sh, tip)
    arm = (d_arm < d_body) & ((Vb[:, 0] - J["neck"][0]) * side > 0.05)
    ARMV |= arm
    w = smooth01((t + 0.06) / 0.16) * arm                 # わきの下・肩はなめらかに
    Vb = rot_about(Vb, sh, (0, 0, 1), -side * ARM_DOWN * w)
    Vb = rot_about(Vb, sh, (1, 0, 0), math.radians(9) * w)          # 前に出ている腕を、体の横へ少し戻す
    for k in list(J):
        if k.startswith(pre) and any(q in k for q in ("elbow", "hand", "wrist", "finger")):
            J[k] = rot_about(J[k][None], sh, (0, 0, 1), np.array([-side * ARM_DOWN]))[0]
            J[k] = rot_about(J[k][None], sh, (1, 0, 0), np.array([math.radians(9)]))[0]
    # ひじから先を、前へ少し曲げる
    el = J[pre + "elbow"]; hd = J[pre + "hand"]
    _, t2 = seg_dist(Vb, el, hd)
    wf = smooth01((t2 + 0.1) / 0.2) * arm
    Vb = rot_about(Vb, el, (1, 0, 0), -ELBOW * wf)
    for k in list(J):
        if k.startswith(pre) and any(q in k for q in ("hand", "wrist", "finger")):
            J[k] = rot_about(J[k][None], el, (1, 0, 0), np.array([-ELBOW]))[0]

# ---- 体の表面の符号つき距離 ----
tris = []
for f in F:
    tris.append((f[0], f[1], f[2]))
    if len(f) == 4: tris.append((f[0], f[2], f[3]))
tris = np.array(tris); A, B, C = Vb[tris[:, 0]], Vb[tris[:, 1]], Vb[tris[:, 2]]
fn = np.cross(B - A, C - A); vn = np.zeros_like(Vb)
for k in range(3): np.add.at(vn, tris[:, k], fn)
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
area = np.linalg.norm(fn, axis=1) / 2; rng = np.random.default_rng(1)
ti = np.repeat(np.arange(len(tris)), np.maximum(1, (area / (0.004 ** 2)).astype(int)))
r1, r2 = rng.random(len(ti)), rng.random(len(ti)); s1 = np.sqrt(r1); w0, w1, w2 = 1 - s1, s1 * (1 - r2), s1 * r2
SP = A[ti] * w0[:, None] + B[ti] * w1[:, None] + C[ti] * w2[:, None]
SN = vn[tris[ti, 0]] * w0[:, None] + vn[tris[ti, 1]] * w1[:, None] + vn[tris[ti, 2]] * w2[:, None]; SN /= np.linalg.norm(SN, axis=1, keepdims=True) + 1e-9
TREE = cKDTree(SP)
SARM = ARMV[tris[ti, 0]] & ARMV[tris[ti, 1]] & ARMV[tris[ti, 2]]   # 腕の上の点か
def sdf(P):
    d, i = TREE.query(P, k=1, workers=-1); sg = np.sign(((P - SP[i]) * SN[i]).sum(1)); sg[sg == 0] = 1; return d * sg
def smin(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ellipsoid(P, c, r):
    q = (P - np.asarray(c)) / np.asarray(r); k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / np.asarray(r), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)
def surface(name, field, lo, hi, vox, tris_target, smooth_it=6):
    lo = np.asarray(lo, float); hi = np.asarray(hi, float); n = np.ceil((hi - lo) / vox).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * vox for i in range(3)]
    X, Y, Z = np.meshgrid(*ax, indexing="ij"); P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    vol = field(P).reshape(tuple(n))
    v, fc, _, _ = marching_cubes(vol, 0.0, spacing=(vox,) * 3); v += lo
    print("SURF", name, len(fc), round(time.time() - T0, 1))
    return v, fc[:, ::-1]

# 3. 患者衣
yh = float(J["l-upper-leg"][1]); yk = float(J["l-knee"][1]); ya = float(J["l-ankle"][1]); yc = float(J["l-clavicle"][1])
Y_HEM = yk - 0.55 * (yk - ya)                            # ふくらはぎの中ほど
tor = (np.abs(Vb[:, 0]) < 0.2)
def ext(y, lim=0.2):
    m = (np.abs(V0[:, 0]) < lim) & (np.abs(V0[:, 1] - y) < 0.012); p = V0[m]; return np.abs(p[:, 0]).max(), (p[:, 2].max() - p[:, 2].min()) / 2, (p[:, 2].max() + p[:, 2].min()) / 2
AH, BH, ZH = ext(yh + 0.04)
def skirt(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; t = np.clip((yh + 0.04 - y) / (yh + 0.04 - Y_HEM), 0, 1)
    a = AH * (1.0 + 0.26 * t * t); b = BH * (1.05 + 0.4 * t)
    e = (np.sqrt((x / a) ** 2 + ((z - ZH) / b) ** 2) - 1) * np.minimum(a, b)
    return smax(e, y - (yh + 0.06), 0.03)
AC, BC, ZC = ext(yc - 0.13, 0.15)
def bodice(P):   # 胸から腰までを、ゆったりした筒で包む（体の線をそのまま写さない）
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; t = np.clip((y - (yh + 0.04)) / (yc - 0.06 - (yh + 0.04)), 0, 1)
    a = AH * (1 - t) + AC * 0.9 * t; b = BH * (1 - t) * 1.05 + BC * 1.08 * t; zc = ZH * (1 - t) + ZC * t
    e = (np.sqrt((x / a) ** 2 + ((z - zc) / b) ** 2) - 1) * np.minimum(a, b)
    return smax(smax(e, y - (yc - 0.05), 0.03), (yh - 0.02) - y, 0.03)
TREE_T, TREE_A = cKDTree(SP[~SARM]), cKDTree(SP[SARM]); SPT, SNT, SPA, SNA = SP[~SARM], SN[~SARM], SP[SARM], SN[SARM]
def sdf_part(P, tree, sp, sn):
    d, i = tree.query(P, k=1, workers=-1); sg = np.sign(((P - sp[i]) * sn[i]).sum(1)); sg[sg == 0] = 1; return d * sg
def gown_field(P):
    """胴（腕を除いた体）を包む患者衣と、腕を包むそでを別々に作って重ねる。
       いっしょに作ると、腕と胴のすき間が患者衣でなめらかにつながり、背中側の二の腕にこぶが残った"""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    robe = smin(smin(sdf_part(P, TREE_T, SPT, SNT), skirt(P), 0.035), bodice(P), 0.03)
    shell = np.abs(robe - 0.011) - 0.0035
    da_s = sdf_part(P, TREE_A, SPA, SNA); sleeve = np.abs(da_s - 0.011) - 0.0035
    scut = np.full(len(P), 1.0)
    for side in (1, -1):                                     # 半そで：肩からひじまでの 45%
        pre = "l-" if side > 0 else "r-"; sh = J[pre + "shoulder"]; el = J[pre + "elbow"]; ab = el - sh
        _, t = seg_dist(P, sh, el)
        scut = np.where(x * side > 0, np.maximum(t - 0.45, -t - 0.3) * 0.25, scut)
    sleeve = smax(sleeve, scut, 0.003)
    shell = np.minimum(shell, sleeve)
    cut = Y_HEM - y                                          # すそ
    cut = np.maximum(cut, np.where(z > 0, y - (yc - 0.07 + 1.4 * np.abs(x)), y - (yc + 0.015)))   # 前は V の襟、後ろは首の付け根
    return smax(shell, cut, 0.004)
gv, gfc = surface("gown", gown_field, (-0.36, Y_HEM - 0.02, -0.25), (0.36, yc + 0.08, 0.25), 0.0055, 9000)

# 室内ばき（はだしに見えないように）：足首より下を、体から少し浮いた殻で包む
def slipper_field(P):
    y = P[:, 1]; d = sdf(P)
    return smax(np.abs(d - 0.007) - 0.003, y - (ya + 0.005), 0.004)
sv_list = []
for pre in ("l-", "r-"):
    an = J[pre + "ankle"]; lo = an + [-0.08, -an[1] - 0.02, -0.1]; hi = an + [0.08, 0.03, 0.22]
    sv_list.append(surface("slip" + pre, slipper_field, lo, hi, 0.004, 900))

# 4. 髪と眼鏡
hv = Vb[Vb[:, 1] > float(J["neck"][1]) + 0.07]
HC = (hv.max(0) + hv.min(0)) / 2; HE = (hv.max(0) - hv.min(0)) / 2
def hair_field(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ang = np.arctan2(x - HC[0], z - HC[2])
    cap = ellipsoid(P, HC + [0, 0.014, -0.014], HE * [1.2, 1.08, 1.16]) - 0.003 * np.sin(ang * 14 + y * 60)
    face = np.maximum((HC[2] + 0.18 * HE[2]) - z, y - (HC[1] + 0.42 * HE[1]))   # 顔の前（ひたいより下）は空ける
    bob = smax(cap, -face, 0.012)
    bob = smax(bob, (HC[1] - 0.55 * HE[1]) - y + 0.02 * np.cos(x * 40), 0.01)    # あごの高さで切りそろえる
    bun = ellipsoid(P, HC + [0, 0.55 * HE[1], -1.0 * HE[2]], (0.038, 0.034, 0.032))
    return smin(bob, bun, 0.012)
hvv, hfc = surface("hair", hair_field, HC - HE * 1.5, HC + HE * 1.5, 0.004, 2500)

L.reset()
def obj(name, v, f, part):
    yz = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)   # y が上 → Blender（z が上、正面 -y）
    ob = L.mesh_object(name, yz(np.asarray(v)), [tuple(int(i) for i in x) for x in f], smooth=True)
    return ob, part
parts = [obj("body", Vb, F, 0.0), obj("gown", gv, gfc, 0.5), obj("hair", hvv, hfc, 0.8)] + [obj("slip%d" % i, v, f, 0.5) for i, (v, f) in enumerate(sv_list)]
def finish(ob, ratio=None, sm=0.0, it=0):
    L.select_only(ob); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    if sm: m = ob.modifiers.new("sm", "SMOOTH"); m.factor = sm; m.iterations = it; bpy.ops.object.modifier_apply(modifier=m.name)
    if ratio: m = ob.modifiers.new("dec", "DECIMATE"); m.ratio = ratio; bpy.ops.object.modifier_apply(modifier=m.name)
finish(parts[0][0], 0.45, 0.4, 2)
finish(parts[1][0], min(1, 9000 / len(gfc)), 0.6, 6)
finish(parts[2][0], min(1, 2600 / len(hfc)), 0.6, 6)
for (ob, _), (v, f) in zip(parts[3:], sv_list): finish(ob, min(1, 700 / len(f)), 0.5, 4)
# 丸い眼鏡（Blender の座標で作る）
def bz(p): return (float(p[0]), float(-p[2]), float(p[1]))
gl = []
for k in ("l-eye", "r-eye"):
    e = J[k] + [0, 0.002, 0.024]
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0165, minor_radius=0.0019, major_segments=28, minor_segments=6, location=bz(e), rotation=(math.pi / 2, 0, 0)); gl.append(bpy.context.object)
    side = 1 if e[0] > 0 else -1; a = e + [side * 0.0165, 0, 0]; b = np.array([side * HE[0] * 1.02, e[1] + 0.004, HC[2] - 0.01])
    mid = (a + b) / 2; d = b - a
    bpy.ops.mesh.primitive_cylinder_add(radius=0.0016, depth=float(np.linalg.norm(d)), vertices=6, location=bz(mid)); c = bpy.context.object
    from mathutils import Vector
    c.rotation_euler = Vector((0, 0, 1)).rotation_difference(Vector(bz(d))).to_euler(); gl.append(c)
e0, e1 = J["l-eye"] + [0, 0.006, 0.026], J["r-eye"] + [0, 0.006, 0.026]
bpy.ops.mesh.primitive_cylinder_add(radius=0.0017, depth=float(np.linalg.norm(e0 - e1)) - 0.033, vertices=6, location=bz((e0 + e1) / 2), rotation=(0, math.pi / 2, 0)); gl.append(bpy.context.object)
for o in bpy.context.scene.objects: o.select_set(False)
for o in gl: o.select_set(True)
bpy.context.view_layer.objects.active = gl[0]; bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); bpy.ops.object.join()
parts.append((gl[0], 1.0))
# 部品の種類を頂点の色に
for ob, part in parts:
    me = ob.data; n = len(me.vertices); ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", np.tile([part, part, part, 1.0], n).astype(np.float32)); me.color_attributes.active_color = ca
for o in bpy.context.scene.objects: o.select_set(False)
for ob, _ in parts: ob.select_set(True)
bpy.context.view_layer.objects.active = parts[0][0]; bpy.ops.object.join(); ob = parts[0][0]; ob.name = "hub_body"
bpy.ops.object.shade_smooth()
mat = bpy.data.materials.new("body"); mat.use_nodes = True
vc = mat.node_tree.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
bsdf = mat.node_tree.nodes["Principled BSDF"]; ramp = mat.node_tree.nodes.new("ShaderNodeValToRGB")
el = ramp.color_ramp.elements; el[0].color = (0.75, 0.62, 0.55, 1); el[1].color = (0.9, 0.9, 0.95, 1)
mat.node_tree.links.new(vc.outputs["Color"], ramp.inputs["Fac"]); mat.node_tree.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
ob.data.materials.clear(); ob.data.materials.append(mat)
for uvl in list(ob.data.uv_layers): ob.data.uv_layers.remove(uvl)   # 模様は使わない（軽くする）
size = L.export_glb([ob], os.path.join(L.OUT_MODELS, "hub_body.raw.glb"))
keep = ["l-eye", "r-eye", "head", "neck", "spine-1", "spine-2", "spine-3", "spine-4", "pelvis", "l-clavicle", "r-clavicle", "l-shoulder", "r-shoulder", "l-hand", "r-hand", "l-elbow", "r-elbow", "l-upper-leg", "r-upper-leg", "l-knee", "r-knee", "l-ankle", "r-ankle"]
out = {k: [round(float(x), 4) for x in J[k]] for k in keep if k in J}
json.dump({"height": 1.7, "joints": out}, open(os.path.join(ROOT, "public", "static", "data", "hub.json"), "w"), ensure_ascii=False, indent=1)
print("STATS", json.dumps({"raw_bytes": size, "tris": sum(len(p.vertices) - 2 for p in ob.data.polygons), "joints": len(out)}), round(time.time() - T0, 1))
if "--preview" in sys.argv:   # 4方向（斜め前・正面・真横・後ろ）の確認用の画像
    from mathutils import Vector
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.render.resolution_x = 520; sc.render.resolution_y = 900
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.02, 0.025, 1); sc.world = w
    cd = bpy.data.cameras.new("cam"); cd.lens = 85; cam = bpy.data.objects.new("cam", cd); sc.collection.objects.link(cam); sc.camera = cam
    for pos, en in (((1.5, -2.5, 2.6), 900), ((-2.5, -1.0, 1.2), 400), ((0.5, 2.5, 2.0), 500)):
        ld = bpy.data.lights.new("L", "AREA"); ld.energy = en; ld.size = 2; lo = bpy.data.objects.new("L", ld); lo.location = pos
        lo.rotation_euler = (Vector((0, 0, 0.9)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(lo)
    from PIL import Image; ims = []
    for k, d in (("persp", (0.7, -1, 0.15)), ("front", (0, -1, 0.02)), ("side", (1, 0, 0.02)), ("back", (0, 1, 0.02))):
        v = Vector(d).normalized() * 6.2; cam.location = v + Vector((0, 0, 0.88)); cam.rotation_euler = (-v).to_track_quat("-Z", "Y").to_euler()
        pth = os.path.join(L.OUT_PREVIEW, f"_hub_{k}.png"); sc.render.filepath = pth; bpy.ops.render.render(write_still=True); ims.append(Image.open(pth).convert("RGB")); os.remove(pth)
    sheet = Image.new("RGB", (520 * 4, 900)); [sheet.paste(im, (i * 520, 0)) for i, im in enumerate(ims)]
    sheet.save(os.path.join(L.OUT_PREVIEW, "hub_body.jpg"), quality=88); print("PREVIEW ok")
