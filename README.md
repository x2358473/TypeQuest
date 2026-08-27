# 键指如飞 TypeQuest

给 10-12 岁小学生的键盘打字训练游戏——四种游戏玩法 + 共享指法教练 + 真实 WPM/准确率指标。

## 怎么玩

**双击 `index.html`** 即可开始。无需安装、无需联网、无需服务器。

## 游戏模式

| 模式 | 玩法 | 练习重点 |
|------|------|---------|
| 🎈 打气球 | 字母气球飘落，按对键击破 | 键位反应 |
| 👾 小怪兽快跑 | 打字击退逼近的怪兽，Boss 需打完整单词 | 键位 + 单词 |
| 🐣 喂养小宠物 | 打对单词喂食，宠物孵化进化 | 单词拼写 |
| 🐢 龟兔赛跑 | 与兔子赛跑打短句，打错绊倒减速 | 句子流打字 |

五级难度全局联动：L1 主键位 → L2 全字母 → L3 短单词 → L4 常用词 → L5 短句。

## 技术特点

- 纯 HTML/CSS/JS，零框架、零依赖、零网络请求
- 图形全部 SVG 程序绘制，音效 Web Audio 合成——整个目录拷到 U 盘也能玩
- 进度保存在浏览器 localStorage，关浏览器不丢
- 兼容 Chrome / Safari / Firefox / Edge

## 项目结构

```
├── index.html            入口
├── css/                  样式（base 全局 / scenes 场景）
├── js/                   逻辑（app 场景管理 / storage 存档 / modes 游戏模式）
├── docs/                 需求文档 · 设计文档 · iterations/ 迭代记录
└── tests/                测试清单与单元测试
```

版本管理使用 [libra](https://github.com/libra-tools/libra)，每轮迭代的决策与验证记录见 `docs/iterations/`。

## 开发状态（全部完成 ✓）

- [x] 迭代 1：项目骨架 + 主菜单
- [x] 迭代 2：共享层（指法键盘 / 词库 / 音效 / 游戏循环）
- [x] 迭代 3：打气球
- [x] 迭代 4：小怪兽快跑
- [x] 迭代 5：喂养小宠物
- [x] 迭代 6：龟兔赛跑
- [x] 迭代 7：成就 + 家长面板
- [x] 迭代 8：单元测试（102 项全过）+ 手动验收清单 + 三浏览器兼容性审计 + README

## 测试与验收

- **单元测试**：`node tests/run.js` → PASS 102 / FAIL 0（覆盖词库 / 计分 / 关卡配置 / 存档 / 成就）
- **手动验收清单**：`tests/manual-checklist.md`（对照需求 §9 六条验收标准）
- **三浏览器兼容性审计**：`tests/browser-compat.md`（Chromium 实测 + Safari/Firefox 代码层兼容）

> 运行测试需 Node.js（任意版本），无需安装任何依赖。

## 分发

整个项目可离线运行，分发时只需**可玩子集**：

```bash
zip -r TypeQuest-offline.zip index.html css js README.md
```

解压后双击 `index.html` 即玩，无需服务器、无需联网。`.libra/`、`docs/`、`tests/` 等仓库内部文件无需分发。
