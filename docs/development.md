# 开发与构建规范

遵守 [协作约定](../AGENTS.md)。`DayMark.html` 是唯一运行入口，直接在桌面 Chromium 打开。Node.js、Playwright、`test/`、`docs/`、`USER.md` 和 `package.json` 仅在开发或协作时使用。保留内嵌的 JS、CSS、SVG 和许可声明，不引入外部脚本、CDN 或运行时服务。

## 1. 定位改动并构建

先定位源文件。修改生成区对应源码后在仓库根目录运行 `npm run build`，用 `npm run build:check` 只读校验内嵌一致性。单项构建工具位于 `test/stable/tools/`，支持 `--check`。直接修改生成区会被下一次构建覆盖。

| 源文件 | 模块职责 | 修改后执行 |
| --- | --- | --- |
| `test/stable/src/worklog-rich.js`、`worklog-rich.css` | 富文本数据模型、工具栏编辑器与样式 | `build-rich.cjs` |
| `test/stable/src/worklog-monthly.js`、`worklog-monthly-controller.js` | 按月不可变对象存储引擎、按需加载、统计索引与草稿管理 | `build-monthly.cjs` |
| `test/stable/src/worklog-sync.js`、`worklog-sync-controller.js` | 外部局部更新请求校验、三方合并与回执协调 | `build-monthly.cjs` |
| `test/stable/src/worklog-i18n.js`、`worklog-language-ui.js`、`src/i18n/*.json` | 显式多语言绑定 API、原位语言切换与分域中英词典 | `build-i18n.cjs` |
| `test/stable/src/worklog-about.js`、`worklog-about.css` | 关于弹窗局部交互动效与销毁生命周期（不接触业务数据） | `build-about.cjs` |
| `test/stable/src/worklog-assistant.js`、`worklog-assistant.css` | 统计工作区、筛选、模板、按范围预览、快照差异和备份核验 | `build-monthly.cjs` |
| `test/stable/src/worklog-layout-graph.js` | 只读存储布局引用图分析模型（维护验证用，不内嵌） | `layout-graph-regression.cjs` |
| `test/stable/src/worklog-cutover-model.js` | 切换围栏状态与字节观察模型（维护验证用，无 I/O、不内嵌） | `cutover-model` / `cutover-bytes` 回归 |
| `DayMark.html` 非生成区 | 顶层布局、核心表格／项目／工时视图及内置 XLSX 导出 | 直接修改并按影响域回归验证 |

- 候选构建可通过环境变量 `WORKLOG_BUILD_HTML` 指定输出目标文件；回归测试可通过 `WORKLOG_TEST_SOURCE` 指定待测候选 HTML，两者职责独立、互不替代。根目录主程序入口必须保持唯一（`DayMark.html`）。
- 仅整理外部文档且未改动源码时，无需重跑构建或递增程序版本号。

### 展示层双语约束

- **唯一语言切换入口**：仅保留左下侧栏底部 `.sidebar-foot` 内的单个 `#languageToggle` 按钮；窄屏保留该原 DOM 节点，不在页面标题栏或弹窗内复制入口。原生模态弹窗打开期间侧栏处于 `inert` 状态，用户先关闭弹窗再切换语言。
- **默认中文、纯偏好属性**：首次打开默认简体中文（`zh-CN`），不按操作系统语言自动跳转。切换语言仅更新浏览器本地偏好，不产生业务数据新版本，也不改变时区、法定节假日来源或工时计算规则。
- **显式词典绑定**：系统界面文案全部通过显式 key 绑定，绝不按渲染字符串反查翻译词典；用户填写的正文、项目／分组名称、自定义节假日及内部存储协议字段绝不自动翻译。
- **无损原位刷新**：切换语言时原位更新系统文本与无障碍属性，不刷新页面、不重建已打开弹窗、不中断正在编辑的单元格，完整保留输入法合成态（IME）、焦点、文本选区、撤销栈与滚动位置。
- **异步导出语言冻结**：导出 Excel 或 Markdown 文件时，文件名与表头语言冻结在点击导出的瞬间；异步加载历史月份期间若切换界面语言，后续弹出的提示使用当前界面语言，互不覆盖。
- **单复数与参数校验**：英文支持 `{count} {count|record|records}` 显式单复数语法，中英词典 key 与参数集合在构建时强制做对称性校验。

### 应用版本元信息

- `DayMark.html` 头部 `<meta name="daymark-version">` 与 `<meta name="daymark-release-date">`（以及 `package.json` 的 `version`）记录当前应用版本，遵循语义化版本 `v主版本.次版本.修订号`（兼容修复递增修订号，向后兼容新特性递增次版本，破坏性变更递增主版本）。
- 版本号在候选回归验证前确定，验证通过后不临时篡改时间戳破坏字节一致性；应用版本不等于业务存储协议版本。

## 2. 验证与交付

- 修改前查看相关差异和调用方，保留工作区内用户已有改动。改动尽量聚焦，检查最终差异中生成物与源文件是否对应。
- 按 [测试规范](testing.md) 选取相关验证。涉及存储、同步、数据兼容、恢复或业务语义时先核对 [存储规范](storage.md)，特别是日期边界、跨月合并、工时冻结与并发保护。
- 日常使用见 [快速上手](quickstart.md)。调整日报协作时分别维护 [表达与指标](report-style.md) 和 [核查与发布](ai-workflow.md)。命令和约束只在所属分册维护，避免重复粘贴和堆积历史过程。

## 3. 公开仓库边界

| 路径范围 | 版本管理策略 |
| --- | --- |
| `DayMark.html`、`LICENSE`、`package.json`、`README.md`、`README.zh-CN.md`、`AGENTS.md`、`USER.example.md`、`.github/`、`assets/`、`licenses/`、`docs/` | 纳入 Git 版本管理 |
| `test/stable/` | 长期维护区（源码、构建／审计／发布工具、纯合成回归与夹具），纳入版本管理 |
| `USER.md`、`daymark-data/`、`test/temp/`、`node_modules/` 及本地备份或私人草稿 | 本地私有／临时内容，由 `.gitignore` 严格排除 |

- 按上表白名单逐项暂存，执行 [Git 与隐私检查](../AGENTS.md)。核对提交身份适合公开，勿在报告中暴露身份信息。`.gitignore` 不会自动解绑已被跟踪的文件或清除历史记录。检查未跟踪文件、新增二进制素材及暂存差异。保留 Git 回退路径，不建立仓库内代码备份目录。
- **许可证完整性**：整项目开源协议见根目录 [LICENSE](../LICENSE)（MIT），内嵌图标及参考来源声明保留在 `DayMark.html` 注释与 [licenses/README.md](../licenses/README.md) 中，请勿移除。

## 4. 版本发布

1. **核对范围**。从上一个正式 GitHub Release 到候选版本审阅全部提交。`npm run release:review` 只读查询本仓库公开的 `releases/latest` 跳转，按对应本地标签列出至 HEAD 的提交和文件差异，再检查说明。离线时可用 `npm run release:review -- v1.1.9` 显式提供已核实的上版标签。还要核对暂存和未提交差异，不能把本地中间版本当作已发布版本。
2. **撰写说明**。每版维护 `docs/releases/vX.Y.Z.md`。先简体中文、再英文，分别写明版本、用户收益、对应版本的程序和校验文件下载链接。按实际变化选写新增、改进、修复，小版本可合并。两种语言均交代升级与数据兼容、验证范围与已知限制。文末保留从上一正式版到本版的完整比较链接。不要粘贴提交日志、内部排查过程、未验证承诺或隐私信息。
3. **复核候选**。运行 `npm run check:release`、`npm run check:docs` 和相关回归，对照最终候选检查两种语言、下载目标、升级风险与验证证据。首次起草前若上一步提示缺稿，写好后重跑。程序和说明一起交用户验收。
4. **区分本地与发布**。未获明确授权不创建或推送标签、不发布、不改历史 Release。推送版本标签会触发 `.github/workflows/release.yml`。工作流核对版本和上版基准，验证构建、文档和离线回归后读取该版 Markdown，附加 `DayMark.html` 和 `SHA256SUMS.txt`。发布后需核对页面、下载文件与校验值，不能用本地检查代替。

### 签名更新与隐私验收

- 更新模块由 `test/stable/tools/build-update.cjs` 内嵌 `worklog-update.js` 和 `worklog-update.css`，字典为 `src/i18n/update.json`。开发副本不含发布密钥，不接受在线安装。正式版仅在发布构建时绑定公钥和程序指纹。指纹使用原 HTML 字节，计算时将自身 64 位十六进制字段置零。
- 首次发布前，在 GitHub 的 `daymark-release` 受保护环境配置 P-256 签名密钥。Secret `DAYMARK_UPDATE_SIGNING_KEY` 使用 PKCS#8 PEM，变量 `DAYMARK_UPDATE_PUBLIC_KEY` 使用对应 SPKI DER 的标准 Base64。建议限制环境为已审核的版本标签，启用人工审核。密钥由维护者在受保护环境生成和备份，不放入工作树、日志、对话、发布文件或测试。后续版本沿用同一密钥，切换密钥需另行设计信任迁移或提示手动安装。
- 每次发布更新 `test/stable/fixtures/update-summary.json` 中的版本、双语要点和迁移标志。需要迁移时将 `requiresMigration` 设为 `true`，客户端仅提供手动下载。签名步骤同时检查标签、摘要版本、公私钥配对。配置缺失或验证失败时终止发布。使用 Node 原生 ECDSA P-256 / SHA-256，对原始 UTF-8 清单签名，签名为 64 字节 IEEE P1363。
- Release 附件包含唯一运行文件 `DayMark.html`、`SHA256SUMS.txt`、`latest.json` 和 `latest.sig`。Pages 部署仅复制最新正式 Release 的更新附件，主分支演示包不作为升级来源。需允许发布工作流部署 Pages，核查 Pages 环境保护规则。部署后检查清单签名、版本和文件摘要，并从上一签名版试升级。签名版与源码 HTML 的公钥、指纹字段不同。
- `npm run check:docs` 同时执行 `npm run check:privacy`。可在已忽略的 `local/privacy-terms.txt` 每行写一个仅本地使用的敏感词，空行和以 # 开头的行忽略。规则检查工作树、暂存差异与候选文件，不输出命中正文。仍须人工检查截图、文件名、提交说明和历史差异。
