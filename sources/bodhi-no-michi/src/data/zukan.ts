// 図鑑。出会った尊格の紹介。文は静的（外部入力なし）なので、summary などは <ruby> を含む HTML として描く。
export interface ZukanEntry {
  id: string;
  name: string;
  reading: string;
  rank: string;
  summary: string;
  attributes: { name: string; reading?: string; meaning: string }[];
  mudra: { name: string; reading?: string; meaning: string }[];
  note: string;
}

export const ZUKAN: ZukanEntry[] = [
  {
    id: 'kongorikishi',
    name: '金剛力士',
    reading: 'こんごうりきし',
    rank: '天部',
    summary:
      '寺の門の左右に立ち、仏の教えと<ruby>境内<rt>けいだい</rt></ruby>を守る二体一対の守護神。' +
      '<ruby>仁王<rt>におう</rt></ruby>とも呼ばれる。口を開いた<ruby>阿形<rt>あぎょう</rt></ruby>と、' +
      '口を結んだ<ruby>吽形<rt>うんぎょう</rt></ruby>が向かい合う。',
    attributes: [
      {
        name: '金剛杵',
        reading: 'こんごうしょ',
        meaning: '何ものにも砕かれない堅さを表す法具。迷いを打ち破る智慧のしるしとされる。',
      },
      {
        name: '天衣',
        reading: 'てんね',
        meaning: '肩から翻る細長い布。天部の尊にふさわしい装いとされる。',
      },
    ],
    mudra: [
      {
        name: '阿吽の口',
        reading: 'あうん',
        meaning:
          '「阿」は口を開いて出す初めの音、「吽」は口を閉じて終わる音。物事の始まりと終わり、また吐く息と吸う息を表すとされる。',
      },
      {
        name: '構えた手',
        meaning: '掌を開き、あるいは拳を握って、門前で邪なものを押しとどめる姿。形は像によって異なり、定まった印相ではない。',
      },
    ],
    note:
      '東大寺南大門の像の様式を手本にした本作の造形。' +
      '本作の章立てと六波羅蜜（ろくはらみつ）との対応は、本作の解釈です。',
  },
  {
    id: 'ashura',
    name: '阿修羅',
    reading: 'あしゅら',
    rank: '天部（八部衆）',
    summary:
      'もとは帝釈天（たいしゃくてん）と争いつづけた戦いの神。' +
      'のちに<ruby>釈迦<rt>しゃか</rt></ruby>の教えに帰依し、仏法を守る<ruby>八部衆<rt>はちぶしゅう</rt></ruby>のひとりとなった。' +
      '三つの顔と六本の腕をもつ<ruby>三面六臂<rt>さんめんろっぴ</rt></ruby>の姿で表される。',
    attributes: [
      {
        name: '三面',
        reading: 'さんめん',
        meaning: '正面と左右に顔をもつ。像によって、怒り・憂い・静けさなど、表情が少しずつ異なる。',
      },
      {
        name: '六臂',
        reading: 'ろっぴ',
        meaning: '六本の腕。頭上に日と月を掲げる像もある。',
      },
    ],
    mudra: [
      {
        name: '合掌',
        reading: 'がっしょう',
        meaning: '正面の二本の腕を胸の前で合わせる。争いを離れ、教えに向かう心を表すと受けとられることが多い。',
      },
    ],
    note:
      '興福寺の乾漆像に見られる、少年の面影と憂いを帯びた表情を手本にした本作の造形。' +
      '第1章を「忍辱（にんにく）＝怒りに流されず耐える」と結びつけたのは、本作の解釈です。',
  },
  {
    id: 'shitenno',
    name: '四天王',
    reading: 'してんのう',
    rank: '天部',
    summary:
      '<ruby>須弥山<rt>しゅみせん</rt></ruby>の中腹で四方を護るとされる四人の武神。' +
      '東の<ruby>持国天<rt>じこくてん</rt></ruby>、南の<ruby>増長天<rt>ぞうちょうてん</rt></ruby>、' +
      '西の<ruby>広目天<rt>こうもくてん</rt></ruby>、北の<ruby>多聞天<rt>たもんてん</rt></ruby>（<ruby>毘沙門天<rt>びしゃもんてん</rt></ruby>）。' +
      '甲冑をまとい、寺の須弥壇の四隅に立つ姿で知られる。',
    attributes: [
      {
        name: '甲冑',
        reading: 'かっちゅう',
        meaning: '唐の武将の鎧をもとにした姿。胸や腹に獅子の顔（<ruby>獅噛<rt>しがみ</rt></ruby>）をあしらう像も多い。',
      },
      {
        name: '持物',
        reading: 'じもつ',
        meaning: '持国天は剣、増長天は戟（げき）、広目天は筆と巻物、多聞天は宝塔を持つ例が多い。持物は時代や寺によって異なる。',
      },
      {
        name: '邪鬼',
        reading: 'じゃき',
        meaning: '足もとに邪鬼を踏む像が多い。本作では描いていない。',
      },
    ],
    mudra: [
      {
        name: '宝塔を掲げる',
        reading: 'ほうとう',
        meaning: '多聞天は左手に小さな塔を高く掲げる。仏の教えを納めた塔を護る姿と受けとられることが多い。印相ではなく持物の構え。',
      },
    ],
    note:
      '東大寺戒壇堂の塑像などに見られる、四方を見据える姿を手本にした本作の造形。' +
      '方角の色（東＝青・南＝赤・西＝白・北＝黒）は五行の考えにもとづく一例。' +
      '第2章を「持戒（じかい）＝戒めを守りぬく」と結びつけたのは、本作の解釈です。',
  },
  {
    id: 'jizo',
    name: '地蔵菩薩',
    reading: 'じぞうぼさつ',
    rank: '菩薩',
    summary:
      '<ruby>釈迦<rt>しゃか</rt></ruby>の<ruby>入滅<rt>にゅうめつ</rt></ruby>ののち、' +
      '<ruby>弥勒<rt>みろく</rt></ruby>菩薩が現れるまでの間、人々を救うとされる菩薩。' +
      '道ばたの石の像として親しまれ、旅人や子どもを見守ると信じられてきた。',
    attributes: [
      {
        name: '錫杖',
        reading: 'しゃくじょう',
        meaning: '頭に輪のついた杖。音を響かせて歩き、どこへでも救いに赴くことを表すとされる。',
      },
      {
        name: '宝珠',
        reading: 'ほうじゅ',
        meaning: '願いをかなえるとされる珠。苦しみを除き、願いを満たす働きを表す。',
      },
    ],
    mudra: [
      {
        name: '与願印',
        reading: 'よがんいん',
        meaning: '掌を前に向けて下げる形。願いを聞き届けることを表す。宝珠や錫杖を持つ像も多く、手の形には諸説ある。',
      },
    ],
    note: '本作では、歩みを記す場所と道案内の役を担います（本作の解釈）。',
  },
];
