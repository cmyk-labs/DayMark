# 历史兼容场景覆盖

早期单文件综合测试已按模块拆分为 `test/stable/regression/` 下的独立固定回归，全部采用纯合成数据运行。重构测试时按本表核对等效覆盖，不丢失核心业务断言：

| 核心业务场景 | 承接的固定回归脚本（`<短名>-regression.cjs`） |
| --- | --- |
| 未注入业务目录时的空白页引导、连接提示与零报错启动 | `connection`、`english-root` |
| 项目关联记录默认收起、分页展开、排序、同日多行顺序与工作簿导出 | `project-workbench` |
| 项目重命名引用同步、富文本简介保留、键盘确认／取消与撤销 | `project-workbench`、`project-context-menu` |
| 项目受保护删除、弹窗期间并发关联保护、取消与持久化撤销 | `project-context-menu`、`project-workbench` |
| 超长名称省略、悬停气泡、ARIA 属性、Escape／窗口缩放关闭与重绘保持 | `project-workbench`、`project-tool-tip`、`work-table-layout` |
| 富文本编辑、快捷 Markdown 转换、IME 合成事件保护、Escape 放弃与撤销栈 | `rich-text`、`edit-scroll`、`enhancements` |
| 跨日合并单元格编辑提示、正文保留、精确拆分与撤销 | `rich-text`、`calendar-split` |
| 整数秒工时核算、缺卡识别、当日实时进行中、只读同步与侧栏概览 | `hours-summary`、`hours-workbench`、`actual-workdays` |
| 全部／筛选／自定义日期区间导出与真实 XLSX 工作表内容核验 | `hours-summary`、`enhancements`、`i18n-export-content` |
| 跨年稀疏月份、闰年 2 月底、排序切换与周／月汇总卡独立翻阅 | `hours-summary`、`hours-workbench` |
| 打卡编辑弹窗、删除二次确认、跨午夜合法班次、超 24 小时拦截与历史规则冻结 | `hours-dialog`、`hours-workbench`、`reliability` |
| 浅深双主题、桌面至 `320px` 窄屏响应式布局、无横向溢出与焦点可达性 | `fixed-layout`、`work-table-layout`、`bilingual-layout`、`hours-eight` |
| 双语原位切换、输入态无损保持与导出语言冻结 | `bilingual-ui`、`bilingual-layout`、`i18n-async-export` |

完整执行方式与风险分级见 [测试规范](../../../docs/testing.md)。
