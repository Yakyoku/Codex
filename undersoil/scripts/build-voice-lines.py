#!/usr/bin/env python3
"""読み上げるセリフの一覧 voice/lines.json を作る（voice-buddy の tts-build.mjs に渡す形式）。

使い方（undersoil/ で）: python3 scripts/build-voice-lines.py
- 画面の文（display）は、ゲームのデータ（src/data/species/*.json, src/data/asks.json, src/ui/zoomTrip.ts）から読む。
- 読み上げ用の文（text）は、ふりがなのある所をふりがなの読みに置きかえ、数字と単位を読み方に直したもの。
  自動の置きかえで読みがおかしい所は、下の OVERRIDE に id ごとに手で書く（画面の文は変えない）。
- 文を足したり直したりしたら、このスクリプトをもう一度実行し、tts-build.mjs を実行し直す（変わっていない文は作り直さない）。
"""
import json, glob, re, subprocess, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KAN = '一-鿿々〆ヶ'
HIRA = 'ぁ-ゖー'
L, R = '\x01', '\x02'


def furigana(t: str) -> str:
    """「漢字（かんじ）」→「かんじ」、「芽胞（がほう。殻に…）」→「がほう、殻に…、」、残りの（）は、で区切る"""
    prev = None
    while prev != t:
        prev = t
        # いちばん内側の「漢字（ひらがな）」をひらがなに（置きかえた所は印をつけ、外側のかっこのふりがなとまちがえない）
        t = re.sub(f'[{KAN}]+（([{HIRA}]+)）', lambda m: L + m.group(1) + R, t)
        # 「漢字（ひらがな。説明）」→「ひらがな、説明、」
        t = re.sub(f'[{KAN}]+（([{HIRA}]+)[。、]([^（）]*)）', lambda m: L + m.group(1) + R + '、' + m.group(2) + '、', t)
    # 「におい（におい）」のような重ねがきは消す
    t = re.sub(f'([{HIRA}]+){R}?([{HIRA}]*)（([{HIRA}]+)）', lambda m: m.group(0) if not (m.group(1) + m.group(2)).endswith(m.group(3)) else m.group(1) + (R if R in m.group(0) else '') + m.group(2), t)
    t = t.replace(L, '').replace(R, '')
    # 残ったかっこは、読点で区切って読む
    t = re.sub(r'（([^（）]*)）', r'、\1、', t)
    t = t.replace('「', '、').replace('」', '、')
    return t


D = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう']


def under10000(n: int) -> str:
    s = ''
    th, h, te, o = n // 1000, n // 100 % 10, n // 10 % 10, n % 10
    if th: s += {1: 'せん', 3: 'さんぜん', 8: 'はっせん'}.get(th, D[th] + 'せん')
    if h: s += {1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく'}.get(h, D[h] + 'ひゃく')
    if te: s += ('' if te == 1 else D[te]) + 'じゅう'
    if o: s += D[o]
    return s


def num(n: int) -> str:
    if n == 0: return 'ゼロ'
    man, rest = n // 10000, n % 10000
    return (under10000(man) + 'まん' if man else '') + under10000(rest)


def dec(s: str) -> str:
    a, b = s.split('.')
    ia = int(a)
    head = 'れい' if ia == 0 else num(ia)
    head = {'いち': 'いっ', 'はち': 'はっ', 'じゅう': 'じゅっ'}.get(head, head) if head in ('いち', 'はち', 'じゅう') else head
    return head + 'てん' + ''.join('れい' if c == '0' else D[int(c)] for c in b)


def counter(n: int, c: str) -> str:
    w = num(n)
    last = n % 10 if n % 10 else (10 if n % 100 else 100)
    def tail(rep):
        for k, v in rep.items():
            if w.endswith(k): return w[: -len(k)] + v
        return w
    if c == '本':
        if last in (1, 6, 8, 10, 100): return tail({'いち': 'いっぽん', 'ろく': 'ろっぽん', 'はち': 'はっぽん', 'じゅう': 'じゅっぽん', 'ひゃく': 'ひゃっぽん'})
        if last == 3: return tail({'さん': 'さんぼん'})
        return w + 'ほん'
    if c in ('こ', '個'):
        if last in (1, 6, 8, 10, 100): return tail({'いち': 'いっこ', 'ろく': 'ろっこ', 'はち': 'はっこ', 'じゅう': 'じゅっこ', 'ひゃく': 'ひゃっこ'})
        return w + 'こ'
    if c in ('回', '階'):
        if last in (1, 6, 8, 10): return tail({'いち': 'いっかい', 'ろく': 'ろっかい', 'はち': 'はっかい', 'じゅう': 'じゅっかい'})
        if last == 3 and c == '階': return tail({'さん': 'さんがい'})
        return w + 'かい'
    if c == '秒': return w + 'びょう'
    if c == '倍': return w + 'ばい'
    if c == '段': return w + 'だん'
    if c == 'つ': return {1: 'ひとつ', 2: 'ふたつ', 3: 'みっつ', 4: 'よっつ', 5: 'いつつ'}.get(n, w)
    return w + c


UNIT = [('µm', 'マイクロメートル'), ('nm', 'ナノメートル'), ('mm', 'ミリメートル'), ('cm', 'センチメートル'), ('m', 'メートル')]
NUM = r'(\d+(?:\.\d+)?)'


def numbers(t: str) -> str:
    t = t.replace('÷', ' わる ').replace('〜', ' から ').replace('×', ' かける ')
    for u, r in UNIT:
        t = re.sub(NUM + r'\s*' + re.escape(u) + r'(?![a-zA-Z])', lambda m: (dec(m.group(1)) if '.' in m.group(1) else num(int(m.group(1)))) + ' ' + r, t)
    t = re.sub(r'(\d+)\s*万\s*分の\s*(\d+)', lambda m: num(int(m.group(1))) + 'まんぶんの' + num(int(m.group(2))), t)
    t = re.sub(r'(\d+)\s*分の\s*(\d+)', lambda m: num(int(m.group(1))) + 'ぶんの' + num(int(m.group(2))), t)
    t = re.sub(r'(\d+\.\d+)\s*倍', lambda m: dec(m.group(1)) + 'ばい', t)
    t = re.sub(r'(?<![\d.])(\d+)\s*(本|こ|個|回|階|秒|倍|段|つ)', lambda m: counter(int(m.group(1)), m.group(2)), t)
    t = re.sub(r'\d+\.\d+', lambda m: dec(m.group(0)), t)
    t = re.sub(r'\d+', lambda m: num(int(m.group(0))), t)
    # 単位のあとの「（マイクロメートル）」のような重ねがきを消す
    for _, r in UNIT:
        t = t.replace(r + '、' + r + '、', r)
    return t


def clean(t: str) -> str:
    t = re.sub(r'[ 　]+', ' ', t)
    t = re.sub(r' ?、 ?', '、', t)
    t = re.sub(r'、+', '、', t)
    t = t.replace('、。', '。').replace('。、', '。').replace('、？', '？').replace('、！', '！')
    t = re.sub(r'^、', '', t)
    t = re.sub(r'、$', '', t)
    return t.strip()


def speech(t: str) -> str:
    return clean(numbers(furigana(t)))


# 自動の置きかえでは読みがおかしい・読み間違えやすい所（id → 読み上げ用の文）。画面の文は変えない
OVERRIDE: dict[str, str] = {}
# 読み間違えやすい語（固有名詞・難読語）を、読み上げ用の文だけひらがなにする（すべての行に当てる）
WORDS: list[tuple[str, str]] = [
    ('団粒', 'だんりゅう'), ('枯草菌', 'こそうきん'), ('粘土鉱物', 'ねんどこうぶつ'), ('腐植', 'ふしょく'),
    ('根毛', 'こんもう'), ('砂粒', 'すなつぶ'), ('ゴマ粒', 'ゴマつぶ'), ('粒', 'つぶ'), ('水の膜', 'みずのまく'), ('膜', 'まく'),
    ('菌根菌', 'きんこんきん'), ('境界細胞', 'きょうかいさいぼう'), ('粘液', 'ねんえき'), ('シロツメクサの種', 'シロツメクサのたね'),
    ('線虫', 'せんちゅう'), ('細菌', 'さいきん'), ('球の弁', 'きゅうのべん'), ('放線菌', 'ほうせんきん'), ('墨汁', 'ぼくじゅう'),
    ('乾眠', 'かんみん'), ('亜硝酸', 'あしょうさん'), ('殻', 'から'), ('滋賀県', 'しがけん'), ('録られた', 'とられた'),
    ('髪の毛', 'かみのけ'), ('べん毛', 'べんもう'), ('建て', 'だて'), ('大人', 'おとな'), ('体節', 'たいせつ'),
    ('何本分', 'なんぼんぶん'), ('何分の', 'なんぶんの'), ('何こ', 'なんこ'), ('ろっぽん分', 'ろっぽんぶん'), ('核や', 'かくや'),
    ('太い帯', 'ふとい おび'), ('茶色いおび', 'ちゃいろい おび'), ('主人公', 'しゅじんこう'), ('数え切れない', 'かぞえきれない'),
]


def main():
    out = []
    def add(i, display, where, text=None):
        txt = text if text is not None else speech(display)
        for a, b in WORDS: txt = txt.replace(a, b)
        out.append({'id': i, 'text': OVERRIDE.get(i, txt), 'display': display, 'where': where})

    sp = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'src/data/species/*.json'))):
        d = json.load(open(f, encoding='utf-8'))
        if d.get('intro'): sp[d['id']] = d
    asks = json.load(open(os.path.join(ROOT, 'src/data/asks.json'), encoding='utf-8'))

    add('common-think', '考えてみよう。', '紹介カード・VR：紹介のあとの問いの前')
    add('common-choose', 'えらんでね。', '紹介カード・VR：選択肢の前')
    add('common-correct', 'そのとおり。', '紹介カード・図鑑・ズームの旅：正解したとき（説明の前）')
    for i, d in sp.items():
        add(f'sp-{i}-name', d['nameJa'] + '。', f'紹介カード・VR：{d["nameJa"]}の名前')
        add(f'sp-{i}-intro', d['intro'], f'紹介カード・VR：{d["nameJa"]}の紹介')
        a = asks.get(i)
        if not a: continue
        add(f'ask-{i}-q', a['q'], f'紹介カード・VR：{d["nameJa"]}の問い')
        for k, p in enumerate(a.get('pick') or []):
            add(f'ask-{i}-pick{k}', p + '。', f'紹介カード・VR：{d["nameJa"]}の選択肢 {k + 1}' + ('（正解）' if k == 0 else ''))
        add(f'ask-{i}-a', a['a'], f'紹介カード・図鑑・VR：{d["nameJa"]}の答えの説明')

    # ズームの旅（src/ui/zoomTrip.ts の STEPS と EYES。node で配列だけを読む）
    src = open(os.path.join(ROOT, 'src/ui/zoomTrip.ts'), encoding='utf-8').read()
    def arr(name):
        m = re.search(rf'const {name}(?:: [^=]+)? = (\[.*?\n\]);', src, re.S)
        js = re.sub(r'^\s*//.*$', '', m.group(1), flags=re.M)
        return json.loads(subprocess.run(['node', '-e', f'console.log(JSON.stringify({js}))'], capture_output=True, text=True, check=True).stdout)
    steps, eyes = arr('STEPS'), arr('EYES')
    add('zoom-start', 'ズームの旅。', 'VR：ズームの旅を始めたとき（最初の段の名前の前）')
    for k, s in enumerate(steps):
        add(f'zoom-{k}-title', s['title'] + '。', f'ズームの旅：{k + 1} 段目の名前')
        add(f'zoom-{k}-text', s['text'], f'ズームの旅：{k + 1} 段目の説明')
        add(f'zoom-{k}-q', s['q'], f'ズームの旅：{k + 1} 段目の問い')
        add(f'zoom-{k}-a', s['a'], f'ズームの旅：{k + 1} 段目の答えの説明')
        if s.get('pred'): add(f'zoom-{k}-pred', s['pred']['q'], f'ズームの旅：{k + 1} 段目のあとの予想の問い')
    for e in eyes:
        add(f'eye-{e["key"]}-name', e['name'] + 'の目線。', f'ズームの旅・目線くらべ：{e["name"]}の名前')
        add(f'eye-{e["key"]}-text', e['text'], f'ズームの旅・目線くらべ：{e["name"]}の説明')
        add(f'eye-{e["key"]}-q', f'{e["name"]}にとって砂の粒（0.2 mm）は、人（背の高さ 1.6 m）にとっての何くらい？', f'ズームの旅・目線くらべ：{e["name"]}の問い')
        add(f'eye-{e["key"]}-a', e['a'], f'ズームの旅・目線くらべ：{e["name"]}の答えの説明')
    add('settings-try', 'こんにちは。土の中を、いっしょに見に行きましょう。', '設定：「試しに聞く」')
    add('settings-rate', 'この速さで読みます。', '設定：読み上げの速さを変えたとき')

    ids = [x['id'] for x in out]
    assert len(ids) == len(set(ids)), 'id が重なっています'
    for x in out:
        assert re.fullmatch(r'[A-Za-z0-9_-]+', x['id']), x['id']
        assert len(x['text']) <= 600, x['id']
        assert not re.search(r'\d', x['text']), ('数字が残っています', x['id'], x['text'])
    doc = {'style': 'narrator', 'format': 'mp3', 'voices': 'all', 'speeds': ['normal'], 'lines': out}
    os.makedirs(os.path.join(ROOT, 'voice'), exist_ok=True)
    with open(os.path.join(ROOT, 'voice/lines.json'), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2); f.write('\n')
    print(len(out), 'lines,', sum(len(x['text']) for x in out), 'chars')


if __name__ == '__main__':
    main()
