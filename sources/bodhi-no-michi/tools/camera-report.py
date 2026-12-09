# tools/camera.mjs の記録から、カメラの急な回転・距離のゆれ・蓮の画面位置を数える
import json, math, sys
R = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '.shots/camera.json'))
dt = 1/60; out = {}
def summ(rows):
    ang = []; dd = []; dist = []; jerk = 0; fast = 0
    for a, b in zip(rows, rows[1:]):
        if b[0] == 0 or a[11] or b[11]: continue           # 区切り・演出カメラは除く
        dot = max(-1, min(1, a[5]*b[5]+a[6]*b[6]+a[7]*b[7]))
        w = math.degrees(math.acos(dot)) / dt; ang.append(w)
        da = math.dist(a[2:5], a[8:11]); db = math.dist(b[2:5], b[8:11]); dist.append(db); dd.append(abs(db-da)/dt)
    for x, y in zip(ang, ang[1:]):
        if abs(y-x) > 40: jerk += 1                          # 1フレームで 40°/秒 以上の角速度の変化（ガクッ）
    fast = sum(1 for w in ang if w > 120)
    ang.sort(); dd.sort()
    q = lambda L, p: round(L[min(len(L)-1, int(len(L)*p))], 1) if L else None
    return dict(frames=len(ang), angP50=q(ang,.5), angP99=q(ang,.99), angMax=q(ang,1), over120=fast, jerks=jerk,
                distMin=round(min(dist),2) if dist else None, distMax=round(max(dist),2) if dist else None, distRateP99=q(dd,.99), distRateMax=q(dd,1))
for mode in sorted(set(r[1] for r in R)):
    out[mode] = summ([r for r in R if r[1] == mode])
print(json.dumps(out, ensure_ascii=False, indent=1))
