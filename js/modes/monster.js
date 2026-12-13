/**
 * 键指如飞 TypeQuest — 小怪兽快跑模式 (modes/monster.js)
 *
 * 玩法：
 *  - 怪兽顶着字母/单词从右侧冲向左侧小屋，在它们撞门之前用键盘击退
 *  - 输入规则与打气球一致的"锁定式"：按键匹配某只怪兽的下一个待打字符即命中并锁定；
 *    锁定后须连续打完整个 Token 才能击倒；按到别的怪兽的待打字符会切换目标，
 *    被切走的怪兽**保留已打进度**，按它剩下的字符即可接回来（FIX-012）
 *  - 每 BOSS_EVERY 只出现一只单词 Boss：体型更大、走得更慢，但必须打完整个单词，
 *    撞门一次扣 2 颗心（普通怪兽扣 1 颗；生命共 5 颗）
 *  - 击退目标数量即过关；生命耗尽失败
 *  - 指法教练键盘全程联动：目标键高亮 + 手指提示
 *
 * 难度参数（生成间隔 ms / 前进速度 px·s⁻¹ / 过关目标数）：
 *  L1/L2 单字母；L3/L4 单词；L5 两词短语。
 *  Boss Token 更长（单词战）：L1/L2 短单词；L3/L4 更长的常用词；L5 三词短语
 *
 * 场景生命周期 / 输入判定 / HUD 全部由 typing-scene.js 的基类提供（FIX-009），
 * 本文件只描述"怪兽"这件东西：怎么生成、怎么走、怎么算撞门。
 *
 * 依赖（按 index.html 加载顺序）：
 *  storage.js / words.js / audio.js / keyboard.js / engine.js / app.js / result.js
 *  / modes/typing-scene.js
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

  var colorIdx = 0;
  var spawnCount = 0;        // 已生成序号（决定 Boss 出场）

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /* ============ Token ============ */
  /** 下一只出场的是不是 Boss（生成序号从 1 开始，每 BOSS_EVERY 只一次） */
  function nextIsBoss() {
    return (spawnCount + 1) % BOSS_EVERY === 0;
  }

  function makeNormalToken(level) {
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
  function makeBossToken(level) {
    switch (level) {
      case 1:
      case 2: return pickAtLeast(window.TQ.words.SHORT_WORDS, 3);   // 短单词起步
      case 3: return pickAtLeast(window.TQ.words.COMMON_WORDS, 6);
      case 4: return pickAtLeast(window.TQ.words.COMMON_WORDS, 7);
      case 5: return threeWordPhrase();                             // 三词短语
      default: return pickAtLeast(window.TQ.words.SHORT_WORDS, 3);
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

  /* ============ 生成：从右侧冲进来的一只怪兽 ============ */
  function spawnEntity(token, ctx) {
    var st = ctx.st;
    var fw = st.field.clientWidth;
    var fh = st.field.clientHeight;
    if (!fw || !fh) return null;

    var isBoss = nextIsBoss();
    spawnCount++;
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
    st.field.appendChild(el);

    var w = el.offsetWidth, h = el.offsetHeight;
    var lane = Math.floor(Math.random() * 3);               // 三条步道错开站位
    return {
      el: el, w: w, h: h, boss: isBoss,
      x: fw + 30,                                            // 屏幕外右侧进场
      y: fh - 20 - h - lane * 30 - 6,                        // 草地上方三步道
      speed: st.cfg.speed * (0.9 + Math.random() * 0.25) * (isBoss ? 0.55 : 1),
      phase: Math.random() * Math.PI * 2
    };
  }

  /* ============ 运动 ============ */
  function renderEntity(m, clock) {
    var bob = Math.sin(clock * 7 + m.phase) * 2.2;          // 走路上下颠簸
    m.el.style.transform = 'translate3d(' + m.x + 'px,' + (m.y + bob) + 'px,0)';
  }

  /** 推进一帧；走到小屋门口即算撞门 */
  function stepEntity(m, dtSec, ctx) {
    m.x -= m.speed * dtSec;
    renderEntity(m, ctx.st.clock);
    return m.x <= HIT_LINE;
  }

  /** resize 后把怪兽钳回场地内（右侧场外 / 小屋上都不允许）—— FIX-014 */
  function relocateEntity(m, fw, fh) {
    m.x = Math.max(HIT_LINE + 4, Math.min(m.x, fw - 10));
    m.y = Math.max(0, Math.min(m.y, fh - m.h - 6));
  }

  /* ============ 结局 ============ */
  function onDefeat(m, ctx) {
    ctx.burst(m, m.boss
      ? { colorVar: '--m-color', count: 12, dist: 56, spread: 46 }
      : { colorVar: '--m-color', count: 7, dist: 42, spread: 38 });
    m.el.classList.add('down');
    window.TQ.audio.play(m.boss ? 'combo' : 'pop');
    setTimeout(function () { if (m.el.parentNode) m.el.remove(); }, 560);
  }

  /* ============ 场景实例 ============ */
  var scene = window.TQ.typingScene.create({
    id: 'monster',
    config: CFG,
    maxLives: MAX_LIVES,
    maxConcurrent: MAX_CONCURRENT,
    charSelector: '.mt-ch',
    escapeVisual: { cls: 'hit', delay: 420 },
    dom: {
      field: 'monster-field',
      ready: 'monster-ready',
      readyTarget: 'mo-ready-target',
      hint: 'monster-hint',
      kb: 'monster-kb',
      lives: 'mo-lives',
      score: 'mo-score',
      wpm: 'mo-wpm',
      combo: 'mo-combo',
      progress: 'mo-progress',
      levelTag: 'monster-level-tag',
      toggleSound: 'mo-toggle-sound',
      toggleCoach: 'mo-toggle-coach',
      startBtn: 'btn-monster-start'
    },
    // 每第 5 只出 Boss：Token 更长、走得更慢、撞门扣 2 心
    makeToken: function (level) {
      return nextIsBoss() ? makeBossToken(level) : makeNormalToken(level);
    },
    spawnEntity: spawnEntity,
    renderEntity: renderEntity,
    stepEntity: stepEntity,
    relocateEntity: relocateEntity,
    onDefeat: onDefeat,
    /** Boss 撞门扣 2 颗心 */
    damageOf: function (m) { return m.boss ? 2 : 1; },
    /** 越靠左（离小屋越近）越紧迫 */
    order: function (a, b) { return a.x - b.x; },
    onNewGame: function () {
      colorIdx = Math.floor(Math.random() * COLORS.length);
      spawnCount = 0;
    }
  });

  window.TQ.game.register('monster', { start: scene.startMode });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scene.init);
  } else {
    scene.init();
  }
})();
