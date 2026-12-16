# 长期维护与测试区

模块构建约定见 [开发规范](../../docs/development.md)，专用 Chrome 生命周期与回归执行见 [测试规范](../../docs/testing.md)。

| 子目录 | 职责说明 |
| --- | --- |
| `src/` | 内嵌至 `DayMark.html` 的模块源码（富文本、按月存储、同步合并、统计与筛选、多语言、关于动效）及维护期只读验证模型 |
| `tools/` | 模块构建（支持 `--check`）、文档边界校验、存储只读审计、局部更新投递及专用 Chrome 生命周期管理工具 |
| `regression/` | `npm test -- --list` 可查分组和环境要求，全部基于纯合成夹具、内存句柄或临时 OPFS 运行 |
| `performance/` | 存储与渲染性能基准脚本（通过共享 Chrome 独占租约运行） |
| `fixtures/` | 纯合成测试样本与无业务数据的冻结旧客户端兼容性夹具 |

- 所有测试输出产物统一写入 `test/temp/`（已由 `.gitignore` 排除），不污染 `test/stable/`。
- `src/worklog-layout-graph.js` 与 `src/worklog-cutover-model.js` 为纯观察／校验模型，不内嵌至 `DayMark.html`，也不具备磁盘写入或自动迁移提交能力。
- `regression/cutover-fence-regression.cjs` 验证当前存储引擎的并发围栏行为；`regression/cutover-client-regression.cjs` 结合 [冻结旧客户端夹具](fixtures/pre-cutover-v2/README.md) 验证旧端面对未知清单时的安全阻断与草稿保留。
- 早期综合测试拆分后的完整覆盖映射见 [历史兼容场景覆盖](fixtures/legacy-coverage.md)。
