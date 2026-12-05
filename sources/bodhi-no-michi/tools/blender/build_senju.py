# 千手観音を Blender で作る（阿修羅の手順を流用）：一面、合掌する正面の手に、左右へ扇のように開く脇手と、背に円く広がる多くの小さな手（千手）。宝冠と高い髻、金の肌
import bpy, bmesh, math, sys, json, struct, os
from mathutils import Vector, Matrix, kdtree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
KIND = ARGS[0] if ARGS else 'senju'
BODHI = KIND in ('monju', 'fugen', 'miroku', 'amida')
AMIDA = KIND == 'amida'   # 阿弥陀：如来なので冠と飾りなし、螺髪の肉髻、幅広い袈裟   # 文殊・普賢：T 字のまま（腕はゲームの骨で動かす）、脇手と千手なし
COL = {'senju': dict(skin=(0.86, 0.68, 0.4), skirt=(0.66, 0.34, 0.3), sash=(0.36, 0.52, 0.5)),
       'monju': dict(skin=(0.86, 0.7, 0.46), skirt=(0.34, 0.48, 0.62), sash=(0.82, 0.62, 0.36)),
       'fugen': dict(skin=(0.92, 0.82, 0.66), skirt=(0.74, 0.46, 0.52), sash=(0.5, 0.62, 0.52)),
       'amida': dict(skin=(0.9, 0.74, 0.42), skirt=(0.78, 0.56, 0.34), sash=(0.74, 0.5, 0.3)),
       'miroku': dict(skin=(0.86, 0.7, 0.52), skirt=(0.52, 0.5, 0.62), sash=(0.78, 0.4, 0.3))}[KIND]   # 弥勒：木彫りの温かい肌（広隆寺の像を手本に）
OUT = ARGS[1] if len(ARGS) > 1 else '/tmp/nio.bin'
PREVIEW = ARGS[2] if len(ARGS) > 2 else ''
STAGE = int(ARGS[3]) if len(ARGS) > 3 else 99
H = 2.0

def sm(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)
def gauss(d, r): return math.exp(-(d / r) ** 2)

# ── 1. 土台の人体 ──
body = bpy.data.objects['GEO-body_male_realistic']
eyes = [bpy.data.objects['GEO-body_male_realistic.eye.L'], bpy.data.objects['GEO-body_male_realistic.eye.R']]
keep = set([body] + eyes)
for ob in list(bpy.data.objects):
    if ob not in keep: bpy.data.objects.remove(ob, do_unlink=True)
for ob in keep:
    ob.animation_data_clear()
    for m in list(ob.modifiers):
        if m.type != 'MULTIRES': ob.modifiers.remove(m)
bpy.context.view_layer.objects.active = body
for ob in bpy.context.view_layer.objects: ob.select_set(False)
body.select_set(True)
mr = [m for m in body.modifiers if m.type == 'MULTIRES'][0]
mr.levels = 2
bpy.ops.object.modifier_apply(modifier=mr.name)
# 目は体の子：ワールド座標で固定してから親を外す
for e in eyes:
    mw = e.matrix_world.copy(); e.parent = None; e.matrix_world = mw
# 原点へ・高さ H へ
zmin = min((body.matrix_world @ v.co).z for v in body.data.vertices)
zmax = max((body.matrix_world @ v.co).z for v in body.data.vertices)
cx = body.matrix_world.translation.x
S = H / (zmax - zmin)
for ob in [body] + eyes:
    mw = ob.matrix_world.copy()
    t = Matrix.Translation((-cx, 0, -zmin))
    ob.matrix_world = Matrix.Scale(S, 4) @ t @ mw
    bpy.context.view_layer.update()
    me = ob.data
    me.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4)
print('verts after multires', len(body.data.vertices))

# 減らす（ゲーム用に約 6 万面）
dec = body.modifiers.new('dec', 'DECIMATE'); dec.ratio = 34000 / max(1, len(body.data.polygons) * 2)
bpy.context.view_layer.objects.active = body; bpy.ops.object.modifier_apply(modifier='dec')
print('verts after decimate', len(body.data.vertices))

V = body.data.vertices
def P(): return [v.co.copy() for v in V]

# ── 2. 関節の推定（A字の姿勢） ──
def slice_center(z, xr=None, dz=0.02):
    pts = [v.co for v in V if abs(v.co.z - z) < dz and (xr is None or xr[0] <= v.co.x <= xr[1])]
    if not pts: return None
    c = Vector((0, 0, 0))
    for p in pts: c += p
    return c / len(pts)
tipL = max(V, key=lambda v: v.co.x).co.copy()                 # 左手の指先（+X が本人の左）
shL = Vector((0.105 * H, 0, 0.815 * H)); c = slice_center(0.80 * H, (0.06 * H, 0.14 * H)); shL.y = c.y if c else 0
armDir = (tipL - shL).normalized(); L = (tipL - shL).length
print('arm dir', tuple(round(x, 3) for x in armDir), 'len', round(L, 3))

# ── 3. 腕を水平に（T字）：Blender の骨と自動の重み（ボーンヒート）で回す ──
def tposeArms():
    global shL
    tips = {1: max(V, key=lambda v: v.co.x).co.copy(), -1: min(V, key=lambda v: v.co.x).co.copy()}
    ad = bpy.data.armatures.new('pose'); rig = bpy.data.objects.new('pose', ad); bpy.context.scene.collection.objects.link(rig)
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    bpy.context.view_layer.objects.active = rig; rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = ad.edit_bones
    root = eb.new('root'); root.head = (0, 0, 0.5 * H); root.tail = (0, 0, 0.75 * H)
    chest = eb.new('chest'); chest.head = root.tail; chest.tail = (0, 0, 0.86 * H); chest.parent = root
    neck = eb.new('neck'); neck.head = chest.tail; neck.tail = (0, 0, 0.98 * H); neck.parent = chest
    legs = []
    for side, nm in ((1, 'L'), (-1, 'R')):
        th = eb.new('th' + nm); th.head = (side * 0.05 * H, 0, 0.5 * H); th.tail = (side * 0.05 * H, 0, 0.27 * H); th.parent = root
        sh_ = eb.new('sh' + nm); sh_.head = th.tail; sh_.tail = (side * 0.05 * H, 0, 0.04 * H); sh_.parent = th
        sh = Vector((side * shL.x, shL.y, shL.z)); tip = tips[side]
        cl = eb.new('cl' + nm); cl.head = (side * 0.02 * H, shL.y, shL.z); cl.tail = sh; cl.parent = chest
        el = sh + (tip - sh) * 0.43; wr = sh + (tip - sh) * 0.79
        ua = eb.new('ua' + nm); ua.head = sh; ua.tail = el; ua.parent = cl
        fa = eb.new('fa' + nm); fa.head = el; fa.tail = wr; fa.parent = ua
        hd = eb.new('hd' + nm); hd.head = wr; hd.tail = tip; hd.parent = fa
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    bpy.ops.object.mode_set(mode='POSE')
    for side, nm in ((1, 'L'), (-1, 'R')):
        tgt = Vector((side, 0, 0))
        for bn in ('ua', 'fa', 'hd'):
            pb = rig.pose.bones[bn + nm]; bone = pb.bone
            bpy.context.view_layer.update()
            cur = (pb.tail - pb.head).normalized()            # いまの向き（親の回転を含む）
            qw = cur.rotation_difference(tgt)
            # 骨の空間へ：回転は親の向きに対して与える
            pm = pb.matrix.to_3x3()
            local = pm.inverted() @ qw.to_matrix() @ pm
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = (pb.rotation_quaternion.to_matrix() @ local).to_quaternion()
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    bpy.context.view_layer.objects.active = body; body.select_set(True)
    mod = [m for m in body.modifiers if m.type == 'ARMATURE'][0]
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mw = body.matrix_world.copy(); body.parent = None; body.matrix_world = mw
    body.vertex_groups.clear()
    bpy.data.objects.remove(rig, do_unlink=True)
tposeArms()
# 若い修行僧の細身：胴を細く、腕と脚も締める
yc0 = sum(v.co.y for v in V if abs(v.co.z - 0.62 * H) < 0.02) / max(1, len([v for v in V if abs(v.co.z - 0.62 * H) < 0.02]))
for v in V:
    p = v.co
    if p.z < 0.88 * H:
        if abs(p.x) < 0.11 * H or p.z < 0.75 * H:
            k = sm((p.z - 0.05 * H) / 0.2)                       # 足首より下は変えない
            v.co.x = p.x * (1 - 0.07 * k); v.co.y = yc0 + (p.y - yc0) * (1 - 0.05 * k)
        else:
            # 腕：腕の芯（肩の高さ）へ寄せる
            v.co.y = shL.y + (p.y - shL.y) * 0.9; v.co.z = shL.z + (p.z - shL.z) * 0.9
tipL = max(V, key=lambda v: v.co.x).co.copy()
print('tip after T', tuple(round(x, 3) for x in tipL))

if False:
    # ── 4. 筋肉を盛る：肩幅を広げ、各部を法線方向へふくらませる ──
    body.data.update(); body.data.calc_normals_split() if hasattr(body.data, 'calc_normals_split') else None
    N = [v.normal.copy() for v in V]
    def blobs(side):
        s = side
        return [  # (中心, 半径, 量)
            (Vector((s * 0.075, -0.115, 1.47)), 0.11, 0.035),   # 胸筋
            (Vector((s * 0.2, -0.01, 1.6)), 0.09, 0.04),       # 三角筋
            (Vector((s * 0.1, 0.06, 1.62)), 0.1, 0.03),        # 僧帽筋
            (Vector((s * 0.15, 0.06, 1.38)), 0.13, 0.03),      # 広背筋
            (Vector((s * 0.36, -0.03, 1.63)), 0.08, 0.032),    # 二頭筋
            (Vector((s * 0.34, 0.03, 1.62)), 0.08, 0.03),      # 三頭筋
            (Vector((s * 0.55, -0.01, 1.63)), 0.08, 0.022),    # 前腕
            (Vector((s * 0.1, -0.06, 0.86)), 0.15, 0.045),     # 大腿四頭筋
            (Vector((s * 0.12, 0.02, 0.98)), 0.13, 0.03),      # 腰回り
            (Vector((s * 0.1, 0.05, 0.42)), 0.09, 0.032),      # ふくらはぎ
            (Vector((s * 0.13, -0.02, 0.62)), 0.07, 0.015),    # 膝まわり
            (Vector((s * 0.045, 0.01, 1.74)), 0.06, 0.03),     # 首（太く）
            (Vector((s * 0.065, 0.03, 1.69)), 0.06, 0.025),    # 首の付け根
        ]
    B = blobs(1) + blobs(-1)
    for i, v in enumerate(V):
        p = v.co; d = 0.0
        for c, r, a in B: d += a * gauss((p - c).length, r)
        # 腹筋の段（格子状に）
        if -0.16 < p.y < -0.05 and 1.15 < p.z < 1.42 and abs(p.x) < 0.11:
            d += 0.006 * (0.5 + 0.5 * math.cos((p.z - 1.15) / 0.09 * 2 * math.pi)) * (0.6 + 0.4 * math.cos(p.x / 0.11 * math.pi))
        v.co = p + N[i] * d
    # 肩幅と胸を広げる（胴の上半分を左右へ）
    for v in V:
        p = v.co
        k = sm((p.z - 1.2) / 0.25) * (1 - sm((p.z - 1.75) / 0.1))
        if abs(p.x) < 0.3: v.co.x = p.x * (1 + 0.12 * k)
        elif k > 0: v.co.x = p.x + math.copysign(0.3 * 0.12 * k, p.x)
    body.data.update()


# ── 5. 顔：忿怒の相（眉を寄せて下げる・小鼻を張る・阿は口を開き、吽は口角を下げる） ──
def centroid(ob):
    c = Vector((0, 0, 0))
    for v in ob.data.vertices: c += v.co
    return c / len(ob.data.vertices)
eL, eR = centroid(eyes[0]), centroid(eyes[1])
if eL.x < eR.x: eL, eR = eR, eL
eC = (eL + eR) / 2
# 顔の正中の横顔から、鼻先・口・顎の高さを求める
prof = sorted([(v.co.z, v.co.y) for v in V if abs(v.co.x) < 0.006 and eC.z - 0.2 < v.co.z < eC.z + 0.02 and v.co.y < eC.y + 0.02])
def front_at(z): 
    ys = [y for zz, y in prof if abs(zz - z) < 0.004]
    return min(ys) if ys else None
zs = [eC.z - i * 0.002 for i in range(0, 100)]
fy = [(z, front_at(z)) for z in zs]; fy = [(z, y) for z, y in fy if y is not None]
noseZ, noseY = min(fy, key=lambda t: t[1])
# 鼻の付け根（鼻先の下で前後が一気に引っ込む所）→ 口の合わせ目はその 2.6cm 下 → 顎の下は横顔が首へ引っ込む所
subZ = next((z for z, y in fy if z < noseZ - 0.008 and y > noseY + 0.014), noseZ - 0.024)
mouthZ = subZ - 0.026
mouthY = front_at(mouthZ) or (noseY + 0.012)
chinZ = mouthZ - 0.05
prev = None
for z, y in fy:
    if z < mouthZ - 0.03 and prev is not None and y - prev > 0.008: chinZ = z; break
    prev = y
print('face eye', tuple(round(x, 3) for x in eC), 'nose', round(noseZ, 3), 'mouth', round(mouthZ, 3), 'chin', round(chinZ, 3))
FACE = {'mouth': None}
if False:
    def push(c, r, d):
        for v in V:
            dd = (v.co - c).length
            if dd < r * 2.5: v.co += d * gauss(dd, r)
    for sg, e in ((1, eL), (-1, eR)):
        # 眉の内側を大きく下げて寄せ、外側は吊り上げる
        push(Vector((sg * 0.012, e.y - 0.014, e.z + 0.02)), 0.012, Vector((-sg * 0.007, -0.014, -0.022)))
        push(Vector((sg * 0.028, e.y - 0.012, e.z + 0.024)), 0.016, Vector((0, -0.018, -0.01)))
        push(Vector((sg * 0.052, e.y - 0.004, e.z + 0.026)), 0.012, Vector((0, -0.008, 0.008)))
        # 下まぶたと頬を押し上げて睨ませる
        push(Vector((sg * 0.03, e.y - 0.008, e.z - 0.016)), 0.01, Vector((0, -0.005, 0.005)))
        push(Vector((sg * 0.04, e.y - 0.004, e.z - 0.034)), 0.016, Vector((0, -0.008, 0.006)))
        # こめかみの怒張
        push(Vector((sg * 0.07, e.y + 0.03, e.z + 0.02)), 0.014, Vector((sg * 0.004, 0, 0)))
        # 小鼻を張る
        push(Vector((sg * 0.016, noseY + 0.012, noseZ - 0.006)), 0.009, Vector((sg * 0.007, -0.001, 0.002)))
        # 頬を盛り上げ、法令線を深く
        push(Vector((sg * 0.03, noseY + 0.02, noseZ - 0.012)), 0.012, Vector((0, -0.004, 0.004)))
    # 眉間の縦皺
    for sg in (1, -1): push(Vector((sg * 0.005, eC.y - 0.022, eC.z + 0.026)), 0.004, Vector((0, 0.004, 0)))
    # 額の横皺
    for zz in (0.05, 0.066):
        for xx in (-0.04, -0.02, 0, 0.02, 0.04): push(Vector((xx, eC.y - 0.012, eC.z + zz)), 0.006, Vector((0, 0.0025, 0)))
    if KIND == 'a':
        # 顎を下げて口を開く（蝶番は耳の前）
        hinge = Vector((0, eC.y + 0.06, eC.z - 0.03)); ang = math.radians(17)
        push(Vector((0, mouthY - 0.004, mouthZ + 0.008)), 0.012, Vector((0, -0.002, 0.005)))
        R = Matrix.Rotation(ang, 4, 'X')
        for v in V:
            p = v.co
            if p.y > mouthY + 0.04 or abs(p.x) > 0.075 or p.z > mouthZ + 0.004 or p.z < chinZ - 0.035: continue
            w = sm((mouthZ + 0.002 - p.z) / 0.006) * (1 - sm((chinZ - 0.012 - p.z) / 0.022)) * (1 - sm((abs(p.x) - 0.03) / 0.05)) * (1 - sm((p.y - mouthY - 0.006) / 0.045))
            q = hinge + (R @ (p - hinge))
            if 0.08 < w < 0.92 and abs(p.x) < 0.03 and p.z > mouthZ - 0.03: FACE.setdefault('gap', {})[v.index] = w
            v.co = p.lerp(q, w)
        FACE['mouth'] = (Vector((0, mouthY, mouthZ - 0.008)), 0.024, 0.011)
    else:
        # 吽：口角を強く下げ、下唇を押し上げる
        for sg in (1, -1): push(Vector((sg * 0.024, mouthY + 0.004, mouthZ)), 0.008, Vector((0, 0.001, -0.011)))
        push(Vector((0, mouthY, mouthZ + 0.004)), 0.01, Vector((0, 0.002, -0.002)))
        push(Vector((0, mouthY - 0.002, mouthZ - 0.008)), 0.008, Vector((0, -0.002, 0.003)))
        push(Vector((0, mouthY - 0.004, chinZ + 0.012)), 0.012, Vector((0, -0.004, 0.003)))
    body.data.update()

# 蓮の顔：静かな意志（まぶたを少し伏せ、口角をわずかに上げ、眉をやや寄せる）
def mpush(c, r, d):
    for v in V:
        dd = (v.co - c).length
        if dd < r * 2.5: v.co += d * gauss(dd, r)
if STAGE >= 3:
    for sg, e in ((1, eL), (-1, eR)):
        mpush(Vector((sg * 0.03, e.y - 0.011, e.z + 0.009)), 0.008, Vector((0, -0.0008, -0.0032)))   # 上まぶたを少し伏せる
        mpush(Vector((sg * 0.03, e.y - 0.01, e.z - 0.01)), 0.007, Vector((0, -0.0006, 0.0012)))      # 下まぶたをわずかに上げる
        mpush(Vector((sg * 0.022, mouthY + 0.004, mouthZ)), 0.006, Vector((0, -0.0004, 0.0014)))      # 口角をわずかに上げる（慈しみの笑み）
        mpush(Vector((sg * 0.03, e.y - 0.011, e.z + 0.009)), 0.008, Vector((0, -0.0004, -0.0022)))   # まぶたをさらに伏せる（半眼）
    body.data.update()
# 三面六臂：頭を左右に写して三面に、腕を上下に写して六臂に（写した部分も体の一部として骨に結びつける）
ARMJ = {}
if STAGE >= 3:
    bm = bmesh.new(); bm.from_mesh(body.data); dk = bm.verts.layers.int.new('dupk'); bm.verts.ensure_lookup_table()
    neckZ = 0.86 * H; hc = Vector((0, eC.y + 0.03, eC.z))
    def dup(sel, M):
        faces = [f for f in bm.faces if all(sel(v.co) for v in f.verts)]
        res = bmesh.ops.duplicate(bm, geom=faces)
        vs = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
        bmesh.ops.transform(bm, matrix=M, verts=vs)
        for v in vs: v[dk] = 1
    for ang in ():                                            # 千手観音は一面
        M = Matrix.Translation(hc) @ Matrix.Rotation(math.radians(ang), 4, 'Z') @ Matrix.Scale(0.9, 4) @ Matrix.Translation(-hc)
        M = Matrix.Translation((math.copysign(0.085, ang), 0.045, -0.006)) @ M
        dup(lambda p: p.z > neckZ + 0.015 and abs(p.x) < 0.13 and p.y < eC.y + 0.015, M)   # 顔の前半分だけ写す（後頭部が正面の顔を突き抜けないように）
        for e in list(eyes)[:2]:
            e2 = e.copy(); e2.data = e.data.copy(); bpy.context.scene.collection.objects.link(e2)
            e2.data.transform(M); eyes.append(e2)
    # 六臂を興福寺の像に近い構えに組む：正面の一対は合掌、中の一対は斜め前へ開き、上の一対は頭上へ掲げる。
    # 腕は「肩で回す → 肘で曲げる」を安静の T 字の上で合成する（肘の曲げを先に、肩の回しを後に掛ける）。
    tipx0 = max(v.co.x for v in bm.verts); Lr0 = tipx0 - shL.x
    # 千手の元になる手：T 字のままの左手だけを取り出しておく
    hand_bm = bm.copy(); bmesh.ops.delete(hand_bm, geom=[v for v in hand_bm.verts if not (v.co.x > shL.x + Lr0 * 0.76)], context='VERTS')
    def R(axis, deg): return Matrix.Rotation(math.radians(deg), 3, axis)
    def arm_mats(sg, down, fwd, bend, bend_up, inward=0.0):
        # down: 肩で下げる角度（負で上げる） fwd: 前へ振る角度 bend: 肘で前へ曲げる角度 bend_up: 肘で上へ曲げる角度
        Ms = R('Z', -sg * fwd) @ R('Y', sg * down)
        Me = R('Z', -sg * bend) @ R('Y', -sg * bend_up) @ R('X', inward)
        return Ms, Me
    def pose(verts, sg, sh, Ms, Me, off=Vector()):
        el = sh + Vector((sg * Lr0 * 0.43, 0, 0))
        for v in verts:
            p = v.co.copy()
            if p.x * sg > el.x * sg - 0.01:
                t = sm((p.x * sg - (el.x * sg - 0.03)) / 0.06)          # 肘のまわりはなめらかに
                p = p.lerp(el + Me @ (p - el), t)
            v.co = sh + Ms @ (p - sh) + off
    ARMJ.clear()
    for sg, n in ((1, 'L'), (-1, 'R')):
        sh = Vector((sg * shL.x, shL.y, shL.z))
        sel = lambda p, sg=sg: p.x * sg > shL.x + 0.03 and p.z > shL.z - 0.3
        dsel = lambda p, sg=sg: p.x * sg > shL.x + 0.075 and p.z > shL.z - 0.3     # 写すのは腕だけ（肩の肌まで写すと胴に重なってちらつく）
        for k_, (down, fwd, bend, bup) in enumerate(() if BODHI else ((-66, -6, 0, 58), (-38, 4, 20, 34), (-12, 14, 34, 14), (14, 22, 40, -4), (40, 18, 30, -18))):
            off = Vector((-sg * 0.03, 0.03 + 0.012 * k_, -0.01 * k_))
            faces = [f for f in bm.faces if all(dsel(v.co) and v[dk] == 0 for v in f.verts)]
            res = bmesh.ops.duplicate(bm, geom=faces)
            vs = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
            for v in vs: v[dk] = 2
            # 切り口（開いた縁）を肩の奥へ絞り込み、胴の中に沈める（付け根が板のようにめくれて見えないように）
            ring = [v for v in vs if v.is_boundary]
            if ring:
                rc = sum((v.co for v in ring), Vector()) / len(ring)
                tuck = rc + Vector((-sg * 0.05, 0, 0))
                for v in ring: v.co = v.co.lerp(tuck, 0.75)
                near = [v for v in vs if not v.is_boundary and (v.co - rc).length < 0.05]
                for v in near: v.co = v.co.lerp(rc + Vector((-sg * 0.02, 0, 0)), 0.3)
            Ms, Me = arm_mats(sg, down, fwd, bend, bup)
            pose(vs, sg, sh, Ms, Me, off)
        # 正面の一対（骨に結ぶ本来の腕）：合掌
        if BODHI: continue
        base = [v for v in bm.verts if v[dk] == 0 and sel(v.co)]
        Ms, Me = arm_mats(sg, 66, 34, 122, 0, 0)
        pose(base, sg, sh, Ms, Me)
        el0 = sh + Vector((sg * Lr0 * 0.43, 0, 0)); ha0 = sh + Vector((sg * Lr0 * 0.79, 0, 0))
        el = sh + Ms @ (el0 - sh); ha = sh + Ms @ (el0 + Me @ (ha0 - el0) - sh)
        ARMJ['arm' + n] = sh.copy(); ARMJ['fore' + n] = el; ARMJ['hand' + n] = ha
    bm.to_mesh(body.data); bm.free(); body.data.update()
ROBE_C = (0.48, 0.5, 0.57)        # 墨染めの衣：黒は使わず、灰がかった藍
WHITE = (0.95, 0.94, 0.9)
# ── 6. 衣装と持ち物（別の部品として作り、あとで一つにする） ──
parts = []
def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    return ob
def tube(name, rings, seg, fn):
    # fn(t, a) -> 位置。t=0..1 上から下、a=0..2π
    bm = bmesh.new(); grid = []
    for i in range(rings + 1):
        row = []
        for j in range(seg):
            row.append(bm.verts.new(fn(i / rings, j / seg * 2 * math.pi)))
        grid.append(row)
    for i in range(rings):
        for j in range(seg):
            a, b, c, d = grid[i][j], grid[i][(j + 1) % seg], grid[i + 1][(j + 1) % seg], grid[i + 1][j]
            bm.faces.new((a, b, c, d))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm)
if STAGE >= 3 and not BODHI:
    # 千手：背に二重の円で広がる小さな手（元の手を軽くしてから写す）。胸の骨に固く結ぶ
    hob = new_obj('handsrc', hand_bm)
    dm = hob.modifiers.new('d', 'DECIMATE'); dm.ratio = 0.07
    for o2 in bpy.context.view_layer.objects: o2.select_set(False)
    bpy.context.view_layer.objects.active = hob; hob.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    src = hob.data; wr = Vector((shL.x + Lr0 * 0.77, shL.y, shL.z))
    hbm = bmesh.new(); C = Vector((0, shL.y + 0.2, shL.z + 0.02))
    for R_, n_, s_, back in ((0.6, 11, 0.85, 0.0), (0.82, 13, 0.7, 0.05)):
        for sg in (1, -1):
            for k in range(n_):
                phi = math.radians(-35 + 116 * k / (n_ - 1) + (4 if R_ > 0.7 else 0))
                n0 = len(hbm.verts); hbm.from_mesh(src); hbm.verts.ensure_lookup_table()
                M = Matrix.Translation(C + Vector((sg * math.cos(phi) * R_, back, math.sin(phi) * R_))) @ Matrix.Rotation(-sg * phi, 4, 'Y') @ Matrix.Rotation(math.radians(-90), 4, 'X') @ Matrix.Scale(s_, 4)
                if sg < 0: M = M @ Matrix.Scale(-1, 4, Vector((1, 0, 0)))
                M = M @ Matrix.Translation(-wr)
                bmesh.ops.transform(hbm, matrix=M, verts=hbm.verts[n0:])
    bmesh.ops.recalc_face_normals(hbm, faces=hbm.faces)
    bpy.data.objects.remove(hob, do_unlink=True)
    hh = new_obj('halohands', hbm); hh['col'] = (0.86, 0.68, 0.4); hh['bone'] = 'chest'; parts.append(hh)
    # 光背の輪：千手の内側に細い金の輪
    def ring(t, a):
        ang = t * 2 * math.pi; rr = 0.5 + 0.012 * math.cos(a)
        return C + Vector((math.cos(ang) * rr, 0.03 + 0.012 * math.sin(a), math.sin(ang) * rr))
    rg = tube('haloring', 72, 6, ring); rg['col'] = (0.84, 0.66, 0.3); rg['bone'] = 'chest'; parts.append(rg)
def body_radius(z, a):
    # 腰の断面の半径（その方向）を体から測る
    best = 0.0
    dx, dy = math.cos(a), math.sin(a)
    for v in V:
        if abs(v.co.z - z) < 0.02 and abs(v.co.x) < 0.3:
            r = v.co.x * dx + (v.co.y - yc) * dy
            if r > best: best = r
    return best
yc = sum(v.co.y for v in V if abs(v.co.z - 1.05) < 0.02) / max(1, len([v for v in V if abs(v.co.z - 1.05) < 0.02]))
if STAGE >= 4:
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([v.co.copy() for v in V], [tuple(p.vertices) for p in body.data.polygons])
    waistZ = 0.57 * H; zHem = 0.04 * H
    rad0 = {j: max(body_radius(waistZ, j / 48 * 2 * math.pi), 0.07) + 0.016 for j in range(48)}
    def skirt(t, a):
        j = int(round(a / (2 * math.pi) * 48)) % 48
        z = waistZ + (zHem - waistZ) * t
        fold = (0.003 + 0.012 * t) * math.sin(a * 14 + t * 2) + 0.004 * math.sin(a * 5)
        r = rad0[j] * (1 + 0.06 * t) + 0.012 + 0.05 * t ** 1.5 + fold
        return Vector((math.cos(a) * r * 1.06, yc + math.sin(a) * r, z))
    sk = tube('skirt', 26, 96, skirt); sk['col'] = COL['skirt']; sk['loose'] = 'skirt'; parts.append(sk)
    def obi(t, a):
        r = max(body_radius(waistZ, a), 0.07) + 0.026
        return Vector((math.cos(a) * r * 1.07, yc + math.sin(a) * r, waistZ + 0.03 - 0.06 * t))
    ob_ = tube('obi', 3, 64, obi); ob_['col'] = (0.8, 0.66, 0.38); parts.append(ob_)
    # 条帛：左肩から右の腰へ斜めにかかる布（体の面に沿わせる）
    def sash_pt(u):
        p0 = Vector((0.11, yc, 0.82 * H)); p1 = Vector((-0.12, yc, 0.6 * H))
        q = p0.lerp(p1, u); q.y = yc - 0.3 if u < 0.999 else q.y
        co, n, _, _ = bvh.find_nearest(Vector((q.x, yc - 0.2, q.z)))
        return co + n * 0.012
    def sash(t, a):
        p = sash_pt(t); co, n, _, _ = bvh.find_nearest(p)
        d = (sash_pt(min(1, t + 0.02)) - sash_pt(max(0, t - 0.02))).normalized(); side = d.cross(n).normalized()
        return p + side * math.cos(a) * (0.085 if AMIDA else 0.03) + n * math.sin(a) * 0.004
    sh_ = tube('sash', 40, 8, sash); sh_['col'] = COL['sash']; parts.append(sh_)
    # 胸飾り（瓔珞の輪）
    def neck(t, a):
        ang = (t - 0.5) * math.pi * 1.1; p = Vector((math.sin(ang) * 0.1, yc - 0.3, 0.82 * H - math.cos(ang) * 0.06))
        co, n, _, _ = bvh.find_nearest(Vector((p.x, yc - 0.2, p.z))); return co + n * (0.01 + 0.005 * math.sin(a)) + Vector((0, 0, 0.005 * math.cos(a)))
    # （胸飾りは体の面への沿わせ方を直すまで外す）
    # 髪：三つの顔の継ぎ目を覆う頭巾のような髪の殻と、頭頂の低い髻
    hcc = Vector((0, eC.y + 0.04, eC.z + 0.012))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=1.0)
    for v in bm.verts:
        d = v.co.copy(); v.co = Vector((hcc.x + d.x * 0.122, hcc.y + d.y * 0.126, hcc.z + d.z * 0.116 - 0.012))
    kill = []
    for v in bm.verts:
        p = v.co
        th = math.degrees(math.atan2(p.x - hcc.x, -(p.y - hcc.y)))            # 0 = 正面、±78 = 左右の顔
        inFace = (abs(th) < 36 and p.z < eC.z + 0.045) or (abs(th) < 100 and p.z < eC.z + 0.01)
        if inFace or p.z < eC.z - 0.085: kill.append(v)
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    hr = new_obj('hair', bm); hr['col'] = (0.2, 0.22, 0.3); hr['bone'] = 'head'; parts.append(hr)
    def bun(t, a):
        r = (0.045 + 0.022 * math.sin(math.pi * min(1, t * 1.2))) * (1 - 0.5 * max(0, t - 0.8) / 0.2)
        return Vector((math.cos(a) * r, hcc.y + math.sin(a) * r, hcc.z + 0.085 + 0.12 * t))
    if AMIDA:
        # 阿弥陀：螺髪の粒が並ぶ、低く広い肉髻
        def ush(t, a):
            r = (0.07 * math.sin(math.pi * min(1, 0.25 + t * 0.9)) + 0.004 * math.sin(a * 9) * math.sin(t * 18)) * (1 - 0.6 * max(0, t - 0.7) / 0.3)
            return Vector((math.cos(a) * r, hcc.y + 0.01 + math.sin(a) * r, hcc.z + 0.07 + 0.075 * t))
        bn = tube('bun', 14, 48, ush); bn['col'] = (0.18, 0.22, 0.34); bn['bone'] = 'head'; parts.append(bn)
    elif KIND == 'monju':
        # 文殊：頭上の五つの髻（五髻）
        for k5, (ox, oy, sc5) in enumerate(((0, 0, 1.0), (0.05, -0.02, 0.7), (-0.05, -0.02, 0.7), (0.04, 0.04, 0.7), (-0.04, 0.04, 0.7))):
            def bun5(t, a, ox=ox, oy=oy, sc5=sc5):
                r = (0.024 + 0.014 * math.sin(math.pi * min(1, t * 1.2))) * sc5 * (1 - 0.5 * max(0, t - 0.8) / 0.2)
                return Vector((ox + math.cos(a) * r, hcc.y + oy + math.sin(a) * r, hcc.z + 0.08 + 0.06 * sc5 * t))
            b5 = tube('bun5_%d' % k5, 8, 20, bun5); b5['col'] = (0.2, 0.22, 0.3); b5['bone'] = 'head'; parts.append(b5)
    else:
        bn = tube('bun', 10, 32, bun); bn['col'] = (0.2, 0.22, 0.3); bn['bone'] = 'head'; parts.append(bn)
    # 宝冠：額の上をめぐる金の帯と、正面と左右に立つ花形の飾り
    def crown(t, a):
        f = math.atan2(math.sin(a + math.pi / 2), math.cos(a + math.pi / 2))      # 0 = 正面
        orn = max(0.0, 1 - abs(f) / 0.22) ** 1.5 * 0.06 + max(0.0, 1 - abs(abs(f) - 1.25) / 0.16) ** 1.5 * 0.04
        top = 0.024 + orn
        return Vector((math.cos(a) * 0.128, hcc.y + math.sin(a) * 0.132, hcc.z + 0.02 + top * (1 - t)))
    if not AMIDA: cr = tube('crown', 3, 160, crown); cr['col'] = (0.86, 0.68, 0.32); cr['bone'] = 'head'; parts.append(cr)

# ── 7. 色（頂点色）と、凹みの重ね塗り ──
SKIN = (0.92, 0.78, 0.66); HAIR = (0.7, 0.72, 0.76); LIP = (0.86, 0.6, 0.55)
def paint(ob, fn):
    me = ob.data
    if 'Col' not in me.color_attributes: me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca = me.color_attributes['Col']
    for i, v in enumerate(me.vertices): ca.data[i].color = fn(v.co, i)
def body_col(p, i):
    c = list(COL['skin'])                                    # 金の肌（漆箔の像を手本に）
    if 0.86 * H < p.z < eC.z + 0.16 and abs(p.x) < 0.16:
        # 頭頂の髪（低い髻のように墨色）
        hz = (eC.z + 0.055) - max(0.0, p.y - eC.y - 0.02) * 0.5
        k = sm((p.z - hz) / 0.012)
        c = [c[j] * (1 - k) + (0.2, 0.22, 0.3)[j] * k for j in range(3)]
    # 眉（細く、眉頭が上がる）
    for sg, e in ((1, eL), (-1, eR)):
        u = (p.x - sg * 0.006) * sg
        if 0 < u < 0.048 and p.y < e.y - 0.002 and abs(p.z - (e.z + 0.024 - 0.006 * u / 0.048)) < 0.003: c = [c[j] * 0.45 for j in range(3)]
    return (c[0], c[1], c[2], 0.0)
if STAGE >= 5:
    paint(body, body_col)
    for e in eyes:
        ce = centroid(e)
        def eye_col(p, i, ce=ce):
            d = (p - ce).normalized(); f = -d.y                   # 正面ほど 1
            if f > 0.965: return (0.08, 0.05, 0.06, 0)
            if f > 0.9: return (0.2, 0.15, 0.14, 0)              # 黒目
            return (0.93, 0.88, 0.76, 0)
        paint(e, eye_col)
    for ob in parts:
        col = tuple(ob['col']); kind = ob.get('loose', '')
        name = ob.name
        def pc(p, i, col=col, kind=kind, name=name):
            l = 0.0; c = list(col)
            if kind == 'skirt': l = sm((0.75 - p.z) / 0.45)
            if kind == 'sleeve': l = sm((shL.z - 0.06 - p.z) / 0.16) * 0.9
            if name.startswith('robe_top') and p.y < yc and p.z > 0.66 * H:
                # V 字の衿：開いた縁に沿って白い襦袢の衿をのぞかせる
                edge = abs(p.x + 0.004) - ((0.84 * H - p.z) * 0.32 + 0.01)
                if 0 <= edge < 0.02 and p.z > 0.7 * H: c = list(WHITE)
            return (c[0], c[1], c[2], l)
        paint(ob, pc)

# ── 8. 骨組み（ゲームの骨と同じ名前・順番）と自動の重み ──
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'extra']
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck', 'clavL': 'chest', 'armL': 'clavL', 'foreL': 'armL', 'handL': 'foreL', 'clavR': 'chest', 'armR': 'clavR', 'foreR': 'armR', 'handR': 'foreR', 'thighL': 'hips', 'shinL': 'thighL', 'footL': 'shinL', 'thighR': 'hips', 'shinR': 'thighR', 'footR': 'shinR', 'extra': 'chest'}
def joints():
    J = {}
    def cy(z, xr=None):
        c = slice_center(z, xr); return c.y if c else yc
    J['hips'] = Vector((0, cy(0.53 * H), 0.53 * H)); J['spine'] = Vector((0, cy(0.6 * H), 0.6 * H)); J['chest'] = Vector((0, cy(0.7 * H), 0.7 * H))
    J['neck'] = Vector((0, cy(0.845 * H, (-0.05, 0.05)), 0.845 * H)); J['head'] = Vector((0, cy(0.88 * H, (-0.05, 0.05)), 0.885 * H)); J['extra'] = Vector((0, J['head'].y + 0.06, 0.9 * H))
    tipx = max(v.co.x for v in V)
    for sg, n in ((1, 'L'), (-1, 'R')):
        sh = Vector((sg * shL.x, shL.y, shL.z)); Lr = tipx - shL.x
        J['clav' + n] = Vector((sg * 0.03 * H, shL.y, shL.z)); J['arm' + n] = sh
        J['fore' + n] = sh + Vector((sg * Lr * 0.43, 0, 0)); J['hand' + n] = sh + Vector((sg * Lr * 0.79, 0, 0))
        for b, z in (('thigh', 0.52 * H), ('shin', 0.285 * H), ('foot', 0.05 * H)):
            c = slice_center(z if b != 'thigh' else 0.46 * H, (0.0, 0.3) if sg > 0 else (-0.3, 0.0))
            x = c.x if c else sg * 0.09 * H; y = c.y if c else yc
            J[b + n] = Vector((x, y, z))
    J.update(ARMJ)
    return J
J = joints()
def bind_and_export():
    ad = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(rig)
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    bpy.context.view_layer.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
    kids = {b: [c for c in BONES if PARENT[c] == b] for b in BONES}
    for b in BONES:
        e = ad.edit_bones.new(b); e.head = J[b]
        ch = [c for c in kids[b] if c not in ('extra',) and not c.startswith('clav') and not (b == 'hips' and c.startswith('thigh'))]
        if ch: e.tail = J[ch[0]]
        elif b.startswith('hand'): e.tail = J[b] + Vector((0.12 if b.endswith('L') else -0.12, 0, 0))
        elif b.startswith('foot'): e.tail = J[b] + Vector((0, -0.12, -0.04))
        elif b == 'head': e.tail = J[b] + Vector((0, 0, 0.2))
        else: e.tail = J[b] + Vector((0, 0, 0.1))
        if (e.tail - e.head).length < 0.01: e.tail = e.head + Vector((0, 0, 0.05))
    for b in BONES:
        if PARENT[b]: ad.edit_bones[b].parent = ad.edit_bones[PARENT[b]]
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    # 写した顔は頭に、写した腕（中・上の二対）は胸に固く結ぶ（骨は左右一本ずつなので、本来の腕と一緒に振れないように）
    if 'dupk' in body.data.attributes:
        dkv = body.data.attributes['dupk'].data
        allv = list(range(len(body.data.vertices)))
        for kind, bone in ((1, 'head'), (2, 'chest')):
            ids = [i for i in allv if dkv[i].value == kind]
            if not ids: continue
            for b in BONES:
                if b in body.vertex_groups: body.vertex_groups[b].remove(ids)
            body.vertex_groups[bone].add(ids, 1.0, 'REPLACE')
    # 目・髻・輪は一つの骨に、衣装は体から重みを写す
    for ob in eyes + parts:
        for b in BONES: ob.vertex_groups.new(name=b)
        fixed = 'head' if ob in eyes else ob.get('bone', '')
        if fixed:
            ob.vertex_groups[fixed].add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
        else:
            m = ob.modifiers.new('dt', 'DATA_TRANSFER'); m.object = body; m.use_vert_data = True
            m.data_types_verts = {'VGROUP_WEIGHTS'}; m.vert_mapping = 'POLYINTERP_NEAREST'
            bpy.context.view_layer.objects.active = ob
            for o2 in bpy.context.view_layer.objects: o2.select_set(False)
            ob.select_set(True)
            bpy.ops.object.datalayout_transfer(modifier='dt')
            bpy.ops.object.modifier_apply(modifier='dt')
    # 一つにまとめて書き出す
    for ob in parts:
        if not ob.name.startswith('sleeve'): continue
        sg = ob['side']; n = 'L' if sg > 0 else 'R'
        for b in BONES: ob.vertex_groups[b].remove(list(range(len(ob.data.vertices))))
        ex = J['fore' + n].x
        for v in ob.data.vertices:
            wf = sm((abs(v.co.x) - abs(ex) + 0.04) / 0.1)
            if wf < 1: ob.vertex_groups['arm' + n].add([v.index], 1 - wf, 'REPLACE')
            if wf > 0: ob.vertex_groups['fore' + n].add([v.index], wf, 'REPLACE')
    allp = [body] + eyes + parts
    out_pos, out_nrm, out_col, out_si, out_sw, out_idx = [], [], [], [], [], []
    for ob in allp:
        me = ob.data; me.calc_loop_triangles()
        base = len(out_pos) // 3
        ca = me.color_attributes['Col'] if 'Col' in me.color_attributes else None
        gi = {g.index: g.name for g in ob.vertex_groups}
        for i, v in enumerate(me.vertices):
            p = v.co; n = v.normal
            out_pos += [p.x, p.z, -p.y]; out_nrm += [n.x, n.z, -n.y]
            c = ca.data[i].color if ca else (0.8, 0.8, 0.8, 0)
            out_col += [max(0, min(255, round(c[k] * 255))) for k in range(4)]
            ws = sorted([(g.weight, BONES.index(gi[g.group])) for g in v.groups if gi.get(g.group) in BONES and g.weight > 0.001], reverse=True)[:4]
            if not ws: ws = [(1.0, BONES.index('hips'))]
            s = sum(w for w, _ in ws) or 1
            q = [round(w / s * 255) for w, _ in ws]; q[0] += 255 - sum(q)
            while len(ws) < 4: ws.append((0, 0)); q.append(0)
            out_si += [b for _, b in ws]; out_sw += q
        for t in me.loop_triangles:
            a, b, c = t.vertices
            out_idx += [base + a, base + b, base + c]
    nv = len(out_pos) // 3
    mn = [min(out_pos[k::3]) for k in range(3)]; mx = [max(out_pos[k::3]) for k in range(3)]
    jg = {b: [J[b].x, J[b].z, -J[b].y] for b in BONES}
    use16 = nv < 65536
    head = json.dumps({'nv': nv, 'ni': len(out_idx), 'use16': use16, 'min': mn, 'max': mx, 'joints': jg, 'src': 'blender'}).encode()
    def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
    qpos = struct.pack('<%dH' % len(out_pos), *[round((out_pos[i] - mn[i % 3]) / (mx[i % 3] - mn[i % 3]) * 65535) for i in range(len(out_pos))])
    n8 = struct.pack('<%db' % len(out_nrm), *[max(-127, min(127, round(x * 127))) for x in out_nrm])
    data = struct.pack('<I', len(head)) + pad(head) + pad(qpos) + pad(n8) + pad(bytes(out_col)) + pad(bytes(out_si)) + pad(bytes(out_sw)) + pad(struct.pack('<%d%s' % (len(out_idx), 'H' if use16 else 'I'), *out_idx))
    open(OUT, 'wb').write(data)
    print('exported', OUT, 'verts', nv, 'tris', len(out_idx) // 3, 'bytes', len(data))
if STAGE >= 6: bind_and_export()

# ── プレビュー ──
def preview(path):
    scn = bpy.context.scene
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 16; scn.cycles.device = 'CPU'
    scn.render.resolution_x, scn.render.resolution_y = 900, 900
    mat = bpy.data.materials.new('clay'); mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']; bsdf.inputs['Base Color'].default_value = (0.75, 0.5, 0.4, 1); bsdf.inputs['Roughness'].default_value = 0.6
    if STAGE >= 5:
        at = mat.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; mat.node_tree.links.new(at.outputs['Color'], bsdf.inputs['Base Color'])
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            ob.data.materials.clear(); ob.data.materials.append(mat)
            for p in ob.data.polygons: p.use_smooth = True
    w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.4
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.9, 0.2, 0.6); scn.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam
    shots = [((0, -6.0, 1.2), (math.radians(90), 0, 0), 'front'), ((3.4, -3.4, 1.2), (math.radians(88), 0, math.radians(45)), 'q'), ((0.0, -1.0, eC.z), (math.radians(90), 0, 0), 'face')]
    for loc, rot, nm in shots:
        cam.location = loc; cam.rotation_euler = rot; cam.data.lens = 50 if nm != 'face' else 60
        scn.render.filepath = path.replace('.png', f'-{nm}.png'); bpy.ops.render.render(write_still=True)
if PREVIEW: preview(PREVIEW)
