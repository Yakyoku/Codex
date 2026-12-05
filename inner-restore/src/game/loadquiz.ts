// 読み込みの待ち時間の小さな遊び：「大きいのはどっち？」
// これから入る器官の住人を2つ、図鑑の絵で並べて、大きい方を選ぶ（マウス・タッチだけで遊べる。左右の位置は毎回入れかわる）。
// 絵のある住人だけ（public/static/img/atlas に写真があるもの）。大きさは図鑑（atlas.json の size）から、比べやすい代表の長さを手で選んだもの。2倍以上ちがう組だけを出す（迷わないように）。
import { ATLAS } from './ui';
import { getLang } from '../core/i18n';

/** id → [代表の長さ（µm）, 表示する大きさ, 英語の表示] */
const SIZE: Record<string, Record<string, [number, string, string]>> = {
  eye: { rbc: [7.8, '直径 約7.8µm', 'about 7.8 µm across'], platelet: [2.5, '直径 約2〜3µm', 'about 2–3 µm across'], rpe: [13, '幅 約10〜17µm', 'about 10–17 µm wide'], mitochondrion: [0.75, '太さ 約0.5〜1µm', 'about 0.5–1 µm thick'], fovea: [1300, '直径 約1.2〜1.5mm', 'about 1.2–1.5 mm across'] },
  nose: { cilium: [6, '長さ 約5〜7µm', 'about 5–7 µm long'], ciliated_cell: [17, '高さ 約15〜20µm', 'about 15–20 µm tall'], neutrophil: [8, '直径 約8µm', 'about 8 µm across'], olfactory_neuron: [100, '嗅線毛 長いもので約100µm', 'olfactory cilia up to about 100 µm long'] },
  lung: { alveolus: [200, '直径 約200µm', 'about 200 µm across'], type2_pneumocyte: [9.5, '一辺 約9〜10µm', 'about 9–10 µm per side'], alveolar_macrophage: [21, '直径 約21µm', 'about 21 µm across'], particle_pm: [2.5, 'PM2.5は直径2.5µm以下', 'PM2.5 is 2.5 µm across or less'] },
  gut: { villus: [800, '高さ 約0.5〜1.6mm', 'about 0.5–1.6 mm tall'], akkermansia: [0.65, '約0.6〜0.7µmの楕円', 'an oval about 0.6–0.7 µm'], bifidobacterium: [4, '長さ 約1.5〜8µm', 'about 1.5–8 µm long'], enterobacteria: [2, '長さ 約2µm', 'about 2 µm long'] },
  vessel: { smooth_muscle_cell: [56, '長さ 約56µm', 'about 56 µm long'], monocyte: [16, '直径 約12〜20µm', 'about 12–20 µm across'], fibrin: [0.1, '太さ 約0.1µm', 'about 0.1 µm thick'] },
  heart: { cardiomyocyte: [125, '長さ 約100〜150µm', 'about 100–150 µm long'], sarcomere: [2, '長さ 約2µm', 'about 2 µm long'], sa_node_cell: [67, '長さ 約67µm', 'about 67 µm long'], chordae_tendineae: [17500, '長さ 約15〜20mm', 'about 15–20 mm long'] },
  brain: { neuron: [20, '錐体細胞の体 約20µm', 'pyramidal cell body about 20 µm'], myelin: [110, '1区間 約80〜140µm', 'each segment about 80–140 µm'], astrocyte: [143, '枝の広がり 約143µm', 'branches spread about 143 µm'], microglia: [8, '細胞体 約6〜10µm', 'cell body about 6–10 µm'], dendritic_spine: [0.5, '頭 平均 約0.5µm', 'head about 0.5 µm on average'] },
};

/** 比べる2つを選ぶ（2倍以上ちがう組だけ）。rnd は 0〜1 の乱数 */
export function pickPair(stage: string, rnd: () => number = Math.random): [string, string] | null {
  const ids = Object.keys(SIZE[stage] ?? {}).filter((id) => ATLAS.some((e) => e.id === id));
  const pairs: [string, string][] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = SIZE[stage][ids[i]][0], b = SIZE[stage][ids[j]][0]; if (Math.max(a, b) / Math.min(a, b) >= 2) pairs.push([ids[i], ids[j]]);
  }
  if (!pairs.length) return null;
  const p = pairs[Math.floor(rnd() * pairs.length)];
  return rnd() < 0.5 ? p : [p[1], p[0]];   // 左右の位置は毎回入れかえる（答えの位置を覚えないように）
}
export const sizeOf = (stage: string, id: string) => SIZE[stage]?.[id];
/** 器官を問わず、手で選んだ代表の長さ（µm）。なければ undefined（住人の大きさくらべで、模型の外寸より優先する） */
export const repSize = (id: string) => Object.values(SIZE).find((t) => t[id])?.[id][0];

/** 読み込み画面に出す。返り値を呼ぶと止める */
export function startLoadQuiz(box: HTMLElement, stage: string): () => void {
  let stopped = false, timer = 0, score = 0, asked = 0;
  const EN = getLang() === 'en';
  // 英語の名前は、括弧の中の別名を省いて短く（ボタンに入るように）
  const name = (id: string) => { const e = ATLAS.find((a) => a.id === id); return (EN ? e?.en?.replace(/\s*\(.*\)\s*$/, '') : e?.ja) ?? id; };
  const roundRatio = (ra: number) => (ra >= 1000 ? Math.round(ra / 1000) * 1000 : ra >= 100 ? Math.round(ra / 10) * 10 : Math.round(ra));
  const ask = () => {
    if (stopped) return; const pr = pickPair(stage); if (!pr) return;
    asked++; const big = SIZE[stage][pr[0]][0] > SIZE[stage][pr[1]][0] ? pr[0] : pr[1];
    box.innerHTML = `<div class="q">${EN ? 'While you wait: <b>Which one is bigger?</b>' : '待っている間に：<b>大きいのはどっち？</b>'}</div><div class="ch">${pr.map((id) => `<button class="c" data-id="${id}"><img src="/static/img/atlas/${id}.webp" alt="" onerror="this.remove()"><span>${name(id)}</span></button>`).join('')}</div><div class="r" role="status" aria-live="polite"></div>`;
    box.querySelectorAll<HTMLButtonElement>('.c').forEach((b) => (b.onclick = () => {
      if (box.classList.contains('done')) return; box.classList.add('done');
      const ok = b.dataset.id === big; if (ok) score++;
      box.querySelectorAll<HTMLButtonElement>('.c').forEach((c) => { c.classList.add(c.dataset.id === big ? 'big' : 'small'); const s = SIZE[stage][c.dataset.id!]; c.querySelector('span')!.textContent = EN ? `${name(c.dataset.id!)} — ${s[2]}` : `${name(c.dataset.id!)}　${s[1]}`; });
      const ra = Math.max(SIZE[stage][pr[0]][0], SIZE[stage][pr[1]][0]) / Math.min(SIZE[stage][pr[0]][0], SIZE[stage][pr[1]][0]);
      box.querySelector('.r')!.textContent = EN ? `${ok ? 'Correct!' : 'Not quite.'} ${name(big)} is about ${roundRatio(ra)} times bigger (${score} / ${asked})` : `${ok ? '正解！' : 'ざんねん。'}${name(big)}の方が、およそ ${roundRatio(ra)} 倍大きい（${score} / ${asked}）`;
      timer = window.setTimeout(() => { box.classList.remove('done'); ask(); }, 3200);
    }));
  };
  box.classList.remove('hide'); ask();
  return () => { stopped = true; clearTimeout(timer); box.classList.add('hide'); };
}
