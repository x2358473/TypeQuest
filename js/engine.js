/**
 * 键指如飞 TypeQuest — 通用游戏引擎 (engine.js)
 *
 * 职责（四个游戏模式 + 自由练习场共用的状态机与指标）：
 *  - Session：一次练习会话的计时 / 计分 / 连击 / 指标统计
 *  - WPM、准确率计算（纯函数，迭代 8 供单元测试直接调用）
 *  - 星级评定（1-3 星，按难度定 WPM 目标线）
 *
 * 设计约定：
 *  - 对错判定由各场景完成（不同模式目标语义不同），判定后调 session.record(correct)
 *  - 引擎只管数据与指标，不碰 DOM —— 视觉完全由场景负责
 *  - 打错不扣分只断连击（对小朋友友好，鼓励尝试）
 *  - pause()/resume() 只冻结计时，不改变已累计的分数与连击（切后台不计入 WPM 分母）
 *
 * 依赖：无
 */
(function () {
  'use strict';

  /* ============ 指标纯函数 ============ */

  /**
   * WPM：标准打字速度 = 正确字符数 ÷ 5 ÷ 分钟数
   * @param {number} correctChars 正确字符数（含空格）
   * @param {number} elapsedMs 经过的毫秒数
   */
  function computeWPM(correctChars, elapsedMs) {
    if (elapsedMs <= 0 || correctChars <= 0) return 0;
    return (correctChars / 5) / (elapsedMs / 60000);
  }

  /** 准确率：正确击键 / 总击键（0-1） */
  function computeAccuracy(correct, total) {
    if (total <= 0) return 1;
    return correct / total;
  }

  /**
   * 一个 Token 被漏掉（气球落地 / 怪兽撞门）时应记多少次失误 —— FIX-011
   * 口径：按「未打出的字符数」计，至少 1 次。
   * 这样"整词一个字符没打"与"只差最后一个字符"在准确率上不再等价。
   * @param {number} tokenLength Token 总字符数
   * @param {number} typed 已打对的字符数
   */
  function missCount(tokenLength, typed) {
    var len = Math.max(0, parseInt(tokenLength, 10) || 0);
    var done = Math.max(0, parseInt(typed, 10) || 0);
    if (len <= 0) return 1;
    return Math.max(1, len - done);
  }

  /**
   * 各难度 WPM 目标线（3 星基准；2 星 = 目标×0.7）
   * 入门 10-15 WPM，进阶 20-25 WPM，符合 10-12 岁参考线
   */
  var WPM_TARGET = { 1: 10, 2: 12, 3: 15, 4: 20, 5: 25 };

  /**
   * 星级评定
   * @param {number} wpm 本次 WPM
   * @param {number} accuracy 准确率 0-1
   * @param {number} difficulty 难度 1-5
   * @param {boolean} completed 是否完成本关（生命耗尽/中途退出 = false）
   * @returns {number} 0-3
   */
  function starFor(wpm, accuracy, difficulty, completed) {
    if (!completed) return 0;
    var target = WPM_TARGET[difficulty] || 10;
    if (wpm >= target && accuracy >= 0.95) return 3;
    if (wpm >= target * 0.7 && accuracy >= 0.85) return 2;
    return 1;
  }

  /* ============ 会话状态机 ============ */

  /**
   * 创建练习会话
   * @param {Object} opts
   *   difficulty {number} 难度 1-5
   *   mode       {string} 模式 id（balloon/monster/pet/race/practice）
   *   onRecord   {Function(correct, state)}  每次击键后回调（场景驱动特效/音效）
   *   onFinish   {Function(result)}          finish() 时回调
   * @returns {Object} session
   */
  function createSession(opts) {
    opts = opts || {};
    var difficulty = Math.max(1, Math.min(5, opts.difficulty || 1));
    var state = {
      mode: opts.mode || 'practice',
      difficulty: difficulty,
      correct: 0,          // 正确击键数
      errors: 0,           // 错误击键数
      totalKeys: 0,        // 总击键数
      combo: 0,            // 当前连击
      maxCombo: 0,         // 最佳连击
      score: 0,            // 分数（正确 +10 + 连击加成；错误不扣分）
      startTime: null,
      endTime: null,
      pausedAt: 0,         // 进入暂停的时刻（0 = 未暂停）—— FIX-020
      pausedMs: 0,         // 累计暂停时长（从 elapsed 中扣除）
      running: false,
      finished: false
    };

    function start() {
      state.startTime = Date.now();
      state.running = true;
      state.finished = false;
    }

    /**
     * 记录一次击键判定
     * @param {boolean} correct 是否正确
     * @returns {number} 当前连击数（场景用它触发里程碑音效）
     */
    function record(correct) {
      // 暂停/结束期间不接受击键（切后台时可能仍有按键事件）—— FIX-020
      if (!state.running || state.finished || state.pausedAt) return state.combo;
      state.totalKeys++;
      if (correct) {
        state.correct++;
        state.combo++;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        state.score += 10 + Math.min(state.combo, 50);   // 连击加成，封顶 +50
      } else {
        state.errors++;
        state.combo = 0;
      }
      if (typeof opts.onRecord === 'function') {
        opts.onRecord(correct, snapshot());
      }
      return state.combo;
    }

    /** 已用时毫秒（未开始返回 0） */
    function elapsed() {
      if (!state.startTime) return 0;
      var end = state.endTime || Date.now();
      // 扣除累计暂停时长，以及"当前仍处于暂停"的这段（FIX-020）
      var pausedNow = state.pausedAt ? (end - state.pausedAt) : 0;
      return end - state.startTime - state.pausedMs - pausedNow;
    }

    /** 暂停计时（切到后台、被遮挡时调用）：之后的 elapsed 冻结且不再接受击键 */
    function pause() {
      if (!state.running || state.finished || state.pausedAt) return false;
      state.pausedAt = Date.now();
      return true;
    }

    /** 恢复计时：把暂停时长计入 pausedMs，elapsed 从暂停点继续 */
    function resume() {
      if (!state.pausedAt) return false;
      state.pausedMs += Date.now() - state.pausedAt;
      state.pausedAt = 0;
      return true;
    }

    /** 是否处于暂停中 */
    function isPaused() { return !!state.pausedAt; }

    /** 当前实时指标快照 */
    function snapshot() {
      var ms = elapsed();
      return {
        wpm: computeWPM(state.correct, ms),
        accuracy: computeAccuracy(state.correct, state.totalKeys),
        correct: state.correct,
        errors: state.errors,
        totalKeys: state.totalKeys,
        combo: state.combo,
        maxCombo: state.maxCombo,
        score: state.score,
        elapsedMs: ms
      };
    }

    /** 结束会话，产出结算结果 */
    function finish(completed) {
      if (state.finished) return null;
      state.running = false;
      state.finished = true;
      state.endTime = Date.now();
      var snap = snapshot();
      var result = {
        mode: state.mode,
        difficulty: state.difficulty,
        completed: !!completed,
        correct: state.correct,
        wpm: Math.round(snap.wpm),
        accuracy: snap.accuracy,
        score: snap.score,
        totalKeys: state.totalKeys,
        maxCombo: snap.maxCombo,
        elapsedMs: snap.elapsedMs,
        stars: starFor(snap.wpm, snap.accuracy, state.difficulty, !!completed)
      };
      if (typeof opts.onFinish === 'function') opts.onFinish(result);
      return result;
    }

    return {
      state: state,
      start: start,
      record: record,
      elapsed: elapsed,
      pause: pause,
      resume: resume,
      isPaused: isPaused,
      snapshot: snapshot,
      finish: finish
    };
  }

  /* ============ 对外接口 ============ */
  window.TQ = window.TQ || {};
  window.TQ.engine = {
    computeWPM: computeWPM,
    computeAccuracy: computeAccuracy,
    missCount: missCount,
    starFor: starFor,
    createSession: createSession,
    WPM_TARGET: WPM_TARGET
  };
})();
