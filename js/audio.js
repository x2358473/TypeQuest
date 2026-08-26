/**
 * 键指如飞 TypeQuest — 程序化音效 (audio.js)
 *
 * 职责：
 *  - 用 Web Audio API 程序化合成全部音效（零音频文件，离线可用）
 *  - 惰性初始化 AudioContext（浏览器自动播放策略要求用户手势后才可发声）
 *  - 全局开关（存档 settings.soundOn 联动）
 *
 * 音效清单：
 *  key    按键轻响（每次有效击键）
 *  pop    击破/命中（打气球爆、怪兽倒下）
 *  error  出错（打错字、气球漏掉）
 *  combo  连击里程碑（每 10 连击）
 *  win    过关欢呼（结算 1-3 星）
 *  star   星星逐颗点亮
 *
 * 依赖：无
 */
(function () {
  'use strict';

  var ctx = null;          // AudioContext（惰性创建）
  var enabled = true;      // 音效总开关
  var unlocked = false;    // 是否已通过用户手势解锁

  /** 确保 AudioContext 可用；返回 ctx 或 null（环境不支持时静默降级） */
  function ensure() {
    if (!unlocked) return null;                    // 尚未有用户手势
    if (ctx === null) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        ctx = AC ? new AC() : null;
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /**
   * 合成单音
   * @param {number} f1 起始频率 Hz
   * @param {number} f2 结束频率 Hz（相同则不变调）
   * @param {number} dur 时长秒
   * @param {string} type 波形 sine|triangle|square|sawtooth
   * @param {number} gain 音量 0-1
   * @param {number} [delay] 延迟秒（琶音用）
   */
  function tone(f1, f2, dur, type, gain, delay) {
    var c = ensure();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f1, t0);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(f2, 1), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /* ============ 音效定义 ============ */
  var sounds = {
    /** 普通击键：短促轻响 */
    key: function () {
      tone(660, 660, 0.035, 'triangle', 0.05);
    },
    /** 命中/击破：明快上滑"叮" */
    pop: function () {
      tone(880, 1318, 0.09, 'sine', 0.12);
    },
    /** 出错：低沉"噗" */
    error: function () {
      tone(200, 130, 0.15, 'sawtooth', 0.07);
    },
    /** 连击里程碑：上行双音 */
    combo: function () {
      tone(659, 659, 0.06, 'sine', 0.1);
      tone(988, 988, 0.09, 'sine', 0.1, 0.07);
    },
    /** 过关欢呼：C-E-G-C 大三和弦琶音 */
    win: function () {
      tone(523, 523, 0.12, 'sine', 0.12);        // C5
      tone(659, 659, 0.12, 'sine', 0.12, 0.11);  // E5
      tone(784, 784, 0.12, 'sine', 0.12, 0.22);  // G5
      tone(1047, 1047, 0.22, 'sine', 0.14, 0.33);// C6
    },
    /** 星星点亮：闪亮高音 */
    star: function () {
      tone(1319, 1568, 0.12, 'sine', 0.11);
    },
    /** 成就解锁：闪亮上行琶音 */
    achievement: function () {
      tone(988, 988, 0.08, 'sine', 0.12);
      tone(1319, 1319, 0.08, 'sine', 0.12, 0.08);
      tone(1760, 1760, 0.18, 'sine', 0.14, 0.16);
    },
    /** 模式切换/按钮：轻点击 */
    click: function () {
      tone(500, 700, 0.05, 'triangle', 0.07);
    }
  };

  /* ============ 对外接口 ============ */
  window.TQ = window.TQ || {};
  window.TQ.audio = {
    /**
     * 用户手势时调用一次（click/keydown 委托），解锁 AudioContext。
     * 之后任意 play() 调用都能真正发声。
     */
    unlock: function () {
      unlocked = true;
      ensure();
    },
    /** 播放指定音效；未解锁或已静音时静默跳过 */
    play: function (name) {
      if (!enabled) return;
      var fn = sounds[name];
      if (fn) { try { fn(); } catch (e) { /* 音频异常不影响游戏 */ } }
    },
    setEnabled: function (on) {
      enabled = !!on;
      var s = window.TQ.storage && window.TQ.storage.load();
      if (s) { s.settings.soundOn = enabled; window.TQ.storage.save(s); }
    },
    isEnabled: function () { return enabled; },
    /** 从存档恢复开关状态（app 启动时调用） */
    restore: function () {
      if (!window.TQ.storage) return;
      enabled = !!window.TQ.storage.load().settings.soundOn;
    }
  };
})();
