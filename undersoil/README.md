# UNDERSOIL

土の中の小さな生き物を見に行く 3D の Web ゲーム（画面版と VR 版）。制作の経緯と決めたことは `Docs/GAME_BRIEF.md` と `Docs/HANDOFF.md` にある。

## 読み上げ（ナレーション）の音声

紹介・問い・選択肢・答えの説明などは、やさしい女性の声で読み上げる（`src/ui/voice.ts`）。音は、上から順に試して最初に見つかったものを使う。

1. **同梱の音声ファイル**：`public/voice/<声>/normal/<id>.mp3`（`src/data/voice-manifest.json` に載っているものだけ）
2. **voice-buddy の読み上げ**：ゲームの実行中に https://voice-buddy-yk.netlify.app/api/tts から受け取る。使えるのは保護者の Netlify にあるサイトだけ。同じ文は2回目から保存分が返る
3. **端末の読み上げ**（speechSynthesis）：1と2が無い・届かないときの予備。音声ファイルが1つも無くても遊べる

- ゲームから OpenAI を直接呼ぶことはない（鍵はブラウザに出ない）。
- 声は設定で marin（やさしい・おすすめ）／shimmer／coral／sage の4つから選ぶ。
- 速さは再生の速さで変える（ゆっくり 0.85／ふつう 1.0／はやい 1.15）。音声ファイルは「ふつう」だけ作る。

### セリフの一覧

- `voice/lines.json` は `python3 scripts/build-voice-lines.py` で、元データから作る（`src/data/species/*.json` の名前と紹介、`src/data/asks.json`、`src/ui/zoomTrip.ts`）。
- 各行の `text` は読み上げ用の文で、ふりがなの読み、数と単位の読み、読み間違えやすい語のひらがなに置きかえてある。画面の文（`display`）は変えない。
- 読みを直したいときは、`scripts/build-voice-lines.py` の `WORDS`（すべての行に当てる置きかえ）か `OVERRIDE`（id ごと）に書く。
- 一覧は `tools/preview-voice-lines.html` で表にして確かめられる。

### 音声ファイルの作り方・セリフを足したときの作り直し方

```bash
VOICE_BUDDY_KEY=（鍵） bash scripts/build-voice.sh   # 鍵は ~/.voice-buddy-key（1行に鍵だけ）に置いてもよい。チャットには貼らない
```

- 同じコマンドをもう一度実行するだけでよい。すでにあるファイルは作らず、変わっていない文は費用ゼロ。
- 文が変わった id は、古いファイルを消してから作り直す。
- できたファイルは `public/voice/` に、一覧は `src/data/voice-manifest.json` に入る。ビルドしてデプロイすれば、ゲームは同梱のファイルを使う。

### 確認

- `node scripts/check-voice.mjs`：部品を順番に流すこと、速さ、選んだ声、端末の読み上げへの切りかえ、字幕だけのときに鳴らないことを確かめる。
- voice-buddy は呼ばず、Playwright の経路差し替えで代わりの音を返す。
