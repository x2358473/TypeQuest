# 三浏览器兼容性审计 — 键指如飞 TypeQuest

## 结论

应用仅使用 Web 标准 API，并严格遵循需求 §5 的硬约束（零 ES modules、零网络、localStorage 降级、Web Audio 合成、SVG/CSS 绘制），对 **Chrome / Edge（Chromium 内核）、Safari、Firefox** 均兼容。

- **Chromium（Chrome / Edge）**：已通过 agent-browser 逐模式实测，控制台零报错。
- **Safari / Firefox**：本机无 CLI 自动化能力（Safari 无 headless 控制、Firefox 未安装），按代码层兼容性审计 + 手动确认步骤验收（见 `manual-checklist.md` §2）。代码未使用任何浏览器专属或实验性特性，预期兼容。

## 兼容性基线对照

| 技术点 | 实现方式 | Chrome | Safari | Firefox |
|--------|----------|--------|--------|---------|
| 模块加载 | 普通 `<script>` 串联，**禁用 ES modules** | ✓ | ✓ | ✓ |
| 网络 | 零 `fetch`/`XHR`，纯 `file://` 资源 | ✓ | ✓ | ✓ |
| 存档 | `localStorage` + 隐私模式内存降级 | ✓ | ✓（隐私模式降级） | ✓ |
| 音效 | Web Audio API（标准合成） | ✓ | ✓ | ✓ |
| 图形 | SVG + CSS 绘制，无图片文件 | ✓ | ✓ | ✓ |
| 动画 | CSS `animation` / `transform` | ✓ | ✓ | ✓ |
| 键盘输入 | 标准 `KeyboardEvent` | ✓ | ✓ | ✓ |

## 已主动规避的兼容性陷阱

1. **`file://` 下的 ES modules CORS 限制**
   全程用 `<script>` 串联、无 `type="module"`，规避 Safari/Firefox 在 `file://` 下因 CORS 拒绝加载模块的问题。
2. **`localStorage` 隐私模式抛异常**
   `storage.js` 加载时 `try/catch` 探测可用性，失败自动降级为内存存档，Safari 隐私模式不会崩溃，会话内功能正常。
3. **Web Audio 自动播放策略**
   `audio.unlock()` 在首次用户手势（点击「开始」）时调用，避免浏览器拦截音频上下文。
4. **同源持久化**
   所有资源同目录 `file://` 同源，无跨域/`localStorage` 分区问题。

## 迭代 8 实测覆盖（Chromium）

- 无远程网络请求：`performance.getEntriesByType('resource')` 不含 `http(s)` 条目
- 四模式注册并可启动（`registered=true`，菜单无「开发中」角标）
- 指法教练：键盘 135 键渲染、130 个手指分区点、目标键 `.kb-target` 高亮（龟兔赛跑开局即高亮首字符，击键后前进至下一字符）、提示文字正确
- 持久化：重载后 race 星级 / 成就 / 练习统计均保留
- 单元测试：`node tests/run.js` → PASS 122 / FAIL 0
- 全程控制台零报错

## 复查补记（2026-12-13，批次 1–2 修复后）

迭代 8 的实测里，指法教练只验了**龟兔赛跑**（恰好是当时唯一能工作的场景）；复查发现虚拟键盘是全局单例，`render()` 被 5 个场景各调一次后只保留最后一个绑定，导致其余 4 个场景的键帽高亮与考试模式静默失效（详见 `FIXLOG.md` FIX-001）。

现已改为「每个容器一个键盘实例」，并按**场景逐个**重测：

| 场景 | `.kb-target` 是否落在自己的键盘 | 备注 |
|------|----------------------------------|------|
| 自由练习场 | ✓ | `#practice-kb` |
| 打气球 | ✓ | `#balloon-kb`，与提示字母一致 |
| 小怪兽快跑 | ✓ | `#monster-kb` |
| 喂养小宠物 | ✓ | `#pet-kb` |
| 龟兔赛跑 | ✓ | `#race-kb` |

同时补测：切后台冻结（FIX-007）、场景切换不再被遗留定时器抢占（FIX-008）、多气球车道不叠字（FIX-010）、兔子配速随难度与文本长度缩放（FIX-013）、家长面板重置进度（FIX-015）。

## 复查补记（2026-12-13，批次 3–4 修复后）

- **回归网**：新增 `tests/dom-smoke.js`（零依赖，headless Chrome + CDP，10 组 52 条断言），把上面这些手工结论固化成可重跑的断言；批次 4 又加了一组（共 **58 条**）。
- **输入模型变更（FIX-012）**：打气球与小怪兽的锁定式输入改为按「待打字符」匹配——**切换目标不再清空已打进度**，按该目标剩下的字符即可接回。手工验收这一项时，旧清单里"按到别的气球首字母会切换目标并清零"的描述已经不适用。
- **结构重构（FIX-009）**：两个模式的共用逻辑收敛到 `js/modes/typing-scene.js`，本节所有结论在重构后逐条复测通过（V-20）。

## 手动确认步骤（Safari / Firefox）

见 `manual-checklist.md` §2：双击 `index.html` 打开 → 打开开发者控制台 → 依次进入四个模式各玩一局 → 控制台应无红色错误。
