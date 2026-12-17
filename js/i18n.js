/*!
 * Love Gacha — tiny i18n layer.
 * Two locales: Hong Kong Traditional Chinese (zh) and English (en).
 * `auto` follows the browser: anything English gets English, everything else
 * gets Traditional Chinese (the machine's native voice).
 *
 * No dependencies, no build step. Browser + Node safe.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoveGachaI18n = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DICT = {
    /* ==================================================== 繁體（香港）*/
    zh: {
      meta: {
        title: 'Love Gacha · 情侶扭蛋機',
        desc: '情侶扭蛋機：抽一個今日嘅小驚喜，獎品同機會率都可以自己設定。',
        ogTitle: 'Love Gacha · 情侶扭蛋機',
        ogDesc: '抽一個今日嘅小驚喜。獎品可自訂，機會率任你揀。'
      },
      hero: {
        bf: { line: 'FOR MY BF 💙', title: '今晚抽到<br>咩好嘢？', sub: '撳下面個掣，命運開始轉（大概）' },
        gf: { line: 'FOR MY GF 💗', title: '今晚抽到<br>咩好嘢？', sub: '撳下面個掣，命運開始轉（大概）' },
        both: { line: 'FOR US 💞', title: '今晚抽到<br>咩好嘢？', sub: '兩個人一齊抽，輸嗰個請飲珍珠奶茶' },
        none: { line: '為你而抽 💫', title: '今晚抽到<br>咩好嘢？', sub: '撳下面個掣，命運開始轉（大概）' }
      },
      ribbon: [
        '🎁 今日份隨機寵愛 — {who} 🎁',
        '✨ 抽到咩都要笑 — 唔准退貨 ✨',
        '💌 呢台機只會中獎 💌',
        '🌈 概率係假嘅，愛係真嘅 🌈'
      ],
      who: { bf: '男朋友', gf: '女朋友', both: '寶貝', none: '寶貝' },
      /* Every skin is a little world of its own. The `hero` above stays the
         default (sweet) voice, including its four recipient-specific subtitles. */
      worlds: {
        boyfriend: { title: '男朋友，<br>準備好未？', sub: '撳個掣，今晚嘅甜頭由你揀。' },
        christmas: { title: '聖誕奇蹟，<br>今晚出現？', sub: '雪落下嘅時候，願望就會抽中。' },
        halloween: { title: '唔畀糖，<br>就搗蛋！', sub: '撳下個掣，睇下今晚有咩鬼主意。' },
        bloody: { title: '今晚，<br>愛你一啖。', sub: '血月之下，抽一個刻骨銘心嘅獎。' },
        programmer: { title: '今次唔係<br>寫 code…', sub: '係時候 debug 你嘅運氣（同個杯）。' },
        cat: { title: '喵～<br>今晚抽邊粒？', sub: '撳一下，貓貓幫你撥個好運。' },
        hk: { title: '今晚，<br>叮叮叮！', sub: '霓虹燈下，撳個掣，好運就嚟到。' },
        noodle: { title: '夜深了，<br>肚餓嗎？', sub: '宵夜檔開爐，落單就有麵食。' }
      },
      skinRibbons: {
        boyfriend: [
          '💙 男朋友請注意：今晚你係幸運兒 💙',
          '✨ 為你而轉，為你而中 ✨',
          '⭐ 你的專屬扭蛋機已啟動 ⭐',
          '⚡ 男朋友，今晚唔准講「求其」 ⚡'
        ],
        christmas: [
          '🎄 聖誕老人今晚改派扭蛋 🎄',
          '❄️ 落雪啦，快啲許個願 ❄️',
          '🎁 好孩子唔會抽到懲罰（應該） 🎁',
          '🔔 叮叮噹，唔鍾意都要笑 🔔'
        ],
        halloween: [
          '🎃 唔畀糖就抽獎 🎃',
          '🦇 蝙蝠幫你睇住粒蛋 🦇',
          '👻 今晚有鬼…仲係一隻好運鬼 👻',
          '🍬 攞粒糖先，再講今晚運氣 🍬'
        ],
        bloody: [
          '🩸 血月之下，真心話都變得香甜 🩸',
          '🥀 一朵玫瑰，一句我愛你 🥀',
          '🖤 今晚唔講道理，只講心跳 🖤',
          '💔 抽中就唔痛㗎啦…大概 💔'
        ],
        programmer: [
          '💻 IT 狗，你的資訊真的很有用 💻',
          '🦆 PayPayDuck 過數，運氣即到 🦆',
          '🧋 智能水杯裝滿，就係好運 🧋',
          '🐛 你個 code 冇 bug，只係命運有 bug 🐛'
        ],
        cat: [
          '🐾 喵～好運由貓掌批核 🐾',
          '🧶 撥下毛線，好運即刻滾埋嚟 🧶',
          '🐱 主子已經批准你抽獎 🐱',
          '🐟 今晚有魚食，仲有好嘢抽 🐟'
        ],
        hk: [
          '🚋 叮叮～好運到站，請上車 🚋',
          '🌃 霓虹熄咗，好運仲著緊 🌃',
          '🧋 一杯奶茶，換你一個笑容 🧋',
          '🥟 得閒飲茶，唔得閒就抽獎 🥟'
        ],
        noodle: [
          '🍜 咁夜仲未瞓？食碗麵先講 🍜',
          '🥢 好運翻滾，肚皮滿足 🥢',
          '🍥 呢碗麵加咗「中獎」做餸 🍥',
          '🥚 人生冇過唔到嘅夜晚，只有未食嘅宵夜 🥚'
        ]
      },
      tags: {
        prizes: '🎁 {n} 個獎品',
        rarest: '🏆 最歐 {pct}',
        none: '🏆 待設定',
        soundOn: '🔊 音效已開',
        soundOff: '🔇 音效已關',
        iphone: '📱 iPhone 優化'
      },
      spin: {
        start: '開始抽獎',
        spinning: '轉動中…',
        again: '再來一次',
        go: '嚟啦嚟啦'
      },
      draw: {
        coin: '🪙 投幣中…',
        turn: '🎰 轉緊啦…',
        eject: '🥚 有嘢跌出嚟！',
        open: '✨ 開蛋！'
      },
      view: {
        open: '🧊 3D 睇',
        exit: '✕ 退出 3D',
        hint360: '↔ 左右拖動，轉足 360° 睇部機',
        hint: '揸住部機，拖幾下睇真啲'
      },
      dock: {
        edit: '✏️ 獎品設定',
        odds: '📊 機會率一覽',
        share: '🔗 分享俾對方',
        shareMain: '🔗 分享俾對方',
        history: '🕘 抽獎紀錄',
        preset: '🎲 換一套'
      },
      reveal: {
        chance: '機會率 {pct}',
        again: '再抽一次',
        claim: '😼 假裝冇抽到',
        accept: '💖 收下了',
        share: '🔗 分享呢個獎品',
        shareText: '我啱啱抽到{name}！（機會率 {pct}）你都嚟抽下～',
        shareToast: '分享文字已複製，send 俾 TA 啦 💌'
      },
      editor: {
        title: '獎品設定',
        hint: '寫低你哋自己嘅獎品清單啦。<b>權重</b>決定抽到嘅機會率，右邊會即時計出百分比。emoji 嗰格可以換成任何表情。',
        empty: '仲未有獎品。<br>撳下面「加一個獎品」，寫低你哋想要嘅嘢啦～',
        placeholder: '獎品名稱，例如：一杯珍珠奶茶',
        add: '＋ 加一個獎品',
        balanced: '⚖️ 直接揀機會率',
        done: '完成',
        saved: '獎品已儲存 {n} 個 ✨',
        full: '最多 40 個獎品啦',
        emojiLabel: '表情',
        nameLabel: '獎品名稱',
        delLabel: '刪除',
        weightLabel: '權重'
      },
      balanced: {
        title: '直接揀機會率',
        hint: '懶得計權重？幫每個獎品填一個百分比，會自動換算。',
        target: '目標機會率',
        total: '合計：{pct}%（會自動歸一化）',
        apply: '套用',
        cancel: '取消',
        emptyTotal: '總和要大過 0 呀',
        applied: '機會率已照你意思排好 ✨'
      },
      odds: {
        title: '機會率一覽',
        hint: '呢個係而家獎品清單嘅真實機會率。',
        edit: '✏️ 去調整',
        ok: '知道了'
      },
      history: {
        title: '抽獎紀錄',
        hint: '最近嘅運氣都喺呢度。',
        summary: '共 {n} 次 · 神話 {mythic} · 傳說 {legendary} · 史詩 {epic} · 稀有 {rare} · 普通 {common}',
        empty: '仲未抽過。<br>快啲撳嗰個粉紅色掣啦～',
        clear: '🗑 清空紀錄',
        close: '關閉',
        cleared: '紀錄已清空（愛仲喺度）'
      },
      share: {
        title: 'send 俾 TA',
        hint: '將你嘅獎品清單同機會率打包成一條連結，對方一開就抽同一台機。',
        packed: '{n} 個獎品已打包',
        packedHint: '對方打開連結即可抽同一台機器',
        copy: '複製',
        copied: '已複製',
        copyToast: '連結已複製，send 俾 TA 啦 💌',
        native: '📤 系統分享',
        close: '關閉',
        tip: '提示：連結入面已經包含全部獎品同機會率，唔需要伺服器。',
        shareTitle: 'Love Gacha · 情侶扭蛋機',
        shareText: '嚟抽一個今日嘅小驚喜～',
        linkLabel: '分享連結'
      },
      settings: {
        title: '設定',
        done: '完成',
        reset: '♻️ 恢復預設',
        resetToast: '已恢復預設設定',
        forWhom: { title: '俾邊個抽', hint: '會影響文案同分享標題' },
        forWhomOpts: {
          bf: '男朋友 💙',
          gf: '女朋友 💗',
          both: '一齊抽 💞'
        },
        sound: { title: '音效', hint: '抽獎音效、紙炮聲、BOOM' },
        music: { title: '背景音樂', hint: '一段好嘈但好開心嘅循環' },
        motion: { title: '減少動畫', hint: '頭暈或者電量低時開，節奏會靜返啲' },
        lang: { title: '語言', hint: '切換整個介面嘅語言' },
        langOpts: { auto: '自動', zh: '繁體', en: 'English' },
        skin: { title: '扭蛋機皮膚', hint: '換皮膚會連背景、光色同 3D 扭蛋機一齊換' },
        skinOpts: {
          sweet: '甜粉 🍬',
          boyfriend: '男朋友 💙',
          christmas: '聖誕 🎄',
          halloween: '萬聖節 🎃',
          bloody: '血腥 🩸',
          programmer: 'IT 狗 🐶',
          cat: '貓貓 🐱',
          hk: '🇭🇰 香港 HK',
          noodle: '🍜 宵夜'
        },
        name: { title: 'TA 嘅名', hint: '顯示喺頂部，最多 18 個字', placeholder: '例如：小笨蛋' },
        about: 'Love Gacha · 純靜態網頁，資料只存喺呢部手機嘅瀏覽器。<br>將所有獎品同機會率分享俾對方：<b>{n}</b> 個獎品 / 共 <b>{w}</b> 權重。'
      },
      eggs: {
        title: '🥚 神秘彩蛋',
        hint: '扭蛋機收埋咗 12 隻彩蛋。撳下唔起眼嘅地方，或者帶佢去唔同世界玩。',
        open: '蛋蛋圖鑑',
        progress: '已搵到 {n} / {total} 隻',
        sheetTitle: '🥚 彩蛋圖鑑',
        sheetHint: '搵到嘅會亮起，未搵到嘅都有提示。慢慢試，唔使急。',
        close: '知道了',
        locked: '？？？',
        unlocked: '已解鎖',
        stillLocked: '未搵到',
        foundTitle: 'Hidden egg!',
        foundText: '搵到彩蛋「{name}」！',
        allFound: '12 隻彩蛋都搵齊，你係彩蛋獵人！',
        items: {
          hello: { icon: '🥚', title: '第一啵', hint: '抽一次獎就會見到佢。' },
          boop: { icon: '👆', title: '撳機狂魔', hint: '扭蛋機身其實好受落——連撳七下試下。' },
          ribbon: { icon: '🎊', title: '彩帶突襲', hint: '上面條絲帶唔止識講嘢，連撳五下。' },
          night: { icon: '🦉', title: '夜貓子', hint: '凌晨零點至五點仲未瞓？抽一鋪。' },
          unicorn: { icon: '🦄', title: '神話級歐洲人', hint: '抽中神話大獎就會自動解鎖。' },
          share: { icon: '💌', title: '放閃注意', hint: '抽到獎品之後，撳「分享呢個獎品」。' },
          orbit: { icon: '🌍', title: '360° 睇真啲', hint: '入「3D 睇」模式，用手指拖住部機轉一個圈。' },
          bilingual: { icon: '🌏', title: '兩文三語', hint: '喺設定入面轉一次語言。' },
          cod: { icon: '🐶', title: 'IT 狗報到', hint: '揀「IT 狗」皮膚，然後抽一鋪。' },
          neon: { icon: '🪩', title: '霓虹之夜', hint: '揀「香港 HK」皮膚，然後抽一鋪。' },
          noodle: { icon: '🍜', title: '宵夜萬歲', hint: '揀「宵夜」皮膚，然後抽一鋪。' },
          paw: { icon: '🐾', title: '貓奴認證', hint: '揀「貓貓」皮膚，然後抽一鋪。' }
        }
      },
      welcome: {
        title: '先講係俾邊個',
        hint: '揀一下呢台機嘅「收禮人」，然後就可以改獎品啦。',
        bf: { title: '俾男朋友抽', sub: '佢會扮唔在意，然後偷偷截圖' },
        gf: { title: '俾女朋友抽', sub: '佢大概率會抽到「清空購物車」' },
        both: { title: '兩個人一齊抽', sub: '輸嗰個請飲珍珠奶茶' }
      },
      gate: {
        title: '將手機豎返',
        sub: '呢台扭蛋機係豎屏嘅，橫過嚟會卡住。'
      },
      toast: {
        needPrizes: '先去設定獎品吧～',
        allZero: '所有獎品權重都係 0，至少俾一個 > 0',
        received: '收到一台扭蛋機',
        receivedHint: 'TA 嘅獎品清單已載入，開抽啦！',
        preset: '已換成「{name}」獎品套組 🎲',
        presetUpdated: '獎品清單已更新 ✨',
        claimed: '今次就當你冇抽中 😼',
        accepted: '+1 好心情',
        lied: '已幫你講咗一次大話',
        msgTitle: 'TA 傳咗條訊息嚟',
        msgText: '聽講你抽到 {name} 喎？'
      },
      presets: { daily: '日常寵愛', chaos: '懲罰挑戰', spoiled: '被寵上天' },
      a11y: {
        music: '音樂開關',
        sound: '音效開關',
        settings: '設定',
        close: '關閉',
        machine: '扭蛋機'
      },
      tiers: {
        mythic: {
          en: 'MYTHIC', zh: '神話', short: '神',
          quips: [
            '呢台機係咪壞咗？定係你太幸運。',
            '概率學唔存在喇。即刻截圖。',
            '恭喜。今晚你講咩都係啱嘅。'
          ]
        },
        legendary: {
          en: 'LEGENDARY', zh: '傳說', short: '傳',
          quips: [
            '歐皇本皇，請收下我嘅膝蓋。',
            '呢一抽，夠你吹一年。',
            '愛意已經滿瀉，請抹一抹個螢幕。'
          ]
        },
        epic: {
          en: 'EPIC', zh: '史詩', short: '史',
          quips: [
            '血賺！建議即刻截圖 post 上 IG。',
            '運氣唔錯，今晚加隻雞髀。',
            '呢個就係戀愛嘅力量？'
          ]
        },
        rare: {
          en: 'RARE', zh: '稀有', short: '稀',
          quips: [
            '都算唔錯，比「多飲熱水」好少少。',
            '小賺。可以細聲炫耀一下。',
            '唔錯喎，繼續保持。'
          ]
        },
        common: {
          en: 'NORMAL', zh: '普通', short: '普',
          quips: [
            '重在參與，愛係真嘅。',
            '禮輕情意重，明唔明？',
            '普通都係一種穩定輸出。'
          ]
        }
      },
      memes: [
        { text: '好耶！', emoji: '🎉', color: '#ffd166' },
        { text: 'OMG', emoji: '😱', color: '#ff8ac4' },
        { text: '衝衝衝', emoji: '🚀', color: '#7dffcb' },
        { text: '!!', emoji: '💥', color: '#ff5ec4' },
        { text: '可愛到爆', emoji: '🥺', color: '#b784ff' },
        { text: '愛了愛了', emoji: '😍', color: '#ff9ad5' },
        { text: '啊啊啊', emoji: '🙀', color: '#ffd166' },
        { text: 'LUCKY!', emoji: '🍀', color: '#7dffcb' },
        { text: '得到！', emoji: '✨', color: '#5ed4ff' },
        { text: '啵啵', emoji: '😘', color: '#ff8ac4' },
        { text: '贏麻了', emoji: '🏆', color: '#ffd166' },
        { text: '嘿嘿', emoji: '😏', color: '#b784ff' },
        { text: '唔可以亂嚟', emoji: '🙈', color: '#ff5b6e' },
        { text: '啪！', emoji: '👋', color: '#ffd166' },
        { text: '汪汪', emoji: '🐶', color: '#ff9ad5' },
        { text: '喵', emoji: '🐱', color: '#7dffcb' },
        { text: 'WC', emoji: '🚽', color: '#5ed4ff' },
        { text: '666', emoji: '🤙', color: '#ffd166' }
      ],
      tierMemes: {
        mythic: [
          { text: '神話降臨', emoji: '👑', color: '#ffd166' },
          { text: '天選之人', emoji: '🌟', color: '#ff5ec4' },
          { text: '唔科學', emoji: '🧪', color: '#7dffcb' },
          { text: '歐皇！', emoji: '🍀', color: '#ffd166' }
        ],
        legendary: [
          { text: '傳說級！', emoji: '🔥', color: '#ff7a1a' },
          { text: '血賺', emoji: '💰', color: '#ffd166' },
          { text: '起飛', emoji: '🚀', color: '#ff8ac4' }
        ],
        epic: [
          { text: '史詩！', emoji: '💜', color: '#b784ff' },
          { text: '勁呀', emoji: '🐮', color: '#5ed4ff' },
          { text: '吓？', emoji: '😳', color: '#b784ff' }
        ],
        rare: [
          { text: '稀有～', emoji: '💙', color: '#5ed4ff' },
          { text: '都幾好', emoji: '😌', color: '#7dffcb' }
        ],
        common: [
          { text: '普通', emoji: '😐', color: '#b9a9cf' },
          { text: '下次一定', emoji: '🙃', color: '#b9a9cf' },
          { text: '重在參與', emoji: '🤝', color: '#efe4fb' }
        ]
      },
      sticker: { mythic: 'MYTHIC!', legendary: 'LEGENDARY!', epic: 'EPIC!', rare: 'NICE!', common: 'OK!' }
    },

    /* ============================================================ English */
    en: {
      meta: {
        title: 'Love Gacha · Couples’ Capsule Machine',
        desc: 'A couples’ gacha machine: draw one small surprise a day. Set your own prizes and odds.',
        ogTitle: 'Love Gacha · Couples’ Capsule Machine',
        ogDesc: 'Draw one small surprise tonight. Your prizes, your odds.'
      },
      hero: {
        bf: { line: 'FOR MY BF 💙', title: 'What will you<br>draw tonight?', sub: 'Tap the button and let fate spin (probably)' },
        gf: { line: 'FOR MY GF 💗', title: 'What will you<br>draw tonight?', sub: 'Tap the button and let fate spin (probably)' },
        both: { line: 'FOR US 💞', title: 'What will you<br>draw tonight?', sub: 'Draw together. Loser buys bubble tea' },
        none: { line: 'DRAWN WITH LOVE 💫', title: 'What will you<br>draw tonight?', sub: 'Tap the button and let fate spin (probably)' }
      },
      ribbon: [
        '🎁 Today’s random affection — {who} 🎁',
        '✨ Smile at whatever you get — no refunds ✨',
        '💌 This machine only pays out 💌',
        '🌈 The odds are fake, the love is real 🌈'
      ],
      who: { bf: 'my boy', gf: 'my girl', both: 'babe', none: 'babe' },
      worlds: {
        boyfriend: { title: 'Ready,<br>boyfriend?', sub: 'Tap it. Tonight’s treat is your pick.' },
        christmas: { title: 'A Christmas<br>miracle?', sub: 'When the snow falls, a wish gets drawn.' },
        halloween: { title: 'Trick or<br>treat?', sub: 'Tap the knob and see what haunts you tonight.' },
        bloody: { title: 'Tonight,<br>one little bite.', sub: 'Under the blood moon, draw something unforgettable.' },
        programmer: { title: 'Not writing<br>code tonight…', sub: 'Time to debug your luck (and the mug).' },
        cat: { title: 'Meow —<br>which capsule?', sub: 'One tap, and the cat paws you some luck.' },
        hk: { title: 'Tonight,<br>ding ding ding!', sub: 'Under the neon, tap once and luck rolls in.' },
        noodle: { title: 'Late night,<br>hungry?', sub: 'The midnight stall is open. Draw your dish.' }
      },
      skinRibbons: {
        boyfriend: [
          '💙 Boyfriend on duty: luck’s on you 💙',
          '✨ Spinning just for you ✨',
          '⭐ Your private gacha is awake ⭐',
          '⚡ Boyfriend: no “whatever” tonight ⚡'
        ],
        christmas: [
          '🎄 Santa brought a capsule machine 🎄',
          '❄️ Snow is falling — make a wish ❄️',
          '🎁 Good kids win (probably) 🎁',
          '🔔 Jingle bells, smile or else 🔔'
        ],
        halloween: [
          '🎃 Trick or treat — draw or else 🎃',
          '🦇 A bat is guarding your capsule 🦇',
          '👻 Haunted? Only by good luck 👻',
          '🍬 Candy first, luck next 🍬'
        ],
        bloody: [
          '🩸 Blood moon out, hearts open wide 🩸',
          '🥀 One rose, one “I love you” 🥀',
          '🖤 No logic tonight — just heartbeat 🖤',
          '💔 Run out of hearts? Draw one 💔'
        ],
        programmer: [
          '💻 IT dog, your info is useful 💻',
          '🦆 PayPayDuck sent your luck 🦆',
          '🧋 Smart cup full, luck loaded 🧋',
          '🐛 No bugs in your code — just fate 🐛'
        ],
        cat: [
          '🐾 Meow — luck approved by paw 🐾',
          '🧶 Bat the yarn, get the snack 🧶',
          '🐱 The boss says you may draw 🐱',
          '🐟 Fish for supper, luck for later 🐟'
        ],
        hk: [
          '🚋 Ding ding! Luck is arriving 🚋',
          '🌃 The neon’s on, so is your luck 🌃',
          '🧋 One milk tea, one smile 🧋',
          '🥟 Yum cha first, draw later 🥟'
        ],
        noodle: [
          '🍜 Up late again? Noodles first 🍜',
          '🥢 Lucky rolls, happy tummy 🥢',
          '🍥 Extra topping: a win 🍥',
          '🥚 No night is too long with a supper 🥚'
        ]
      },
      tags: {
        prizes: '🎁 {n} prizes',
        rarest: '🏆 {pct}',
        none: '🏆 —',
        soundOn: '🔊 Sound',
        soundOff: '🔇 Muted',
        iphone: '📱 iPhone'
      },
      spin: { start: 'Start drawing', spinning: 'Spinning…', again: 'One more', go: 'HERE IT COMES' },
      draw: {
        coin: '🪙 Dropping a coin…',
        turn: '🎰 Turning, turning…',
        eject: '🥚 Out comes a capsule!',
        open: '✨ Opening it!'
      },
      view: {
        open: '🧊 3D view',
        exit: '✕ Exit 3D',
        hint360: '↔ Drag to turn it a full 360°',
        hint: 'Hold the machine and drag to look around'
      },
      dock: {
        edit: '✏️ Prizes',
        odds: '📊 Odds',
        share: '🔗 Share',
        shareMain: '🔗 Share this machine',
        history: '🕘 History',
        preset: '🎲 Swap set'
      },
      reveal: {
        chance: 'Odds {pct}',
        again: 'Draw again',
        claim: '😼 Pretend I missed',
        accept: '💖 Mine',
        share: '🔗 Share this prize',
        shareText: 'I just drew {name}! (Odds {pct}) Come try the machine.',
        shareToast: 'Share text copied — send it over 💌'
      },
      editor: {
        title: 'Prizes',
        hint: 'Write your own prize list. <b>Weight</b> sets how likely each one is; the percentage updates live. The emoji cell takes any emoji.',
        empty: 'No prizes yet.<br>Tap “Add a prize” and write down what you both want.',
        placeholder: 'Prize name, e.g. one bubble tea',
        add: '＋ Add a prize',
        balanced: '⚖️ Set odds directly',
        done: 'Done',
        saved: 'Saved {n} prizes ✨',
        full: '40 prizes is the limit',
        emojiLabel: 'Emoji',
        nameLabel: 'Prize name',
        delLabel: 'Delete',
        weightLabel: 'Weight'
      },
      balanced: {
        title: 'Set odds directly',
        hint: 'Skip the weights: give each prize a percentage and it normalises itself.',
        target: 'Target odds',
        total: 'Total: {pct}% (normalised on apply)',
        apply: 'Apply',
        cancel: 'Cancel',
        emptyTotal: 'The total has to be above 0',
        applied: 'Odds set exactly how you wanted ✨'
      },
      odds: {
        title: 'Odds',
        hint: 'The real odds of your current prize list.',
        edit: '✏️ Adjust',
        ok: 'Got it'
      },
      history: {
        title: 'History',
        hint: 'All your recent luck lives here.',
        summary: '{n} draws · Mythic {mythic} · Legendary {legendary} · Epic {epic} · Rare {rare} · Normal {common}',
        empty: 'Nothing drawn yet.<br>Go press that pink button.',
        clear: '🗑 Clear history',
        close: 'Close',
        cleared: 'History cleared (the love stayed)'
      },
      share: {
        title: 'Send to them',
        hint: 'Pack your prize list and odds into one link. They open it and draw from the same machine.',
        packed: '{n} prizes packed',
        packedHint: 'They open the link and draw from the same machine',
        copy: 'Copy',
        copied: 'Copied',
        copyToast: 'Link copied — send it over 💌',
        native: '📤 System share',
        close: 'Close',
        tip: 'Tip: the link already carries every prize and odd. No server needed.',
        shareTitle: 'Love Gacha · Couples’ Capsule Machine',
        shareText: 'Come draw a small surprise tonight',
        linkLabel: 'Share link'
      },
      settings: {
        title: 'Settings',
        done: 'Done',
        reset: '♻️ Reset',
        resetToast: 'Back to defaults',
        forWhom: { title: 'Who is it for', hint: 'Changes the copy and the share title' },
        forWhomOpts: { bf: 'My boyfriend 💙', gf: 'My girlfriend 💗', both: 'Us 💞' },
        sound: { title: 'Sound effects', hint: 'Pops, whooshes, BOOMs' },
        music: { title: 'Background music', hint: 'A loud but happy little loop' },
        motion: { title: 'Reduce motion', hint: 'Calmer pacing for dizziness or low battery' },
        lang: { title: 'Language', hint: 'Switches the whole interface' },
        langOpts: { auto: 'Auto', zh: '繁體', en: 'English' },
        skin: { title: 'Machine skin', hint: 'Swaps the backdrop, light colours and the 3D machine together' },
        skinOpts: {
          sweet: 'Sweet pink 🍬',
          boyfriend: 'Boyfriend 💙',
          christmas: 'Christmas 🎄',
          halloween: 'Halloween 🎃',
          bloody: 'Bloody 🩸',
          programmer: 'IT dog 🐶',
          cat: 'Cat 🐱',
          hk: 'Hong Kong HK 🇭🇰',
          noodle: 'Midnight noodle 🍜'
        },
        name: { title: 'Their name', hint: 'Shows at the top, up to 18 characters', placeholder: 'e.g. dumpling' },
        about: 'Love Gacha · a static page. Everything stays in this phone’s browser.<br>Share every prize and odd with them: <b>{n}</b> prizes / <b>{w}</b> total weight.'
      },
      eggs: {
        title: '🥚 Hidden eggs',
        hint: 'Twelve little secrets live in this machine. Poke the quiet corners, or take it to another world.',
        open: 'Egg journal',
        progress: 'Found {n} / {total}',
        sheetTitle: '🥚 Egg journal',
        sheetHint: 'Found ones light up; the rest come with a hint. Take your time.',
        close: 'Got it',
        locked: '???',
        unlocked: 'Unlocked',
        stillLocked: 'Not yet',
        foundTitle: 'Hidden egg!',
        foundText: 'You found the egg: “{name}”!',
        allFound: 'All 12 eggs found — you’re the egg hunter!',
        items: {
          hello: { icon: '🥚', title: 'First pop', hint: 'Take your very first draw.' },
          boop: { icon: '👆', title: 'Machine patter', hint: 'The cabinet likes a pat — tap it seven times.' },
          ribbon: { icon: '🎊', title: 'Confetti ambush', hint: 'That ribbon up top — tap it five times.' },
          night: { icon: '🦉', title: 'Night owl', hint: 'Still up between midnight and 5am? Draw once.' },
          unicorn: { icon: '🦄', title: 'Mythic luck', hint: 'Draw the mythic grand prize.' },
          share: { icon: '💌', title: 'Show-off', hint: 'Draw a prize, then tap “Share this prize”.' },
          orbit: { icon: '🌍', title: '360° look', hint: 'Enter 3D view and drag the cabinet a full turn.' },
          bilingual: { icon: '🌏', title: 'Two languages', hint: 'Switch the language once in Settings.' },
          cod: { icon: '🐶', title: 'IT dog report', hint: 'Pick the IT dog skin and take a draw.' },
          neon: { icon: '🪩', title: 'Neon night', hint: 'Pick the Hong Kong HK skin and take a draw.' },
          noodle: { icon: '🍜', title: 'Long live supper', hint: 'Pick the Midnight noodle skin and take a draw.' },
          paw: { icon: '🐾', title: 'Certified cat staff', hint: 'Pick the Cat skin and take a draw.' }
        }
      },
      welcome: {
        title: 'First, who is it for',
        hint: 'Pick who receives this machine, then edit the prizes.',
        bf: { title: 'For my boyfriend', sub: 'He will act unimpressed, then screenshot it' },
        gf: { title: 'For my girlfriend', sub: 'She will probably draw “empty the cart”' },
        both: { title: 'Both of us', sub: 'Loser buys bubble tea' }
      },
      gate: {
        title: 'Turn the phone upright',
        sub: 'This machine is portrait-only. Landscape squeezes it shut.'
      },
      toast: {
        needPrizes: 'Set up some prizes first',
        allZero: 'Every weight is 0 — give at least one a value above 0',
        received: 'A gacha machine arrived',
        receivedHint: 'Their prize list is loaded. Go draw!',
        preset: 'Swapped to the “{name}” set 🎲',
        presetUpdated: 'Prize list updated ✨',
        claimed: 'Let’s pretend that never happened 😼',
        accepted: '+1 good mood',
        lied: 'One white lie, delivered',
        msgTitle: 'A message came in',
        msgText: 'So you drew {name}?'
      },
      presets: { daily: 'Daily spoils', chaos: 'Chaos challenge', spoiled: 'Utterly spoiled' },
      a11y: { music: 'Music toggle', sound: 'Sound toggle', settings: 'Settings', close: 'Close', machine: 'Capsule machine' },
      tiers: {
        mythic: {
          en: 'MYTHIC', zh: 'Mythic', short: 'MY',
          quips: [
            'Is this machine broken, or are you just that lucky?',
            'Probability is not real. Screenshot it now.',
            'Congratulations. Tonight every word you say goes.'
          ]
        },
        legendary: {
          en: 'LEGENDARY', zh: 'Legendary', short: 'LE',
          quips: [
            'Bow down, luck royalty.',
            'One draw, a whole year of bragging.',
            'Love overflow. Please wipe your screen.'
          ]
        },
        epic: {
          en: 'EPIC', zh: 'Epic', short: 'EP',
          quips: [
            'Jackpot. Post it before the feeling fades.',
            'Nice pull — extra drumstick tonight.',
            'So this is what love is like.'
          ]
        },
        rare: {
          en: 'RARE', zh: 'Rare', short: 'RA',
          quips: [
            'Decent. Beats “drink more water”.',
            'Small win. Brag quietly.',
            'Not bad at all. Keep it up.'
          ]
        },
        common: {
          en: 'NORMAL', zh: 'Normal', short: 'NO',
          quips: [
            'It is the taking part that counts. The love is real.',
            'Small gift, big heart. You know it.',
            'Normal is a stable output too.'
          ]
        }
      },
      memes: [
        { text: 'YAY!', emoji: '🎉', color: '#ffd166' },
        { text: 'OMG', emoji: '😱', color: '#ff8ac4' },
        { text: 'GO GO GO', emoji: '🚀', color: '#7dffcb' },
        { text: '!!', emoji: '💥', color: '#ff5ec4' },
        { text: 'SO CUTE', emoji: '🥺', color: '#b784ff' },
        { text: 'LOVE IT', emoji: '😍', color: '#ff9ad5' },
        { text: 'AAAA', emoji: '🙀', color: '#ffd166' },
        { text: 'LUCKY!', emoji: '🍀', color: '#7dffcb' },
        { text: 'GOT IT', emoji: '✨', color: '#5ed4ff' },
        { text: 'mwah', emoji: '😘', color: '#ff8ac4' },
        { text: 'WON', emoji: '🏆', color: '#ffd166' },
        { text: 'hehe', emoji: '😏', color: '#b784ff' },
        { text: 'not here', emoji: '🙈', color: '#ff5b6e' },
        { text: 'SMACK', emoji: '👋', color: '#ffd166' },
        { text: 'woof', emoji: '🐶', color: '#ff9ad5' },
        { text: 'meow', emoji: '🐱', color: '#7dffcb' },
        { text: 'WC', emoji: '🚽', color: '#5ed4ff' },
        { text: '666', emoji: '🤙', color: '#ffd166' }
      ],
      tierMemes: {
        mythic: [
          { text: 'MYTHIC', emoji: '👑', color: '#ffd166' },
          { text: 'CHOSEN', emoji: '🌟', color: '#ff5ec4' },
          { text: 'NO WAY', emoji: '🧪', color: '#7dffcb' },
          { text: 'LUCKY!', emoji: '🍀', color: '#ffd166' }
        ],
        legendary: [
          { text: 'LEGENDARY', emoji: '🔥', color: '#ff7a1a' },
          { text: 'JACKPOT', emoji: '💰', color: '#ffd166' },
          { text: 'LIFT OFF', emoji: '🚀', color: '#ff8ac4' }
        ],
        epic: [
          { text: 'EPIC!', emoji: '💜', color: '#b784ff' },
          { text: 'NICE', emoji: '🐮', color: '#5ed4ff' },
          { text: 'WHAT', emoji: '😳', color: '#b784ff' }
        ],
        rare: [
          { text: 'RARE～', emoji: '💙', color: '#5ed4ff' },
          { text: 'DECENT', emoji: '😌', color: '#7dffcb' }
        ],
        common: [
          { text: 'NORMAL', emoji: '😐', color: '#b9a9cf' },
          { text: 'NEXT TIME', emoji: '🙃', color: '#b9a9cf' },
          { text: 'TAKING PART', emoji: '🤝', color: '#efe4fb' }
        ]
      },
      sticker: { mythic: 'MYTHIC!', legendary: 'LEGENDARY!', epic: 'EPIC!', rare: 'NICE!', common: 'OK!' }
    }
  };

  var locale = 'zh';

  function normalize(value) {
    return String(value || '').toLowerCase();
  }

  // Anything that speaks English gets English; every other language gets the
  // machine's native Traditional Chinese.
  /* ------------------------------------------------------------------
   * Built-in prize names, keyed by the `key` on each preset entry in
   * js/model.js. Only the starter list is translated: once a player edits a
   * prize its key is dropped and their own words are shown in both locales.
   * ------------------------------------------------------------------ */
  var PRIZE_NAMES = {
    zh: {
      hug: '超長待機抱抱',
      boba: '一杯珍珠奶茶自由',
      nonsense: '陪你發癲十分鐘',
      photo: '一張認真合照（我肯影）',
      playlist: '你揀歌我聽足全程',
      snack: '偷偷買返你鍾意嘅零食',
      coffee: '朝早一杯你鍾意嘅咖啡',
      movie: '陪你睇一部爛片',
      cook: '我煮一餐飯（連洗碗）',
      plush: '商場公仔隨便揀一隻',
      mystery: '神秘盲盒禮物',
      promise: '「你講咩我都應承」券',
      allday: '全日陪住你（手機熄機）',

      dishes: '今日啲碗你洗',
      nophone: '手機沒收一個鐘',
      sing: '唱首情歌俾我聽',
      cringe: '發一條土味情話上 IG',
      quiz: '答我三條送命題',
      piggyback: '揹我行一百米',
      king: '做一日皇帝（我服侍你）',
      anniversary: '下次紀念日我全包',

      dessert: '甜品店隨便點',
      tickets: '戲飛兩張',
      flowers: '一束唔講道理嘅花',
      cart: '清空購物車一件',
      wishlist: '心心念念嘅小物',
      birthday: '生日被認真對待',
      letter: '一封手寫情書',
      gem: '一件你唔捨得買嘅嘢'
    },
    en: {
      hug: 'an extra-long hug',
      boba: 'bubble tea, no questions asked',
      nonsense: 'ten minutes of nonsense together',
      photo: 'one serious photo together',
      playlist: 'your playlist, start to finish',
      snack: 'your favourite snack, sneaked in',
      coffee: 'morning coffee, made your way',
      movie: 'one bad film together',
      cook: 'I cook, and do the washing up',
      plush: 'pick any plush in the shop',
      mystery: 'a mystery blind box',
      promise: 'a “whatever you say” voucher',
      allday: 'a whole day with me, phone off',

      dishes: 'tonight the dishes are on you',
      nophone: 'phone confiscated for an hour',
      sing: 'sing me a love song',
      cringe: 'post a cheesy line on IG',
      quiz: 'answer three deadly questions',
      piggyback: 'carry me a hundred metres',
      king: 'you rule for a day, I serve',
      anniversary: 'next anniversary is on me',

      dessert: 'order anything at the dessert place',
      tickets: 'two cinema tickets',
      flowers: 'an unreasonable bunch of flowers',
      cart: 'one thing out of your cart',
      wishlist: 'that little thing you keep eyeing',
      birthday: 'a birthday taken seriously',
      letter: 'a handwritten love letter',
      gem: 'the thing you would never buy yourself'
    }
  };

  function prizeName(key) {
    var table = PRIZE_NAMES[locale] || PRIZE_NAMES.zh;
    if (table && typeof table[key] === 'string') return table[key];
    var fallback = PRIZE_NAMES.zh[key];
    return fallback === undefined ? '' : fallback;
  }

  function detect(preferred) {
    var list = [];
    if (Array.isArray(preferred)) list = preferred.slice(0, 6);
    else if (typeof preferred === 'string' && preferred) list = preferred.split(',');
    if (!list.length && typeof navigator !== 'undefined') {
      if (navigator.languages && navigator.languages.length) list = Array.prototype.slice.call(navigator.languages, 0, 6);
      else if (navigator.language) list = [navigator.language];
    }
    for (var i = 0; i < list.length; i++) {
      var tag = normalize(list[i]).trim();
      if (!tag) continue;
      if (tag.indexOf('zh') === 0) return 'zh';
      if (tag.indexOf('en') === 0) return 'en';
    }
    return 'zh';
  }

  function resolve(pref, preferred) {
    if (pref === 'en') return 'en';
    if (pref === 'zh') return 'zh';
    return detect(preferred);
  }

  function setLocale(next) { locale = next === 'en' ? 'en' : 'zh'; }
  function getLocale() { return locale; }

  function pack() { return DICT[locale] || DICT.zh; }

  function get(key, fallback) {
    var parts = String(key).split('.');
    var node = pack();
    for (var i = 0; i < parts.length; i++) {
      if (!node || typeof node !== 'object') { node = null; break; }
      node = node[parts[i]];
    }
    if (node === undefined || node === null) {
      if (fallback !== undefined) return fallback;
      node = DICT.zh;
      for (var j = 0; j < parts.length; j++) {
        if (!node || typeof node !== 'object') { node = null; break; }
        node = node[parts[j]];
      }
      return node === undefined || node === null ? '' : node;
    }
    return node;
  }

  function fmt(str, vars) {
    if (typeof str !== 'string' || !vars) return str;
    return str.replace(/\{(\w+)\}/g, function (all, name) {
      return vars[name] === undefined || vars[name] === null ? all : String(vars[name]);
    });
  }

  function t(key, vars) {
    var value = get(key);
    if (Array.isArray(value)) value = value[0];
    return fmt(value, vars);
  }

  function list(key) {
    var value = get(key);
    if (!Array.isArray(value)) return [];
    return value.map(function (item) { return fmt(item, null); });
  }

  function tier(id) {
    var tiers = pack().tiers || {};
    return tiers[id] || DICT.zh.tiers[id] || null;
  }

  function tierLabel(id) {
    var info = tier(id);
    return info ? info.zh : id;
  }

  function tierShort(id) {
    var info = tier(id);
    return info ? info.short : '';
  }

  function tierEn(id) {
    var info = tier(id);
    return info ? info.en : String(id).toUpperCase();
  }

  function quip(id) {
    var info = tier(id);
    var list = info && info.quips && info.quips.length ? info.quips : null;
    if (!list) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  function memes() { return pack().memes || DICT.zh.memes; }
  function tierMemes(id) {
    var set = pack().tierMemes || {};
    return set[id] || (DICT.zh.tierMemes[id]) || [];
  }

  return {
    LOCALES: ['zh', 'en'],
    detect: detect,
    resolve: resolve,
    setLocale: setLocale,
    getLocale: getLocale,
    has: function (key) { return get(key, null) !== null; },
    get: get,
    t: t,
    list: list,
    fmt: fmt,
    tier: tier,
    prizeName: prizeName,
    tierLabel: tierLabel,
    tierShort: tierShort,
    tierEn: tierEn,
    quip: quip,
    memes: memes,
    tierMemes: tierMemes,
    sticker: function (id) {
      var map = pack().sticker || {};
      return map[id] || 'OK!';
    },
    dict: function () { return pack(); }
  };
});
