(async () => {
  const g = window.__game.game, ui = document.getElementById('ui');
  g.tutParry = g.tutCounter = true; g.beginPhase(1); g.phaseCleared = function () { this.inka = 0; };
  await new Promise(r => setTimeout(r, 2500));
  // 合図・判定・字幕・手がかりを同時に出して重なりを調べる
  g.hint = '輪が縮んで重なった瞬間に「受」→ 隙ができたら「攻」で返す'; g.hintT = 30;
  g.ui.subtitle('阿吽（あうん）、ひとつの息。<br>始まりと終わりは、離れていない。', '阿形', 20000);
  await new Promise(r => setTimeout(r, 600));
  const sub = window.__game.ui ? null : null;
  const els = { cue: '.bd-cue.is-on .bd-cue-main', cueSub: '.bd-cue.is-on .bd-cue-sub', hint: '.bd-hint', capTc: '.bd-hud.is-intro .bd-cap-tc', capTl: '.bd-hud.is-intro .bd-cap-tl', sub: '.bd-sub.is-on .bd-sub-in', phase: '.bd-phase', tl: '.bd-hud-tl', petals: '.bd-petals', pause: '.bd-pausebtn' };
  const R = s => { const e = ui.querySelector(s); if (!e || !e.offsetParent || getComputedStyle(e).opacity === '0') return null; const r = e.getBoundingClientRect(); if (!r.width) return null; return r; };
  const btns = [...ui.querySelectorAll('.bd-tbtn')].filter(b => b.offsetParent && !b.hidden).map(b => b.getBoundingClientRect());
  const hit = (a, b) => a && b && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
  const out = [];
  const rs = Object.fromEntries(Object.entries(els).map(([k, s]) => [k, R(s)]));
  for (const [k, r] of Object.entries(rs)) { if (!r) continue; btns.forEach((b, i) => { if (hit(r, b)) out.push(k + '×button' + i); }); for (const [k2, r2] of Object.entries(rs)) if (k < k2 && hit(r, r2)) out.push(k + '×' + k2); }
  return { W: innerWidth, H: innerHeight, out, rs: Object.fromEntries(Object.entries(rs).filter(([, r]) => r).map(([k, r]) => [k, [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]])) };
})()
