# 许可证与第三方素材声明

主项目源码与文档基于根目录 [LICENSE](../LICENSE)（MIT License）开源。本目录保留主程序内嵌图标、文档展示素材及界面设计参考的第三方许可证原文与来源说明。

## 1. 主程序内嵌图标：Lucide 0.468.0（含 Feather 来源声明）

- 上游项目：<https://github.com/lucide-icons/lucide>
- 固定版本：<https://github.com/lucide-icons/lucide/tree/0.468.0/icons>
- 许可证全文：[Lucide-ISC.txt](Lucide-ISC.txt)（ISC License）；因部分图标源自 Feather Icons，同步完整保留 [Feather-MIT.txt](Feather-MIT.txt)（MIT License）。
- 内嵌说明：所选线性图标已转换为内嵌 `<symbol>` 写入 `DayMark.html`（无任何运行时外部图标字体或脚本请求），且 `DayMark.html` 图标区域内同步内嵌了版权与许可注释，单独分发 `DayMark.html` 单文件时声明随之完整保留，请勿删除。

## 2. 界面微交互参考：Uiverse 开源归档

- 上游归档：<https://github.com/uiverse-io/galaxy>
- 许可证全文：[Uiverse-MIT.txt](Uiverse-MIT.txt)（MIT License）。
- 参考范围：仅在早期设计阶段参考了输入框焦点层级与提示气泡的视觉思路（`Inputs/alexruix_slippery-snail-18`、`Buttons/vinodjangid07_wonderful-squid-57`、`Tooltips/Cksunandh_afraid-snail-51`）；`DayMark.html` 中的全部样式、组件与无闪烁提示逻辑均为项目原生实现，未引入外部组件代码或脚本。

## 3. 公开法定节假日静态数据源：holiday-cn

- 上游项目：<https://github.com/NateScarlet/holiday-cn>
- 使用边界：当本地连接的业务目录尚无当年中国法定节假日缓存时，`DayMark.html` 会按需拉取该公开仓库的年份静态 JSON 并缓存在本地数据目录中；请求不携带任何用户数据，离线或拉取失败时自动按周末规则降级计算。

## 4. README 导航图标：GitHub Octicons

- 上游项目：<https://github.com/primer/octicons>
- 固定源码版本：[3373ca66](https://github.com/primer/octicons/tree/3373ca66d742139a82ba6cac8e25bde287b79c15/icons)。
- 使用图标：`globe-16`、`eye-16`、`download-16`、`book-16`、`tag-16`，分别用于语言、在线体验、下载、快速开始与版本更新。
- 许可证全文：[Octicons-MIT.txt](Octicons-MIT.txt)（MIT License）。
- 使用范围：保留上游图标形状，调整浅色／深色配色并组合中英文导航标签，保存为 `assets/readme/nav-*.svg`，供 README 展示；不引入主程序运行依赖。
