/**
 * 键指如飞 TypeQuest — 家长面板 (parent.js)
 *
 * 职责（迭代 7 新增，全局系统收尾的一部分）：
 *  - 长按主菜单「家长面板」按钮（1.5 秒）进入，避免孩子误触
 *  - 展示练习统计（局数 / 总击键 / 总分钟 / 最佳 WPM / 平均准确率）
 *  - WPM 速度趋势（最近 12 局横向柱状）
 *  - 成就徽章墙（复用 achievements.renderWall）
 *
 * 依赖：storage.js / achievements.js（先于本文件加载）
 */
(function () {
  'use strict';

  var MODE_LABEL = { balloon: '打气球', monster: '小怪兽', pet: '小宠物', race: '龟兔赛跑' };

  function register() {
    if (window.TQ.app) {
      window.TQ.app.registerScene('parent', document.getElementById('scene-parent'));
    }
  }

  function statCard(value, label) {
    return '<div class="parent-stat"><b>' + value + '</b><span>' + label + '</span></div>';
  }

  function render(save) {
    save = save || window.TQ.storage.load();
    var s = save.stats || {};
    var hist = Array.isArray(s.wpmHistory) ? s.wpmHistory : [];

    var bestWpm = 0, accSum = 0, accCnt = 0;
    hist.forEach(function (h) {
      if (h.wpm > bestWpm) bestWpm = h.wpm;
      if (typeof h.acc === 'number') { accSum += h.acc; accCnt++; }
    });
    var avgAcc = accCnt ? Math.round(accSum / accCnt) : 0;
    var minutes = Math.round(s.totalMinutes || 0);

    var statsHtml =
      statCard(s.playSessions || 0, '练习局数') +
      statCard(s.totalKeystrokes || 0, '总击键数') +
      statCard(minutes, '总练习分钟') +
      statCard(bestWpm, '最佳 WPM') +
      statCard(avgAcc + '%', '平均准确率');
    document.getElementById('parent-stats').innerHTML = statsHtml;

    // WPM 趋势（最近 12 局）
    var recent = hist.slice(-12);
    var maxWpm = Math.max(20, bestWpm);
    var chartHtml = recent.length
      ? recent.map(function (h) {
          var pct = Math.max(4, Math.round((h.wpm / maxWpm) * 100));
          return '<div class="wpm-bar-wrap" title="' +
            (MODE_LABEL[h.mode] || h.mode) + ' · WPM ' + h.wpm + ' · 准确率 ' + h.acc + '%">' +
            '<div class="wpm-bar" style="height:' + pct + '%"></div>' +
            '<span class="wpm-bar-val">' + h.wpm + '</span>' +
            '</div>';
        }).join('')
      : '<p class="parent-empty">还没有练习记录，去玩一局吧！</p>';
    document.getElementById('parent-wpm-chart').innerHTML = chartHtml;

    // 成就墙
    if (window.TQ.achievements) {
      window.TQ.achievements.renderWall(document.getElementById('parent-ach-wall'), save);
    }
  }

  function enter() {
    var save = window.TQ.storage.load();
    render(save);
    if (window.TQ.app) window.TQ.app.showScene('parent');
  }

  /* ============ 重置进度（FIX-015）：两步确认，防误触 ============ */
  var resetArmed = false;
  var resetTimer = 0;

  function setResetHint(text) {
    var hint = document.getElementById('reset-progress-hint');
    if (hint) hint.textContent = text;
  }

  function disarmReset() {
    resetArmed = false;
    if (resetTimer) { clearTimeout(resetTimer); resetTimer = 0; }
    setResetHint('');
  }

  /** 清空进度，但保留用户偏好（音效/教练开关）与当前难度 */
  function resetProgress() {
    var old = window.TQ.storage.load();
    var fresh = window.TQ.storage.createDefault();
    fresh.settings = old.settings;
    fresh.difficulty = old.difficulty;
    window.TQ.storage.save(fresh);
    render(fresh);
    if (window.TQ.app && window.TQ.app.refreshMenu) window.TQ.app.refreshMenu();
    setResetHint('已重置：星级 / 成就 / 统计已清空');
  }

  function init() {
    register();
    var back = document.getElementById('btn-parent-back');
    if (back) {
      back.addEventListener('click', function () {
        if (window.TQ.audio) window.TQ.audio.play('click');
        if (window.TQ.app) window.TQ.app.showScene('menu');
      });
    }

    var resetBtn = document.getElementById('btn-reset-progress');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (window.TQ.audio) window.TQ.audio.play('click');
        if (!resetArmed) {
          resetArmed = true;
          setResetHint('再点一次确认（3 秒内有效，不可撤销）');
          resetTimer = setTimeout(disarmReset, 3000);
          return;
        }
        disarmReset();
        resetProgress();
      });
    }
  }

  window.TQ = window.TQ || {};
  window.TQ.parent = { enter: enter, render: render };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
