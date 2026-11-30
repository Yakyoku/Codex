// 2回目からの読み込みを速くする仕組み（Service Worker）を登録する。確認用の自動操作のブラウザでは使わない
export function registerSW() {
  try {
    const q = new URLSearchParams(location.search);
    if (!('serviceWorker' in navigator) || ((navigator.webdriver || location.hostname === 'localhost') && !q.has('sw')) || q.has('nosw')) return;
    addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  } catch { /* 使えない環境では何もしない */ }
}
