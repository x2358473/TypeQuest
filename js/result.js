/**
 * 键指如飞 TypeQuest — 共享结算场景 (result.js)
 *
 * 职责：
 *  - 把 engine.finish() 的 result 渲染成结算页（星星逐颗点亮 + 指标 + 操作按钮）
 *  - 四个游戏模式复用（打气球/小怪兽/小宠物/龟兔赛跑）
 *  - 星级与 WPM 历史写入存档（storage.recordResult）
 *
 * 依赖：storage.js / audio.js / app.js（先于本文件加载）
 */
(function () {
  'use strict';

  /* ============ DOM ============ */
  var elStage = null;

  /* ============ 文案 ============ */
  var TITLE_BY_STARS = [
    '差一点点，再试一次吧！',
    '完成啦，继续加油！',
    '很棒的成绩，真厉害！',
    '太出色了，键指如飞！'
  ];

  var SUBTITLE = {
    balloon: '打气球大冒险',
    monster: '小怪兽快跑',
    pet: '喂养小宠物',
    race: '龟兔赛跑',
    practice: '自由练习'
  };

  // 判负（completed=false）时的针对性鼓励，避免气球专属文案串味
  var LOSE_HINT = {
    balloon: '生命耗尽了——打得再稳一点，气球就不会溜走啦',
    monster: '小屋被攻破了——再快一点，别让怪兽撞门！',
    pet: '练习中断啦——下次把整词打完整就好',
    race: '兔子先到终点啦——别急，稳准才跑得快！'
  };

  /* ============ 渲染 ============ */

  /**
   * 显示结算页
   * @param {Object} result engine.finish() 的返回值 {mode, difficulty, completed, wpm, accuracy, score, maxCombo, elapsedMs, stars}
   * @param {Object} opts {onRetry: Function, onMenu: Function}
   */
  function show(result, opts) {
    opts = opts || {};
    elStage = document.getElementById('result-stage');
    if (!elStage) return;

    var modeName = SUBTITLE[result.mode] || '打字练习';
    var stars = result.stars || 0;

    // 先把本局成绩落盘（星级只升不降、WPM 历史追加），再评估成就。
    // 顺序不可颠倒：achievements.evaluate 里的 allModes 判定读的是**存档**星级，
    // 先评估会让「四模式集齐」的那一局漏解锁，要拖到下一局才弹（FIX-003）
    window.TQ.storage.recordResult(
      result.mode, result.difficulty, stars, result.wpm, result.accuracy,
      { totalKeys: result.totalKeys, elapsedMs: result.elapsedMs }
    );

    // 评估成就解锁（此时存档已含本局星级，allModes 可正确判定）
    var ach = (window.TQ.achievements && window.TQ.achievements.evaluate)
      ? window.TQ.achievements.evaluate(result) : { newlyUnlocked: [], all: [] };
    var bannerHtml = '';
    if (ach.newlyUnlocked && ach.newlyUnlocked.length) {
      bannerHtml =
        '<div class="ach-unlocked-banner">' +
          '<div class="ach-banner-title">🏆 解锁新成就！</div>' +
          ach.newlyUnlocked.map(function (a) {
            return '<div class="ach-banner-item">' +
              '<span class="ach-banner-medal" style="--ach-color:' + a.color + '">' + a.icon + '</span>' +
              '<span><b>' + a.name + '</b> — ' + a.desc + '</span></div>';
          }).join('') +
        '</div>';
    }

    elStage.innerHTML =
      '<div class="result-card">' +
        bannerHtml +
        '<p class="result-mode-tag">' + modeName + ' · L' + result.difficulty + '</p>' +
        '<h2 class="result-title">' + (TITLE_BY_STARS[stars] || TITLE_BY_STARS[0]) + '</h2>' +
        '<div class="result-stars" id="result-stars">' +
          starSvg() + starSvg() + starSvg() +
        '</div>' +
        '<div class="result-grid">' +
          resultItem(Math.round(result.wpm), 'WPM 速度') +
          resultItem(Math.round(result.accuracy * 100) + '%', '准确率') +
          resultItem(result.score, '得分') +
          resultItem(result.maxCombo, '最大连击') +
        '</div>' +
        '<p class="result-hint">' +
          (result.completed
            ? '3 星目标：WPM ' + window.TQ.engine.WPM_TARGET[result.difficulty] + ' 以上，准确率 95% 以上'
            : (LOSE_HINT[result.mode] || '再试一次，稳准胜过贪快！')) +
        '</p>' +
        '<div class="result-actions">' +
          '<button class="btn btn-primary" id="btn-retry" type="button">🔁 再来一次</button>' +
          '<button class="btn btn-ghost" id="btn-result-menu" type="button">🏠 返回菜单</button>' +
        '</div>' +
      '</div>';

    window.TQ.app.showScene('result');

    // 庆祝彩带：至少 1 星（通关）才放
    if (stars > 0 && window.TQ.celebrate) {
      window.TQ.celebrate.confetti();
    }

    // 星星逐颗点亮（带音效）
    var starEls = elStage.querySelectorAll('.result-star');
    for (var i = 0; i < stars; i++) {
      (function (idx) {
        setTimeout(function () {
          starEls[idx].classList.add('lit');
          window.TQ.audio.play('star');
        }, 350 + idx * 320);
      })(i);
    }
    if (stars > 0) {
      setTimeout(function () { window.TQ.audio.play('win'); }, 350 + stars * 320 + 200);
    }
    if (ach.newlyUnlocked && ach.newlyUnlocked.length) {
      setTimeout(function () { window.TQ.audio.play('achievement'); },
        350 + ach.newlyUnlocked.length * 320 + 400);
    }

    document.getElementById('btn-retry').addEventListener('click', function () {
      window.TQ.audio.play('click');
      if (typeof opts.onRetry === 'function') opts.onRetry();
    });
    document.getElementById('btn-result-menu').addEventListener('click', function () {
      window.TQ.audio.play('click');
      window.TQ.app.refreshMenu();          // 菜单星级进度即时刷新
      window.TQ.app.showScene('menu');
    });
  }

  function resultItem(value, label) {
    return '<div class="result-item"><b>' + value + '</b><span>' + label + '</span></div>';
  }

  function starSvg() {
    return '<svg class="result-star" viewBox="0 0 24 24">' +
           '<path fill="currentColor" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z"/>' +
           '</svg>';
  }

  /* ============ 对外接口 ============ */
  window.TQ = window.TQ || {};
  window.TQ.result = { show: show };
})();
