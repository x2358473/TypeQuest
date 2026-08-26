/**
 * 键指如飞 TypeQuest — 小怪兽快跑模式 (modes/monster.js)
 *
 * 玩法：
 *  - 怪兽顶着字母/单词从右侧冲向左侧小屋，在它们撞门之前用键盘击退
 *  - 输入规则与打气球一致的"锁定式"：按键匹配某只怪兽的下一个待打字符即命中并锁定；
 *    锁定后须连续打完整个 Token 才能击倒；按错或按到别的怪兽首字母会切换目标
 *  - 每 BOSS_EVERY 只出现一只单词 Boss：体型更大、走得更慢，但必须打完整个单词，
 *    撞门一次扣 2 颗心（普通怪兽扣 1 颗；生命共 5 颗）
 *  - 击退目标数量即过关；生命耗尽失败
 *  - 指法教练键盘全程联动：目标键高亮 + 手指提示
 *
 * 难度参数（生成间隔 ms / 前进速度 px·s⁻¹ / 过关目标数）：
 *  L1/L2 单字母；L3/L4 单词；L5 两词短语。
 *  Boss Token 更长（单词战）：L1/L2 短单词；L3/L4 更长的常用词；L5 三词短语
 *
 * 依赖（按 index.html 加载顺序）：
 *  storage.js / words.js / audio.js / keyboard.js / engine.js / app.js / result.js
 */
(function () {
  'use strict';

  /* ============ 难度参数 ============ */
  var CFG = {
    1: { interval: 2400, speed: 42, target: 12 },
    2: { interval: 2200, speed: 46, target: 12 },
    3: { interval: 4200, speed: 34, target: 10 },
    4: { interval: 5200, speed: 30, target: 8 },
    5: { interval: 6000, speed: 26, target: 8 }
  };
  var MAX_LIVES = 5;         // 生命（心）
  var MAX_CONCURRENT = 5;    // 同屏怪兽上限
  var BOSS_EVERY = 5;        // 每 5 只出一只单词 Boss
  var HIT_LINE = 126;        // 小屋门口判定线（怪兽左缘到达即撞门，px）

  /* 普通怪兽配色 [身体主色, 深色（角/嘴/腿）] */
  var COLORS = [
    ['#34D399', '#059669'], ['#A78BFA', '#7C3AED'], ['#FB923C', '#EA580C'],
    ['#60A5FA', '#2563EB'], ['#F472B6', '#DB2777']
  ];
  /* Boss 配色（深紫 + 皇冠金） */
  var BOSS_COLOR = ['#8B5CF6', '#5B21B6'];

  /* ============ DOM ============ */
  var elScene, elField, elReady, elHint, elKb;
  var elLives, elScore, elWpm, elCombo, elProgress;
  var elLevelTag, elToggleSound, elToggleCoach;

  /* ============ 运行状态 ============ */
  var active = false;        // 场景激活（键盘监听总开关）
  var running = false;       // 游戏进行中
  var session = null;        // 引擎会话
  var monsters = [];         // 场上怪兽
  var engaged = null;        // 当前锁定的怪兽
  var lives = MAX_LIVES;
  var defeated = 0;          // 已击退数（含 Boss）
  var spawnCount = 0;        // 已生成序号（决定 Boss 出场）
  var cfg = null;
  var level = 1;
  var rafId = 0, spawnTimer = 0, statsTimer = 0, firstSpawnTimer = 0;
  var lastTs = 0, clock = 0;
  var colorIdx = 0;

  /* ============ 初始化 ============ */
  function init() {
    elScene = document.getElementById('scene-monster');
    if (!elScene) return;

    elField = document.getElementById('monster-field');
    elReady = document.getElementById('monster-ready');
    elHint = document.getElementById('monster-hint');
    elKb = document.getElementById('monster-kb');
    elLives = document.getElementById('mo-lives');
    elScore = document.getElementById('mo-score');
    elWpm = document.getElementById('mo-wpm');
    elCombo = document.getElementById('mo-combo');
    elProgress = document.getElementById('mo-progress');
    elLevelTag = document.getElementById('monster-level-tag');
    elToggleSound = document.getElementById('mo-toggle-sound');
    elToggleCoach = document.getElementById('mo-toggle-coach');

    window.TQ.app.registerScene('monster', elScene);
    window.TQ.keyboard.render(elKb);

    elScene.querySelector('.btn-back').addEventListener('click', leave);
    document.getElementById('btn-monster-start').addEventListener('click', startFromOverlay);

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
    window.TQ.app.showScene('monster');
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
    defeated = 0;
    spawnCount = 0;
    engaged = null;
    monsters = [];
    colorIdx = Math.floor(Math.random() * COLORS.length);

    elLevelTag.textContent = 'L' + level;
    document.getElementById('mo-ready-target').textContent = cfg.target;
    renderLives();
    updateStats();
    updateTargetHint();

    session = window.TQ.engine.createSession({
      difficulty: level,
      mode: 'monster',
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
    monsters.forEach(function (m) { if (m.el.parentNode) m.el.remove(); });
    monsters = [];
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
        window.TQ.app.showScene('monster');
        active = true;
        newGame(true);
      }
    });
  }

  /* ============ Token 生成 ============ */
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

  /** Boss 的单词战 Token：永远比本难度普通怪兽更长 */
  function makeBossToken() {
    switch (level) {
      case 1:
      case 2: return pickAtLeast(window.TQ.words.SHORT_WORDS, 3);   // 短单词起步
      case 3:   return pickAtLeast(window.TQ.words.COMMON_WORDS, 6);
      case 4:   return pickAtLeast(window.TQ.words.COMMON_WORDS, 7);
      case 5:   return threeWordPhrase();                            // 三词短语
      default:  return pickAtLeast(window.TQ.words.SHORT_WORDS, 3);
    }
  }

  function pickAtLeast(pool, minLen) {
    var filtered = pool.filter(function (w) { return w.length >= minLen; });
    return pick(filtered.length ? filtered : pool);
  }

  /** 从短句中截取连续三词（L5 Boss） */
  function threeWordPhrase() {
    var ws = pick(window.TQ.words.SENTENCES).split(' ');
    var start = Math.floor(Math.random() * (ws.length - 2));
    return ws.slice(start, start + 3).join(' ');
  }

  /* ============ 怪兽生成与运动 ============ */
  function spawn() {
    if (!running || monsters.length >= MAX_CONCURRENT) return;
    if (!session.state.running) session.start();            // 首只怪兽出现才开始计时

    spawnCount++;
    var isBoss = spawnCount % BOSS_EVERY === 0;
    var token = isBoss ? makeBossToken() : makeToken();
    var color = isBoss ? BOSS_COLOR : COLORS[colorIdx++ % COLORS.length];

    var el = document.createElement('div');
    el.className = 'monster' + (isBoss ? ' boss' : '');
    el.style.setProperty('--m-color', color[0]);
    el.style.setProperty('--m-dark', color[1]);

    var shape = 1 + Math.floor(Math.random() * 3);          // 三种体型微差异
    var chars = '';
    for (var i = 0; i < token.length; i++) {
      var c = token[i];
      chars += '<span class="mt-ch' + (c === ' ' ? ' mt-space' : '') + '">' +
               (c === ' ' ? '␣' : c) + '</span>';
    }
    el.innerHTML =
      '<div class="m-inner m-walk m-shape-' + shape + '">' +
        (isBoss
          ? '<i class="m-crown"></i>'
          : '<i class="m-horn l"></i><i class="m-horn r"></i>') +
        '<i class="m-eye l"></i><i class="m-eye r"></i>' +
        '<i class="m-mouth"></i>' +
        '<i class="m-leg l"></i><i class="m-leg r"></i>' +
      '</div>' +
      '<span class="monster-token">' + chars + '</span>';
    elField.appendChild(el);

    var fw = elField.clientWidth;
    var fh = elField.clientHeight;
    var w = el.offsetWidth, h = el.offsetHeight;
    var lane = Math.floor(Math.random() * 3);               // 三条步道错开站位
    var m = {
      token: token, typed: 0, el: el, w: w, h: h, boss: isBoss,
      x: fw + 30,                                            // 屏幕外右侧进场
      y: fh - 20 - h - lane * 30 - 6,                        // 草地上方三步道
      speed: cfg.speed * (0.9 + Math.random() * 0.25) * (isBoss ? 0.55 : 1),
      phase: Math.random() * Math.PI * 2
    };
    monsters.push(m);
    renderMonster(m, clock);
    updateTargetHint();
  }

  function renderMonster(m, t) {
    var bob = Math.sin(t * 7 + m.phase) * 2.2;              // 走路上下颠簸
    m.el.style.transform = 'translate3d(' + m.x + 'px,' + (m.y + bob) + 'px,0)';
  }

  function tick(ts) {
    if (!running) return;
    var dt = Math.min(100, ts - lastTs);     // 切后台保护：单帧最多 100ms
    lastTs = ts;
    clock += dt / 1000;

    for (var i = monsters.length - 1; i >= 0; i--) {
      var m = monsters[i];
      m.x -= m.speed * dt / 1000;
      renderMonster(m, clock);
      if (m.x <= HIT_LINE) hitHouse(m, i);   // 走到小屋门口 → 撞门
    }
    rafId = requestAnimationFrame(tick);
  }

  /* ============ 击退 / 撞门 ============ */
  function defeatMonster(m) {
    var idx = monsters.indexOf(m);
    if (idx >= 0) monsters.splice(idx, 1);
    if (engaged === m) engaged = null;

    defeated++;
    burstAt(m, m.boss);
    m.el.classList.add('down');
    window.TQ.audio.play(m.boss ? 'combo' : 'pop');
    setTimeout(function () { if (m.el.parentNode) m.el.remove(); }, 560);

    updateStats();
    updateTargetHint();
    if (defeated >= cfg.target) endGame(true);
  }

  function hitHouse(m, idx) {
    monsters.splice(idx, 1);
    if (engaged === m) engaged = null;

    m.el.classList.add('hit');
    setTimeout(function () { if (m.el.parentNode) m.el.remove(); }, 420);

    var dmg = m.boss ? 2 : 1;              // Boss 撞门扣 2 心
    lives = Math.max(0, lives - dmg);
    renderLives();
    window.TQ.audio.play('error');
    session.record(false);                 // 撞门计入失误（断连击、降准确率）

    elField.classList.remove('hurt');
    void elField.offsetWidth;              // 小屋/场地抖动重启动画
    elField.classList.add('hurt');

    updateStats();
    updateTargetHint();
    if (lives <= 0) endGame(false);
  }

  /** 击退特效：彩色粒子 + 扩散圆环（复用 game.css 的 pop-burst） */
  function burstAt(m, big) {
    var el = document.createElement('div');
    el.className = 'pop-burst';
    el.style.left = (m.x + m.w / 2) + 'px';
    el.style.top = (m.y + m.h / 2) + 'px';
    el.style.setProperty('--bl-color', getComputedStyle(m.el).getPropertyValue('--m-color'));
    var n = big ? 12 : 7;
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      p.className = 'pp';
      var ang = Math.random() * Math.PI * 2;
      var dist = (big ? 56 : 42) + Math.random() * (big ? 46 : 38);
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      p.style.animationDelay = (Math.random() * 60) + 'ms';
      el.appendChild(p);
    }
    elField.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, 540);
  }

  /* ============ 打字判定（锁定式，同打气球） ============ */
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
      // 未按锁定怪兽的序列 → 尝试切换到最紧迫的、首字母匹配的其他怪兽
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

  /** 从最紧迫（x 最小、离小屋最近）到最远，找首字母匹配的怪兽 */
  function findByFirstChar(ch, exclude) {
    var sorted = monsters.slice().sort(function (a, b) { return a.x - b.x; });
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i] !== exclude && sorted[i].token[0] === ch) return sorted[i];
    }
    return null;
  }

  function engage(m) {
    engaged = m;
    m.el.classList.add('engaged');
    renderTokenProgress(m);
  }

  function disengage() {
    if (!engaged) return;
    engaged.el.classList.remove('engaged');
    engaged.typed = 0;
    renderTokenProgress(engaged);
    engaged = null;
  }

  function advance(m) {
    var ch = m.token[m.typed];
    session.record(true);
    window.TQ.keyboard.flash(ch, true);
    m.typed++;
    renderTokenProgress(m);
    if (m.typed >= m.token.length) {
      defeatMonster(m);                     // 击退音效在 defeatMonster 内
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

  function renderTokenProgress(m) {
    var spans = m.el.querySelectorAll('.mt-ch');
    for (var i = 0; i < spans.length; i++) {
      spans[i].classList.toggle('done', i < m.typed);
      spans[i].classList.toggle('cur', engaged === m && i === m.typed);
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

  /** 目标键高亮与指法提示：锁定怪兽的下一字符；未锁定时提示最紧迫怪兽的首字母 */
  function updateTargetHint() {
    var ch = null;
    if (engaged) {
      ch = engaged.token[engaged.typed];
    } else {
      var closest = null;
      monsters.forEach(function (m) {
        if (!closest || m.x < closest.x) closest = m;
      });
      if (closest) ch = closest.token[0];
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
    elProgress.textContent = defeated + '/' + cfg.target;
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
  window.TQ.game.register('monster', { start: startMode });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
