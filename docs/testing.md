# 测试规范

## 1. 根据改动选择验证范围

先定义一个可观察的结果，再选能证实它的检查。不同风险叠加，修复后重跑受影响用例。全部使用合成数据、固定时钟、内存句柄或临时 OPFS。开发和验证禁止连接真实 `daymark-data/`、读取私人配置或使用个人浏览器。

| 改动 | 从这里开始 | 验收要点 |
| --- | --- | --- |
| 仅公开文档 | `npm run check:docs` | 规则、检查器或忽略项变化时加 `npm run test:docs`，复核负例 |
| 构建和工具 | `npm run build:check`、`npm test -- offline` | 生成区一致，旧命令兼容。改浏览器入口再跑 `chrome-reuse` 和混合组 |
| 界面、导航和编辑 | 选具体脚本或 `shell`、`brand`、`editor`、`calendar`、`projects`、`hours` | 核对相关中英文、浅深色、桌面及窄屏截图（如 1440、390、320px）。检查遮挡、溢出、定位、焦点、选区、滚动与撤销 |
| 统计、查漏、模板、任务、备份和历史比较 | `assistant` | 用合成记录核对读取范围、原文保留、汇总和失败提示。涉及保存或恢复加跑存储组 |
| 多语言和导出 | 选 `i18n` 组或相关单项 | 原位切换、输入保护、导出语言冻结和文件内容 |
| 存储、同步、目录连接、迁移、兼容、草稿或恢复 | **必跑 `npm test -- storage`** | 6 项基础回归全部通过。按涉及面补 `compat`、`publish`、`assistant` 或其他相关脚本 |

修改主程序还需 `npm run build:check`。不确定影响范围时扩大验证。失败先辨别代码、夹具或过时的交互约定，禁止削弱断言、绕过锁、校验或冲突保护。合并、替换回归时按 [历史兼容场景](../test/stable/fixtures/legacy-coverage.md) 核对等效覆盖。合成 IME 事件无法证明真实输入法体验，内存和 OPFS 无法证明物理断电恢复。

## 2. 在仓库根目录运行

Node.js 20+ 和 Git 即可执行以下命令。`--list` 只预览，输出测试短名、所属组和整批是否需要专用 Chrome。完整文件名仍可用，组合按首次出现顺序去重，未知选择会在执行前报错。

```bash
npm test -- --list
npm test -- --list storage assistant
npm test -- offline
npm test -- docs test-layout test-source
```

`offline` 覆盖纯 Node 回归，CI 还单独运行双语布局夹具编译检查。`npm test` 不加参数仍串行执行全部回归，需要专用 Chrome。新增脚本放在 `test/stable/regression/<短名>-regression.cjs`，短名用小写字母、数字和连字符。默认按浏览器用例处理，确认无需浏览器后再加入 [运行器](../test/stable/tools/run-regressions.cjs) 的 `offline` 清单。分组以运行器为准，新增单项无需修改文档清单。

### 专用 Chrome

本地仅浏览器测试需要 Google Chrome 和 Playwright。安装开发依赖用 `npm install`（可设置 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`）。支持 `WORKLOG_CHROME_PATH` 和 `WORKLOG_PLAYWRIGHT_PATH`。客户端与管理器的 Playwright 版本必须一致。不回退 Edge，不接管用户窗口。

```bash
npm run browser:status
# 已有健康实例则复用。仅在未启动且无异常锁时启动
npm run browser:start
# 以下按需选用，串行执行
npm test -- storage
npm test -- assistant rich-text
npm test
# 本轮启动的实例在测试结束且无活跃租约时停止
npm run browser:stop
```

管理器默认无头，使用系统临时目录中的独立空白 Profile。可见调试用 `node test/stable/tools/test-browser-server.cjs start --headed`。连接异常先核对进程状态与 `test/temp/.browser-runtime/server.log`，禁止盲目删锁或全局强杀 Chrome。`instance.json` 含管理令牌，仅限管理器与客户端读取。

浏览器脚本通过 `test/stable/tools/test-browser.cjs` 连接，每个测试用独立 Context。`finally` 释放租约和上下文，保留共享主进程。禁止自行 `launch`、`launchServer` 或 `launchPersistentContext`。`test/stable/performance/` 两项基准申请独占租约（`exclusive: true`），与其他测试分开运行。

```js
const { connectTestBrowser } = require('../tools/test-browser.cjs');
const browser = await connectTestBrowser();
try {
  const context = await browser.newContext();
  // 仅注入合成夹具，执行操作并断言。
} finally {
  await browser.close();
}
```

## 3. 结果、候选文件与清理

- `test/` 仅保留受控的 [stable](../test/stable/README.md) 和忽略的 `temp`。`paths.cjs` 默认定位根目录 `DayMark.html`。验证候选副本用 `WORKLOG_TEST_SOURCE`，与构建输出 `WORKLOG_BUILD_HTML` 分开。
- 运行器显示本轮 `test/temp/run-regressions/<运行标识>/artifacts/`，逐项写入 `results.json` 和各脚本的 `run.log`。单跑脚本按脚本名隔离。`WORKLOG_TEST_OUTPUT` 可指定本轮专属临时输出目录。失败先看对应日志，检查是否超时或租约异常，报告实际执行范围。
- 交付前仅清理本轮无用的截图、旧日志和候选副本。保留必要诊断，禁止清空 `test/temp/`、删除其他任务材料或运行中的管理状态。
- `npm run check:docs` 离线检查公开文档、相对链接、命令、关键条款、路径及 Git 忽略规则。工具不会判断业务事实或替代人工隐私审查。
- 发布检查用 `npm run check:release`，无需网络或浏览器。改发布工具或说明规范时运行 `npm run test:docs`，覆盖缺稿、版本错配、单语缺失和附件链接错误。基准查询及验收步骤见 [发布流程](development.md)。

## 4. AI 补日报流程验收矩阵

发布器与三方合并逻辑由自动化回归覆盖，而事实核查准确度与授权边界遵守仍需人工审阅：

| 验证场景（均使用合成数据） | 期望行为 | 验证方式 |
| --- | --- | --- |
| 首次整理日报且本地不存在 `USER.md` | AI 主动询问配置方式，已有选择不重复问。跳过时使用默认风格，不建文件，未知路径或授权先问清 | 文档检查／协作走查 |
| `USER.md` 仅覆盖单条长度偏好 | 仅调整表达详略，编号、加粗标题、分母口径与安全底线保持有效 | 合成拟稿检查 |
| `USER.md` 列出项目目录但标明“未授权” | 仅视作位置说明，未经确认不读取该目录内容 | 权限边界走查 |
| 拟稿尚未获用户确认 | 不向 `inbox/` 写入任何待应用请求文件 | 流程与目录检查 |
| 默认 `1. 标题：正文` 纯文本输入 | 不混入 HTML 标签，页面应用后自动生成加粗标题且纯文本一致 | `docs`／`rich-text` 回归 |
| 同日多项目新增或混合更新 | 保持稳定 `rowId` 与 `beforeRows` 顺序，并发结构变化时拒绝盲目合并 | `publish-update`／`multi-record-navigation` 回归 |
| 源清单或月份 SHA-256 不一致 | 发布器与页面均拒绝执行，不伪造版本 | `storage-tools`／`monthly` 回归 |
| 状态为 `pending` 或 `skipped` | 如实汇报待应用或已跳过，绝不宣称“已正式保存” | 状态判定核对 |
| 用户同期打卡或编辑其他记录 | 三方合并无损保留用户同期合法改动，同处冲突交由用户裁决 | `monthly-sync`／`monthly-conflict-baseline` 回归 |

### 发布候选与更新验收

- `npm test -- release-integrity program-update demo-build` 依次核对发布清单、安装流程和双语示例。用专用 Chrome 拦截网络，用合成数据验证版本变化、下载损坏、迁移提示、备份和写入失败恢复，不访问真实站点或用户目录。
- 本地 HTML 测试使用合成文件句柄验证失败恢复，另在隔离的浏览器私有存储中验证原生独占写入和回读。两者不能代替用户实际授权。正式发布前另用空白工作目录在桌面 Chrome 和 Edge 核对目录权限、更新后重载、被拒时的手动下载与旧程序恢复。
- 公开前检查工作树和暂存内容，人工核对双语截图中的项目名称、日期与工时都来自合成演示数据。隐私检查只处理候选文件，已发布历史和图片内容仍需单独复核。
