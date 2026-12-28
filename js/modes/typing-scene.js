/**
 * 键指如飞 TypeQuest — 打字场景基类 (modes/typing-scene.js)
 *
 * ## 为什么要这一层（FIX-009）
 *
 * 「打气球」与「小怪兽快跑」共用同一套输入模型：按键锁定目标 → 连续打完整个 Token →
 * 按到别处则切换目标（原目标保留已打进度，FIX-012）。最初两个文件各写了一份（28 个同名函数里 24 个逐行相同），
 * 同一个缺陷要修两遍，而且已经漂移过：气球有车道分配、怪兽没有；气球的 resize
 * 只校横轴、怪兽校两个轴。FIX-012（换目标保进度）正要动这段输入模型，先把它收成
 * 一份再做，否则就得改两遍。
 *
 * ## 本文件负责（与玩法无关的部分）
 *
 * - 场景生命周期：init / startMode / startFromOverlay / stop / leave / 重玩
 * - 一局生命周期：newGame / beginPlay / cleanup / pause / resume / endGame
 * - 定时器：rAF 主循环、生成间隔、HUD 刷新、resize 防抖
 * - 输入判定：onKey / resolveKey / findTarget / engage / disengage / advance / onError
 * - HUD：生命、分数、WPM、连击、进度、目标键高亮与指法提示
 * - 通用特效：爆裂粒子（burst）
 *
 * ## 子类只描述「实体是什么」
 *
 * 生成什么 Token、怎么动、什么时候算逃脱、击破/逃脱时的视效。见下方 spec 契约。
 *
 * ## spec 契约
 *
 * | 字段 | 必需 | 说明 |
 * |------|------|------|
 * | `id` | ✓ | 模式 id；场景 DOM 为 `#scene-<id>`，引擎 `mode` 同名 |
 * | `dom` | ✓ | 元素 id 表，见文件末尾 `DOM_KEYS` |
 * | `config` | ✓ | 难度参数表 `{1..5: {interval, speed?, target}}` |
 * | `maxLives` | | 生命上限，默认 5 |
 * | `maxConcurrent` | ✓ | 同屏实体上限 |
 * | `charSelector` | ✓ | 实体内部"逐字符"span 的选择器（`.bt-ch` / `.mt-ch`） |
 * | `makeToken(level)` | ✓ | 生成本次要打的 Token |
 * | `spawnEntity(token, ctx)` | ✓ | 建 DOM、追加到场地、返回实体（须含 `el/token/typed/x/y/w/h/speed`） |
 * | `renderEntity(e, clock)` | ✓ | 按当前坐标写 `transform` |
 * | `stepEntity(e, dtSec, ctx)` | ✓ | 推进一帧；返回 `true` 表示已逃脱/撞门 |
 * | `relocateEntity(e, fw, fh)` | | resize 后把实体钳回可视区（基类随后重绘） |
 * | `onDefeat(e, ctx)` | ✓ | Token 打完时的视效与音效（实体已出列） |
 * | `escapeVisual` | | `{cls, delay}`：逃脱/撞门时加的类与延时移除 |
 * | `damageOf(e)` | | 逃脱扣几颗心，默认 1（Boss 用 2） |
 * | `order(a, b)` | ✓ | 紧迫度排序比较器（最紧迫的排前面，用于切换与提示） |
 * | `progressText(st)` | | 进度文案，默认 `cleared/target` |
 * | `onNewGame(ctx)` / `onInit(ctx)` | | 子类自己的初始化钩子 |
 *
 * ## 钩子里的 ctx
 *
 * `ctx.st`（运行状态：entities/engaged/cfg/level/clock/lives/cleared/field…）、
 * `ctx.dom`（元素表）、`ctx.pick(arr)`、`ctx.burst(e, opts)`、`ctx.scene()`（场景实例）
 *
 * 依赖（按 index.html 加载顺序）：storage / words / audio / keyboard / engine / app
 */
(function () {
  'use strict';

  var HEART_PATH = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3' +
                   'c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5' +
                   'c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

  /** spec.dom 支持的键（缺失即报错，避免静默取到 null） */
  var DOM_KEYS = [
    'field', 'ready', 'readyTarget', 'hint', 'kb', 'lives', 'score', 'wpm',
    'combo', 'progress', 'levelTag', 'toggleSound', 'toggleCoach', 'startBtn'
  ];

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function create(spec) {
    /* ============ 运行状态 ============ */
    var st = {
      active: false,        // 场景激活（键盘监听总开关）
      running: false,       // 游戏进行中
      paused: false,        // 切到后台时冻结（FIX-007）
      session: null,        // 引擎会话
      level: 1,
      cfg: null,
      entities: [],         // 场上实体
      engaged: null,        // 当前锁定的实体
      lives: 0,
      cleared: 0,           // 已击破/击退数
      clock: 0,             // 动画时钟（秒）
      field: null
    };

    var dom = {};
    var kb = null;
    var rafId = 0, spawnTimer = 0, statsTimer = 0, firstSpawnTimer = 0, resizeTimer = 0;
    var lastTs = 0;
    var api = {};

    /* ============ 交给子类钩子的上下文 ============ */
    var ctx = {
      st: st,
      dom: dom,
      pick: pick,
      burst: burst,
      scene: function () { return api; }
    };

    /* ============ 初始化 ============ */
    function init() {
      var elScene = document.getElementById('scene-' + spec.id);
      if (!elScene) return;

      DOM_KEYS.forEach(function (key) {
        var id = spec.dom[key];
        if (!id) return;
        dom[key] = document.getElementById(id);
        if (!dom[key]) throw new Error('[typing-scene] 缺少元素 #' + id);
      });
      st.field = dom.field;

      // 生命周期钩子：切场先收尾（FIX-008）、切后台冻结（FIX-007）
      window.TQ.app.registerScene(spec.id, elScene, {
        onLeave: stop,
        onHide: pause,
        onShow: resume
      });

      kb = window.TQ.keyboard.render(dom.kb);

      elScene.querySelector('.btn-back').addEventListener('click', leave);
      dom.startBtn.addEventListener('click', startFromOverlay);

      dom.toggleSound.addEventListener('change', function () {
        window.TQ.audio.setEnabled(dom.toggleSound.checked);
        if (dom.toggleSound.checked) window.TQ.audio.play('click');
      });
      dom.toggleCoach.addEventListener('change', function () {
        kb.setCoachVisible(dom.toggleCoach.checked);
        window.TQ.app.setSetting('coachOn', dom.toggleCoach.checked);   // 落盘（FIX-004）
        updateTargetHint();
      });

      document.addEventListener('keydown', onKey);
      window.addEventListener('resize', onResize);       // 窗口变化后把实体拉回可视区（FIX-014）

      if (spec.onInit) spec.onInit(ctx);
    }

    /**
     * 窗口尺寸变化：实体坐标是绝对像素，场地变窄后可能跑到可视区外。
     * 具体钳制规则交给子类（气球只校横轴，怪兽校两个轴）—— FIX-014
     */
    function onResize() {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        if (!st.field) return;
        var fw = st.field.clientWidth, fh = st.field.clientHeight;
        if (!fw || !fh) return;                          // 场景不可见时忽略
        if (!spec.relocateEntity) return;
        st.entities.forEach(function (e) {
          spec.relocateEntity(e, fw, fh, ctx);
          spec.renderEntity(e, st.clock);
        });
      }, 120);
    }

    /* ============ 入口 / 退出 ============ */
    function startMode() {
      window.TQ.audio.unlock();          // 来自菜单卡片点击的手势
      window.TQ.audio.play('click');
      st.active = true;
      window.TQ.app.showScene(spec.id);
      syncToggles();
      newGame(false);                    // 展示开场说明
    }

    function startFromOverlay() {
      if (st.running) return;             // 防重复启动
      window.TQ.audio.unlock();
      window.TQ.audio.play('click');
      dom.ready.hidden = true;
      beginPlay();
    }

    /** 收尾（不导航）：离开场景或切走时调用，可重复调用 */
    function stop() {
      st.active = false;
      if (st.session && !st.session.state.finished) st.session.finish(false);   // 中途退出不计成绩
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
      dom.toggleSound.checked = settings.soundOn;
      dom.toggleCoach.checked = settings.coachOn;
      kb.setCoachVisible(settings.coachOn);
    }

    /* ============ 一局生命周期 ============ */
    function newGame(autoStart) {
      cleanup();

      var save = window.TQ.storage.load();
      st.level = save.difficulty;
      // 节奏（速度/生成间隔）与每局时长（目标量）来自主菜单「游戏设置」—— FIX-026
      st.cfg = window.TQ.options
        ? window.TQ.options.applyToConfig(spec.config[st.level] || spec.config[1], save)
        : (spec.config[st.level] || spec.config[1]);

      st.lives = spec.maxLives || 5;
      st.cleared = 0;
      st.engaged = null;
      st.entities = [];
      st.clock = 0;

      dom.levelTag.textContent = 'L' + st.level;
      dom.readyTarget.textContent = st.cfg.target;
      renderLives();
      updateStats();
      updateTargetHint();

      st.session = window.TQ.engine.createSession({
        difficulty: st.level,
        mode: spec.id,
        onRecord: function (correct, state) {
          if (correct && state.combo > 0 && state.combo % 10 === 0) {
            window.TQ.audio.play('combo');
          }
        }
      });

      if (spec.onNewGame) spec.onNewGame(ctx);

      dom.ready.hidden = !!autoStart;
      if (autoStart) beginPlay();
    }

    function beginPlay() {
      st.running = true;
      st.paused = false;
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
      firstSpawnTimer = setTimeout(spawn, 700);
      spawnTimer = setInterval(spawn, st.cfg.interval);
      statsTimer = setInterval(updateStats, 500);
    }

    function stopTimers() {
      cancelAnimationFrame(rafId);
      clearInterval(spawnTimer);
      clearInterval(statsTimer);
      clearTimeout(firstSpawnTimer);
    }

    function cleanup() {
      st.running = false;
      st.paused = false;
      stopTimers();
      st.entities.forEach(function (e) { if (e.el.parentNode) e.el.remove(); });
      st.entities = [];
      st.engaged = null;
      if (st.field) {
        st.field.querySelectorAll('.pop-burst').forEach(function (el) { el.remove(); });
      }
      if (dom.hint) dom.hint.textContent = '';
    }

    /* ============ 暂停 / 恢复（切到后台时冻结，回来不惩罚 WPM）—— FIX-007 ============ */
    function pause() {
      if (!st.running || st.paused) return;
      st.paused = true;
      stopTimers();
      if (st.session) st.session.pause();
    }

    function resume() {
      if (!st.running || !st.paused) return;
      st.paused = false;
      if (st.session) st.session.resume();
      lastTs = performance.now();          // 重新对齐时钟，避免恢复瞬间跳帧
      rafId = requestAnimationFrame(tick);
      spawnTimer = setInterval(spawn, st.cfg.interval);
      statsTimer = setInterval(updateStats, 500);
      updateStats();
    }

    function endGame(completed) {
      cleanup();
      st.active = false;                   // 结算页不再接收游戏按键（防误重启）
      var result = st.session.finish(completed);
      window.TQ.result.show(result, {
        onRetry: function () {
          window.TQ.app.showScene(spec.id);
          st.active = true;
          newGame(true);
        }
      });
    }

    /* ============ 生成与主循环 ============ */
    function spawn() {
      if (!st.running || st.paused || st.entities.length >= spec.maxConcurrent) return;
      // 容器不可见时宽高为 0：算出来的坐标会全挤在左上角 / 出生即撞门（FIX-007）
      if (!st.field.clientWidth || !st.field.clientHeight) return;
      if (!st.session.state.running) st.session.start();      // 首个实体出现才开始计时

      var token = spec.makeToken(st.level, ctx);
      var e = spec.spawnEntity(token, ctx);
      if (!e) return;

      e.token = token;
      e.typed = 0;
      st.entities.push(e);
      spec.renderEntity(e, st.clock);
      updateTargetHint();
    }

    function tick(ts) {
      if (!st.running || st.paused) return;
      var dt = Math.min(100, ts - lastTs);     // 切后台保护：单帧最多 100ms
      lastTs = ts;
      st.clock += dt / 1000;

      for (var i = st.entities.length - 1; i >= 0; i--) {
        if (spec.stepEntity(st.entities[i], dt / 1000, ctx)) escapeEntity(st.entities[i]);
      }
      rafId = requestAnimationFrame(tick);
    }

    /* ============ 出列：击破 / 逃脱 ============ */
    function removeEntity(e) {
      var idx = st.entities.indexOf(e);
      if (idx >= 0) st.entities.splice(idx, 1);
      if (st.engaged === e) st.engaged = null;
    }

    /** Token 打完：计数、特效、过关判定 */
    function defeatEntity(e) {
      removeEntity(e);
      st.cleared++;
      spec.onDefeat(e, ctx);
      updateStats();
      updateTargetHint();
      if (st.cleared >= st.cfg.target) endGame(true);
    }

    /** 逃脱 / 撞门：扣心、记失误、抖动 */
    function escapeEntity(e) {
      removeEntity(e);

      var v = spec.escapeVisual;
      if (v) {
        e.el.classList.add(v.cls);
        setTimeout(function () { if (e.el.parentNode) e.el.remove(); }, v.delay || 320);
      } else {
        e.el.remove();
      }

      var dmg = spec.damageOf ? spec.damageOf(e) : 1;
      st.lives = Math.max(0, st.lives - dmg);
      renderLives();
      window.TQ.audio.play('error');
      recordMisses(e);                     // 逃脱计失误（断连击、降准确率）

      st.field.classList.remove('hurt');
      void st.field.offsetWidth;
      st.field.classList.add('hurt');

      updateStats();
      updateTargetHint();
      if (st.lives <= 0) endGame(false);
    }

    /**
     * 漏掉一个实体记为「未打出的字符数」次失误（FIX-011）。
     * 旧实现固定记 1 次：整词一个字符没打 与 只差最后一个字符 在准确率上等价，
     * 导致"漏打长词"几乎不受惩罚、准确率虚高。
     */
    function recordMisses(e) {
      var missed = window.TQ.engine.missCount(e.token.length, e.typed);
      for (var i = 0; i < missed; i++) st.session.record(false);
    }

    /** 击破特效：彩色粒子 + 扩散圆环（css 的 .pop-burst） */
    function burst(e, opts) {
      opts = opts || {};
      var el = document.createElement('div');
      el.className = 'pop-burst';
      el.style.left = (e.x + e.w / 2) + 'px';
      el.style.top = (e.y + e.h / 2) + 'px';
      el.style.setProperty('--bl-color', getComputedStyle(e.el).getPropertyValue(opts.colorVar));
      var n = opts.count || 7;
      var base = opts.dist || 42, spread = opts.spread || 38;
      for (var i = 0; i < n; i++) {
        var p = document.createElement('i');
        p.className = 'pp';
        var ang = Math.random() * Math.PI * 2;
        var dist = base + Math.random() * spread;
        p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
        p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
        p.style.animationDelay = (Math.random() * 60) + 'ms';
        el.appendChild(p);
      }
      st.field.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.remove(); }, 540);
    }

    /* ============ 打字判定（锁定式） ============ */
    function onKey(e) {
      if (!st.active) return;
      if (e.key === 'Escape') { leave(); return; }

      // 中文输入法组合态不产生字符，直接忽略（FIX-005）
      if (e.isComposing || e.keyCode === 229) return;

      // 开场说明：任意字符键或回车开始（仅浮层可见时）
      if (!st.running) {
        if (!dom.ready.hidden && (e.key === 'Enter' || e.key.length === 1)) {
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
      if (st.engaged) {
        var expected = st.engaged.token[st.engaged.typed];
        if (ch === expected) { advance(st.engaged); return; }
        // 未按锁定实体的序列 → 尝试切换到最紧迫的、匹配的其他实体
        var alt = findTarget(ch, st.engaged);
        if (alt) {
          disengage();
          engage(alt);
          advance(alt);
          return;
        }
        onError(ch);
      } else {
        var target = findTarget(ch, null);
        if (target) {
          engage(target);
          advance(target);
          return;
        }
        onError(ch);
      }
    }

    /** 按紧迫度从高到低，找匹配的实体（匹配规则由 pendingCharOf 决定） */
    function findTarget(ch, exclude) {
      var sorted = st.entities.slice().sort(spec.order);
      for (var i = 0; i < sorted.length; i++) {
        if (sorted[i] !== exclude && matchInput(sorted[i], ch)) return sorted[i];
      }
      return null;
    }

    /** 该实体"此刻要按的字符"—— 锁定式：始终是 token[typed] */
    function pendingCharOf(e) {
      return e.token[e.typed];
    }

    /**
     * 输入是否命中该实体：按「待打字符」匹配，而不是首字符（FIX-012）。
     *
     * 旧实现认 `token[0]`，配合 disengage 把 typed 归零，等于"换目标就丢进度"；
     * 而只要想保留进度，首字符匹配就立刻出问题——半成品的首字母已经打掉了，
     * 那一只就再也接不回来。改按待打字符匹配后，`dog` 打到 `do` 时按 `g`
     * 就能接着打完，按 `c` 则切到别的猫。
     */
    function matchInput(e, ch) {
      return e.token[e.typed] === ch;
    }

    function engage(e) {
      st.engaged = e;
      e.el.classList.add('engaged');
      renderProgress(e);
    }

    function disengage() {
      if (!st.engaged) return;
      var e = st.engaged;
      st.engaged = null;
      e.el.classList.remove('engaged');
      renderProgress(e);      // 只清掉"当前待打"高亮，保留 done 进度（FIX-012）
    }

    function advance(e) {
      var ch = e.token[e.typed];
      st.session.record(true);
      kb.flash(ch, true);
      e.typed++;
      renderProgress(e);
      if (e.typed >= e.token.length) {
        defeatEntity(e);                     // 击破音效在 onDefeat 内
      } else {
        window.TQ.audio.play('key');
      }
      updateStats();
      updateTargetHint();
    }

    function onError(ch) {
      st.session.record(false);
      window.TQ.audio.play('error');
      kb.flash(ch, false);
      updateStats();
    }

    function renderProgress(e) {
      var spans = e.el.querySelectorAll(spec.charSelector);
      for (var i = 0; i < spans.length; i++) {
        spans[i].classList.toggle('done', i < e.typed);
        spans[i].classList.toggle('cur', st.engaged === e && i === e.typed);
      }
    }

    /* ============ HUD ============ */
    function renderLives() {
      var max = spec.maxLives || 5;
      var html = '';
      for (var i = 0; i < max; i++) {
        html += '<svg class="heart' + (i < st.lives ? '' : ' lost') + '" viewBox="0 0 24 24">' +
                '<path fill="currentColor" d="' + HEART_PATH + '"/>' +
                '</svg>';
      }
      dom.lives.innerHTML = html;
    }

    /** 场上最紧迫的实体（没锁定时用来提示下一个键） */
    function mostUrgent() {
      var best = null;
      st.entities.forEach(function (e) {
        if (!best || spec.order(e, best) < 0) best = e;
      });
      return best;
    }

    /** 目标键高亮与指法提示：锁定实体的下一字符；未锁定时提示最紧迫实体的待打字符 */
    function updateTargetHint() {
      var ch = null;
      if (st.engaged) {
        ch = pendingCharOf(st.engaged);
      } else {
        var urgent = mostUrgent();
        if (urgent) ch = pendingCharOf(urgent);
      }

      kb.clearHighlight();
      if (ch) kb.highlight(ch);

      var coachOn = dom.toggleCoach.checked;
      var hint = ch ? kb.hint(ch) : null;
      dom.hint.textContent = (coachOn && hint) ? '下一个键：' + hint : '';
    }

    function updateStats() {
      if (!st.session) return;
      var s = st.session.snapshot();
      dom.score.textContent = s.score;
      dom.wpm.textContent = Math.round(s.wpm);
      dom.combo.textContent = s.combo;
      dom.progress.textContent = spec.progressText
        ? spec.progressText(st)
        : st.cleared + '/' + st.cfg.target;
      dom.combo.parentElement.classList.toggle('combo-hot', s.combo >= 10);
    }

    /* ============ 对外接口 ============ */
    api = {
      id: spec.id,
      init: init,
      startMode: startMode,
      leave: leave,
      // 供自动化测试/调试观察内部状态
      state: function () {
        return {
          active: st.active, running: st.running, paused: st.paused,
          level: st.level, lives: st.lives, cleared: st.cleared,
          entities: st.entities.length,
          engaged: st.engaged ? st.engaged.token : null
        };
      }
    };

    return api;
  }

  /* ============ 游戏模式注册表（各模式共用，此处创建） ============ */
  window.TQ.game = window.TQ.game || {
    modes: {},
    register: function (id, def) { this.modes[id] = def; },
    start: function (id) {
      var m = this.modes[id];
      if (m && typeof m.start === 'function') m.start();
    }
  };

  window.TQ.typingScene = { create: create };
})();
