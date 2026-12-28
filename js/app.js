/**
 * 键指如飞 TypeQuest — 应用入口 (app.js)
 *
 * 职责：
 *  - 场景管理器（menu / game / result），供后续迭代的游戏模块注册使用
 *  - 渲染主菜单：四张模式卡片（含星级进度）、全局难度选择栏
 *  - Toast 提示工具
 *
 * 依赖：js/storage.js（先于本文件加载）
 */
(function () {
  'use strict';

  /* ============ 模式配置 ============ */
  // icon: 内联 SVG（无图片文件，保证整目录离线可分发）
  var MODES = [
    {
      id: 'balloon',
      name: '打气球',
      desc: '字母气球飘下来啦，快按对按键把它们打爆！',
      icon: balloonIcon()
    },
    {
      id: 'monster',
      name: '小怪兽快跑',
      desc: '怪兽冲向小屋！打字击退它们，还要打败单词 Boss。',
      icon: monsterIcon()
    },
    {
      id: 'pet',
      name: '喂养小宠物',
      desc: '打对一个单词才能喂食，看着它从蛋里孵出来长大！',
      icon: petIcon()
    },
    {
      id: 'race',
      name: '龟兔赛跑',
      desc: '和爱睡觉的兔子比赛打句子，记得：稳和准比快更重要！',
      icon: raceIcon()
    }
  ];

  /* ============ 难度配置 ============ */
  var DIFFICULTIES = [
    { level: 1, label: 'L1 主键位', hint: '基准键位字母（ASDF JKL）' },
    { level: 2, label: 'L2 全字母', hint: '全部 26 个字母' },
    { level: 3, label: 'L3 短单词', hint: '3-4 字母短单词' },
    { level: 4, label: 'L4 常用词', hint: '5-8 字母常用单词' },
    { level: 5, label: 'L5 短句',  hint: '短句流打字挑战' }
  ];

  /* ============ 场景管理器 ============ */
  // scenes[name] = { el, hooks }
  // hooks 可选：onLeave（离开前收尾）/ onEnter（进入后初始化）/
  //            onHide（页面切到后台）/ onShow（切回前台）—— FIX-008 / FIX-007
  var scenes = {};
  var currentScene = null;

  function registerScene(name, el, hooks) {
    scenes[name] = { el: el, hooks: hooks || {} };
  }

  function showScene(name) {
    if (!scenes[name]) return;

    // 先让旧场景收尾：否则它的 rAF / 定时器会继续跑，
    // 迟到触发的 endGame() 会把结算页盖到新场景上（FIX-008）
    var prev = currentScene ? scenes[currentScene] : null;
    if (prev && currentScene !== name && typeof prev.hooks.onLeave === 'function') {
      try {
        prev.hooks.onLeave();
      } catch (e) {
        // 收尾异常不应阻断场景切换
        if (window.console && console.warn) console.warn('[scene] onLeave 失败', name, e);
      }
    }

    Object.keys(scenes).forEach(function (k) {
      scenes[k].el.classList.toggle('is-active', k === name);
    });
    currentScene = name;

    var next = scenes[name];
    if (typeof next.hooks.onEnter === 'function') next.hooks.onEnter();
  }

  /**
   * 可见性变化分发：把 pause/resume 交给当前场景处理 —— FIX-007
   * 抽成独立函数，便于自动化测试直接调用（`document.hidden` 无法在测试里伪造）
   */
  function notifyVisibility(hidden) {
    if (!currentScene) return;
    var hooks = scenes[currentScene].hooks || {};
    var fn = hidden ? hooks.onHide : hooks.onShow;
    if (typeof fn === 'function') fn();
  }

  document.addEventListener('visibilitychange', function () {
    notifyVisibility(document.hidden);
  });

  /* ============ DOM 引用 ============ */
  var elModeGrid = document.getElementById('mode-grid');
  var elDiffOptions = document.getElementById('difficulty-options');
  var elDiffHint = document.getElementById('difficulty-hint');
  var elPaceOptions = document.getElementById('pace-options');
  var elPaceHint = document.getElementById('pace-hint');
  var elLengthOptions = document.getElementById('length-options');
  var elLengthHint = document.getElementById('length-hint');
  var elToast = document.getElementById('toast');

  /* ============ 渲染：模式卡片 ============ */
  function renderModeCards(save) {
    elModeGrid.innerHTML = '';
    MODES.forEach(function (mode) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'mode-card';
      card.dataset.mode = mode.id;
      card.setAttribute('aria-label', mode.name + '：' + mode.desc);

      var totalStars = 0;
      var modeSave = save.modes[mode.id];
      if (modeSave) modeSave.stars.forEach(function (s) { totalStars += s; });

      card.innerHTML =
        '<span class="mode-icon">' + mode.icon + '</span>' +
        '<span class="mode-name">' + mode.name + '</span>' +
        '<span class="mode-desc">' + mode.desc + '</span>' +
        '<span class="mode-progress">' +
          '<span class="mode-stars-label">当前难度</span>' +
          '<span class="star-row" data-stars></span>' +
          '<span class="mode-total">共得 ' + totalStars + ' / 15 颗星</span>' +
        '</span>';

      // 当前难度下的星级
      var starsEl = card.querySelector('[data-stars]');
      var cur = modeSave ? modeSave.stars[save.difficulty - 1] : 0;
      starsEl.innerHTML = starSvg(cur);

      card.addEventListener('click', function () {
        // 模式由各自脚本注册到 TQ.game（modes/*.js 末尾）
        if (window.TQ.game) window.TQ.game.start(mode.id);
        else showToast('「' + mode.name + '」加载失败，请刷新页面');
      });

      elModeGrid.appendChild(card);
    });
    renderAchievementsWall(save);
  }

  /* ============ 渲染：成就墙（迭代 7） ============ */
  function renderAchievementsWall(save) {
    var wall = document.getElementById('menu-ach-wall');
    if (window.TQ.achievements && wall) {
      window.TQ.achievements.renderWall(wall, save);
    }
  }

  /* ============ 渲染：难度选择 ============ */
  function renderDifficulty(save) {
    elDiffOptions.innerHTML = '';
    DIFFICULTIES.forEach(function (d) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'difficulty-btn' + (d.level === save.difficulty ? ' is-active' : '');
      btn.textContent = d.label;
      btn.setAttribute('aria-pressed', d.level === save.difficulty ? 'true' : 'false');

      btn.addEventListener('click', function () {
        var s = window.TQ.storage.load();
        s.difficulty = d.level;
        window.TQ.storage.save(s);
        renderDifficulty(s);
        renderModeCards(s);       // 卡片上的"当前难度星级"联动刷新
        showToast('难度切换为 ' + d.label + '：' + d.hint);
      });

      elDiffOptions.appendChild(btn);
    });
    var cur = DIFFICULTIES[save.difficulty - 1];
    elDiffHint.textContent = cur ? cur.hint : '';
  }

  /* ============ 渲染：节奏 / 每局时长（FIX-026） ============ */

  /** 渲染一行选项按钮（节奏或每局时长），点击即落盘并重绘本行 */
  function renderOptionRow(list, currentId, container, hintEl, settingKey, name) {
    container.innerHTML = '';
    list.forEach(function (o) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn' + (o.id === currentId ? ' is-active' : '');
      btn.textContent = o.label;
      btn.setAttribute('aria-pressed', o.id === currentId ? 'true' : 'false');
      btn.addEventListener('click', function () {
        window.TQ.app.setSetting(settingKey, o.id);
        renderOptions(window.TQ.storage.load());
        showToast(name + '：' + o.label + ' —— ' + o.hint);
      });
      container.appendChild(btn);
    });
    var cur = null;
    list.forEach(function (o) { if (o.id === currentId) cur = o; });
    hintEl.textContent = cur ? cur.hint : '';
  }

  function renderOptions(save) {
    if (!window.TQ.options) return;
    var opt = window.TQ.options.fromSave(save);
    renderOptionRow(window.TQ.options.PACES, opt.pace.id, elPaceOptions, elPaceHint, 'pace', '节奏');
    renderOptionRow(window.TQ.options.LENGTHS, opt.length.id, elLengthOptions, elLengthHint, 'length', '每局时长');
  }

  /* ============ 工具 ============ */
  function starSvg(count) {
    var out = '';
    for (var i = 0; i < 3; i++) {
      out += '<svg class="star' + (i < count ? ' lit' : '') + '" viewBox="0 0 24 24">' +
             '<path fill="currentColor" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z"/>' +
             '</svg>';
    }
    return out;
  }

  var toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 2400);
  }

  /* ============ SVG 图标（程序内联，零图片文件） ============ */
  function balloonIcon() {
    return '<svg viewBox="0 0 64 64" width="56" height="56">' +
      '<path d="M32 8c-9.4 0-16 7.2-16 16.5C16 33.5 22 40 28.5 42l-.8 3.5h8.6L35.5 42C42 40 48 33.5 48 24.5 48 15.2 41.4 8 32 8z" fill="#FF6B6B"/>' +
      '<ellipse cx="26" cy="19" rx="4.5" ry="6" fill="#FFB3B3" transform="rotate(-18 26 19)"/>' +
      '<path d="M29 45.5h6l-1 3.2h-4z" fill="#E05555"/>' +
      '<path d="M32 49c0 4-3 5-3 8s3 4 3 4" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function monsterIcon() {
    return '<svg viewBox="0 0 64 64" width="56" height="56">' +
      '<path d="M18 6l4 8M46 6l-4 8" stroke="#8B5CF6" stroke-width="3.5" stroke-linecap="round"/>' +
      '<rect x="10" y="14" width="44" height="38" rx="14" fill="#8B5CF6"/>' +
      '<circle cx="24" cy="30" r="7" fill="#fff"/><circle cx="41" cy="30" r="7" fill="#fff"/>' +
      '<circle cx="25" cy="31" r="3.2" fill="#1E293B"/><circle cx="42" cy="31" r="3.2" fill="#1E293B"/>' +
      '<path d="M22 42h20l-3 6H25z" fill="#1E293B"/>' +
      '<path d="M27 42v4M33 42v4M39 42v4" stroke="#fff" stroke-width="1.6"/>' +
      '<path d="M14 52l-4 8M50 52l4 8" stroke="#8B5CF6" stroke-width="5" stroke-linecap="round"/>' +
      '</svg>';
  }

  function petIcon() {
    return '<svg viewBox="0 0 64 64" width="56" height="56">' +
      '<path d="M32 6C20 6 12 16 12 30c0 15 9 28 20 28s20-13 20-28C52 16 44 6 32 6z" fill="#FDE68A"/>' +
      '<path d="M32 6c-5 6-7 14-6 24-4 1-7 4-7 8 0 6 6 10 13 10s13-4 13-10c0-4-3-7-7-8 1-10-1-18-6-24z" fill="#FBBF24"/>' +
      '<circle cx="26" cy="32" r="2.6" fill="#1E293B"/><circle cx="38" cy="32" r="2.6" fill="#1E293B"/>' +
      '<path d="M29 39c1.2 1.6 4.8 1.6 6 0" fill="none" stroke="#E05555" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M22 10l3 5M42 10l-3 5M16 18l5 3M48 18l-5 3" stroke="#FDE68A" stroke-width="3" stroke-linecap="round"/>' +
      '</svg>';
  }

  function raceIcon() {
    return '<svg viewBox="0 0 64 64" width="56" height="56">' +
      '<ellipse cx="32" cy="52" rx="22" ry="4" fill="#D1FAE5"/>' +
      '<ellipse cx="32" cy="34" rx="19" ry="15" fill="#10B981"/>' +
      '<path d="M32 22l5 7-4 8h-2l-4-8z" fill="#065F46"/>' +
      '<circle cx="32" cy="18" r="7" fill="#34D399"/>' +
      '<circle cx="30" cy="17" r="1.4" fill="#1E293B"/><circle cx="35" cy="17" r="1.4" fill="#1E293B"/>' +
      '<path d="M26 15c1-2 3-2 4-1" fill="none" stroke="#1E293B" stroke-width="1.4" stroke-linecap="round"/>' +
      '<rect x="18" y="44" width="7" height="8" rx="3.5" fill="#059669"/>' +
      '<rect x="39" y="44" width="7" height="8" rx="3.5" fill="#059669"/>' +
      '</svg>';
  }

  /* ============ 启动 ============ */
  function init() {
    // 音效开关：把存档里的 settings.soundOn 恢复到全局状态。
    // 缺了这一步，家长关掉音效后下次打开又会有声音（FIX-004）
    if (window.TQ.audio && window.TQ.audio.restore) window.TQ.audio.restore();

    registerScene('menu', document.getElementById('scene-menu'));
    registerScene('result', document.getElementById('scene-result'));

    var save = window.TQ.storage.load();
    renderDifficulty(save);
    renderOptions(save);
    renderModeCards(save);

    document.getElementById('btn-parent').addEventListener('click', function () {
      showToast('家长面板：长按「家长面板」按钮 1.5 秒即可进入');
    });

    // 家长面板长按入口（防孩子误触：需按住 1.5 秒才进入）
    var btnParent = document.getElementById('btn-parent');
    var pressTimer = null;
    function startPress() {
      if (pressTimer) return;
      btnParent.classList.add('pressing');
      pressTimer = setTimeout(function () {
        pressTimer = null;
        btnParent.classList.remove('pressing');
        if (window.TQ.parent) window.TQ.parent.enter();
      }, 1500);
    }
    function cancelPress() {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
      btnParent.classList.remove('pressing');
    }
    btnParent.addEventListener('pointerdown', function (e) { e.preventDefault(); startPress(); });
    btnParent.addEventListener('pointerup', cancelPress);
    btnParent.addEventListener('pointerleave', cancelPress);
    btnParent.addEventListener('pointercancel', cancelPress);

    showScene('menu');
  }

  // 暴露给后续迭代的模块（engine/keyboard/游戏模式等）
  window.TQ = window.TQ || {};
  window.TQ.app = {
    showScene: showScene,
    registerScene: registerScene,   // 供 practice.js / 游戏模式注册新场景
    showToast: showToast,
    MODES: MODES,
    DIFFICULTIES: DIFFICULTIES,
    /** 写入单项设置并落盘（settings.soundOn / settings.coachOn）—— FIX-004 */
    setSetting: function (key, value) {
      var s = window.TQ.storage.load();
      if (!s.settings) s.settings = {};
      s.settings[key] = value;
      window.TQ.storage.save(s);
    },
    /** 可见性分发入口（供 visibilitychange 与自动化测试调用）—— FIX-007 */
    notifyVisibility: notifyVisibility,
    currentScene: function () { return currentScene; },
    refreshMenu: function () {
      var s = window.TQ.storage.load();
      renderDifficulty(s);
      renderOptions(s);
      renderModeCards(s);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
