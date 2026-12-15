# Love Gacha · 情侣扭蛋机

一台只给两个人玩的扭蛋机。奖品、概率、文案都能自己改，抽中的那一刻有声音、有彩带、有很吵的烟花。

纯静态页面，没有后端，没有账号，没有埋点。所有数据只保存在你手机浏览器的 localStorage 里。

## 怎么玩

打开 `index.html` 就能抽。第一次进来会问你这台机器是给谁的，然后就可以一直按那个粉色按钮了。

- **奖品设置** — 改名字、换 emoji、选稀有度、拖概率滑块。右边会实时算出百分比，所有奖品归一到 100%。
- **概率一览** — 按概率从高到低排列，带条形图，顶上是五档稀有度合计。
- **直接选概率** — 不想调权重，直接填每个奖品想要的百分比，会自动归一化。
- **分享给对方** — 把你的奖品清单和概率打包进一个链接（`#p=` 后面的那段），对方打开就是同一台机器，不需要服务器。
- **抽奖记录** — 最近抽到的都记着，可以一键清空。

## 五档稀有度

| 档位 | 中文 | 默认概率 | 抽中时 |
| --- | --- | --- | --- |
| mythic | 神話 | 1% | 三倍粒子、emoji 環繞、假通知、MYTHIC! 印章 |
| legendary | 傳說 | 3% | 雙倍彩帶、彩帶雨、LEGENDARY! |
| epic | 史詩 | 7% | 中等煙花、EPIC! |
| rare | 稀有 | 15% | 小煙花、NICE! |
| common | 普通 | 剩下的 | OK! |

概率可以随便改，改完还是 100%。

## 声音和动效

音效全部用 Web Audio 现场合成，没有一个音频文件：转动时的咔哒、开蛋的碎裂、稀有度的号角、普通奖的滑稽 boing。

- 右上角三个按钮分别是 BGM、音效、设置。
- 设置里可以关掉音效/BGM，也可以打开「减少动画」——晕眩或者低电量的时候用。
- 系统开了「减弱动态效果」时会自动跟进。

## 3D 版本（`3d-version` 分支）

在原来的粉紫霓虹皮肤之上加了一层真正的透视舞台，不改玩法、不改文案、不加依赖：

- 扭蛋机放进 `perspective` 舞台，整台机子会跟着手指倾斜（`--m-rx` / `--m-ry`），停手后回正。
- 蛋壳里的奖品球沿球面轨道绕圈，旋转时轨道加速。
- 地面换成带透视的霓虹网格，缓缓向前流动。
- 结果卡有 3D 入场（`card-in-3d`）和跟着手指的轻微倾斜（`--card-rx` / `--card-ry`）。
- 所有新动效都接进了「减少动画」开关与 `prefers-reduced-motion`。

## 只给手机

这是竖屏的街机柜设计，在 iPhone 上按 390px 宽为基准等比缩放，从 320×693 到 Pro Max（932 高）都验过没有溢出，连灵动岛的安全区也算进去了。横过来会显示「把手机竖过来」。桌面上也能打开，但体验是为手机做的。

加到主屏幕会以独立 App 的样子启动（`manifest.webmanifest`，standalone + portrait）。

## 本地跑

没有构建步骤，任何静态服务器都行：

```bash
python -m http.server 8080
# 或者
npx serve .
```

然后打开 `http://localhost:8080`。

## 改你自己的奖品

直接在页面上点「奖品设置」改，存在浏览器里。想给两个人各自一份不同的清单，用「分享给对方」生成链接发过去。

想改默认奖品（新用户第一次打开看到的那套），编辑 `js/model.js` 里的 `PRESET_DAILY` / `PRESET_CHAOS` / `PRESET_SPOILED`。

预设奖品不是写死一行字的：每条带一个 `key`（例如 `boba`），真正的显示文字放在 `js/i18n.js` 的 `PRIZE_NAMES`，中英各一份。所以切换语言时，机器自带的奖品会跟着换语言，分享链接发给对方也会变成对方的语言。

你自己改过名字的奖品就固定成你写的字，两种语言下都原样显示——编辑名字的那一刻它就跟语言系统脱钩了。想让它重新跟着翻译，把该条奖品从列表里删掉，再加回来（会拿到新的 `key`），或者在 `PRIZE_NAMES` 里加一条。

### 改了默认奖品，旧玩家怎么看到

玩家的清单存在自己的浏览器里，所以默认奖品一改，老玩家不会自动跟着变。为了让改动真的送到他们面前，每条清单带一个版本号 `presetRev`：

- 存档里的清单如果**还是某一版官方清单**（逐行对得上），下次打开会被换成当前版本，并弹一句「奖品清单已更新」。
- 玩家自己动过（改过名字、调过权重、加删过奖品、调过顺序），就完全不动它——那是他的机器。

历史版本快照放在 `js/model.js` 的 `OLD_PRESETS`，只有逐行完全一致才算「没动过」。所以你每次改完默认奖品，记得：

1. 把 `PRESET_REV` 加一；
2. 把**改动前**那一版清单追加进 `OLD_PRESETS`。

漏了第二步，老玩家就停在旧清单上——这正是当初「网站上看不到奖品更新」的原因。

## 项目结构

```
index.html            页面骨架：抽奖屏、结果卡、六个底部面板
css/style.css         全部皮肤。尺寸统一走 --u（按屏宽缩放）
css/3d.css            3D 皮肤：透视舞台、霓虹网格地面、旋转球壳、立体按钮与卡片倾斜（在 style.css 之后加载）
js/scene3d.js         3D 指针驱动：把指针位置写进 --m-rx/--m-ry/--card-rx/--card-ry，rAF 合并更新，减少动效时归零
js/model.js           纯逻辑：概率归一、加权抽取、分享编解码、文案清洗、预设奖品
js/audio.js           Web Audio 合成音效 + BGM 循环
js/fx.js              彩带、粒子、meme 字卡、假通知、震动
js/i18n.js            繁體（香港）与 English 两套完整文案
js/app.js             控制器：状态、渲染、面板、事件
assets/               图标（SVG + 180/512 PNG）和三个自托管字体
manifest.webmanifest  PWA 清单
tools/                验证脚本（见下）
```

## 验证

```bash
node tools/test-model.mjs     # 概率、分享编解码、脏数据清洗、翻译 key（11 项）
node tools/verify.mjs         # 5 种 iPhone 尺寸 + 功能流程，出截图
node tools/verify-extra.mjs   # 横屏、刷新后持久化、连抽 10 次
node tools/verify-lang.mjs    # 中英切换、无简体字、语言持久化（21 项）
node tools/verify-prize-lang.mjs  # 预设奖品跟语言走、自己写的奖品不跟着变（12 项）
node tools/shoot-tiers.mjs    # 五个等级的结果卡，印章不压住文字
node tools/shoot-motion.mjs   # 抽奖各阶段与面板动画的截图
node tools/verify-text-visible.mjs  # 所有文字不被裁切/遮挡/过小（4 种 iPhone × 2 语言，216 项）
node tools/verify-3d.mjs      # 3D 皮肤：matrix3d 与球壳、指针倾斜、旋转动画、卡片 3D 入场、减少动效（92 项）
node tools/shoot-3d.mjs       # 3D 首页 / 倾斜 / 旋转 / 结果卡截图
node tools/verify-share-repeat.mjs  # 连按分享，分享的永远是当前那张卡（26 项）
node tools/shoot-banner.mjs after   # 顶部横幅在两种语言、三种宽度下的截图
node tools/verify-lang-live-repaint.mjs  # 切换语言时已打开的面板会即时重绘
node tools/verify-live-final.mjs         # 线上站点：两种语言首页 + 真实抽奖
```

`tools/harness.mjs` 是一个零依赖的静态服务器 + CDP 客户端，验证脚本用本机 Chrome 的无头模式真跑页面，断言布局不溢出、每条功能走通，并把截图写到 `.tmp/shots/`。

## License

MIT
