# 变更台账 — FIXLOG

> 本文件是 **TypeQuest 的唯一变更台账**。从 2026-12-13 的代码审查开始，**任何对仓库的修改都必须在这里登记一条**，做到「谁改了什么、为什么改、怎么验证、怎么回滚」可查。
>
> - 维护位置：项目根目录 `FIXLOG.md`（与 `README.md` 同级）
> - 与 `docs/iterations/` 的分工：`docs/iterations/` 记**产品迭代**（面向需求演进，8 轮已完成）；本文件记**审查后修复**（面向缺陷与工程债，按批次推进）
> - 严重级别沿用审查报告：`P0`（核心功能静默失效）/ `P1`（功能或数据不正确）/ `P2`（体验、一致性、可维护性）

---

## 0. 维护规则（改代码前先读）

1. **先登记后动手**：先在 §1 占一条 ID / 把状态改成 `进行中`，再改代码。
2. **一条变更 = 一组内聚改动**：跨文件的同一根因算一条（例如「键盘工厂化」含 6 个文件），互不相关的修复必须拆条。
3. **必填四要素**：`根因` / `改动` / `验证` / `回滚`。验证必须是**可复现的命令或断言**，不接受「看起来好了」。
4. **验证过关才置 `已完成`**：置完成时同步更新总表的「状态 / 验证」两列，并在 §4 追加验证记录。
5. **不写推测**：没实测到的结论标 `待验证`，不许写成事实；只能部分验证的，写清验证到哪一步。
6. **回滚以文件为单位**：优先写清「改回哪个文件的哪段」，其次写 git 反补丁；本项目不使用强制推送，历史提交即回滚依据。
7. **改完前端资源要 bump 版本号**：`index.html` 里 css/js 的 `?v=N` 是唯一的缓存刷新手段，见 FIX-019。

### 状态图例

| 状态 | 含义 |
|------|------|
| `待修` | 已确认缺陷，尚未排期 |
| `进行中` | 正在改，代码可能处于中间态，**不可发布** |
| `已完成` | 改动落地且验证通过（有验证记录编号） |
| `已规避` | 不改代码，用文档/流程绕开（需写明代价） |
| `不修` | 明确接受该风险（需写明理由） |

---

## 1. 变更总表

| ID | 级别 | 标题 | 涉及文件 | 状态 | 验证 |
|----|------|------|----------|------|------|
| FIX-001 | P0 | 虚拟键盘全局单例，4/5 场景键帽高亮与考试模式失效 | `js/keyboard.js`、`js/practice.js`、`js/modes/*.js` | 已完成 | V-1 |
| FIX-002 | P1 | `render()` 覆盖容器 class，键盘布局类被抹掉 | `js/keyboard.js` | 已完成 | V-1 |
| FIX-003 | P1 | 成就 `allModes` 延迟一局解锁（evaluate 早于 recordResult） | `js/result.js` | 已完成 | V-3 |
| FIX-004 | P1 | 音效开关重启回弹、教练开关从不落盘 | `js/app.js`、`js/practice.js`、`js/modes/*.js` | 已完成 | V-2 |
| FIX-005 | P2 | 中文输入法组合态未拦截，打字「没反应」 | 5 个场景 `onKey` | 已完成 | V-4 |
| FIX-006 | P2 | 词库重复项（pig/run/star/frog/orange） | `js/words.js`、`tests/run.js` | 已完成 | V-5 |
| FIX-007 | P1 | 切后台后实体在入场位堆积，回前台一次掉光生命 | `js/app.js`、`js/engine.js`、`js/practice.js`、`js/modes/*.js` | 已完成 | V-8 |
| FIX-008 | P1 | 场景切换无生命周期钩子，遗留定时器可抢占画面 | `js/app.js` + 各场景 | 已完成 | V-9 |
| FIX-009 | P1 | 模式间 71% 逐行重复，同一缺陷需修 4 次 | `js/modes/*.js`、`js/modes/typing-scene.js`、`index.html` | 已完成 | V-20 |
| FIX-010 | P2 | 气球可完全重叠，字母被遮挡 | `js/modes/balloon.js` | 已完成 | V-10 |
| FIX-011 | P2 | 漏气球/怪撞门只记 1 次错误，准确率虚高 | `js/engine.js`、`js/modes/balloon.js`、`monster.js` | 已完成 | V-11 |
| FIX-012 | P2 | 切换目标时已打进度被清零 | `js/modes/typing-scene.js`、`tests/dom-smoke.js` | 已完成 | V-21 |
| FIX-013 | P2 | 龟兔赛跑兔子配速与难度/文本长度无关 | `js/modes/race.js` | 已完成 | V-12 |
| FIX-014 | P2 | 无窗口 resize 处理，坐标按初始尺寸固化 | `js/modes/balloon.js`、`monster.js` | 已完成 | V-17 |
| FIX-015 | P2 | 家长面板无「重置进度」入口 | `js/parent.js`、`index.html`、`css/parent.css` | 已完成 | V-13 |
| FIX-016 | P2 | 死代码：`#scene-game`、`coming-badge`、`eta` toast | `index.html`、`js/app.js`、`css/scenes.css` | 已完成 | V-16 |
| FIX-017 | P2 | 无 `prefers-reduced-motion` 支持 | `css/base.css` | 已完成 | V-18 |
| FIX-018 | P1 | 测试体系零 DOM/集成覆盖，UI 回归无法拦截 | `tests/dom-smoke.js`、`.github/workflows/test.yml`、`README.md` | 已完成 | V-15 |
| FIX-019 | P2 | 前端资源版本号 bump（缓存刷新） | `index.html` | 已完成 | V-6 / V-14 / V-19 / V-22 |
| FIX-020 | P1 | 引擎会话无暂停计时，切后台会把 WPM 拉低 | `js/engine.js`、`tests/run.js` | 已完成 | V-7 |
| FIX-021 | P2 | 文档与实现漂移（测试数、教练开关位置、单场景取证） | `README.md`、`tests/manual-checklist.md`、`tests/browser-compat.md` | 已完成 | V-14 |
| FIX-022 | P2 | 无部署说明：怎么上线、发布哪些文件、缓存与回滚全凭口口相传 | `docs/deploy.md`、`README.md` | 已完成 | V-23 |
| FIX-023 | P2 | HTTP 部署后控制台一条 `favicon.ico` 404 | `index.html` | 已完成 | V-24 |
| FIX-024 | P2 | 部署文档缺「NAS + 已有 Docker Nginx」这条最常见的自建路径 | `docs/deploy.md` | 已完成 | V-25 |
| FIX-025 | P2 | 改用自有子域名后：家长页链接仍写死旧公网地址；文档缺「根路径」nginx 变体 | `docs/parent-guide.html`、`docs/deploy.md` | 已完成 | V-26 |
| FIX-026 | P1 | 设置入口藏得太深、且没有节奏/每局时长两项可调 | `js/options.js`（新）、`js/app.js`、`js/storage.js`、`js/modes/*.js`、`index.html`、`css/scenes.css` | 已完成 | V-27 |
| FIX-027 | P2 | DOM 冒烟两组断言存在帧间竞态，偶发失败 | `tests/dom-smoke.js` | 已完成 | V-28 |

---

## 2. 基线（修复前状态，2026-12-13 20:20）

审查结论摘要，作为回归对照：

- 单元测试：`node tests/run.js` → `PASS 102 / FAIL 0`
- 浏览器（Chrome 1280×813，`file://`）：四模式可玩、未见控制台报错、无远程网络请求
- **实测缺陷**：打气球进行中 `#balloon-kb .kb-target` 数量为 `0`，而 `.kb-target` 实际落在 `#race-kb`（隐藏场景）——直接证据见 FIX-001
- 成就顺序缺陷实测：前 3 模式打星后，第 4 模式结算的 `evaluate` 返回 `["firstWin","wpm20"]`，缺 `allModes`；再跑一次才返回 `["allModes"]`

---

## 3. 条目详情

> 按 ID 顺序追加。每条固定：状态 / 背景 / 根因 / 改动 / 影响面 / 验证 / 回滚。

### FIX-001（P0）虚拟键盘全局单例，4/5 场景键帽高亮与考试模式失效

- **状态**：已完成（2026-12-13，批次 1）
- **背景**：README 把「实时高亮目标键 + 手指分区提示」列为核心教学能力，需求 §4.2 还要求「可一键关闭（考试模式）」。
- **根因**：`js/keyboard.js` 的 `keyEls` / `container` / `coachVisible` 是模块级闭包状态（旧 L58–60）。五个场景各自在 `init()` 里调用一次 `render(el)`，每次调用都重建 `keyEls` 并指向**新**容器；DOMContentLoaded 监听按加载顺序执行，`js/modes/race.js` 最后加载 → 全局键盘实例最终只绑定 `#race-kb`。`highlight/flash/setCoachVisible` 因此全部作用在隐藏的 race 场景里，且不报错。
- **改动**：
  - `js/keyboard.js`：改为**工厂**。`render(el)` 内部持有 `keyEls` / `coachVisible`，返回绑定该容器的实例 `{ el, highlight, clearHighlight, flash, setCoachVisible, hint, fingerOf }`；模块级只保留纯函数 `hint()` / `fingerOf()` / `FINGER_NAME`。
  - `js/practice.js`、`js/modes/{balloon,monster,pet,race}.js`：各增 `var kb = null;`，`init()` 里 `kb = TQ.keyboard.render(elKb)`，调用点全部改走 `kb.*`。
- **影响面**：5 个场景的键帽高亮、按键反馈、考试模式。
- **验证**：V-1（五场景各自 `.kb-target` 归属断言 + 截图）。
- **回滚**：`js/keyboard.js` 换回旧文件；五处 `kb.*` 改回 `window.TQ.keyboard.*`。

### FIX-002（P1）`render()` 覆盖容器 class，键盘布局类被抹掉

- **状态**：已完成（批次 1）
- **根因**：旧 `js/keyboard.js:69` 用 `el.className = 'tq-keyboard'` 赋值，抹掉容器原有布局类。
- **改动**：`el.classList.add('tq-keyboard')`。
- **影响面**：`max-width:720px; margin:0 auto`（`css/game.css:301`、`css/monster.css:353`）、`flex:0 0 auto`（`css/race.css:240`）、`flex-shrink:0`（`css/scenes.css:452`）恢复生效。
- **验证**：V-1（`#balloon-kb` className = `balloon-kb tq-keyboard`）。
- **回滚**：改回 `el.className = 'tq-keyboard'`。

### FIX-003（P1）成就 `allModes` 延迟一局解锁

- **状态**：已完成（批次 1）
- **根因**：`js/result.js` 先 `achievements.evaluate(result)` 再 `storage.recordResult(...)`；而 `allModes` 读的是落盘星级（`achievements.js:74-78`），`achievements.js:53-55` 的注释明确要求先 recordResult。
- **改动**：`recordResult` 前移到 `evaluate` 之前，并加注释说明顺序。
- **影响面**：四模式集齐的那一局当场解锁「全能冠军」。
- **验证**：V-3。
- **回滚**：两段顺序调回。

### FIX-004（P1）音效开关重启回弹、教练开关从不落盘

- **状态**：已完成（批次 1）
- **根因**：`audio.restore()` 全项目零调用（`enabled` 恒为 `true`）；五个教练 toggle 只调 `setCoachVisible()`，从不写回 `settings.coachOn`。
- **改动**：`app.js` 的 `init()` 首行接 `audio.restore()`；新增 `TQ.app.setSetting(key, value)`；五个场景的 toggle 回调补落盘。
- **验证**：V-2。
- **回滚**：删 `audio.restore()` 与 `setSetting`，去掉五个回调里的 `setSetting` 行。

### FIX-005（P2）中文输入法组合态未拦截

- **状态**：已完成（批次 1）
- **根因**：IME 组合期间 `keydown` 不产生字符（Chrome 另发 `keyCode 229`），原判定直接 return 前的逻辑缺失。
- **改动**：五个 `onKey` 在 Escape 判定后加 `if (e.isComposing || e.keyCode === 229) return;`。
- **验证**：V-4。
- **回滚**：删该行守卫。

### FIX-006（P2）词库重复项

- **状态**：已完成（批次 1）
- **根因**：`SHORT_WORDS` 76 条去重后 72（`pig/run/star/frog` 各 2 次）、`COMMON_WORDS` 含 2 个 `orange`。
- **改动**：重复项换词（`cow/ant/nest/leaf/cherry`），总量不变；`tests/run.js` 加 3 条去重断言。
- **验证**：V-5。
- **回滚**：改回原 5 个词。

### FIX-007（P1）切后台后实体在入场位堆积，回前台一次掉光生命

- **状态**：已完成（2026-12-13，批次 2）
- **背景**：打气球/小怪兽的生成靠 `setInterval`，运动靠 rAF（后台暂停）。
- **根因**：后台期间 `spawn()` 继续跑，把新实体塞在入场位（`y = -h-8` / `x = fw+30`），rAF 冻结所以它们不动；切回来时最多 6 个气球 / 5 只怪兽同时开始运动，几秒内集体触底。
  **叠加缺陷（测试期实测）**：场景不可见时 `elField.clientWidth` 为 `0`，怪兽 `x = 0 + 30 = 30 < HIT_LINE(126)` → 出生即在门口，一帧内判定撞门，几秒清空 5 颗心。
- **改动**：
  - `js/engine.js`：新增会话级 `pause()/resume()/isPaused()`（见 FIX-020），暂停期间 `record()` 也拒绝。
  - `js/app.js`：`showScene` 钩子表增加 `onHide/onShow`，并抽 `notifyVisibility(hidden)` 供 `visibilitychange` 与自动化调用。
  - `js/modes/balloon.js`、`monster.js`、`race.js`、`js/practice.js`：实现 `pause()/resume()` —— 取消 rAF、清定时器、`session.pause()`；恢复时重置 `lastTs`、按原相位续跑（龟兔赛跑用 `rabbitRemainMs` 顺延阶段）。
  - `spawn()` 增加双重守卫：`if (paused) return;` 与 `if (!elField.clientWidth || !elField.clientHeight) return;`。
- **影响面**：切标签 / 最小化 / 被其他窗口遮挡后的行为；不再出现"回来就死了"。
- **验证**：V-8（冻结期间气球位置逐字节相同、无新增；恢复后继续下落），V-13 回归扫描零报错。
- **回滚**：撤掉四个场景的 `pause/resume` 与钩子注册、`spawn` 的两条守卫；`engine.pause/resume` 可保留（无害）。

### FIX-008（P1）场景切换无生命周期钩子，遗留定时器可抢占画面

- **状态**：已完成（批次 2）
- **根因**：`app.showScene()` 只切 class，不通知旧场景。任何不经 `leave()` 的切场都会让旧模式的 rAF/定时器继续跑，迟到的 `endGame()` 会把结算页盖到新场景上。
- **改动**：
  - `js/app.js`：`registerScene(name, el, hooks)` 支持 `{onLeave, onEnter, onHide, onShow}`；`showScene()` 先调旧场景 `onLeave`（异常仅告警不阻断），再切 class，最后调新场景 `onEnter`。
  - 四个模式 + 练习场：拆出 `stop()`（收尾不导航，可重复调用），`leave()` = `stop()` + 刷新菜单 + 切场；注册 `onLeave: stop`。
  - 导出 `TQ.app.notifyVisibility` 与 `TQ.app.currentScene()` 便于验证。
- **影响面**：所有场景切换路径（返回按钮、Esc、结算、重玩、家长面板）。
- **验证**：V-9（绕过 `leave()` 直接切场后，旧模式 4 秒内不再产生结算页、生命不再变化），V-13 回归。
- **回滚**：`registerScene` 第三参数可忽略（向后兼容）；去掉四个场景的 `stop/onLeave` 拆分即回到旧行为。

### FIX-010（P2）气球可完全重叠，字母被遮挡

- **状态**：已完成（批次 2）
- **根因**：`x = 14 + Math.random() * (fw - w - 28)`，同屏 6 只气球时纯随机必然撞车（最初截图里红 `l` 压住蓝 `d`）。
- **改动**：`js/modes/balloon.js` 新增 `LANES = 5` 与 `pickLaneX()`：场地等分 5 条车道，优先挑"顶部 3 个气球高度内没有邻居"的车道；五条全挤住时选**离最近气球最远**的那条（而不是随机兜底）；`x` 再做边界钳制；摆幅 `swayAmp` 从 `5–14` 收小到 `3–8` 减少跨车道压字。
- **影响面**：气球可读性；难度手感基本不变（分布更均匀）。
- **验证**：V-10（同屏 6 只：`x = 43/270/501/724/948/44`，纵向错开，按 `dx < 0.8w && dy < 0.9h` 判定 **0 处遮挡**）。
- **回滚**：删除 `pickLaneX/clampX`，`x` 恢复随机式。

### FIX-011（P2）漏气球/怪撞门只记 1 次错误，准确率虚高

- **状态**：已完成（批次 2）
- **根因**：`escapeBalloon` / `hitHouse` 固定 `session.record(false)` 一次；而该 Token 已打对的字符都计入 correct，导致「整词一个字符没打」与「只差最后一个字符」在准确率上等价。
- **改动**：`js/engine.js` 新增纯函数 `missCount(tokenLength, typed)`（口径：未打出的字符数，至少 1，非法输入兜底 1）；两个模式改为按 `missCount` 循环 `record(false)`；`tests/run.js` 加 6 条断言。
- **影响面**：L1 单字母基本无变化（本来就 1 次）；L3/L4 整词漏打开始真正扣准确率（例：L3 一次整词没打 = 4 次失误，52+4 键 → 92.8%，从 3 星降到 2 星）。这是**有意的口径收紧**，与「稳准胜过贪快」的立意一致。
- **验证**：V-11（`missCount` 六个用例全绿）；端到端准确率对比需一整局（≥15 目标）才能读到结算，归入 FIX-018 的集成测试，此处标注为**部分验证**。
- **回滚**：两个 `recordMisses()` 改回 `session.record(false)` 一行（`engine.missCount` 可保留）。

### FIX-013（P2）龟兔赛跑兔子配速与难度/文本长度无关

- **状态**：已完成（批次 2）
- **根因**：`RABBIT_STEP = 0.5`/tick 固定 → 11.8%/5.6s 周期，约 **47 秒**必然到终点，与难度、文本长度都无关。L1 只要 5 WPM 就能赢；L5 的句长在 30–60 字符间随机，同一配速下难度忽松忽紧。
- **改动**：`js/modes/race.js` 用 `paceStep(total, level)` 反推步长：
  `预算秒数 = (字符数/5) ÷ (WPM_TARGET[level] × 0.42) × 60`，再按冲刺占空比（`2600/(2600+3000) ≈ 46%`）与 tick 频率（110ms）换算出每 tick 步长，钳制在 `0.22–0.8`。
- **影响面**：每个难度的"死亡线"都稳定落在该难度 3 星速度的约 2.4 倍时长上。实测 L1（20 字符）步长 ≈0.42、L5（42 字符）≈0.50。
- **验证**：V-12（L1 与 L5 冲刺 2.6s 后兔子分别 10% / 11%，与预算公式一致；文本长度被纳入计算）。
- **回滚**：把 `rabbitStep` 恢复为常量 `0.5`。

### FIX-015（P2）家长面板无「重置进度」入口

- **状态**：已完成（批次 2）
- **背景**：需求 §10 明确不做多用户，兄弟姐妹共用一个存档；没有重置入口意味着第二个孩子无法从 L1 重新开始。
- **改动**：`index.html` 家长面板新增「🧹 进度管理」区块（说明文案 + 重置按钮 + 提示位）；`js/parent.js` 两步确认（第二次点击需在 3 秒内，超时自动解除）；重置保留 `settings`（音效/教练开关）与当前 `difficulty`；`css/parent.css` 补样式。
- **影响面**：家长面板；重置后立即刷新面板与主菜单进度。
- **验证**：V-13（一次点击只提示、数据不变；二次点击后星级/成就/统计/历史清零，`soundOn:false` 保留，刷新后仍为空）。
- **回滚**：删掉 `index.html` 的 `.parent-danger` 区块与 `parent.js` 的 `resetProgress/disarmReset`，CSS 段可留。

### FIX-019（P2）前端资源版本号 bump（缓存刷新）

- **状态**：已完成（批次 1 `?v=5`、批次 2 `?v=6`、批次 3 `?v=8`、批次 4 `?v=9`）
- **背景**：零构建项目，`index.html` 的 `?v=N` 是唯一缓存失效手段。
- **改动**：批次 1 全部 css/js → `?v=5`；批次 2 → `?v=6`（涉及 `keyboard/app/engine/parent/practice/result/words/modes`）；批次 3 → `?v=8`；批次 4 → `?v=9`（新增 `modes/typing-scene.js` 一并带版本号）。
- **验证**：V-6 / V-14 / V-19 / V-22（每次 bump 后全量回归）。
- **回滚**：改回对应版本号。

### FIX-020（P1）引擎会话无暂停计时，切后台会把 WPM 拉低

- **状态**：已完成（批次 2）
- **根因**：`elapsed()` 直接用 `Date.now() - startTime`；切后台 5 分钟回来，WPM 分母暴涨直接趋零。
- **改动**：`js/engine.js` 增加 `state.pausedAt / state.pausedMs`，`pause()/resume()/isPaused()`；`elapsed()` 扣除累计与当前暂停时长；`record()` 在暂停中拒绝计数；`tests/run.js` 加 11 条断言。
- **影响面**：所有模式的 WPM/准确率口径；不影响结束判定。
- **验证**：V-7（暂停 40ms 期间 `elapsed` 冻结、`record` 被忽略、恢复后继续计时且不回退）。
- **回滚**：删 `pause/resume/isPaused` 与 `elapsed` 的扣除项（回到直接差）。

### FIX-021（P2）文档与实现漂移

- **状态**：已完成（批次 2）
- **根因**：三处文档与代码不符：① `README`/`manual-checklist`/`browser-compat` 都写「PASS 102」；② `manual-checklist` 写「主菜单可一键关闭教练提示」，实际开关在各场景头部，且当时只有 race 生效；③ `browser-compat` 的教练层证据只取龟兔赛跑一个场景，得出"全模式正常"的结论（抽样偏差）。
- **改动**：三份文档同步到 `PASS 122`；更正教练开关位置描述并注明历史记录有误；`browser-compat` 补「复查补记（批次 1–2）」逐场景表格与新增修复项；`README` 增加 FIXLOG 入口。
- **验证**：V-14（文档中的数字与实际 `node tests/run.js` 输出一致）。
- **回滚**：直接改回原文；不影响运行。

### FIX-018（P1）测试体系零 DOM/集成覆盖

- **状态**：已完成（2026-12-13，批次 3）
- **背景**：`tests/run.js` 用 Node `vm` 沙箱只加载纯逻辑层，一行 DOM 断言都没有。FIX-001（核心高亮整块失效）正是因此漏过——迭代 8 的"实测"只看了恰好能工作的 race 场景。
- **改动**：
  - 新增 `tests/dom-smoke.js`：**零第三方依赖**。用 Node 18+ 内置 `WebSocket` 直接讲 Chrome DevTools Protocol，自己 spawn 一个 `--headless=new` 的 Chrome，打开 `file://index.html`，通过 `Runtime.evaluate`、`Page.addScriptToEvaluateOnNewDocument`（注入错误收集器）、`Emulation.*`（媒体特性/视口）做断言。
  - 覆盖 10 组共 52 条断言：启动结构、五场景高亮归属、教练开关隔离与落盘、切后台冻结、绕过 `leave()` 切场不抢占、`allModes` 当局解锁、家长重置两步确认、运行期零报错、`prefers-reduced-motion`、窗口缩放后实体仍在可视区。
  - 自动探测浏览器（`CHROME_PATH` → macOS / Windows / Linux 常见路径 + `command -v`）；找不到就打印"跳过"并以 **0** 退出，不阻塞其他平台。
  - CI 增加一步 `node tests/dom-smoke.js`（`ubuntu-latest` 预装 Chrome）。
- **影响面**：只新增测试与 CI 步骤，不改运行时代码。
- **验证**：V-15（`PASS 52 / FAIL 0`）。
- **回滚**：删除 `tests/dom-smoke.js` 与 CI 中该步骤。

### FIX-016（P2）死代码清理

- **状态**：已完成（批次 3）
- **根因**：迭代 1–6 的过渡产物：`#scene-game` / `#game-stage`（从未被 `showScene`）、`MODES[].available` 恒为 `true`、`coming-badge` 角标与 `eta` toast（永不达分支）。
- **改动**：`index.html` 删 `#scene-game` 区块；`js/app.js` 删 `available` 字段、角标拼接、`eta` 分支与 `registerScene('game', …)`（保留 `TQ.game` 缺失时的兜底 toast）；`css/scenes.css` 删 `.coming-badge`。
- **影响面**：无行为变化（`registerScene` 签名不变）。
- **验证**：V-16（DOM 冒烟全绿；grep 确认零残留引用）。
- **回滚**：从 git 恢复这三处。
- **备注**：`keyboard.js` 的 `SYMBOL_MAP`（`; ' , . /` 的手指映射）**刻意保留**——它是数字/符号行的扩展挂载点且已有注释，不属于死代码。

### FIX-014（P2）无窗口 resize 处理

- **状态**：已完成（批次 3）
- **根因**：气球/怪兽坐标是**绝对像素**，按生成时的 `clientWidth` 计算；窗口变窄后实体落在可视区外（看不见但仍在判定）。
- **改动**：
  - `js/modes/balloon.js`：加 `resize` 监听，120ms 防抖后把每只气球 `x` 重新 `clampX` 回场地内并重绘（纵轴不动——缩小窗口本就该更快落地）。
  - `js/modes/monster.js`：同款，`x` 钳制在 `[HIT_LINE+4, fw-10]`、`y` 钳制在草地之上。
  - 场景不可见（宽/高为 0）时直接跳过。
- **影响面**：拖窗口、切全屏、接外接屏。
- **验证**：V-17（视口切到 900×700 后场上气球全部在场地宽度内，`outOfView = 0`）。
- **回滚**：删掉两个 `onResize` 与监听。

### FIX-017（P2）无 `prefers-reduced-motion` 支持

- **状态**：已完成（批次 3）
- **背景**：动画密度高（彩带、抖动、星星逐颗点亮、走路摆动），前庭敏感的孩子可能不适；系统级"减少动态效果"是标准做法（WCAG 2.3.3）。
- **改动**：`css/base.css` 末尾加 `@media (prefers-reduced-motion: reduce)`：全局把 `animation/transition` 压到 0.001ms、只播一次，`scroll-behavior: auto`，并取消星级点亮的位移。
- **影响面**：只影响装饰动画；**玩法不受影响**——实体移动是 JS + rAF 的 `transform`，不依赖 CSS animation。
- **验证**：V-18（`Emulation.setEmulatedMedia` 后 `matchMedia` 为 true，`.mode-card` 过渡由 0.2s 降到 0.000001s）。
- **回滚**：删该媒体查询块。

### FIX-009（P1）模式间 71% 逐行重复，同一缺陷需修 4 次

- **状态**：已完成（2026-12-13，批次 4）
- **背景**：打气球与小怪兽是同一套玩法的两种皮：实体从天而降/从右冲刺 → 按键锁定 → 连续打完整个 Token → 按错或换目标。两文件各写一份生命周期、定时器、输入判定和 HUD，导致同一个缺陷要修两遍——批次 2 的 FIX-007/011/014 都是逐文件复制粘贴过去的。
- **根因**：没有任何共用层。585 行的 `balloon.js` 与 604 行的 `monster.js` 里 **28 个同名函数有 24 个逐行相同（71%）**，且已经漂移：气球有车道分配、怪兽没有；气球的 resize 只校横轴、怪兽校两轴。FIX-012 正要改这段输入模型，两份改就有第二次漂移风险。
- **改动**：
  - 新增 `js/modes/typing-scene.js`（608 行）：`window.TQ.typingScene.create(spec)` 工厂，收拢「与玩法无关」的全部逻辑——场景生命周期（`init/startMode/startFromOverlay/stop/leave/syncToggles`）、一局生命周期（`newGame/beginPlay/cleanup/pause/resume/endGame`）、定时器（rAF 主循环、生成间隔、HUD 刷新、resize 防抖）、输入判定（`onKey/resolveKey/findTarget/engage/disengage/advance/onError`）、HUD（生命/分数/WPM/连击/进度/目标键高亮与指法提示）、爆裂粒子特效，以及 `TQ.game` 注册表的初始化。
  - `js/modes/balloon.js` 585 → 187 行、`js/modes/monster.js` 604 → 222 行：只剩 `spec` 声明与实体语义（`makeToken/spawnEntity/renderEntity/stepEntity/relocateEntity/onDefeat/damageOf/order`）。两模式之间**同名同体的函数只剩 `pick`（3 行）**。
  - spec 契约、可用钩子与 `ctx` 字段写在文件头部注释的表格里；`spec.dom` 的每个 id 缺失会 `throw`，避免静默拿到 `null`。
  - `index.html`：在 `modes/balloon.js` 之前插入 `modes/typing-scene.js`（普通 `<script>` 顺序加载，无模块系统改动）。
- **影响面**：打气球 / 小怪兽两个模式的全部交互路径；其它模式（宠物/龟兔/练习场）未动。DOM 契约（`#balloon-field .balloon`、`.bt-ch.done/.cur`、`#mo-lives .heart` 等）逐字保持，故 FIX-018 的 52 条断言不需要改一行即全绿。
- **验证**：V-20（重构前后行为等价：`dom-smoke` 52 条原样全绿；另用一次性脚本覆盖击破/逃脱/换目标/Boss 伤害 20 条断言）。
- **回滚**：`git checkout -- js/modes/balloon.js js/modes/monster.js index.html` 并删除 `js/modes/typing-scene.js`（三个文件同属一次改动，不能只回滚其中一个）。

### FIX-012（P2）切换目标时已打进度被清零

- **状态**：已完成（2026-12-13，批次 4，**在 FIX-009 之后**）
- **根因**：`resolveKey()` 在锁定目标后若按下的是另一只气球/怪兽的**首字符**，会 `disengage()` 并把 `typed` 归零——半成品作废，得从头再打。
- **为什么不能只"保留进度"**：旧 `findByFirstChar()` 只认 `token[0]`。保留 `typed=2` 却仍按首字母匹配，那只气球就**再也接不回来**（它的首字母已经被打掉了），于是进度条留着但目标不可达。
- **改动**（全部落在 `typing-scene.js`，两个模式自动同步）：
  - `matchInput(e, ch)` 由 `e.token[0] === ch` 改为 `e.token[e.typed] === ch`——**按待打字符锁定**，半成品的目标只要打出它剩下的字符就能接回来。
  - `disengage()` 不再把 `typed` 归零，只把 `st.engaged` 置空并清掉 `cur` 高亮；`done` 进度原地保留。
  - `updateTargetHint()` 本就按 `token[typed]` 提示（FIX-009 已统一），因此未锁定时提示的也是"最紧迫目标的待打字符"，与新的匹配规则一致。
  - 顺带修正了准确率口径：半成品逃脱时 `recordMisses` 只算**尚未打出**的字符数，不再把已打对的字符一起算作失误。
- **影响面**：两个模式的输入手感都变宽松——同一个 Token 可以中断后继续。已验证换目标**不会**虚增击破进度（`#bl-progress` 保持 `0/15`）。
- **验证**：V-21（`dom-smoke` 新增第 11 组 6 条断言：A 打 1 字符 → 切到 B → A 的 `done` 仍为 1 → 按 A 的待打字符接回并变成 2；另用一次性脚本在净环境复跑 20 条全绿）。
- **回滚**：`matchInput` 改回 `e.token[0] === ch`，并在 `disengage()` 里恢复 `st.engaged.typed = 0` 及其后的 `renderProgress`。

### FIX-022（P2）无部署说明

- **状态**：已完成（2026-12-13，批次 5）
- **背景**：项目的卖点是「整个目录拷走就能玩」，但对外分发与上线**没有任何文档**：发布哪些文件、放子目录会不会挂、缓存怎么刷、怎么回滚，全在作者脑子里。`docs/parent-guide.html` 里已经写死了公网地址（`https://wingwangsz.github.io/TypeQuest/`），说明确实有线上落点，却没有一句话说明该怎么更新它。
- **根因**：`?v=N` 缓存机制只写在 `FIXLOG.md`（面向缺陷审查），使用者与未来的维护者看不到；`README` 只有一句「双击 index.html」。
- **改动**：
  - 新增 `docs/deploy.md`，七节：① 发布哪些文件（约 280 KB，含体积表）② 四种场景（`file://` 双击 / 局域网 `python3 -m http.server` / GitHub Pages 分支发布 / 内网 Nginx 完整配置 / 对象存储要点）③ 缓存策略（`?v=N` 是唯一刷新手段，给出 `perl` 一行替换与"线上只应有一个版本号"的校验法）④ 发布检查清单 ⑤ 一次完整发布的命令序列 ⑥ 回滚（四种粒度）⑦ 已知边界（无后端即无跨设备同步、无 Service Worker、HTTPS 非必需）。
  - `README.md` 的测试段后加一行指向该文档。
  - 关键约束写进文档：**路径必须保持相对**（全站引用形如 `css/base.css`，改成 `/css/...` 会让子目录部署全线 404）。
- **影响面**：只新增文档，不改运行时代码。
- **验证**：V-23（按文档在本地起 `python3 -m http.server` 实测：四类文件 200 且 MIME 正确、页面可玩、存档写入、失败结算与返回菜单均正常）。
- **回滚**：删 `docs/deploy.md` 与 `README.md` 里那一行链接。

### FIX-023（P2）HTTP 部署后控制台一条 `favicon.ico` 404

- **状态**：已完成（批次 5）
- **背景**：V-23 实测时服务器日志里唯一 404 就是 `/favicon.ico`（两次导航两条）。项目没有任何图片文件，也就没有图标。
- **根因**：`index.html` 没有 `<link rel="icon">`，浏览器按惯例回退请求站点根目录的 `/favicon.ico`。
- **改动**：在 `<head>` 加一条**内联 `data:` URI 的 SVG 图标**（深色圆角底 + 红气球 + 蓝键盘底座，与主菜单卡片配色一致）。不新增文件、不产生额外请求，符合「零依赖、整目录拷走」的分发方式。
- **影响面**：只影响标签页图标与 Network 面板；`file://` 下同样生效。
- **验证**：V-24（重启服务器清日志后导航，404 计数 **0**、请求清单无 `favicon.ico`；`document.querySelector('link[rel=icon]')` 存在且为 `data:image/svg+xml`）。
- **回滚**：删掉 `index.html` 里那一行 `link`。

### FIX-024（P2）部署文档缺「NAS + 已有 Docker Nginx」路径

- **状态**：已完成（批次 5）
- **背景**：FIX-022 的部署说明覆盖了 `file://` / 局域网 / GitHub Pages / 内网 Nginx / 对象存储，唯独没写**最常被问的那种自建环境**：NAS 上已经跑着一个 Docker 版 nginx，新站点该放哪、要不要先打包、`docker cp` 行不行。
- **根因**：文档默认读者从零装 nginx。"宿主机绑定挂载目录 vs 容器内文件"「容器重建会丢文件」「NAS 上 uid 101 才读得到」这些只在踩过坑之后才知道；而"要不要打包"这个问题的答案（不需要，因为无构建）恰好藏在 §1 的一行说明里。
- **改动**：`docs/deploy.md` 新增 §2.F（约 130 行）：
  - 开篇直接回答「**不用打包**」，并给出唯一值得打包的情形（烘进镜像以固化版本）；
  - 三条路线对比表（bind mount / `docker cp` / 镜固化），标明各自是否要重启容器、回滚粒度；
  - 分步：`docker inspect` 定位挂载点 → 根目录 vs 子目录 → 只同步四类文件的 `rsync`/`tar` 命令 → 权限与容器内验证 → 子目录版 nginx 片段 → `curl` 校验 → 更新与回滚；
  - 两个具体陷阱：`alias` + `try_files` 的路径拼接问题、子 `location` 里 `add_header` 会覆盖父级继承（缓存头要写全）；
  - 末尾三个常见误会：没有 `npm run build`、不要 minify/bundle、不要只拷 `index.html`。
  - §6 回滚表补一行「NAS（Docker Nginx）」；§2 标题由「四种部署场景」改为「部署场景（按你的托管方式选一个）」。
- **验证**：V-25（子目录部署实测走通）。
- **验证边界**：**本机没有 Docker，nginx 配置片段未在真实 NAS 上执行**，仅按 `root`/`location` 语义与官方默认 `mime.types` 推导；文档内已用「验证边界」小字标明这一点，不写成实测结论。
- **回滚**：删 §2.F 整节与 §6 新增的那一行。

### FIX-025（P2）改用自有子域名后的两处不适配

- **状态**：已完成（批次 5）
- **背景**：站点改为部署在自有子域名（`typequest.luobonas.cn`，443/8443 + 证书），整站位于 nginx 的**根路径**，没有 `/typequest` 这一层前缀。
- **根因**（两处）：
  1. `docs/parent-guide.html` 把「在线试玩」写死成 `https://wingwangsz.github.io/TypeQuest/`（CTA 与正文各一处）。换成自家域名后，家长从这里点过去看到的是**旧的公网站点**，与自家 NAS 上的版本不是一回事；离线（`file://`）分发时这两处更会直接跳去外网。
  2. `docs/deploy.md` 当时只给了子目录版 nginx 片段，其中 `location ~* ^/typequest/.*\.(css|js)$` 带路径前缀。根路径部署时这条正则**永远匹配不上**——不报错，但 `?v=N` 的长缓存静默失效，每次都得回源。
- **改动**：
  - `docs/parent-guide.html`：两处链接改为相对路径 `../index.html`，正文文案改为「本站首页」；GitHub 仓库链接（MIT 开源出处）保留。
  - `docs/deploy.md`：在 §2.F 内新增「**变体：子域名 + HTTPS（站点就在根路径）**」——完整 SSL `server` 片段（`root` 指向 `type_quest`、正则去掉前缀）、`charset utf-8` / `server_tokens off` / `gzip_vary` / `gzip_min_length` 等增强、`80 → 8443` 可选跳转、四条要点（正则不能带前缀、无需改任何文件、目录名与 `root` 逐字一致、`add_header` 不继承），以及 `curl --resolve` 的 DNS 未生效时验证法。
- **影响面**：家长说明页的跳转目标与文档；不改运行时代码，不影响游戏。
- **验证**：V-26（全仓绝对路径/CSS `url()`/`fetch` 均为 0 条；浏览器打开家长页 CTA 指向 `../index.html` 且点击后落到首页；两层测试全绿）。
- **回滚**：两处链接改回 GitHub Pages 绝对地址；删该变体小节。

### FIX-026（P1）没有难度/时间设置：入口太深，且缺「节奏」「每局时长」

- **状态**：已完成（2026-12-13，批次 6）
- **背景**：家长反馈「没有难度设置」「每次的时间太短」「不能设置」。
- **根因**：
  1. 「练习难度」栏挂在 `<footer>` 最底部（`.menu-footer`），813px 视口下在首屏之外，且文案写成「练习难度」；用户根本没看到它 → 体感「没有难度设置」。
  2. 全局只有难度一个旋钮。**节奏**（实体速度、生成间隔）写死在每个模式的 `CFG` 里（气球 L1 speed 34 px/s、L3 26 px/s……），低龄孩子来不及打 → 「每次的时间太短」。
  3. **每局时长**同样写死：目标量 `target`/`count` 是常量（气球 L1 = 20 个，约 30 秒一局），想多练只能反复开新局 → 「不能设置」。
- **改动**：
  - 新增 `js/options.js`（纯逻辑、可单测）：
    - `PACES` 慢/标准/快，`speed` 0.7 / 1 / 1.35，`interval` 1.4 / 1 / 0.8（同时作用于移动速度与生成间隔）；
    - `LENGTHS` 短/标准/长/超长，`scale` 0.5 / 1 / 2 / 4，作用于目标量；
    - `applyToConfig(base, save)` 返回**新对象**（不改 CFG 常量）：`target`/`count` 乘 scale（至少 1），`speed` 乘 pace.speed，`interval` 乘 pace.interval；非法/缺失值回落默认（标准）。
  - `js/storage.js`：`settings` 增加 `pace: 'normal'`、`length: 'normal'`；`mergeDefaults` 用 `Object.assign` 合并，旧存档自动补齐。
  - `index.html`：`#difficulty-bar` 从 footer 移到主菜单内的新 `#settings-panel`（模式卡片下方、`</main>` 之后），新增「节奏」「每局时长」两行；脚本按序引入 `js/options.js`；资源版本号统一 `?v=10`。
  - `css/scenes.css`：`.settings-panel` / `.settings-head` 样式；`.option-btn` 与 `.difficulty-btn` 共用按钮外观。
  - `js/app.js`：`renderOptionRow()` / `renderOptions()` 渲染节奏与每局时长按钮，点击即 `setSetting()` 落盘 + 重绘 + toast；`init()` 与 `refreshMenu()` 都会重绘。
  - `js/modes/typing-scene.js`（打气球/小怪兽）、`js/modes/pet.js`：`newGame()` 用 `options.applyToConfig(CFG[level], save)` 取代直取 `CFG[level]`。
  - `js/modes/race.js`：`count` 同样随每局时长缩放；兔子配速的 `targetWpm` 再乘 `pace.speed`（慢 → 兔子更慢更好赢）。
- **影响面**：四个模式全部生效。**默认（标准×标准）下所有数值与改动前逐字节一致**，不影响既有星级标定与 FIX-013 的配速公式。
- **验证**：V-27（单测 20 条 + DOM 冒烟 9 条 + 独立脚本实测慢节奏位移比 0.675≈0.7）。
- **回滚**：删除 `js/options.js`；`index.html` 恢复 footer 版难度栏并去掉 `options.js` 引用、版本号改回 `?v=9`；删 `app.js` 的 `renderOptions` 相关；三处 `applyToConfig` 改回 `CFG[level] || CFG[1]`；`storage.js` 去掉两个默认键；`scenes.css` 删 `.settings-panel` 段。

### FIX-027（P2）DOM 冒烟两组断言存在帧间竞态，偶发失败

- **状态**：已完成（批次 6）
- **背景**：批次 6 首次跑 `node tests/dom-smoke.js` 时，第 11 组「按 A 的待打字符接回半成品」失败 1 次（复跑通过）；随后连跑又出现第 4 组「隐藏期间气球完全不移动、无新增」偶发失败 1 次。
- **根因**：断言把「读 DOM 状态」「派发按键/切后台」拆成两次 CDP `Runtime.evaluate`，中间会插入真实的 rAF 帧：
  - 第 11 组：读取时最靠下的 A 可能被速度更快的后进气球超过，按 A 的待打字符就命中了别人；
  - 第 4 组：`before` 快照之后、`notifyVisibility(true)` 之前又推进了一帧 → `frozen !== before`。
- **改动**（`tests/dom-smoke.js`）：
  - 第 11 组：把「读取→选 A/B→连按 3 键→三次快照」放进**同一个 evaluate 内同步执行**（无 rAF 插入）。
  - 第 4 组：把「采样」与「`notifyVisibility(true)`」放进同一个 evaluate 同步完成。
- **影响面**：只改测试代码，不改运行时代码。
- **验证**：V-28（连跑 3 次 `dom-smoke` 均 `PASS 67 / FAIL 0`）。
- **回滚**：恢复这两组为原来的两次 `evaluate` 写法（会重新引入偶发失败）。

---

## 4. 验证记录

> 浏览器断言统一在 Chrome（ego-browser）1280×813、`file://` 下执行。

| 编号 | 时间 | 内容 | 结果 |
|------|------|------|------|
| V-0 | 12-13 20:20 | 基线：`node tests/run.js` | `PASS 102 / FAIL 0` |
| V-0b | 12-13 20:20 | 基线：`.kb-target` 落在 `#race-kb` | 复现 FIX-001 |
| V-1 | 12-13 20:34 | 五场景逐模式：进入→开局→断言 `#<mode>-kb .kb-target` 存在；读容器 className | **5/5 通过**；全文档同时仅 1 个高亮；`#balloon-kb` = `balloon-kb tq-keyboard` |
| V-2 | 12-13 20:36 | 关教练+关音效 → 读存档 → 刷新 → 读 `audio.isEnabled()` → 再进模式读 checkbox | **通过**：`{soundOn:false,coachOn:false}` 持久；刷新后 `isEnabled()=false`；仅本人键盘 `kb-exam-mode` |
| V-3 | 12-13 20:38 | 三模式打星后走真实 `result.show()` 让第 4 模式拿星 | **通过**：横幅含「全能冠军」；`achievements=[firstWin,wpm20,allModes]` |
| V-4 | 12-13 20:40 | 宠物模式正常键推进 + 派发 `isComposing:true` 的 keydown | **通过**：正确键推进；组合态被忽略（无 `shake`） |
| V-5 | 12-13 20:41 | `node tests/run.js` | **PASS 105 / FAIL 0**（+3 去重断言） |
| V-6 | 12-13 20:43 | 全量回归：菜单结构 + 打气球开局高亮 + 四模式可进 | **通过** |
| V-7 | 12-13 20:52 | `node tests/run.js`（含 `engine` 暂停 11 条断言） | **PASS 116 / FAIL 0** |
| V-8 | 12-13 20:55 | 打气球开局 → `notifyVisibility(true)` 2.5s → 比对 6 只气球 transform 与数量 → `notifyVisibility(false)` 1.6s | **通过**：隐藏期间 transform 完全一致且数量不变（冻结）；恢复后数量 2→3、位置继续变化；`#bl-wpm` 不受离开时长影响 |
| V-9 | 12-13 20:57 | 小怪兽开局 → 直接 `TQ.app.showScene('menu')`（绕过 leave）→ 等 4s | **通过**：`currentScene='menu'`、怪兽清零、生命仍 5 颗、**无结算页抢占** |
| V-10 | 12-13 21:00 | 打气球 L3 连开 15s（同屏 6 只）→ 解析每只 transform，按 `dx<0.8w && dy<0.9h` 判遮挡 | **通过**：`x=43/270/501/724/948/44`，纵向错开，**0 处遮挡** |
| V-11 | 12-13 21:03 | `node tests/run.js`（含 `missCount` 6 条断言） | **PASS 122 / FAIL 0** |
| V-12 | 12-13 21:05 | 龟兔赛跑 L1 / L5 各跑 2.6s 冲刺，读兔子百分比与文本长度 | **通过**：L1 20 字符→兔子 10%，L5 42 字符→11%，与预算公式一致（旧实现两者同为固定配速） |
| V-13 | 12-13 21:08 | 家长面板：造 3 星+2 成就+2 局 → 一次点击 / 二次点击 / 刷新 | **通过**：一次点击仅提示且数据不变；二次点击后星级/成就/统计/历史清零，`soundOn:false` 保留，刷新后仍为空 |
| V-14 | 12-13 21:12 | 回归扫描：返回按钮、重进模式、练习场、结算返回、家长返回 + 全局 error 监听 | **通过**：各路径正常；`window.__errs` 为空数组；`node tests/run.js` 122 通过；文档数字已同步 |
| V-15 | 12-13 20:39 | `node tests/dom-smoke.js`（新增 DOM 集成冒烟，headless Chrome + CDP） | **PASS 48 / FAIL 0**（首版 8 组断言，单轮约 25s） |
| V-16 | 12-13 20:40 | 死代码清理后回归：`grep` 零残留 + DOM 冒烟 | **通过**（`PASS 48`）；无 `scene-game` / `coming-badge` / `available` 引用 |
| V-17 | 12-13 20:44 | 视口 1280→900×700 后读每只气球相对场地的 bounding rect | **通过**：2 只气球全部在场地宽度（844px）内，`outOfView = 0`；冒烟累计 **PASS 52** |
| V-18 | 12-13 20:45 | `Emulation.setEmulatedMedia` 切到 `prefers-reduced-motion: reduce` 后读 `matchMedia` 与计算样式 | **通过**：`matches=true`，`.mode-card` 过渡 0.2s → 0.000001s |
| V-19 | 12-13 20:46 | `?v=8` 后重跑两层测试 | **通过**：`run.js PASS 122`、`dom-smoke PASS 52` |
| V-20 | 12-13 21:20 | FIX-009 抽取 `TypingScene` 后的**行为等价验证**：① `dom-smoke` 原样 52 条（不改一行）② 一次性脚本 20 条：L1 逐字打爆气球（进度 1/20、分数 11、连击 1）／场地压到 60px 让气球落地（生命 5→4、连击归零、进度不虚增）／L3 锁定 A→切 B→接回 A／小怪兽击退 1 只（1/12）／普通怪撞门扣 1 心、Boss 撞门扣 2 心（逐帧采样 `.monster.hit`）③ 整轮 `window.__errs` 为空 | **通过**：`dom-smoke PASS 52 / FAIL 0`、脚本 `PASS 18→20 / FAIL 0`；参数口径（伤害 1/2、进度、连击、音效路径）与重构前一致 |
| V-21 | 12-13 21:24 | FIX-012 换目标保进度：`dom-smoke` 新增第 11 组（L3 造两只气球，A 打 1 字符 → 按 B 待打字符切换 → 断言 A 的 `.bt-ch.done` 仍为 1、`cur` 转到 B → 再按 A 的待打字符，A 的 `done` 变 2、进度仍 `0/15`） | **通过**：`dom-smoke PASS 58 / FAIL 0`（+6 条）；一次性脚本净环境复跑 `PASS 20 / FAIL 0` |
| V-22 | 12-13 21:26 | `?v=9`（含新增 `modes/typing-scene.js`）后两层复跑 + `README` 数字同步 | **通过**：`run.js PASS 122`、`dom-smoke PASS 58`；无残留 headless Chrome 进程 |
| V-23 | 12-13 21:04 | 按 `docs/deploy.md` 实测 HTTP 托管：`python3 -m http.server 8123 --bind 127.0.0.1`，`curl` 校验 `GET /` → `200 text/html 22647B`、`css/base.css?v=9` → `200 text/css`、`js/modes/typing-scene.js?v=9` → `200 text/javascript`、`docs/parent-guide.html` → `200 text/html`；浏览器打开：进打气球 → 4 只气球、`#balloon-kb .kb-target` = 1、进度 `0/20`；关教练开关 → `localStorage.typequest_save_v1` 写入 `settings.coachOn=false`、`difficulty=1`；静置约 15 秒不按键 → 5 心耗尽 → 结算页「差一点点，再试一次吧！」0 星 → 「返回菜单」正常 | **通过**。唯一 404 是 `/favicon.ico`（据此登记 FIX-023） |
| V-24 | 12-13 21:06 | FIX-023 修复后重启服务器清空日志再导航：请求清单无 `favicon.ico`、`404` 计数 **0**；`link[rel=icon]` 存在且 `href` 以 `data:image/svg+xml` 开头；两层回归 | **通过**：`run.js PASS 122 / FAIL 0`、`dom-smoke PASS 58 / FAIL 0` |
| V-25 | 12-13 21:09 | **子目录部署**实测（模拟 NAS 的 `html/typequest/`）：把父目录 `/Volumes/Data/Gitea` 当站点根起 `python3 -m http.server 8124`，以 `/TypeQuest/` 访问 —— `GET /TypeQuest/` → `200 text/html`、`css/base.css?v=9` → `200 text/css`、`js/modes/typing-scene.js?v=9` → `200 text/javascript`、`docs/parent-guide.html` → `200 text/html`；浏览器：4 张卡片、`.mode-card` 计算样式 `borderRadius` 非 0（CSS 真的生效）、进入打气球点开始 → 6 只气球、`#balloon-kb .kb-target` = 1、进度 `0/20`、5 颗心 | **通过**：证明全站相对路径在子目录下无需改任何文件；日志无 404 |
| V-26 | 12-13 21:14 | 根路径（子域名）部署适配核查：① `grep -rn 'href="/\|src="/\|url(/'` 全仓 **0 条**；② CSS 里 `url(` 除 `data:` 外 **0 条**；③ `js/` 里 `fetch(` / `XMLHttpRequest` / `import(` / `require(` **0 条** ④ 浏览器打开 `http://127.0.0.1:8123/docs/parent-guide.html`，CTA 的 `href` = `../index.html`，点击后落到 `/index.html` 且标题正确 ⑤ 两层回归 | **通过**：`run.js PASS 122 / FAIL 0`、`dom-smoke PASS 58 / FAIL 0`；结论「根路径与子目录都不需要改任何文件」有实测依据 |
| V-27 | 12-28 20:45 | FIX-026 游戏设置：① `node tests/run.js` 新增 20 条 options 单测（默认回落、applyToConfig 缩放不改原常量、target 至少 1、race count 缩放）② `node tests/dom-smoke.js` 新增第 12 组 9 条（面板存在、节奏 3 档/时长 4 档渲染、点「慢」「长」落盘并高亮、L1 目标 20→40、进度 `/40`、切回「标准」恢复）③ 独立脚本同页测速：慢节奏 900ms 位移 22.9px vs 标准 33.9px，比值 0.675（期望 0.70，含 0.9–1.15 随机速度抖动）④ 截图核对 1280×813 首屏可完整看到设置面板 | **通过**：`run.js PASS 142 / FAIL 0`、`dom-smoke PASS 67 / FAIL 0` |
| V-28 | 12-28 20:49 | FIX-027 测试竞态修复后连跑 3 次 `node tests/dom-smoke.js` | **通过**：三次均 `PASS 67 / FAIL 0`；单测 `PASS 142 / FAIL 0` |

**结论**：五个批次全部验证通过——批次 1（FIX-001～006）、批次 2（FIX-007/008/010/011/013/015/020 + 019/021）、批次 3（FIX-018/016/014/017 + 019）、批次 4（FIX-009/012 + 019）、批次 5（FIX-022/023/024/025，交付与部署）、批次 6（FIX-026 游戏设置 / FIX-027 测试竞态）。每批都可独立发布，§1 的 27 条已全部落地。

---

## 5. 后续批次规划

| 批次 | 覆盖 | 状态 |
|------|------|------|
| 批次 1 | FIX-001～006 + 019 | ✅ 已完成 |
| 批次 2 | FIX-007 / 008 / 010 / 011 / 013 / 015 / 020 / 021 + 019 | ✅ 已完成 |
| 批次 3 | FIX-018 / 016 / 014 / 017 + 019 | ✅ 已完成（先建回归网，再动小结构） |
| 批次 4 | FIX-009（`TypingScene` 抽取）→ FIX-012（换目标保进度）+ 019 | ✅ 已完成（先抽共性再改行为，改完两层测试全绿） |
| 批次 5 | FIX-022（部署说明）/ 023（`favicon` 404）/ 024（NAS + Docker Nginx）/ 025（根路径适配） | ✅ 已完成（按文档实测根目录与子目录两种托管后再收口） |
| 批次 6 | FIX-026（设置面板：难度 / 节奏 / 每局时长）/ FIX-027（测试竞态） | ✅ 已完成（20 条单测 + 9 条 DOM 断言 + 独立测速） |

> **待修项清零**：§1 的 27 条已全部落地（19 条批次 1–3 + 2 条批次 4 + 4 条批次 5 + 2 条批次 6）。

---

## 6. 变更时间线

### 批次 1

| 时间 | 动作 | 文件 |
|------|------|------|
| 20:22 | 建立本台账 | `FIXLOG.md` |
| 20:25 | FIX-001/002：键盘工厂化 + 保留容器 class | `js/keyboard.js` |
| 20:27 | FIX-001 调用点改造 + FIX-004 落盘 + FIX-005 IME 守卫 | `js/practice.js`、`js/modes/*.js` |
| 20:29 | FIX-004：`audio.restore()` + `setSetting()` | `js/app.js` |
| 20:31 | FIX-003：`recordResult` 前移 | `js/result.js` |
| 20:33 | FIX-006：词表去重 + 单测 | `js/words.js`、`tests/run.js` |
| 20:43 | FIX-019：`?v=5` | `index.html` |

### 批次 2

| 时间 | 动作 | 文件 |
|------|------|------|
| 20:50 | FIX-020：`pause/resume/isPaused` + 11 条单测 | `js/engine.js`、`tests/run.js` |
| 20:51 | FIX-008：`registerScene(name, el, hooks)` + `showScene` 调 `onLeave/onEnter` + `notifyVisibility` | `js/app.js` |
| 20:52–20:56 | FIX-007/010/011：气球 `stop/pause/resume` + 车道分配 + 漏打口径 | `js/modes/balloon.js` |
| 20:57 | FIX-007/011：怪兽同款守卫与口径 | `js/modes/monster.js` |
| 20:58 | FIX-007/013：兔子暂停相位顺延 + 按难度/文本配速 | `js/modes/race.js` |
| 20:59 | FIX-007/008：练习场收尾拆分 + 暂停 | `js/practice.js` |
| 21:02 | FIX-011：`engine.missCount()` 纯函数 + 6 条单测 | `js/engine.js`、`tests/run.js` |
| 21:06 | FIX-015：家长面板重置进度（两步确认） | `index.html`、`js/parent.js`、`css/parent.css` |
| 21:10 | FIX-021：文档同步（122 / 教练开关 / 逐场景取证） | `README.md`、`tests/manual-checklist.md`、`tests/browser-compat.md` |
| 21:11 | FIX-019：`?v=6` | `index.html` |

### 批次 3

| 时间 | 动作 | 文件 |
|------|------|------|
| 20:33 | FIX-018：零依赖 DOM 冒烟（Node 内置 WebSocket 直连 CDP）+ CI 步骤 | `tests/dom-smoke.js`、`.github/workflows/test.yml`、`README.md` |
| 20:38 | FIX-016：删 `#scene-game`、`coming-badge`、`available`、`eta` 分支 | `index.html`、`js/app.js`、`css/scenes.css` |
| 20:42 | FIX-014：气球/怪兽 resize 防抖后拉回可视区 | `js/modes/balloon.js`、`js/modes/monster.js` |
| 20:44 | FIX-017：`prefers-reduced-motion` 媒体查询 | `css/base.css` |
| 20:46 | FIX-019：`?v=8` | `index.html` |

### 批次 4

| 时间 | 动作 | 文件 |
|------|------|------|
| 21:14 | FIX-009：新增 `TypingScene` 工厂，收拢生命周期/定时器/输入判定/HUD/特效 | `js/modes/typing-scene.js` |
| 21:16 | FIX-009：两模式改为 spec 声明 + 实体语义，注册表 bootstrap 上移 | `js/modes/balloon.js`、`js/modes/monster.js` |
| 21:17 | FIX-009：脚本插入顺序（基类先于两个模式） | `index.html` |
| 21:19 | FIX-009：行为等价验证（52 条原样 + 一次性脚本 20 条） | — |
| 21:22 | FIX-012：`matchInput` 改按待打字符匹配、`disengage` 不再清零 `typed` | `js/modes/typing-scene.js` |
| 21:23 | FIX-012：冒烟测试新增第 11 组（换目标保进度 6 条断言） | `tests/dom-smoke.js` |
| 21:25 | 文档：`README` 测试数同步到 58 | `README.md` |
| 21:26 | FIX-019：`?v=9` | `index.html` |

### 批次 5

| 时间 | 动作 | 文件 |
|------|------|------|
| 21:02 | 实测现状：GitHub Pages 线上为 `?v=3/4` 混用、缺 `typing-scene.js`（落后于工作区） | — |
| 21:04 | 本地 HTTP 托管实测（MIME / 可玩 / 存档 / 结算 / 返回） | — |
| 21:05 | FIX-022：新增部署说明（发布清单、四场景、缓存、回滚、边界） | `docs/deploy.md`、`README.md` |
| 21:05 | FIX-023：内联 `data:` SVG 图标，消除 `/favicon.ico` 404 | `index.html` |
| 21:06 | FIX-023 复验：日志 404 归零 + 两层测试复跑 | — |
| 21:09 | FIX-024：子目录部署实测（`/TypeQuest/` 子路径，四类资源 200 + 可玩） | — |
| 21:11 | FIX-024：`docs/deploy.md` 增补 §2.F（NAS + Docker Nginx，含三条路线与容器内权限） | `docs/deploy.md` |
| 21:13 | FIX-025：家长页两处链接改相对路径 + 文档增「子域名根路径」nginx 变体 | `docs/parent-guide.html`、`docs/deploy.md` |
| 20:40 | FIX-026：新增 `options.js`（节奏 3 档 / 每局时长 4 档，纯逻辑） | `js/options.js` |
| 20:41 | FIX-026：设置面板上移到主菜单可见处，新增节奏/时长两行；storage 默认值与 `applyToConfig` 接入四个模式 | `index.html`、`css/scenes.css`、`js/app.js`、`js/storage.js`、`js/modes/*.js` |
| 20:44 | FIX-026：`?v=10`；单测 20 条 + 冒烟第 12 组 9 条 | `index.html`、`tests/run.js`、`tests/dom-smoke.js` |
| 20:47 | FIX-027：第 11 组改为同帧同步派发；第 4 组采样与暂停合并 | `tests/dom-smoke.js` |
| 20:49 | 文档数字同步为 142 / 67 | `README.md`、`README_EN.md`、`docs/deploy.md`、`tests/manual-checklist.md`、`tests/browser-compat.md` |

### 建议提交信息

批次 6：

```
feat: 主菜单新增游戏设置面板（难度 / 节奏 / 每局时长），四模式通用（批次6）

- js/options.js: 新增纯逻辑选项层——节奏 慢0.7×/标准/快1.35×（速度与生成间隔）、
  每局时长 短0.5×/标准/长2×/超长4×（目标量），applyToConfig 不改原 CFG 常量（FIX-026）
- index.html/css: 难度栏从 footer 底部移到主菜单内 #settings-panel，新增节奏与
  每局时长两行；资源版本号 ?v=10
- app.js: 渲染节奏/时长按钮，点击即落盘（settings.pace / settings.length）
- typing-scene / pet / race: 应用 options；race 兔子配速随节奏缩放
- storage.js: settings 增加 pace / length 默认值，旧存档自动兼容
- tests: options 单测 20 条 + DOM 冒烟第 12 组 9 条（142 / 67）
- tests/dom-smoke.js: 第 4、11 组消除帧间竞态，连续三次全绿（FIX-027）

详见 FIXLOG.md（验证记录 V-27～V-28）
```

批次 5：

```
docs: 新增部署说明 + 内联站点图标（批次5）

- docs/deploy.md: 发布文件清单（约 280 KB）、四种托管场景（file:// / 局域网 / GitHub Pages /
  Nginx + 对象存储要点）、?v=N 缓存策略与校验法、发布检查清单、一次完整发布命令序列、
  四种粒度的回滚、部署后仍然成立的边界（FIX-022）
- README: 增加部署文档入口
- index.html: 内联 data: URI 的 SVG 站点图标，消除 HTTP 部署后唯一的 /favicon.ico 404（FIX-023）

详见 FIXLOG.md（验证记录 V-23～V-24）
```

批次 4：

```
refactor(modes): 抽出 TypingScene 共用层 + 换目标保留已打进度（批次4）

- modes/typing-scene.js: 新增场景工厂，收拢场景/一局生命周期、定时器、输入判定、
  HUD 与爆裂特效；两模式 28 个同名函数里 24 个逐行重复的问题一次性收敛（FIX-009）
- balloon/monster: 592/604 行 → 187/222 行，只保留实体语义（生成/运动/逃脱/击破）
- 输入模型改为按「待打字符」匹配：切换目标不再清零半成品进度，可按剩余字符接回（FIX-012）
- tests/dom-smoke.js: 新增第 11 组 6 条断言，锁定换目标保进度行为（52 → 58 条）
- index.html: 资源版本号 ?v=9，并先于两个模式加载 typing-scene.js（FIX-019）

详见 FIXLOG.md（验证记录 V-20～V-22）
```

批次 3：

```
test: 新增零依赖 DOM 集成冒烟 + 死代码清理 + resize 适配 + 减少动效（批次3）

- tests/dom-smoke.js: Node 内置 WebSocket 直连 CDP 驱动 headless Chrome，10 组 52 条断言（FIX-018）
- ci: 增加 DOM 冒烟步骤（FIX-018）
- app/index/css: 删除 #scene-game、coming-badge、available、eta toast 等死代码（FIX-016）
- balloon/monster: resize 防抖后把实体拉回可视区（FIX-014）
- base.css: 支持 prefers-reduced-motion，装饰动画可一键静止（FIX-017）
- index.html: 资源版本号 ?v=8（FIX-019）

详见 FIXLOG.md（验证记录 V-15～V-19）
```

批次 1：

```
fix: 键盘实例化修复键帽高亮单例缺陷 + 成就顺序/设置持久化/IME 守卫（批次1）

- keyboard: render() 改为返回容器绑定的实例，消除 4/5 场景高亮与考试模式失效（FIX-001）
- keyboard: className 赋值改为 classList.add，恢复容器布局类（FIX-002）
- result: 先 recordResult 再 evaluate，修复 allModes 延迟一局解锁（FIX-003）
- app/各模式: audio.restore() 接线 + coachOn 落盘，设置跨会话保持（FIX-004）
- 各模式: 忽略 IME 组合态 keydown（FIX-005）
- words: 词表去重，新增去重单测（FIX-006）
- index.html: 资源版本号 ?v=5（FIX-019）

详见 FIXLOG.md（验证记录 V-1～V-6）
```

批次 2：

```
feat: 切后台暂停 + 场景生命周期钩子 + 气球车道 + 配速/重置进度（批次2）

- engine: 新增 pause/resume/isPaused 与 missCount，切后台不再拉低 WPM（FIX-020/FIX-011）
- app: registerScene 支持 onLeave/onEnter/onHide/onShow，修复遗留定时器抢占画面（FIX-008）
- balloon/monster/race/practice: 切后台冻结、隐藏时禁止生成、恢复按原相位续跑（FIX-007）
- balloon: 五车道分配 + 摆幅收小，消除气球叠字（FIX-010）
- race: 兔子配速按难度与文本长度反推，手感全难度一致（FIX-013）
- parent: 家长面板新增「重置练习进度」，两步确认、保留偏好与难度（FIX-015）
- docs: README/验收清单/兼容性审计同步到 122 项断言并更正教练开关描述（FIX-021）
- index.html: 资源版本号 ?v=6（FIX-019）

详见 FIXLOG.md（验证记录 V-7～V-14）
```
