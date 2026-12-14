import { rain, heron, poem, machine } from './essays'

export type Pair = [string, string]
export type Story = {
  slug: string
  date: string
  title: Pair
  body: Pair
  summary?: Pair
  tags?: Pair
  series?: [string, string, number]
  alias?: string
  history?: { title: Pair; body: Pair }[]
  addendum?: Pair
  comment?: Pair
  kind?: 'page' | 'note'
  state?: 'draft' | 'private' | 'password' | 'scheduled' | 'unlisted' | 'trash'
}

export const stories: Story[] = [
  heron,
  {
    date: '2026-11-21',
    slug: 'chair',
    alias: 'digitising-tapes',
    title: ['不要剪掉那把椅子的声音', 'Leave the Chair In'],
    tags: ['音乐,故乡,随笔', 'Music,Home,Essays'],
    series: ['消失事物的小史', 'Little Histories of Disappearing Things', 4],
    history: [
      {
        title: ['磁带数字化笔记', 'Digitising Tapes'],
        body: [
          '左声道断断续续。把插头往外拔出一毫米，刚好。',
          'The left channel cuts out. Pull the plug out one millimetre. There.',
        ],
      },
      {
        title: ['第六首歌之后', 'After Track Six'],
        body: [
          '第六首歌之后多了七秒。剪掉前我又听了一遍，有人叫我的名字。',
          'Seven extra seconds after track six. One last listen before cutting. Somebody calls my name.',
        ],
      },
    ],
    comment: [
      '我家那卷里有一声高压锅的汽笛。每次听到都觉得该去关火了。',
      'There’s a pressure cooker whistle on ours. I still get up to turn off the stove.',
    ],
    body: [
      `我把家里最后一盒磁带转成了数字文件，花了两个晚上消除底噪、修复断裂的声音、剪掉歌曲之间过长的空白。

我把修好的录音放给母亲听。

她听了一会儿，问我，椅子呢？

![斜阳下，一盒贴着橘色标签的磁带](art/tape.webp)

## 七秒钟

那台录音机有个毛病。从收音机录歌的时候，面板上的小话筒有时也跟着开。小时候为了录好一首歌，我得让全家人闭嘴四分钟。这件事很难，尤其是开饭前后。

我从废纸篓里把原文件拖了回来。

| 时间 | 声音 | 处理 |
| --- | --- | --- |
| 00:00 | 按键落下 | 保留 |
| 21:16 | 木椅划过地面 | ~~删除~~ 保留 |
| 21:19 | 有人喊我的名字 | 保留 |
| 21:23 | 下一首歌开始 | 保留 |

母亲说，旧房子的地是水泥抹的，四条椅腿里有一条短，起身的时候，先吱一声，再嗒一下。你爸给它垫过一块从自行车内胎上剪下来的皮子，没几天就掉了。

## 再来一遍

她让我把进度条往前挪一点。我问她要不要把这几秒单独存成一个文件，往后就不用找了。

「连前面那首歌一起。听到快唱完了，就知道他要起来了。」

我把鼠标交给她。她学会了往回拖，每次都多拖一点。到后来我们坐在桌前，安安静静地听完了整整一首歌。

父亲又从椅子上站了起来。`,
      `It took me two evenings to digitise our last cassette, mend the dropouts, lift the hiss and trim the long silences between songs.

I played the clean recording for Mum.

She listened for a while. “Where’s the chair?”

![A cassette with an orange label in afternoon light](art/tape.webp)

## Seven seconds

Our deck had a fault. When you taped a song off the radio, sometimes the little microphone on the front came on too. I had to keep a family quiet for four minutes at a time. Tricky around dinner.

I dragged the original file out of the bin.

| Time | Sound | Decision |
| --- | --- | --- |
| 00:00 | Record key clicks | Keep |
| 21:16 | Wood across concrete | ~~Cut~~ Keep |
| 21:19 | Somebody calls my name | Keep |
| 21:23 | Next song begins | Keep |

One leg was short, Mum said. On the cement floor of our old place, the chair made two sounds as you got up. A squeal and then a little knock. Dad once cut a shim from a bicycle tube. It lasted a few days.

## Once more

She asked me to wind it back a little. Would she like those seven seconds saved separately? It would save her hunting for them.

“Leave the song in. When they get to the last bit, you know he’s about to get up.”

I gave her the mouse. She learned to drag the little dot back, a little further every time. Eventually we sat together at the desk through an entire song.

My father got up from his chair again.`,
    ],
  },
  {
    date: '2026-10-16',
    slug: 'yesterday',
    title: [
      '我们究竟要等多久，才能看见昨天',
      'How Long Until We Can See Yesterday?',
    ],
    tags: ['天文,时间', 'Astronomy,Time'],
    body: [
      `如果在距离地球一光年的地方架起一面足够大的镜子，我们什么时候能看见自己？

## 往返票

我在餐巾纸上画了一条直线，左边是家，右边是镜子。侄女拿过笔，在下面又画了一条。她说，你还没画回来呢。

单程时间是 $t=d/c$。镜子相对我们静止，光走一个来回。

$$
t_{\\text{往返}}=\\frac{2d}{c}
$$

| 镜子的距离 | 等待时间 |
| --- | ---: |
| 1 光秒 | 2 秒 |
| 1 光天 | 2 天 |
| 1 光年 | 2 年 |

::: tip
暂且撇开衍射、镜面尺寸和分辨率。今晚允许我们拥有一面造不出来的镜子。
:::

## 半个光天

她说要看昨天下午那颗滚到柜子底下就没再出来的玻璃球。我们算了算，把镜子放在半个光天外面，正合适。可惜昨天还没装。

真有这样一面早已装好的镜子，我想看看小时候，每天放学回家之前的那十分钟，我的母亲在做什么。`,
      `Suppose we put a very large mirror one light-year from Earth. When would we see ourselves?

## A return ticket

I drew a line on a napkin. Home on the left, the mirror on the right. My niece took my pen and drew a second line beneath it. “You forgot to come back.”

One way takes $t=d/c$. With the mirror at rest relative to us, the round trip takes

$$
t_{\\mathrm{round}}=\\frac{2d}{c}
$$

| Distance to mirror | Wait |
| --- | ---: |
| 1 light-second | 2 seconds |
| 1 light-day | 2 days |
| 1 light-year | 2 years |

::: tip
Set diffraction, mirror size and resolution aside. Tonight we can have a mirror nobody could build.
:::

## Half a light-day

She wanted to follow the marble that rolled under the cupboard yesterday afternoon and never came out. Half a light-day would do nicely, we worked out. A pity we hadn’t put it up yesterday.

Given a mirror that had been there long enough, I’d like to see what my mother used to do in the ten minutes before I got home from school.`,
    ],
  },
  poem,
  machine,
  {
    date: '2026-08-02',
    slug: 'fan',
    title: ['夏天结束于最后一台电风扇', 'The Last Fan of Summer'],
    tags: ['日常,随笔', 'Days,Essays'],
    body: [
      `今年夏天，修理铺门口排着七台电风扇，像一排等着理发的脑袋。

师傅用粉笔在底座上写姓。王、徐、马。轮到我，他说，林，双木林，这台脖子坏了。

取的时候只剩我那台。它低着头，脚边一小堆刨花在转。师傅正在给一把椅子接腿，说天凉了，往后该忙木工了。

我抱着它回去。路上风很大，叶片在怀里一路空转。`,
      `Seven fans queued outside the repair shop this summer, a row of heads waiting for haircuts.

The man chalked surnames on their bases. Wang, Xu, Ma. Then mine. “Lin. Two trees. Broken neck.”

Only mine was left when I went back. It bowed over a little whirlpool of wood shavings. The man was fitting a leg to a chair. The weather had turned, he said. Time for carpentry.

I carried it home against a wind strong enough to spin its blades all the way.`,
    ],
  },
  {
    date: '2026-06-14',
    slug: 'phone',
    title: ['给一座已经拆掉的电话亭', 'To a Telephone Booth, Since Removed'],
    tags: ['故乡,书信', 'Home,Letters'],
    series: ['消失事物的小史', 'Little Histories of Disappearing Things', 3],
    body: [
      `很久以后，我还记得你的号码。我们家的倒忘了。

那时候住校，每周三晚自习前，我去街角给家里拨一下，响两声挂断。父亲再从厂里打回来。等电话的时候，我用手指抠玻璃上那张开锁广告。一个学期抠掉了半个开字。

> 要是没人接呢？
>
> 再打。小渡肯定在那儿。

这是多年以后，母亲告诉我的。他每回都是这么说。

你原来站的地方开了一家配钥匙的店。我进去配了把钥匙，师傅问要不要留个电话。我报了你的。`,
      `I still know your number. I’ve forgotten ours.

At boarding school, before study hall on Wednesdays, I’d call home from the corner and hang up after two rings. Dad would call back from the factory. While I waited I picked at a locksmith’s sticker on your glass. In a term I got through half a letter.

> What if nobody answers?
>
> Try again. He’ll be there.

Mum told me years later. He said it every time.

There’s a key cutter where you stood. I went in for a spare. When the man asked for a contact number, I gave him yours.`,
    ],
  },
  rain,
  {
    date: '2026-03-12',
    slug: 'return',
    title: ['春天的第一封退信', 'The First Letter Back This Spring'],
    tags: ['书信,诗歌', 'Letters,Poetry'],
    body: [
      `邮差把春天送回来了。\\
信封上盖着四个蓝字，\\
查无此人。

我拿到阳台上拆。\\
一粒草籽掉进花盆，\\
信纸上留着一粒草籽的凹痕。

到五月，\\
我们再核对一次地址。`,
      `The postman brought spring back.\\
Four blue words across the flap.\\
No such person here.

I opened it outside.\\
A seed fell into a pot,\\
leaving a seed-shaped dent in the letter.

Come May,\\
we’ll check the address again.`,
    ],
  },
  {
    date: '2025-12-31',
    slug: 'sides',
    title: ['在一张唱片的两面之间', 'Between Sides'],
    tags: ['音乐,时间', 'Music,Time'],
    body: [
      `今年最后一次听唱片，特意在翻面时停了一会儿。

A 面放完，水开了。洗杯子的时候，我从厨房听见唱针在最里头的沟里绕圈，隔一会儿噗一声，像一只很小的船靠岸又被推开。

我趁这工夫给远在南方的朋友打电话。我们约好各自挑一张[唱片](/~albums)，明年交换。后来他妻子接过电话，后来他女儿要给我背诗。

等我回来翻面，已经是明年了。`,
      `For the last record of the year I took my time turning it over.

The kettle boiled at the end of side A. Washing cups, I could hear the needle in the runout groove. A soft bump at every turn, a very small boat nudging the quay and drifting off again.

I called a friend down south. We agreed to pick a [record](/~albums) each and swap next year. Then his wife came on. Then his daughter had a poem to recite.

By the time I turned the record over it was next year.`,
    ],
  },
  {
    date: '2025-11-09',
    slug: 'dusk',
    title: ['一个人可以拥有多少个黄昏', 'How Many Dusks Can You Have?'],
    tags: ['时间,日常', 'Time,Days'],
    body: [
      `楼下裁缝店的老板娘一天有两个黄昏。

五点，她关了店，骑车过桥。桥这头楼密，太阳早早地落进一排厨房。桥那头是菜地，过了桥，太阳又出来了。她把车靠在河堤上，等它落第二次。

![暮色里的沙洲和芦苇](art/dusk.webp)

我跟她走过一回。那天有云，两个都没赶上。她倒很高兴，说今天多了二十分钟，正好买条鱼。`,
      `The tailor downstairs gets two sunsets a day.

At five she shuts up shop and cycles across the bridge. On our side the towers are packed tight. The sun goes down early into a row of kitchens. On the far side there are vegetable plots and the sun comes up again. She props her bike against the embankment to watch it set a second time.

![Reeds and a sandbar at dusk](art/dusk.webp)

I went with her once. Clouds spoiled both sunsets. She was delighted. Twenty minutes to spare, just enough time to buy a fish.`,
    ],
  },
  {
    date: '2025-09-18',
    slug: 'ladder',
    title: [
      '维特根斯坦的梯子与我的旧书架',
      'Wittgenstein’s Ladder and My Old Bookshelf',
    ],
    tags: ['阅读,日常', 'Reading,Days'],
    body: [
      `《逻辑哲学论》读到 6.54，我合上书，去阳台拿梯子。

旧书架顶层搁着一排我以为自己已经读懂的书。搬家前打算把它们送人。站在梯子上随手抽出一本，里面夹着一张借书条，上面写着我的名字，归还日期在十一年前。

决定先去还书。

下午图书馆的姑娘在电脑里查了半天，说这本书早就报失了。我问现在怎么办。她递给我一张表。

我认认真真填完了人生第一份失而复得的申请。`,
      `At proposition 6.54 of the Tractatus I closed the book and fetched the ladder from the balcony.

On the top shelf I kept books I thought I’d understood. I meant to give them away before the move. I opened one at random and a slip fell out. My name, a library stamp, a date eleven years past.

First, a trip to the library.

The librarian searched her screen for a long time. The book had been written off as lost. What now? She handed me a form.

For the first time in my life, in my neatest hand, I applied to have something found.`,
    ],
  },
  {
    date: '2025-07-06',
    slug: 'river',
    title: ['一条河流的递归定义', 'A Recursive Definition of a River'],
    tags: ['程序设计,自然', 'Programming,Nature'],
    series: ['河流手记', 'River Notes', 3],
    body: [
      `一条河由许多流入它的河组成。沿着其中任何一条向上游走，你还会遇见更多的河。

直到有一天，你站在一块潮湿的石头面前。

## 上游

~~~mermaid
flowchart TD
  A[山顶的积雪] --> C[北溪]
  B[林间的泉眼] --> C
  D[一场春雨] --> E[南溪]
  C --> F[白鹭河]
  E --> F
  F --> G[大海]
~~~

## 数一数源头

我把没有支流的地方记作一个源头，沿途把数目相加。纸上这条河有三个。

~~~typescript
type River = River[]
function springs(stream: River): number {
  if (!stream.length) return 1
  return stream.reduce((n, branch) => n + springs(branch), 0)
}
~~~

傍晚下了雨。从石头旁边冒出第四条小溪。为了等我得出一个准确的数目，它至少得流到明天早上。`,
      `A river consists of the rivers that flow into it. Walk up any one of them and you will meet more rivers.

Until one day you stand before a wet stone.

## Upstream

~~~mermaid
flowchart TD
  A[Snow] --> C[North Creek]
  B[Spring] --> C
  D[April rain] --> E[South Creek]
  C --> F[Egret River]
  E --> F
  F --> G[Sea]
~~~

## Counting sources

Call each place without a tributary a source. Add them up as you go. On paper our river has three.

~~~typescript
type River = River[]
function springs(stream: River): number {
  if (!stream.length) return 1
  return stream.reduce((n, branch) => n + springs(branch), 0)
}
~~~

It rained at dusk. A fourth stream came out from beside the stone. For an accurate count I shall need it to keep running at least until morning.`,
    ],
  },
  {
    date: '2025-05-20',
    slug: 'links',
    title: ['那些还亮着灯的个人网站', 'Windows Still Lit on the Web'],
    tags: ['网络,随笔', 'Web,Essays'],
    series: ['消失事物的小史', 'Little Histories of Disappearing Things', 2],
    body: [
      `整理书签，打开一个十几年没去过的网站。站长养龟，首页一张低清照片，底下用红字写着「最近更新」。

最近是昨天下午。

我从头看起。一开始乌龟比瓶盖大一点，住在脸盆里。后来换了玻璃缸，再后来搬到院子。照片右下角偶尔有一只手，先是戴电子表，后来戴婚戒，最近一张，手背上贴着小小一块膏药。

睡前把这个网址从「失效待查」移到「邻居」。这个文件夹里目前只有他们两个。`,
      `Sorting bookmarks, I opened a site I hadn’t visited in over a decade. A man kept a tortoise. A small grainy photograph and, in red, “Last updated.”

Yesterday afternoon.

I began at the beginning. Barely bigger than a bottle cap, the tortoise lived in a washbasin, then a tank, then a yard. Sometimes a hand entered at bottom right. A digital watch at first, then a wedding ring. In the latest picture a little square of sticking plaster.

Before bed I moved the bookmark from “Check for broken links” to “Neighbours.” So far the two of them have the folder to themselves.`,
    ],
  },
  {
    date: '2025-02-14',
    slug: 'moon',
    title: ['关于月亮的三个错误', 'Three Mistakes About the Moon'],
    tags: ['天文,诗歌', 'Astronomy,Poetry'],
    series: ['诗与机器', 'Poetry and Machines', 1],
    body: [
      `1. 小时候我以为月亮跟着我们的车走。后来我换乘火车，它也换了。
2. 我以为满月只占一个晚上。外婆说十五十六都算，她那两夜都不用摸黑去关鸡舍。
3. 我曾在一首诗里把月亮比作一枚硬币。编辑在旁边批了两个字，面值？

今天去邮局补了一块二的邮资。回家路上抬头，我终于有了答案。`,
      `1. As a child I thought the moon followed our car. Then I changed to a train. So did the moon.
2. I gave the full moon one night. Grandma counted two. She could shut the hens in by its light on either night.
3. In a poem I compared the moon to a coin. The editor pencilled in the margin, “What denomination?”

Today I paid a little extra postage on a letter. Looking up on the way home I finally knew the amount.`,
    ],
  },
  {
    date: '2024-12-02',
    slug: 'home',
    title: ['我把故乡存进了一个文本文件', 'I Saved My Hometown as Plain Text'],
    tags: ['故乡,程序设计', 'Home,Programming'],
    series: ['消失事物的小史', 'Little Histories of Disappearing Things', 1],
    body: [
      `搬家那天，卡车司机递给我一截铅笔，让我清点最后一个纸箱。

~~~text
一盏台灯
十一册旧杂志
三张已经停用的电话卡
一盒不知道还能不能播放的磁带
~~~

我把这张纸录进电脑，文件取名为 \`故乡.txt\`。光标在最后一行闪了很久。我还想记下楼道里炒辣椒的气味，窗框上几道量身高的铅笔印，还有车开动时母亲对司机说的那句，师傅，前面那个坑，慢一点。

司机在楼下按喇叭。我按了保存。`,
      `On moving day the driver handed me a stub of pencil and asked for an inventory of the last box.

~~~text
one desk lamp
eleven old magazines
three expired phone cards
one cassette, possibly still playable
~~~

I typed the list into \`home.txt\`. The cursor blinked for a long time. I wanted the smell of frying chillies on the stairs, the pencil marks measuring us up the window frame, what Mum said to the driver as we pulled away. Easy over that pothole up ahead, please.

Downstairs the driver sounded his horn. I pressed Save.`,
    ],
  },
  {
    date: '2024-10-11',
    slug: 'migration',
    title: ['候鸟为什么知道回家的路', 'How Do Birds Find Their Way Home?'],
    tags: ['自然,故乡', 'Nature,Home'],
    series: ['河流手记', 'River Notes', 2],
    body: [
      `小侄女问我，候鸟为什么知道回家的路。我在纸上画了太阳、星星和一个指北针。

她把纸转了半圈，又问，那它们哪一次算回家？

我说不知道。

周日送她回去，在车站她向我挥手，一直挥到车子拐弯。到家以后收到她妈妈的短信，说孩子在车上睡了一觉，醒来第一句话是，舅舅到家了吗？`,
      `My niece asked how birds find their way home. I drew the sun, the stars and a compass.

She rotated the paper half a turn. “But which trip is going home?”

I didn’t know.

On Sunday she waved from the bus until it turned the corner. Back in my flat I got a message from her mother. She’d slept for most of the ride. The first thing she asked on waking was, “Is Uncle home yet?”`,
    ],
  },
  {
    date: '2024-09-01',
    slug: 'first',
    title: ['第一次在这里写东西', 'Writing Here for the First Time'],
    tags: ['日常,自然', 'Days,Nature'],
    series: ['河流手记', 'River Notes', 1],
    body: [
      `搭这个网站花了三个晚上。

第一个晚上挑字体，第二个晚上改颜色，第三个晚上把颜色改回去。

现在终于可以写东西了。

坐在电脑前想了很久，发现今天最值得记录的事情，是下午五点多的时候，窗外飞过去一只白鹭。

就从这里开始吧。`,
      `This website took three evenings.

I spent the first choosing a typeface, the second changing the colours and the third changing them back.

At last I can write.

I’ve been sitting at the computer for quite some time. The one thing worth recording today is that a little after five, a white egret flew past my window.

Let’s start there.`,
    ],
  },
]
