/**
 * 键指如飞 TypeQuest — 打气球模式 (modes/balloon.js)
 *
 * 玩法：
 *  - 气球带着字母/单词/短语从天而降，在落地（草地）前用键盘打爆
 *  - 输入规则：按键匹配某只气球的"下一个待打字符"即命中该气球并锁定（engaged）；
 *    锁定后须连续打完整个 Token 才能击破；按到别的气球的待打字符会切换目标，
 *    被切走的气球**保留已打进度**，按它剩下的字符即可接回来（FIX-012）
 *  - 气球落地损失一颗心（共 5 颗）；击破目标数量即过关
 *  - 指法教练键盘全程联动：目标键高亮 + 手指提示
 *
 * 难度参数（生成间隔 ms / 下落速度 px·s⁻¹ / 过关目标数）：
 *  L1/L2 单字母；L3/L4 整词；L5 两词短语（练空格）
 *
 * 场景生命周期 / 输入判定 / HUD 全部由 typing-scene.js 的基类提供（FIX-009），
 * 本文件只描述"气球"这件东西：怎么生成、怎么飘、怎么算落地。
 *
 * 依赖（按 index.html 加载顺序）：
 *  storage.js / words.js / audio.js / keyboard.js / engine.js / app.js / result.js
 *  / modes/typing-scene.js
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
  var LANES = 5;             // 车道数（FIX-010）

  /* 气球配色 [主色, 深色（结/文字底）] */
  var COLORS = [
    ['#FF6B6B', '#DE4B4B'], ['#FFA94D', '#E08A2E'], ['#FFD43B', '#D9B60F'],
    ['#69DB7C', '#43A85A'], ['#4DABF7', '#2E86CE'], ['#B197FC', '#8465E3']
  ];

  var colorIdx = 0;

  /* ============ Token ============ */
  function makeToken(level) {
    switch (level) {
      case 1: return pick(window.TQ.words.HOME_KEYS);
      case 2: return pick(window.TQ.words.ALL_LETTERS);
      case 3:
      case 4: return window.TQ.words.stream(level, 1);      // 单个单词
      case 5: return window.TQ.words.phrases(1)[0];         // 两词短语
      default: return pick(window.TQ.words.HOME_KEYS);
    }
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /* ============ 生成：从天而降的一只气球 ============ */
  function spawnEntity(token, ctx) {
    var st = ctx.st;
    var fw = st.field.clientWidth;
    if (!fw) return null;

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
    st.field.appendChild(el);

    var w = el.offsetWidth, h = el.offsetHeight;
    return {
      el: el, w: w, h: h,
      x: pickLaneX(w, fw, st.entities),                      // 分车道，避免字母互相遮挡（FIX-010）
      y: -h - 8,
      speed: st.cfg.speed * (0.9 + Math.random() * 0.25),
      phase: Math.random() * Math.PI * 2,
      swayAmp: 3 + Math.random() * 5,                        // 摆幅收小，减少跨车道压字
      swaySpeed: 1.1 + Math.random() * 1.1
    };
  }

  /** 把场地均分成 LANES 条车道，优先挑"顶部还没有气球"的那条 */
  function pickLaneX(w, fw, balloons) {
    var laneW = fw / LANES;
    var order = [];
    for (var i = 0; i < LANES; i++) order.push(i);
    order.sort(function () { return Math.random() - 0.5; });   // 打乱优先序

    var fallbackX = null, fallbackGap = -1;
    for (var j = 0; j < order.length; j++) {
      var x = clampX(order[j] * laneW + Math.max(0, (laneW - w) / 2), w, fw);
      // 与"顶部区域"已有气球的最近水平距离
      var nearest = Infinity;
      balloons.forEach(function (b) {
        if (b.y < b.h * 3) nearest = Math.min(nearest, Math.abs(b.x - x));
      });
      if (nearest > Math.max(w, 10) * 1.05) return x;          // 这条道上方是空的
      if (nearest > fallbackGap) { fallbackGap = nearest; fallbackX = x; }
    }
    // 五条道都挤着气球时，退而求其次：选离最近气球最远的那条，避免字叠在一起
    return fallbackX === null ? clampX(order[0] * laneW, w, fw) : fallbackX;
  }

  function clampX(x, w, fw) {
    return Math.max(2, Math.min(fw - w - 2, x));
  }

  /* ============ 运动 ============ */
  function renderEntity(b, clock) {
    var sway = Math.sin(clock * b.swaySpeed + b.phase) * b.swayAmp;
    b.el.style.transform = 'translate3d(' + (b.x + sway) + 'px,' + b.y + 'px,0)';
  }

  /** 推进一帧；落地（大半没入草地）即算逃脱 */
  function stepEntity(b, dtSec, ctx) {
    b.y += b.speed * dtSec;
    renderEntity(b, ctx.st.clock);
    return b.y + b.h * 0.62 >= ctx.st.field.clientHeight;
  }

  /** resize 后把气球拉回场地内（纵轴不动：缩小窗口本就该更快落地）—— FIX-014 */
  function relocateEntity(b, fw) {
    b.x = clampX(b.x, b.w, fw);
  }

  /* ============ 结局 ============ */
  function onDefeat(b, ctx) {
    ctx.burst(b, { colorVar: '--bl-color', count: 7, dist: 42, spread: 38 });
    b.el.remove();
    window.TQ.audio.play('pop');
  }

  /* ============ 场景实例 ============ */
  var scene = window.TQ.typingScene.create({
    id: 'balloon',
    config: CFG,
    maxLives: MAX_LIVES,
    maxConcurrent: MAX_CONCURRENT,
    charSelector: '.bt-ch',
    escapeVisual: { cls: 'escaped', delay: 320 },
    dom: {
      field: 'balloon-field',
      ready: 'balloon-ready',
      readyTarget: 'ready-target',
      hint: 'balloon-hint',
      kb: 'balloon-kb',
      lives: 'bl-lives',
      score: 'bl-score',
      wpm: 'bl-wpm',
      combo: 'bl-combo',
      progress: 'bl-progress',
      levelTag: 'balloon-level-tag',
      toggleSound: 'bl-toggle-sound',
      toggleCoach: 'bl-toggle-coach',
      startBtn: 'btn-balloon-start'
    },
    makeToken: makeToken,
    spawnEntity: spawnEntity,
    renderEntity: renderEntity,
    stepEntity: stepEntity,
    relocateEntity: relocateEntity,
    onDefeat: onDefeat,
    /** 越靠下越紧迫 */
    order: function (a, b) { return b.y - a.y; },
    onNewGame: function () { colorIdx = Math.floor(Math.random() * COLORS.length); }
  });

  window.TQ.game.register('balloon', { start: scene.startMode });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scene.init);
  } else {
    scene.init();
  }
})();
