/* ==========================================================================
   第五课《会见客户》大教室全屏翻页课件引擎 v6
   - <div class="l5-slide-header"> 高对比白底深蓝标题，彻底避开全局 header 撞色
   - 词汇适当区隔 + 词内拼音每音节间留一字符空格 + 严格中文避头点
   - 靠上紧贴排版，杜绝题目与答案之间大片空白
   - 全部 39 页答案严格逐个渐进揭晓（翻页笔按一次出一条，也可鼠标单点任意题单独揭晓）
   - 完整呈现课后练习(一-五)与综合练习(一-七)交互题型
   - 一键直达第五课五关课堂闯关 window.BusinessClassGame.open(5)
   ========================================================================== */
(function () {
  'use strict';

  var DECKS = (window.LESSON_DECKS = window.LESSON_DECKS || {});
  if (window.LESSON05_DECK && !DECKS[5]) DECKS[5] = window.LESSON05_DECK;
  if (window.LESSON06_DECK && !DECKS[6]) DECKS[6] = window.LESSON06_DECK;

  var activeLessonId = 5;
  var deckActiveMap = {};
  var slideIdxMap = {};
  var stepIdx = 0;
  var showEn = true;
  var showPy = true;
  var mutedRole = false;
  var votes = [0, 0, 0];
  var bcardPreset = 'wu';
  var bcardFlipped = false;
  var customStudentName = '阿里（Ali）';

  /* 每课每页逐项揭晓状态（按 课号:页号 隔离） */
  var revealedMap = {};
  var revealHistory = {};
  var lastRevealKey = '';

  /* 词语连线交互状态（按 课号:页号 隔离） */
  var matchMap = {};

  function getDeck(lid) {
    if (window.LESSON05_DECK && !DECKS[5]) DECKS[5] = window.LESSON05_DECK;
    if (window.LESSON06_DECK && !DECKS[6]) DECKS[6] = window.LESSON06_DECK;
    return DECKS[lid || activeLessonId] || null;
  }
  function getSlides(lid) {
    var d = getDeck(lid);
    return d ? d.slides : [];
  }
  function isDeckActive(lid) {
    var id = lid || activeLessonId;
    if (deckActiveMap[id] === undefined) deckActiveMap[id] = true;
    return !!deckActiveMap[id];
  }
  function setDeckActive(lid, val) {
    deckActiveMap[lid || activeLessonId] = !!val;
  }
  function getSlideIdx(lid) {
    var id = lid || activeLessonId;
    return slideIdxMap[id] || 0;
  }
  function setSlideIdx(lid, idx) {
    slideIdxMap[lid || activeLessonId] = idx;
  }
  function slideKey(no) {
    return activeLessonId + ':' + no;
  }

  var audio = new Audio();
  var activeVoiceBtn = null;
  var seqPlaying = false;

  var trialAudio = new Audio();
  var trialRunning = false;
  var trialTimers = [];
  var trialNextTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function bookState() {
    return window.BusinessBook ? window.BusinessBook.getState() : { view: 'home', lesson: 1, section: 'daodu' };
  }

  /* ==================== 逐项揭晓状态管理 ==================== */
  function getMap(no) {
    var sk = slideKey(no);
    if (!revealedMap[sk]) revealedMap[sk] = {};
    return revealedMap[sk];
  }
  function getHist(no) {
    var sk = slideKey(no);
    if (!revealHistory[sk]) revealHistory[sk] = [];
    return revealHistory[sk];
  }
  function isItemShown(sl, k) {
    var sk = slideKey(sl.no);
    return !!(revealedMap[sk] && revealedMap[sk][k]);
  }
  function isJustNow(sl, k) {
    return lastRevealKey === (slideKey(sl.no) + ':' + k);
  }
  function shownCount(sl) {
    var sk = slideKey(sl.no);
    var m = revealedMap[sk];
    if (!m) return 0;
    var maxS = sl.maxStep || 0;
    var c = 0;
    for (var k = 1; k <= maxS; k++) {
      if (m[k]) c++;
    }
    return c;
  }
  function setSlideStepCount(sl, count) {
    var sk = slideKey(sl.no);
    revealedMap[sk] = {};
    revealHistory[sk] = [];
    var maxS = sl.maxStep || 0;
    var n = Math.max(0, Math.min(maxS, count || 0));
    for (var k = 1; k <= n; k++) {
      revealedMap[sk][k] = true;
      revealHistory[sk].push(k);
    }
    if (sl.kind === 'match_and_order') {
      delete matchMap[sk];
      var ms = ensureMatchState(sl);
      for (var pi = 0; pi < sl.pairs.length; pi++) {
        if (revealedMap[sk][pi + 1]) {
          ms.matchedL[sl.pairs[pi][0]] = true;
          ms.matchedR[sl.pairs[pi][1]] = true;
        }
      }
    }
    stepIdx = n;
    lastRevealKey = n > 0 ? (sk + ':' + n) : '';
  }
  function revealItem(sl, k) {
    var maxS = sl.maxStep || 0;
    if (k < 1 || k > maxS) return false;
    var m = getMap(sl.no);
    if (sl.kind === 'vocab_story' && k > 1 && !m[1]) {
      m[1] = true;
      getHist(sl.no).push(1);
    }
    if (!m[k]) {
      m[k] = true;
      getHist(sl.no).push(k);
      if (sl.kind === 'match_and_order' && k >= 1 && k <= sl.pairs.length) {
        var ms = ensureMatchState(sl);
        var pair = sl.pairs[k - 1];
        ms.matchedL[pair[0]] = true;
        ms.matchedR[pair[1]] = true;
      }
      lastRevealKey = slideKey(sl.no) + ':' + k;
      stepIdx = shownCount(sl);
      return true;
    }
    return false;
  }
  function toggleItem(sl, k) {
    var m = getMap(sl.no);
    if (m[k]) {
      delete m[k];
      var h = getHist(sl.no);
      var pos = h.lastIndexOf(k);
      if (pos >= 0) h.splice(pos, 1);
      if (sl.kind === 'match_and_order' && k >= 1 && k <= sl.pairs.length) {
        var ms = ensureMatchState(sl);
        delete ms.matchedL[sl.pairs[k - 1][0]];
        delete ms.matchedR[sl.pairs[k - 1][1]];
      }
      lastRevealKey = '';
      stepIdx = shownCount(sl);
    } else {
      revealItem(sl, k);
    }
  }
  function revealNextItem(sl) {
    var maxS = sl.maxStep || 0;
    for (var k = 1; k <= maxS; k++) {
      if (!isItemShown(sl, k)) {
        revealItem(sl, k);
        return true;
      }
    }
    return false;
  }
  function undoLastItem(sl) {
    var h = getHist(sl.no);
    var m = getMap(sl.no);
    while (h.length > 0) {
      var k = h.pop();
      if (m[k]) {
        delete m[k];
        if (sl.kind === 'match_and_order' && k >= 1 && k <= sl.pairs.length) {
          var ms = ensureMatchState(sl);
          delete ms.matchedL[sl.pairs[k - 1][0]];
          delete ms.matchedR[sl.pairs[k - 1][1]];
        }
        lastRevealKey = '';
        stepIdx = shownCount(sl);
        return true;
      }
    }
    var maxS = sl.maxStep || 0;
    for (var j = maxS; j >= 1; j--) {
      if (m[j]) {
        delete m[j];
        lastRevealKey = '';
        stepIdx = shownCount(sl);
        return true;
      }
    }
    return false;
  }
  function resetSlideReveals(sl) {
    var sk = slideKey(sl.no);
    revealedMap[sk] = {};
    revealHistory[sk] = [];
    lastRevealKey = '';
    stepIdx = 0;
    if (sl.kind === 'match_and_order') {
      delete matchMap[sk];
    }
  }

  /* ==================== 音频播放 ==================== */
  function stopAudio() {
    seqPlaying = false;
    try { audio.pause(); } catch (e) {}
    if (activeVoiceBtn) {
      activeVoiceBtn.classList.remove('playing');
      activeVoiceBtn = null;
    }
    document.querySelectorAll('.l5-dlg-turn.speaking').forEach(function (el) {
      el.classList.remove('speaking');
    });
  }

  function playVoice(src, btn, onDone) {
    stopAudio();
    audio.src = src;
    if (btn) {
      activeVoiceBtn = btn;
      btn.classList.add('playing');
    }
    audio.onended = function () {
      if (btn) btn.classList.remove('playing');
      activeVoiceBtn = null;
      if (onDone) onDone();
    };
    audio.onerror = function () {
      if (btn) btn.classList.remove('playing');
      activeVoiceBtn = null;
      if (onDone) onDone();
    };
    audio.play().catch(function () {
      if (btn) btn.classList.remove('playing');
      activeVoiceBtn = null;
      if (onDone) onDone();
    });
  }

  function openLessonGame() {
    if (trialRunning) stopTrial();
    stopAudio();
    if (window.BusinessClassGame && typeof window.BusinessClassGame.open === 'function') {
      window.BusinessClassGame.open(activeLessonId);
      return;
    }
    var wbBtn = document.getElementById('wb-class-game');
    if (wbBtn) {
      wbBtn.click();
      return;
    }
    if (window.BusinessWorkbench && window.BusinessWorkbench.toast) {
      window.BusinessWorkbench.toast('课堂闯关模块正在加载，请稍候再试。');
    }
  }

  function slideIndexForSection(sec, lid) {
    var slides = getSlides(lid);
    for (var i = 0; i < slides.length; i++) {
      if (slides[i].sectionSync === sec) return i;
    }
    return 0;
  }

  /* ==================== 逐词切分＋音节间留空上方拼音渲染器（严格中文避头点） ==================== */
  function renderRuby(tokens, sl, clozeMode) {
    if (!Array.isArray(tokens)) return '';
    var units = [];
    var pendingOpen = '';
    var kwCounter = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (t.p !== undefined) {
        var isOpen = /^[“‘（《]/.test(t.p);
        if (isOpen) {
          pendingOpen += '<span class="l5-punc-open">' + esc(t.p) + '</span>';
        } else if (units.length > 0) {
          units[units.length - 1] += '<span class="l5-punc">' + esc(t.p) + '</span>';
        } else {
          units.push('<span class="l5-punc">' + esc(t.p) + '</span>');
        }
        continue;
      }
      var coreHtml;
      if (clozeMode && t.kw) {
        kwCounter++;
        var blankNum = t.n || kwCounter;
        var blankStepKey = 1 + blankNum;
        if (sl && isItemShown(sl, blankStepKey)) {
          coreHtml = '<span class="l5-w kw-ok' + (isJustNow(sl, blankStepKey) ? ' l5-just-revealed' : '') + '" data-reveal-idx="' + blankStepKey + '" title="点击可重新隐藏">' +
            '<span class="l5-rb">' + esc(t.w) + '</span>' +
            '<span class="l5-rt">' + esc(t.py || '') + '</span>' +
          '</span>';
        } else {
          coreHtml = '<span class="l5-kw-blank" data-reveal-idx="' + blankStepKey + '" title="点击单独揭晓第 ' + blankNum + ' 空">（' + blankNum + '）______</span>';
        }
      } else {
        coreHtml = '<span class="l5-w' + (t.kw ? ' kw' : '') + '">' +
          '<span class="l5-rb">' + esc(t.w) + '</span>' +
          '<span class="l5-rt">' + esc(t.py || '') + '</span>' +
        '</span>';
      }
      units.push(pendingOpen + coreHtml);
      pendingOpen = '';
    }
    if (pendingOpen) units.push(pendingOpen);
    return units.map(function (u) {
      return '<span class="l5-w-unit">' + u + '</span>';
    }).join('');
  }

  function ensureMatchState(sl) {
    var sk = slideKey(sl.no);
    if (matchMap[sk]) return matchMap[sk];
    var rightOrder = sl.pairs.map(function (p) { return p[1]; });
    var rotated = rightOrder.slice(2).concat(rightOrder.slice(0, 2));
    matchMap[sk] = {
      left: sl.pairs.map(function (p) { return p[0]; }),
      right: rotated,
      pickedL: null,
      pickedR: null,
      matchedL: {},
      matchedR: {},
      wrongFlash: null
    };
    return matchMap[sk];
  }

  /* ==================== 各页模板渲染（全部靠上紧贴 + 全部答案逐个显示） ==================== */

  function renderCover(sl) {
    var shown = isItemShown(sl, 1);
    return '<div class="l5-cols-2">' +
      '<div class="l5-panel soft-warm" style="justify-content:flex-start">' +
        '<h3 class="l5-panel-title">' + esc(sl.imgTitle || '商务拜访全景图（从电话约见到长期信任）') + '</h3>' +
        '<img class="l5-hero-img" src="' + esc(sl.img) + '" alt="' + esc(sl.imgTitle || '课程全景彩图') + '">' +
        '<div class="l5-bridge-bar" style="text-align:center">' + esc(sl.imgCaption || '电话约见 → 登门寒暄 → 洽谈方案 → 长期合作') + '</div>' +
      '</div>' +
      '<div class="l5-panel">' +
        '<h3 class="l5-panel-title">' + esc(sl.stagesTitle || '中国商务拜访的四个步骤') + '</h3>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">' +
          sl.stages.map(function (st) {
            return '<div style="background:#f2f6fd;border:1.5px solid #c6d8f2;border-radius:11px;padding:12px 15px">' +
              '<div style="font-size:var(--l5-text-md);font-weight:800;color:var(--l5-blue-deep)">' + esc(st[0]) + '</div>' +
              '<div style="font-size:var(--l5-text-sm);color:#475569;margin-top:4px">' + esc(st[1]) + '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<div class="l5-task-box">' +
          '<div class="l5-task-head">🙋 ' + esc(sl.question) + '</div>' +
          (shown
            ? '<div class="l5-reveal-box' + (isJustNow(sl, 1) ? ' l5-just-revealed' : '') + '">' + esc(sl.reveal) + '</div>'
            : '<div class="l5-reveal-placeholder" data-reveal-idx="1">先请 1–2 位同学分享 → 点击或按翻页笔查看本课主线</div>') +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderDaodu(sl) {
    var gridCls = sl.items.length === 2 ? 'l5-cols-equal' : 'l5-cols-3';
    return '<div class="' + gridCls + '">' +
      sl.items.map(function (it, idx) {
        var k = idx + 1;
        var shown = isItemShown(sl, k);
        return '<div class="l5-panel">' +
          '<div style="font-size:var(--l5-text-lg);font-weight:800;line-height:1.48;color:#142842">' + esc(it.q) + '</div>' +
          '<div class="l5-en-line" style="font-size:var(--l5-text-sm);color:#5c6c80;line-height:1.45">' + esc(it.en) + '</div>' +
          (shown
            ? '<div class="l5-reveal-box' + (isJustNow(sl, k) ? ' l5-just-revealed' : '') + '" style="font-size:var(--l5-text-sm)"><strong>🗣️ 表达支架：</strong><br>' + esc(it.hint) + '</div>'
            : '<div class="l5-reveal-placeholder" data-reveal-idx="' + k + '">同桌讨论后 · 点击或按翻页笔看第 ' + k + ' 题支架</div>') +
        '</div>';
      }).join('') +
    '</div>';
  }

  function renderHexin(sl) {
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">' +
      sl.sentences.map(function (s, idx) {
        var k = idx + 1;
        var shown = isItemShown(sl, k);
        return '<div class="l5-panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">' +
            '<div style="font-size:var(--l5-text-lg);font-weight:800;line-height:1.44;color:#142842">' + esc(s.text) + '</div>' +
            '<button type="button" class="l5-voice-btn" data-voice="' + esc(s.clip) + '">🔊 朗读</button>' +
          '</div>' +
          '<div class="l5-py-line" style="font-size:var(--l5-text-sm);color:var(--l5-blue);font-weight:700;white-space:pre-wrap">' + esc(s.py) + '</div>' +
          '<div class="l5-en-line" style="font-size:var(--l5-text-sm);color:#5c6c80">' + esc(s.en) + '</div>' +
          (shown
            ? '<div class="l5-reveal-box' + (isJustNow(sl, k) ? ' l5-just-revealed' : '') + '" style="font-size:var(--l5-text-sm);padding:9px 14px">' + esc(s.note) + '</div>'
            : '<div class="l5-reveal-placeholder" data-reveal-idx="' + k + '" style="padding:8px">点击或按翻页笔看第 ' + k + ' 句的语气与交际作用</div>') +
        '</div>';
      }).join('') +
    '</div>';
  }

  function renderVocabStory(sl) {
    var clozeMode = isItemShown(sl, 1);
    var totalBlanks = sl.words.length;
    var blanksShown = 0;
    for (var b = 1; b <= totalBlanks; b++) {
      if (isItemShown(sl, 1 + b)) blanksShown++;
    }
    var ctrlBtn;
    if (!clozeMode) {
      ctrlBtn = '<button type="button" class="l5-voice-btn" data-reveal-idx="1">🕳️ 挖空请学生复述</button>';
    } else if (blanksShown < totalBlanks) {
      ctrlBtn = '<button type="button" class="l5-voice-btn" data-action="reveal-next">✓ 核对第 ' + (blanksShown + 1) + '/' + totalBlanks + ' 空</button>' +
        '<button type="button" class="l5-voice-btn" data-action="reset-reveals">👁 回到全文</button>';
    } else {
      ctrlBtn = '<button type="button" class="l5-voice-btn" data-action="reset-reveals">👁 回到全文</button>';
    }

    return '<div class="l5-cols-2">' +
      '<div class="l5-panel">' +
        '<div class="l5-panel-title"><span>本组核心生词（点🔊慢速跟读）</span></div>' +
        '<div class="l5-word-list">' +
          sl.words.map(function (w) {
            return '<div class="l5-word-item">' +
              '<div class="l5-word-main">' +
                '<span class="l5-hz">' + esc(w.hz) + '</span>' +
                '<span class="l5-py l5-py-line">' + esc(w.py) + '</span>' +
                '<span class="l5-pos">' + esc(w.pos) + '</span>' +
                '<div class="l5-meaning">' + esc(w.def) + '<span class="l5-en-line">· ' + esc(w.en) + '</span></div>' +
              '</div>' +
              '<button type="button" class="l5-voice-btn" data-voice="' + esc(w.clip) + '">🔊</button>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="l5-panel soft-blue">' +
        '<div class="l5-panel-title">' +
          '<span>📖 ' + esc(sl.storyTitle) + '</span>' +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="l5-voice-btn" data-voice="' + esc(sl.storyClip) + '">🔊 慢速读整段</button>' +
            ctrlBtn +
          '</div>' +
        '</div>' +
        '<div class="l5-ruby-para story">' + renderRuby(sl.storyRuby, sl, clozeMode) + '</div>' +
        '<div class="l5-bridge-bar">' +
          (clozeMode
            ? '🙋 课堂活动：请同学看着左栏生词复述整段话！按翻页笔逐个核对第 1–' + totalBlanks + ' 空（也可点击任意空格单独显示）。'
            : '🔗 ' + esc(sl.bridge)) +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderVideoTask(sl) {
    var reveals = sl.reveals || [sl.reveal];
    return '<div class="l5-cols-2" style="grid-template-columns:54fr 46fr">' +
      '<div class="l5-panel center-media" style="background:#101826;border-color:#26354d">' +
        '<video class="l5-video-player" id="l5-active-video" controls playsinline preload="metadata" poster="' + esc(sl.poster) + '" src="' + esc(sl.videoSrc) + '"></video>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">' +
          sl.chapters.map(function (c) {
            return '<button type="button" class="l5-tbtn" data-vseek="' + c[0] + '">▶ ' + esc(c[1]) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="l5-panel">' +
        '<h3 class="l5-panel-title">🎧 带着问题看视频（逐题抢答核对）</h3>' +
        sl.tasks.map(function (t, idx) {
          var k = idx + 1;
          var shown = isItemShown(sl, k);
          var ans = reveals[idx] || '';
          return '<div style="display:flex;flex-direction:column;gap:8px">' +
            '<div style="background:#f2f6fd;border-left:5px solid var(--l5-blue);border-radius:10px;padding:11px 15px;font-size:var(--l5-text-md);font-weight:700;line-height:1.48">' + esc(t) + '</div>' +
            (shown
              ? '<div class="l5-reveal-box' + (isJustNow(sl, k) ? ' l5-just-revealed' : '') + '" style="font-size:var(--l5-text-sm)">' + esc(ans) + '</div>'
              : '<div class="l5-reveal-placeholder" data-reveal-idx="' + k + '" style="padding:8px 14px">点击或按翻页笔核对第 ' + k + ' 题答案</div>') +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>';
  }

  function renderDialogueScene(sl) {
    var shown = isItemShown(sl, 1);
    var introHtml = sl.introBanner
      ? '<div class="l5-scene-intro">' +
          '<div class="l5-scene-intro-text">📖 ' + esc(sl.introBanner) + '</div>' +
          (sl.relationLine ? '<div class="l5-scene-rel">' + esc(sl.relationLine) + '</div>' : '') +
        '</div>'
      : '';
    return '<div class="l5-cols-2" style="grid-template-columns:60fr 40fr">' +
      '<div class="l5-panel' + (sl.introBanner ? ' tight-dlg' : '') + '">' +
        '<div class="l5-panel-title">' +
          '<span>课文对话精读</span>' +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="l5-voice-btn" data-action="play-scene">▶ 连续分角色朗读</button>' +
            '<button type="button" class="l5-voice-btn ' + (mutedRole ? 'playing' : '') + '" data-action="mute-role">' + (mutedRole ? '👁 恢复显示' : '🎭 遮住「' + esc(sl.muteTarget) + '」') + '</button>' +
          '</div>' +
        '</div>' +
        introHtml +
        '<div class="l5-dlg-list">' +
          sl.turns.map(function (t, idx) {
            var isMuted = mutedRole && t.sp === sl.muteTarget;
            return '<div class="l5-dlg-turn ' + (isMuted ? 'muted-role' : '') + '" data-turn-idx="' + idx + '">' +
              '<span class="l5-speaker-tag ' + (t.roleB ? 'role-b' : '') + '">' + esc(t.sp) + '</span>' +
              '<div class="l5-dlg-text l5-ruby-para compact">' + renderRuby(t.ruby, sl, false) + '</div>' +
              '<button type="button" class="l5-voice-btn" data-voice="' + esc(t.clip) + '">🔊</button>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="l5-panel soft-warm">' +
        '<h3 class="l5-panel-title">' + esc(sl.sideTitle) + '</h3>' +
        '<div style="font-size:var(--l5-text-md);line-height:1.62;white-space:pre-line;color:#182433;background:#ffffff;padding:14px 17px;border-radius:11px;border:1.5px solid #e4d8be">' + esc(sl.sidePrompt) + '</div>' +
        (shown
          ? '<div class="l5-reveal-box' + (isJustNow(sl, 1) ? ' l5-just-revealed' : '') + '" style="white-space:pre-line">' + esc(sl.reveal) + '</div>'
          : '<div class="l5-reveal-placeholder" data-reveal-idx="1">学生互动演练后 → 点击或按翻页笔出示教师总结</div>') +
      '</div>' +
    '</div>';
  }

  function renderProposalsScene(sl) {
    var layers = sl.reveals || [sl.reveal];
    var shownLayers = [];
    for (var i = 0; i < layers.length; i++) {
      if (isItemShown(sl, i + 1)) {
        shownLayers.push('<div class="' + (isJustNow(sl, i + 1) ? 'l5-just-revealed' : '') + '" style="padding:2px 0">' + esc(layers[i]) + '</div>');
      }
    }
    var remaining = layers.length - shownLayers.length;
    return '<div class="l5-cols-2" style="grid-template-columns:44fr 56fr">' +
      '<div class="l5-panel soft-warm">' +
        '<div class="l5-panel-title"><span>🎨 桌上的三套样稿（举手投票点＋1）</span><button type="button" class="l5-voice-btn" data-action="reset-votes" style="font-size:15px;padding:4px 10px">重置</button></div>' +
        '<img src="' + esc(sl.img) + '" alt="三套春季新品广告样稿彩图" style="width:100%;max-height:30vh;object-fit:contain;border-radius:10px;display:block;margin:0 auto">' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">' +
          sl.options.map(function (op, i) {
            return '<button type="button" data-vote="' + i + '" style="border:2px solid ' + (i === 2 ? '#167347' : '#cbd5e1') + ';background:' + (i === 2 ? '#f1faf5' : '#ffffff') + ';border-radius:10px;padding:10px;cursor:pointer;text-align:center">' +
              '<div style="font-size:17px;font-weight:800;color:#142842">' + esc(op.name) + '</div>' +
              '<div style="font-size:15px;color:#526071;margin:4px 0">' + esc(op.desc) + '</div>' +
              '<div style="font-size:19px;font-weight:800;color:var(--l5-cinnabar)">👍 ' + votes[i] + ' 票</div>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="l5-panel">' +
        '<div class="l5-dlg-list">' +
          sl.turns.map(function (t, idx) {
            return '<div class="l5-dlg-turn" data-turn-idx="' + idx + '">' +
              '<span class="l5-speaker-tag ' + (t.roleB ? 'role-b' : '') + '">' + esc(t.sp) + '</span>' +
              '<div class="l5-dlg-text l5-ruby-para compact">' + renderRuby(t.ruby, sl, false) + '</div>' +
              '<button type="button" class="l5-voice-btn" data-voice="' + esc(t.clip) + '">🔊</button>' +
            '</div>';
          }).join('') +
        '</div>' +
        (shownLayers.length > 0
          ? '<div class="l5-reveal-box" style="font-size:var(--l5-text-sm)"><strong>📌 吴经理回应的得体层次：</strong>' + shownLayers.join('') + '</div>'
          : '') +
        (remaining > 0
          ? '<div class="l5-reveal-placeholder" data-action="reveal-next" style="padding:8px 14px">点击或按翻页笔逐层拆解（第 ' + (shownLayers.length + 1) + '/' + layers.length + ' 层）</div>'
          : '') +
      '</div>' +
    '</div>';
  }

  function renderLijie(sl) {
    var jLen = sl.judges.length;
    var hasQas = Array.isArray(sl.qas) && sl.qas.length > 0;
    var rightColHtml = hasQas
      ? '<div class="l5-panel soft-blue l5-lijie-panel">' +
          '<h3 class="l5-panel-title">二、回答问题（全部 ' + sl.qas.length + ' 题 · 逐题核对）</h3>' +
          '<div class="l5-drill-list l5-lijie-list">' +
            sl.qas.map(function (q, idx) {
              var k = jLen + idx + 1;
              var shown = isItemShown(sl, k);
              return '<div class="l5-drill-item l5-lijie-item clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '">' +
                '<div class="l5-lijie-q">' + esc(q[0]) + '</div>' +
                (shown
                  ? '<div class="l5-lijie-ans">答：' + esc(q[1]) + '</div>'
                  : '<span class="l5-ans-pill l5-lijie-pill">点击/按翻页笔看第 ' + (idx + 1) + ' 题参考答案</span>') +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>'
      : '<div class="l5-panel soft-warm l5-lijie-panel">' +
          '<h3 class="l5-panel-title">' + esc(sl.sideCardTitle || '📌 课文事实核对图') + '</h3>' +
          (sl.sideCardImg ? '<img src="' + esc(sl.sideCardImg) + '" alt="课文事实图" style="width:100%;max-height:24vh;object-fit:contain;border-radius:10px;display:block;margin:0 auto">' : '') +
          '<div class="l5-fact-list">' +
            (sl.sideFacts || []).map(function (f) {
              return '<div class="l5-fact-row"><span class="l5-dual-badge">' + esc(f[0]) + '</span><span>' + esc(f[1]) + '</span></div>';
            }).join('') +
          '</div>' +
          (sl.sideTip ? '<div class="l5-bridge-bar">' + esc(sl.sideTip) + '</div>' : '') +
        '</div>';

    return '<div class="l5-cols-equal">' +
      '<div class="l5-panel l5-lijie-panel">' +
        '<h3 class="l5-panel-title">一、判断对错（全部 ' + jLen + ' 题 · 手势比 ✓ / ✗）</h3>' +
        '<div class="l5-drill-list l5-lijie-list">' +
          sl.judges.map(function (j, idx) {
            var k = idx + 1;
            var shown = isItemShown(sl, k);
            return '<div class="l5-drill-item l5-lijie-item clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '">' +
              '<div class="l5-lijie-q">' + esc(j[0]) + '</div>' +
              (shown
                ? '<div class="l5-lijie-ans">' + esc(j[1]) + '</div>'
                : '<span class="l5-ans-pill l5-lijie-pill">点击/按翻页笔看第 ' + k + ' 题</span>') +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      rightColHtml +
    '</div>';
  }

  function renderYydVs(sl) {
    return '<div style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="l5-vs-row">' +
        [sl.left, sl.right].map(function (side, idx) {
          return '<div class="l5-vs-box ' + (idx === 1 ? 'right' : '') + '">' +
            '<div class="l5-vs-word">' + esc(side.word) + '</div>' +
            '<div class="l5-vs-rule">' + esc(side.rule) + '</div>' +
            '<div class="l5-tag-row">' +
              (side.ok || []).map(function (x) { return '<span class="l5-ex-chip ok">✓ ' + esc(x) + '</span>'; }).join('') +
              (side.bad || []).map(function (x) { return '<span class="l5-ex-chip bad">' + esc(x) + '</span>'; }).join('') +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="l5-panel soft-warm">' +
        '<div class="l5-panel-title"><span>✏️ 课本「即学即用」当堂检验（逐题核对）</span></div>' +
        '<div class="l5-drill-list">' +
          sl.drills.map(function (d, idx) {
            var k = idx + 1;
            var shown = isItemShown(sl, k);
            return '<div class="l5-drill-item clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '">' +
              '<span>' + esc(d[0]) + '</span>' +
              '<span class="l5-ans-pill ' + (shown ? 'shown' : '') + '">' + (shown ? '✓ ' + esc(d[1]) : '点击/按翻页笔看第 ' + k + ' 题') + '</span>' +
              (shown && d[2] ? '<div class="l5-drill-note">' + esc(d[2]) + '</div>' : '') +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function highlightKws(text, kws) {
    var html = esc(text);
    if (!Array.isArray(kws) || !kws.length) return html;
    var sorted = kws.slice().sort(function (a, b) { return b.length - a.length; });
    var pat = new RegExp('(' + sorted.map(function (w) { return esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'g');
    return html.replace(pat, '<strong class="l5-kw-hl">$1</strong>');
  }

  function replaceBlanksInline(lineStr, ansVal, shown, numLabel) {
    var s = esc(lineStr);
    if (!/_{2,}/.test(s)) return s;
    var ansArr = Array.isArray(ansVal) ? ansVal : [ansVal];
    var bi = 0;
    return s.replace(/_{2,}\s*([。！？，、；：]?)/g, function (_, punc) {
      var thisAns = ansArr[Math.min(bi, ansArr.length - 1)];
      bi++;
      var inner = shown
        ? '<span class="l5-inline-ans">' + esc(thisAns) + '</span>'
        : '<span class="l5-inline-blank">（ ' + numLabel + ' ）</span>';
      return punc ? '<span class="l5-keep-punc">' + inner + punc + '</span>' : inner;
    });
  }

  /* 单语言点忠实教材左右讲练模板（左：原句＋完整解读＋全部教材例句；右：全部即学即用逐题核对＋速记） */
  function renderYydSingle(sl) {
    var exGroups = sl.exampleGroups || [{ label: '📖 教材例句', items: sl.examples || [] }];
    var isCompactEx = !!sl.compactExamples;
    return '<div class="l5-cols-2" style="grid-template-columns:54fr 46fr">' +
      '<div class="l5-panel l5-dual-card theme-blue' + (isCompactEx ? ' compact-ex' : '') + '">' +
        '<div class="l5-dual-head">' +
          '<div class="l5-dual-title">' + esc(sl.pointTitle) + '</div>' +
          '<div class="l5-dual-origin">原句：' + highlightKws(sl.origin, sl.hl) + '</div>' +
        '</div>' +
        '<div class="l5-dual-rules">' +
          sl.rules.map(function (r) {
            return '<div class="l5-dual-rule-row"><span class="l5-dual-badge">' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>';
          }).join('') +
        '</div>' +
        exGroups.map(function (grp) {
          var gridCls = grp.grid2 ? ' grid-2' : '';
          return '<div class="l5-dual-examples' + gridCls + '">' +
            '<div class="l5-dual-subhead">' + esc(grp.label) + '</div>' +
            '<div class="l5-ex-items">' +
              grp.items.map(function (ex, ei) {
                return '<div class="l5-dual-ex-line"><span class="l5-dual-ex-no">' + (ei + 1) + '.</span><span>' + highlightKws(ex, sl.hl) + '</span></div>';
              }).join('') +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="l5-panel soft-warm l5-dual-card theme-green">' +
        '<div class="l5-dual-head">' +
          '<div class="l5-dual-title">✏️ ' + esc(sl.drillTitle) + '</div>' +
        '</div>' +
        (sl.drillLead ? '<div class="l5-dual-origin" style="background:#eef7f1;border-color:#bfe4ce;color:#14532d">' + esc(sl.drillLead) + '</div>' : '') +
        '<div class="l5-dual-drills">' +
          sl.drills.map(function (d, di) {
            var k = di + 1;
            var shown = isItemShown(sl, k);
            var lines = d.lines || [d[0]];
            var ans = d.ans !== undefined ? d.ans : d[1];
            var note = d.note !== undefined ? d.note : d[2];
            var linesHtml = lines.map(function (ln) {
              return '<div class="l5-dual-dline">' + replaceBlanksInline(ln, ans, shown, di + 1) + '</div>';
            }).join('');
            return '<div class="l5-dual-dcard l5-single-dcard clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '" title="点击单独揭晓/隐藏第 ' + k + ' 题">' +
              linesHtml +
              (shown && note ? '<div class="l5-drill-note">' + esc(note) + '</div>' : '') +
            '</div>';
          }).join('') +
        '</div>' +
        (sl.tip ? '<div class="l5-bridge-bar" style="margin-top:2px">' + esc(sl.tip) + '</div>' : '') +
      '</div>' +
    '</div>';
  }

  /* 双语言点并列讲练合一模板（完整涵盖教材解读、例句与即学即用） */
  function renderYydDual(sl) {
    var seq = 0;
    return '<div class="l5-cols-equal">' +
      sl.blocks.map(function (blk) {
        var isGreen = blk.theme === 'green';
        var exGridCls = blk.exGrid ? ' grid-2' : '';
        var hasExamples = Array.isArray(blk.examples) && blk.examples.length > 0;
        var hasDrills = Array.isArray(blk.drills) && blk.drills.length > 0;
        var hasWordFamily = Array.isArray(blk.wordFamily) && blk.wordFamily.length > 0;
        return '<div class="l5-panel l5-dual-card ' + (isGreen ? 'theme-green' : 'theme-blue') + (blk.compact ? ' compact-ex' : '') + '">' +
          '<div class="l5-dual-head">' +
            '<div class="l5-dual-title">' + esc(blk.title) + '</div>' +
            '<div class="l5-dual-origin">原句：' + highlightKws(blk.origin, blk.hl) + '</div>' +
          '</div>' +
          '<div class="l5-dual-rules">' +
            blk.rules.map(function (r) {
              return '<div class="l5-dual-rule-row"><span class="l5-dual-badge">' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>';
            }).join('') +
          '</div>' +
          (hasWordFamily
            ? '<div class="l5-dual-examples">' +
                '<div class="l5-dual-subhead">📖 ' + esc(blk.wordFamilyTitle || '教材构词示例') + '</div>' +
                '<div class="l5-wf-grid">' +
                  blk.wordFamily.map(function (wf) {
                    return '<div class="l5-wf-chip"><strong>' + highlightKws(wf[0], blk.hl) + '</strong><span class="l5-wf-py l5-py-line">' + esc(wf[1]) + '</span><span class="l5-wf-gloss">' + esc(wf[2]) + '</span></div>';
                  }).join('') +
                '</div>' +
              '</div>'
            : '') +
          (hasExamples
            ? '<div class="l5-dual-examples' + exGridCls + '">' +
                '<div class="l5-dual-subhead">📖 教材例句</div>' +
                '<div class="l5-ex-items">' +
                  blk.examples.map(function (ex, ei) {
                    return '<div class="l5-dual-ex-line"><span class="l5-dual-ex-no">' + (ei + 1) + '.</span><span>' + highlightKws(ex, blk.hl) + '</span></div>';
                  }).join('') +
                '</div>' +
              '</div>'
            : '') +
          (hasDrills
            ? '<div class="l5-dual-drills">' +
                '<div class="l5-dual-subhead">✏️ ' + esc(blk.drillTitle) + '</div>' +
                (blk.drillLead ? '<div class="l5-dual-origin" style="background:#eef7f1;border-color:#bfe4ce;color:#14532d">' + esc(blk.drillLead) + '</div>' : '') +
                blk.drills.map(function (d, di) {
                  seq++;
                  var k = seq;
                  var shown = isItemShown(sl, k);
                  var linesHtml = d.lines.map(function (ln) {
                    return '<div class="l5-dual-dline">' + replaceBlanksInline(ln, d.ans, shown, di + 1) + '</div>';
                  }).join('');
                  return '<div class="l5-dual-dcard clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '" title="点击单独揭晓/隐藏此题">' +
                    linesHtml +
                    (shown && d.note ? '<div class="l5-drill-note">' + esc(d.note) + '</div>' : '') +
                  '</div>';
                }).join('') +
              '</div>'
            : '') +
          (blk.tip ? '<div class="l5-bridge-bar">' + esc(blk.tip) + '</div>' : '') +
        '</div>';
      }).join('') +
    '</div>';
  }

  /* 课后/综合练习：词语连线（逐组揭晓/点击配对） + 连词成句（逐题揭晓） */
  function renderMatchAndOrder(sl) {
    var ms = ensureMatchState(sl);
    var pLen = sl.pairs.length;
    var donePairs = [];
    for (var pi = 0; pi < pLen; pi++) {
      var p = sl.pairs[pi];
      if (ms.matchedL[p[0]] && ms.matchedR[p[1]]) {
        donePairs.push(esc(p[0] + '—' + p[1]));
      }
    }
    var doneCount = donePairs.length;

    return '<div class="l5-cols-2" style="grid-template-columns:46fr 54fr">' +
      '<div class="l5-panel soft-blue">' +
        '<div class="l5-panel-title">' +
          '<span>' + esc(sl.matchTitle) + '</span>' +
          '<button type="button" class="l5-voice-btn" data-action="reset-match" style="font-size:15px;padding:4px 10px">重置（已配 ' + doneCount + '/' + pLen + '）</button>' +
        '</div>' +
        '<div class="l5-match-grid">' +
          '<div class="l5-match-col">' +
            ms.left.map(function (w) {
              var cls = ms.matchedL[w] ? 'matched' : (ms.pickedL === w ? 'picked' : '');
              return '<button type="button" class="l5-match-btn ' + cls + '" data-match-side="L" data-match-word="' + esc(w) + '">' + esc(w) + (ms.matchedL[w] ? ' ✓' : '') + '</button>';
            }).join('') +
          '</div>' +
          '<div class="l5-match-col">' +
            ms.right.map(function (w) {
              var cls = ms.matchedR[w] ? 'matched' : (ms.pickedR === w ? 'picked' : '');
              return '<button type="button" class="l5-match-btn ' + cls + '" data-match-side="R" data-match-word="' + esc(w) + '">' + esc(w) + (ms.matchedR[w] ? ' ✓' : '') + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        (doneCount > 0
          ? '<div class="l5-reveal-box" style="font-size:var(--l5-text-sm)"><strong>已配对（' + doneCount + '/' + pLen + '）：</strong>' + donePairs.join('　·　') + (doneCount === pLen && sl.matchNote ? '<div class="l5-sub-note">' + esc(sl.matchNote) + '</div>' : '') + '</div>'
          : '<div class="l5-reveal-placeholder" data-action="reveal-next">点击左右词语配对 · 或按翻页笔逐组揭晓（1/' + pLen + '）</div>') +
      '</div>' +
      '<div class="l5-panel soft-warm">' +
        '<h3 class="l5-panel-title">' + esc(sl.orderTitle) + '</h3>' +
        '<div class="l5-drill-list">' +
          sl.orders.map(function (o, idx) {
            var k = pLen + idx + 1;
            var shown = isItemShown(sl, k);
            return '<div class="l5-drill-item l5-order-item clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '">' +
              '<div style="font-weight:700;color:#182940">' + esc(o[0]) + '</div>' +
              (shown
                ? '<div style="color:var(--l5-green);font-weight:800">✓ ' + esc(o[1]) + '</div>' + (o[2] ? '<div class="l5-drill-note">' + esc(o[2]) + '</div>' : '')
                : '<span class="l5-ans-pill">点击/按翻页笔核对第 ' + (idx + 1) + ' 题语序</span>') +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* 课后/综合练习：选词填空（支持 7–10 题、支持单题多空，严格逐题揭晓！） */
  function renderFill10(sl) {
    var total = sl.items.length;
    var done = shownCount(sl);
    var half = Math.ceil(total / 2);
    var leftItems = sl.items.slice(0, half);
    var rightItems = sl.items.slice(half);

    function renderCol(list, offset) {
      return '<div class="l5-drill-list">' +
        list.map(function (it, idx) {
          var k = offset + idx + 1;
          var shown = isItemShown(sl, k);
          var textHtml = replaceBlanksInline(it[0], it[1], shown, k);
          return '<div class="l5-drill-item clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '" style="font-size:clamp(19px,1.42vw,23px)" title="点击单独揭晓/隐藏第 ' + k + ' 题"><span>' + textHtml + '</span></div>';
        }).join('') +
      '</div>';
    }

    return '<div style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="l5-bank-strip">' +
        '<span style="font-size:18px;font-weight:800;color:#0f2b52">备选词（' + sl.bank.length + '个）：</span>' +
        sl.bank.map(function (w) { return '<span class="l5-bank-chip">' + esc(w) + '</span>'; }).join('') +
        '<div style="margin-left:auto;display:flex;gap:6px">' +
          (done < total
            ? '<button type="button" class="l5-voice-btn" data-action="reveal-next">✓ 揭晓第 ' + (done + 1) + '/' + total + ' 题</button>'
            : '') +
          (done > 0
            ? '<button type="button" class="l5-voice-btn" data-action="reset-reveals">重置</button>'
            : '') +
        '</div>' +
      '</div>' +
      '<div class="l5-cols-equal">' +
        '<div class="l5-panel">' + renderCol(leftItems, 0) + '</div>' +
        '<div class="l5-panel">' + renderCol(rightItems, half) + '</div>' +
      '</div>' +
    '</div>';
  }

  /* 课后/综合练习：完成对话（逐空内联揭晓，点击任意空可单独揭晓） */
  function renderCompleteDlg(sl) {
    var total = sl.maxStep || 0;
    var done = shownCount(sl);
    var blankSeq = 0;

    var firstSp = (sl.lines && sl.lines[0]) ? sl.lines[0][0] : 'A';
    return '<div class="l5-panel" style="max-width:1360px;width:100%;margin:0 auto">' +
      '<div class="l5-panel-title">' +
        '<span>两人分角色补全对话（点击单空或按翻页笔逐空核对，已揭晓 ' + done + '/' + total + ' 空）</span>' +
        '<div style="display:flex;gap:8px">' +
          (done < total
            ? '<button type="button" class="l5-voice-btn" data-action="reveal-next">✓ 揭晓第 ' + (done + 1) + '/' + total + ' 空</button>'
            : '') +
          (done > 0
            ? '<button type="button" class="l5-voice-btn" data-action="reset-reveals">重置</button>'
            : '') +
        '</div>' +
      '</div>' +
      '<div class="l5-cdlg-list">' +
        sl.lines.map(function (ln) {
          var sp = ln[0], txt = ln[1], ansSpec = ln[2];
          var ansArr = Array.isArray(ansSpec) ? ansSpec : (ansSpec ? [ansSpec] : []);
          var lineJust = false;
          var localIdx = 0;
          var bodyHtml = esc(txt).replace(/_{3,}/g, function () {
            if (localIdx >= ansArr.length) return '________';
            var thisAns = ansArr[localIdx++];
            blankSeq++;
            var k = blankSeq;
            if (isItemShown(sl, k)) {
              if (isJustNow(sl, k)) lineJust = true;
              return '<span class="l5-inline-ans" data-reveal-idx="' + k + '" style="cursor:pointer" title="点击可隐藏第 ' + k + ' 空">' + esc(thisAns) + '</span>';
            }
            return '<span class="l5-inline-blank" data-reveal-idx="' + k + '" title="点击单独揭晓第 ' + k + ' 空">（第 ' + k + ' 空 · 点击核对）</span>';
          });
          return '<div class="l5-cdlg-turn' + (lineJust ? ' l5-just-revealed' : '') + '">' +
            '<span class="l5-speaker-tag ' + (sp !== firstSp ? 'role-b' : '') + '" style="font-size:16px;padding:3px 6px">' + esc(sp) + '</span>' +
            '<div class="l5-dlg-text" style="font-size:clamp(18px,1.38vw,22px);line-height:1.46">' + bodyHtml + '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>';
  }

  function renderPicSpeaking(sl) {
    var cardsHtml = '<div class="l5-cols-3">' +
      sl.cards.map(function (c, idx) {
        var k = idx + 1;
        var shown = isItemShown(sl, k);
        return '<div class="l5-panel l5-pic-card">' +
          '<img class="l5-fig-img" src="' + esc(c.img) + '" alt="' + esc(c.title) + '">' +
          '<div style="font-size:clamp(18px,1.42vw,22px);font-weight:800;color:var(--l5-blue-deep);text-align:center;line-height:1.35">' + esc(c.title) + '</div>' +
          '<div style="font-size:var(--l5-text-sm);color:var(--l5-cinnabar);font-weight:700;line-height:1.42">' + esc(c.task) + '</div>' +
          (c.tips ? '<div class="l5-pic-tips">💡 拓展建议用词：' + esc(c.tips) + '</div>' : '') +
          (shown
            ? '<div class="l5-reveal-box' + (isJustNow(sl, k) ? ' l5-just-revealed' : '') + '" style="font-size:var(--l5-text-sm);padding:9px 13px"><strong>参考表达：</strong>' + esc(c.sample) + '</div>'
            : '<div class="l5-reveal-placeholder" data-reveal-idx="' + k + '" style="padding:9px 12px">请同学看图说完 → 点击/按翻页笔看图 ' + k + ' 示范</div>') +
        '</div>';
      }).join('') +
    '</div>';
    if (!sl.promptBar) return cardsHtml;
    return '<div class="l5-prompt-strip">📖 ' + esc(sl.promptBar) + '</div>' + cardsHtml;
  }

  function renderReadingPara(sl) {
    var shown = isItemShown(sl, 1);
    return '<div class="l5-cols-2" style="grid-template-columns:60fr 40fr">' +
      '<div class="l5-panel">' +
        '<div class="l5-panel-title">' +
          '<span>课文原文精读</span>' +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="l5-voice-btn" data-voice="' + esc(sl.clip) + '">🔊 慢速朗读本段</button>' +
            (sl.clip2 ? '<button type="button" class="l5-voice-btn" data-voice="' + esc(sl.clip2) + '">🔊 朗读下一段</button>' : '') +
          '</div>' +
        '</div>' +
        sl.paraBlocks.map(function (blk) {
          return '<div style="background:#faf9f5;border:1px solid #e6dfd1;border-radius:12px;padding:12px 16px">' +
            '<div style="font-size:16px;font-weight:800;color:var(--l5-blue);margin-bottom:4px">【' + esc(blk.label) + '】</div>' +
            '<div class="l5-ruby-para">' + renderRuby(blk.ruby, sl, false) + '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="l5-panel soft-blue">' +
        (sl.img ? '<img src="' + esc(sl.img) + '" alt="课文核心隐喻彩图" style="width:100%;max-height:25vh;object-fit:contain;border-radius:10px;display:block;margin:0 auto">' : '') +
        '<div class="l5-task-box">' +
          '<div class="l5-task-head" style="white-space:pre-line">' + esc(sl.question) + '</div>' +
          (shown
            ? '<div class="l5-reveal-box' + (isJustNow(sl, 1) ? ' l5-just-revealed' : '') + '">' + esc(sl.reveal) + '</div>'
            : '<div class="l5-reveal-placeholder" data-reveal-idx="1">学生发言讨论后 → 点击或按翻页笔紧贴出示小结</div>') +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderRoleplay(sl) {
    var reveals = sl.reveals || [sl.reveal];
    var shownParts = [];
    for (var i = 0; i < reveals.length; i++) {
      var k = i + 1;
      if (isItemShown(sl, k)) {
        shownParts.push('<div class="l5-reveal-box' + (isJustNow(sl, k) ? ' l5-just-revealed' : '') + '" style="font-size:var(--l5-text-sm)">' + esc(reveals[i]) + '</div>');
      } else {
        shownParts.push('<div class="l5-reveal-placeholder" data-reveal-idx="' + k + '" style="padding:9px 14px">点击或按翻页笔出示第 ' + k + ' 位角色点评示范</div>');
      }
    }
    return '<div class="l5-cols-2" style="grid-template-columns:38fr 62fr">' +
      '<div class="l5-panel soft-warm center-media">' +
        '<img src="' + esc(sl.fig) + '" alt="进门见客户正忙全彩图" style="width:100%;max-height:42vh;object-fit:contain;border-radius:12px">' +
        '<div style="font-size:var(--l5-text-sm);font-weight:700;color:#243447;line-height:1.5;text-align:center">' + esc(sl.figCaption) + '</div>' +
      '</div>' +
      '<div class="l5-panel">' +
        (sl.taskNote ? '<div class="l5-prompt-strip" style="margin:0">🎭 ' + esc(sl.taskNote) + '</div>' : '') +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">' +
          '<div style="background:#eef5fd;border:2px solid #bdd3f0;border-radius:12px;padding:14px 16px;font-size:var(--l5-text-sm);line-height:1.55;white-space:pre-line">' + esc(sl.roleA) + '</div>' +
          '<div style="background:#effaf3;border:2px solid #b8e2c8;border-radius:12px;padding:14px 16px;font-size:var(--l5-text-sm);line-height:1.55;white-space:pre-line">' + esc(sl.roleB) + '</div>' +
        '</div>' +
        shownParts.join('') +
      '</div>' +
    '</div>';
  }

  function renderBcardFinal(sl) {
    var p = Object.assign({}, sl.presets[bcardPreset]);
    if (bcardPreset === 'student') p.name = customStudentName;
    var introShown = isItemShown(sl, 1);
    var colsHtml = '<div class="l5-cols-equal">' +
      '<div class="l5-panel soft-warm">' +
        '<div class="l5-panel-title">' +
          '<span>双语商务名片示范</span>' +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="l5-voice-btn ' + (bcardPreset === 'wu' ? 'playing' : '') + '" data-bcp="wu">吴云经理</button>' +
            '<button type="button" class="l5-voice-btn ' + (bcardPreset === 'student' ? 'playing' : '') + '" data-bcp="student">留学生自创</button>' +
            '<button type="button" class="l5-voice-btn" data-action="flip-bcard">🔄 翻中/英文面</button>' +
          '</div>' +
        '</div>' +
        '<div data-action="flip-bcard" style="cursor:pointer;background:linear-gradient(135deg,#183661,#26538f);color:#fff;border-radius:16px;padding:24px 28px;min-height:230px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 10px 24px rgba(20,53,98,0.2)">' +
          (!bcardFlipped ? (
            '<div style="font-size:21px;opacity:0.92;font-weight:600">' + esc(p.company) + '</div>' +
            '<div><div style="font-size:36px;font-weight:800;letter-spacing:3px">' + esc(p.name) + '</div>' +
            '<div style="font-size:21px;color:#f5d38e;margin-top:4px;font-weight:700">' + esc(p.role) + '</div></div>' +
            '<div style="font-size:17px;opacity:0.9;border-top:1px solid rgba(255,255,255,0.25);padding-top:10px">电话：' + esc(p.tel) + '　|　' + esc(p.email) + '<br>地址：' + esc(p.addr) + '</div>'
          ) : (
            '<div style="font-size:21px;opacity:0.92;font-weight:700">' + esc(p.enCompany) + '</div>' +
            '<div><div style="font-size:32px;font-weight:800">' + esc(p.enName) + '</div>' +
            '<div style="font-size:20px;color:#f5d38e;margin-top:4px;font-weight:700">' + esc(p.enRole) + '</div></div>' +
            '<div style="font-size:17px;opacity:0.9;border-top:1px solid rgba(255,255,255,0.25);padding-top:10px">Tel: ' + esc(p.tel) + ' · ' + esc(p.email) + '</div>'
          )) +
        '</div>' +
        (bcardPreset === 'student'
          ? '<div style="display:flex;align-items:center;gap:10px"><span style="font-size:18px;font-weight:700">现场输入学生姓名：</span><input id="l5-stu-name" value="' + esc(customStudentName) + '" style="font-size:19px;padding:6px 12px;border:1.5px solid #94a3b8;border-radius:8px;flex:1"></div>'
          : '<div style="font-size:17px;color:#526071">点击名片可翻转查看英文背面；点“留学生自创”可当场填入学生中文名。</div>') +
      '</div>' +
      '<div class="l5-panel">' +
        '<h3 class="l5-panel-title">🗣️ 根据名片作 30 秒口头介绍</h3>' +
        (introShown
          ? '<div class="l5-reveal-box' + (isJustNow(sl, 1) ? ' l5-just-revealed' : '') + '" style="font-size:var(--l5-text-md);line-height:1.65">' + esc(p.intro) + '</div>'
          : '<div class="l5-reveal-placeholder" data-reveal-idx="1">请同学先看左图名片做 30 秒口头介绍 → 点击或按翻页笔出示参考范文</div>') +
        '<div style="background:#fff6e8;border:2px solid #eab354;border-radius:14px;padding:16px 20px;display:flex;align-items:center;justify-content:space-between;gap:14px">' +
          '<div>' +
            '<div style="font-size:22px;font-weight:800;color:#8a3509">🏆 全课学完 · 开启第五课五关课堂闯关！</div>' +
            '<div style="font-size:17px;color:#78350f;margin-top:4px">生词闯关 · 句型与语法 · 课文理解 · 拜访用语 · 说得出（含抽人与积分榜）</div>' +
          '</div>' +
          '<button type="button" class="l5-nav-btn primary" data-action="open-game" style="background:#c54f2d;border-color:#c54f2d;font-size:20px;padding:10px 22px;white-space:nowrap">进入课堂闯关 →</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    if (!sl.promptBar) return colsHtml;
    return '<div class="l5-prompt-strip">📝 ' + esc(sl.promptBar) + '</div>' + colsHtml;
  }

  /* 交互式日程排程写作页（适用于第六课 课后练习五“看谁写得好 · 日程表”） */
  function renderScheduleBuilder(sl) {
    var colsHtml = '<div class="l5-cols-2" style="grid-template-columns:44fr 56fr">' +
      '<div class="l5-panel soft-warm">' +
        '<h3 class="l5-panel-title">' + esc(sl.leftTitle || '📋 四项待排活动与排程原则') + '</h3>' +
        (sl.img ? '<img src="' + esc(sl.img) + '" alt="日程安排场景彩图" style="width:100%;max-height:24vh;object-fit:cover;border-radius:11px;border:1px solid #e2dac8">' : '') +
        '<div class="l5-wf-grid">' +
          (sl.activities || []).map(function (a, i) {
            return '<div class="l5-wf-chip"><strong>' + (i + 1) + '. ' + esc(a[0]) + '</strong><span class="l5-wf-gloss">' + esc(a[1]) + '</span></div>';
          }).join('') +
        '</div>' +
        (sl.principles ? '<div class="l5-bridge-bar">' + esc(sl.principles) + '</div>' : '') +
      '</div>' +
      '<div class="l5-panel soft-blue">' +
        '<h3 class="l5-panel-title">🗓️ ' + esc(sl.rightTitle || '总经理一日日程表（逐时段揭晓示范）') + '</h3>' +
        '<div class="l5-drill-list">' +
          (sl.slots || []).map(function (slot, idx) {
            var k = idx + 1;
            var shown = isItemShown(sl, k);
            return '<div class="l5-drill-item l5-order-item clickable' + (isJustNow(sl, k) ? ' just-now' : '') + '" data-reveal-idx="' + k + '">' +
              '<div style="display:flex;align-items:center;gap:10px;width:100%">' +
                '<span class="l5-dual-badge" style="font-size:16px;padding:3px 10px">' + esc(slot.time) + '</span>' +
                (shown
                  ? '<strong style="color:#0f2b52;font-size:clamp(18px,1.4vw,22px)">' + esc(slot.event) + '</strong>'
                  : '<span class="l5-ans-pill">点击/按翻页笔看此时段安排</span>') +
              '</div>' +
              (shown && slot.reason ? '<div class="l5-drill-note">💡 安排理由：' + esc(slot.reason) + '</div>' : '') +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div>';
    if (!sl.promptBar) return colsHtml;
    return '<div class="l5-prompt-strip">📝 ' + esc(sl.promptBar) + '</div>' + colsHtml;
  }

  /* 通用应用文写作＋课堂闯关收尾页（适用于第六课 综合练习六“代写通知”及后续课次） */
  function renderWritingFinal(sl) {
    var deck = getDeck();
    var steps = sl.sampleSteps || [sl.sampleText];
    var shownParts = [];
    for (var i = 0; i < steps.length; i++) {
      var k = i + 1;
      var isSign = (i === steps.length - 1 && steps.length >= 2 && sl.lastSignoff !== false);
      if (isItemShown(sl, k)) {
        shownParts.push('<div class="l5-notice-block' + (isSign ? ' signoff' : '') + (isJustNow(sl, k) ? ' l5-just-revealed' : '') + '">' + esc(steps[i]) + '</div>');
      } else {
        shownParts.push('<div class="l5-reveal-placeholder" data-reveal-idx="' + k + '" style="padding:8px 14px">点击/按翻页笔出示第 ' + k + ' 部分范文</div>');
      }
    }
    var colsHtml = '<div class="l5-cols-2" style="grid-template-columns:44fr 56fr">' +
      '<div class="l5-panel soft-warm l5-writing-panel">' +
        '<h3 class="l5-panel-title">' + esc(sl.leftTitle || '📐 商务应用文写作五要素') + '</h3>' +
        '<div class="l5-fact-list">' +
          (sl.elements || []).map(function (el) {
            return '<div class="l5-fact-row"><span class="l5-dual-badge">' + esc(el[0]) + '</span><span>' + esc(el[1]) + '</span></div>';
          }).join('') +
        '</div>' +
        (sl.tip ? '<div class="l5-bridge-bar">' + esc(sl.tip) + '</div>' : '') +
      '</div>' +
      '<div class="l5-panel l5-writing-panel">' +
        '<h3 class="l5-panel-title">' + esc(sl.rightTitle || '✍️ 参考范文（逐段核对格式与语气）') + '</h3>' +
        '<div class="l5-notice-paper">' +
          (sl.docTitle ? '<div class="l5-notice-title">' + esc(sl.docTitle) + '</div>' : '') +
          shownParts.join('') +
        '</div>' +
        '<div class="l5-writing-game-box">' +
          '<div>' +
            '<div style="font-size:clamp(18px,1.45vw,21px);font-weight:800;color:#8a3509">' + esc((deck && deck.gameTitle) || '🏆 全课学完 · 开启五关课堂闯关！') + '</div>' +
            '<div style="font-size:clamp(14px,1.08vw,16px);color:#78350f;margin-top:2px">' + esc((deck && deck.gameSub) || '生词闯关 · 句型与语法 · 课文理解 · 场景用语 · 说得出') + '</div>' +
          '</div>' +
          '<button type="button" class="l5-nav-btn primary" data-action="open-game" style="background:#c54f2d;border-color:#c54f2d;font-size:clamp(16px,1.3vw,19px);padding:8px 18px;white-space:nowrap">进入课堂闯关 →</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    if (!sl.promptBar) return colsHtml;
    return '<div class="l5-prompt-strip">📝 ' + esc(sl.promptBar) + '</div>' + colsHtml;
  }

  function renderSlideContent(sl) {
    switch (sl.kind) {
      case 'cover': return renderCover(sl);
      case 'daodu': return renderDaodu(sl);
      case 'hexin': return renderHexin(sl);
      case 'vocab_story': return renderVocabStory(sl);
      case 'video_task': return renderVideoTask(sl);
      case 'dialogue_scene': return renderDialogueScene(sl);
      case 'proposals_scene': return renderProposalsScene(sl);
      case 'lijie': return renderLijie(sl);
      case 'yyd_vs': return renderYydVs(sl);
      case 'yyd_single': return renderYydSingle(sl);
      case 'yyd_dual': return renderYydDual(sl);
      case 'match_and_order': return renderMatchAndOrder(sl);
      case 'fill_10': return renderFill10(sl);
      case 'complete_dlg': return renderCompleteDlg(sl);
      case 'pic_speaking': return renderPicSpeaking(sl);
      case 'reading_para': return renderReadingPara(sl);
      case 'roleplay': return renderRoleplay(sl);
      case 'schedule_builder': return renderScheduleBuilder(sl);
      case 'writing_final': return renderWritingFinal(sl);
      case 'bcard_final': return renderBcardFinal(sl);
      default: return '';
    }
  }

  /* ==================== 主舞台挂载与刷新 ==================== */

  function renderDeck() {
    var s = bookState();
    var main = document.getElementById('main');
    if (!main) return;

    var existing = document.getElementById('l5-deck-root');
    var existingBanner = document.getElementById('l5-enter-banner');
    var deck = (s.view === 'lesson') ? getDeck(s.lesson) : null;

    if (!deck) {
      document.body.classList.remove('l5-deck-active');
      if (existing) existing.remove();
      if (existingBanner) existingBanner.remove();
      stopAudio();
      if (trialRunning) stopTrial();
      return;
    }

    if (activeLessonId !== s.lesson) {
      stopAudio();
      if (trialRunning) stopTrial();
      activeLessonId = s.lesson;
      mutedRole = false;
      lastRevealKey = '';
      if (slideIdxMap[activeLessonId] === undefined) {
        setSlideIdx(activeLessonId, slideIndexForSection(s.section, activeLessonId));
      }
    }

    var slides = deck.slides;
    var slideIdx = getSlideIdx(activeLessonId);
    if (slideIdx >= slides.length) { slideIdx = 0; setSlideIdx(activeLessonId, 0); }

    if (!isDeckActive(activeLessonId)) {
      document.body.classList.remove('l5-deck-active');
      if (existing) existing.remove();
      var head = main.querySelector('.lesson-head');
      if (head && !existingBanner) {
        var ban = document.createElement('div');
        ban.id = 'l5-enter-banner';
        ban.className = 'l5-enter-deck-banner';
        var banTitle = deck.bannerTitle || ((deck.brand || ('第' + activeLessonId + '课')) + '大教室全屏翻页课件已就绪（共 ' + slides.length + ' 页 · 音节留空标音 · 逐题揭晓 · 千问语音）');
        ban.innerHTML = '<div><strong>📺 ' + esc(banTitle) + '</strong><div style="font-size:15px;opacity:0.9;margin-top:3px">无线翻页笔按一下逐条揭晓答案，全彩插图与课堂闯关一键直达</div></div>' +
          '<button type="button" id="l5-reenter-btn">进入大屏翻页授课模式</button>';
        head.after(ban);
        ban.querySelector('#l5-reenter-btn').onclick = function () {
          setDeckActive(activeLessonId, true);
          var targetIdx = slideIndexForSection(bookState().section, activeLessonId);
          setSlideIdx(activeLessonId, targetIdx);
          stepIdx = shownCount(slides[targetIdx]);
          renderDeck();
        };
      }
      return;
    }

    if (existingBanner) existingBanner.remove();
    document.body.classList.add('l5-deck-active');
    document.body.classList.toggle('l5-no-en', !showEn);
    document.body.classList.toggle('l5-no-py', !showPy);
    main.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    var wbCanvas = main.querySelector('.wb-whiteboard');
    if (wbCanvas && wbCanvas.offsetHeight > window.innerHeight + 4) {
      wbCanvas.style.height = '0px';
      window.dispatchEvent(new Event('resize'));
    }
    requestAnimationFrame(function () {
      if (isDeckActive(activeLessonId) && document.body.classList.contains('l5-deck-active')) {
        main.scrollTop = 0;
      }
    });

    var sl = slides[slideIdx] || slides[0];
    var pct = ((slideIdx + 1) / slides.length * 100).toFixed(1);
    var maxS = sl.maxStep || 0;
    var doneS = shownCount(sl);
    stepIdx = doneS;

    var root = existing;
    if (!root) {
      root = document.createElement('div');
      root.id = 'l5-deck-root';
      root.className = 'l5-deck';
      main.prepend(root);
      bindDeckEvents(root);
    }

    var nextLabel;
    if (doneS < maxS) {
      if (sl.kind === 'vocab_story') {
        nextLabel = doneS === 0
          ? '🕳️ 挖空复述 ↓'
          : '✨ 核对第 ' + doneS + '/' + (maxS - 1) + ' 空 ↓';
      } else if (maxS === 1) {
        nextLabel = '✨ 揭晓答案 ↓';
      } else {
        nextLabel = '✨ 揭晓第 ' + (doneS + 1) + '/' + maxS + ' 项 ↓';
      }
    } else {
      nextLabel = '下一页 ▶';
    }

    var brandLabel = deck.brand || '第五课 · 会见客户';
    root.innerHTML =
      '<nav class="l5-topbar" aria-label="' + esc(brandLabel) + '翻页课件导航">' +
        '<div class="l5-brand"><span>' + esc(brandLabel) + '</span><span class="l5-page-badge">' + (slideIdx + 1) + ' / ' + slides.length + '</span></div>' +
        '<div class="l5-chapters">' +
          deck.chapters.map(function (c) {
            return '<button type="button" class="l5-chap-btn ' + (sl.chap === c.id ? 'active' : '') + '" data-chap-jump="' + c.startSlide + '" title="' + esc(c.full || c.label) + '">' + esc(c.label) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="l5-tools">' +
          '<button type="button" class="l5-tbtn ' + (showPy ? 'on' : '') + '" data-action="toggle-py">拼音</button>' +
          '<button type="button" class="l5-tbtn ' + (showEn ? 'on' : '') + '" data-action="toggle-en">EN</button>' +
          '<button type="button" class="l5-tbtn" data-action="pick-student" title="快捷键 Q">🎲 抽人</button>' +
          '<button type="button" class="l5-tbtn" data-action="toggle-pen" title="快捷键 P">🖊 画笔</button>' +
          '<button type="button" class="l5-tbtn game" data-action="open-game" title="快捷键 G">🏆 闯关</button>' +
          '<button type="button" class="l5-tbtn trial" data-action="toggle-trial">' + (trialRunning ? '⏹ 停止' : '🎙️ 试讲') + '</button>' +
          '<button type="button" class="l5-tbtn" data-action="exit-deck" title="切回原滚动教材视图">滚动版</button>' +
        '</div>' +
      '</nav>' +
      '<div class="l5-progress-track"><div class="l5-progress-bar" style="width:' + pct + '%"></div></div>' +
      '<div class="l5-stage">' +
        '<div class="l5-slide-header' + (sl.centeredHeader ? ' centered' : '') + '">' +
          '<div class="l5-slide-title-wrap">' +
            '<span class="l5-part-pill">' + esc(sl.part) + '</span>' +
            '<h1 class="l5-slide-title">' + esc(sl.title) + '</h1>' +
          '</div>' +
        '</div>' +
        '<div class="l5-slide-body">' + renderSlideContent(sl) + '</div>' +
      '</div>' +
      '<div class="l5-trial-bar" id="l5-trial-bar" ' + (trialRunning ? '' : 'hidden') + '>' +
        '<div class="l5-trial-text"><span class="l5-trial-tag">🎙️ 试讲示范（第 ' + (slideIdx + 1) + '/' + slides.length + ' 页）：</span><span id="l5-trial-caption">' + esc(sl.trialSpeech || '') + '</span></div>' +
        '<div style="display:flex;gap:8px">' +
          '<button type="button" class="l5-tbtn" data-action="trial-prev">◀ 上一页</button>' +
          '<button type="button" class="l5-tbtn" data-action="trial-next">下一页 ▶</button>' +
        '</div>' +
      '</div>' +
      '<footer class="l5-bottombar">' +
        '<button type="button" class="l5-nav-btn" data-action="prev" ' + (slideIdx === 0 && doneS === 0 ? 'disabled' : '') + '>◀ 上一步</button>' +
        '<div class="l5-pen-hint">翻页笔【下页/→/空格】逐条揭晓再翻页 ｜ 【B】黑屏 ｜ 【Q】抽人 ｜ 【G】闯关</div>' +
        '<div style="display:flex;align-items:center;gap:8px">' +
          (doneS < maxS && slideIdx < slides.length - 1
            ? '<button type="button" class="l5-nav-btn" data-action="next-slide" title="跳过本页剩余答案，直接翻到下一页">直接翻页 ⏭</button>'
            : '') +
          '<button type="button" class="l5-nav-btn primary" data-action="next" ' + (slideIdx === slides.length - 1 && doneS >= maxS ? 'disabled' : '') + '>' + esc(nextLabel) + '</button>' +
        '</div>' +
      '</footer>';

    var stuInput = root.querySelector('#l5-stu-name');
    if (stuInput) {
      stuInput.addEventListener('input', function () {
        customStudentName = this.value || '留学生';
        var pos = this.selectionStart;
        renderDeck();
        var ni = document.getElementById('l5-stu-name');
        if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (e) {} }
      });
    }
  }

  function stepForward() {
    stopAudio();
    var slides = getSlides();
    var slideIdx = getSlideIdx();
    var sl = slides[slideIdx];
    if (!sl) return;
    if (revealNextItem(sl)) {
      renderDeck();
      return;
    }
    if (slideIdx < slides.length - 1) {
      setSlideIdx(activeLessonId, slideIdx + 1);
      lastRevealKey = '';
      mutedRole = false;
      clearWhiteboardIfAny();
      renderDeck();
    }
  }

  function stepBackward() {
    stopAudio();
    var slides = getSlides();
    var slideIdx = getSlideIdx();
    var sl = slides[slideIdx];
    if (sl && undoLastItem(sl)) {
      renderDeck();
      return;
    }
    if (slideIdx > 0) {
      setSlideIdx(activeLessonId, slideIdx - 1);
      lastRevealKey = '';
      mutedRole = false;
      clearWhiteboardIfAny();
      renderDeck();
    }
  }

  function jumpToSlide(idx, step) {
    stopAudio();
    var slides = getSlides();
    if (!slides.length) return;
    var target = Math.max(0, Math.min(slides.length - 1, idx));
    setSlideIdx(activeLessonId, target);
    if (typeof step === 'number') {
      setSlideStepCount(slides[target], step);
    } else {
      lastRevealKey = '';
    }
    mutedRole = false;
    clearWhiteboardIfAny();
    renderDeck();
  }

  function clearWhiteboardIfAny() {
    var clearBtn = document.querySelector('[data-pen-clear]');
    if (clearBtn) clearBtn.click();
  }

  function bindDeckEvents(root) {
    root.addEventListener('click', function (e) {
      var slides = getSlides();
      var slideIdx = getSlideIdx();
      var vbtn = e.target.closest('[data-voice]');
      if (vbtn) {
        var clip = vbtn.getAttribute('data-voice');
        if (activeVoiceBtn === vbtn) { stopAudio(); return; }
        playVoice(clip, vbtn);
        return;
      }
      var seekBtn = e.target.closest('[data-vseek]');
      if (seekBtn) {
        var vid = document.getElementById('l5-active-video');
        if (vid) {
          vid.currentTime = +seekBtn.getAttribute('data-vseek');
          vid.play().catch(function () {});
        }
        return;
      }
      var chapBtn = e.target.closest('[data-chap-jump]');
      if (chapBtn) {
        if (trialRunning) stopTrial();
        jumpToSlide(+chapBtn.getAttribute('data-chap-jump'), 0);
        return;
      }
      var voteBtn = e.target.closest('[data-vote]');
      if (voteBtn) {
        var vi = +voteBtn.getAttribute('data-vote');
        votes[vi] = (votes[vi] || 0) + 1;
        renderDeck();
        return;
      }
      var bcp = e.target.closest('[data-bcp]');
      if (bcp) {
        bcardPreset = bcp.getAttribute('data-bcp');
        bcardFlipped = false;
        renderDeck();
        return;
      }
      var mbtn = e.target.closest('[data-match-side]');
      if (mbtn) {
        var sl = slides[slideIdx];
        var ms = ensureMatchState(sl);
        var side = mbtn.getAttribute('data-match-side');
        var word = mbtn.getAttribute('data-match-word');
        if ((side === 'L' && ms.matchedL[word]) || (side === 'R' && ms.matchedR[word])) return;
        if (side === 'L') ms.pickedL = word; else ms.pickedR = word;
        if (ms.pickedL && ms.pickedR) {
          var matchIdx = -1;
          for (var pi = 0; pi < sl.pairs.length; pi++) {
            if (sl.pairs[pi][0] === ms.pickedL && sl.pairs[pi][1] === ms.pickedR) {
              matchIdx = pi;
              break;
            }
          }
          if (matchIdx >= 0) {
            ms.matchedL[ms.pickedL] = true;
            ms.matchedR[ms.pickedR] = true;
            revealItem(sl, matchIdx + 1);
          }
          ms.pickedL = null;
          ms.pickedR = null;
        }
        renderDeck();
        return;
      }
      var revIdxEl = e.target.closest('[data-reveal-idx]');
      if (revIdxEl) {
        var slr = slides[slideIdx];
        var k = +revIdxEl.getAttribute('data-reveal-idx');
        if (slr && k >= 1) {
          if (trialRunning) stopTrial();
          toggleItem(slr, k);
          renderDeck();
        }
        return;
      }

      var actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      var act = actEl.getAttribute('data-action');
      if (act === 'next') { if (trialRunning) stopTrial(); stepForward(); }
      else if (act === 'next-slide') {
        if (trialRunning) stopTrial();
        if (slideIdx < slides.length - 1) jumpToSlide(slideIdx + 1, 0);
      }
      else if (act === 'prev') { if (trialRunning) stopTrial(); stepBackward(); }
      else if (act === 'reveal-next') {
        if (trialRunning) stopTrial();
        if (revealNextItem(slides[slideIdx])) renderDeck();
      }
      else if (act === 'reset-reveals') {
        if (trialRunning) stopTrial();
        resetSlideReveals(slides[slideIdx]);
        renderDeck();
      }
      else if (act === 'toggle-py') { showPy = !showPy; renderDeck(); }
      else if (act === 'toggle-en') { showEn = !showEn; renderDeck(); }
      else if (act === 'mute-role') { mutedRole = !mutedRole; renderDeck(); }
      else if (act === 'reset-votes') { votes = [0, 0, 0]; renderDeck(); }
      else if (act === 'reset-match') {
        var slm = slides[slideIdx];
        delete matchMap[slideKey(slm.no)];
        var mm = getMap(slm.no);
        for (var i = 1; i <= slm.pairs.length; i++) delete mm[i];
        lastRevealKey = '';
        renderDeck();
      }
      else if (act === 'flip-bcard') { bcardFlipped = !bcardFlipped; renderDeck(); }
      else if (act === 'pick-student') { var p = document.getElementById('wb-picker'); if (p) p.click(); }
      else if (act === 'toggle-pen') { var pen = document.getElementById('wb-pen'); if (pen) pen.click(); }
      else if (act === 'open-game') { openLessonGame(); }
      else if (act === 'play-scene') {
        var slc = slides[slideIdx];
        if (!slc || !slc.turns) return;
        if (seqPlaying) { stopAudio(); return; }
        stopAudio();
        seqPlaying = true;
        var ti = 0;
        function nextTurn() {
          if (!seqPlaying || ti >= slc.turns.length) { stopAudio(); return; }
          var idx = ti++;
          var turnRows = root.querySelectorAll('.l5-dlg-turn');
          turnRows.forEach(function (r, ri) { r.classList.toggle('speaking', ri === idx); });
          audio.src = slc.turns[idx].clip;
          audio.onended = function () { if (seqPlaying) setTimeout(nextTurn, 250); };
          audio.play().catch(function () { stopAudio(); });
        }
        nextTurn();
      }
      else if (act === 'toggle-trial') {
        if (trialRunning) stopTrial();
        else startLocalTrial(slideIdx);
      }
      else if (act === 'trial-prev') {
        startLocalTrial(Math.max(0, slideIdx - 1));
      }
      else if (act === 'trial-next') {
        if (slideIdx + 1 < slides.length) startLocalTrial(slideIdx + 1);
        else stopTrial();
      }
      else if (act === 'exit-deck') {
        if (trialRunning) stopTrial();
        setDeckActive(activeLessonId, false);
        var syncSec = (slides[slideIdx] && slides[slideIdx].sectionSync) || 'daodu';
        if (window.BusinessWorkbench && window.BusinessWorkbench.go) {
          window.BusinessWorkbench.go({ view: 'lesson', lesson: activeLessonId, section: syncSec, scroll: 0, anchor: null, open: [] });
        }
        renderDeck();
      }
    });
  }

  /* 无线翻页笔键盘拦截（课堂闯关开启时完全放行给游戏！） */
  window.addEventListener('keydown', function (e) {
    var s = bookState();
    if (s.view !== 'lesson' || !getDeck(s.lesson) || !isDeckActive(s.lesson)) return;
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target && e.target.tagName)) return;

    if (window.BusinessClassGame && window.BusinessClassGame.isOpen && window.BusinessClassGame.isOpen()) return;
    var modal = document.getElementById('wb-modal');
    var blackout = document.getElementById('wb-blackout');
    if ((modal && !modal.hidden) || (blackout && !blackout.hidden)) return;

    var k = e.key;
    if (k === 'PageDown' || k === 'ArrowRight' || k === 'ArrowDown' || k === ' ') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (trialRunning) stopTrial();
      stepForward();
    } else if (k === 'PageUp' || k === 'ArrowLeft' || k === 'ArrowUp') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (trialRunning) stopTrial();
      stepBackward();
    } else if (k === 'g' || k === 'G') {
      e.preventDefault();
      e.stopImmediatePropagation();
      openLessonGame();
    } else if (k === '.' || k === 'b' || k === 'B') {
      var blankBtn = document.getElementById('wb-blank');
      if (blankBtn) {
        e.preventDefault();
        e.stopImmediatePropagation();
        blankBtn.click();
      }
    } else if (k === 'F5') {
      e.preventDefault();
      e.stopImmediatePropagation();
      var fullBtn = document.getElementById('btn-full');
      if (fullBtn) fullBtn.click();
    }
  }, true);

  function clearTrialTimers() {
    while (trialTimers.length) clearTimeout(trialTimers.pop());
    clearTimeout(trialNextTimer);
  }

  function stopTrial() {
    trialRunning = false;
    clearTrialTimers();
    try { trialAudio.pause(); } catch (e) {}
    renderDeck();
  }

  function startLocalTrial(idx) {
    stopAudio();
    clearTrialTimers();
    try { trialAudio.pause(); } catch (e) {}

    var slides = getSlides();
    if (!slides.length) return;
    trialRunning = true;
    setDeckActive(activeLessonId, true);
    var target = Math.max(0, Math.min(slides.length - 1, idx || 0));
    setSlideIdx(activeLessonId, target);
    setSlideStepCount(slides[target], 0);
    renderDeck();

    var sl = slides[target];
    trialAudio.src = sl.trialClip;
    trialAudio.onloadedmetadata = function () {
      var durMs = (trialAudio.duration || 16) * 1000;
      clearTrialTimers();
      var totalSteps = sl.maxStep || 0;
      if (totalSteps >= 1) {
        var startAt = durMs * 0.38;
        var span = durMs * 0.50;
        for (var st = 1; st <= totalSteps; st++) {
          (function (targetSt) {
            var delay = Math.round(startAt + (totalSteps === 1 ? span * 0.4 : span * (targetSt - 1) / Math.max(1, totalSteps - 1)));
            trialTimers.push(setTimeout(function () {
              if (!trialRunning) return;
              var curSlides = getSlides();
              if (revealNextItem(curSlides[getSlideIdx()])) renderDeck();
            }, delay));
          })(st);
        }
      }
    };
    trialAudio.onended = function () {
      if (!trialRunning) return;
      var curSlides = getSlides();
      var curIdx = getSlideIdx();
      if (curIdx + 1 < curSlides.length) {
        trialNextTimer = setTimeout(function () { startLocalTrial(curIdx + 1); }, 600);
      } else {
        trialRunning = false;
        renderDeck();
      }
    };
    trialAudio.play().catch(function () {});
  }

  var lastSeq = -1;
  function startConductorPoll() {
    if (location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') return;
    setInterval(function () {
      fetch('/__conductor/state', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (cmd) {
          if (!cmd || typeof cmd.seq !== 'number' || cmd.seq === lastSeq) return;
          lastSeq = cmd.seq;
          if (cmd.type === 'slide') {
            if (cmd.lesson && getDeck(cmd.lesson)) activeLessonId = cmd.lesson;
            setDeckActive(activeLessonId, true);
            trialRunning = !!cmd.trial;
            var slides = getSlides();
            var idx = cmd.slideIndex || 0;
            setSlideIdx(activeLessonId, idx);
            if (slides[idx]) setSlideStepCount(slides[idx], cmd.step || 0);
            if (Array.isArray(cmd.votes)) votes = cmd.votes.slice();
            if (typeof cmd.bcardFlipped === 'boolean') bcardFlipped = cmd.bcardFlipped;
            renderDeck();
          } else if (cmd.type === 'open-game') {
            openLessonGame();
          } else if (cmd.type === 'done') {
            trialRunning = false;
            renderDeck();
          }
        })
        .catch(function () {});
    }, 260);
  }

  document.addEventListener('business-render', function () {
    var s = bookState();
    if (s.view === 'lesson' && getDeck(s.lesson) && !document.getElementById('l5-deck-root') && isDeckActive(s.lesson)) {
      activeLessonId = s.lesson;
      var target = slideIndexForSection(s.section, s.lesson);
      setSlideIdx(s.lesson, target);
      var slides = getSlides(s.lesson);
      if (slides[target]) stepIdx = shownCount(slides[target]);
    }
    renderDeck();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      renderDeck();
      startConductorPoll();
    });
  } else {
    renderDeck();
    startConductorPoll();
  }

  var publicApi = {
    jumpToSlide: jumpToSlide,
    stepForward: stepForward,
    stepBackward: stepBackward,
    openGame: openLessonGame,
    startTrial: startLocalTrial,
    stopTrial: stopTrial
  };
  window.LessonDeck = publicApi;
  window.Lesson05Deck = publicApi;
})();
