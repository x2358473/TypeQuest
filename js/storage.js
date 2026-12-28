/**
 * 键指如飞 TypeQuest — 存档模块 (storage.js)
 *
 * 职责：
 *  - localStorage 读写存档（key: typequest_save_v1）
 *  - localStorage 不可用（隐私模式等）时降级为内存存档
 *  - 存档结构校验与默认值合并（版本升级容错）
 *
 * 依赖：无（被 app.js 之前加载）
 */
(function () {
  'use strict';

  var KEY = 'typequest_save_v1';
  var memoryFallback = null;   // 降级模式的内存存档
  var usable = true;           // localStorage 是否可用

  // 探测 localStorage 可用性（Safari 隐私模式会抛异常）
  try {
    var probe = '__tq_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
  } catch (e) {
    usable = false;
  }

  /** 默认存档结构（与 docs/requirements.md §6 保持一致） */
  function createDefault() {
    return {
      version: 1,
      difficulty: 1,                       // 当前全局难度 1-5
      modes: {
        balloon: { stars: [0, 0, 0, 0, 0] },
        monster: { stars: [0, 0, 0, 0, 0] },
        pet:     { stars: [0, 0, 0, 0, 0] },
        race:    { stars: [0, 0, 0, 0, 0] }
      },
      stats: {
        totalKeystrokes: 0,
        playSessions: 0,
        totalMinutes: 0,
        wpmHistory: []                     // [{date, mode, wpm, acc}]（迭代 7 家长面板用）
      },
      achievements: [],                    // 成就 ID 列表（迭代 7）
      settings: {
        soundOn: true,                     // 音效开关（迭代 2）
        coachOn: true,                     // 指法教练提示开关
        pace: 'normal',                    // 节奏：slow / normal / fast（FIX-026）
        length: 'normal'                   // 每局时长：short / normal / long / xl（FIX-026）
      }
    };
  }

  /** 读取存档：失败/缺字段时与默认结构合并，保证调用方拿到的对象形状完整 */
  function load() {
    var raw = null;
    if (usable) {
      try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
    } else {
      raw = memoryFallback;
    }
    if (!raw) return createDefault();
    try {
      var data = (typeof raw === 'string') ? JSON.parse(raw) : raw;
      return mergeDefaults(data);
    } catch (e) {
      return createDefault();   // 存档损坏则重置（游戏存档损坏不致命）
    }
  }

  /** 深度合并默认值，兼容旧版本存档缺字段的情况 */
  function mergeDefaults(data) {
    var def = createDefault();
    if (!data || typeof data !== 'object') return def;
    var out = {};
    out.version = data.version || def.version;
    out.difficulty = clampInt(data.difficulty, 1, 5, def.difficulty);
    out.modes = {};
    Object.keys(def.modes).forEach(function (id) {
      var stars = (data.modes && data.modes[id] && Array.isArray(data.modes[id].stars))
        ? data.modes[id].stars : def.modes[id].stars;
      // 保证 5 个难度位，每个 0-3
      out.modes[id] = {
        stars: def.modes[id].stars.map(function (_, i) {
          return clampInt(stars[i], 0, 3, 0);
        })
      };
    });
    out.stats = Object.assign({}, def.stats, (data.stats && typeof data.stats === 'object') ? data.stats : {});
    if (!Array.isArray(out.stats.wpmHistory)) out.stats.wpmHistory = [];
    out.achievements = Array.isArray(data.achievements) ? data.achievements.slice() : [];
    out.settings = Object.assign({}, def.settings, (data.settings && typeof data.settings === 'object') ? data.settings : {});
    return out;
  }

  /** 保存存档 */
  function save(data) {
    if (usable) {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(data));
        return true;
      } catch (e) {
        usable = false;          // 写满/被禁用时降级
      }
    }
    memoryFallback = JSON.parse(JSON.stringify(data));
    return false;
  }

  /** 数值裁剪工具 */
  function clampInt(v, min, max, fallback) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  /** 记录单局成绩（星级只升不降，WPM 历史追加） */
  function recordResult(modeId, difficulty, stars, wpm, acc, extra) {
    extra = extra || {};
    var data = load();
    var m = data.modes[modeId];
    if (!m) return load();      // 未知模式，忽略
    difficulty = clampInt(difficulty, 1, 5, 1);
    stars = clampInt(stars, 0, 3, 0);
    if (stars > m.stars[difficulty - 1]) m.stars[difficulty - 1] = stars;
    if (typeof wpm === 'number' && wpm > 0) {
      data.stats.wpmHistory.push({
        date: new Date().toISOString().slice(0, 10),
        mode: modeId,
        wpm: Math.round(wpm),
        acc: Math.round((typeof acc === 'number' ? acc : 0) * 100)
      });
      // 历史只保留最近 200 条，防止存档无限膨胀
      if (data.stats.wpmHistory.length > 200) {
        data.stats.wpmHistory = data.stats.wpmHistory.slice(-200);
      }
    }
    // 练习统计累计（迭代 7 家长面板用）
    data.stats.playSessions += 1;
    if (typeof extra.totalKeys === 'number' && extra.totalKeys > 0) {
      data.stats.totalKeystrokes += extra.totalKeys;
    }
    if (typeof extra.elapsedMs === 'number' && extra.elapsedMs > 0) {
      data.stats.totalMinutes += extra.elapsedMs / 60000;
    }
    save(data);
    return data;
  }

  // 暴露全局命名空间（普通 script 串联，无模块系统）
  window.TQ = window.TQ || {};
  window.TQ.storage = {
    load: load,
    save: save,
    recordResult: recordResult,
    createDefault: createDefault,
    isPersistent: function () { return usable; }
  };
})();
