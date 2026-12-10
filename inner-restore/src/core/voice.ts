// 読み上げ（端末の音声合成 speechSynthesis）。声・速さ・高さ・音量・字幕は設定画面で選べ、この端末に保存する。
// 初めは、やさしい女性の日本語の声を選ぶ（端末にある声の名前から推し量る。見つからなければ日本語の声のどれか）。
export interface VoiceSettings { on: boolean; voice: string; rate: number; pitch: number; volume: number; subs: boolean }
/** AI の声（前もって録った音を流す）。voice が 'ai:<id>' のとき使う。それ以外は端末の声 */
export const AI_VOICES = [{ id: 'marin', ja: 'マリン（やさしい女性の声・おすすめ）' }, { id: 'shimmer', ja: 'シマー（明るい女性の声）' }, { id: 'coral', ja: 'コーラル（あたたかい女性の声）' }, { id: 'sage', ja: 'セージ（落ち着いた声）' }];
const KEY = 'ir.voice';
const DEF: VoiceSettings = { on: true, voice: 'ai:marin', rate: 1, pitch: 1.05, volume: 0.9, subs: true };
export function loadVoice(): VoiceSettings { try { return { ...DEF, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<VoiceSettings>) }; } catch { return { ...DEF }; } }
export function saveVoice(v: VoiceSettings) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 保存できなくても続ける */ } }
export let voiceSettings = loadVoice();
export function setVoice(p: Partial<VoiceSettings>) { voiceSettings = { ...voiceSettings, ...p }; saveVoice(voiceSettings); }

// 女性の声として知られる名前（iOS／macOS・Windows・Android・Chrome）。上ほど優先
const FEMALE = ['Kyoko', 'O-ren', 'Nanami', 'Haruka', 'Ayumi', 'Sayaka', 'Mizuki', 'Google 日本語', 'Hattori'];
const MALE = ['Otoya', 'Ichiro', 'Keita', 'Hattori', 'Daichi', 'Naoki'];
export function jaVoices(): SpeechSynthesisVoice[] {
  try { return window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja')); } catch { return []; }
}
export function voiceLabel(v: SpeechSynthesisVoice) {
  const f = FEMALE.some((n) => v.name.includes(n) && !MALE.includes(n)), m = MALE.some((n) => v.name.includes(n));
  return `${v.name.replace(/Microsoft |Google |\(.*?\)/g, '').trim()}${f ? '（女性）' : m ? '（男性）' : ''}${v.localService ? '' : '・ネット'}`;
}
export function pickVoice(): SpeechSynthesisVoice | undefined {
  const vs = jaVoices(); if (!vs.length) return undefined;
  if (voiceSettings.voice.startsWith('ai:')) { /* AI の声で録っていない言葉は、端末の女性の声で */ }
  const chosen = vs.find((v) => v.voiceURI === voiceSettings.voice); if (chosen) return chosen;
  for (const n of FEMALE) { const v = vs.find((x) => x.name.includes(n) && !MALE.some((m) => x.name.includes(m))); if (v) return v; }
  return vs.find((v) => !MALE.some((m) => v.name.includes(m))) ?? vs[0];
}
// AI の声：録った言葉の一覧（manifest）を読み、あればその音を流す。なければ端末の声で読む
import { lineKey } from './narration';
let manifest: Set<string> | null = null; let audio: HTMLAudioElement | null = null;
const manifestP = fetch('/static/voice/manifest.json').then((r) => (r.ok ? r.json() : null)).then((m: { keys: string[] } | null) => { if (m) manifest = new Set(m.keys); }).catch(() => {});
/** 最初に流れる語りの声を、読み込み中に先に取っておく（始めた瞬間に声が出るように） */
export async function preloadLine(text: string) {
  try { await manifestP; if (!isAI() || !manifest?.has(lineKey(text))) return; await fetch(`/static/voice/${voiceSettings.voice.slice(3)}/${lineKey(text)}.m4a`); } catch { /* 先読みできなくても続ける */ }
}
export const isAI = () => voiceSettings.voice.startsWith('ai:');
function speakDevice(text: string) {
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP';
  u.rate = voiceSettings.rate; u.pitch = voiceSettings.pitch; u.volume = voiceSettings.volume;
  const v = pickVoice(); if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}
/** 字幕の文を読み上げる。force：設定の「読み上げなし」でも鳴らす（試し聞き用） */
export function speak(text: string, enabled = true, force = false) {
  try {
    if (!enabled || (!voiceSettings.on && !force)) return;
    stopSpeak();
    const key = lineKey(text);
    if (isAI() && manifest?.has(key)) {
      audio = new Audio(`/static/voice/${voiceSettings.voice.slice(3)}/${key}.m4a`);
      { const v = voiceSettings.voice.slice(3); curKey = key; curEnv = null; void loadEnv(v).then((e) => { if (curKey === key) curEnv = e; }); }
      (audio as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
      (audio as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
      audio.playbackRate = voiceSettings.rate; audio.volume = voiceSettings.volume;
      void audio.play().catch(() => { if ('speechSynthesis' in window) speakDevice(text); });
      return;
    }
    if ('speechSynthesis' in window) speakDevice(text);
  } catch { /* 読み上げなしで続ける */ }
}
// 口の動き（動き㉑）：録った声は、前もって測った大きさの変化（scripts/build-voice-env.mjs が書く env.json、1/20 秒ごとに 0〜9）を
//   いま鳴っている位置で読む。端末の声は大きさが分からないので、音節ほどの間隔（0.09〜0.2 秒）で開き方を毎回変える
// 口の横への広がり（動き㉑ 2026-12-10）：同じ env.json の "wid"（0：う・おですぼめる〜9：い・えで横に広い）を同じ位置で読む。
//   端末の声は音節ごとに開き方といっしょに変える
type Env = { hz: number; env: Record<string, string>; wid?: Record<string, string> };
const envs: Record<string, Promise<Env | null>> = {};
let curKey = '', curEnv: Env | null = null, devT = 0, devNext = 0, devMo = 0.5, devMw = 0.5;
function loadEnv(v: string) { return (envs[v] ??= fetch(`/static/voice/${v}/env.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)); }
/** 口の開き（0：閉じる〜1：大きく開く）。話していなければ 0 */
export function mouthOpen(now = performance.now() / 1000): number {
  try {
    if (audio && !audio.paused && !audio.ended) {
      const e = curEnv?.env[curKey]; if (!e) return 0.5;
      const i = Math.min(e.length - 1, Math.max(0, Math.floor(audio.currentTime * (curEnv as { hz: number }).hz)));
      return Number(e[i]) / 9;
    }
    if (window.speechSynthesis?.speaking) { if (now - devT > devNext) { devT = now; devNext = 0.09 + Math.random() * 0.11; devMo = Math.random() < 0.18 ? 0.1 : 0.35 + Math.random() * 0.65; devMw = 0.2 + Math.random() * 0.6; } return devMo; }
  } catch { /* 口は閉じたまま */ }
  return 0;
}
/** 口の横の広がり（0：すぼめる〜1：横に広い）。分からなければ 0.5 */
export function mouthWide(now = performance.now() / 1000): number {
  try {
    if (audio && !audio.paused && !audio.ended) {
      const w = curEnv?.wid?.[curKey]; if (!w) return 0.5;
      const i = Math.min(w.length - 1, Math.max(0, Math.floor(audio.currentTime * (curEnv as Env).hz)));
      return Number(w[i]) / 9;
    }
    if (window.speechSynthesis?.speaking) { mouthOpen(now); return devMw; }
  } catch { /* 真ん中のまま */ }
  return 0.5;
}
/** いま声が流れているか（音楽を下げるのに使う） */
export function isSpeaking() { try { return (!!audio && !audio.paused && !audio.ended) || !!window.speechSynthesis?.speaking; } catch { return false; } }
export function stopSpeak() { try { audio?.pause(); audio = null; window.speechSynthesis?.cancel(); } catch { /* 何もしない */ } }
