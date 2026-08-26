/**
 * 键指如飞 TypeQuest — 成就徽章系统 (achievements.js)
 *
 * 职责（迭代 7 新增，全局系统收尾的一部分）：
 *  - 定义成就清单（需求 §4.4：首胜 / 50连击 / WPM里程碑 / 全模式通关）
 *  - evaluate(result)：在每局结算时评估并解锁新成就，写入存档
 *  - renderWall(container, save)：把成就墙渲染进容器（主菜单 / 家长面板共用）
 *
 * 依赖：storage.js（先于本文件加载）
 */
(function () {
  'use strict';

  var MODE_IDS = ['balloon', 'monster', 'pet', 'race'];

  /** 内联奖牌图标（零图片文件） */
  function medalSvg(color) {
    return '<svg viewBox="0 0 24 24" width="26" height="26">' +
      '<circle cx="12" cy="12" r="11" fill="' + color + '" opacity=".16"/>' +
      '<path fill="' + color + '" d="M12 2l2.4 5 5.4.6-4 3.8 1 5.4L12 20l-4.8 2.8 1-5.4-4-3.8 5.4-.6z"/>' +
      '</svg>';
  }

  // 成就定义（顺序即展示顺序）
  var ACHS = [
    {
      id: 'firstWin', name: '初战告捷', desc: '完成你的第一局游戏',
      color: '#10B981', icon: medalSvg('#10B981')
    },
    {
      id: 'combo50', name: '连击大师', desc: '单局打出 50 连击',
      color: '#8B5CF6', icon: medalSvg('#8B5CF6')
    },
    {
      id: 'wpm20', name: '速度之星', desc: '单局 WPM 达到 20',
      color: '#3B82F6', icon: medalSvg('#3B82F6')
    },
    {
      id: 'allModes', name: '全能冠军', desc: '四个模式都拿到至少 1 颗星',
      color: '#F59E0B', icon: medalSvg('#F59E0B')
    }
  ];

  var byId = {};
  ACHS.forEach(function (a) { byId[a.id] = a; });

  function isUnlocked(save, id) {
    return Array.isArray(save.achievements) && save.achievements.indexOf(id) !== -1;
  }

  /**
   * 给定一局 engine.finish() 的结果，评估并解锁成就。
   * 注意：调用方需先执行 storage.recordResult（本局新星级已落盘），
   * 这样 allModes（四模式都 ≥1 星）才能在最新存档上正确判定。
   * @returns {{newlyUnlocked: Array, all: Array}}
   */
  function evaluate(result) {
    var storage = window.TQ.storage;
    if (!storage) return { newlyUnlocked: [], all: [] };
    var save = storage.load();
    var newly = [];

    function unlock(id) {
      if (!isUnlocked(save, id)) {
        save.achievements.push(id);
        newly.push(byId[id]);
      }
    }

    if (result && result.completed) unlock('firstWin');
    if (result && result.maxCombo >= 50) unlock('combo50');
    if (result && typeof result.wpm === 'number' && result.wpm >= 20) unlock('wpm20');

    var allDone = MODE_IDS.every(function (m) {
      var st = save.modes[m] && save.modes[m].stars;
      return st && st.some(function (s) { return s > 0; });
    });
    if (allDone) unlock('allModes');

    if (newly.length) storage.save(save);
    return {
      newlyUnlocked: newly,
      all: save.achievements.map(function (id) { return byId[id]; })
    };
  }

  /** 渲染成就墙（已解锁高亮，未解锁灰显带锁） */
  function renderWall(container, save) {
    if (!container) return;
    container.innerHTML = ACHS.map(function (a) {
      var on = isUnlocked(save, a.id);
      return '<div class="ach-badge' + (on ? ' is-unlocked' : '') + '" title="' + a.name + '：' + a.desc + '">' +
        '<span class="ach-medal" style="--ach-color:' + a.color + '">' + a.icon + '</span>' +
        '<span class="ach-meta">' +
          '<span class="ach-name">' + a.name + '</span>' +
          '<span class="ach-desc">' + a.desc + '</span>' +
        '</span>' +
        (on ? '' : '<span class="ach-lock">🔒</span>') +
      '</div>';
    }).join('');
  }

  window.TQ = window.TQ || {};
  window.TQ.achievements = {
    ACHS: ACHS,
    byId: byId,
    evaluate: evaluate,
    isUnlocked: isUnlocked,
    renderWall: renderWall
  };
})();
