/**
 * 键指如飞 TypeQuest — 指法教练虚拟键盘 (keyboard.js)
 *
 * 职责：
 *  - 渲染 QWERTY 虚拟键盘（三行字母 + 空格行）
 *  - 键帽按手指分区配色（教学核心：颜色 = 手指）
 *  - 目标键高亮（下一个要按的键发光 + 键帽放大）
 *  - 物理按键实时反馈（无论对错，对应键帽播放按下动画）
 *  - 指法文字提示（如"F · 左手食指"）
 *
 * 手指编号约定（与 css/keyboard.css 的键帽配色一一对应）：
 *   lp 左手小指 | lr 左手无名指 | lm 左手中指 | li 左手食指
 *   ri 右手食指 | rm 右手中指  | rr 右手无名指 | rp 右手小指 | th 大拇指
 *
 * 架构约定（FIX-001）：
 *  - 键盘操作状态（键帽表 / 教练可见性）必须**跟着容器走**，不能放模块级闭包。
 *    历史上 keyboard 是全局单例，5 个场景各 render 一次，最后加载的 race 抢走了
 *    唯一的绑定，导致其余场景的高亮与考试模式静默失效。
 *  - 因此 render(el) 返回一个实例句柄，场景持有自己的 kb，互不影响。
 *
 * 依赖：无（DOM 渲染进指定容器）
 */
(function () {
  'use strict';

  /* ============ 键盘布局（QWERTY，含手指分区） ============ */
  var ROWS = [
    [
      { k: 'q', finger: 'lp' }, { k: 'w', finger: 'lr' }, { k: 'e', finger: 'lm' },
      { k: 'r', finger: 'li' }, { k: 't', finger: 'li' }, { k: 'y', finger: 'ri' },
      { k: 'u', finger: 'ri' }, { k: 'i', finger: 'rm' }, { k: 'o', finger: 'rr' },
      { k: 'p', finger: 'rp' }
    ],
    [
      { k: 'a', finger: 'lp' }, { k: 's', finger: 'lr' }, { k: 'd', finger: 'lm' },
      { k: 'f', finger: 'li' }, { k: 'g', finger: 'li' }, { k: 'h', finger: 'ri' },
      { k: 'j', finger: 'ri' }, { k: 'k', finger: 'rm' }, { k: 'l', finger: 'rr' }
    ],
    [
      { k: 'z', finger: 'lp' }, { k: 'x', finger: 'lr' }, { k: 'c', finger: 'lm' },
      { k: 'v', finger: 'li' }, { k: 'b', finger: 'li' }, { k: 'n', finger: 'ri' },
      { k: 'm', finger: 'ri' }
    ],
    [{ k: ' ', finger: 'th', wide: true }]
  ];

  /* 手指中文名 */
  var FINGER_NAME = {
    lp: '左手小指', lr: '左手无名指', lm: '左手中指', li: '左手食指',
    ri: '右手食指', rm: '右手中指', rr: '右手无名指', rp: '右手小指',
    th: '大拇指'
  };

  /** 字符 → 所用手势（字母直查；空格=拇指；其他符号就近原则简化为相邻手指） */
  var CHAR_FINGER = {};
  ROWS.forEach(function (row) {
    row.forEach(function (key) { CHAR_FINGER[key.k] = key.finger; });
  });
  // 数字与符号行（当前版本练习内容不含，仍提供基础映射供扩展）
  var SYMBOL_MAP = { ';': 'rr', "'": 'rp', ',': 'rm', '.': 'rm', '/': 'rp' };
  Object.keys(SYMBOL_MAP).forEach(function (c) { CHAR_FINGER[c] = SYMBOL_MAP[c]; });

  /** lp → l-pinky（CSS 变量名转换） */
  function fingerVar(f) {
    var map = {
      lp: 'l-pinky', lr: 'l-ring', lm: 'l-middle', li: 'l-index',
      ri: 'r-index', rm: 'r-middle', rr: 'r-ring', rp: 'r-pinky', th: 'thumb'
    };
    return map[f] || 'thumb';
  }

  /** 获取字符的指法提示文字，如 "F · 左手食指"；未知字符返回 null（纯函数，可全局复用） */
  function hint(ch) {
    var finger = CHAR_FINGER[ch];
    if (!finger) return null;
    var label = ch === ' ' ? '空格' : ch.toUpperCase();
    return label + ' · ' + FINGER_NAME[finger];
  }

  /**
   * 在容器内渲染一把键盘，并返回**绑定该容器**的操作句柄。
   * @param {HTMLElement} el 键盘容器
   * @returns {Object|null} { el, highlight, clearHighlight, flash, setCoachVisible, hint, fingerOf }
   */
  function render(el) {
    if (!el) return null;

    el.innerHTML = '';
    // 用 classList.add 而不是 className=：容器自身可能带布局类（.balloon-kb 等），
    // 赋值会抹掉它们导致居中/flex 约束失效（FIX-002）
    el.classList.add('tq-keyboard');

    var keyEls = {};          // 字符 → 键帽 DOM（本实例私有）
    var coachVisible = true;  // 本实例的教练可见性（考试模式）

    ROWS.forEach(function (row) {
      var rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      row.forEach(function (key) {
        var keyEl = document.createElement('div');
        keyEl.className = 'kb-key kb-f-' + key.finger;
        keyEl.dataset.key = key.k;
        if (key.wide) keyEl.classList.add('kb-key-wide');
        // 键帽内容：字母（空格显示"空格 (Space)"）
        keyEl.innerHTML = key.k === ' '
          ? '<span class="kb-space-label">空格 Space</span>'
          : '<span class="kb-letter">' + key.k.toUpperCase() + '</span>' +
            (coachVisible ? '<i class="kb-finger-dot"></i>' : '');
        keyEl.style.setProperty('--kb-color', 'var(--finger-' + fingerVar(key.finger) + ')');
        rowEl.appendChild(keyEl);
        keyEls[key.k] = keyEl;
      });
      el.appendChild(rowEl);
    });

    /* ============ 实例操作 ============ */

    function clearHighlight() {
      Object.keys(keyEls).forEach(function (k) {
        keyEls[k].classList.remove('kb-target');
      });
    }

    /** 高亮目标键（清除上一个） */
    function highlight(ch) {
      clearHighlight();
      var keyEl = keyEls[ch];
      if (!keyEl) return null;
      keyEl.classList.add('kb-target');
      return keyEl;
    }

    /** 物理按键反馈：键帽按下动画（isCorrect 可附加颜色反馈） */
    function flash(ch, isCorrect) {
      var keyEl = keyEls[ch];
      if (!keyEl) return;
      keyEl.classList.remove('kb-flash-ok', 'kb-flash-err', 'kb-pressing');
      // 强制重绘以重启动画
      void keyEl.offsetWidth;
      keyEl.classList.add('kb-pressing');
      if (isCorrect === true) keyEl.classList.add('kb-flash-ok');
      else if (isCorrect === false) keyEl.classList.add('kb-flash-err');
      setTimeout(function () {
        keyEl.classList.remove('kb-flash-ok', 'kb-flash-err');
      }, 260);
    }

    /** 指法教练可见性（考试模式隐藏配色与提示点）—— 只影响本容器 */
    function setCoachVisible(v) {
      coachVisible = !!v;
      el.classList.toggle('kb-exam-mode', !coachVisible);
    }

    return {
      el: el,
      highlight: highlight,
      clearHighlight: clearHighlight,
      flash: flash,
      setCoachVisible: setCoachVisible,
      hint: hint,
      fingerOf: function (ch) { return CHAR_FINGER[ch] || null; }
    };
  }

  window.TQ = window.TQ || {};
  window.TQ.keyboard = {
    render: render,
    hint: hint,                    // 纯函数：不依赖任何实例，供无键盘场景复用
    fingerOf: function (ch) { return CHAR_FINGER[ch] || null; },
    FINGER_NAME: FINGER_NAME
  };
})();
