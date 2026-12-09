import math
# 「動き」の測定結果（tools/motion.mjs の出力）を数値にまとめる
import json, math, sys
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '.shots/motion.json'))
def h(a, b): return math.hypot(a[0]-b[0], a[2]-b[2])
R = {}
for key in ['walk', 'run']:
    L = d[key]
    sl = []
    for side, f, st in [('L', 'fL', 'stepL'), ('R', 'fR', 'stepR')]:
        for a, b in zip(L, L[1:]):
            if not a[st] and not b[st] and math.hypot(*b['vel']) > 0.05: sl.append(h(a[f], b[f]))
    lands = {'L': [], 'R': []}
    for a, b in zip(L, L[1:]):
        for side, f, st in [('L', 'fL', 'stepL'), ('R', 'fR', 'stepR')]:
            if a[st] and not b[st]: lands[side].append((b['t'], b[f]))
    mid = [x for x in L if 1.0 < x['t'] < 3.4]
    sp = sum(math.hypot(*x['vel']) for x in mid) / len(mid)
    strides = []; per = []
    for side in 'LR':
        ls = [x for x in lands[side] if 1.0 < x[0] < 3.6]
        for p, q in zip(ls, ls[1:]): strides.append(h(p[1], q[1])); per.append(q[0]-p[0])
    st = sum(strides)/len(strides) if strides else 0; pe = sum(per)/len(per) if per else 1
    # 加速：0→90%
    vmax = max(math.hypot(*x['vel']) for x in L)
    t90 = next(x['t'] for x in L if math.hypot(*x['vel']) >= 0.9 * vmax)
    stop_i = next(i for i, x in enumerate(L) if i > 10 and x['t'] > 3.4 and math.hypot(*x['vel']) < 0.9 * vmax) if key == 'walk' else next(i for i, x in enumerate(L) if x['t'] > 3.45 and math.hypot(*x['vel']) < 0.9*vmax)
    t_stop = next((x['t'] for x in L[stop_i:] if math.hypot(*x['vel']) < 0.1 * vmax), None)
    # 腕振り：左手の前後（進行方向 -z）と右足の前後の相関
    ys = [x for x in mid]
    hz = [-(x['hL'][2]-x['pos'][2]) for x in ys]; fz = [-(x['fR'][2]-x['pos'][2]) for x in ys]; fl = [-(x['fL'][2]-x['pos'][2]) for x in ys]
    def corr(a, b):
        ma, mb = sum(a)/len(a), sum(b)/len(b)
        num = sum((x-ma)*(y-mb) for x, y in zip(a, b)); den = math.sqrt(sum((x-ma)**2 for x in a)*sum((y-mb)**2 for y in b)) or 1
        return num/den
    headb = max(x['head'][1] for x in mid) - min(x['head'][1] for x in mid)
    R[key] = dict(speed=round(sp, 2), stride=round(st, 2), stepPeriod=round(pe, 3), ratio=round(st/pe/sp, 2) if sp else 0, slideMaxCm=round(max(sl)*100, 2) if sl else 0, slideMeanCm=round(sum(sl)/len(sl)*100, 3) if sl else 0, accel90=round(t90, 2), stopTo10=round(t_stop - L[stop_i]['t'], 2) if t_stop else None, armVsOppFoot=round(corr(hz, fz), 2), armVsSameFoot=round(corr(hz, fl), 2), headBobCm=round(headb*100, 1))
T = d['turn']; dy = []
for a, b in zip(T, T[1:]):
    x = b['yaw'] - a['yaw']; x = math.atan2(math.sin(x), math.cos(x)); dy.append(abs(math.degrees(x)))
R['turn'] = dict(maxDegPerFrame=round(max(dy), 1), framesOver30=sum(1 for x in dy if x > 30))
if 'roll' in T[0]:
  yr = [math.atan2(math.sin(b['yaw'] - a['yaw']), math.cos(b['yaw'] - a['yaw'])) * 60 * math.hypot(*b['vel']) for a, b in zip(T, T[1:])]
  ro = [b['roll'] - T[0]['roll'] for b in T[1:]]
  m1, m2 = sum(yr) / len(yr), sum(ro) / len(ro)
  cv = sum((a - m1) * (b - m2) for a, b in zip(yr, ro)); sa = math.sqrt(sum((a - m1) ** 2 for a in yr)); sb = math.sqrt(sum((b - m2) ** 2 for b in ro))
  R['turn'].update(leanIntoTurnCorr=round(cv / (sa * sb), 2) if sa * sb > 0 else None, maxLeanDeg=round(math.degrees(max(ro, key=abs)), 1))
I = d['idle']
hy = [x['head'][1] for x in I]; hx = [x['hips'][0] for x in I]
import math
hyw = [math.degrees(math.atan2(math.sin(x.get('headYaw', 0)), math.cos(x.get('headYaw', 0)))) for x in I]
shifts = sum(1 for a, b in zip(hx, hx[1:]) if (a - hx[0]) * (b - hx[0]) < 0 or (abs(a - hx[0]) < 0.01 <= abs(b - hx[0])))
hl = [x['hL'] for x in I]; hr2 = [x['hR'] for x in I]
rng3 = lambda L: round(max(math.dist(a, L[0]) for a in L) * 100, 1)
R['idle'] = dict(handLMoveCm=rng3(hl), handRMoveCm=rng3(hr2), headRangeCm=round((max(hy)-min(hy))*100, 2), hipsSwayCm=round((max(hx)-min(hx))*100, 2), headYawRangeDeg=round(max(hyw) - min(hyw), 1), weightShifts=shifts)
D = d['dodge']; lift = [x['lift'] for x in D]
R['dodge'] = dict(maxLift=round(max(lift), 2), anticipationFrames=next(i for i, x in enumerate(lift) if x > 0.001) - 10)
hr = [x['hips'][1] - x['pos'][1] - x['lift'] for x in D]; base = hr[5]
up = next(i for i, x in enumerate(lift) if x > 0.001); down = next(i for i in range(up, len(lift)) if lift[i] <= 0.001)
R['dodge'].update(preDipCm=round((base - min(hr[10:up + 1])) * 100, 1), landDipCm=round((base - min(hr[down - 3:down + 20])) * 100, 1),
  landRecoverFrames=next((i - down for i in range(down, len(hr)) if base - hr[i] < 0.01), None), airFrames=down - up)
if 'hurt' in d:
  R['hurt'] = {}
  for k, L in d['hurt'].items():
    b = L[-1]['hipY'] if L[-1]['ps'] == 'free' else L[0]['hipY']
    R['hurt'][k] = dict(hipDropCm=round((max(x['hipY'] for x in L[:5]) - min(x['hipY'] for x in L)) * 100, 1), maxLiftCm=round(max(x['lift'] for x in L) * 100, 1),
      pitchDeg=round(math.degrees(max((x['pitch'] for x in L), key=abs)), 1), rollDeg=round(math.degrees(max((x['roll'] for x in L), key=abs)), 1), frames=next((i for i, x in enumerate(L) if x['ps'] != 'hurt'), len(L)))
for nm in ('walk', 'run'):
  L = d[nm]
  if 'pL' not in L[0]: break
  lands = [L[i]['pL'] for i in range(1, len(L)) if L[i - 1]['stepL'] and not L[i]['stepL']]
  offs = [L[i]['pL'] for i in range(1, len(L)) if not L[i - 1]['stepL'] and L[i]['stepL']]
  R[nm]['heelStrikeDeg'] = round(math.degrees(sum(lands) / len(lands)), 1) if lands else None
  R[nm]['toeOffDeg'] = round(math.degrees(sum(offs) / len(offs)), 1) if offs else None
if 'circle' in d:
  C = d['circle']
  yr = [math.atan2(math.sin(b['yaw'] - a['yaw']), math.cos(b['yaw'] - a['yaw'])) * 60 for a, b in zip(C, C[1:])]
  ro = [b['roll'] for b in C[1:]]
  L1 = [r for r, y in zip(ro[60:230], yr[60:230])]; L2 = [r for r, y in zip(ro[300:470], yr[300:470])]
  R['circle'] = dict(yawRateA=round(sum(yr[60:230]) / 170, 2), leanA_deg=round(math.degrees(sum(L1) / len(L1)), 1), yawRateB=round(sum(yr[300:470]) / 170, 2), leanB_deg=round(math.degrees(sum(L2) / len(L2)), 1), speed=round(math.hypot(*C[200]['vel']), 2))
R['heights'] = d['heights']
print(json.dumps(R, ensure_ascii=False, indent=1))
