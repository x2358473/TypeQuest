/**
 * 键指如飞 TypeQuest — 喂养小宠物模式 (modes/pet.js)
 *
 * 玩法：
 *  - 小动物饿了，屏幕给出一串"食物单词"，孩子整词打对才能喂成功
 *  - 输入规则：边打边校验，按键匹配下一个待打字符即记一笔正确；
 *    按错或打错则整词重来（清空已打缓冲，断连击）——"整词正确才能喂食"
 *  - 每喂成功一个单词，宠物成长点 +1，按进度从「蛋 → 破壳 → 小宝宝 → 小少年 → 青少年 → 长大成兽」进化
 *  - 慢节奏养成：无时间压迫、无生命损耗，打错只重来不扣血，主打放松与拼写练习
 *  - 指法教练键盘全程联动：目标键高亮 + 手指提示
 *
 * 难度映射（Token 来源，与怪兽模式一致）：
 *  L1 主键位字母 / L2 全字母 / L3 短单词 / L4 常用词 / L5 两词短语（练空格键）
 *
 * 依赖（按 index.html 加载顺序）：
 *  storage.js / words.js / audio.js / keyboard.js / engine.js / app.js / result.js
 */
(function () {
  'use strict';

  /* ============ 难度参数 ============ */
  // 喂饱 N 个单词即"长大完成"（无失败，纯养成；离开=未完成不计星）
  var CFG = {
    1: { target: 6 },
    2: { target: 6 },
    3: { target: 8 },
    4: { target: 8 },
    5: { target: 8 }
  };

  /* 进化阶段名（feeding 数 → 阶段 0..5） */
  var STAGE_NAMES = ['蛋蛋', '破壳啦', '小宝宝', '小少年', '青少年', '长大成兽'];

  /* ============ DOM ============ */
  var elScene, elField, elReady, elHint, elKb, elCreature, elStageName, elChars;
  var elScore, elWpm, elCombo, elProgress, elLevelTag, elToggleSound, elToggleCoach;

  /* ============ 运行状态 ============ */
  var active = false;        // 场景激活（键盘监听总开关）
  var running = false;       // 游戏中（开场说明已关闭）
  var session = null;
  var kb = null;             // 本场景专属的指法键盘实例（FIX-001）
  var currentWord = '';      // 当前要打的食物单词
  var typed = 0;             // 已正确打出的字符数（缓冲）
  var fed = 0;               // 已喂成功数
  var stage = 0;             // 当前进化阶段
  var cfg = null;
  var level = 1;
  var nextTimer = 0;

  /* ============ 初始化 ============ */
  function init() {
    elScene = document.getElementById('scene-pet');
    if (!elScene) return;

    elField = document.getElementById('pet-field');
    elReady = document.getElementById('pet-ready');
    elHint = document.getElementById('pet-hint');
    elKb = document.getElementById('pet-kb');
    elCreature = document.getElementById('pet-creature');
    elStageName = document.getElementById('pet-stage-name');
    elChars = document.getElementById('pet-chars');
    elScore = document.getElementById('pe-score');
    elWpm = document.getElementById('pe-wpm');
    elCombo = document.getElementById('pe-combo');
    elProgress = document.getElementById('pe-progress');
    elLevelTag = document.getElementById('pet-level-tag');
    elToggleSound = document.getElementById('pe-toggle-sound');
    elToggleCoach = document.getElementById('pe-toggle-coach');

    window.TQ.app.registerScene('pet', elScene);
    kb = window.TQ.keyboard.render(elKb);

    elScene.querySelector('.btn-back').addEventListener('click', leave);
    document.getElementById('btn-pet-start').addEventListener('click', startFromOverlay);

    elToggleSound.addEventListener('change', function () {
      window.TQ.audio.setEnabled(elToggleSound.checked);
      if (elToggleSound.checked) window.TQ.audio.play('click');
    });
    elToggleCoach.addEventListener('change', function () {
      kb.setCoachVisible(elToggleCoach.checked);
      window.TQ.app.setSetting('coachOn', elToggleCoach.checked);   // 落盘（FIX-004）
      updateTargetHint();
    });

    document.addEventListener('keydown', onKey);
  }

  /* ============ 入口 / 退出 ============ */
  function startMode() {
    window.TQ.audio.unlock();
    window.TQ.audio.play('click');
    active = true;
    window.TQ.app.showScene('pet');
    syncToggles();
    newGame(false);              // 展示开场说明
  }

  function startFromOverlay() {
    if (running) return;
    window.TQ.audio.unlock();
    window.TQ.audio.play('click');
    elReady.hidden = true;
    beginPlay();
  }

  function leave() {
    active = false;
    if (session && !session.state.finished) session.finish(false);   // 中途退出不计成绩
    cleanup();
    if (kb) kb.clearHighlight();
    window.TQ.app.refreshMenu();
    window.TQ.app.showScene('menu');
  }

  function syncToggles() {
    var settings = window.TQ.storage.load().settings;
    elToggleSound.checked = settings.soundOn;
    elToggleCoach.checked = settings.coachOn;
    kb.setCoachVisible(settings.coachOn);
  }

  /* ============ 一局生命周期 ============ */
  function newGame(autoStart) {
    cleanup();

    var save = window.TQ.storage.load();
    level = save.difficulty;
    // 每局时长设置会放大/缩小目标量（目标数），FIX-026
    cfg = window.TQ.options
      ? window.TQ.options.applyToConfig(CFG[level] || CFG[1], save)
      : (CFG[level] || CFG[1]);

    fed = 0;
    typed = 0;
    stage = 0;
    currentWord = '';

    elLevelTag.textContent = 'L' + level;
    document.getElementById('pe-ready-target').textContent = cfg.target;
    renderStage(0);
    updateStats();
    updateTargetHint();

    session = window.TQ.engine.createSession({
      difficulty: level,
      mode: 'pet',
      onRecord: function (correct, state) {
        if (correct && state.combo > 0 && state.combo % 10 === 0) {
          window.TQ.audio.play('combo');
        }
      }
    });

    elReady.hidden = !!autoStart;
    if (autoStart) beginPlay();
  }

  function beginPlay() {
    running = true;
    session.start();
    nextWord();
  }

  function cleanup() {
    running = false;
    clearTimeout(nextTimer);
    elField.querySelectorAll('.pet-heart').forEach(function (el) { el.remove(); });
    elHint.textContent = '';
  }

  function endGame(completed) {
    cleanup();
    active = false;                  // 结算页不再接收游戏按键（防误重启）
    var result = session.finish(completed);
    window.TQ.result.show(result, {
      onRetry: function () {
        window.TQ.app.showScene('pet');
        active = true;
        newGame(true);
      }
    });
  }

  /* ============ 单词生成 ============ */
  function makeWord() {
    switch (level) {
      case 1: return pick(window.TQ.words.HOME_KEYS);
      case 2: return pick(window.TQ.words.ALL_LETTERS);
      case 3:
      case 4: return window.TQ.words.stream(level, 1);     // 单个单词
      case 5: return window.TQ.words.phrases(1)[0];        // 两词短语（练空格）
      default: return pick(window.TQ.words.HOME_KEYS);
    }
  }

  /* ============ 食物单词呈现 ============ */
  function nextWord() {
    currentWord = makeWord();
    typed = 0;
    var html = '';
    for (var i = 0; i < currentWord.length; i++) {
      var c = currentWord[i];
      html += '<span class="pf-ch' + (c === ' ' ? ' pf-space' : '') + '">' +
              (c === ' ' ? '␣' : c) + '</span>';
    }
    elChars.innerHTML = html;
    renderCharProgress();
    updateTargetHint();
  }

  function renderCharProgress() {
    var spans = elChars.querySelectorAll('.pf-ch');
    for (var i = 0; i < spans.length; i++) {
      spans[i].classList.toggle('done', i < typed);
      spans[i].classList.toggle('cur', i === typed);
    }
  }

  /* ============ 打字判定（整词校验） ============ */
  function onKey(e) {
    if (!active) return;
    if (e.key === 'Escape') { leave(); return; }

    // 中文输入法组合态不产生字符，直接忽略（FIX-005）
    if (e.isComposing || e.keyCode === 229) return;

    // 开场说明：任意字符键或回车开始（仅浮层可见时）
    if (!running) {
      if (!elReady.hidden && (e.key === 'Enter' || e.key.length === 1)) {
        e.preventDefault();
        startFromOverlay();
      }
      return;
    }

    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length !== 1) return;
    e.preventDefault();

    var ch = e.key.toLowerCase();
    var expected = currentWord[typed];

    if (ch === expected) {
      // 正确字符
      typed++;
      session.record(true);
      kb.flash(ch, true);
      renderCharProgress();
      if (typed >= currentWord.length) {
        feed();                       // 整词打对 → 喂食成功
      } else {
        window.TQ.audio.play('key');
      }
      updateStats();
      updateTargetHint();
    } else {
      // 打错 → 整词重来
      onError(ch);
    }
  }

  function feed() {
    typed = 0;                 // 立即清空缓冲，避免换词窗口内误触
    fed++;
    window.TQ.audio.play('pop');
    elField.classList.remove('pet-happy');
    void elField.offsetWidth;
    elField.classList.add('pet-happy');           // 宠物开心蹦跳
    spawnHearts();

    var newStage = stageForFeeds(fed, cfg.target);
    updateStats();
    if (newStage > stage) {
      stage = newStage;
      renderStage(stage);
      window.TQ.audio.play('win');                // 进化音效
    }

    if (fed >= cfg.target) {
      endGame(true);                              // 喂满 → 长大完成
      return;
    }
    // 短暂开心后出下一题
    nextTimer = setTimeout(nextWord, 520);
  }

  function onError(ch) {
    session.record(false);
    window.TQ.audio.play('error');
    kb.flash(ch, false);
    // 整词重来：清空缓冲
    typed = 0;
    renderCharProgress();
    elChars.classList.remove('shake');
    void elChars.offsetWidth;
    elChars.classList.add('shake');
    updateTargetHint();
    updateStats();
  }

  /** 喂食时的漂浮爱心特效（绿色，贴合宠物主题） */
  function spawnHearts() {
    for (var i = 0; i < 4; i++) {
      var h = document.createElement('span');
      h.className = 'pet-heart';
      h.style.left = (38 + Math.random() * 24) + '%';
      h.style.animationDelay = (i * 70) + 'ms';
      elField.appendChild(h);
      (function (el) { setTimeout(function () { if (el.parentNode) el.remove(); }, 900); })(h);
    }
  }

  /* ============ 进化阶段 ============ */
  function stageForFeeds(f, target) {
    if (f <= 0) return 0;
    if (f === 1) return 1;
    var remaining = target - 2;
    var step = Math.max(1, Math.ceil(remaining / 4));
    return Math.min(5, 2 + Math.floor((f - 2) / step));
  }

  function renderStage(s) {
    elCreature.className = 'pet-creature pet-stage-' + s;
    elStageName.textContent = STAGE_NAMES[s] || STAGE_NAMES[0];
    if (s > 0) {
      elCreature.classList.remove('evolve');
      void elCreature.offsetWidth;
      elCreature.classList.add('evolve');          // 进化闪光
    }
  }

  /* ============ HUD ============ */
  function updateTargetHint() {
    var ch = running && currentWord ? currentWord[typed] : null;
    kb.clearHighlight();
    if (ch) kb.highlight(ch);
    var coachOn = elToggleCoach.checked;
    var hint = ch ? kb.hint(ch) : null;
    elHint.textContent = (coachOn && hint) ? '下一个键：' + hint : '';
  }

  function updateStats() {
    if (!session) return;
    var s = session.snapshot();
    elScore.textContent = s.score;
    elWpm.textContent = Math.round(s.wpm);
    elCombo.textContent = s.combo;
    elProgress.textContent = fed + '/' + cfg.target;
    elCombo.parentElement.classList.toggle('combo-hot', s.combo >= 10);
  }

  /* ============ 工具 ============ */
  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /* ============ 游戏模式注册表（balloon.js 已创建，此处兜底） ============ */
  window.TQ.game = window.TQ.game || {
    modes: {},
    register: function (id, def) { this.modes[id] = def; },
    start: function (id) {
      var m = this.modes[id];
      if (m && typeof m.start === 'function') m.start();
    }
  };
  window.TQ.game.register('pet', { start: startMode });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
