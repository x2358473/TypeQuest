/**
 * 键指如飞 TypeQuest — 龟兔赛跑模式 (modes/race.js)
 *
 * 玩法：
 *  - 你是慢吞吞的小乌龟，要和一只"会冲刺、也会睡觉"的兔子赛跑
 *  - 屏幕上给出一段要打的文字（按难度：主键位字母 → 短句），逐字符打对，乌龟就往前爬
 *  - 打错字会"绊倒"：乌龟晃一下、不前进，还会让兔子悄悄多跑一点——所以稳准比贪快重要
 *  - 兔子有自己的一套节奏：一阵猛冲、然后呼呼大睡（经典寓言），睡醒再冲
 *    只要你打得稳、错得少，就能在它睡觉的时候悄悄反超
 *  - 你打完所有字 → 乌龟到终点，胜利；兔子先到终点 → 你输啦，再来一局
 *
 * 难度映射（文字来源，与怪兽/宠物一致）：
 *  L1 主键位字母 / L2 全字母 / L3 短单词 / L4 常用词 / L5 短句
 *
 * 复用：storage / words / audio / keyboard / engine / app / result
 */
(function () {
  'use strict';

  /* ============ 难度参数 ============ */
  // count：生成文字的规模（字母级=字符数；单词级=词数；句子级=句数）
  var CFG = {
    1: { count: 20 },
    2: { count: 26 },
    3: { count: 9 },
    4: { count: 7 },
    5: { count: 2 }
  };

  /* ============ 兔子 AI 参数（纯时间驱动） ============ */
  var TICK_MS = 110;          // 兔子心跳间隔
  var SPRINT_MS = 2600;       // 一次猛冲时长
  var SLEEP_MS = 3000;        // 一次睡觉时长
  var DUTY = SPRINT_MS / (SPRINT_MS + SLEEP_MS);   // 冲刺占空比（约 46%）
  var PACE_RATIO = 0.42;      // 兔子平均配速 = 本难度 3 星目标 WPM × 该系数
  var STUMBLE_BOOST = 0.8;    // 你打错时，兔子偷偷多跑的百分比

  /* ============ DOM ============ */
  var elScene, elField, elReady, elHint, elKb, elTrack, elTurtle, elRabbit;
  var elScore, elWpm, elCombo, elPos, elLevelTag, elToggleSound, elToggleCoach;
  var elText, elPosReadout;

  /* ============ 运行状态 ============ */
  var active = false;        // 场景激活（键盘监听总开关）
  var running = false;       // 游戏中（开场说明已关闭）
  var paused = false;        // 切到后台时冻结（FIX-007）
  var session = null;
  var kb = null;             // 本场景专属的指法键盘实例（FIX-001）
  var raceText = '';         // 本局要打的完整文字
  var total = 0;             // 总字符数（含空格）
  var typed = 0;             // 已正确打出的字符数（连续游标）
  var level = 1;
  var cfg = null;

  /* 兔子状态 */
  var rabbitPos = 0;         // 0-100
  var rabbitPhase = 'sprint';
  var rabbitPhaseEndsAt = 0;
  var rabbitRemainMs = 0;    // 暂停时保存本阶段剩余时长（FIX-007）
  var rabbitStep = 0.5;      // 每心跳推进百分比，按难度/文本长度动态计算（FIX-013）
  var rabbitTimer = 0;

  /* ============ 初始化 ============ */
  function init() {
    elScene = document.getElementById('scene-race');
    if (!elScene) return;

    elField = document.getElementById('race-field');
    elReady = document.getElementById('race-ready');
    elHint = document.getElementById('race-hint');
    elKb = document.getElementById('race-kb');
    elTrack = document.getElementById('race-track');
    elTurtle = document.getElementById('race-turtle');
    elRabbit = document.getElementById('race-rabbit');
    elText = document.getElementById('race-text');
    elPosReadout = document.getElementById('race-pos-readout');
    elScore = document.getElementById('rc-score');
    elWpm = document.getElementById('rc-wpm');
    elCombo = document.getElementById('rc-combo');
    elPos = document.getElementById('rc-pos');
    elLevelTag = document.getElementById('race-level-tag');
    elToggleSound = document.getElementById('rc-toggle-sound');
    elToggleCoach = document.getElementById('rc-toggle-coach');

    // 生命周期钩子：切场先收尾（FIX-008）、切后台冻结（FIX-007）
    window.TQ.app.registerScene('race', elScene, {
      onLeave: stop,
      onHide: pause,
      onShow: resume
    });
    kb = window.TQ.keyboard.render(elKb);

    elScene.querySelector('.btn-back').addEventListener('click', leave);
    document.getElementById('btn-race-start').addEventListener('click', startFromOverlay);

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
    window.TQ.app.showScene('race');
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

  /** 收尾（不导航）：离开场景或切走时调用，可重复调用 */
  function stop() {
    active = false;
    if (session && !session.state.finished) session.finish(false);
    cleanup();
    if (kb) kb.clearHighlight();
  }

  function leave() {
    stop();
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
    // 每局时长设置会放大/缩小本局文字量（count），FIX-026
    cfg = window.TQ.options
      ? window.TQ.options.applyToConfig(CFG[level] || CFG[1], save)
      : (CFG[level] || CFG[1]);

    typed = 0;
    raceText = makeText(level);
    total = raceText.length;

    elLevelTag.textContent = 'L' + level;
    document.getElementById('rc-ready-target').textContent = total;
    renderText();
    updateTargetHint();
    updateStats();
    elPosReadout.innerHTML = '🐢 你 <b>0%</b>　　🐰 兔子 <b>0%</b>';

    session = window.TQ.engine.createSession({
      difficulty: level,
      mode: 'race',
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
    paused = false;
    session.start();
    elTurtle.classList.add('turtle-go');
    startRabbit();
    updateTargetHint();          // 开局立即高亮首个目标键（指法教练层）
  }

  function cleanup() {
    running = false;
    paused = false;
    rabbitRemainMs = 0;
    if (rabbitTimer) { clearInterval(rabbitTimer); rabbitTimer = 0; }
    rabbitPos = 0;
    rabbitPhase = 'sprint';
    elTurtle.classList.remove('turtle-go', 'stumble');
    elRabbit.classList.remove('sprinting', 'sleeping');
    elHint.textContent = '';
  }

  /* ============ 暂停 / 恢复（切到后台时冻结）—— FIX-007 ============ */
  function pause() {
    if (!running || paused) return;
    paused = true;
    if (rabbitTimer) { clearInterval(rabbitTimer); rabbitTimer = 0; }
    rabbitRemainMs = Math.max(0, rabbitPhaseEndsAt - performance.now());
    if (session) session.pause();
  }

  function resume() {
    if (!running || !paused) return;
    paused = false;
    if (session) session.resume();
    rabbitPhaseEndsAt = performance.now() + rabbitRemainMs;   // 本阶段时长顺延
    rabbitTimer = setInterval(tickRabbit, TICK_MS);
    updateTargetHint();
  }

  function endGame(completed) {
    cleanup();
    active = false;                  // 结算页不再接收游戏按键（防误重启）
    if (completed) window.TQ.audio.play('win');
    var result = session.finish(completed);
    window.TQ.result.show(result, {
      onRetry: function () {
        window.TQ.app.showScene('race');
        active = true;
        newGame(true);
      }
    });
  }

  /* ============ 文字生成 ============ */
  function makeText(level) {
    var raw = window.TQ.words.stream(level, (cfg || CFG[level]).count);
    // 去掉标点，只保留 a-z 与空格（避免 Shift 复杂度，专注字母与空格键）
    return raw.toLowerCase().replace(/[^a-z ]/g, '');
  }

  /* ============ 文字呈现 ============ */
  function renderText() {
    var html = '';
    for (var i = 0; i < raceText.length; i++) {
      var c = raceText[i];
      html += '<span class="rc-ch' + (c === ' ' ? ' rc-space' : '') + '">' +
              (c === ' ' ? '␣' : c) + '</span>';
    }
    elText.innerHTML = html;
    renderCharProgress();
  }

  function renderCharProgress() {
    var spans = elText.querySelectorAll('.rc-ch');
    for (var i = 0; i < spans.length; i++) {
      spans[i].classList.toggle('done', i < typed);
      spans[i].classList.toggle('cur', i === typed);
    }
  }

  /* ============ 打字判定 ============ */
  function onKey(e) {
    if (!active) return;
    if (e.key === 'Escape') { leave(); return; }

    // 中文输入法组合态不产生字符，直接忽略（FIX-005）
    if (e.isComposing || e.keyCode === 229) return;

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
    var expected = raceText[typed];

    if (ch === expected) {
      typed++;
      session.record(true);
      kb.flash(ch, true);
      renderCharProgress();
      renderTurtle();
      updateStats();
      updateTargetHint();
      if (typed >= total) {
        window.TQ.audio.play('pop');
        endGame(true);                       // 打完所有字 → 乌龟到终点
      } else {
        window.TQ.audio.play('key');
      }
    } else {
      onError(ch);
    }
  }

  function onError(ch) {
    session.record(false);
    window.TQ.audio.play('error');
    kb.flash(ch, false);
    // 绊倒：乌龟晃一下、不前进；兔子悄悄多跑一点
    elTurtle.classList.remove('stumble');
    void elTurtle.offsetWidth;
    elTurtle.classList.add('stumble');
    setTimeout(function () { elTurtle.classList.remove('stumble'); }, 460);

    rabbitPos = Math.min(100, rabbitPos + STUMBLE_BOOST);
    renderRabbit();
    updatePosReadout();

    updateStats();
    updateTargetHint();
  }

  /* ============ 兔子 AI ============ */

  /**
   * 按本局真实文本长度与该难度 3 星目标速度反推兔子步长（FIX-013）。
   * 旧实现固定 0.5/tick ≈ 47 秒到终点，与难度和文本长度都无关：
   * L1 只要 5 WPM 就能赢（几乎必胜），L5 句长随机 30–60 字符时又忽松忽紧。
   * 现在兔子到达时间 = 文本长度 ÷ (目标 WPM × PACE_RATIO)，各难度手感一致。
   */
  function paceStep(totalChars, lv) {
    // 节奏设置同样作用于兔子：慢 → 兔子更慢（更宽容），快 → 更凶（FIX-026）
    var paceSpeed = (cfg && cfg._pace && cfg._pace.speed) || 1;
    var targetWpm = ((window.TQ.engine.WPM_TARGET[lv] || 10) * PACE_RATIO * paceSpeed);
    var budgetSec = Math.max(12, (totalChars / 5) / targetWpm * 60);
    var perSec = (1000 / TICK_MS) * DUTY;          // 平均每秒推进的百分比
    return Math.max(0.22, Math.min(0.8, 100 / (perSec * budgetSec)));
  }

  function startRabbit() {
    rabbitPos = 0;
    rabbitStep = paceStep(total, level);
    rabbitPhase = 'sprint';
    rabbitPhaseEndsAt = performance.now() + SPRINT_MS;
    elRabbit.classList.add('sprinting');
    elRabbit.classList.remove('sleeping');
    renderRabbit();
    updatePosReadout();
    rabbitTimer = setInterval(tickRabbit, TICK_MS);
  }

  function tickRabbit() {
    if (!running || paused) return;
    var now = performance.now();
    if (now >= rabbitPhaseEndsAt) {
      if (rabbitPhase === 'sprint') {
        rabbitPhase = 'sleep';
        rabbitPhaseEndsAt = now + SLEEP_MS;
        elRabbit.classList.remove('sprinting');
        elRabbit.classList.add('sleeping');
      } else {
        rabbitPhase = 'sprint';
        rabbitPhaseEndsAt = now + SPRINT_MS;
        elRabbit.classList.remove('sleeping');
        elRabbit.classList.add('sprinting');
      }
    }
    if (rabbitPhase === 'sprint') {
      rabbitPos = Math.min(100, rabbitPos + rabbitStep);
    }
    renderRabbit();
    updatePosReadout();
    if (rabbitPos >= 100) {
      endGame(false);                        // 兔子先到终点
    }
  }

  // 把 0-100 映射到赛道可视区 4%-96%，避免两端裁切
  function toLeft(pos) {
    return (4 + Math.max(0, Math.min(100, pos)) * 0.92) + '%';
  }

  function renderRabbit() {
    elRabbit.style.left = toLeft(rabbitPos);
  }

  function renderTurtle() {
    var p = total > 0 ? (typed / total) * 100 : 0;
    elTurtle.style.left = toLeft(p);
  }

  function updatePosReadout() {
    var tp = total > 0 ? Math.round((typed / total) * 100) : 0;
    elPosReadout.innerHTML = '🐢 你 <b>' + tp + '%</b>　　🐰 兔子 <b>' + Math.round(rabbitPos) + '%</b>';
    if (elPos) elPos.textContent = tp + '%';
  }

  /* ============ HUD ============ */
  function updateTargetHint() {
    var ch = running && typed < total ? raceText[typed] : null;
    kb.clearHighlight();
    if (ch) kb.highlight(ch);
    var coachOn = elToggleCoach.checked;
    var hint = ch ? kb.hint(ch) : null;
    var phaseTip = '';
    if (running) {
      phaseTip = rabbitPhase === 'sleep'
        ? '　🐰 兔子睡着了，快趁机反超！'
        : '　🐰 兔子在冲刺，稳住别急！';
    }
    elHint.textContent = (coachOn && hint ? '下一个键：' + hint : '') + phaseTip;
  }

  function updateStats() {
    if (!session) return;
    var s = session.snapshot();
    elScore.textContent = s.score;
    elWpm.textContent = Math.round(s.wpm);
    elCombo.textContent = s.combo;
    elCombo.parentElement.classList.toggle('combo-hot', s.combo >= 10);
    updatePosReadout();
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
  window.TQ.game.register('race', { start: startMode });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
