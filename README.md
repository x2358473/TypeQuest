# 键指如飞 TypeQuest 🎮

> 给 10–12 岁小学生的键盘打字训练游戏 —— 四种游戏玩法 + 共享指法教练 + 真实 WPM / 准确率指标。
> **纯离线、零依赖、零网络**：双击 `index.html` 即玩，拷进 U 盘也能用。

<p align="center">
  <a href="https://wingwangsz.github.io/TypeQuest/"><img alt="▶ 在线试玩" src="https://img.shields.io/badge/%E2%96%B6%20%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%8E%A9-00C853?style=for-the-badge&logo=googlechrome&logoColor=white"></a>
  &nbsp;&nbsp;
  <a href="./README_EN.md"><img alt="English README" src="https://img.shields.io/badge/English%20README-1f6feb?style=for-the-badge"></a>
</p>

> 📘 [家长使用说明](./docs/parent-guide.html)

---

## ✨ 特性

- 🎯 **四种游戏模式**：打气球 / 小怪兽快跑 / 喂养小宠物 / 龟兔赛跑，覆盖字母 → 单词 → 短句的完整练习梯度
- 🧑‍🏫 **共享指法教练**：实时高亮目标键 + 手指分区提示，零基础也能练对指法
- 📊 **真实数据**：实时 WPM（每分钟字数）、准确率、连击统计，每个段落独立计时
- 🏅 **成就系统**：4 枚徽章激励持续练习
- 👨‍👩‍👧 **家长面板**：长按主菜单进入，查看练习时长、WPM 趋势与成就墙
- 🌐 **跨浏览器**：兼容 Chrome / Edge / Safari / Firefox
- 📦 **零依赖**：纯 HTML / CSS / JS；图形用 SVG 绘制、音效用 Web Audio 合成，无图片、无音频文件

## 🎮 游戏模式

| 模式 | 玩法 | 练习重点 |
|------|------|---------|
| 🎈 打气球 | 字母气球飘落，按对键击破 | 键位反应 |
| 👾 小怪兽快跑 | 打字击退逼近的怪兽，Boss 需打完整单词 | 键位 + 单词 |
| 🐣 喂养小宠物 | 打对单词喂食，宠物孵化进化 | 单词拼写 |
| 🐢 龟兔赛跑 | 与兔子赛跑打短句，打错绊倒减速 | 句子流打字 |

**五级难度全局联动**：L1 主键位 → L2 全字母 → L3 短单词 → L4 常用词 → L5 短句。

## 🚀 怎么玩

**方式一：直接打开**
双击项目里的 `index.html` 即可开始，无需安装、无需联网、无需服务器。

**方式二：克隆仓库**
```bash
git clone https://github.com/wingwangsz/TypeQuest.git
cd TypeQuest
# 双击 index.html
```

## 🧩 项目结构

```
├── index.html              入口
├── css/                    样式（base 全局 / scenes 场景 / 各模式）
├── js/                     逻辑（app 场景管理 / storage 存档 / modes 游戏模式）
├── docs/                   需求文档与迭代记录
├── tests/                  单元测试与验收清单
├── README.md               中文文档（本文件）
└── README_EN.md            英文文档
```

## 🛠 技术特点

- 纯 HTML / CSS / JS，**零框架、零依赖、零网络请求**
- 图形全部 SVG 程序绘制，音效 Web Audio 合成 —— 整个目录拷走也能玩
- 进度保存在浏览器 `localStorage`，关闭浏览器不丢（含内存降级）
- 普通 `<script>` 串联加载（非 ES modules），保证 `file://` 直开可用

## 🧪 测试与验收

```bash
node tests/run.js   # 单元测试：PASS 102 / FAIL 0（覆盖词库 / 计分 / 关卡 / 存档 / 成就）
```

验收清单与三浏览器兼容性审计见 `tests/manual-checklist.md` 与 `tests/browser-compat.md`。

## 🤝 贡献

欢迎 Issue 与 PR！本地预览只需克隆后双击 `index.html`，无需任何构建步骤。

> 本项目开发期使用 [libra](https://github.com/libra-tools/libra)（与 git 完全兼容的 AI 原生版本控制系统）管理版本与迭代上下文；在 GitHub 上它是一个标准 git 仓库，贡献者直接用 git 参与即可。

## 📄 许可证

[MIT License](./LICENSE) © 2026 hyman wang
