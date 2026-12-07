# 品牌与展示资源说明

本目录存放仓库文档与展示所需的静态图标、品牌标识及纯合成界面预览图；主程序 `DayMark.html` 已内嵌运行所需的全部 SVG 图标与内联 Favicon，**运行 `DayMark.html` 不依赖本目录文件**。

## 目录结构

- `logo.svg`：主程序左上角 `#brand` 同源 `32×32` 矢量图标（`width="512" height="512"` 导出尺寸）。
- `logo-512.png`：由 `logo.svg` 渲染导出的 `512×512` 透明背景 PNG 图标。
- `readme/`：中英文 README 共用的浅色／深色品牌标识（`hero.svg`、`hero-dark.svg`），通过 GitHub 主题标记选择对应版本。品牌区布局参照 [ClarityCV](https://github.com/cmyk-labs/ClarityCV)：画布为 `720×220`，README 展示宽度为 `440px`，文字起点为 `x=248`、基线为 `y=137`、字号为 `78`。图标使用 `207×207` 正方形，匹配参考图标高度并保持自身比例；名称取自应用语言词典，图标复用 `logo.svg`。中英文标语使用可选择的正文文本。
- `readme/nav-*.svg`：保留的 GitHub Octicons 导航图标与中英文标签资源，提供浅色／深色版本；当前 README 首屏采用文字链接，不再引用这些资源。来源与许可见[第三方声明](../licenses/README.md)。
- `screenshots/`：由纯虚构合成数据自动渲染生成的中英文、浅色／深色四视图高清界面预览图（`work-*`、`projects-*`、`hours-*`、`year-*`）。

展示图与在线演示共用[合成示例](../test/stable/fixtures/demo-dataset.cjs)，以官网改版、产品调研、内容规划和秋季分享会为虚构场景；其中的日期、工时、工作内容与项目进度均不代表真实业务或本项目开发成果。

## 重新生成命令

- 重新导出品牌图标：运行 `node test/stable/tools/export-logo.cjs`（详见 [测试规范](../docs/testing.md)）。
- 重新生成 README 品牌标识与导航图标标签：运行 `node test/stable/tools/build-readme-assets.cjs`。
- 重新生成纯合成界面截图：先按 [测试规范](../docs/testing.md) 启动专用测试 Chrome，再运行 `node test/stable/tools/build-screenshots.cjs`。
- 截图默认使用 `1920×1200` CSS 像素视口和 `2` 倍像素密度，输出 `3840×2400` 的 16:10 高清图片。可通过 `--viewport=1920x1080 --scale=2` 调整；四个视图保持相同尺寸，在中英文 README 中均以 2×2 排列并保留图间空隙。截图仅访问隔离的合成演示页面，其他网络请求被拦截。
