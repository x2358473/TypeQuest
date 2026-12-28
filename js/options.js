/**
 * 键指如飞 TypeQuest — 游戏选项 (options.js)
 *
 * 背景（批次 6，FIX-026 / FIX-027）：
 *  家长反馈「没有难度设置、每次时间太短、不能设置」。原先只有主菜单最底部一条难度栏，
 *  既不好找，也没有任何能调节「快慢」和「一局玩多久」的入口。
 *  本文件把两类新选项定义成纯数据，供 UI（app.js）与各模式共用：
 *
 *  - 节奏 pace：控制实体移动速度与生成间隔（气球下落、怪兽推进、兔子配速）
 *  - 每局时长 length：控制一局的目标量（打多少才算过关）
 *
 *  难度 difficulty（L1-L5）维持原样，只管 Token 的长度与种类。
 *
 * 纯函数、无 DOM 依赖，可直接在 Node vm 里单测。
 * 加载顺序：storage.js 之后、app.js 之前。
 */
(function () {
  'use strict';

  /* ============ 节奏：speed 作用于移动速度，interval 作用于生成间隔 ============ */
  var PACES = [
    { id: 'slow',   label: '慢',   speed: 0.7,  interval: 1.4, hint: '气球/怪兽慢 30%、生成更稀疏，反应时间更充裕' },
    { id: 'normal', label: '标准', speed: 1,    interval: 1,   hint: '默认节奏' },
    { id: 'fast',   label: '快',   speed: 1.35, interval: 0.8, hint: '速度更快、生成更密，挑战更高' }
  ];

  /* ============ 每局时长：scale 作用于目标数量（target / count） ============ */
  var LENGTHS = [
    { id: 'short',  label: '短',   scale: 0.5, hint: '每局约半份练习量（约 30 秒）' },
    { id: 'normal', label: '标准', scale: 1,   hint: '每局默认练习量（约 1 分钟）' },
    { id: 'long',   label: '长',   scale: 2,   hint: '每局练习量翻倍，玩得更久（约 2 分钟）' },
    { id: 'xl',     label: '超长', scale: 4,   hint: '每局练习量 ×4，慢慢练（约 4 分钟）' }
  ];

  var DEFAULT_PACE = 'normal';
  var DEFAULT_LENGTH = 'normal';

  function find(list, id) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function pace(id) {
    return find(PACES, id) || find(PACES, DEFAULT_PACE);
  }

  function length(id) {
    return find(LENGTHS, id) || find(LENGTHS, DEFAULT_LENGTH);
  }

  /** 从存档里取当前选项（缺字段/非法值一律回落到默认） */
  function fromSave(save) {
    var s = (save && save.settings) || {};
    return { pace: pace(s.pace), length: length(s.length) };
  }

  /**
   * 把选项应用到某个模式/难度的配置上，返回一个**新对象**（不改原 CFG 常量）。
   *  - target（balloon/monster/pet）与 count（race）乘 length.scale，至少 1
   *  - speed 乘 pace.speed；interval 乘 pace.interval
   *  - 额外挂上 _pace / _length，便于模式里需要时读取（如兔子配速）
   * @param {Object} base 原始配置（CFG[level]）
   * @param {Object} save 存档（或 window.TQ.storage.load() 的结果）
   */
  function applyToConfig(base, save) {
    if (!base) return base;
    var opt = fromSave(save);
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });

    if (typeof out.target === 'number') {
      out.target = Math.max(1, Math.round(out.target * opt.length.scale));
    }
    if (typeof out.count === 'number') {
      out.count = Math.max(1, Math.round(out.count * opt.length.scale));
    }
    if (typeof out.speed === 'number') {
      out.speed = out.speed * opt.pace.speed;
    }
    if (typeof out.interval === 'number') {
      out.interval = Math.round(out.interval * opt.pace.interval);
    }
    out._pace = opt.pace;
    out._length = opt.length;
    return out;
  }

  window.TQ = window.TQ || {};
  window.TQ.options = {
    PACES: PACES,
    LENGTHS: LENGTHS,
    DEFAULT_PACE: DEFAULT_PACE,
    DEFAULT_LENGTH: DEFAULT_LENGTH,
    pace: pace,
    length: length,
    fromSave: fromSave,
    applyToConfig: applyToConfig
  };
})();
