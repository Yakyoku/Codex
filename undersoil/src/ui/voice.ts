// 読み上げ（ナレーション）：やさしい女性の声の音声ファイルを、部品ごとに続けて流す。
// 音のありか（上から順に試す）：
//   1. 同梱の音声ファイル public/voice/<声>/normal/<id>.mp3（voice/lines.json から tts-build.mjs で作る。manifest.json があるときだけ）
//   2. voice-buddy の読み上げ（speak.md の A 章と同じ /api/tts。保護者の Netlify のサイトは許可済み。同じ文は 2 回目から保存分が返る）
//   3. 端末の読み上げ（speechSynthesis）。音声ファイルが 1 つも無くても、今までどおり遊べる
// ゲームからは OpenAI を直接呼ばない（鍵はブラウザに出さない）。読み上げ用の文（ふりがなの読み）を変えても、画面の文は変えない。
import LINES from '../../voice/lines.json';

type Line = { id: string; text: string; display: string };
const norm = (t: string) => t.replace(/（[ぁ-ゖァ-ヺー・]+）/g, '').replace(/[\s　]+/g, '').replace(/[。、]+$/, '');
const byId = new Map<string, Line>(), byDisp = new Map<string, Line>();
for (const l of (LINES as { lines: Line[] }).lines) { byId.set(l.id, l); if (!byDisp.has(norm(l.display))) byDisp.set(norm(l.display), l); }

/** 選べる声（voice-buddy の 4 つ）。既定は marin */
export const VOICE_LIST = [
  { id: 'marin', label: 'やさしい（おすすめ）' },
  { id: 'shimmer', label: 'すんだ声' },
  { id: 'coral', label: '明るい声' },
  { id: 'sage', label: 'おちついた声' },
] as const;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
// 以前の「端末の声の名前」が保存されていたら、既定（marin）にもどす
try { const v = localStorage.getItem('undersoil.voice'); if (v && !VOICE_LIST.some((x) => x.id === v)) localStorage.removeItem('undersoil.voice'); } catch { /* noop */ }
export function voiceId(): string { const v = get('undersoil.voice'); return VOICE_LIST.some((x) => x.id === v) ? v! : 'marin'; }
/** 速さ：ゆっくり 0.85／ふつう 1.0／はやい 1.15（音声ファイルは「ふつう」だけ作り、再生の速さで変える） */
export function playRate() { const r = get('undersoil.rate'); return r === 'slow' ? 0.85 : r === 'fast' ? 1.15 : 1; }
const sayOn = () => get('undersoil.say') !== 'off' && get('undersoil.muted') !== '1';

/** 読み上げの始まりと終わりを知らせる（音楽を下げて、声を聞き取りやすくするため） */
let on = false;
const speaking = (v: boolean) => { if (v === on) return; on = v; try { window.dispatchEvent(new CustomEvent('undersoil:speak', { detail: v })); } catch { /* noop */ } };

// ---- 音のありか ----
const API = 'https://voice-buddy-yk.netlify.app/api/tts';
// 同梱の音声ファイルの一覧：scripts/build-voice.sh が public/voice/manifest.json を src/data/voice-manifest.json に写す（無ければ同梱なし）
const MAN = Object.values(import.meta.glob('../data/voice-manifest.json', { eager: true, import: 'default' }))[0] as { voices?: string[]; lines?: { id: string }[] } | undefined;
const BUNDLED = new Set((MAN?.lines ?? []).map((l) => l.id)), BVOICES = new Set(MAN?.voices ?? []);
/** voice-buddy が許可しているのは保護者の Netlify のサイトだけ（確認用の仮のアドレスからは呼ばない） */
const API_OK = typeof location !== 'undefined' && /\.netlify\.app$/.test(location.hostname);
const urls = new Map<string, string>(), pending = new Map<string, Promise<string | null>>();
/** voice-buddy に届かない・断られたときは、しばらく端末の読み上げにする（毎回待たせない） */
let apiDownUntil = 0;
function apiAudio(l: Line, voice: string): Promise<string | null> {
  const k = voice + '|' + l.id;
  if (urls.has(k)) return Promise.resolve(urls.get(k)!);
  if (pending.has(k)) return pending.get(k)!;
  if (!API_OK || Date.now() < apiDownUntil) return Promise.resolve(null);
  const p = fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: l.text, voice, speed: 'normal', style: 'narrator', format: 'mp3' }) })
    .then((r) => { if (!r.ok) throw new Error('tts ' + r.status); return r.blob(); })
    .then((b) => { const u = URL.createObjectURL(b); urls.set(k, u); return u; })
    .catch(() => { apiDownUntil = Date.now() + 5 * 60_000; return null; })
    .finally(() => pending.delete(k));
  pending.set(k, p); return p;
}
/** その部品の音の URL（無ければ null → 端末の読み上げ） */
async function source(l: Line | undefined, voice: string): Promise<string | null> {
  if (!l) return null;
  if (BUNDLED.has(l.id) && BVOICES.has(voice)) return `/voice/${voice}/normal/${l.id}.mp3`;
  return apiAudio(l, voice);
}

// ---- 再生 ----
const el = typeof Audio !== 'undefined' ? new Audio() : null;
if (el) { el.preload = 'auto'; el.setAttribute('playsinline', ''); (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true; }
// iPad / iPhone：最初のタップの中で一度だけ無音を鳴らし、あとから音を出せるようにする
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let unlocked = false;
const unlock = () => { if (unlocked || !el) return; unlocked = true; if (!el.paused) return; try { el.src = SILENT; void el.play().catch(() => { /* noop */ }); } catch { /* noop */ } };
if (typeof document !== 'undefined') { document.addEventListener('pointerdown', unlock, { capture: true, passive: true }); document.addEventListener('touchstart', unlock, { capture: true, passive: true }); }

/** 端末の読み上げ（予備）：日本語の声から、女性の声を名前で選ぶ */
const FEMALE = /kyoko|o-ren|nanami|haruka|ayumi|sayaka|mizuki|female|女性|google 日本語/i, MALE = /otoya|hattori|ichiro|keita|daichi|\bmale\b|男性/i;
export function jaVoices() { try { return (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja')); } catch { return []; } }
export function pickVoice(): SpeechSynthesisVoice | null { const all = jaVoices(); return all.find((x) => FEMALE.test(x.name) && !MALE.test(x.name)) ?? all.find((x) => !MALE.test(x.name)) ?? all[0] ?? null; }
/** 読み上げ用に、読み仮名の（　）を外す：「石英（せきえい）」→「石英」、「芽胞（がほう。殻に…）」→「芽胞、殻に…、」 */
export function forSpeech(t: string) {
  return t.replace(/（([ぁ-ゖァ-ヺー・]+)）/g, '').replace(/（[ぁ-ゖァ-ヺー・]+。([^）]*)）/g, '、$1、').replace(/、、/g, '、').replace(/、。/g, '。');
}
function synth(text: string, my: number) {
  return new Promise<void>((done) => {
    try {
      const s = window.speechSynthesis; if (!s || my !== token) return done();
      s.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = playRate() * 0.95; u.pitch = 1.08; u.volume = 0.95;
      const v = pickVoice(); if (v) u.voice = v;
      u.onend = u.onerror = () => done();
      s.speak(u);
    } catch { done(); }
  });
}
function play(url: string, my: number) {
  return new Promise<boolean>((done) => {
    if (!el || my !== token) return done(true);
    el.onended = () => done(true); el.onerror = () => done(false);
    el.defaultPlaybackRate = playRate(); el.src = url; el.playbackRate = playRate(); (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    void el.play().catch(() => done(false));
  });
}

let token = 0;
/** 読み上げを止める（画面を離れる・カードを閉じるとき） */
export function stopNarration() {
  token++;
  try { el?.pause(); } catch { /* noop */ }
  try { window.speechSynthesis?.cancel(); } catch { /* noop */ }
  speaking(false);
}
/** 部品を順番に読む。部品は「画面の文」でも「lines.json の id」でもよい。新しく読むと、前の読み上げは止まる */
export async function narrate(parts: string | string[]) {
  const list = (Array.isArray(parts) ? parts : [parts]).filter(Boolean);
  stopNarration();
  if (!list.length || !sayOn()) return;
  const my = token, voice = voiceId();
  const lines = list.map((p) => byId.get(p) ?? byDisp.get(norm(p)));
  const srcs = lines.map((l) => source(l, voice));
  speaking(true);
  for (let i = 0; i < list.length && my === token; i++) {
    // 5 秒待っても音が届かなければ、その部品は端末の読み上げで読む（子どもを待たせない）
    const url = await Promise.race([srcs[i], new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
    if (my !== token) return;
    const ok = url ? await play(url, my) : false;
    if (!ok && my === token) await synth(lines[i]?.text ?? forSpeech(list[i]), my);
  }
  if (my === token) speaking(false);
}
/** 先読み：これから読む部品の音を、先に用意しておく（最初の再生を待たせない） */
export function preloadNarration(parts: string[]) {
  const voice = voiceId();
  for (const p of parts) { const l = byId.get(p) ?? byDisp.get(norm(p)); if (!l) continue; void source(l, voice).then((u) => { if (u && u.startsWith('/voice/')) fetch(u).catch(() => { /* noop */ }); }); }
}
// 画面を離れたら止める（タブの切りかえ・アプリの切りかえ）。VR に入っても止めない
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) stopNarration(); });
