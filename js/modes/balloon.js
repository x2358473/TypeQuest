/**
 * 键指如飞 TypeQuest — 打气球模式 (modes/balloon.js)
 *
 * 玩法：
 *  - 气球带着字母/单词/短语从天而降，在落地（草地）前用键盘打爆
 *  - 输入规则：按键匹配某只气球的"下一个待打字符"即命中该气球并锁定（engaged）；
 *    锁定后须连续打完整个 Token 才能击破；按错或按到别的气球首字母会切换目标
 *  - 气球落地损失一颗心（共 5 颗）；击破目标数量即过关
 *  - 指法教练键盘全程联动：目标键高亮 + 手指提示
 *
 * 难度参数（生成间隔 ms / 下落速度 px·s⁻¹ / 过关目标数）：
 *  L1/L2 单字母；L3/L4 整词；L5 两词短语（练空格）
 *
 * 依赖（按 index.html 加载顺序）：
 *  storage.js / words.js / audio.js / keyboard.js / engine.js / app.js / result.js
 */
(function () {
  'use strict';

  /* ============ 难度参数 ============ */
  var CFG = {
    1: { interval: 1300, speed: 34, target: 20 },
    2: { interval: 1200, speed: 38, target: 20 },
    3: { interval: 3000, speed: 26, target: 15 },
    4: { interval: 3600, speed: 23, target: 12 },
    5: { interval: 4400, speed: 20, target: 10 }
  };
  var MAX_LIVES = 5;         // 生命（心）
  var MAX_CONCURRENT = 6;    // 同屏气球上限（防堆积压迫）

  /* 气球配色 [主色, 深色（结/文字底）] */
  var COLORS = [
    ['#FF6B6B', '#DE4B4B'], ['#FFA94D', '#E08A2E'], ['#FFD43B', '#D9B60F'],
    ['#69DB7C', '#43A85A'], ['#4DABF7', '#2E86CE'], ['#B197FC', '#8465E3']
  ];

  /* ============ DOM ============ */
  var elScene, elField, elReady, elHint, elKb;
  var elLives, elScore, elWpm, elCombo, elProgress;
  var elLevelTag, elToggleSound, elToggleCoach;

  /* ============ 运行状态 ============ */
  var active = false;        // 场景激活（键盘监听总开关）
  var running = false;       // 游戏进行中
  var session = null;        // 引擎会话
  var balloons = [];         // 场上气球
  var engaged = null;        // 当前锁定的气球
  var lives = MAX_LIVES;
  var popped = 0;            // 已击破数
  var cfg = null;
  var level = 1;
  var rafId = 0, spawnTimer = 0, statsTimer = 0, firstSpawnTimer = 0;
  var lastTs = 0, clock = 0;
  var colorIdx = 0;

  /* ============ 初始化 ============ */
  function init() {
    elScene = document.getElementById('scene-balloon');
    if (!elScene) return;

    elField = document.getElementById('balloon-field');
    elReady = document.getElementById('balloon-ready');
    elHint = document.getElementById('balloon-hint');
    elKb = document.getElementById('balloon-kb');
    elLives = document.getElementById('bl-lives');
    elScore = document.getElementById('bl-score');
    elWpm = document.getElementById('bl-wpm');
    elCombo = document.getElementById('bl-combo');
    elProgress = document.getElementById('bl-progress');
    elLevelTag = document.getElementById('balloon-level-tag');
    elToggleSound = document.getElementById('bl-toggle-sound');
    elToggleCoach = document.getElementById('bl-toggle-coach');

    window.TQ.app.registerScene('balloon', elScene);
    window.TQ.keyboard.render(elKb);

    elScene.querySelector('.btn-back').addEventListener('click', leave);
    document.getElementById('btn-balloon-start').addEventListener('click', startFromOverlay);

    elToggleSound.addEventListener('change', function () {
      window.TQ.audio.setEnabled(elToggleSound.checked);
      if (elToggleSound.checked) window.TQ.audio.play('click');
    });
    elToggleCoach.addEventListener('change', function () {
      window.TQ.keyboard.setCoachVisible(elToggleCoach.checked);
      updateTargetHint();
    });

    document.addEventListener('keydown', onKey);
  }

  /* ============ 入口 / 退出 ============ */
  function startMode() {
    window.TQ.audio.unlock();          // 来自菜单卡片点击的手势
    window.TQ.audio.play('click');
    active = true;
    window.TQ.app.showScene('balloon');
    syncToggles();
    newGame(false);                    // 展示开场说明
  }

  function startFromOverlay() {
    if (running) return;                 // 防重复启动
    window.TQ.audio.unlock();
    window.TQ.audio.play('click');
    elReady.hidden = true;
    beginPlay();
  }

  function leave() {
    active = false;
    if (session && !session.state.finished) session.finish(false);   // 中途退出不计成绩
    cleanup();
    window.TQ.keyboard.clearHighlight();
    window.TQ.app.refreshMenu();
    window.TQ.app.showScene('menu');
  }

  function syncToggles() {
    var settings = window.TQ.storage.load().settings;
    elToggleSound.checked = settings.soundOn;
    elToggleCoach.checked = settings.coachOn;
    window.TQ.keyboard.setCoachVisible(settings.coachOn);
  }

  /* ============ 一局生命周期 ============ */
  function newGame(autoStart) {
    cleanup();

    var save = window.TQ.storage.load();
    level = save.difficulty;
    cfg = CFG[level] || CFG[1];

    lives = MAX_LIVES;
    popped = 0;
    engaged = null;
    balloons = [];
    colorIdx = Math.floor(Math.random() * COLORS.length);

    elLevelTag.textContent = 'L' + level;
    document.getElementById('ready-target').textContent = cfg.target;
    renderLives();
    updateStats();
    updateTargetHint();

    session = window.TQ.engine.createSession({
      difficulty: level,
      mode: 'balloon',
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
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
    firstSpawnTimer = setTimeout(spawn, 700);
    spawnTimer = setInterval(spawn, cfg.interval);
    statsTimer = setInterval(updateStats, 500);
  }

  function cleanup() {
    running = false;
    cancelAnimationFrame(rafId);
    clearInterval(spawnTimer);
    clearInterval(statsTimer);
    clearTimeout(firstSpawnTimer);
    balloons.forEach(function (b) { if (b.el.parentNode) b.el.remove(); });
    balloons = [];
    engaged = null;
    elField.querySelectorAll('.pop-burst').forEach(function (el) { el.remove(); });
    elHint.textContent = '';
  }

  function endGame(completed) {
    cleanup();
    active = false;                      // 结算页不再接收游戏按键（防误重启）
    var result = session.finish(completed);
    window.TQ.result.show(result, {
      onRetry: function () {
        window.TQ.app.showScene('balloon');
        active = true;
        newGame(true);
      }
    });
  }

  /* ============ 气球生成与运动 ============ */
  function makeToken() {
    switch (level) {
      case 1: return pick(window.TQ.words.HOME_KEYS);
      case 2: return pick(window.TQ.words.ALL_LETTERS);
      case 3:
      case 4: return window.TQ.words.stream(level, 1);      // 单个单词
      case 5: return window.TQ.words.phrases(1)[0];         // 两词短语
      default: return pick(window.TQ.words.HOME_KEYS);
    }
  }

  function spawn() {
    if (!running || balloons.length >= MAX_CONCURRENT) return;
    if (!session.state.running) session.start();            // 首只气球出现才开始计时

    var token = makeToken();
    var color = COLORS[colorIdx++ % COLORS.length];

    var el = document.createElement('div');
    el.className = 'balloon';
    el.style.setProperty('--bl-color', color[0]);
    el.style.setProperty('--bl-dark', color[1]);
    var chars = '';
    for (var i = 0; i < token.length; i++) {
      var c = token[i];
      chars += '<span class="bt-ch' + (c === ' ' ? ' bt-space' : '') + '">' +
               (c === ' ' ? '␣' : c) + '</span>';
    }
    el.innerHTML = '<span class="balloon-token">' + chars + '</span>';
    elField.appendChild(el);

    var fw = elField.clientWidth;
    var w = el.offsetWidth, h = el.offsetHeight;
    var b = {
      token: token, typed: 0, el: el, w: w, h: h,
      x: 14 + Math.random() * Math.max(10, fw - w - 28),
      y: -h - 8,
      speed: cfg.speed * (0.9 + Math.random() * 0.25),
      phase: Math.random() * Math.PI * 2,
      swayAmp: 5 + Math.random() * 9,
      swaySpeed: 1.1 + Math.random() * 1.1
    };
    balloons.push(b);
    renderBalloon(b, 0);
    updateTargetHint();
  }

  function renderBalloon(b, t) {
    var sway = Math.sin(t * b.swaySpeed + b.phase) * b.swayAmp;
    b.el.style.transform = 'translate3d(' + (b.x + sway) + 'px,' + b.y + 'px,0)';
  }

  function tick(ts) {
    if (!running) return;
    var dt = Math.min(100, ts - lastTs);     // 切后台保护：单帧最多 100ms
    lastTs = ts;
    clock += dt / 1000;

    var fieldH = elField.clientHeight;
    for (var i = balloons.length - 1; i >= 0; i--) {
      var b = balloons[i];
      b.y += b.speed * dt / 1000;
      renderBalloon(b, clock);
      // 气球大半没入草地 → 逃脱
      if (b.y + b.h * 0.62 >= fieldH) escapeBalloon(b, i);
    }
    rafId = requestAnimationFrame(tick);
  }

  /* ============ 击破 / 逃脱 ============ */
  function popBalloon(b) {
    var idx = balloons.indexOf(b);
    if (idx >= 0) balloons.splice(idx, 1);
    if (engaged === b) engaged = null;

    popped++;
    burst(b);
    b.el.remove();
    window.TQ.audio.play('pop');

    updateStats();
    updateTargetHint();
    if (popped >= cfg.target) endGame(true);
  }

  function escapeBalloon(b, idx) {
    balloons.splice(idx, 1);
    if (engaged === b) engaged = null;

    b.el.classList.add('escaped');
    setTimeout(function () { if (b.el.parentNode) b.el.remove(); }, 320);

    lives--;
    renderLives();
    window.TQ.audio.play('error');
    session.record(false);                 // 逃脱计入失误（断连击、降准确率）

    elField.classList.remove('hurt');
    void elField.offsetWidth;
    elField.classList.add('hurt');

    updateStats();
    updateTargetHint();
    if (lives <= 0) endGame(false);
  }

  /** 击破特效：彩色粒子 + 扩散圆环 */
  function burst(b) {
    var el = document.createElement('div');
    el.className = 'pop-burst';
    el.style.left = (b.x + b.w / 2) + 'px';
    el.style.top = (b.y + b.h / 2) + 'px';
    el.style.setProperty('--bl-color', getComputedStyle(b.el).getPropertyValue('--bl-color'));
    for (var i = 0; i < 7; i++) {
      var p = document.createElement('i');
      p.className = 'pp';
      var ang = Math.random() * Math.PI * 2;
      var dist = 42 + Math.random() * 38;
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      p.style.animationDelay = (Math.random() * 60) + 'ms';
      el.appendChild(p);
    }
    elField.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, 540);
  }

  /* ============ 打字判定 ============ */
  function onKey(e) {
    if (!active) return;
    if (e.key === 'Escape') { leave(); return; }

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

    resolveKey(e.key.toLowerCase());
  }

  function resolveKey(ch) {
    if (engaged) {
      var expected = engaged.token[engaged.typed];
      if (ch === expected) { advance(engaged); return; }
      // 未按锁定气球的序列 → 尝试切换到最低的、首字母匹配的其他气球
      var alt = findByFirstChar(ch, engaged);
      if (alt) {
        disengage();
        engage(alt);
        advance(alt);
        return;
      }
      onError(ch);
    } else {
      var target = findByFirstChar(ch, null);
      if (target) {
        engage(target);
        advance(target);
        return;
      }
      onError(ch);
    }
  }

  /** 从最低（最紧迫）到最高，找首字母匹配的气球 */
  function findByFirstChar(ch, exclude) {
    var sorted = balloons.slice().sort(function (a, b) { return b.y - a.y; });
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i] !== exclude && sorted[i].token[0] === ch) return sorted[i];
    }
    return null;
  }

  function engage(b) {
    engaged = b;
    b.el.classList.add('engaged');
    renderTokenProgress(b);
  }

  function disengage() {
    if (!engaged) return;
    engaged.el.classList.remove('engaged');
    engaged.typed = 0;
    renderTokenProgress(engaged);
    engaged = null;
  }

  function advance(b) {
    var ch = b.token[b.typed];
    session.record(true);
    window.TQ.keyboard.flash(ch, true);
    b.typed++;
    renderTokenProgress(b);
    if (b.typed >= b.token.length) {
      popBalloon(b);                        // pop 音效在 popBalloon 内
    } else {
      window.TQ.audio.play('key');
    }
    updateStats();
    updateTargetHint();
  }

  function onError(ch) {
    session.record(false);
    window.TQ.audio.play('error');
    window.TQ.keyboard.flash(ch, false);
    updateStats();
  }

  function renderTokenProgress(b) {
    var spans = b.el.querySelectorAll('.bt-ch');
    for (var i = 0; i < spans.length; i++) {
      spans[i].classList.toggle('done', i < b.typed);
      spans[i].classList.toggle('cur', engaged === b && i === b.typed);
    }
  }

  /* ============ HUD ============ */
  function renderLives() {
    var html = '';
    for (var i = 0; i < MAX_LIVES; i++) {
      html += '<svg class="heart' + (i < lives ? '' : ' lost') + '" viewBox="0 0 24 24">' +
              '<path fill="currentColor" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' +
              '</svg>';
    }
    elLives.innerHTML = html;
  }

  /** 目标键高亮与指法提示：锁定气球的下一字符；未锁定时提示最低气球的首字母 */
  function updateTargetHint() {
    var ch = null;
    if (engaged) {
      ch = engaged.token[engaged.typed];
    } else {
      var lowest = null;
      balloons.forEach(function (b) {
        if (!lowest || b.y > lowest.y) lowest = b;
      });
      if (lowest) ch = lowest.token[0];
    }

    window.TQ.keyboard.clearHighlight();
    if (ch) window.TQ.keyboard.highlight(ch);

    var coachOn = elToggleCoach.checked;
    var hint = ch ? window.TQ.keyboard.hint(ch) : null;
    elHint.textContent = (coachOn && hint) ? '下一个键：' + hint : '';
  }

  function updateStats() {
    if (!session) return;
    var s = session.snapshot();
    elScore.textContent = s.score;
    elWpm.textContent = Math.round(s.wpm);
    elCombo.textContent = s.combo;
    elProgress.textContent = popped + '/' + cfg.target;
    elCombo.parentElement.classList.toggle('combo-hot', s.combo >= 10);
  }

  /* ============ 工具 ============ */
  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /* ============ 游戏模式注册表（后续模式复用） ============ */
  window.TQ.game = window.TQ.game || {
    modes: {},
    register: function (id, def) { this.modes[id] = def; },
    start: function (id) {
      var m = this.modes[id];
      if (m && typeof m.start === 'function') m.start();
    }
  };
  window.TQ.game.register('balloon', { start: startMode });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
