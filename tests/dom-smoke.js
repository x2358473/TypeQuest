#!/usr/bin/env node
/**
 * 键指如飞 TypeQuest — DOM 集成冒烟测试（FIX-018）
 *
 * 为什么需要它：
 *   tests/run.js 只覆盖纯逻辑层（词库/计分/存档/成就），完全看不到 DOM。
 *   历史上「键帽高亮全局单例」这种核心功能整块失效的缺陷，正是因为没有一行
 *   DOM 断言才被漏过（详见 FIXLOG.md FIX-001）。本文件补上这一层。
 *
 * 设计约束（延续项目价值观）：
 *   - **零第三方依赖**：不装 Playwright/Puppeteer。用 Node 18+ 内置的 `WebSocket`
 *     直接讲 Chrome DevTools Protocol，自己起一个 headless Chrome。
 *   - **不联网、不打包**：直接打开 `file://` 下的 index.html，与用户双击运行一致。
 *   - **找不到浏览器就跳过**（退出码 0），不阻塞 CI 与其他平台。
 *
 * 用法：
 *   node tests/dom-smoke.js            # 自动探测 Chrome / Edge / Chromium
 *   CHROME_PATH=/path/to/chrome node tests/dom-smoke.js
 *
 * 覆盖的回归点（与 FIXLOG 对应）：
 *   FIX-001 五场景键帽高亮各自落在自己的键盘
 *   FIX-002 键盘容器保留原有布局类
 *   FIX-003 四模式集齐当局即解锁「全能冠军」
 *   FIX-004 教练开关落盘且跨场景隔离
 *   FIX-007 切后台冻结、回前台续跑
 *   FIX-008 绕过 leave() 切场不再被遗留定时器抢占
 *   FIX-015 家长面板两步确认重置进度、保留偏好
 *   FIX-020 暂停期间 WPM 分母不计时（间接：冻结期间无位移）
 */
'use strict';

const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = 'file://' + path.join(ROOT, 'index.html').split(path.sep).join('/');
const LOAD_TIMEOUT_MS = 20000;

/* ============ 断言框架（与 tests/run.js 同风格） ============ */
let pass = 0;
let fail = 0;
const fails = [];

function ok(cond, msg) {
  if (cond) {
    pass++;
    console.log('  ✓ ' + msg);
  } else {
    fail++;
    fails.push(msg);
    console.log('  ✗ ' + msg);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ============ 浏览器探测 ============ */
function which(bin) {
  try {
    return execSync('command -v ' + bin, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
  } catch (e) {
    return null;
  }
}

function findBrowser() {
  const list = [];
  if (process.env.CHROME_PATH) list.push(process.env.CHROME_PATH);

  if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    list.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    list.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else if (process.platform === 'win32') {
    ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].forEach(function (env) {
      const base = process.env[env];
      if (!base) return;
      list.push(path.join(base, 'Google/Chrome/Application/chrome.exe'));
      list.push(path.join(base, 'Microsoft/Edge/Application/msedge.exe'));
    });
  } else {
    ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].forEach(function (bin) {
      const p = which(bin);
      if (p) list.push(p);
    });
  }

  for (const p of list) {
    try { if (p && fs.existsSync(p)) return p; } catch (e) { /* ignore */ }
  }
  return null;
}

/* ============ 启动 headless 浏览器并取 CDP 地址 ============ */
function launchBrowser(bin) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tq-smoke-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank'
  ];
  // CI（容器内以 root 运行）必须关沙箱，否则 Chrome 起不来
  if (process.getuid && process.getuid() === 0) args.unshift('--no-sandbox', '--disable-dev-shm-usage');

  const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });

  return new Promise(function (resolve, reject) {
    let buf = '';
    const timer = setTimeout(function () {
      child.kill('SIGKILL');
      reject(new Error('等待浏览器 DevTools 端口超时'));
    }, 15000);

    child.stderr.on('data', function (chunk) {
      buf += chunk.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ child: child, wsUrl: m[1], profile: profile });
      }
    });

    child.on('error', function (e) {
      clearTimeout(timer);
      reject(e);
    });
    child.on('exit', function (code) {
      clearTimeout(timer);
      reject(new Error('浏览器进程提前退出，code=' + code));
    });
  });
}

/* ============ 极简 CDP 客户端 ============ */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    const self = this;
    ws.addEventListener('message', function (ev) { self._onMessage(ev.data); });
  }

  static connect(url) {
    return new Promise(function (resolve, reject) {
      const ws = new WebSocket(url);
      ws.addEventListener('open', function () { resolve(new CDP(ws)); });
      ws.addEventListener('error', function () { reject(new Error('CDP WebSocket 连接失败')); });
    });
  }

  _onMessage(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (msg.id && this.pending.has(msg.id)) {
      const p = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    }
  }

  send(method, params, sessionId) {
    const id = this.nextId++;
    const payload = { id: id, method: method, params: params || {} };
    if (sessionId) payload.sessionId = sessionId;
    const self = this;
    return new Promise(function (resolve, reject) {
      self.pending.set(id, { resolve: resolve, reject: reject });
      self.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    try { this.ws.close(); } catch (e) { /* ignore */ }
  }
}

/* ============ 错误收集注入脚本 ============ */
const ERROR_HOOK = `
window.__errs = [];
window.addEventListener('error', function (e) {
  window.__errs.push('error: ' + (e.message || e.type));
}, true);
window.addEventListener('unhandledrejection', function (e) {
  window.__errs.push('rejection: ' + e.reason);
});
(function () {
  var ce = console.error;
  console.error = function () {
    window.__errs.push('console.error: ' + Array.prototype.join.call(arguments, ' '));
    return ce.apply(console, arguments);
  };
})();
`;

/* ============ 主流程 ============ */
async function main() {
  const bin = findBrowser();
  if (!bin) {
    console.log('未找到 Chrome / Edge / Chromium，跳过 DOM 冒烟测试（设 CHROME_PATH 可指定路径）');
    process.exit(0);
  }
  console.log('浏览器：' + bin);

  const launched = await launchBrowser(bin);
  const child = launched.child;
  const profile = launched.profile;

  let cdp = null;
  const cleanup = function () {
    try { if (cdp) cdp.close(); } catch (e) { /* ignore */ }
    try { child.kill('SIGKILL'); } catch (e) { /* ignore */ }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  };

  try {
    cdp = await CDP.connect(launched.wsUrl);

    const targets = await cdp.send('Target.getTargets');
    const pageTarget = (targets.targetInfos || []).find(function (t) { return t.type === 'page'; });
    if (!pageTarget) throw new Error('找不到可用页面 target');

    const attached = await cdp.send('Target.attachToTarget', { targetId: pageTarget.targetId, flatten: true });
    const sessionId = attached.sessionId;

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ERROR_HOOK }, sessionId);
    await cdp.send('Page.navigate', { url: PAGE_URL }, sessionId);

    /* ---------- 小工具 ---------- */
    async function evaluate(expression) {
      const r = await cdp.send('Runtime.evaluate', {
        expression: expression,
        returnByValue: true,
        awaitPromise: true
      }, sessionId);
      if (r.exceptionDetails) {
        const desc = r.exceptionDetails.exception && r.exceptionDetails.exception.description;
        throw new Error('页面内异常：' + (desc || r.exceptionDetails.text));
      }
      return r.result.value;
    }

    async function waitReady() {
      const deadline = Date.now() + LOAD_TIMEOUT_MS;
      while (Date.now() < deadline) {
        const st = await evaluate('document.readyState + "|" + (typeof window.TQ)');
        if (st === 'complete|object') return;
        await sleep(120);
      }
      throw new Error('页面加载超时（' + LOAD_TIMEOUT_MS + 'ms）');
    }

    const key = function (k) {
      return evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: ' + JSON.stringify(k) + ', bubbles: true })), 1');
    };
    const click = function (sel) {
      return evaluate('(function () { var el = document.querySelector(' + JSON.stringify(sel) + '); if (!el) return false; el.click(); return true; })()');
    };

    await waitReady();
    await evaluate('localStorage.clear(); 1');
    await cdp.send('Page.navigate', { url: PAGE_URL }, sessionId);
    await waitReady();

    console.log('\n[1] 启动与主菜单结构');
    const boot = await evaluate([
      '(function () {',
      '  var kb = document.getElementById("balloon-kb");',
      '  return {',
      '    cards: document.querySelectorAll(".mode-card").length,',
      '    diff: document.querySelectorAll(".difficulty-btn").length,',
      '    ach: document.querySelectorAll("#menu-ach-wall .ach-badge").length,',
      '    scene: document.querySelector(".scene.is-active").id,',
      '    kbClass: kb ? kb.className : ""',
      '  };',
      '})()'
    ].join('\n'));
    ok(boot.cards === 4, '主菜单渲染 4 张模式卡片（实际 ' + boot.cards + '）');
    ok(boot.diff === 5, '难度按钮 5 个（实际 ' + boot.diff + '）');
    ok(boot.ach === 4, '成就墙 4 枚徽章（实际 ' + boot.ach + '）');
    ok(boot.scene === 'scene-menu', '默认停在主菜单');
    ok(/balloon-kb/.test(boot.kbClass) && /tq-keyboard/.test(boot.kbClass),
      '键盘容器保留布局类（FIX-002）：' + boot.kbClass);

    console.log('\n[2] 五个场景的键帽高亮归属（FIX-001）');
    const scenes = [
      { id: 'practice', open: '#btn-practice', kb: 'practice-kb' },
      { id: 'balloon', open: '.mode-card[data-mode="balloon"]', kb: 'balloon-kb' },
      { id: 'monster', open: '.mode-card[data-mode="monster"]', kb: 'monster-kb' },
      { id: 'pet', open: '.mode-card[data-mode="pet"]', kb: 'pet-kb' },
      { id: 'race', open: '.mode-card[data-mode="race"]', kb: 'race-kb' }
    ];

    for (const s of scenes) {
      await key('Escape');
      await sleep(200);
      ok(await click(s.open), '进入 ' + s.id);
      await sleep(300);
      await key('Enter');                       // 开场浮层：任意键开始
      await sleep(1400);

      const r = await evaluate([
        '(function () {',
        '  var holder = document.getElementById(' + JSON.stringify(s.kb) + ');',
        '  var t = holder ? holder.querySelector(".kb-target") : null;',
        '  var hint = document.getElementById(' + JSON.stringify(s.id + '-hint') + ');',
        '  return {',
        '    scene: document.querySelector(".scene.is-active").id,',
        '    inOwn: !!t,',
        '    key: t ? t.dataset.key : null,',
        '    total: document.querySelectorAll(".kb-target").length,',
        '    hint: hint ? hint.textContent : ""',
        '  };',
        '})()'
      ].join('\n'));

      ok(r.scene === 'scene-' + s.id, s.id + '：场景激活正确');
      ok(r.inOwn, s.id + '：高亮落在自己的键盘（key=' + r.key + '）');
      ok(r.total === 1, s.id + '：全文档仅 1 个高亮（实际 ' + r.total + '）');
      ok(r.hint.indexOf('下一个键') === 0, s.id + '：指法提示文案正常');
    }

    console.log('\n[3] 教练开关：落盘 + 跨场景隔离（FIX-004）');
    await key('Escape');
    await sleep(200);
    await click('.mode-card[data-mode="balloon"]');
    await sleep(300);
    await click('#bl-toggle-coach');
    await sleep(200);
    const coach = await evaluate([
      '(function () {',
      '  return {',
      '    balloon: document.getElementById("balloon-kb").classList.contains("kb-exam-mode"),',
      '    race: document.getElementById("race-kb").classList.contains("kb-exam-mode"),',
      '    saved: window.TQ.storage.load().settings.coachOn',
      '  };',
      '})()'
    ].join('\n'));
    ok(coach.balloon === true, '关掉后本场景键盘进入考试模式');
    ok(coach.race === false, '其他场景键盘不受影响（无跨场景污染）');
    ok(coach.saved === false, '开关写回存档（settings.coachOn=false）');
    await click('#bl-toggle-coach');            // 还原
    await sleep(150);

    console.log('\n[4] 切后台冻结 / 回前台续跑（FIX-007 / FIX-020）');
    await key('Enter');
    await sleep(1600);
    const sampleBalloons = '(function () { return Array.from(document.querySelectorAll("#balloon-field .balloon")).map(function (b) { return b.style.transform; }).join("|"); })()';
    // 采样与"切后台"放在同一个 evaluate 里同步完成：两次 CDP 往返之间会插入真实帧，
    // 位置先变、再暂停 → 快照必然对不上（FIX-027 修掉的竞态）
    const before = await evaluate('(function () { var s = ' + sampleBalloons + '; window.TQ.app.notifyVisibility(true); return s; })()');
    ok(before.length > 0, '气球已生成，可用于冻结对比');

    await sleep(1600);
    const frozen = await evaluate(sampleBalloons);
    ok(frozen === before, '隐藏期间气球完全不移动、无新增');

    await evaluate('window.TQ.app.notifyVisibility(false); 1');
    await sleep(900);
    const resumed = await evaluate(sampleBalloons);
    ok(resumed !== frozen, '回到前台后继续运动');

    console.log('\n[5] 绕过 leave() 切场，旧模式不得抢占画面（FIX-008）');
    await key('Escape');
    await sleep(250);
    await click('.mode-card[data-mode="monster"]');
    await sleep(300);
    await key('Enter');
    await sleep(1500);
    await evaluate('window.TQ.app.showScene("menu"); 1');
    await sleep(2600);
    const hijack = await evaluate([
      '(function () {',
      '  return {',
      '    scene: document.querySelector(".scene.is-active").id,',
      '    current: window.TQ.app.currentScene(),',
      '    monsters: document.querySelectorAll("#monster-field .monster").length,',
      '    hearts: document.querySelectorAll("#mo-lives .heart:not(.lost)").length,',
      '    result: !!document.querySelector("#result-stage .result-card")',
      '  };',
      '})()'
    ].join('\n'));
    ok(hijack.scene === 'scene-menu' && hijack.current === 'menu', '仍停在菜单，未被切回');
    ok(hijack.monsters === 0, '旧场景实体已清理');
    ok(hijack.hearts === 5, '生命未被后台继续扣除');
    ok(hijack.result === false, '没有迟到的结算页盖上来');

    console.log('\n[6] 成就「全能冠军」当局解锁（FIX-003）');
    await evaluate([
      '(function () {',
      '  var S = window.TQ.storage;',
      '  ["balloon", "monster", "pet"].forEach(function (m) {',
      '    S.recordResult(m, 1, 3, 20, 0.96, { totalKeys: 40, elapsedMs: 30000 });',
      '  });',
      '  var s = S.load(); s.achievements = []; S.save(s);',
      '  return 1;',
      '})()'
    ].join('\n'));
    await evaluate([
      'window.TQ.result.show({',
      '  mode: "race", difficulty: 1, completed: true, wpm: 20, accuracy: 0.96,',
      '  score: 120, totalKeys: 40, maxCombo: 30, elapsedMs: 30000, stars: 3',
      '}, {}); 1'
    ].join('\n'));
    await sleep(400);
    const ach = await evaluate([
      '(function () {',
      '  var b = document.querySelector(".ach-unlocked-banner");',
      '  return {',
      '    hasAll: !!b && b.textContent.indexOf("全能冠军") !== -1,',
      '    saved: window.TQ.storage.load().achievements',
      '  };',
      '})()'
    ].join('\n'));
    ok(ach.hasAll, '结算横幅当场出现「全能冠军」');
    ok(Array.isArray(ach.saved) && ach.saved.indexOf('allModes') !== -1, '成就已落盘');

    console.log('\n[7] 家长面板：两步确认重置进度（FIX-015）');
    await evaluate('localStorage.clear(); 1');
    await cdp.send('Page.navigate', { url: PAGE_URL }, sessionId);
    await waitReady();
    await evaluate([
      '(function () {',
      '  var S = window.TQ.storage;',
      '  S.recordResult("balloon", 1, 3, 22, 0.97, { totalKeys: 60, elapsedMs: 40000 });',
      '  var s = S.load(); s.settings.soundOn = false; S.save(s);',
      '  window.TQ.parent.enter();',
      '  return 1;',
      '})()'
    ].join('\n'));
    await sleep(300);
    await click('#btn-reset-progress');
    await sleep(200);
    const armed = await evaluate([
      '(function () {',
      '  return {',
      '    hint: document.getElementById("reset-progress-hint").textContent,',
      '    stars: window.TQ.storage.load().modes.balloon.stars[0]',
      '  };',
      '})()'
    ].join('\n'));
    ok(armed.stars === 3, '第一次点击只提示、不清数据');
    ok(armed.hint.indexOf('再点一次') !== -1, '提示文案要求二次确认');

    await click('#btn-reset-progress');
    await sleep(300);
    const reset = await evaluate([
      '(function () {',
      '  var s = window.TQ.storage.load();',
      '  return {',
      '    stars: s.modes.balloon.stars[0],',
      '    ach: s.achievements.length,',
      '    sessions: s.stats.playSessions,',
      '    history: s.stats.wpmHistory.length,',
      '    sound: s.settings.soundOn,',
      '    menuTotal: (document.querySelector(\'.mode-card[data-mode="balloon"] .mode-total\') || {}).textContent || ""',
      '  };',
      '})()'
    ].join('\n'));
    ok(reset.stars === 0 && reset.ach === 0 && reset.sessions === 0 && reset.history === 0,
      '二次确认后星级/成就/统计/历史全部清零');
    ok(reset.sound === false, '重置保留用户偏好（音效开关）');
    ok(/共得 0 \/ 15/.test(reset.menuTotal), '主菜单进度同步刷新');

    console.log('\n[8] 运行期错误收集');
    const errs = await evaluate('window.__errs || []');
    ok(Array.isArray(errs) && errs.length === 0,
      '整轮操作零 JS 报错' + (errs.length ? '：' + JSON.stringify(errs) : ''));

    console.log('\n[9] prefers-reduced-motion 生效（FIX-017）');
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
    }, sessionId);
    await cdp.send('Page.navigate', { url: PAGE_URL }, sessionId);
    await waitReady();
    const rm = await evaluate([
      '(function () {',
      '  var s = getComputedStyle(document.querySelector(".mode-card"));',
      '  return {',
      '    matches: matchMedia("(prefers-reduced-motion: reduce)").matches,',
      '    transition: parseFloat(s.transitionDuration) || 0',
      '  };',
      '})()'
    ].join('\n'));
    ok(rm.matches === true, '系统偏好已被识别（matchMedia = true）');
    ok(rm.transition <= 0.01, '过渡时长被压到近 0（实际 ' + rm.transition + 's，默认 0.2s）');
    await cdp.send('Emulation.setEmulatedMedia', { features: [] }, sessionId);

    console.log('\n[10] 窗口缩放后实体仍在可视区（FIX-014）');
    await click('.mode-card[data-mode="balloon"]');
    await sleep(300);
    await key('Enter');
    await sleep(1900);
    await cdp.send('Emulation.setDeviceMetricsOverride',
      { width: 900, height: 700, deviceScaleFactor: 1, mobile: false }, sessionId);
    await sleep(600);
    const fit = await evaluate([
      '(function () {',
      '  var f = document.getElementById("balloon-field");',
      '  var fr = f.getBoundingClientRect();',
      '  var bs = Array.prototype.slice.call(f.querySelectorAll(".balloon"));',
      '  var out = bs.filter(function (b) {',
      '    var r = b.getBoundingClientRect();',
      '    return r.left < fr.left - 1 || r.right > fr.right + 1;',
      '  }).length;',
      '  return { fw: Math.round(fr.width), count: bs.length, outOfView: out };',
      '})()'
    ].join('\n'));
    ok(fit.count > 0, '缩放后场上仍有气球（' + fit.count + ' 只）');
    ok(fit.outOfView === 0, '全部气球仍在场地宽度内（场地 ' + fit.fw + 'px）');
    await cdp.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    await key('Escape');

    console.log('\n[11] 锁定式输入模型：换目标保留已打进度（FIX-012）');
    // 用 L3（整词）才有"打一半"的机会：气球 token 至少 3 个字符
    await evaluate('(function () { var d = window.TQ.storage.load(); d.difficulty = 3; window.TQ.storage.save(d); return 1; })()');
    await click('.mode-card[data-mode="balloon"]');
    await sleep(300);
    await key('Enter');
    // 整个场景在同一个 evaluate 里同步派发三次按键：
    // 帧间没有 rAF，气球位置与顺序不会在读取与按键之间变化 —— 消除偶发竞态（FIX-027）
    const SCENARIO = [
      '(function () {',
      '  function read() {',
      '    return Array.prototype.map.call(document.querySelectorAll("#balloon-field .balloon"), function (b) {',
      '      var spans = b.querySelectorAll(".bt-ch");',
      '      var token = Array.prototype.map.call(spans, function (s) {',
      '        return s.textContent === "\\u2423" ? " " : s.textContent;',
      '      }).join("");',
      '      return { token: token, done: b.querySelectorAll(".bt-ch.done").length,',
      '               cur: b.querySelectorAll(".bt-ch.cur").length,',
      '               y: parseFloat((b.style.transform.match(/,(-?[\\d.]+)px/) || [0, 0])[1]) || 0 };',
      '    });',
      '  }',
      '  function press(c) { document.dispatchEvent(new KeyboardEvent("keydown", { key: c, bubbles: true })); }',
      '  var list = read();',
      '  if (list.length < 2) return { needWait: true };',
      '  var sorted = list.slice().sort(function (a, b) { return b.y - a.y; });',
      '  var A = sorted[0];',
      '  if (!A || A.token.length < 3) return { needWait: true };',
      '  var B = sorted.slice(1).filter(function (x) {',
      '    return x.token[0] !== A.token[0] && x.token[0] !== A.token[1];',
      '  })[0];',
      '  if (!B) return { needWait: true };',
      '  press(A.token[0]); var s1 = read();',
      '  press(B.token[0]); var s2 = read();',
      '  press(A.token[1]); var s3 = read();',
      '  return { needWait: false, A: { token: A.token }, B: { token: B.token }, s1: s1, s2: s2, s3: s3 };',
      '})()'
    ].join('\n');

    let res = { needWait: true };
    for (let i = 0; i < 80 && res.needWait; i++) {
      await sleep(200);
      res = await evaluate(SCENARIO);
    }

    if (res.needWait) {
      ok(false, 'L3 未能凑出可验证的两只气球');
    } else {
      const A = res.A, B = res.B;
      const sa = res.s1.find(function (x) { return x.token === A.token && x.done > 0; });
      ok(sa && sa.done === 1 && sa.cur === 1,
        '首键锁定 A（' + A.token + '）并记下 1 个已完成字符');

      const sb = res.s2.find(function (x) { return x.token === B.token && x.done > 0; });
      const sa2 = res.s2.find(function (x) { return x.token === A.token && x.done === 1; });
      ok(sb && sb.cur === 1, '按键切换到 B（' + B.token + '）并推进 1 个字符');
      ok(!!sa2, 'A 的已打进度被保留（done 仍为 1，不再清零）');
      ok(!(sa2 && sa2.cur === 1), 'A 已不是当前锁定目标（cur 高亮转给 B）');

      const sa3 = res.s3.find(function (x) { return x.token === A.token && x.done > 1; });
      ok(!!sa3 && sa3.done === 2, '按 A 的待打字符即可接回半成品（done 1 → 2）');
      ok((await evaluate('document.getElementById("bl-progress").textContent')) === '0/15',
        '换目标不虚增击破进度（仍为 0/15）');
      await key('Escape');
    }

    console.log('\n[12] 游戏设置：难度 / 节奏 / 每局时长可设置并生效（FIX-026）');
    const setRows = await evaluate([
      '(function () {',
      '  function labels(sel) {',
      '    return Array.prototype.map.call(document.querySelectorAll(sel), function (b) { return b.textContent.trim(); });',
      '  }',
      '  return {',
      '    diffs: labels("#difficulty-options .difficulty-btn").length,',
      '    paces: labels("#pace-options .option-btn").join("/"),',
      '    lengths: labels("#length-options .option-btn").join("/"),',
      '    panel: !!document.getElementById("settings-panel")',
      '  };',
      '})()'
    ].join('\n'));
    ok(setRows.diffs === 5, '难度仍为 5 档（L1–L5）');
    ok(setRows.paces === '慢/标准/快', '节奏 3 档按钮已渲染（' + setRows.paces + '）');
    ok(setRows.lengths === '短/标准/长/超长', '每局时长 4 档按钮已渲染（' + setRows.lengths + '）');
    ok(setRows.panel === true, '设置面板存在，置于主菜单中');

    // 点「慢」节奏与「长」时长，断言写盘
    await evaluate([
      '(function () {',
      '  Array.prototype.forEach.call(document.querySelectorAll("#pace-options .option-btn"), function (b) {',
      '    if (b.textContent.trim() === "慢") b.click();',
      '  });',
      '  Array.prototype.forEach.call(document.querySelectorAll("#length-options .option-btn"), function (b) {',
      '    if (b.textContent.trim() === "长") b.click();',
      '  });',
      '  return 1;',
      '})()'
    ].join('\n'));
    const savedOpt = await evaluate([
      '(function () {',
      '  var s = window.TQ.storage.load().settings;',
      '  function active(sel) {',
      '    var el = document.querySelector(sel + " .is-active");',
      '    return el ? el.textContent.trim() : null;',
      '  }',
      '  return { pace: s.pace, length: s.length, paceActive: active("#pace-options"), lengthActive: active("#length-options") };',
      '})()'
    ].join('\n'));
    ok(savedOpt.pace === 'slow' && savedOpt.paceActive === '慢', '节奏选择「慢」已落盘并高亮');
    ok(savedOpt.length === 'long' && savedOpt.lengthActive === '长', '每局时长选择「长」已落盘并高亮');

    // 用 L1 打气球验证效果：target 20 × 2 = 40，节流后速度 34 × 0.7
    await evaluate('(function () { var d = window.TQ.storage.load(); d.difficulty = 1; window.TQ.storage.save(d); return 1; })()');
    await click('.mode-card[data-mode="balloon"]');
    await sleep(200);
    const readyTarget = await evaluate('document.getElementById("ready-target").textContent');
    ok(readyTarget === '40', '长时长下 L1 目标量 20 → 40（实际 ' + readyTarget + '）');
    await key('Enter');
    await sleep(1600);
    const prog = await evaluate('document.getElementById("bl-progress").textContent');
    ok(/\/40$/.test(prog), '进行中进度显示 /40（实际 ' + prog + '）');
    await key('Escape');

    // 还原为默认设置并清档
    await evaluate([
      '(function () {',
      '  Array.prototype.forEach.call(document.querySelectorAll("#pace-options .option-btn"), function (b) {',
      '    if (b.textContent.trim() === "标准") b.click();',
      '  });',
      '  Array.prototype.forEach.call(document.querySelectorAll("#length-options .option-btn"), function (b) {',
      '    if (b.textContent.trim() === "标准") b.click();',
      '  });',
      '  return 1;',
      '})()'
    ].join('\n'));
    const restored = await evaluate('window.TQ.storage.load().settings.length');
    ok(restored === 'normal', '切回「标准」后落盘恢复默认');

    await evaluate('localStorage.clear(); 1');
  } finally {
    cleanup();
  }

  /* ---------- 汇总 ---------- */
  console.log('\n========================================');
  console.log('  键指如飞 TypeQuest — DOM 冒烟测试');
  console.log('========================================');
  console.log('  PASS: ' + pass);
  console.log('  FAIL: ' + fail);
  console.log('========================================');
  if (fail > 0) {
    console.log('\n失败用例：');
    fails.forEach(function (f) { console.log('  ✗ ' + f); });
    process.exit(1);
  }
  console.log('\n全部通过 ✓');
  process.exit(0);
}

main().catch(function (e) {
  console.error('\n[DOM 冒烟测试异常] ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
