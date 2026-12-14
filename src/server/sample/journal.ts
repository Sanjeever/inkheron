import type { Showcase } from '../../shared/showcase'
import type { Locale } from '../../shared/content'
import { prefix } from '../../shared/paths'
import type { Story } from './stories'

const journal = [
  [
    '2024-09-05',
    '河边',
    'By the river',
    '今天在江边碰见一只白鹭。我们互相看了一会儿。它先觉得无聊。',
    'Met an egret by the river today. We watched each other for a while. It got bored first.',
  ],
  [
    '2024-10-17',
    '旧地址',
    'Old address',
    '搬了家，订的杂志还寄到旧地址。新房客说先让他看完十一月号。',
    'My magazines still go to the old address. The new tenant wants to finish November first.',
  ],
  [
    '2024-12-11',
    '纸箱',
    'Box',
    '翻出三张电话卡。拼在一起，是一座完整的桥。',
    'Three old phone cards. Side by side they make a whole bridge.',
  ],
  [
    '2025-01-27',
    '月光',
    'Moonlight',
    '楼上有人在练《月光奏鸣曲》。同一个地方错了六次。第七次的时候我竟然有点紧张。',
    'Someone upstairs is practising the Moonlight Sonata. Six slips in the same place. I was nervous about the seventh.',
  ],
  [
    '2025-03-03',
    '惊蛰前',
    'Before the thunder',
    '雨停了。楼下有人把雨伞撑开，放在太阳底下再下一场。',
    'The rain stopped. Someone opened an umbrella downstairs to let it rain again in the sun.',
  ],
  [
    '2025-04-20',
    '周日下午',
    'Sunday afternoon',
    '一条很好的消息。\n\n`Nothing to be done.`\n\n下午四点，我决定接受它的建议。',
    'A fine message.\n\n`Nothing to be done.`\n\nAt four I decided to take its advice.',
  ],
  [
    '2025-05-28',
    '邻居',
    'Neighbours',
    '养龟的人回信了。龟叫小满。',
    'The tortoise keeper wrote back. The tortoise is called Grain Buds.',
  ],
  [
    '2025-07-19',
    '蝉',
    'Cicadas',
    '空调关掉以后，树上还有一台。',
    'I turned off the air conditioner. There was still one running in the trees.',
  ],
  [
    '2025-09-11',
    '语音',
    'Voice note',
    '母亲发来六十秒语音，前五十九秒都在找眼镜。',
    'Mum sent a minute of audio. Fifty-nine seconds of it were spent looking for her glasses.',
  ],
  [
    '2025-11-21',
    '桥那头',
    'Across the bridge',
    '今天赶上了第二个黄昏。\n\n![落日](art/dusk.webp)',
    'Caught the second sunset today.\n\n![Sunset](art/dusk.webp)',
  ],
  [
    '2026-01-01',
    '翻面',
    'Side B',
    '新年的第一件事是把唱片翻过来。',
    'First job of the year. Turn the record over.',
  ],
  [
    '2026-02-22',
    '录音机',
    'Tape deck',
    '买到了一台二手录音机。卖家说左声道有点问题。我说没关系，我只是想听听里面还有什么。',
    'Bought a used tape deck. The seller warned me about the left channel. I said I just wanted to hear what was still in there.',
  ],
  [
    '2026-04-03',
    '补字',
    'Amendment',
    '今天删掉了三年前写的一句「永远」。换成了「那时候」。',
    'Deleted a “forever” I wrote three years ago. Put in “back then.”',
  ],
  [
    '2026-05-14',
    '回信',
    'A reply',
    '花盆里发了两片小叶子。看来[地址](/posts/return)没错。',
    'Two leaves in the pot. The [address](/posts/return) was right after all.',
  ],
  [
    '2026-07-30',
    '小暑以后',
    'High summer',
    '睡到半夜，风扇低下头，对着拖鞋吹了一宿。',
    'The fan nodded off in the night. My slippers enjoyed the breeze.',
  ],
  [
    '2026-09-20',
    '改诗',
    'Revision',
    '把「河流保存」改成「河流记得」。晚饭前又念了两遍。',
    'Changed “the river preserves” to “the river remembers.” Read it twice before dinner.',
  ],
  [
    '2026-11-20',
    '倒带',
    'Rewind',
    '找到一支刚好能转动磁带的铅笔。\n\n![旧磁带](art/tape.webp)',
    'Found a pencil that fits the spool.\n\n![Old cassette](art/tape.webp)',
  ],
  [
    '2026-12-08',
    '空镜头',
    'Empty frame',
    '今天没有拍到鸟。拍到了鸟刚刚离开的地方。',
    'No photograph of a bird today. A photograph of the place it just left.',
  ],
]
export const notes: Story[] = journal.map(([date, zh, en, a, b]) => ({
  kind: 'note',
  slug: date,
  date,
  title: [zh, en],
  body: [a, b],
}))

export const extras: Story[] = [
  {
    kind: 'page',
    date: '2024-09-02',
    slug: 'about',
    title: ['关于', 'About'],
    body: [
      '这里是林渡的私人通信处。写给人的，写给鸟的，都放在这里。\n\n写给人的信偶尔有回音。写给鸟的信，第二年春天也有。\n\n第一次来，请从[第一封信](/posts/first)读起。也可以翻翻[书架](/books)，或者看看我[最近在忙什么](/now)。',
      'This is Lin Du’s private correspondence. Letters to people and letters to birds share a drawer.\n\nPeople occasionally write back. The birds reply the following spring.\n\nStart with [the first letter](/posts/first), browse the [bookshelf](/books) or see [what I’m doing now](/now).',
    ],
  },
  {
    kind: 'page',
    date: '2026-12-05',
    slug: 'now',
    title: ['此刻', 'Now'],
    history: [
      {
        title: ['此刻', 'Now'],
        body: [
          '在修一台旧录音机。桌面上剩了两颗螺丝。',
          'Repairing an old tape deck. Two screws left on the table.',
        ],
      },
    ],
    body: [
      '## 在读\n\n《瓦尔登湖》。读到结冰的那一章，给自己添了一床被子。\n\n## 在听\n\n[Pink Moon](/~albums)，这一周每天只听一面。\n\n## 在做\n\n给[观鸟笔记](/~projects)加一个栏目，记下那些白跑的日子。',
      '## Reading\n\n*Walden*. Reached the ice chapter and put another blanket on the bed.\n\n## Listening\n\n[Pink Moon](/~albums), one side a day this week.\n\n## Making\n\nAdding a column to [Field Notes](/~projects) for the days I saw nothing.',
    ],
  },
  {
    kind: 'page',
    date: '2025-01-02',
    slug: 'books',
    title: ['书架', 'Bookshelf'],
    body: [
      '## 2025\n\n- 《看不见的城市》 · 卡尔维诺。坐错车时读完，决定多坐两站。\n- 《逻辑哲学论》 · 维特根斯坦。读到最后，去借了一架[梯子](/posts/ladder)。\n\n## 2024\n\n- 《边城》 · 沈从文。读第二遍才听见渡船的声音。',
      '## 2025\n\n- *Invisible Cities* · Italo Calvino. Finished it on the wrong bus and stayed two more stops.\n- *Tractatus* · Ludwig Wittgenstein. Towards the end I needed a [ladder](/posts/ladder).\n\n## 2024\n\n- *Border Town* · Shen Congwen. On my second reading I heard the ferry.',
    ],
  },
  {
    date: '2026-12-06',
    slug: 'forgetting',
    state: 'draft',
    title: ['关于遗忘，我还有一些话没有说完', 'A Few More Words on Forgetting'],
    body: [
      '我已经记不起他的声音了。可楼道里有个人清了清嗓子，我一下就知道，不是他。',
      'I can’t recall his voice. Somebody cleared his throat on the stairs and I knew instantly it wasn’t him.',
    ],
  },
  {
    date: '2026-12-03',
    slug: 'spring',
    state: 'scheduled',
    title: ['明年春天见', 'See You Next Spring'],
    body: [
      '冬天封渡。船夫在木牌背面写了六个字，明年春天见呀。最后一个字很小，挤在钉子旁边。',
      'The ferry closes for winter. On the back of the sign the boatman wrote, “See you next spring, then.” The last word barely fits beside the nail.',
    ],
  },
  {
    date: '2026-10-01',
    slug: 'stranger',
    state: 'unlisted',
    title: ['写给偶然找到这里的人', 'Dear Accidental Visitor'],
    body: [
      '请坐。热水在左手边的壶里。\n\n如果你也有一个很少有人经过的小网站，给我留个地址吧。我散步的时候去看看。',
      'Take a seat. Hot water in the pot on your left.\n\nIf you keep a little website with few passers-by, leave the address. I’ll call on my next walk.',
    ],
  },
  {
    date: '2026-11-16',
    slug: 'dreams',
    state: 'private',
    title: ['梦的索引', 'An Index of Dreams'],
    body: [
      '## 还记得的\n\n- 在已经拆掉的小学里参加考试。\n- 一条鱼从窗户游进来，问我几点了。\n- 父亲年轻的时候来接我放学，我比他年长。\n\n## 正在忘记的\n\n- 一座桥。\n- 一个人的名字，似乎有一个「青」字。\n\n## 已经忘记的',
      '## Remembered\n\n- An exam at my demolished school.\n- A fish swims through the window and asks the time.\n- My young father comes to collect me. I’m older than he is.\n\n## Fading\n\n- A bridge.\n- A name with a syllable like “qing.”\n\n## Forgotten',
    ],
  },
  {
    date: '2026-08-11',
    slug: '2036',
    state: 'password',
    title: ['给十年后的自己', 'To Myself in Ten Years'],
    body: [
      '打开这封信的时候，先去看看窗外。那棵香樟树高过窗台了吗？\n\n写信这天，它还需要我替它撑一根竹竿。',
      'Before you read on, look outside. Has the camphor reached the sill?\n\nToday it still needs a bamboo stake.',
    ],
  },
  {
    date: '2026-07-01',
    slug: 'discipline',
    state: 'trash',
    title: ['如何成为一个自律的人', 'How to Become Disciplined'],
    body: ['一、从明天开始。', '1. Start tomorrow.'],
  },
]

const albums = [
  [
    'Pink Moon',
    'Nick Drake',
    '天还没有完全黑下来的时候听。',
    'For the hour before it gets properly dark.',
  ],
  [
    'Carrie & Lowell',
    'Sufjan Stevens',
    '有些告别要等很多年以后才能开始。',
    'Some goodbyes take years to begin.',
  ],
  [
    'For Emma, Forever Ago',
    'Bon Iver',
    '一间木屋能容纳多少个冬天？',
    'How many winters fit inside a cabin?',
  ],
  [
    'Ágætis byrjun',
    'Sigur Rós',
    '听不懂歌词，反而记住了更多。',
    'I understood fewer words and remembered more.',
  ],
  [
    'Promises',
    'Floating Points & Pharoah Sanders',
    '一小段旋律，足够度过整个下午。',
    'One small phrase for a whole afternoon.',
  ],
  [
    'The Earth Is Not a Cold Dead Place',
    'Explosions in the Sky',
    '我喜欢它把想说的话全写在名字里。',
    'I love that the title says it all.',
  ],
  [
    'Five Leaves Left',
    'Nick Drake',
    '隔着江面听见一把吉他。',
    'A guitar from the far bank.',
  ],
  [
    '橄榄树',
    '齐豫',
    '磁带的第七首歌从这里来。',
    'Track seven on our old tape came from here.',
  ],
  [
    'Music for Airports',
    'Brian Eno',
    '末班车上，空座很多。',
    'Empty seats on the last train.',
  ],
  [
    'Blue',
    'Joni Mitchell',
    '搬家的纸箱里最后装进去的一张。',
    'The last record to go into the moving box.',
  ],
  [
    'Green',
    'Hiroshi Yoshimura',
    '把窗户打开，树叶也在演奏。',
    'Open the window and the leaves join in.',
  ],
  [
    'Apollo',
    'Brian Eno, Daniel Lanois & Roger Eno',
    '关灯以后，天花板远了一点。',
    'Lights out. The ceiling moves a little further away.',
  ],
]
const projects = [
  [
    'Dusk',
    '计算今天还剩多少分钟的日光。',
    'Minutes of daylight left today.',
    '/posts/dusk',
  ],
  [
    'Marginalia',
    '把散落在电子书里的批注整理成 Markdown。',
    'Collect ebook annotations in Markdown.',
    '/books',
  ],
  [
    'Refrain',
    '从三只口袋里摸出一首诗。',
    'Draw a poem from three pockets.',
    '/posts/refrain',
  ],
  [
    'Field Notes',
    '观鸟记录，连同一无所获的下午。',
    'A bird log, including the empty afternoons.',
    '/posts/egret',
  ],
  [
    'Dead Links',
    '沿着旧书签，看看还有哪些窗户亮着。',
    'Follow old bookmarks to windows still lit.',
    '/posts/links',
  ],
]

export function showcaseItems(
  pictures: Record<string, string>,
  origin: string,
  base: Locale
) {
  const items: Showcase[] = []
  for (const locale of ['zh-CN', 'en'] as const) {
    const en = locale === 'en'
    function add(
      kind: Showcase['kind'],
      position: number,
      title: string,
      description: string,
      image_id: string | null = null,
      path?: string
    ) {
      items.push({
        id: crypto.randomUUID(),
        kind,
        locale,
        title,
        description,
        image_id,
        links: path
          ? [
              {
                name: en ? 'Read entry' : '阅读手记',
                url: origin + prefix(locale, base) + path,
              },
            ]
          : [],
        position,
        visible: 1,
      })
    }
    albums.forEach(([title, artist, zh, english], i) =>
      add(
        'albums',
        i,
        title,
        artist + '\n' + (en ? english : zh),
        pictures['sleeve-' + i + '.webp']
      )
    )
    projects.forEach(([title, zh, english, path], i) =>
      add('projects', i, title, en ? english : zh, null, path)
    )
    add(
      'profile',
      0,
      en ? 'Lin Du' : '林渡',
      en
        ? 'I live beside a river that runs east.\n\nBy day, I write things machines can understand. By night, I write things I hope people can.\n\nHere are some poems, records, programs, and a few afternoons when the birds never came.'
        : '我住在一条向东流的河边。\n\n白天写一些机器能够理解的东西，晚上写一些希望人能理解的东西。\n\n这里存放诗歌、唱片、程序，以及几次没有等到鸟的下午。'
    )
  }
  return items
}
