// 動き②（2026-12-11）：両足が浮く瞬間（走りの空中の時間）と、両足が着いている時間の割合を測る。
// 足が「着いている」＝足首かつま先の高さが、その歩き方の間の最低から 2cm（または 3cm）以内。立っているときの高さを基準にすると、
// 待機の姿勢で片方のつま先が上がっていて基準がずれるので、その歩き方の4秒の間の最低を基準にする。
// 使い方：node scripts/measure-flight.mjs [区域id]
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const { browser, page } = await launch({ width: 640, height: 360, initScripts: [`try{localStorage.setItem('ir.tts','off');localStorage.setItem('ir.tut','9');localStorage.setItem('ir.intro','off')}catch{}`] });
await page.goto(ORIGIN + `/?zone=${process.argv[2]||'endo'}&post=off&sim=0`); await waitReady(page);
const r = await page.evaluate(() => { const D = window.__diver, P = window.__pos, V = P.constructor, S = window.__stage; window.__begin(); window.__force={x:0,y:0}; window.__advance(60);
  const fh = (q) => q.y - S.floorHeight(q.x, q.z);
  // 立っているときの足首・つま先の高さ
  const st = [0,1].map(j => { const a = D.boneWorld(j?'footR':'footL', new V()), t = new V(); D.toeTip(j, t); return [fh(a), fh(t)]; });
  const res = {};
  for (const [name, f] of [['ゆっくり歩く', {x:0,y:0.32}], ['歩き(半分)', {x:0,y:0.55}], ['走り', {x:0,y:1}], ['ダッシュ', {x:0,y:1,dash:true}]]) {
    window.__force = f; window.__advance(150, 1/60); let n=0, fl=0, dbl=0, minA=[9,9], tr=[];
    const H=[]; for (let i = 0; i < 240; i++) { window.__advance(1, 1/60); H.push([0,1].map(j => { const a = D.boneWorld(j?'footR':'footL', new V()), t = new V(); D.toeTip(j, t); return [fh(a), fh(t)]; })); }
    const mA=[0,1].map(j=>Math.min(...H.map(h=>h[j][0]))), mT=[0,1].map(j=>Math.min(...H.map(h=>h[j][1])));
    for (const TH of [0.02/0.85, 0.03/0.85]) { let n=0, fl=0, dbl=0; const tr=[];
      for (const h of H) { const c=[0,1].map(j=> h[j][0] < mA[j]+TH || h[j][1] < mT[j]+TH); n++; if(!c[0]&&!c[1]) fl++; if(c[0]&&c[1]) dbl++; tr.push(c.map(Number).join('')); }
      res[name+' 余裕'+Math.round(TH*85)+'cm'] = { flight: +(fl/n*100).toFixed(1), double: +(dbl/n*100).toFixed(1), stand: [mA.map(x=>+(x*85).toFixed(1)), mT.map(x=>+(x*85).toFixed(1))], seq: tr.slice(0,44).join(' ') }; }
    window.__force = {x:0,y:0}; window.__advance(90); }
  return res; });
for (const [k,v] of Object.entries(r)) console.log(k, '両足が浮く', v.flight+'%', '両足が着く', v.double+'%', v.stand, '\n ', v.seq);
await browser.close();
