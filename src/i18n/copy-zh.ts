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
    'epub-fixup': {
      line: `把中文学术和社科 EPUB 里的烂脚注、塌目录修好，变成主流阅读器都能认的标准电子书。`,
      why: `中文学术和社科类电子书（尤其是二次转换或早期排版的 EPUB）毛病特别集中：脚注丢失或重复、注号跟正文脱节、多级目录塌陷，里面还常带着数字开头的非法 ID 和路径字符混淆。`,
      does: [
        `不覆盖原书，另存成符合 EPUB 3.0 规范、EPUBCheck 零错误的标准电子书，同时保留 EPUB 2 的 toc.ncx 向后兼容。`,
        `收尾时逐条校验映射关系，确保正文引注、注释容器、显示标签和回链一一对应。`,
        `通用适配主流 EPUB 阅读器，也可以按需叠加 KOReader 页底脚注和微信读书个人上传弹窗优化。`,
      ],
      builtWith: `Python 3.9+ 和 Agent Skill，校验与打包只用标准库，可选批处理流水线。`,
      status: `已开源，附带合成测试夹具。`,
    },
    'bd2-voice-restore': {
      line: `把旧声优的日语角色配音接回《棕色尘埃2》独立 PC 端，画面和演出照旧，不改游戏原文件。`,
      why: `《棕色尘埃2》3.5 周年独立 PC 端把 88 个日语角色语音包里的 80 个换成了 1.4 KB 的空壳。想听回旧声优配音，又想完整保留独立 PC 端原本的画面和演出。`,
      does: [
        `不搬运旧客户端音频，也不重打包或覆盖任何游戏文件，只在运行时把 Unity Addressables 的 bundle 路径指回官方 CDN 上的原版包。`,
        `在游戏原生的「设置 → 语言」页长出同风格的「语音包」三档开关，支持在原版、混搭、官方之间切换。`,
        `听回旧声优配音的同时完整保留独立 PC 端的画面与演出；不想要了直接删掉插件文件夹就行。`,
      ],
      builtWith: `C#、BepInEx 5 (x64)、Unity Addressables。`,
      status: `已发布 v1.2.4，适配独立 PC 端。`,
    },
    'cnki-paper-pipeline': {
      line: `给一个研究主题，把知网文献从检索做到 Zotero 和 ima 双库可读全文。`,
      why: `知网检索谁都会，真正卡人的是后面的几处断点：点下载常被下载管理器劫持，或者下到 CAJ 和登录页假 .pdf；卷期页码散在详情页里，多作者还粘成一串；详情页链接的 token 每次都变，按链接去重会失效；而且 Zotero 和 ima 都没有删除接口，传错库或重跑根本没法回滚。`,
      does: [
        `用「标题 + 作者 + 出处 + 日期」组合键去重，再按 %PDF- 文件头校验是不是真下载到了 PDF。`,
        `补齐卷期、页码和被引数，按期刊、学位论文、图书分别写对字段，写进 Zotero 和 ima 双库。`,
        `开工前先确认目标库，并带重跑保护，避免写错库或重复写入后没法回滚。`,
      ],
      builtWith: `Python 3.10+（只用标准库）+ Agent Skill，在 Windows 和 Zotero 7 上实测过。`,
      status: `已在「蓝鼎元与潮汕」「1654 年佩列亚斯拉夫协定」等真实历史检索任务里跑过。`,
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

  // ── 关于页「最近在忙」/zh/about/ ───────────────
  //
  // 外框（NOW · 日期 · EARLIER (N) ↓ · Retry · Lately →）两版都用英文，不在这里。
  // 后台只填一条原文，/about/ 与 /zh/about/ 共用，所以近况正文本身不在这里翻译。

  now: {
    // 还没有近况时，空态下面那句：「Quiet desk right now.」
    empty: `最近桌面比较安静，暂时没有贴出新近况。`,
    // 近况取不到时那句：「Couldn’t load the latest. See Lately on the home page.」
    fallback: `近况暂时取不到，先看首页的 Lately。`,
  },

  // ── 赞助页 /zh/sponsor/ ─────────────────────

  // 赞助页：Agent 先起的草稿，请按你的意思改。
  sponsor: {
    lede: `如果帮到了你，可以给作者一些鼓励～`,
    source: `Haoo. “Everything here has a source.” <span class="keep">广州</span>，2026。`,
    alt: `不想打赏？也可以给我留言。`,
    thanks: `谢谢读到这里的你。`,
  },

  // ── 文章页文末（黑猫和留言）──
  //
  // 每句上面是位置和英文原句。留空 `` 时网页显示英文；{count}、{email} 原样保留，会换成人数和邮箱。
  // 爪印、昵称、按钮这些等宽小字中英两版都用英文，不在这里。

  notes: {
    // 爪印按钮，读屏念的（还没按）：「Leave a paw print: I finished this」
    pawLeave: `留下爪印：表示已读完`,
    // 爪印按钮，读屏念的（已经按过）：「Your paw print is on the line. Press again to take it back.」
    pawRemove: `你的爪印已留在这条线上，再按一次收回。`,
    // 猫旁边的一句，还没按爪印时：「Finished reading?」
    finishedReading: `读到这里了？`,
    // 猫旁边的一句，按了爪印以后：「Thanks for reading.」
    thanksReading: `谢谢阅读。`,
    // 人数那行，还没有人按：「No paws yet. Tap the empty one.」
    noPaws: `还没有爪印，点一下空爪印。`,
    // 人数那行，你是第一个：「Yours is the first paw on the line.」
    firstPaw: `你是线上第一个留爪印的人。`,
    // 人数那行，只有一个人：「{count} paw on the line. Tap the empty one.」
    onePaw: `线上已有 {count} 个爪印，点一下空爪印。`,
    // 人数那行，包括你在内：「{count} paws on the line, yours included.」
    pawsIncludingYours: `线上已有 {count} 个爪印，其中有你的。`,
    // 人数那行，好几个人、你还没按：「{count} paws on the line. Tap the empty one.」
    pawsOnLine: `线上已有 {count} 个爪印，点一下空爪印。`,
    // 撤回爪印时，等服务器回话：「Taking it back…」
    pawTakingBack: `正在收回……`,
    // 按下爪印后，等服务器回话：「Saving your paw print…」
    pawSaving: `正在保存爪印……`,
    // 爪印没存上，人数下面：「Couldn’t save your paw print. Try again.」
    pawSaveFailed: `爪印没存上，再试一次。`,
    // 爪印没存上而人已经滚走，屏幕底部的提示：「Your paw print didn’t save.」
    pawNotSaved: `刚才的爪印没存上。`,
    // 邮箱输入框下面的小字：「Only to send a one-time code. Never shown.」
    emailPrivacy: `只用来发一次性验证码，不会公开。`,
    // 还没有留言：「No notes yet.」
    notesEmpty: `还没有留言。`,
    // 留言加载失败：「Couldn’t load notes.」
    notesLoadFailed: `留言没加载出来。`,
    // 留言加载中：「Loading notes…」
    notesLoading: `正在加载留言……`,
    // 「Earlier notes」加载失败，按钮上：「Couldn’t load. Try again.」
    earlierLoadFailed: `没加载出来，再试一次。`,
    // 连不上服务器：「Couldn’t reach the server. Try again.」
    network: `连不上服务器，再试一次。`,
    // 操作太频繁：「Too many tries. Wait a while, then try again.」
    rateLimited: `操作太频繁，等一会儿再试。`,
    // 邮箱验证码不对：「That code doesn’t match. Check the email and try again.」
    codeInvalid: `验证码不对，看看邮件再试。`,
    // 邮箱验证暂时不可用：「Email codes aren’t available right now. Try again later.」
    emailUnavailable: `邮箱验证暂时不可用，稍后再试。`,
    // 公众号验证暂时不可用：「WeChat verification isn’t available right now. Try again later.」
    wechatUnavailable: `公众号验证暂时不可用，稍后再试。`,
    // 还没做完人机验证：「Finish the check above first.」
    turnstileRequired: `先完成上面的人机验证。`,
    // 人机验证没通过：「The check didn’t pass. Try it again.」
    turnstileFailed: `人机验证没过，再试一次。`,
    // 验证过期了，要重新验证：「Your verification expired. Verify again to post.」
    verificationRequired: `验证已过期，重新验证后再发。`,
    // 其他出错：「Something went wrong. Try again.」
    unknownError: `出了点问题，再试一次。`,
    // 昵称长度不对：「Use 2 to 20 characters.」
    nameLength: `昵称写 2 到 20 个字。`,
    // 留言太短：「Write at least 2 characters.」
    contentShort: `至少写 2 个字。`,
    // 留言太长：「Use no more than 800 characters.」
    contentLong: `最多写 800 个字。`,
    // 没填邮箱：「Enter an email so we can send a code.」
    emailRequired: `填一下邮箱，好给你发验证码。`,
    // 邮箱格式不对：「That email doesn’t look right.」
    emailInvalid: `这个邮箱格式好像不对。`,
    // 没填 6 位验证码：「Enter the 6-digit code.」
    codeRequired: `填一下 6 位验证码。`,
    // 邮箱验证码不对（提示看最新一封）：「That code doesn’t match. Check the latest email.」
    latestCodeInvalid: `验证码不对，看看最新那封邮件。`,
    // 验证码已发到哪个邮箱：「Sent to {email}」
    codeSent: `已发到 {email}`,
    // 重发后的验证码发到哪个邮箱：「New code sent to {email}」
    codeResent: `新验证码已发到 {email}`,
    // 「Email / WeChat」切换，读屏念的：「Choose a verification method」
    verificationMethods: `选择验证方式`,
    // 正在查有哪些验证方式：「Checking available verification methods…」
    methodsLoading: `正在查看可用的验证方式……`,
    // 两种验证都不可用，评论暂时关闭：「Comments are temporarily closed.」
    commentsClosed: `留言暂时关闭。`,
    // 已经验证过，可以直接发：「You’re verified and ready to post.」
    verificationReady: `已经验证过了，可以直接发布。`,
    // 公众号面板：怎么验证：「Follow the WeChat official account and send it these 6 digits.」
    wechatInstructions: `关注公众号，把这 6 位数字发过去就行。`,
    // 公众号面板：手机上怎么扫码：「In WeChat, press and hold the QR code, or save it and scan it from your album.」
    wechatMobile: `微信里长按二维码识别，或保存到相册再扫。`,
    // 公众号面板：6 位码，读屏念的：「6-digit WeChat verification code」
    wechatCodeLabel: `6 位微信验证码`,
    // 公众号面板：正在拿码：「Getting a verification code…」
    wechatStarting: `正在获取验证码……`,
    // 公众号面板：等你把码发过去：「Waiting for your message to the WeChat official account…」
    wechatWaiting: `正在等你把验证码发给公众号……`,
    // 公众号面板：码过期了：「This code has expired. Get a new code to continue.」
    wechatExpired: `验证码过期了，重新获取一个再继续。`,
    // 公众号面板：按了发布、还没验证：「Send the code to the WeChat official account. Your note will post automatically once it is received.」
    wechatQueued: `把验证码发给公众号，收到后留言会自动发出。`,
    // 公众号面板：复制成功：「Code copied.」
    wechatCopied: `验证码已复制。`,
    // 公众号面板：复制失败：「Couldn’t copy. Select the 6-digit code above.」
    wechatCopyFailed: `没复制成功，手动选中上面的 6 位数字就行。`,
  },

  // ── 邮箱订阅 /zh/subscribe/ ─────────────────────────────
  subscribe: {
    title: `通过邮件订阅 Haoo 的新文章`,
    offer: `下一篇写好了，寄给你好吗？`,
    email: `接收新文章的邮箱`,
    send: `发送订阅确认邮件`,
    hint: `订阅后，每篇新文章一封邮件。随时可退订。`,
    empty: `请填入邮箱。`,
    invalid: `请检查邮箱地址，例如 you@example.com。`,
    unavailable: `邮件订阅暂时不可用，请稍后再试。`,
    noScript: `请开启 JavaScript 以管理邮件订阅。`,
    working: `正在发送确认邮件……`,
    verify: `请完成下方的验证。`,
    verifyFailed: `验证没通过，请重新试一次。`,
    retry: `出了点问题，请再试一次。`,
    limited: `操作太频繁了，等一会儿再试。`,
    network: `连不上服务器，请再试一次。`,
    inbox: `请查收邮件，点击链接确认。已订阅的读者无需再次确认。`,
    local: `本地调试中，未发送邮件。`,
    confirm: `确认订阅后，每有一篇新文章，我就给你寄一封邮件。`,
    unsubscribe: `确定不再接收我的新文章吗？`,
    pending: `请稍候……`,
    confirmed: `订阅成功。下一篇写好了，我就寄给你。`,
    removed: `已退订。你不会再收到新文章的邮件了。`,
    expired: `链接无效或已过期，请重新申请订阅。`,
    outdated: `链接无效，请试试最近一封邮件中的退订链接。`,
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
