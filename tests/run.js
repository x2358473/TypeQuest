#!/usr/bin/env node
/**
 * 键指如飞 TypeQuest — 单元测试运行器（迭代 8）
 *
 * 设计：纯逻辑层（词库 / 计分引擎 / 关卡配置 / 存档 / 成就）不依赖 DOM，
 * 因此用 Node 的 vm 模块把源文件加载进一个含 window(内存 localStorage) 的沙箱，
 * 再对 window.TQ.* 暴露的纯函数做断言。零第三方依赖，clone 即用。
 *
 * 运行：node tests/run.js
 */
'use strict';

const vm = require('vm');
const fs = require('fs');
const path = require('path');

/* ============ 构造沙箱 ============ */
const store = {};
const localStorageStub = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
};

const sandbox = {
  window: { localStorage: localStorageStub },
  console: console,
  Math: Math, Date: Date, JSON: JSON,
  parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
  Object: Object, Array: Array, String: String, Number: Number,
  Boolean: Boolean, RegExp: RegExp, Error: Error
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);

function loadFile(rel) {
  const code = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  vm.runInContext(code, sandbox, { filename: rel });
}
['js/storage.js', 'js/options.js', 'js/achievements.js', 'js/engine.js', 'js/words.js'].forEach(loadFile);

const TQ = sandbox.window.TQ;

/* ============ 断言框架 ============ */
let pass = 0, fail = 0;
const fails = [];
function ok(cond, msg) { if (cond) { pass++; } else { fail++; fails.push(msg); } }
function eq(a, b, msg) {
  ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
}
function approx(a, b, msg, eps) {
  eps = eps || 1e-6;
  ok(Math.abs(a - b) <= eps, msg + '  (got ' + a + ', want ~' + b + ')');
}
function resetSave() { Object.keys(store).forEach(function (k) { delete store[k]; }); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* ============ 1. 词库（words.js） ============ */
(function () {
  const W = TQ.words;

  // 各级别 stream 返回字符串且非空
  eq(typeof W.stream(1), 'string', 'stream(1) 返回字符串');
  eq(typeof W.stream(5, 2), 'string', 'stream(5,2) 返回字符串');

  // L1 主键位：只含 HOME_KEYS 字符，相邻不重复
  const l1 = W.stream(1, 40);
  eq(l1.length, 40, 'L1 长度=40');
  ok(l1.split('').every(function (c) { return W.HOME_KEYS.indexOf(c) !== -1; }), 'L1 只含主键位字母');
  let noRep1 = true;
  for (let i = 1; i < l1.length; i++) if (l1[i] === l1[i - 1]) noRep1 = false;
  ok(noRep1, 'L1 相邻字符不连续重复');

  // L2 全字母：只含 a-z，相邻不重复
  const l2 = W.stream(2, 40);
  ok(l2.split('').every(function (c) { return /[a-z]/.test(c); }), 'L2 只含小写字母');
  let noRep2 = true;
  for (let i = 1; i < l2.length; i++) if (l2[i] === l2[i - 1]) noRep2 = false;
  ok(noRep2, 'L2 相邻字符不连续重复');

  // L3 短单词：空格分隔，每个 token 在 SHORT_WORDS，相邻词不重复
  const l3 = W.stream(3, 10);
  const l3t = l3.split(' ');
  eq(l3t.length, 10, 'L3 含 10 个词');
  ok(l3t.every(function (w) { return W.SHORT_WORDS.indexOf(w) !== -1; }), 'L3 词全部来自 SHORT_WORDS');
  let noRep3 = true;
  for (let i = 1; i < l3t.length; i++) if (l3t[i] === l3t[i - 1]) noRep3 = false;
  ok(noRep3, 'L3 相邻词不重复');

  // L4 常用词：5-8 字母，全部来自 COMMON_WORDS
  ok(W.COMMON_WORDS.every(function (w) { return w.length >= 5 && w.length <= 8; }), 'COMMON_WORDS 全部 5-8 字母');
  const l4 = W.stream(4, 8);
  const l4t = l4.split(' ');
  eq(l4t.length, 8, 'L4 含 8 个词');
  ok(l4t.every(function (w) { return W.COMMON_WORDS.indexOf(w) !== -1; }), 'L4 词全部来自 COMMON_WORDS');

  // L5 短句：以 '.' 结尾、含空格、由 SENTENCES 句子拼接
  const l5 = W.stream(5, 2);
  ok(l5.trim().endsWith('.'), 'L5 以句号结尾');
  ok(l5.indexOf(' ') !== -1, 'L5 含空格');
  ok(l5.split('. ').length >= 2, 'L5 至少两句（用 . 连接）');

  // 常量规模
  eq(W.HOME_KEYS.length, 7, 'HOME_KEYS 7 个');
  eq(W.ALL_LETTERS.length, 26, 'ALL_LETTERS 26 个');

  // 词表去重（FIX-006）：重复词会让随机分布的权重翻倍，且低龄用户会明显感到"总抽到同一个"
  [['SHORT_WORDS', W.SHORT_WORDS], ['COMMON_WORDS', W.COMMON_WORDS], ['SENTENCES', W.SENTENCES]]
    .forEach(function (pair) {
      var seen = {}, dup = [];
      pair[1].forEach(function (w) { if (seen[w]) dup.push(w); else seen[w] = true; });
      ok(dup.length === 0, pair[0] + ' 无重复项（重复：' + JSON.stringify(dup) + '）');
    });

  // levelInfo
  eq(W.levelInfo(1).label, '主键位字母', 'levelInfo(1) 主键位');
  eq(W.levelInfo(2).label, '全键盘字母', 'levelInfo(2) 全键盘');
  eq(W.levelInfo(3).label, '短单词', 'levelInfo(3) 短单词');
  eq(W.levelInfo(4).label, '常用单词', 'levelInfo(4) 常用单词');
  eq(W.levelInfo(5).label, '短句', 'levelInfo(5) 短句');

  // phrases：带空格的两词短语，且来自某句
  const ph = W.phrases(5);
  eq(ph.length, 5, 'phrases(5) 返回 5 条');
  ok(ph.every(function (p) {
    const parts = p.split(' ');
    if (parts.length !== 2) return false;
    return W.SENTENCES.some(function (s) { return s.indexOf(p) !== -1; });
  }), 'phrases 每条都是 SENTENCES 中相邻两词');
})();

/* ============ 2. 计分引擎（engine.js） ============ */
(function () {
  const E = TQ.engine;

  // computeWPM： 正确字符数 / 5 / 分钟
  eq(E.computeWPM(50, 60000), 10, 'computeWPM(50,60s)=10');
  eq(E.computeWPM(5, 60000), 1, 'computeWPM(5,60s)=1');
  eq(E.computeWPM(0, 60000), 0, 'correct<=0 → 0');
  eq(E.computeWPM(50, 0), 0, 'elapsed<=0 → 0');

  // computeAccuracy
  approx(E.computeAccuracy(90, 100), 0.9, 'acc 90/100=0.9');
  eq(E.computeAccuracy(0, 0), 1, 'total<=0 → 1');
  eq(E.computeAccuracy(50, 50), 1, '50/50=1');

  // starFor
  eq(E.starFor(10, 0.95, 1, true), 3, '3星：达标且准确率≥95%');
  eq(E.starFor(10, 0.90, 1, true), 2, '2星：达标但准确率<95%');
  eq(E.starFor(7, 0.85, 1, true), 2, '2星：达 0.7 线且准确率≥85%');
  eq(E.starFor(6, 0.85, 1, true), 1, '1星：准确率够但速度不足');
  eq(E.starFor(10, 0.50, 1, true), 1, '1星：完成至少 1 星');
  eq(E.starFor(10, 0.95, 1, false), 0, '未完成 → 0 星');
  eq(E.starFor(15, 0.95, 3, true), 3, 'L3 达标 3 星');
  eq(E.starFor(0, 0, 3, true), 1, 'L3 全错完成仍 1 星');

  // WPM_TARGET 关卡配置
  eq(E.WPM_TARGET[1], 10, 'L1 目标 10');
  eq(E.WPM_TARGET[2], 12, 'L2 目标 12');
  eq(E.WPM_TARGET[3], 15, 'L3 目标 15');
  eq(E.WPM_TARGET[4], 20, 'L4 目标 20');
  eq(E.WPM_TARGET[5], 25, 'L5 目标 25');

  // 漏打失误计数（FIX-011）：按未打出的字符数计，至少 1
  eq(E.missCount(1, 0), 1, '单字母完全没打 → 1 次失误');
  eq(E.missCount(1, 1), 1, '即便已打完（理论不可达）也至少 1 次');
  eq(E.missCount(4, 0), 4, '4 字母整词没打 → 4 次失误');
  eq(E.missCount(4, 3), 1, '4 字母差最后 1 个 → 1 次失误');
  eq(E.missCount(7, 2), 5, '两词短语打了 2 个字符 → 5 次失误');
  eq(E.missCount(0, 0), 1, '非法长度兜底为 1');

  // createSession：难度 clamp
  eq(E.createSession({ difficulty: 99 }).state.difficulty, 5, '难度上限 clamp 5');
  eq(E.createSession({ difficulty: 0 }).state.difficulty, 1, '难度下限 clamp 1');
  eq(E.createSession({}).state.difficulty, 1, '缺省难度 1');
})();

/* ============ 3. Session 状态机（createSession 行为） ============ */
(async function () {
  const E = TQ.engine;

  const s = E.createSession({ difficulty: 1, mode: 'test' });
  s.start();
  await sleep(6);

  for (let i = 0; i < 5; i++) s.record(true);
  eq(s.state.correct, 5, '5 次正确 → correct=5');
  eq(s.state.combo, 5, '连击累计=5');
  eq(s.state.maxCombo, 5, '最佳连击=5');
  eq(s.state.score, 65, '分数=11+12+13+14+15=65');
  eq(s.state.totalKeys, 5, '总击键=5');

  s.record(false);
  eq(s.state.errors, 1, '错误次数=1');
  eq(s.state.correct, 5, '打错不增 correct');
  eq(s.state.combo, 0, '打错断连击');
  eq(s.state.maxCombo, 5, '最佳连击保持');
  eq(s.state.score, 65, '打错不扣分');
  eq(s.state.totalKeys, 6, '总击键=6');

  for (let i = 0; i < 3; i++) s.record(true);
  eq(s.state.correct, 8, '再 3 次正确 → correct=8');
  eq(s.state.combo, 3, '连击重新累计=3');
  eq(s.state.score, 101, '分数=65+11+12+13=101');
  eq(s.state.totalKeys, 9, '总击键=9');

  await sleep(6);
  const r = s.finish(true);
  ok(r !== null, 'finish 返回结果');
  eq(r.completed, true, 'completed=true');
  eq(r.mode, 'test', 'mode 透传');
  eq(r.difficulty, 1, 'difficulty 透传');
  eq(r.correct, 8, '结果 correct=8');
  eq(r.maxCombo, 5, '结果 maxCombo=5');
  eq(r.totalKeys, 9, '结果 totalKeys=9');
  eq(r.score, 101, '结果 score=101');
  approx(r.accuracy, 8 / 9, '结果准确率=8/9');
  ok(r.stars >= 1 && r.stars <= 3, '星级在 1-3 之间');
  ok(r.wpm >= 0, 'WPM 非负');

  // finish 完成保护：再次 finish 返回 null
  eq(s.finish(true), null, '重复 finish 返回 null');
  // finish 后 record 不再改变状态
  const afterCombo = s.record(true);
  eq(afterCombo, 3, 'finish 后 record 不改变 combo');
  eq(s.state.correct, 8, 'finish 后 correct 不变');
})().then(function () {

  /* ============ 4. 存档（storage.js） ============ */
  (function () {
    const S = TQ.storage;
    resetSave();

    const d = S.load();
    ok(d.modes && d.modes.balloon && d.modes.balloon.stars.length === 5, '默认存档含 4 模式 × 5 难度');
    ok(d.modes.monster && d.modes.pet && d.modes.race, '四模式齐全');
    eq(d.stats.playSessions, 0, '初始局数=0');
    ok(Array.isArray(d.stats.wpmHistory), 'wpmHistory 为数组');
    ok(Array.isArray(d.achievements), 'achievements 为数组');

    S.recordResult('balloon', 1, 2, 15, 0.9, { totalKeys: 20, elapsedMs: 30000 });
    let s = S.load();
    eq(s.modes.balloon.stars[0], 2, 'balloon L1 星=2');
    eq(s.stats.playSessions, 1, '局数累计=1');
    eq(s.stats.totalKeystrokes, 20, '击键累计=20');
    approx(s.stats.totalMinutes, 0.5, '分钟累计=0.5');
    eq(s.stats.wpmHistory.length, 1, 'wpmHistory 追加 1 条');
    eq(s.stats.wpmHistory[0].wpm, 15, 'wpmHistory wpm=15');
    eq(s.stats.wpmHistory[0].acc, 90, 'wpmHistory acc=90');

    // 星级只升不降
    S.recordResult('balloon', 1, 1, 5, 0.5, { totalKeys: 5, elapsedMs: 5000 });
    s = S.load();
    eq(s.modes.balloon.stars[0], 2, '低星不覆盖高星');
    eq(s.stats.playSessions, 2, '局数累计=2');
    eq(s.stats.totalKeystrokes, 25, '击键累计=25');

    // 未知模式忽略（不抛错）
    let threw = false;
    try { S.recordResult('unknown', 1, 3, 10, 0.9, {}); } catch (e) { threw = true; }
    ok(!threw, '未知模式 recordResult 不抛错');

    // 持久化（localStorage stub）
    let s2 = S.load();
    eq(s2.modes.balloon.stars[0], 2, '重新 load 仍读到持久化星级');
  })();

  /* ============ 5. 成就（achievements.js） ============ */
  (function () {
    const A = TQ.achievements;
    resetSave();

    const r1 = A.evaluate({ completed: true, wpm: 25, maxCombo: 5 });
    ok(r1.newlyUnlocked.some(function (a) { return a.id === 'firstWin'; }), '首胜解锁');
    ok(r1.newlyUnlocked.some(function (a) { return a.id === 'wpm20'; }), 'WPM20 解锁');
    ok(!r1.newlyUnlocked.some(function (a) { return a.id === 'allModes'; }), 'allModes 暂未解锁');
    ok(!r1.newlyUnlocked.some(function (a) { return a.id === 'combo50'; }), 'combo50 暂未解锁');

    const r2 = A.evaluate({ completed: true, maxCombo: 60 });
    ok(r2.newlyUnlocked.some(function (re) { return re.id === 'combo50'; }), 'combo50 解锁');
    ok(!r2.newlyUnlocked.some(function (re) { return re.id === 'firstWin'; }), '首胜不重复解锁');

    // 全模式通关
    resetSave();
    ['balloon', 'monster', 'pet', 'race'].forEach(function (m) {
      TQ.storage.recordResult(m, 1, 1, 10, 0.9, { totalKeys: 5, elapsedMs: 1000 });
    });
    const r3 = A.evaluate({ completed: true });
    ok(r3.newlyUnlocked.some(function (a) { return a.id === 'allModes'; }), '四模式都有星 → allModes 解锁');
    ok(r3.newlyUnlocked.some(function (a) { return a.id === 'firstWin'; }), 'allModes 局同时解锁首胜');
  })();

}).then(runPauseTests).then(summarize);

/* ============ 6. 引擎暂停计时（FIX-020） ============ */
async function runPauseTests() {
  const E = TQ.engine;
  const s = E.createSession({ difficulty: 1, mode: 'pause-test' });
  s.start();
  await sleep(10);
  const before = s.elapsed();
  ok(before > 0, '启动后 elapsed > 0');

  eq(s.pause(), true, 'pause() 返回 true');
  eq(s.pause(), false, '重复 pause() 返回 false');
  const frozen = s.elapsed();
  await sleep(40);
  eq(s.elapsed(), frozen, '暂停期间 elapsed 冻结');
  s.record(true);
  eq(s.state.correct, 0, '暂停期间 record 被忽略');

  eq(s.resume(), true, 'resume() 返回 true');
  eq(s.resume(), false, '重复 resume() 返回 false');
  await sleep(10);
  const after = s.elapsed();
  ok(after < before + 40, '暂停的 40ms 不计入 elapsed（after=' + after + 'ms）');
  ok(after >= before, 'elapsed 单调不回退');

  s.record(true);
  eq(s.state.correct, 1, '恢复后 record 正常工作');
  ok(s.finish(true) !== null, '暂停恢复后可正常 finish');
}

/* ============ 游戏选项（options.js · FIX-026） ============ */
(function () {
  const O = TQ.options;

  eq(O.PACES.length, 3, '节奏 3 档（慢/标准/快）');
  eq(O.LENGTHS.length, 4, '每局时长 4 档（短/标准/长/超长）');

  const p0 = O.pace('nope');
  eq(p0.id, 'normal', '未知节奏回落到 normal');
  const l0 = O.length('nope');
  eq(l0.id, 'normal', '未知每局时长回落到 normal');

  const opt = O.fromSave({ settings: { pace: 'slow', length: 'long' } });
  eq(opt.pace.speed, 0.7, '慢节奏速度 0.7×');
  eq(opt.pace.interval, 1.4, '慢节奏生成间隔 1.4×');
  eq(opt.length.scale, 2, '长时长目标量 2×');

  const def = O.fromSave({});
  eq(def.pace.id, 'normal', '缺 settings 时节奏取默认');
  eq(def.length.id, 'normal', '缺 settings 时时长取默认');

  const base = { interval: 1300, speed: 34, target: 20 };
  const slowLong = O.applyToConfig(base, { settings: { pace: 'slow', length: 'long' } });
  eq(slowLong.target, 40, '长时长：target 20 → 40');
  eq(slowLong.speed, 34 * 0.7, '慢节奏：speed ×0.7');
  eq(slowLong.interval, 1820, '慢节奏：interval 1300 → 1820（取整）');
  eq(base.target, 20, 'applyToConfig 不修改原始 CFG 常量');

  const fastShort = O.applyToConfig(base, { settings: { pace: 'fast', length: 'short' } });
  eq(fastShort.target, 10, '短时长：target 20 → 10');
  eq(fastShort.interval, 1040, '快节奏：interval 1300 → 1040');

  const race = O.applyToConfig({ count: 20 }, { settings: { length: 'long' } });
  eq(race.count, 40, 'race 的 count 同样按时长缩放');
  eq(race.speed, undefined, 'race 配置无 speed 时不凭空添加');

  const tiny = O.applyToConfig({ target: 1 }, { settings: { length: 'short' } });
  eq(tiny.target, 1, '目标量至少为 1（1 × 0.5 取整不会变成 0）');

  const stored = TQ.storage.load();
  eq(stored.settings.pace, 'normal', '默认存档含 settings.pace');
  eq(stored.settings.length, 'normal', '默认存档含 settings.length');
})();

/* ============ 结果汇总 ============ */
function summarize() {
  console.log('\n========================================');
  console.log('  键指如飞 TypeQuest — 单元测试');
  console.log('========================================');
  console.log('  PASS: ' + pass);
  console.log('  FAIL: ' + fail);
  console.log('========================================');
  if (fail > 0) {
    console.log('\n失败用例：');
    fails.forEach(function (f) { console.log('  ✗ ' + f); });
    process.exit(1);
  } else {
    console.log('\n全部通过 ✓');
    process.exit(0);
  }
}
