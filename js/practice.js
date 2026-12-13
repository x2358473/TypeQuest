/**
 * 键指如飞 TypeQuest — 自由练习场 (practice.js)
 *
 * 定位：共享层（词库/音效/键盘/引擎）的可交互演示场景，同时是产品第五入口——
 *       无游戏压力的自由打字练习，孩子可以在游戏模式之外热身或测试自己。
 *
 * 玩法：
 *  - 按当前全局难度生成一段练习流（L1-L2 字母流 / L3-L4 单词流 / L5 短句）
 *  - 跟打模式：打对推进、打错不推进只计数；实时 WPM / 准确率 / 连击 / 用时
 *  - 指法教练：目标键高亮 + 手指提示；可关闭（考试模式）
 *  - 段落完成出小结 → 回车或自动进入下一段（每段独立计时，指标清晰）
 *
 * 依赖（按 index.html 加载顺序）：storage.js / words.js / audio.js / keyboard.js / engine.js / app.js
 */
(function () {
  'use strict';

  /* 各难度的段落规模（L1-L2 按字符数；L3-L4 按词数；L5 按句数） */
  var SEG_COUNT = { 1: 40, 2: 48, 3: 12, 4: 10, 5: 2 };

  /* ============ DOM 引用 ============ */
  var elScene, elChars, elHint, elKb, elSummary;
  var elWpm, elAcc, elCombo, elTime;
  var elSumWpm, elSumAcc, elSumCombo, elSumTime;
  var elLevelTag, elToggleSound, elToggleCoach;

  /* ============ 会话状态 ============ */
  var stream = '';          // 当前练习字符流
  var pos = 0;              // 当前位置
  var charEls = [];         // 字符 span 列表
  var session = null;       // 引擎会话
  var kb = null;            // 本场景专属的指法键盘实例（FIX-001）
  var statsTimer = null;    // 指标刷新定时器
  var nextTimer = null;     // 自动下一段定时器
  var active = false;       // 场景是否激活（控制键盘监听）
  var paused = false;       // 切到后台时冻结计时（FIX-007）

  /* ============ 初始化 ============ */
  function init() {
    elScene = document.getElementById('scene-practice');
    if (!elScene) return;

    elChars = document.getElementById('practice-chars');
    elHint = document.getElementById('practice-hint');
    elKb = document.getElementById('practice-kb');
    elSummary = document.getElementById('practice-summary');
    elWpm = document.getElementById('stat-wpm');
    elAcc = document.getElementById('stat-acc');
    elCombo = document.getElementById('stat-combo');
    elTime = document.getElementById('stat-time');
    elSumWpm = document.getElementById('sum-wpm');
    elSumAcc = document.getElementById('sum-acc');
    elSumCombo = document.getElementById('sum-combo');
    elSumTime = document.getElementById('sum-time');
    elLevelTag = document.getElementById('practice-level-tag');
    elToggleSound = document.getElementById('toggle-sound');
    elToggleCoach = document.getElementById('toggle-coach');

    // 注册场景到应用（含生命周期钩子：切场收尾 / 切后台冻结）—— FIX-008 / FIX-007
    window.TQ.app.registerScene('practice', elScene, {
      onLeave: stop,
      onHide: pause,
      onShow: resume
    });

    // 虚拟键盘
    kb = window.TQ.keyboard.render(elKb);

    // 事件
    document.getElementById('btn-practice').addEventListener('click', enter);
    elScene.querySelector('.btn-back').addEventListener('click', leave);

    elToggleSound.addEventListener('change', function () {
      window.TQ.audio.setEnabled(elToggleSound.checked);
      if (elToggleSound.checked) window.TQ.audio.play('click');
    });
    elToggleCoach.addEventListener('change', function () {
      kb.setCoachVisible(elToggleCoach.checked);
      window.TQ.app.setSetting('coachOn', elToggleCoach.checked);   // 落盘（FIX-004）
      updateTarget();
    });

    // 物理键盘（全局监听，仅在场景激活时生效）
    document.addEventListener('keydown', onKey);
  }

  /* ============ 场景切换 ============ */
  function enter() {
    window.TQ.audio.unlock();      // 用户手势（点击按钮）解锁音频
    window.TQ.audio.play('click');
    active = true;
    paused = false;
    window.TQ.app.showScene('practice');

    // 恢复开关状态
    var settings = window.TQ.storage.load().settings;
    elToggleSound.checked = settings.soundOn;
    elToggleCoach.checked = settings.coachOn;
    kb.setCoachVisible(settings.coachOn);

    newSegment();
  }

  /** 收尾（不导航）：离开场景或切走时调用，可重复调用 */
  function stop() {
    active = false;
    paused = false;
    if (session && !session.state.finished) session.finish(false);
    clearInterval(statsTimer);
    clearTimeout(nextTimer);
    elSummary.hidden = true;
    if (kb) kb.clearHighlight();
  }

  function leave() {
    stop();
    window.TQ.app.showScene('menu');
  }

  /* ============ 暂停 / 恢复（切到后台时冻结）—— FIX-007 ============ */
  function pause() {
    if (!active || paused) return;
    paused = true;
    clearInterval(statsTimer);
    if (session) session.pause();
  }

  function resume() {
    if (!active || !paused) return;
    paused = false;
    if (session) session.resume();
    clearInterval(statsTimer);
    statsTimer = setInterval(updateStats, 500);
    updateStats();
  }

  /* ============ 段落管理 ============ */
  function newSegment() {
    // 后台时不推进段落，等回到前台再继续（否则会凭空开始一段计时）—— FIX-007
    if (paused) { nextTimer = setTimeout(newSegment, 500); return; }

    var save = window.TQ.storage.load();
    var level = save.difficulty;

    stream = window.TQ.words.stream(level, SEG_COUNT[level] || 40);
    pos = 0;

    elLevelTag.textContent = 'L' + level;

    session = window.TQ.engine.createSession({
      difficulty: level,
      mode: 'practice',
      onRecord: function (correct, state) {
        // 每 10 连击播一次里程碑音效
        if (correct && state.combo > 0 && state.combo % 10 === 0) {
          window.TQ.audio.play('combo');
        }
      }
    });
    session.start();

    elSummary.hidden = true;
    renderStream();
    updateTarget();
    updateStats();

    clearInterval(statsTimer);
    statsTimer = setInterval(updateStats, 500);   // WPM/用时每 0.5s 刷新
  }

  /** 渲染字符流（每字符一个 span） */
  function renderStream() {
    elChars.innerHTML = '';
    charEls = [];
    for (var i = 0; i < stream.length; i++) {
      var span = document.createElement('span');
      span.className = 'pc' + (stream[i] === ' ' ? ' pc-space' : '');
      span.textContent = stream[i];
      elChars.appendChild(span);
      charEls.push(span);
    }
    elChars.scrollTop = 0;
  }

  /** 更新目标键高亮与指法提示 */
  function updateTarget() {
    if (pos >= stream.length) return;
    var ch = stream[pos];
    for (var i = 0; i < charEls.length; i++) {
      charEls[i].classList.toggle('cur', i === pos);
    }
    kb.clearHighlight();
    kb.highlight(ch);

    var coachOn = elToggleCoach.checked;
    var hint = kb.hint(ch);
    elHint.textContent = coachOn && hint ? '下一个键：' + hint : '';
    charEls[pos].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /* ============ 键盘输入 ============ */
  function onKey(e) {
    if (!active) return;

    if (e.key === 'Escape') { leave(); return; }

    // 中文输入法组合态：keydown 不产生字符（Chrome 还会发 keyCode 229），
    // 不拦截会让家长看到「敲了没反应」（FIX-005）
    if (e.isComposing || e.keyCode === 229) return;

    // 小结界面：回车立即下一段
    if (!elSummary.hidden) {
      if (e.key === 'Enter') {
        clearTimeout(nextTimer);
        newSegment();
      }
      return;
    }

    // 忽略组合键与功能键，只处理单字符
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length !== 1) return;
    e.preventDefault();               // 阻止空格滚动页面等默认行为

    var ch = e.key.toLowerCase();
    var expected = stream[pos];
    if (expected === undefined) return;

    var correct = (ch === expected);
    session.record(correct);
    kb.flash(ch, correct);

    if (correct) {
      charEls[pos].classList.remove('cur');
      charEls[pos].classList.add('done');
      pos++;
      window.TQ.audio.play('key');
      if (pos >= stream.length) {
        segmentDone();
      } else {
        updateTarget();
      }
    } else {
      window.TQ.audio.play('error');
      var cur = charEls[pos];
      cur.classList.remove('err-flash');
      void cur.offsetWidth;            // 重启动画
      cur.classList.add('err-flash');
    }
    updateStats();
  }

  /* ============ 段落完成 ============ */
  function segmentDone() {
    clearInterval(statsTimer);
    kb.clearHighlight();
    elHint.textContent = '';

    var r = session.finish(true);
    window.TQ.audio.play('win');

    elSumWpm.textContent = r.wpm;
    elSumAcc.textContent = Math.round(r.accuracy * 100) + '%';
    elSumCombo.textContent = r.maxCombo;
    elSumTime.textContent = (r.elapsedMs / 1000).toFixed(1) + 's';
    elSummary.hidden = false;

    nextTimer = setTimeout(newSegment, 2400);
  }

  /* ============ 指标显示 ============ */
  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function updateStats() {
    if (!session) return;
    var s = session.snapshot();
    elWpm.textContent = Math.round(s.wpm);
    elAcc.textContent = Math.round(s.accuracy * 100) + '%';
    elCombo.textContent = s.combo;
    elTime.textContent = fmtTime(s.elapsedMs);
    elCombo.parentElement.classList.toggle('combo-hot', s.combo >= 10);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
