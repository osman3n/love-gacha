# Love Gacha

A capsule machine built for two. Prizes, odds and copy are yours to change, and the moment the capsule drops there is sound, confetti and a very loud fireworks show.

Pure static page: no backend, no accounts, no tracking. Everything is stored in your phone browser's `localStorage`.

[English](#english) · [繁體中文](#繁體中文) · [简体中文](#简体中文)

**Live site:** <https://osman3n.github.io/love-gacha/> (currently the flat skin from `main`)

---

## English

### How to play

Open `index.html` and start drawing. On the first visit it asks who the machine is for, then you can keep pressing that pink button.

- **Prize settings** — rename a prize, swap its emoji, pick its rarity, drag the odds slider. The percentage on the right updates live and the whole list always normalises to 100%.
- **Odds at a glance** — sorted from most to least likely, with bars and a per-tier total at the top.
- **Set odds directly** — type the percentage you want for each prize; they are normalised for you.
- **Share with your person** — packs your prize list and odds into a link (everything after `#p=`). Open it and you have the same machine; no server involved. The result card also has a share button to send the prize you just drew.
- **Draw history** — keeps your most recent draws, with a one-tap clear.

### Five rarity tiers

| Tier | 繁體 | Default odds | When you hit it |
| --- | --- | --- | --- |
| mythic | 神話 | 1% | triple particles, emoji ring, fake notification, a `MYTHIC!` stamp |
| legendary | 傳說 | 3% | double confetti, confetti rain, `LEGENDARY!` |
| epic | 史詩 | 7% | medium fireworks, `EPIC!` |
| rare | 稀有 | 15% | small fireworks, `NICE!` |
| common | 普通 | the rest | `OK!` |

Odds can be changed freely — they still add up to 100%.

### Sound and motion

Every sound is synthesised on the fly with Web Audio — there is not a single audio file: the clatter of the dial, the crack of the capsule, a fanfare for the rare tiers and a silly boing for the common ones.

- The three buttons top-right are BGM, sound effects and settings.
- Settings lets you turn off SFX/BGM and enable **Reduce motion** — handy when you are dizzy or low on battery.
- If your system has Reduce Motion on, the page follows automatically.

### The 3D version (`3d-version`)

The `3d-version` branch rebuilds the play screen around a real 3D cabinet, drawn live with WebGL. It uses three.js r160, vendored in `vendor/three.module.min.js`, so there is still no build step and the page keeps working offline on GitHub Pages.

- The machine is a proper 3D toy: a pink rounded cabinet with a cream name plate, a gold dial ring with a mint handle, a glass dome, eighteen two-tone capsules drifting inside, and extruded hearts floating around it.
- Drag a finger across the stage and the camera leans with it; let go and it settles back. The capsules bob on their own and the whole cabinet gets livelier while charging and spinning.
- The spin is part of the scene: the dome rattles, the handle turns, the balls tumble faster, then the result card rises over the held frame.
- The interface moved to a warm cream-and-pink light palette, while every sheet, the result card, the banner, the sounds and both languages keep working the same way.
- Reduce motion stops the animation loop. A device without WebGL gets the earlier DOM machine automatically (`body.no-webgl`).

`main` and the live GitHub Pages site keep serving the flat pink skin until the branch is merged.

### Made for phones

Portrait arcade-cabinet design, scaled from a 390px-wide baseline: from 320×693 to Pro Max (932 high) it has been checked for overflow, with the Dynamic Island safe areas included. Turn the phone sideways and it asks you to turn it back. It opens on desktop too, but it is built for a phone.

Add it to the Home Screen and it launches like its own app (`manifest.webmanifest`, standalone + portrait).

### Run locally

No build step — any static server will do:

```bash
python -m http.server 8080
# or
npx serve .
```

Then open `http://localhost:8080`.

### Make it yours

Edit prizes right on the page via **Prize settings**; they are stored in your browser. Want two different lists for two people? Generate a link with **Share with your person** and send it over.

To change the default prizes (what a new player sees first), edit `PRESET_DAILY` / `PRESET_CHAOS` / `PRESET_SPOILED` in `js/model.js`.

Built-in prizes are not hard-coded strings: each row carries a `key` (for example `boba`) and the actual text lives in `PRIZE_NAMES` in `js/i18n.js`, once in English and once in Traditional Chinese. So the built-in prizes follow the language switch, and a shared link arrives in the recipient's language.

A prize you have renamed stays exactly as you wrote it in both languages — editing the name detaches it from the language system. To bring it back under translation, delete the row and add it again (it gets a fresh `key`), or add an entry to `PRIZE_NAMES`.

#### Changing the default prizes for returning players

A player's list lives in their own browser, so changing the defaults does not reach them by itself. Every saved list carries a revision `presetRev`:

- If the saved list is **still one of the official lists** (row-for-row identical), the next visit swaps it for the current list and shows "Prize list updated".
- If the player has touched it at all (renamed, reweighted, added, removed or reordered), it is left alone — that is their machine.

Historical snapshots live in `OLD_PRESETS` in `js/model.js`; only an exact row-for-row match counts as "untouched". So whenever you change the default prizes:

1. Bump `PRESET_REV` by one.
2. Append the **pre-change** list to `OLD_PRESETS`.

Miss step 2 and returning players stay on the old list — that is exactly how "the prize update is not showing on the site" happened once.

### Project layout

```
index.html            Page shell: play screen, result card, six bottom sheets
css/style.css         The whole flat skin. Everything scales from --u (screen width)
js/scene3d.js         The WebGL cabinet (three.js): dome, capsules, hearts, lights, camera, spin reactions, DOM fallback (3d-version)
vendor/               three.module.min.js (three.js r160, MIT) with its licence
js/model.js           Pure logic: odds normalisation, weighted draw, share encode/decode, text sanitising, preset prizes
js/audio.js           Web Audio SFX + BGM loop
js/fx.js              Confetti, particles, meme cards, fake notifications, vibration
js/i18n.js            Full copy in English and Traditional Chinese (Hong Kong)
js/app.js             Controller: state, rendering, sheets, events
assets/               Icons (SVG + 180/512 PNG) and three self-hosted fonts
manifest.webmanifest  PWA manifest
tools/                Verification scripts (below)
```

### Verification

```bash
node tools/test-model.mjs       # odds, share codec, dirty-data clean-up, translation keys (12 checks)
node tools/test-migration.mjs   # shipped preset snapshots upgrade to the current list (53 checks)
node tools/verify.mjs           # four iPhone viewports + functional flow, writes screenshots
node tools/verify-extra.mjs     # landscape gate, persistence across reload, ten spins in a row
node tools/verify-lang.mjs      # en/zh switch, no Simplified glyphs in the Traditional UI, persistence
node tools/verify-prize-lang.mjs   # built-in prizes follow the language; typed prizes do not (12 checks)
node tools/verify-preset-update.mjs  # a stale default list migrates and announces itself once (10 checks)
node tools/verify-reveal-share.mjs   # share button on the result card (45 checks)
node tools/verify-share-repeat.mjs   # rapid taps share the prize on screen; toasts do not stack (26 checks)
node tools/verify-text-visible.mjs   # no clipped, covered or tiny text (4 viewports × 2 languages, 216 checks)
node tools/verify-insets.mjs    # survives a 15 Pro Max notch (59/34 safe-area insets, 38 checks)
node tools/verify-3d.mjs        # WebGL cabinet paints, the draw film (coin, charge, display reel, eject, open), 3D focus mode fits the phone, Reduce motion, DOM fallback (47 checks, 3d-version)
node tools/shoot-tiers.mjs      # the five tier cards; the stamp never covers the text
node tools/shoot-motion.mjs     # screenshots of the spin phases and sheet animations
node tools/shoot-3d.mjs         # 3D screenshots: play, spin, result card, every sheet (3d-version)
node tools/shoot-play3d.mjs     # the 3D draw film, the focused 3D view and the English skin (3d-version)
node tools/shoot-banner.mjs after  # top banner, two languages, three widths
node tools/verify-lang-live-repaint.mjs  # open sheets repaint when the language switches
node tools/verify-live-final.mjs         # deployed site: both languages + a real spin
```

`tools/harness.mjs` is a zero-dependency static server plus a CDP client. The scripts drive headless Chrome against the real page, assert that nothing overflows and each flow works, and write screenshots to `.tmp/shots/`.

### License

MIT

---

## 繁體中文

### 玩法

打開 `index.html` 就抽得。第一次入嚟會問你部機係俾邊個，之後就一直撳住個粉紅色掣。

- **獎品設定** —— 改名、換 emoji、揀稀有度、拉機會率滑桿。右邊即時計個百分比，全部獎品自動歸一到 100%。
- **機會率一覽** —— 由高到低排，有長條圖，最上面有齊五檔稀有度嘅合計。
- **直接設定機會率** —— 唔想調權重，就直接填每件獎品想要嘅百分比，系統會自動歸一。
- **分享俾對方** —— 將獎品清單同機會率打包入一條連結（`#p=` 後面嗰段）。對方一開就係同一部機，唔使伺服器。結果卡上亦有個分享掣，可以分享你啱啱抽中嗰份獎品。
- **抽獎紀錄** —— 記住你最近抽到嘅獎品，可以一鍵清空。

### 五檔稀有度

| 檔位 | 名稱 | 預設機會率 | 抽中時 |
| --- | --- | --- | --- |
| mythic | 神話 | 1% | 三倍粒子、emoji 環繞、假通知、`MYTHIC!` 印章 |
| legendary | 傳說 | 3% | 雙倍彩帶、彩帶雨、`LEGENDARY!` |
| epic | 史詩 | 7% | 中等煙花、`EPIC!` |
| rare | 稀有 | 15% | 小煙花、`NICE!` |
| common | 普通 | 其餘 | `OK!` |

機會率可以隨便改，改完都係 100%。

### 聲音與動效

所有音效都用 Web Audio 即場合成，一個音檔都冇：轉動時嘅咔哒聲、開蛋嘅碎裂聲、稀有度嘅號角聲、普通獎嘅滑稽 boing。

- 右上角三個掣分別係 BGM、音效、設定。
- 喺設定可以閂咗音效／BGM，亦可以開「減少動畫」—— 頭暈或者低電量嗰陣用。
- 系統開咗「減弱動態效果」會自動跟住做。

### 3D 版本（`3d-version` 分支）

`3d-version` 分支用真 WebGL 將抽獎畫面重做成一部立體扭蛋機。用嘅係 three.js r160，已經擺咗入 `vendor/three.module.min.js`，所以照舊冇建置步驟，喺 GitHub Pages 上離線都行得。

- 部機係真嘅 3D 玩具：粉紅圓角機身、忌廉色名牌、金色轉盤環加薄荷色手柄、玻璃蛋殼、入面飄住十八粒雙色扭蛋，周圍仲有立體心形。
- 手指喺舞台上面拖，鏡頭會跟住郁，放手就慢慢回正；扭蛋自己會浮動，儲氣同轉動嗰陣成部機會更生猛。
- 轉動係場景嘅一部分：蛋殼會震、手柄會轉、啲波郁得更快，然後結果卡喺定格畫面上面升起。
- 成個介面轉咗做暖忌廉粉紅淺色系，但所有面板、結果卡、橫幅、音效同中英兩種語言照舊運作。
- 「減少動畫」會停晒個動畫迴圈；冇 WebGL 嘅裝置會自動用返原本嘅 DOM 扭蛋機（`body.no-webgl`）。

喺合併之前，`main` 同 GitHub Pages 線上站仲係用緊舊嘅平面粉紅皮膚。

### 只為手機而設

直立街機櫃設計，以 390px 寬做基準等比縮放：由 320×693 到 Pro Max（932 高）都驗過唔會溢出，連靈動島嘅安全區都計埋。橫過部手機，佢會叫你擺返直。桌面都打得開，不過係為手機而做嘅。

加到主畫面，佢會以獨立 App 咁啟動（`manifest.webmanifest`，standalone + portrait）。

### 本機執行

冇建置步驟，任何靜態伺服器都得：

```bash
python -m http.server 8080
# 或者
npx serve .
```

然後開 `http://localhost:8080`。

### 改成你自己的獎品

直接喺頁面撳「獎品設定」改，存喺你部手機嘅瀏覽器入面。想兩個人各有一份唔同清單，就用「分享俾對方」產生連結傳過去。

想改預設獎品（新玩家第一次打開見到嗰套），改 `js/model.js` 入面嘅 `PRESET_DAILY` / `PRESET_CHAOS` / `PRESET_SPOILED`。

內建獎品唔係寫死一行字：每條帶一個 `key`（例如 `boba`），真正顯示嘅文字放喺 `js/i18n.js` 嘅 `PRIZE_NAMES`，英文一份、繁體中文一份。所以切換語言嗰陣，扭蛋機自帶嘅獎品會跟住轉語言；分享連結傳到對方手上，亦會變成對方嘅語言。

你自己改過名嘅獎品就會固定成你寫嘅字，兩種語言下都原樣顯示 —— 改名嗰一刻佢就同語言系統脫鈎。想佢重新跟翻譯，可以將嗰條獎品刪咗再新增（會攞到新 `key`），或者喺 `PRIZE_NAMES` 加一條。

#### 改咗預設獎品，舊玩家點見到

玩家嘅清單存喺佢自己部機，所以預設獎品一改，舊玩家唔會自動跟住變。為咗令改動真係送到佢面前，每個存檔帶一個版本號 `presetRev`：

- 存檔清單如果**仲係某一版官方清單**（逐行對得上），下次打開會換成當前版本，並彈一句「獎品清單已更新」。
- 玩家自己郁過（改過名、調過權重、加減過獎品、調過次序），就完全唔會郁佢 —— 嗰部係佢嘅機。

歷史版本快照放喺 `js/model.js` 嘅 `OLD_PRESETS`，只有逐行完全一致先算「未郁過」。所以每次改完預設獎品，記住：

1. 將 `PRESET_REV` 加一；
2. 將**改動前**嗰版清單追加入 `OLD_PRESETS`。

漏咗第二步，舊玩家就會停留喺舊清單 —— 呢個正正就係當初「網站睇唔到獎品更新」嘅原因。

### 專案結構

```
index.html            頁面骨架：抽獎畫面、結果卡、六塊底部面板
css/style.css         平面皮膚。所有尺寸用 --u（螢幕闊度）等比縮放
js/scene3d.js         WebGL 扭蛋機（three.js）：蛋殼、扭蛋、心形、燈光、鏡頭、轉動反應、DOM 後備（3d-version）
vendor/               three.module.min.js（three.js r160，MIT）同授權檔
js/model.js           純邏輯：機會率歸一、加權抽取、分享編解碼、文字清洗、預設獎品
js/audio.js           Web Audio 合成音效 + BGM 循環
js/fx.js              彩帶、粒子、meme 字卡、假通知、震動
js/i18n.js            英文與繁體中文（香港）兩套完整文案
js/app.js             控制器：狀態、渲染、面板、事件
assets/               圖示（SVG + 180/512 PNG）與三個自託管字體
manifest.webmanifest  PWA 清單
tools/                驗證腳本（見下）
```

### 驗證

```bash
node tools/test-model.mjs       # 機會率、分享編解碼、清洗髒資料、翻譯 key（12 項）
node tools/test-migration.mjs   # 舊版預設清單快照會升級到當前版本（53 項）
node tools/verify.mjs           # 四種 iPhone 視窗 + 功能流程，會出截圖
node tools/verify-extra.mjs     # 橫屏提示、重新載入後仍然保留、連抽十次
node tools/verify-lang.mjs      # 中英切換、繁體介面冇簡體字、語言選擇會保留
node tools/verify-prize-lang.mjs   # 預設獎品跟語言走；自己打嘅獎品唔跟（12 項）
node tools/verify-preset-update.mjs  # 舊清單自動遷移，而且只提示一次（10 項）
node tools/verify-reveal-share.mjs   # 結果卡上嘅分享掣（45 項）
node tools/verify-share-repeat.mjs   # 連撳分享都係分享畫面上面嗰件獎品；通知唔會疊住（26 項）
node tools/verify-text-visible.mjs   # 冇被裁切、遮住或者太細嘅文字（4 個視窗 × 2 種語言，216 項）
node tools/verify-insets.mjs    # 過到 15 Pro Max 嘅瀏海同靈動島（安全區 59/34，38 項）
node tools/verify-3d.mjs        # WebGL 扭蛋機真係畫到、抽獎短片（投幣、蓄力、轉盤、跌蛋、開蛋）、3D 專注模式、每部手機都啱位、減少動效、DOM 後備（47 項，3d-version）
node tools/shoot-tiers.mjs      # 五個等級嘅結果卡；印章唔會壓住文字
node tools/shoot-motion.mjs     # 抽獎各階段同面板動畫截圖
node tools/shoot-3d.mjs         # 3D 截圖：主畫面、轉動、結果卡、各個面板（3d-version）
node tools/shoot-play3d.mjs     # 3D 抽獎短片、3D 專注模式同英文畫面（3d-version）
node tools/shoot-banner.mjs after  # 頂部橫幅，兩種語言、三種闊度
node tools/verify-lang-live-repaint.mjs  # 切換語言時已打開嘅面板會即時重繪
node tools/verify-live-final.mjs         # 線上站：兩種語言首頁 + 真實抽獎
```

`tools/harness.mjs` 係一個零依賴嘅靜態伺服器加 CDP 客戶端。腳本用無頭 Chrome 真係跑嗰個頁面，驗證唔會溢出、每條流程行得通，並將截圖寫入 `.tmp/shots/`。

### 授權

MIT

---

## 简体中文

### 怎么玩

打开 `index.html` 就能抽。第一次进来会问你这台机器是给谁的，然后就可以一直按那个粉色按钮了。

- **奖品设置** —— 改名字、换 emoji、选稀有度、拖概率滑块。右边会实时算出百分比，所有奖品自动归一到 100%。
- **概率一览** —— 按概率从高到低排列，带条形图，顶上是五档稀有度的合计。
- **直接设置概率** —— 不想调权重，直接填每件奖品想要的百分比，系统会自动归一。
- **分享给对方** —— 把你的奖品清单和概率打包进一条链接（`#p=` 后面的那一段）。对方一打开就是同一台机器，不需要服务器。结果卡上也有分享按钮，可以分享你刚抽中的那份奖品。
- **抽奖记录** —— 记着最近抽到的奖品，可以一键清空。

### 五档稀有度

| 档位 | 名称 | 默认概率 | 抽中时 |
| --- | --- | --- | --- |
| mythic | 神话 | 1% | 三倍粒子、emoji 环绕、假通知、`MYTHIC!` 印章 |
| legendary | 传说 | 3% | 双倍彩带、彩带雨、`LEGENDARY!` |
| epic | 史诗 | 7% | 中等烟花、`EPIC!` |
| rare | 稀有 | 15% | 小烟花、`NICE!` |
| common | 普通 | 其余 | `OK!` |

概率可以随便改，改完还是 100%。

### 声音和动效

所有音效都用 Web Audio 现场合成，没有一个音频文件：转动时的咔哒声、开蛋的碎裂声、稀有度的号角声、普通奖的滑稽 boing。

- 右上角三个按钮分别是 BGM、音效、设置。
- 在设置里可以关掉音效／BGM，也可以打开「减少动画」—— 头晕或者低电量的时候用。
- 系统开了「减弱动态效果」时会自动跟进。

### 3D 版本（`3d-version` 分支）

`3d-version` 分支用真正的 WebGL 把抽奖画面重做成一台立体扭蛋机。用的是 three.js r160，已经放进 `vendor/three.module.min.js`，所以仍然没有构建步骤，在 GitHub Pages 上离线也能跑。

- 机器是个真正的 3D 玩具：粉色圆角机身、奶油色名牌、金色转盘环配薄荷色手柄、玻璃蛋罩，里面有十八颗双色扭蛋在漂，周围还有立体心形。
- 手指在舞台上拖动时镜头会跟着动，松手就慢慢回正；扭蛋自己会浮动，蓄力和转动的时候整台机器更活跃。
- 转动是场景的一部分：蛋罩会震、手柄会转、球滚得更快，然后结果卡在定格画面上方升起。
- 整个界面换成了暖奶油粉红的浅色系，所有面板、结果卡、横幅、音效和中英两种语言照常工作。
- 「减少动画」会停掉动画循环；没有 WebGL 的设备会自动退回原来的 DOM 扭蛋机（`body.no-webgl`）。

合并之前，`main` 和 GitHub Pages 线上站还是旧版粉色平面皮肤。

### 只为手机而做

竖屏街机柜设计，以 390px 宽为基准等比缩放：从 320×693 到 Pro Max（932 高）都验证过不会溢出，连灵动岛的安全区都算进去了。把手机横过来，它会叫你转回去。桌面上也能打开，不过它是为手机做的。

加到主屏幕，它会以独立 App 的样子启动（`manifest.webmanifest`，standalone + portrait）。

### 本地运行

没有构建步骤，任何静态服务器都行：

```bash
python -m http.server 8080
# 或者
npx serve .
```

然后打开 `http://localhost:8080`。

### 改成你自己的奖品

直接在页面上点「奖品设置」改，存在你的浏览器里。想两个人各有一份不同的清单，用「分享给对方」生成链接发过去。

想改默认奖品（新玩家第一次打开看到的那套），编辑 `js/model.js` 里的 `PRESET_DAILY` / `PRESET_CHAOS` / `PRESET_SPOILED`。

内置奖品不是写死的一行字：每条带一个 `key`（例如 `boba`），真正显示的文字放在 `js/i18n.js` 的 `PRIZE_NAMES`，英文一份、繁体中文一份。所以切换语言时，扭蛋机自带的奖品会跟着换语言；分享链接发给对方，也会变成对方的语言。

你自己改过名的奖品就固定成你写的字，两种语言下都原样显示 —— 改名的那个时候它就跟语言系统脱钩了。想让它重新跟着翻译，把那条奖品删掉再加回来（会拿到新的 `key`），或者在 `PRIZE_NAMES` 里加一条。

#### 改了默认奖品，老玩家怎么看到

玩家的清单存在自己的浏览器里，所以默认奖品一改，老玩家不会自动跟着变。为了让改动真的送到他们面前，每个存档带一个版本号 `presetRev`：

- 存档里的清单如果**还是某一版官方清单**（逐行对得上），下次打开会被换成当前版本，并弹一句「奖品清单已更新」。
- 玩家自己动过（改过名字、调过权重、加减过奖品、调过顺序），就完全不动它 —— 那是他的机器。

历史版本快照放在 `js/model.js` 的 `OLD_PRESETS`，只有逐行完全一致才算「没动过」。所以你每次改完默认奖品，记得：

1. 把 `PRESET_REV` 加一；
2. 把**改动前**那一版清单追加进 `OLD_PRESETS`。

漏了第二步，老玩家就停在旧清单上 —— 这正是当初「网站上看不到奖品更新」的原因。

### 项目结构

```
index.html            页面骨架：抽奖屏、结果卡、六个底部面板
css/style.css         平面皮肤。所有尺寸用 --u（屏幕宽度）等比缩放
js/scene3d.js         WebGL 扭蛋机（three.js）：蛋罩、扭蛋、心形、灯光、镜头、转动反应、DOM 回退（3d-version）
vendor/               three.module.min.js（three.js r160，MIT）和授权文件
js/model.js           纯逻辑：概率归一、加权抽取、分享编解码、文案清洗、预设奖品
js/audio.js           Web Audio 合成音效 + BGM 循环
js/fx.js              彩带、粒子、meme 字卡、假通知、震动
js/i18n.js            英文与繁体中文（香港）两套完整文案
js/app.js             控制器：状态、渲染、面板、事件
assets/               图标（SVG + 180/512 PNG）和三个自托管字体
manifest.webmanifest  PWA 清单
tools/                验证脚本（见下）
```

### 验证

```bash
node tools/test-model.mjs       # 概率、分享编解码、清洗脏数据、翻译 key（12 项）
node tools/test-migration.mjs   # 旧版预设清单快照会升级到当前版本（53 项）
node tools/verify.mjs           # 四种 iPhone 视口 + 功能流程，会出截图
node tools/verify-extra.mjs     # 横屏提示、刷新后仍然保留、连抽十次
node tools/verify-lang.mjs      # 中英切换、繁体界面没有简体字、语言选择会保留
node tools/verify-prize-lang.mjs   # 预设奖品跟语言走；自己打的奖品不跟（12 项）
node tools/verify-preset-update.mjs  # 旧清单自动迁移，而且只提示一次（10 项）
node tools/verify-reveal-share.mjs   # 结果卡上的分享按钮（45 项）
node tools/verify-share-repeat.mjs   # 连按分享都是分享画面上面的那件奖品；通知不会叠住（26 项）
node tools/verify-text-visible.mjs   # 没有被裁切、遮住或者太小的文字（4 个视口 × 2 种语言，216 项）
node tools/verify-insets.mjs    # 过得了 15 Pro Max 的刘海和灵动岛（安全区 59/34，38 项）
node tools/verify-3d.mjs        # WebGL 扭蛋机真的画出来了、抽奖短片（投币、蓄力、转盘、掉蛋、开蛋）、3D 专注模式、每台手机都放得下、减少动效、DOM 回退（47 项，3d-version）
node tools/shoot-tiers.mjs      # 五个等级的结果卡；印章不会压住文字
node tools/shoot-motion.mjs     # 抽奖各阶段和面板动画截图
node tools/shoot-3d.mjs         # 3D 截图：主画面、转动、结果卡、各个面板（3d-version）
node tools/shoot-play3d.mjs     # 3D 抽奖短片、3D 专注模式和英文画面（3d-version）
node tools/shoot-banner.mjs after  # 顶部横幅，两种语言、三种宽度
node tools/verify-lang-live-repaint.mjs  # 切换语言时已打开的面板会即时重绘
node tools/verify-live-final.mjs         # 线上站：两种语言首页 + 真实抽奖
```

`tools/harness.mjs` 是一个零依赖的静态服务器加 CDP 客户端。脚本用无头 Chrome 真跑那个页面，验证不会溢出、每条流程走得通，并把截图写到 `.tmp/shots/`。

### 授权

MIT
