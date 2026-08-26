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
- 单元测试：`node tests/run.js` → PASS 102 / FAIL 0
- 全程控制台零报错

## 手动确认步骤（Safari / Firefox）

见 `manual-checklist.md` §2：双击 `index.html` 打开 → 打开开发者控制台 → 依次进入四个模式各玩一局 → 控制台应无红色错误。
