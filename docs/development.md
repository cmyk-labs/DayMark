# 开发与构建规范

修改代码或整理文档前先读 [AGENTS.md](../AGENTS.md)；涉及存储、同步或恢复时必读 [存储规范](storage.md)；运行或编写测试前必读 [测试规范](testing.md)。

## 1. 交付边界

- **单文件零运行时依赖**：始终保持根目录 `DayMark.html` 单文件交付，双击即可在桌面 Chromium 浏览器运行，全部运行时 JS、CSS 与 SVG 图标内嵌。禁止改造成依赖 Node.js 服务端、外部 CDN 脚本或打包器运行时的前后端项目。
- **开发期与运行期解耦**：`package.json`、Node.js 与 Playwright 仅用于源码模块构建、静态校验与自动化测试；`test/`、`docs/`、`USER.md` 均不是 `DayMark.html` 的运行依赖。
- **版本控制与数据隔离**：通过 Git 管理代码变更与历史回退，不在仓库内依赖本地备份文件夹；开发与测试全过程严禁连接、读写或污染本地真实 `daymark-data/` 目录。

## 2. 源码模块与构建入口

`DayMark.html` 由主控制器骨架与 `test/stable/src/` 下的模块化源码组合而成。修改模块化功能时必须先改 `test/stable/src/` 对应源文件，再运行构建脚本同步内嵌，**切勿只改 `DayMark.html` 中的生成区块**（否则下次构建会被覆盖）：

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

在仓库根目录执行构建或一致性检查：

```bash
# 重新构建全部内嵌模块（或单独运行某一个 build-*.cjs）
npm run build
# 等价单步命令：
node test/stable/tools/build-rich.cjs
node test/stable/tools/build-monthly.cjs
node test/stable/tools/build-i18n.cjs
node test/stable/tools/build-about.cjs

# 仅校验 DayMark.html 内嵌区块是否与源码完全一致（各脚本均支持 --check 参数，不写文件）
npm run build:check
```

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

## 3. 开发修改流程

1. **明确边界**：阅读对应规范与源码实现，确认本次改动范围、不改动事项与受影响模块。
2. **保持工作区可追溯**：在干净的 Git 状态或独立分支上开发，同步维护 `test/stable/src/*` 与 `DayMark.html` 生成区块，运行 `npm run build:check` 确认无源码漂移。
3. **分层定向验证**：按 [测试规范](testing.md) 风险分级选择最小充分回归集合——样式微调先核对中英文桌面／窄屏截图与布局回归；涉及存储、草稿、同步或合并逻辑时必须完整执行存储基础回归集。禁止通过移除锁、跳过 SHA-256 或屏蔽冲突提示来让测试“变绿”。
4. **交付前检查**：确认无外部运行时依赖引入、第三方许可声明完整、`npm run check:docs` 通过，且未残留无用临时文件。

## 4. 文档分工与维护原则

| 主题 | 唯一权威文档 |
| --- | --- |
| AI 协作总入口与安全底线 | [AGENTS.md](../AGENTS.md) |
| 普通用户安装与日常操作 | [quickstart.md](quickstart.md) |
| 默认日报结构与指标口径 | [report-style.md](report-style.md) |
| AI 核查、拟稿确认与局部请求发布 | [ai-workflow.md](ai-workflow.md) |
| 按月存储协议、校验、同步与容灾 | [storage.md](storage.md) |
| 模块源码、构建与版本发布边界 | 本文件（`development.md`） |
| 专用 Chrome 生命周期、回归套件与产物清理 | [testing.md](testing.md) |
| 本地个人偏好、项目路径与授权表 | 根目录可选 `USER.md`（模板 [USER.example.md](../USER.example.md)） |

- 单一职责维护：完整浏览器测试命令只写在 `testing.md`，其他文档通过相对链接引用，避免多处复制导致失步。
- 规范文档只描述当前有效的架构、命令与约束，不堆砌单次任务的过程流水、临时 PID 或历史排查记录。

## 5. 版本管理与开源发布检查

| 路径范围 | 版本管理策略 |
| --- | --- |
| `DayMark.html`、`LICENSE`、`package.json`、`README.md`、`README.zh-CN.md`、`AGENTS.md`、`USER.example.md`、`.github/`、`assets/`、`licenses/`、`docs/` | 纳入 Git 版本管理 |
| `test/stable/` | 长期维护区（源码、构建／审计／发布工具、纯合成回归与夹具），纳入版本管理 |
| `USER.md`、`daymark-data/`、`test/temp/`、`node_modules/` 及本地备份或私人草稿 | 本地私有／临时内容，由 `.gitignore` 严格排除 |

- **白名单与防泄露红线**：严禁把真实日报记录、真实项目名称、私人配置、本机绝对路径或未脱敏截图写入测试脚本、夹具、文档或 Git 提交记录，也严禁使用 `git add -f` 强行提交被忽略文件。`.gitignore` 不会自动解绑已被 `git add` 跟踪的文件，也无法擦除历史 commit 中的敏感信息；每次提交与推送至远端 Git 仓库前，必须通过 `git status`、`git diff` 及 `node test/stable/tools/check-docs.cjs` 逐项核查，并检查 `git config user.name`／`user.email` 符合公开预期。
- **许可证完整性**：整项目开源协议见根目录 [LICENSE](../LICENSE)（MIT），内嵌图标及参考来源声明保留在 `DayMark.html` 注释与 [licenses/README.md](../licenses/README.md) 中，请勿移除。
