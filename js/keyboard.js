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

  /* ============ 渲染 ============ */
  var container = null;
  var keyEls = {};        // 字符 → 键帽 DOM
  var coachVisible = true;

  /**
   * 渲染虚拟键盘到容器
   * @param {HTMLElement} el
   */
  function render(el) {
    container = el;
    el.innerHTML = '';
    el.className = 'tq-keyboard';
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
  }

  /** lp → l-pinky（CSS 变量名转换） */
  function fingerVar(f) {
    var map = {
      lp: 'l-pinky', lr: 'l-ring', lm: 'l-middle', li: 'l-index',
      ri: 'r-index', rm: 'r-middle', rr: 'r-ring', rp: 'r-pinky', th: 'thumb'
    };
    return map[f] || 'thumb';
  }

  /* ============ 交互接口 ============ */

  /** 高亮目标键（清除上一个） */
  function highlight(ch) {
    clearHighlight();
    var el = keyEls[ch];
    if (!el) return null;
    el.classList.add('kb-target');
    return el;
  }

  function clearHighlight() {
    Object.keys(keyEls).forEach(function (k) {
      keyEls[k].classList.remove('kb-target');
    });
  }

  /** 物理按键反馈：键帽按下动画（isCorrect 可附加颜色反馈） */
  function flash(ch, isCorrect) {
    var el = keyEls[ch];
    if (!el) return;
    el.classList.remove('kb-flash-ok', 'kb-flash-err', 'kb-pressing');
    // 强制重绘以重启动画
    void el.offsetWidth;
    el.classList.add('kb-pressing');
    if (isCorrect === true) el.classList.add('kb-flash-ok');
    else if (isCorrect === false) el.classList.add('kb-flash-err');
    setTimeout(function () {
      el.classList.remove('kb-flash-ok', 'kb-flash-err');
    }, 260);
  }

  /** 获取字符的指法提示文字，如 "F · 左手食指"；未知字符返回 null */
  function hint(ch) {
    var finger = CHAR_FINGER[ch];
    if (!finger) return null;
    var label = ch === ' ' ? '空格' : ch.toUpperCase();
    return label + ' · ' + FINGER_NAME[finger];
  }

  /** 指法教练可见性（考试模式隐藏配色与提示点） */
  function setCoachVisible(v) {
    coachVisible = !!v;
    if (!container) return;
    container.classList.toggle('kb-exam-mode', !coachVisible);
  }

  window.TQ = window.TQ || {};
  window.TQ.keyboard = {
    render: render,
    highlight: highlight,
    clearHighlight: clearHighlight,
    flash: flash,
    hint: hint,
    setCoachVisible: setCoachVisible,
    fingerOf: function (ch) { return CHAR_FINGER[ch] || null; },
    FINGER_NAME: FINGER_NAME
  };
})();
