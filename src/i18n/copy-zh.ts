// 中文版网页上的所有中文句子都在这一个文件里，按页面从上到下排。
//
// 怎么改：
// - 只改反引号 ` ` 中间的字；反引号、逗号和左边的英文名字不要动。
// - 保存后刷新 http://localhost:4322/zh/ 就能看到效果。
// - 想加链接，写成 <a href="/zh/work/">Work</a> 这样。
// - 列表（[ ] 包起来的）可以增删行，一行一句，每行末尾留一个逗号。
// - 标题、等宽小字、导航、按钮这些英文不在这里，中文版沿用英文版。

export const zh = {
  // ── 首页 /zh/ ─────────────────────────────

  // 首屏：大字 Life, Tech & History. 下面那一句
  intro: `我是 Haoo，历史学系在读，正在尝试用科技改变生活。`,

  // On the bench. 右边那段说明
  bench: `这些小工具都是为了解决我自己碰到的问题做的。`,

  // Written down. 文章列表最后那行灰字
  writingLater: `写生活，数码，历史研究`,

  // One person, three frames. 下面三句，依次配三张照片：Life、Tech、History
  frames: [
    `希望让自己的生活一点点变好。`,
    `认识我的人常以为我是学理工科的，我很享受折腾数码产品和软件的过程。`,
    `暨南大学历史学系在读。希望用历史的眼光和人的视角看待问题和生活。`,
  ],

  // Lately：近况，最近在做什么，一行一条
  lately: [
    `在玩 AI，Vibe Coding 是人文社科学生的创造方式。`,
    `折腾软件，也折腾一些小硬件。`,
    `在读历史研究相关的书籍。`,
    `也喜欢打打游戏。`,
  ],
  // 鼠标停在 Lately 最后一条上时，右边浮出来的小字
  latelyEgg: `可能最值得一说的是《武士零》速通全关卡排进过国内前三吧。`,

  // Say hello. 上方黄昏照片里，阅读器待机屏上的那句
  standby: `这会儿多半在桌前捣鼓点什么。`,

  // ── 作品页 /zh/work/ ───────────────────────

  // On the bench. 下面那句
  workIntro: `这些小工具都是为了解决我自己碰到的问题做的，每格放一个。`,

  projects: {
    // Dayline 这几句是从你小黑盒那篇帖子和插件简介里摘的，只删了加粗、接了一下句子；
    // builtWith 是 Agent 补的。都请按你的意思改。
    'dayline': {
      line: `集日历、时间线、心情、回顾、天气和照片于一体的可视化日记工具。`,
      why: `上了大学开始用 Day One，结果 5 个月就弃坑了。问题出在：我的日记存在它的服务器上，AI 读不到。搬进 Obsidian 之后才发现，用它写日记是真的「毛坯房」：没有图片日历，没有去年今日，没有时间轴。`,
      does: [
        `图片日历视图：一个月铺满我的照片。空着的一天会逼死强迫症，所以你会想把它补上。`,
        `时间轴：日记不再是冷冰冰的日期文件。`,
        `心情记录：用颜色标记每天的状态，日历上同步显示。`,
        `天气 + 照片 EXIF：当天的天气有多离谱，以及这张照片是几点拍的、用什么设备、参数怎样。`,
      ],
      builtWith: `TypeScript，桌面端和手机端都能用。`,
      status: `已上架 Obsidian 官方社区市场，搜 Dayline Journal 就能找到。`,
    },
    'md2docx': {
      line: `把用 Markdown 写的历史论文转成可以直接投稿的 Word 文件，脚注和引文都会放在该放的位置。`,
      why: `我第一次让 Agent 按史学期刊的格式排自己的论文，花了大约两个半小时，在 Word 的 XML 里走错了十二次。`,
      does: [
        `按《历史研究》的体例生成 .docx，标题、摘要、正文和字体都按期刊的要求设置。`,
        `脚注用 ①② 编号，每一页重新计数，并统一引文格式。`,
        `本地开着 Zotero 时，会从文献库里补上缺的页码，补不上的会列出来。`,
      ],
      builtWith: `Python 3.10+，只用标准库。`,
      status: `可以用，我自己的论文就是用它排的。`,
    },
    'agent-recap': {
      line: `让每个 AI Agent 都用同一种方式收尾，说清这一轮做了什么、下一步做什么。`,
      why: `我在一台电脑上同时用好几个写代码的 Agent，它们结束长回复的方式各不相同。一场长会话下来，我常常说不清刚才发生了什么、接下来该做什么。`,
      does: [
        `给每个 Agent 加上同样的两行收尾：一行总结这一轮，一行写下一步。`,
        `找出电脑上装了哪些 Agent，把规则写进它们各自会读的文件，从 CLAUDE.md 到 Cursor rules 都有。`,
        `再运行一次会在原处更新；用一条命令就能把它从所有地方删掉。`,
      ],
      builtWith: `JavaScript（Node），没有依赖。`,
      status: `可以用，已经支持 30 多种 Agent。`,
    },
  },

  // 最后那个空格子 Next, when I need it. 下面那句
  workLater: `以后做的新工具会放在这里。我其他的仓库可以去 <a href="https://github.com/Haoo-7" rel="me noopener" lang="en">GitHub</a> 上看。`,

  // ── 文章列表页 /zh/writing/ ──────────────────

  // Written down. 下面那句
  writingIntro: `主要写数码，历史研究，还有自己的生活。`,

  // ── 关于页 /zh/about/ ───────────────────────

  // One person, three frames. 下面那句
  aboutIntro: `我是 Haoo，暨南大学历史学系就读。喜欢捣鼓 AI，历史，和未来。`,

  // 三章正文，每章可以有几段，一段一行
  aboutChapters: [
    // 01 Life（标题 Getting a little better, on purpose.）
    [
      `专注个人成长，让自己一点一点变好。`,
      `喜欢玩像素风格的游戏，尽管越来越不贪玩了。`,
    ],
    // 02 Tech（标题 I’d rather build the tool than wait for it.）
    [
      `认识我的人常以为我是学理工科的。我玩 AI，主要是为了我的生活服务，也在进行一些商业化的尝试。`,
      `我做的小工具放在 <a href="/zh/work/" lang="en">Work</a> 页，评测和教程放在 <a href="/zh/writing/" lang="en">Writing</a> 页。`,
    ],
    // 03 History（标题 The big picture, and the people in it.）
    [
      `我在广州的暨南大学读历史。感受人文学科的魅力。`,
    ],
  ],

  // ── 赞助页 /zh/sponsor/ ─────────────────────

  // 赞助页：Agent 先起的草稿，请按你的意思改。
  sponsor: {
    lede: `这个站没有广告，没有付费墙，也不追踪你。如果它帮到了你，可以留一点<span class="keep">打赏</span>，多少都随你。`,
    source: `Haoo. “Everything here has a source.” <span class="keep">广州</span>，2026。`,
    alt: `不想打赏？告诉我什么帮到了你 →`,
    scan: `在电脑上？打开手机微信扫一下。`,
    scanPhone: `在手机上？长按二维码，在微信里识别或保存后再扫。`,
    thanks: `谢谢读到这里的你。`,
  },

  // ── 文章页文末（黑猫和留言）──
  //
  // 每句上面是位置和英文原句。留空 `` 时网页显示英文；{count}、{email} 原样保留，会换成人数和邮箱。
  // 爪印、昵称、按钮这些等宽小字中英两版都用英文，不在这里。

  notes: {
    // 爪印按钮，读屏念的（还没按）：「Leave a paw print: I finished this」
    pawLeave: ``,
    // 爪印按钮，读屏念的（已经按过）：「Your paw print is on the line. Press again to take it back.」
    pawRemove: ``,
    // 猫旁边的一句，还没按爪印时：「Finished reading?」
    finishedReading: ``,
    // 猫旁边的一句，按了爪印以后：「Thanks for reading.」
    thanksReading: ``,
    // 人数那行，还没有人按：「No paws yet. Tap the empty one.」
    noPaws: ``,
    // 人数那行，你是第一个：「Yours is the first paw on the line.」
    firstPaw: ``,
    // 人数那行，只有一个人：「{count} paw on the line. Tap the empty one.」
    onePaw: ``,
    // 人数那行，包括你在内：「{count} paws on the line, yours included.」
    pawsIncludingYours: ``,
    // 人数那行，好几个人、你还没按：「{count} paws on the line. Tap the empty one.」
    pawsOnLine: ``,
    // 撤回爪印时，等服务器回话：「Taking it back…」
    pawTakingBack: ``,
    // 按下爪印后，等服务器回话：「Saving your paw print…」
    pawSaving: ``,
    // 爪印没存上，人数下面：「Couldn’t save your paw print. Try again.」
    pawSaveFailed: ``,
    // 爪印没存上而人已经滚走，屏幕底部的提示：「Your paw print didn’t save.」
    pawNotSaved: ``,
    // 邮箱输入框下面的小字：「Only to send a one-time code. Never shown.」
    emailPrivacy: ``,
    // 还没有留言：「No notes yet.」
    notesEmpty: ``,
    // 留言加载失败：「Couldn’t load notes.」
    notesLoadFailed: ``,
    // 留言加载中：「Loading notes…」
    notesLoading: ``,
    // 「Earlier notes」加载失败，按钮上：「Couldn’t load. Try again.」
    earlierLoadFailed: ``,
    // 连不上服务器：「Couldn’t reach the server. Try again.」
    network: ``,
    // 操作太频繁：「Too many tries. Wait a while, then try again.」
    rateLimited: ``,
    // 邮箱验证码不对：「That code doesn’t match. Check the email and try again.」
    codeInvalid: ``,
    // 邮箱验证暂时不可用：「Email codes aren’t available right now. Try again later.」
    emailUnavailable: ``,
    // 公众号验证暂时不可用：「WeChat verification isn’t available right now. Try again later.」
    wechatUnavailable: ``,
    // 还没做完人机验证：「Finish the check above first.」
    turnstileRequired: ``,
    // 人机验证没通过：「The check didn’t pass. Try it again.」
    turnstileFailed: ``,
    // 验证过期了，要重新验证：「Your verification expired. Verify again to post.」
    verificationRequired: ``,
    // 其他出错：「Something went wrong. Try again.」
    unknownError: ``,
    // 昵称长度不对：「Use 2 to 20 characters.」
    nameLength: ``,
    // 留言太短：「Write at least 2 characters.」
    contentShort: ``,
    // 留言太长：「Use no more than 800 characters.」
    contentLong: ``,
    // 没填邮箱：「Enter an email so we can send a code.」
    emailRequired: ``,
    // 邮箱格式不对：「That email doesn’t look right.」
    emailInvalid: ``,
    // 没填 6 位验证码：「Enter the 6-digit code.」
    codeRequired: ``,
    // 邮箱验证码不对（提示看最新一封）：「That code doesn’t match. Check the latest email.」
    latestCodeInvalid: ``,
    // 验证码已发到哪个邮箱：「Sent to {email}」
    codeSent: ``,
    // 重发后的验证码发到哪个邮箱：「New code sent to {email}」
    codeResent: ``,
    // 「Email / WeChat」切换，读屏念的：「Choose a verification method」
    verificationMethods: ``,
    // 正在查有哪些验证方式：「Checking available verification methods…」
    methodsLoading: ``,
    // 两种验证都不可用，评论暂时关闭：「Comments are temporarily closed.」
    commentsClosed: ``,
    // 已经验证过，可以直接发：「You’re verified and ready to post.」
    verificationReady: ``,
    // 公众号面板：怎么验证：「Follow the WeChat official account and send it these 6 digits.」
    wechatInstructions: ``,
    // 公众号面板：手机上怎么扫码：「In WeChat, press and hold the QR code, or save it and scan it from your album.」
    wechatMobile: ``,
    // 公众号面板：6 位码，读屏念的：「6-digit WeChat verification code」
    wechatCodeLabel: ``,
    // 公众号面板：正在拿码：「Getting a verification code…」
    wechatStarting: ``,
    // 公众号面板：等你把码发过去：「Waiting for your message to the WeChat official account…」
    wechatWaiting: ``,
    // 公众号面板：码过期了：「This code has expired. Get a new code to continue.」
    wechatExpired: ``,
    // 公众号面板：按了发布、还没验证：「Send the code to the WeChat official account. Your note will post automatically once it is received.」
    wechatQueued: ``,
    // 公众号面板：复制成功：「Code copied.」
    wechatCopied: ``,
    // 公众号面板：复制失败：「Couldn’t copy. Select the 6-digit code above.」
    wechatCopyFailed: ``,
  },

  // ── 搜索结果和分享卡片里的一句话简介（网页上看不到）───

  meta: {
    home: `Haoo 的个人网站。我在读历史，也喜欢动手做东西，这里放我做的小工具、随笔、数码评测和一些历史研究。`,
    work: `Haoo 做的小工具，每个都写了起因、能做什么和源码地址。`,
    writing: `Haoo 写的随笔、数码评测和历史研究。`,
    about: `Haoo，暨南大学历史学系在读。关于我，以及怎么联系我。`,
    sponsor: `支持 Haoo 的博客：没有广告，没有付费墙，也不追踪你。可以用微信赞赏码打赏，或者写信告诉我什么帮到了你。`,
  },
};
