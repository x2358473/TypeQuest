/**
 * 键指如飞 TypeQuest — 庆祝彩带 (confetti.js)
 *
 * 职责（迭代 7 新增，全局系统收尾的一部分）：
 *  - 程序化生成彩带粒子（纯 CSS 动画，零图片文件）
 *  - 在 #confetti-layer（绝对覆盖全屏，pointer-events:none）中飘落，动画结束自动移除
 *
 * 依赖：无（被 result.js 在结算胜利时调用）
 */
(function () {
  'use strict';

  var COLORS = ['#FF6B6B', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#0EA5E9', '#FBBF24'];

  function getLayer() {
    var layer = document.getElementById('confetti-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'confetti-layer';
      var app = document.getElementById('app') || document.body;
      app.appendChild(layer);
    }
    return layer;
  }

  /**
   * 撒彩带
   * @param {Object} [opts] { count: number }
   */
  function confetti(opts) {
    opts = opts || {};
    var layer = getLayer();
    var n = opts.count || 72;
    for (var i = 0; i < n; i++) {
      (function () {
        var p = document.createElement('div');
        p.className = 'confetti-piece';
        var isDot = Math.random() < 0.35;
        p.style.left = (Math.random() * 100).toFixed(2) + '%';
        p.style.background = COLORS[i % COLORS.length];
        p.style.animationDuration = (1.5 + Math.random() * 1.8).toFixed(2) + 's';
        p.style.animationDelay = (Math.random() * 0.6).toFixed(2) + 's';
        p.style.width = isDot ? '10px' : '9px';
        p.style.height = isDot ? '10px' : (12 + Math.random() * 8).toFixed(0) + 'px';
        if (isDot) p.style.borderRadius = '50%';
        p.addEventListener('animationend', function () {
          if (p.parentNode) p.parentNode.removeChild(p);
        });
        layer.appendChild(p);
      })();
    }
  }

  window.TQ = window.TQ || {};
  window.TQ.celebrate = { confetti: confetti };
})();
