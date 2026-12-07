// 観察ノート：一度出会った生き物の、本物の写真・動画を集めて見返せる。部分の名前のクイズもできる。
// 出会った記録はこの端末だけに残す（localStorage。使えないときは、その場かぎり）。
// クイズ：選ぶ形式（マウス・タッチだけで答えられる）。選択肢の並びは毎回入れかえる。まちがえた問題だけをもう一度出し、全問正解まで続ける。
import PHOTOS from '../data/photos.json';
import { SPECIES } from '../game/species';
import { askOf, missSet, mountPick } from './card';

type Part = { x: number; y: number; label: string };
type Media = { src: string; caption: string; video?: boolean; parts?: Part[] };
const MEDIA = PHOTOS as Record<string, Media[]>;
const ORDER = ['bacillus-subtilis', 'pseudomonas-fluorescens', 'colpoda', 'paramacrobiotus-metropolitanus', 'rhizophagus-irregularis', 'clover-seed', 'trifolium-repens'];
const KEY = 'undersoil.met', KSTAMP = 'undersoil.stamps', KNOTE = 'undersoil.notes';
type Note = { text: string; date: string; photo?: string };
const shuffle = <T,>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** 土の歌：遊ぶたびに、つないだ水の橋の順でできる旋律（値は区域 0/1/2）。観察ノートに残して、あとで聞き直せる */
const KSONG = 'undersoil.songs';
/** 観察の課題（じっくり見ると、スタンプ） */
export const TASKS: { key: string; text: string }[] = [
  { key: 'colpoda', text: 'コルポダを、近くで 10 秒 見つづける' },
  { key: 'claws', text: '歩いているクマムシの爪（つめ）を、近くで 4 秒 見る' },
  { key: 'divide', text: '糖のしずくのそばで、細菌がふえるのを 8 秒 見まもる' },
  { key: 'ride', text: '胞子のそばから種の近くまで、菌糸に乗って滑りきる' },
  { key: 'voices', text: '地上で、ウグイス・ヒバリ・ミツバチの声を、ぜんぶ聞く' },
];
/** これまでの記録（結果の画面に来るたびに 1 件。最大 10 件） */
export type Rec = { d: string; min: number; links: number; awakened: number; carried: number; met: number; tasks: number; found: number; cond?: string; stars?: number };
export const loadRecs = (): Rec[] => { try { const a = JSON.parse(localStorage.getItem('undersoil.records') ?? '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
export const saveRec = (r: Rec) => { const a = loadRecs(); a.unshift(r); try { localStorage.setItem('undersoil.records', JSON.stringify(a.slice(0, 10))); } catch { /* noop */ } };
const recTable = () => { const a = loadRecs(); if (!a.length) return '';
  const cols: [keyof Rec, string][] = [['min', '遊んだ時間（分）'], ['links', '水の橋'], ['awakened', '目覚めた区画'], ['carried', '運ばれた細菌'], ['met', '出会った数'], ['tasks', '課題'], ['found', 'ふしぎ'], ['stars', '目標の★']];
  const diff = (k: keyof Rec, i: number) => { const p = a[i + 1]; if (!p) return ''; const v = Math.round((Number(a[i][k]) - Number(p[k])) * 10) / 10; return v > 0 ? `<em class="up">▲${v}</em>` : v < 0 ? `<em class="dn">▼${-v}</em>` : ''; };
  return `<div class="nb-recs"><h3>これまでの記録 <small>新しい順。▲▼は前の回とのちがい</small></h3><table><tr><th>日付</th>${cols.map(([, n]) => `<th>${n}</th>`).join('')}</tr>${a.slice(0, 5).map((r, i) => `<tr><td>${new Date(r.d).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}${r.cond === 'summer' ? '（夏）' : r.cond === 'rain' ? '（雨）' : ''}</td>${cols.map(([k]) => `<td>${r[k]}${diff(k, i)}</td>`).join('')}</tr>`).join('')}</table></div>`; };
export const tasksDone = () => { try { return new Set<string>(JSON.parse(localStorage.getItem('undersoil.tasks') ?? '[]')); } catch { return new Set<string>(); } };
export const markTask = (k: string) => { const a = tasksDone(); if (a.has(k)) return false; a.add(k); try { localStorage.setItem('undersoil.tasks', JSON.stringify([...a])); } catch { /* noop */ } return true; };
export type Song = { d: string; z: number[] };
export const loadSongs = (): Song[] => { try { const a = JSON.parse(localStorage.getItem(KSONG) ?? '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
export const saveSong = (z: number[]) => { const a = loadSongs(); a.unshift({ d: new Date().toISOString(), z }); try { localStorage.setItem(KSONG, JSON.stringify(a.slice(0, 12))); return true; } catch { return false; } };
export const songDots = (z: number[]) => `<span class="song-dots">${z.map((k) => `<i class="z${k}"></i>`).join('')}</span>`;
/** 土の歌の点の色の見方。点と同じ色の印をつける（2026-12-05。以前は印が文字色の●だけで、どの色がどの区域か分からなかった） */
export const songKey = () => `<span class="song-key"><span class="z0">● 区域 A（ピアノ）</span><span class="z1">● 区域 B（木琴）</span><span class="z2">● 区域 C（鐘）</span></span>`;
export function makeNotebook(base: string, open: (id: string) => void, play?: (z: number[]) => void) {
  let met = new Set<string>(); try { met = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { /* 使えないときは、その場かぎり */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...met])); } catch { /* noop */ } };
  let stamps = 0; try { stamps = Number(localStorage.getItem(KSTAMP) ?? 0); } catch { /* noop */ }
  let notes: Record<string, Note> = {}; try { notes = JSON.parse(localStorage.getItem(KNOTE) ?? '{}'); } catch { /* noop */ }
  const saveNotes = () => { try { localStorage.setItem(KNOTE, JSON.stringify(notes)); return true; } catch { return false; } };
  const dlg = document.createElement('dialog'); dlg.className = 'notebook'; document.body.append(dlg);
  const thumb = (id: string) => { const m = MEDIA[id]?.find((x) => !x.video) ?? MEDIA[id]?.[0]; return m ? base + m.src + (m.video ? '.webp' : '') : ''; };

  const renderList = () => {
    const n = ORDER.filter((id) => met.has(id)).length;
    dlg.innerHTML = `<h2>観察（かんさつ）ノート <small>${n} / ${ORDER.length}</small></h2>
      <p class="nb-lead">出会った生き物の、本物の写真と動画です。押すと、もう一度見られます。</p>
      ${stamps ? `<div class="nb-stamps"><span>クイズ全問正解のスタンプ</span>${ORDER.filter((id) => met.has(id)).map((id) => `<img src="${thumb(id)}" alt="">`).join('')}<b>× ${stamps}</b></div>` : ''}
      <div class="nb-grid">${ORDER.map((id) => met.has(id)
        ? `<button type="button" class="nb-card" data-id="${id}"><img src="${thumb(id)}" alt=""><b>${SPECIES[id]?.title ?? SPECIES[id]?.nameJa ?? id}</b>${notes[id] ? '<em>✎ 観察メモあり</em>' : ''}</button>`
        : `<div class="nb-card nb-off"><i>？</i><b>まだ会っていない</b></div>`).join('')}</div>
      ${recTable()}
      <div class="nb-tasks"><h3>観察の課題 <small>${tasksDone().size} / ${TASKS.length}</small></h3>${TASKS.map((t) => `<div class="${tasksDone().has(t.key) ? 'ok' : ''}"><i>${tasksDone().has(t.key) ? '✓' : ''}</i>${t.text}</div>`).join('')}</div>
      ${loadSongs().length ? `<div class="nb-songs"><h3>土の歌 <small>つないだ水の橋の順でできた旋律。${songKey()}</small></h3>${loadSongs().map((sg, i) => `<button type="button" class="btn nb-song" data-song="${i}">▶ ${new Date(sg.d).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })}　${sg.z.length} 音 ${songDots(sg.z)}</button>`).join('')}</div>` : ''}
      ${(() => { let b = NaN; try { b = Number(localStorage.getItem('undersoil.rideBest') ?? NaN); } catch { /* noop */ } return Number.isFinite(b) ? `<div class="nb-ride"><h3>菌糸の滑走の記録</h3><p>胞子のそばから種の近くまで（約 0.7 mm）<b>${b} 秒</b>。本物の菌糸が同じ長さを伸びるには、およそ 3〜6 時間かかります（約 ${Math.round(3 * 3600 / b).toLocaleString()}〜${Math.round(6 * 3600 / b).toLocaleString()} 倍）。</p></div>` : ''; })()}
      <div class="nb-actions"><button type="button" class="btn" data-notes>自分の観察を書く</button><button type="button" class="btn primary" data-quiz ${quizItems().length < 2 ? 'disabled' : ''}>部分の名前クイズ</button><button type="button" class="btn" data-quiz2 ${quizItems().length < 2 ? 'disabled' : ''}>2人で交代クイズ</button>${retryIds().length ? `<button type="button" class="btn" data-retry>もう一度の問い（${retryIds().length}）</button>` : ''}<button type="button" class="btn" data-close>とじる</button></div>
      ${quizItems().length < 2 ? '<p class="nb-hint">クイズは、生き物に 2 種類以上会うとできます。</p>' : ''}`;
    dlg.querySelectorAll<HTMLButtonElement>('.nb-card[data-id]').forEach((b) => b.addEventListener('click', () => { dlg.close(); open(b.dataset.id!); }));
    dlg.querySelector('[data-close]')!.addEventListener('click', () => dlg.close());
    dlg.querySelectorAll<HTMLButtonElement>('[data-song]').forEach((b) => b.addEventListener('click', () => { const sg = loadSongs()[+b.dataset.song!]; if (sg) play?.(sg.z); }));
    dlg.querySelector<HTMLButtonElement>('[data-quiz]')!.addEventListener('click', () => startQuiz(false));
    dlg.querySelector<HTMLButtonElement>('[data-quiz2]')?.addEventListener('click', () => startQuiz(true));
    dlg.querySelector<HTMLButtonElement>('[data-notes]')!.addEventListener('click', renderNotes);
    dlg.querySelector<HTMLButtonElement>('[data-retry]')?.addEventListener('click', startRetry);
  };
  // 2026-12-05：紹介カードで、はじめの予想をまちがえた「考えてみよう」だけを、続けて答え直す。ここでもまちがえた問いは後ろに回し、全部を 1 回目で正解するまで続ける
  const retryIds = () => [...missSet()].filter((id) => askOf(id)?.pick && SPECIES[id]);
  const startRetry = () => {
    const ids = shuffle(retryIds()), total = ids.length;
    const step = () => {
      if (!ids.length) {
        dlg.innerHTML = `<h2>もう一度の問い、ぜんぶ正解！</h2><p class="nb-lead">まちがえていた ${total} 問を、すべて答え直しました。</p><div class="nb-actions"><button type="button" class="btn primary" data-back>ノートにもどる</button></div>`;
        dlg.querySelector('[data-back]')!.addEventListener('click', renderList); return;
      }
      const id = ids[0], k = askOf(id)!, sp = SPECIES[id];
      dlg.innerHTML = `<h2>もう一度の問い <small>のこり ${ids.length} 問</small></h2><p class="nb-lead">${sp.title ?? sp.nameJa}</p><div class="zk-retry nb-retry"><b>考えてみよう</b>${k.q}</div>
        <div class="nb-actions"><button type="button" class="btn primary" data-next hidden>つぎへ</button><button type="button" class="btn" data-back>ノートにもどる</button></div>`;
      const next = dlg.querySelector<HTMLButtonElement>('[data-next]')!;
      mountPick(dlg.querySelector('.nb-retry')!, id, k, () => {}, (first) => { ids.shift(); if (!first) ids.push(id); next.hidden = false; next.focus(); });
      next.addEventListener('click', step); dlg.querySelector('[data-back]')!.addEventListener('click', renderList);
    };
    step();
  };

  /** 自分の観察：家や外で本物を見つけたら、日付・気づいたこと・写真を残す（この端末の中だけに保存） */
  const renderNotes = () => {
    const ids = ORDER.filter((id) => met.has(id));
    dlg.innerHTML = `<h2>自分（じぶん）の観察（かんさつ）</h2><p class="nb-lead">「本物に会うには」で本物を見つけたら、ここに書きのこそう。この端末の中だけに保存されます。</p>
      ${ids.length ? ids.map((id) => { const n = notes[id]; return `<div class="nb-note" data-id="${id}"><b>${SPECIES[id]?.title ?? SPECIES[id]?.nameJa}</b>
        <label>見つけた日 <input type="date" value="${n?.date ?? ''}"></label>
        <textarea rows="2" placeholder="どこで、どんなようすだった？">${n?.text ?? ''}</textarea>
        <label class="nb-file">写真（しゃしん）をえらぶ <input type="file" accept="image/*"></label>${n?.photo ? `<img src="${n.photo}" alt="">` : ''}</div>`; }).join('') : '<p class="nb-hint">まだ生き物に会っていません。</p>'}
      <div class="nb-actions"><button type="button" class="btn primary" data-save>保存してもどる</button></div><p class="nb-res" aria-live="polite"></p>`;
    dlg.querySelectorAll<HTMLElement>('.nb-note').forEach((box) => {
      box.querySelector<HTMLInputElement>('input[type=file]')!.addEventListener('change', (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
        const img = new Image(); img.onload = () => { const k = Math.min(1, 480 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
          box.dataset.photo = c.toDataURL('image/jpeg', 0.7); let pv = box.querySelector('img'); if (!pv) { pv = document.createElement('img'); box.append(pv); } pv.src = box.dataset.photo; URL.revokeObjectURL(img.src); }; img.src = URL.createObjectURL(f); }); });
    dlg.querySelector('[data-save]')!.addEventListener('click', () => {
      dlg.querySelectorAll<HTMLElement>('.nb-note').forEach((box) => { const id = box.dataset.id!, text = box.querySelector('textarea')!.value.trim(), date = box.querySelector<HTMLInputElement>('input[type=date]')!.value, photo = box.dataset.photo ?? notes[id]?.photo;
        if (text || date || photo) notes[id] = { text, date, photo }; else delete notes[id]; });
      if (saveNotes()) renderList(); else dlg.querySelector('.nb-res')!.textContent = '保存できませんでした（写真が大きすぎるか、保存が使えない設定です）'; });
  };
  /** 出会った生き物の写真のうち、部分の名前があるものから問題を作る */
  const quizItems = () => {
    const q: { id: string; m: Media; p: Part }[] = [];
    for (const id of ORDER) if (met.has(id)) for (const m of MEDIA[id] ?? []) for (const p of m.parts ?? []) q.push({ id, m, p });
    return q;
  };
  // 2人で交代：1問ごとに答える人が入れかわる（VR の人と画面の人、家族どうしで）
  let queue: ReturnType<typeof quizItems> = [], total = 0, wrongOnce = 0, two = false, turn = 0; const score = [0, 0];
  const startQuiz = (pair: boolean) => { queue = shuffle(quizItems()); total = queue.length; wrongOnce = 0; two = pair; turn = 0; score[0] = score[1] = 0; ask(); };
  const ask = () => {
    if (!queue.length) {
      stamps++; try { localStorage.setItem(KSTAMP, String(stamps)); } catch { /* noop */ }
      dlg.innerHTML = two ? `<h2>2人で、全問正解！</h2><p class="nb-lead">${total} 問を、力を合わせて答えきりました。1ばんの人 ${score[0]} 問、2ばんの人 ${score[1]} 問、正解しました。スタンプを 1 つ押しました。</p>
        <div class="nb-actions"><button type="button" class="btn primary" data-back>ノートにもどる</button></div>` : `<h2>全問正解（ぜんもんせいかい）！</h2><p class="nb-lead">${total} 問すべて正しく答えられました。${wrongOnce ? `まちがえた問題も、もう一度解いて覚えましたね。` : '一度もまちがえませんでした。'} スタンプを 1 つもらいました（${stamps} つめ）。</p>
        <div class="nb-actions"><button type="button" class="btn primary" data-back>ノートにもどる</button></div>`;
      dlg.querySelector('[data-back]')!.addEventListener('click', renderList); return;
    }
    const cur = queue[0];
    const others = shuffle([...new Set(quizItems().map((x) => x.p.label).filter((l) => l !== cur.p.label))]).slice(0, 2);
    const choices = shuffle([cur.p.label, ...others]);   // 正解の位置は毎回変わる
    dlg.innerHTML = `<h2>部分（ぶぶん）の名前クイズ <small>のこり ${queue.length} 問</small></h2>${two ? `<p class="nb-turn t${turn}">いま答える人：<b>${turn ? '2ばんの人' : '1ばんの人'}</b>　（1ばん ${score[0]} ／ 2ばん ${score[1]}）</p>` : ''}
      <p class="nb-lead">${SPECIES[cur.id]?.title ?? SPECIES[cur.id]?.nameJa ?? ''}：光っている <b>○</b> の所は、なんでしょう？</p>
      <div class="nb-q"><img src="${base}${cur.m.src}" alt=""><i style="left:${cur.p.x}%;top:${cur.p.y}%"></i></div>
      <div class="nb-choices">${choices.map((c) => `<button type="button" class="btn nb-choice" data-v="${c}">${c}</button>`).join('')}</div>
      <p class="nb-res" aria-live="polite"></p>`;
    dlg.querySelectorAll<HTMLButtonElement>('.nb-choice').forEach((b) => b.addEventListener('click', () => {
      const ok = b.dataset.v === cur.p.label; const res = dlg.querySelector('.nb-res')!;
      dlg.querySelectorAll<HTMLButtonElement>('.nb-choice').forEach((x) => { x.disabled = true; if (x.dataset.v === cur.p.label) x.classList.add('ok'); });
      if (ok) { res.textContent = 'せいかい！'; queue.shift(); if (two) score[turn]++; }
      else { b.classList.add('ng'); res.textContent = `ざんねん。正しくは「${cur.p.label}」。あとでもう一度出ます。`; wrongOnce++; queue.push(queue.shift()!); }
      if (two) turn = 1 - turn;
      setTimeout(ask, ok ? 900 : 2200);
    }));
  };

  return {
    /** 紹介カードが出たときに呼ぶ */
    meet(id: string) { if (ORDER.includes(id) && !met.has(id)) { met.add(id); save(); } },
    open() { renderList(); dlg.showModal(); },
    count: () => ORDER.filter((id) => met.has(id)).length,
  };
}
