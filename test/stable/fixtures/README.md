# 固定合成测试夹具

本目录仅存放纯合成测试输入与不含任何个人数据的兼容性源码夹具；严禁放入真实日报、个人配置或测试运行输出。

- [pre-cutover-v2/](pre-cutover-v2/README.md)：保存特定历史节点的已构建客户端源码与 SHA-256 摘要（`provenance.json`），专用于验证旧客户端在遇到更高协议或围栏清单时的安全阻断行为，不得随主程序日常迭代而静默替换。
- `ui-records.cjs`：为富文本（`rich-text-regression.cjs`）与编辑滚动定位（`edit-scroll-regression.cjs`）提供纯合成长文本、四项编号列表与四行跨日项目合并样本。
- `legacy-sample/`：包含四份纯合成早期单文件格式样本（`工作记录数据.json`、`工时.json`、`项目.json`、`节假日.json`），供 `enhancements-regression.cjs` 与只读迁移演练工具 `monthly-realdata-dryrun.cjs` 复用。

其余轻量内存目录夹具内联在对应回归脚本中。调整公共夹具时须同步验证关联回归，确保合并、工时、导出与旧格式升级覆盖不退化。详见 [测试规范](../../../docs/testing.md)。
