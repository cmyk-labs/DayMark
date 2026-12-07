<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.svg">
    <img src="assets/readme/hero.svg" width="256" height="72" alt="DayMark">
  </picture>
</p>

<p align="center"><strong>记录每一天，看见每一步。</strong></p>
<p align="center">本地文件保存 · 无需账号 · 离线使用</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/nav-language-dark.svg"><img src="assets/readme/nav-language.svg" width="16" height="16" align="absmiddle" alt=""></picture>&nbsp;<a href="README.md">English</a> · <strong>简体中文</strong> &nbsp;|&nbsp;
  <a href="https://cmyk-labs.github.io/DayMark/?lang=zh-CN"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/nav-demo-zh-CN-dark.svg"><img src="assets/readme/nav-demo-zh-CN.svg" width="90" height="24" align="absmiddle" alt="在线体验"></picture></a> ·
  <a href="https://github.com/cmyk-labs/DayMark/releases/latest/download/DayMark.html"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/nav-download-zh-CN-dark.svg"><img src="assets/readme/nav-download-zh-CN.svg" width="90" height="24" align="absmiddle" alt="下载使用"></picture></a> ·
  <a href="#get-started"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/nav-guide-zh-CN-dark.svg"><img src="assets/readme/nav-guide-zh-CN.svg" width="90" height="24" align="absmiddle" alt="快速开始"></picture></a> ·
  <a href="https://github.com/cmyk-labs/DayMark/releases"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/nav-releases-zh-CN-dark.svg"><img src="assets/readme/nav-releases-zh-CN.svg" width="90" height="24" align="absmiddle" alt="版本更新"></picture></a>
</p>

## DayMark 是什么？

DayMark（日迹）是一款轻量的本地工作记录工具，将工作内容、项目与工时整理在一起。按日期记录每天的工作，按项目回看进展，再将一段时间的记录整理成总结。

整个应用放在一个 `DayMark.html` 文件中，使用桌面版 Chrome 或 Edge 打开即可。无需安装程序或注册账号，记录保存在你选择的本地文件夹中。

<a id="features"></a>

## 项目亮点

- **日常工作记录：** 按日期填写工作内容，支持编号列表、任务框、加粗、高亮、链接与表格；通过关键词搜索和项目筛选找回记录。
- **多项目与跨日事项：** 同一天可以记录多个项目，持续多天的事项可以合并展示，也能按需拆分；同日工时不会因多条记录重复计算。
- **项目管理：** 自定义项目分组，区分进行中、暂停和已结项状态；维护项目介绍与版本记录，回看相关工作。
- **打卡与工时：** 记录上下班时间，设置标准工时与午休扣除规则，支持跨午夜班次；查看每日、每周、每月工时和加班明细。
- **年度回顾：** 用十二个月的日历查看出勤、休假、节假日与周末加班，点击日期即可回到当天记录。
- **阶段汇总与导出：** 按项目或日期整理周报、双周报和自选时段总结；复制或下载 Markdown，也可按范围导出保留合并关系的 Excel。
- **历史与草稿恢复：** 查看和恢复历史版本，异常关闭后找回可恢复的未保存草稿；发现外部修改时提示核对，避免直接覆盖。

界面支持中英文切换、浅色和深色主题。语言切换只改变界面文案，不会翻译你的工作内容或项目名称。

<a id="overview"></a>
<a id="product-overview"></a>

## 界面一览

工作记录、项目、工时和年度总览，四个视图相互关联。截图使用虚构示例数据，随 GitHub 主题切换；点击可查看大图。

<table>
  <tr>
    <td width="50%" align="center">
      <strong>工作记录</strong><br><br>
      <a href="assets/screenshots/work-zh-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/work-zh-dark.png"><img src="assets/screenshots/work-zh-light.png" width="100%" alt="工作记录"></picture></a>
    </td>
    <td width="50%" align="center">
      <strong>项目管理</strong><br><br>
      <a href="assets/screenshots/projects-zh-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/projects-zh-dark.png"><img src="assets/screenshots/projects-zh-light.png" width="100%" alt="项目管理"></picture></a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>工时统计</strong><br><br>
      <a href="assets/screenshots/hours-zh-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hours-zh-dark.png"><img src="assets/screenshots/hours-zh-light.png" width="100%" alt="工时统计"></picture></a>
    </td>
    <td width="50%" align="center">
      <strong>年度总览</strong><br><br>
      <a href="assets/screenshots/year-zh-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/year-zh-dark.png"><img src="assets/screenshots/year-zh-light.png" width="100%" alt="年度总览"></picture></a>
    </td>
  </tr>
</table>

<a id="modes"></a>
<a id="quick-start"></a>
<a id="get-started"></a>

## 快速开始

1. **下载文件。** 下载 [DayMark.html](https://github.com/cmyk-labs/DayMark/releases/latest/download/DayMark.html)，放入一个专用文件夹。
2. **打开并授权。** 使用桌面版 Chrome 或 Edge 打开文件，点击“选择文件夹”，选中放置程序的文件夹并授权。
3. **开始记录。** 确认记录起始日期与上下班规则，双击单元格填写内容。关闭页面前，确认右上角显示“已保存”。

普通使用只需下载 `DayMark.html`，无需下载整个源码仓库，也无需安装 Node.js 或其他依赖。程序会自动在所选文件夹中建立 `daymark-data/`，保存你的记录。

想先试一试？打开[在线体验](https://cmyk-labs.github.io/DayMark/?lang=zh-CN)，无需授权本地文件夹。演示使用示例数据，**刷新后重置**。正式记录请使用桌面版 Chrome 或 Edge 连接本地文件夹。

快捷键、详细设置及旧版升级说明见[快速上手指南](docs/quickstart.md)。

<a id="how-it-works"></a>

## 数据与备份

首次连接后，你的工作文件夹如下：

```text
你的工作文件夹/
├─ DayMark.html       # 主程序，日常打开这个文件
└─ daymark-data/      # 自动创建，保存记录、设置与历史版本
```

数据目录由程序自动管理，无需手动创建或编辑内部文件。

- **保存在哪里？** 记录保存在本地 `daymark-data/` 文件夹中。浏览器缓存仅用于草稿与异常恢复，不能替代已保存的文件。
- **怎样备份或换电脑？** 确认“已保存”并关闭页面，再将 `DayMark.html` 与整个 `daymark-data/` 文件夹复制到另一位置或设备。历史版本可以找回修改前的内容，但不能替代独立备份。
- **导出文件算备份吗？** Excel、Markdown 适合分享和整理，不能替代完整数据目录的备份。

文件结构与恢复机制见[存储说明](docs/storage.md)。

<a id="faq"></a>

## 常见问题

- **手机能用吗？** 可以通过在线演示了解功能；正式读写本地数据需要桌面版 Chrome 或 Edge，手机浏览器不支持这套本地文件夹使用方式。演示数据刷新后重置。
- **怎样升级？** 确认“已保存”并关闭旧页面，先备份整个工作文件夹，再用新版 `DayMark.html` 替换原程序文件，保留完整的 `daymark-data/`。打开新版并按提示重新授权原文件夹，核对已有记录；不要同时用新旧页面编辑。详细步骤见[快速上手](docs/quickstart.md#upgrade)。
- **需要联网吗？** 日常记录可以离线使用。缺少当年的节假日配置时，程序会联网获取公开配置，不发送工作记录；获取失败时按周末规则处理。

<a id="ai-workflow"></a>

## 可选：AI 辅助整理日报

如果你使用 Codex、Claude Code 或 Cursor 等工具，可以让 AI 在你授权的资料范围内核查工作、整理拟稿。**先核查，确认后再发布**；更新请求由 DayMark 页面应用并核验保存结果。使用外部云端 AI 时，提交的资料可能离开本机，请先确认授权范围。

操作步骤见 [AI 日报流程](docs/ai-workflow.md)，个人偏好可参考[配置模板](USER.example.md)。DayMark 本身无需 AI 服务即可使用。

<a id="development"></a>

## 开发

源码仓库的主要目录如下（普通使用不需要这些开发文件）：

```text
DayMark/
├─ DayMark.html         # 可直接使用的单文件应用
├─ assets/              # 品牌图标与展示截图
├─ docs/                # 使用指南与维护文档
│  ├─ quickstart.md     # 首次使用、日常操作、备份与升级
│  ├─ report-style.md   # 日报的内容组织与写作风格
│  ├─ ai-workflow.md    # AI 核查、拟稿确认与更新发布流程
│  ├─ storage.md        # 数据目录、保存机制与历史恢复
│  ├─ development.md    # 源码维护、构建与开发约定
│  └─ testing.md        # 测试环境、回归验证与临时文件管理
├─ test/
│  ├─ stable/           # 开发用源码、工具、回归与合成夹具
│  └─ temp/             # 本地临时产物，不纳入版本管理
└─ package.json         # 开发脚本与测试依赖
```

`test/stable/src/` 存放开发时使用的模块源码。构建命令会将应用模块合并并内嵌到 `DayMark.html` 中，最终交付的是一个可独立运行的 HTML 文件，使用时无需这些开发源码或构建工具。

开发检查需要 Node.js 20+；修改模块后执行以下命令，更新单文件应用并检查一致性：

```bash
npm run build
npm run build:check
npm run check:docs
```

仅修改文档时无需重新构建主程序。安装开发依赖、生成演示版与运行浏览器测试的步骤见[开发规范](docs/development.md)和[测试规范](docs/testing.md)。测试仅使用合成数据，不读取真实记录或私人配置。

<a id="documentation"></a>

## 文档导航

| 想了解什么 | 对应文档 |
| --- | --- |
| 首次使用、快捷键、日常设置与备份 | [快速上手](docs/quickstart.md) |
| 日报怎么写、如何让 AI 协助核查与整理 | [日报风格](docs/report-style.md) · [AI 日报流程](docs/ai-workflow.md) |
| 文件保存、历史恢复与外部更新 | [存储说明](docs/storage.md) |
| 源码构建、测试与参与维护 | [开发规范](docs/development.md) · [测试规范](docs/testing.md) · [协作约定](AGENTS.md) |

<a id="license"></a>

## 许可

由 [CMYK Labs](https://github.com/cmyk-labs) 开发维护，采用 [MIT License](LICENSE)。图标、设计参考与节假日数据来源见[第三方声明](licenses/README.md)，展示素材说明见 [assets/README.md](assets/README.md)。
