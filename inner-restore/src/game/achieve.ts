// 集める楽しみ（その他の第2ラウンド⑩）：図鑑の達成度と、実績（バッジ）。
//   保存（治した区域 done・出会った住人 known）から毎回計算するので、新しい保存の形は増やさない。
//   もらった実績の控え（ir.badges）は「新しく手に入れた」ことを知らせるためだけに使う
import atlas from '../data/atlas.json';
export interface AchState { done: Set<string>; known: Set<string> }
export interface Badge { id: string; icon: string; name: string; desc: string; test: (s: AchState) => boolean; progress?: (s: AchState) => [number, number] }
const ENTRIES = (atlas as { entries: { id: string; ja: string; kind: string; stage: string }[] }).entries;
export const STAGE_JA: Record<string, string> = { eye: '目', nose: '鼻', lung: '肺', gut: '腸', vessel: '血管', heart: '心臓', brain: '脳' };
const STAGE_BADGE: [string, string, string][] = [['eye', 'ひとみの守り手', '👁'], ['nose', 'におい道の守り手', '👃'], ['lung', '呼吸の守り手', '🫁'], ['gut', 'おなかの守り手', '🌀'], ['vessel', '流れの守り手', '🩸'], ['heart', '鼓動の守り手', '❤'], ['brain', '思考の守り手', '🧠']];

/** zones：区域 id → 器官（stage）。区域の一覧は main から渡す（テストしやすくするため） */
export function makeBadges(zones: { id: string; stage: string }[]): Badge[] {
  const of = (st: string) => zones.filter((z) => z.stage === st).map((z) => z.id);
  const cnt = (ids: string[], set: Set<string>): [number, number] => [ids.filter((i) => set.has(i)).length, ids.length];
  const kindIds = (k: string) => ENTRIES.filter((e) => e.kind === k).map((e) => e.id), all = ENTRIES.map((e) => e.id);
  const atlasN = (n: number) => (s: AchState): [number, number] => [Math.min(n, all.filter((i) => s.known.has(i)).length), n];
  const b: Badge[] = [
    { id: 'first', icon: '✦', name: 'はじめての回復', desc: 'どこか1つの区域を治しきる', test: (s) => s.done.size > 0, progress: (s) => [Math.min(1, s.done.size), 1] },
    ...STAGE_BADGE.filter(([st]) => of(st).length).map(([st, name, icon]): Badge => ({ id: 'stage-' + st, icon, name, desc: `${STAGE_JA[st]}の区域を すべて治す`, test: (s) => of(st).every((z) => s.done.has(z)), progress: (s) => cnt(of(st), s.done) })),
    { id: 'body', icon: '🌏', name: '全身の旅人', desc: 'すべての区域を治す', test: (s) => zones.every((z) => s.done.has(z.id)), progress: (s) => cnt(zones.map((z) => z.id), s.done) },
    { id: 'atlas10', icon: '🔍', name: '見習い観察者', desc: '図鑑で 10 の住人に出会う', test: (s) => atlasN(10)(s)[0] >= 10, progress: atlasN(10) },
    { id: 'atlas30', icon: '🔬', name: 'ベテラン観察者', desc: '図鑑で 30 の住人に出会う', test: (s) => atlasN(30)(s)[0] >= 30, progress: atlasN(30) },
    { id: 'cells', icon: '⬡', name: '細胞博士', desc: '図鑑の「細胞」をすべて見つける', test: (s) => kindIds('細胞').every((i) => s.known.has(i)), progress: (s) => cnt(kindIds('細胞'), s.known) },
    { id: 'microbes', icon: '🦠', name: '菌のくらし調べ', desc: '図鑑の「細菌」をすべて見つける', test: (s) => kindIds('細菌').every((i) => s.known.has(i)), progress: (s) => cnt(kindIds('細菌'), s.known) },
    { id: 'atlasAll', icon: '📖', name: '体内図鑑マスター', desc: '図鑑をすべて うめる', test: (s) => all.every((i) => s.known.has(i)), progress: (s) => cnt(all, s.known) },
  ];
  return b;
}
/** 新しく手に入れた実績（had：これまでに知らせた実績の id） */
export const newBadges = (badges: Badge[], s: AchState, had: Set<string>) => badges.filter((b) => b.test(s) && !had.has(b.id));

/** 図鑑の上に出す「達成度」と「実績」 */
export function achieveHTML(badges: Badge[], s: AchState) {
  const known = ENTRIES.filter((e) => s.known.has(e.id)).length, pct = Math.round((known / ENTRIES.length) * 100);
  const stages = Object.keys(STAGE_JA).map((st) => { const es = ENTRIES.filter((e) => e.stage === STAGE_JA[st]), k = es.filter((e) => s.known.has(e.id)).length; return `<div class="st" title="${STAGE_JA[st]}：${k} / ${es.length}"><span>${STAGE_JA[st]}</span><i style="--p:${es.length ? (k / es.length) * 100 : 0}%"></i><b>${k}/${es.length}</b></div>`; }).join('');
  const got = badges.filter((b) => b.test(s)).length;
  const bs = badges.map((b) => { const ok = b.test(s), [n, m] = b.progress?.(s) ?? [ok ? 1 : 0, 1]; return `<li class="${ok ? 'got' : ''}" title="${b.desc}"><span class="ic" aria-hidden="true">${ok ? b.icon : '？'}</span><b>${b.name}</b><small>${b.desc}${ok ? '' : `（${n} / ${m}）`}</small></li>`; }).join('');
  return `<div class="ach"><div class="sum"><div class="big">図鑑 ${known} / ${ENTRIES.length}<small>（${pct}%）</small></div><div class="stages">${stages}</div></div>
<h4>実績 ${got} / ${badges.length}</h4><ul class="badges">${bs}</ul></div>`;
}
