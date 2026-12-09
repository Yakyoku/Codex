# 群衆の測定のまとめ：尊格どうしの頭の上下（呼吸）と腰の横（重心移し）の相関、呼吸の周期
import json, sys, math
d = json.load(open(sys.argv[1])); R = {}
def corr(a, b):
  ma, mb = sum(a) / len(a), sum(b) / len(b)
  sa = math.sqrt(sum((x - ma) ** 2 for x in a)); sb = math.sqrt(sum((x - mb) ** 2 for x in b))
  return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (sa * sb) if sa > 1e-9 and sb > 1e-9 else 0
def period(a):
  m = sum(a) / len(a); ups = [i for i in range(1, len(a)) if a[i - 1] < m <= a[i]]
  return round((ups[-1] - ups[0]) / 60 / (len(ups) - 1), 2) if len(ups) > 2 else None
rows = d['rows']; n = d['n']
hb = [[x[0] for x in r[120:]] for r in rows]; hx = [[x[1] for x in r[120:]] for r in rows]
pairs = [(i, j) for i in range(n) for j in range(i + 1, n)]
R['kinds'] = d['kinds']; R['breathPeriodS'] = [period(a) for a in hb]
R['breathCorr'] = [round(corr(hb[i], hb[j]), 2) for i, j in pairs]
R['shiftCorr'] = [round(corr(hx[i], hx[j]), 2) for i, j in pairs]
R['shiftRangeCm'] = [round((max(a) - min(a)) * 100, 1) for a in hx]
print(json.dumps(R, ensure_ascii=False))
