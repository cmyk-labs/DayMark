# 测试规范

本文件是唯一完整的测试操作规范，涵盖测试依赖、专用 Chrome 生命周期、合成数据隔离、回归选择及临时产物清理。日常使用 `DayMark.html` 不需要任何测试依赖；代码修改规范见 [开发规范](development.md)。

## 1. 基本原则与环境依赖

- **纯合成数据隔离**：所有固定回归与性能基准均使用 100% 虚构的合成夹具、固定时钟、内存目录或浏览器临时 OPFS；严禁读取真实 `daymark-data/`、禁止把真实日报或真实项目名拷入测试脚本／夹具（`test/stable/`），也不绑定个人浏览器配置目录。
- **真实缺陷优先排查**：测试失败时先区分程序回归、夹具前提变化与过时界面契约；严禁盲目照抄错误输出改断言、删除有效检查或跳过冲突保护来伪造“全绿”。
- **重构测试需保留等效覆盖**：调整或合并历史测试脚本前，须核对 [兼容场景覆盖](../test/stable/fixtures/legacy-coverage.md) 确保有效业务断言不丢失。
- **本地依赖**：需要 Node.js（>= 20）、本地安装的 Google Chrome 以及 `playwright` NPM 包。在仓库根目录执行 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install` 即可安装开发依赖（`test/stable/tools/playwright.cjs` 优先按标准 Node 模块解析，也支持通过环境变量 `WORKLOG_PLAYWRIGHT_PATH` 显式指定路径；服务端与客户端 Playwright 版本不一致时拒绝连接）。仅运行静态文档检查与纯 Node 发布器／审计回归无需启动浏览器。

## 2. 专用 Chrome 生命周期管理

浏览器回归测试**只允许连接项目管理器启动的专用 Google Chrome 共享实例**（通过 `test/stable/tools/test-browser.cjs` 申请租约），禁止单个测试脚本自行启动浏览器、回退 Microsoft Edge 或接管用户日常使用的浏览器窗口与个人 Profile。

在仓库根目录执行：

```bash
# 1. 查看专用 Chrome 状态；若已有健康实例可直接复用
node test/stable/tools/test-browser-server.cjs status

# 2. 确认未启动且无遗留异常锁时，启动专用无头 Chrome
node test/stable/tools/test-browser-server.cjs start

# 3. 运行单个回归脚本（只连接共享实例，不自行启动浏览器）
node test/stable/regression/hours-workbench-regression.cjs

# 4. 串行运行 test/stable/regression/ 下全部回归套件（或传入指定脚本名列表）
node test/stable/tools/run-regressions.cjs
node test/stable/tools/run-regressions.cjs hours-workbench-regression.cjs persistence-regression.cjs monthly-sync-regression.cjs

# 5. 测试全部结束后显式停止专用 Chrome（仍有活跃租约时会安全拒绝）
node test/stable/tools/test-browser-server.cjs stop
```

- 管理器默认以无头（headless）模式启动，并使用系统临时目录下的独立空白 Profile。如需调试可见窗口，先在无活跃测试时执行 `stop`，再运行 `start --headed`。
- 管理器自动探测 Windows、macOS 与 Linux 的标准 Google Chrome 安装路径；若安装在自定义位置，可在启动前设置环境变量 `WORKLOG_CHROME_PATH`（仅支持 Google Chrome，不回退 Edge）。
- 遇到连接超时、遗留 `instance.json` 或陈旧锁时，先核查 `test/temp/.browser-runtime/server.log` 与进程状态，**禁止盲目删锁或执行全局强杀所有 Chrome 进程的命令**（以免误关用户正在使用的日常浏览器）。

## 3. 单项测试连接编写约定

`test/stable/regression/` 下的浏览器测试统一按以下模式连接与释放租约：

```js
const { connectTestBrowser } = require('../tools/test-browser.cjs');
const browser = await connectTestBrowser();
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    acceptDownloads: true
  });
  const page = await context.newPage();
  // 在隔离的合成环境中执行交互与断言；
  // 同一用例的多窗口并发竞争放在同一 context，不同测试脚本使用各自独立的 context。
} finally {
  await browser.close();
}
```

- 此处的 `await browser.close()` 会自动清理当前连接创建的 Context 并归还租约，**不会关闭共享的 Chrome 主进程**；切勿省略 `finally` 中的 `browser.close()`，也禁止直接调用 `chromium.launch()`、`launchServer()` 或 `launchPersistentContext()`。
- 不同测试连接的 Cookie、localStorage、IndexedDB、OPFS 与权限彼此隔离。

## 4. 按改动风险选择回归范围

### 分层验证策略

- **样式、字号、配色与局部排版**：先检查中英文、浅深色及桌面／窄屏（如 `1440px`、`390px`、`320px`）关键截图，再运行受影响的布局与组件回归，无需每次重跑全量存储套件。
- **导航、编辑交互与多语言绑定**：覆盖受影响视图、原位语言切换、日期跳转，以及焦点／选区／滚动位置／撤销栈保护；同步运行 `npm run build:check`。
- **存储引擎、目录连接、外部同步与草稿恢复**：必须执行下述存储基础回归集，不得以界面抽查替代。
- 候选稳定后集中执行定向回归；若后续修复改动了已测代码，须重跑受影响用例。界面改动不能仅看断言通过，必须人工核查生成的截图无遮挡、裁切或溢出。

### 存储类必跑基础集与分域映射

凡涉及存储、同步、迁移兼容或草稿恢复的修改，至少运行：

```bash
node test/stable/regression/monthly-regression.cjs
node test/stable/regression/monthly-sync-regression.cjs
node test/stable/regression/publish-update-regression.cjs
node test/stable/regression/monthly-conflict-baseline-regression.cjs
node test/stable/regression/persistence-regression.cjs
node test/stable/regression/reliability-regression.cjs
```

其余功能域按需组合对应回归（文件名格式为 `test/stable/regression/<短名>-regression.cjs`）：

| 功能范围 | 对应回归脚本（短名） |
| --- | --- |
| 日历连续行、合并拆分、富文本与编辑滚动 | `calendar-split`、`rich-text`、`edit-scroll`、`enhancements` |
| 同日多项目行、局部发布与分组请求 | `multi-record-navigation`、`publish-update`、`publish-project-groups`、`project-group-update` |
| 年度总览、迷你日历与定位高亮 | `year-project`、`year-calendar`、`year-day-highlight` |
| 打卡、工时核算、汇总弹窗与窄屏卡片 | `hours-workbench`、`hours-summary`、`actual-workdays`、`hours-dialog`、`hours-dialog-proportion`、`hours-eight`、`hours-pointer-tip` |
| 项目工作区、行内卡片、右键菜单与提示气泡 | `project-workbench`、`project-inline-card`、`project-context-menu`、`project-filter`、`project-group-toggle`、`project-list-alignment`、`project-list-style`、`project-navigation`、`project-default-width`、`project-tool-tip`、`three-tooltips` |
| 顶部与侧栏布局、标题栏、使用说明与关于弹窗 | `fixed-layout`、`work-table-layout`、`header-tools-order`、`page-heading`、`archive-toggle`、`sidebar-help`、`sidebar-language-layout`、`about-brand`、`about-effects`、`about-streak-restart`、`brand-assets` |
| 多语言词典、原位切换、布局无溢出与导出冻结 | `i18n-core`、`i18n-api`、`i18n-export`、`i18n-export-content`、`i18n-async-export`、`rich-i18n`、`bilingual-ui`、`bilingual-layout` |
| 目录初始化、旧布局兼容、只读审计与围栏模型 | `connection`、`english-root`、`file-entry`、`storage-layout-migration`、`storage-tools`、`storage-audit`、`layout-graph`、`cutover-model`、`cutover-bytes`、`cutover-fence`、`cutover-client` |
| 统计工作区、查漏提示、任务筛选、模板插入、筛选导出、汇总编辑保护、历史局部恢复、备份验证 | `assistant`（合成内存目录，模拟剪贴板失败） |
| 构建／测试入口解析与文档边界 | `test-layout`、`test-source`、`chrome-reuse`、`docs` |

测试主程序默认由 `test/stable/tools/paths.cjs` 唯一定位根目录 `DayMark.html`；验证未发布的候选副本时通过 `WORKLOG_TEST_SOURCE` 指向候选路径。注意：脚本合成的 `CompositionEvent` 仅验证输入法事件保护分支，不等同于操作系统真实输入法候选窗体验；内存句柄与临时 OPFS 测试也不等同于物理磁盘断电恢复。

## 5. 性能基准、输出目录与排错

- `test/stable/performance/` 下的 `monthly-performance.cjs` 与 `performance-benchmark.cjs` 会向管理器申请独占租约（`exclusive: true`），有其他测试并发时拒绝执行，确保计时不受干扰。
- 各回归脚本默认通过 `paths.cjs` 将日志与截图写入 `test/temp/<脚本名>/<运行时间戳-随机后缀>/artifacts/`（也可通过 `WORKLOG_TEST_OUTPUT` 显式指定目录），不污染 `test/stable/`。
- 专用 Chrome 运行状态存放在 `test/temp/.browser-runtime/`：其中 `instance.json` 含本机 `127.0.0.1` 管理端口与会话令牌，仅限本地管理器和租约客户端读取，切勿粘贴进公开报告或提交入库。

## 6. AI 补日报流程验收矩阵

发布器与三方合并逻辑由自动化回归覆盖，而事实核查准确度与授权边界遵守仍需人工审阅：

| 验证场景（均使用合成数据） | 期望行为 | 验证方式 |
| --- | --- | --- |
| 本地不存在 `USER.md` | 自动采用默认日报风格，对未知路径／授权先询问不盲读 | 文档检查／协作走查 |
| `USER.md` 仅覆盖单条长度偏好 | 仅调整表达详略，编号、加粗标题、分母口径与安全底线保持有效 | 合成拟稿检查 |
| `USER.md` 列出项目目录但标明“未授权” | 仅视作位置说明，未经确认不读取该目录内容 | 权限边界走查 |
| 拟稿尚未获用户确认 | 不向 `inbox/` 写入任何待应用请求文件 | 流程与目录检查 |
| 默认 `1. 标题：正文` 纯文本输入 | 不混入 HTML 标签，页面应用后自动生成加粗标题且纯文本一致 | `docs`／`rich-text` 回归 |
| 同日多项目新增或混合更新 | 保持稳定 `rowId` 与 `beforeRows` 顺序，并发结构变化时拒绝盲目合并 | `publish-update`／`multi-record-navigation` 回归 |
| 源清单或月份 SHA-256 不一致 | 发布器与页面均拒绝执行，不伪造版本 | `storage-tools`／`monthly` 回归 |
| 状态为 `pending` 或 `skipped` | 如实汇报待应用或已跳过，绝不宣称“已正式保存” | 状态判定核对 |
| 用户同期打卡或编辑其他记录 | 三方合并无损保留用户同期合法改动，同处冲突交由用户裁决 | `monthly-sync`／`monthly-conflict-baseline` 回归 |

## 7. `test/` 目录分区与临时产物清理

`test/` 严格固定为 `stable` 和 `temp` 两个一级子目录（由 `test-layout-regression.cjs` 与 `check-docs.cjs` 强制校验）：

- `test/stable/`：受版本管理的源码（`src/`）、工具（`tools/`）、固定回归（`regression/`）、性能测试（`performance/`）与纯合成夹具（`fixtures/`）。
- `test/temp/`：本地临时工作区（已由 `.gitignore` 排除），含测试运行产物、`.browser-runtime/` 管理状态、`reviews/` 日报核查草稿及 `reports/` 本地任务记录。

**清理原则**：一轮开发或核查任务交付前，应按具体任务子目录及时清理无后续用途的中间截图、旧轮次运行日志与候选 HTML 副本，避免 `test/temp/` 无限膨胀；切勿在专用 Chrome 仍在运行时粗暴清空整个 `test/temp/`（以免破坏 `.browser-runtime/` 锁文件）。

## 8. 静态文档与开源边界检查

无需启动浏览器，在仓库根目录需要本地 Node.js 和 Git 即可运行：

```bash
node test/stable/tools/check-docs.cjs
```

该工具离线校验必需公开文档、标题格式、相对链接可达性、文档内命令路径存在性、关键安全条款完整性、个人路径／私有环境特征拦截，并通过临时 Git 索引验证 `.gitignore` 对私有文件（`USER.md`、`daymark-data/`、`备份/`、`test/temp/` 等）与公开文件（`DayMark.html`、`LICENSE`、`package.json`、`docs/` 等）的忽略规则完全准确。
