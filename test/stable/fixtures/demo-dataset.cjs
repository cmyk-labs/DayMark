// 100% synthetic showcase datasets (en & zh-CN) for Live Demo and README screenshots.
// Contains zero real user records, project names, or personal paths.

const SYNTHETIC_DATASETS = {
  en: {
    today: '2026-11-18',
    startDate: '2026-10-19',
    folderLabel: 'daymark-demo (in-memory)',
    groups: [
      { id: 'demo-group-core', name: 'Product & Experience' },
      { id: 'demo-group-tooling', name: 'Events' }
    ],
    projects: {
      'Website Refresh': {
        groupId: 'demo-group-core',
        color: 'blue',
        status: 'active',
        description: 'Help visitors understand the product and find a useful starting point.\n1. Page Design: Organize the homepage, product overview, and FAQs with consistent visuals and copy.\n2. Delivery: Complete desktop and mobile designs, then review the launch assets.',
        versions: [
          { id: 'ver-se-120', title: 'v0.3 · Visual Design', date: '2026-11-16', note: '1. Page Design: Added mobile layouts for the homepage and product page.\n2. Copy Review: Aligned button labels and FAQs, and listed assets awaiting approval.' },
          { id: 'ver-se-110', title: 'v0.2 · Page Prototype', date: '2026-10-28', note: '1. Prototype Review: Agreed on navigation, content hierarchy, and page connections.' }
        ]
      },
      'Product Research': {
        groupId: 'demo-group-core',
        color: 'green',
        status: 'active',
        description: 'Explore how people record work, review projects, and prepare weekly summaries to inform the next design round.\n1. Interviews: Capture questions from everyday workflows.\n2. Findings: Organize needs, scenarios, and improvement ideas.',
        versions: [
          { id: 'ver-ui-115', title: 'v0.2 · Research Themes', date: '2026-11-12', note: '1. Findings: Grouped observations into recording, retrieval, and reflection, with scenario examples.' },
          { id: 'ver-ui-108', title: 'v0.1 · Interview Guide', date: '2026-10-23', note: '1. Preparation: Completed the question list and note template, and defined the research scope.' }
        ]
      },
      analytics: {},
      'Autumn Workshop': {
        groupId: 'demo-group-tooling',
        color: 'default',
        status: 'done',
        description: 'Run a small workshop on personal productivity and reflection, then organize slides, event notes, and feedback.',
        versions: [
          { id: 'ver-dg-100', title: 'v1.0 · Event Archive', date: '2026-10-30', note: '1. Follow-up: Archived slides and feedback, and collected ideas for the next event.' }
        ]
      }
    },
    merges: [
      { col: 'project', rowIds: ['d:2026-11-09', 'd:2026-11-10', 'd:2026-11-11', 'd:2026-11-12'] },
      { col: 'project', rowIds: ['d:2026-11-13', 'd:2026-11-14'] },
      { col: 'project', rowIds: ['d:2026-11-16', 'd:2026-11-17'] }
    ],
    hours: {
      '2026-10-19': ['09:10:00', '18:30:00'],
      '2026-10-20': ['09:05:00', '18:20:00'],
      '2026-10-21': ['09:18:00', '18:45:00'],
      '2026-10-22': ['09:12:00', '18:15:00'],
      '2026-10-23': ['09:00:00', '18:10:00'],
      '2026-10-26': ['09:15:00', '18:40:00'],
      '2026-10-27': ['09:08:00', '18:35:00'],
      '2026-10-28': ['09:10:00', '19:00:00'],
      '2026-10-29': ['09:20:00', '18:25:00'],
      '2026-10-30': ['09:05:00', '18:05:00'],
      '2026-11-02': ['09:12:00', '18:32:00'],
      '2026-11-03': ['09:08:00', '18:48:00'],
      '2026-11-04': ['09:15:00', '18:30:00'],
      '2026-11-05': ['09:04:00', '18:24:00'],
      '2026-11-06': ['09:10:00', '18:10:00'],
      '2026-11-09': ['09:06:00', '18:54:00'],
      '2026-11-10': ['09:14:00', '18:44:00'],
      '2026-11-11': ['09:02:00', '18:32:00'],
      '2026-11-12': ['09:10:00', '18:40:00'],
      '2026-11-13': ['09:05:00', '18:35:00'],
      '2026-11-14': ['09:30:00', '17:30:00'],
      '2026-11-16': ['09:08:00', '18:50:00'],
      '2026-11-17': ['09:12:00', '19:12:00'],
      '2026-11-18': ['09:06:00', '18:36:00']
    },
    marks: {}
  },
  'zh-CN': {
    today: '2026-11-18',
    startDate: '2026-10-19',
    folderLabel: 'daymark-demo（内存演示目录）',
    groups: [
      { id: 'demo-group-core', name: '产品与体验' },
      { id: 'demo-group-tooling', name: '活动' }
    ],
    projects: {
      '官网改版': {
        groupId: 'demo-group-core',
        color: 'blue',
        status: 'active',
        description: '让访客更容易了解产品，找到适合自己的使用方式。\n1. 页面设计：梳理首页、产品介绍与常见问题，统一视觉和文案。\n2. 交付安排：先完成桌面与手机端设计，再核对上线素材。',
        versions: [
          { id: 'ver-se-120', title: 'v0.3 · 视觉设计稿', date: '2026-11-16', note: '1. 页面设计：补齐首页与产品页的手机端布局。\n2. 内容核对：统一按钮文案与常见问题，整理待确认素材。' },
          { id: 'ver-se-110', title: 'v0.2 · 页面原型', date: '2026-10-28', note: '1. 原型评审：确定导航、内容层级与页面跳转关系。' }
        ]
      },
      '产品调研': {
        groupId: 'demo-group-core',
        color: 'green',
        status: 'active',
        description: '了解用户如何记录工作、回顾项目与整理周报，为下一轮产品设计提供依据。\n1. 访谈与观察：围绕真实使用过程整理问题。\n2. 研究输出：汇总需求主题、典型场景与改进建议。',
        versions: [
          { id: 'ver-ui-115', title: 'v0.2 · 需求主题整理', date: '2026-11-12', note: '1. 阶段总结：按记录、查找和复盘整理访谈发现，并补充场景示例。' },
          { id: 'ver-ui-108', title: 'v0.1 · 访谈提纲', date: '2026-10-23', note: '1. 访谈准备：完成问题清单与记录模板，明确本轮研究范围。' }
        ]
      },
      analytics: {},
      '秋季分享会': {
        groupId: 'demo-group-tooling',
        color: 'default',
        status: 'done',
        description: '围绕个人效率与工作复盘组织一次小型分享会，整理讲稿、现场安排与会后反馈。',
        versions: [
          { id: 'ver-dg-100', title: 'v1.0 · 活动归档', date: '2026-10-30', note: '1. 会后整理：归档讲稿与反馈，汇总下次活动的改进建议。' }
        ]
      }
    },
    merges: [
      { col: 'project', rowIds: ['d:2026-11-09', 'd:2026-11-10', 'd:2026-11-11', 'd:2026-11-12'] },
      { col: 'project', rowIds: ['d:2026-11-13', 'd:2026-11-14'] },
      { col: 'project', rowIds: ['d:2026-11-16', 'd:2026-11-17'] }
    ],
    hours: {
      '2026-10-19': ['09:10:00', '18:30:00'],
      '2026-10-20': ['09:05:00', '18:20:00'],
      '2026-10-21': ['09:18:00', '18:45:00'],
      '2026-10-22': ['09:12:00', '18:15:00'],
      '2026-10-23': ['09:00:00', '18:10:00'],
      '2026-10-26': ['09:15:00', '18:40:00'],
      '2026-10-27': ['09:08:00', '18:35:00'],
      '2026-10-28': ['09:10:00', '19:00:00'],
      '2026-10-29': ['09:20:00', '18:25:00'],
      '2026-10-30': ['09:05:00', '18:05:00'],
      '2026-11-02': ['09:12:00', '18:32:00'],
      '2026-11-03': ['09:08:00', '18:48:00'],
      '2026-11-04': ['09:15:00', '18:30:00'],
      '2026-11-05': ['09:04:00', '18:24:00'],
      '2026-11-06': ['09:10:00', '18:10:00'],
      '2026-11-09': ['09:06:00', '18:54:00'],
      '2026-11-10': ['09:14:00', '18:44:00'],
      '2026-11-11': ['09:02:00', '18:32:00'],
      '2026-11-12': ['09:10:00', '18:40:00'],
      '2026-11-13': ['09:05:00', '18:35:00'],
      '2026-11-14': ['09:30:00', '17:30:00'],
      '2026-11-16': ['09:08:00', '18:50:00'],
      '2026-11-17': ['09:12:00', '19:12:00'],
      '2026-11-18': ['09:06:00', '18:36:00']
    },
    marks: {}
  }
};

// Fictional bilingual editorial copy. Dates, hours and item order are shared.
const recent = `1019 0
改版范围确认：对照 28 个旧页面的访问量，确定首批改版覆盖首页、产品页和帮助中心。|Refresh scope: Reviewed traffic for 28 pages and prioritized Home, Product and Help.
导航结构调整：将七个一级入口收拢为四个，保留旧链接的跳转关系。|Navigation: Consolidated seven top-level links into four and mapped redirects.
首屏性能基线：在三档移动网络下各跑五次，记录大图加载和字体切换耗时。|Performance baseline: Measured image and font loading across three mobile network profiles, five runs each.
1020 0
首页内容精简：合并重复介绍，让首屏直接展示产品用途和试用入口。|Homepage copy: Removed duplicated introductions and brought the trial link above the fold.
素材授权核对：核对 16 张配图的使用范围，标出两张需替换的旧图。|Image rights: Checked usage rights for 16 images and flagged two for replacement.
帮助中心检索：为高频问题补充 23 个搜索别名，修正关键词完全匹配导致的漏查。|Help search: Added 23 aliases and fixed misses caused by exact matching.
1021 1
访谈样本筛选：从 34 份报名表中选出 12 位受访者，覆盖设计、研发和运营岗位。|Recruitment: Selected 12 of 34 volunteers across design, engineering and operations.
研究范围确认：将访谈重点定为记录、检索和复盘三个场景。|Study scope: Agreed to focus on capturing notes, finding past work and reviewing progress.
排期协调：完成两轮访谈分组，确认每位受访者的可用时段。|Scheduling: Split interviews into two rounds and confirmed availability.
1022 1
访谈提纲设计：以最近一次查找旧记录的经历为起点，替换容易暗示答案的问法。|Interview guide: Replaced leading questions with a walkthrough of a recent search.
观察模板设计：分列用户原话、行为和推断，便于会后复核。|Observation notes: Separated quotes, observed behavior and interpretation for later review.
录音授权流程：增加仅做笔记的选项，明确原始材料的保留期限。|Consent: Added a notes-only option and specified how long recordings can be kept.
1023 1
试访复盘：两场内部预演均超时，删去四个重复问题后将提纲压缩至 30 分钟。|Pilot review: Both pilots ran over time. Cutting four redundant questions brought the guide down to 30 minutes.
场景任务设计：补充跨月检索和按项目回顾两项任务，统一计时起点。|Task design: Added cross-month search and project review tasks with a common timing rule.
研究材料定稿：整理访谈提纲、观察表和主持人说明，发布第一版研究包。|Study materials: Published the first facilitator kit with the guide and observation sheet.
1026 0
首页原型设计：完成首屏、功能对比和案例区的桌面布局，明确窄屏阅读顺序。|Homepage prototype: Laid out the hero, comparison and case studies and defined their mobile reading order.
首屏图片优化：生成三档响应式图片，手机端首屏图片体积从 1.8 MB 降至 420 KB。|Responsive images: Added three image sizes and cut the mobile hero from 1.8 MB to 420 KB.
键盘导航修复：修正展开菜单后的焦点顺序，补齐跳转至正文的快捷入口。|Keyboard access: Fixed menu focus order and added a skip link.
1027 0
产品页串联：打通首页到产品详情、试用和帮助中心的三条浏览路径。|Product journeys: Linked the homepage to product details, trials and support.
旧链接迁移：生成 28 条页面映射，处理两个重复路径冲突。|URL migration: Mapped 28 legacy pages and resolved two path conflicts.
表单错误提示：将统一报错调整为字段级反馈，提交失败后保留已填写内容。|Form feedback: Added field-level errors and preserved input after failed submissions.
1028 0
原型评审：收集 14 条评审意见，确认 11 条进入视觉设计，另 3 条留待后续验证。|Design review: Accepted 11 of 14 suggestions for visual design and held three for further testing.
对比页布局调整：固定产品名称列，解决横向滚动时无法辨认对比对象的问题。|Comparison layout: Kept product names visible while scrolling across features.
原型交付：发布 v0.2 交互稿，补充加载、空数据和网络异常三种状态。|Prototype handoff: Released v0.2 with loading, empty and offline states.
1029 3
分享内容编排：把三个独立案例串成从日常记录到月度复盘的完整演示。|Session design: Connected three examples into one walkthrough from daily notes to a monthly review.
现场联调：检查投影、收音及字幕同步，修复演示画面边缘被裁切的问题。|Venue rehearsal: Tested audio, projection and captions and corrected screen cropping.
分组练习准备：制作 6 套练习卡并核对材料包中的示例文件。|Workshop exercises: Prepared six card sets and verified the sample files.
1030 3
秋季分享会举办：完成两场实操演示，36 人参加，现场收集 11 个问题。|Workshop delivery: Ran two live exercises for 36 attendees and collected 11 questions.
反馈分析：整理 29 份问卷，将练习时间不足列为下次优先改进项。|Feedback: Reviewed 29 responses and identified more practice time as the top request.
材料归档：发布带字幕的回放、讲义和问答索引，完成本期活动归档。|Archive: Published the captioned replay, slides and indexed Q&A to close the event.
1102 2
指标口径统一：核对访问、转化和留存的计算范围，合并两组同名指标。|Metric definitions: Aligned traffic, conversion and retention rules and merged two duplicate sets.
查询性能基线：使用 100 万条模拟记录建立季度查询基准，平均耗时 820 ms。|Query baseline: Quarterly queries averaged 820 ms across one million synthetic records.
报表权限梳理：拆分看板浏览和明细导出权限，补齐三种角色的用例。|Reporting access: Separated viewing from export permissions and added coverage for three roles.
1103 2
查询性能优化：按时间与渠道建立联合索引，季度查询平均耗时从 820 ms 降至 310 ms。|Query optimization: A composite date and channel index cut mean query time from 820 to 310 ms.
增量同步原型：按修改时间拉取变更记录，验证跨日续传时的重复数据处理。|Incremental sync: Built a change feed and checked duplicate handling across midnight.
筛选条件联动：切换渠道后同步刷新趋势和明细，修复上一次请求覆盖新结果的问题。|Dashboard filters: Updated trends and detail rows together and prevented stale responses from overwriting new results.
1104 1
首轮用户访谈：完成 3 场访谈，记录用户在多个项目间切换时查找资料的实际步骤。|First interviews: Observed how three people retrieved notes while switching projects.
检索路径分析：还原五步查找流程，定位重复选择日期范围的问题。|Search journey: Reconstructed a five-step search and identified repeated date selection.
观察记录复核：对照录音修正两处时间标注，补齐任务完成条件。|Note review: Corrected two timestamps against recordings and clarified success criteria.
1105 1
跨月查找观察：完成另外 3 场访谈，发现受访者常通过项目名回忆工作日期。|Cross-month search: Three more participants used project names to recall when work happened.
检索原型草图：设计项目与日期组合筛选方案，保留上次使用的筛选条件。|Search sketches: Combined project and date filters and retained the last selection.
复盘材料整理：梳理从分散笔记生成周报的流程，标出两处重复录入。|Review workflow: Mapped weekly reporting from scattered notes and flagged two duplicate steps.
1106 1
首轮访谈总结：汇总 6 名用户的 19 条反馈，归纳检索耗时和上下文丢失两类阻碍。|Round one: Grouped 19 observations from six participants into slow retrieval and lost context.
需求优先级评估：按发生频次与影响范围排序，优先验证跨月检索。|Prioritization: Ranked issues by frequency and impact and chose cross-month search for testing.
第二轮提纲调整：新增按项目回顾的现场任务，减少依赖用户回忆的问法。|Round two guide: Added a live project review task to reduce reliance on recall.
1109 1
第二轮用户访谈：完成 4 场远程访谈，收集 11 条关于历史检索和阶段汇总的反馈。|Remote interviews: Collected 11 observations on search and summaries from four more participants.
筛选交互评估：对比抽屉和行内筛选，记录操作路径及用户误点位置。|Filter evaluation: Compared inline filters with a drawer and recorded misclicks.
可用性测试准备：确定目标任务、计时规则和退出条件，完成测试脚本。|Usability protocol: Defined tasks, timing rules and stop conditions.
1110 1
访谈样本补齐：完成最后 2 场访谈，新增 6 条反馈，本轮共覆盖 12 名用户。|Recruitment complete: The final two interviews added six observations and brought the total to 12 participants.
需求证据核对：对照原始笔记补全场景，区分实际遇到的问题和改进建议。|Evidence review: Checked notes to distinguish observed difficulties from feature requests.
搜索原型调整：将日期范围移到项目筛选旁，补充最近使用的两个时间范围。|Search prototype: Placed date controls beside projects and added two recent ranges.
1111 1
检索交互原型：交付组合筛选和结果预览两种方案，标注各自适用场景。|Search prototypes: Delivered combined filtering and result previews with usage notes.
空结果引导：增加保留关键词并清除日期条件的快捷操作。|Empty results: Added a way to clear the date filter without losing search terms.
测试样本准备：制作 18 组虚构记录，统一不同方案使用的任务材料。|Test materials: Prepared 18 synthetic histories for consistent comparison.
1112 1
研究主题归纳：将 36 条反馈归入记录、查找与复盘三个主题，保留原话与场景关联。|Research synthesis: Classified 36 findings into capture, search and review with links to their context.
任务基线测量：完成旧版检索流程计时，6 名参与者平均用时 42 秒。|Baseline timing: Six participants took an average of 42 seconds to complete the original search.
阶段成果交付：发布 v0.2 研究报告，列出原型验证的三个关键问题。|Research report: Published v0.2 with three questions for prototype testing.
1113 0
视觉规范定稿：统一首页与产品页的字体层级、留白和交互状态，整理 18 个可复用组件。|Visual system: Aligned typography, spacing and interaction states across 18 reusable components.
深色模式适配：调整图表与背景的对比度，修复浅色插图在深色主题下的白边。|Dark mode: Improved chart contrast and removed white fringes around illustrations.
素材交付核对：替换两张授权到期的配图，完成桌面端资源清单。|Asset review: Replaced two expired images and finalized the desktop asset list.
1114 0
移动端布局评审：在三种屏宽下复核导航和产品对比页，定位两处文字溢出。|Mobile review: Found two text overflows while testing navigation and comparisons at three widths.
图标导出优化：统一矢量图标的边界与描边规则，合并 8 份重复资源。|Icon export: Standardized bounds and stroke widths and removed eight duplicate assets.
交付排期确认：与开发确认首页优先接入，产品对比页待窄屏方案复核后交付。|Handoff schedule: Agreed to implement Home first and review the narrow comparison layout before delivery.
1116 0
移动端适配：完成首页和产品页的窄屏布局，解决 320 像素宽度下按钮与标题重叠的问题。|Mobile layouts: Finished Home and Product and fixed overlapping headings and buttons at 320 px.
图片加载优化：为首屏主图设置加载优先级，同一网络条件下首屏展示从 2.6 秒缩短至 1.8 秒。|Image loading: Prioritizing the hero reduced first-view time from 2.6 to 1.8 seconds on the same network.
多语言布局验证：核对 26 组中英文文案，修正长按钮换行和数字对齐问题。|Bilingual layout: Reviewed 26 pairs of labels and fixed wrapping and number alignment.
设计稿交付：发布 v0.3 视觉稿及组件清单，附上关键断点与交互说明。|Design handoff: Released v0.3 with component notes, breakpoints and interaction guidance.
1117 0
交付验收：对照设计稿检查 12 个页面状态，修复移动端导航遮挡和卡片间距偏差。|Delivery review: Checked 12 page states against the designs and corrected mobile navigation and card spacing.
键盘访问验证：复测菜单、表单和弹窗的焦点顺序，三条核心路径均可仅用键盘完成。|Keyboard navigation: Verified that menus, forms and dialogs work without a mouse across all three core journeys.
1117 2
查询性能优化：针对大范围检索引入分段预聚合，在 100 万条模拟记录上将平均查询耗时进一步从 310 ms 降至 210 ms。|Query performance: Added partial aggregates for broad searches, reducing average latency from 310 to 210 ms on one million synthetic records.
增量同步上线：增加断点续传与失败重试，单次同步量从 12 万条降至约 8,000 条。|Incremental sync: Released resumable transfers and retries, cutting a typical batch from 120,000 rows to about 8,000.
报表导出修复：修正大批量导出时的日期格式异常，24 项回归测试全部通过。|Report export: Fixed date formatting in large exports. All 24 regression checks passed.
1118 1
用户访谈结果分析：完成 12 名用户的访谈报告，将 36 条反馈归纳为信息记录、历史检索和阶段复盘三个方向。|Interview analysis: Completed the report on 12 interviews, grouping 36 findings into note capture, search and progress reviews.
核心操作流程优化：针对跨月检索时反复选择日期的问题，重新设计组合筛选，将查找记录的操作从 5 步缩短至 3 步。|Search workflow: Combined project and date filters to cut a cross-month lookup from five steps to three.
交互原型可用性验证：邀请原有 6 名参与者复测，目标任务平均耗时从 42 秒缩短至 26 秒，另有 3 项问题待优化。|Usability testing: The same six participants averaged 26 seconds on the revised prototype, down from 42 seconds. Three issues remain open.
产品需求文档完善：补充空结果、筛选条件冲突及异常提示说明，提交新版原型与需求文档供设计评审。|Requirements: Documented empty results, conflicting filters and error messages and submitted the prototype for design review.`;

function build(en, spec) {
 const lang = (zh, english) => en ? english : zh;
 const names = Object.keys(spec.projects);
 const analytics = lang('数据分析平台','Analytics Platform');
 const projects = Object.values(spec.projects);
 names[2] = analytics;
 projects[2] = {
  groupId:'demo-group-core', color:'purple', status:'active',
  description:lang('为产品团队提供统一的访问、转化和留存分析。支持按渠道比较趋势、定位异常区间和导出明细。','Explore acquisition, conversion and retention in one place. Compare channels, investigate anomalies and export detail rows.'),
  versions:[
   {id:'ver-sp-112',title:lang('v1.1 · 增量同步','v1.1 · Incremental Sync'),date:'2026-11-17',note:lang('支持断点续传。百万行查询平均耗时降至 210 ms，导出回归 24 项通过。','Resumable sync, 210 ms average query time over one million rows and 24 passing export checks.')},
   {id:'ver-sp-110',title:lang('v1.0 · 联动看板','v1.0 · Linked Dashboards'),date:'2026-11-03',note:lang('统一筛选条件与图表刷新，补充三种角色的导出权限。','Linked filters to charts and defined export permissions for three roles.')}
  ]
 };
 projects[1].versions.unshift({id:'ver-ui-118',title:lang('v0.3 · 原型验证','v0.3 · Prototype Validation'),date:spec.today,note:lang('6 名参与者复测，平均用时从 42 秒缩短至 26 秒。','Six participants reduced average completion time from 42 to 26 seconds.')});
 spec.projects=Object.fromEntries(names.map((name,i)=>[name,projects[i]]));
 const records=[], hours=spec.hours, marks=spec.marks;
 const tasks=[
  {checked:true,text:lang('整理访谈笔记和需求清单','Consolidate interview notes and requirements')},
  {checked:false,text:lang('跟进原型评审反馈','Follow up on prototype review feedback')}
 ];
 const byDate=new Map();
 let row;
 for(const line of recent.split('\n')){
  if(/^\d{4} \d$/.test(line)){
   const date='2026-'+line.slice(0,2)+'-'+line.slice(2,4);
   const items=byDate.get(date)||[];
   row={date,project:names[Number(line.at(-1))],work:''};
   if(items.length)Object.assign(row,{order:1,id:'r:demo-extra-1117'});
   if(date===spec.today)row.tasks=tasks;
   items.push(row);byDate.set(date,items);
  }else{
   const n=row.work?row.work.split('\n').length+1:1;
   row.work+=(n>1?'\n':'')+n+'. '+lang(...line.split('|'));
  }
 }
 const subjects=[
  [['首页','Home'],['产品页','Products'],['帮助中心','Help'],['价格页','Pricing'],['案例库','Case studies'],['联系页','Contact']],
  [['新用户','New users'],['设计师','Designers'],['编辑','Editors'],['项目经理','Project leads'],['工程师','Engineers'],['运营人员','Operators']],
  [['访问量','Traffic'],['转化率','Conversion'],['留存率','Retention'],['访客来源','Acquisition'],['页面停留','Time on page'],['活跃度','Activity']]
 ];
 const scopes=[['需求梳理','Discovery'],['方案设计','Design'],['样例验证','Validation'],['阶段评审','Review'],['交付核对','Delivery']];
 const actions=[
  [['梳理访问入口和主要跳转路径','Mapped entry points and navigation paths'],['完成移动端和桌面端布局草稿','Sketched mobile and desktop layouts'],['用键盘检查交互控件和焦点顺序','Tested controls and keyboard focus order'],['核对文案与页面层级','Reviewed copy and hierarchy'],['整理插图尺寸及组件状态说明','Documented image sizes and component states']],
  [['收集日常记录中的常见障碍','Collected obstacles to taking daily notes'],['编写场景访谈问题','Drafted scenario questions'],['用模拟访谈核对问题顺序','Piloted the interview sequence'],['按使用频率梳理反馈','Grouped feedback by frequency'],['整理用户旅程图和待验证假设','Compiled journey maps and hypotheses']],
  [['核对指标定义和统计区间','Checked definitions and date ranges'],['设计分组趋势图','Designed segmented trend charts'],['用离线样本核对汇总结果','Checked totals against offline samples'],['复核边界日期和缺失值','Reviewed date boundaries and missing values'],['整理查询示例和指标说明','Documented queries and definitions']]
 ];
 spec.startDate='2026-05-04';
 for(let t=Date.parse(spec.startDate),i=0;t<=Date.parse(spec.today);t+=86400000,i++){
  const date=new Date(t).toISOString().slice(0,10),wd=new Date(t).getUTCDay();
  if(byDate.has(date)){records.push(...byDate.get(date));continue}
  if(['2026-07-17','2026-09-21'].includes(date)){
   marks[date]={type:'off',name:lang(date.endsWith('17')?'请假':'调休',date.endsWith('17')?'Leave':'Time off')};
   records.push({date,project:'',work:marks[date].name});continue;
  }
  if(!wd||wd===6){records.push({date,project:'',work:lang('休息日','Rest day')});continue}
  const week=Math.floor(i/7),p=week%3,phase=wd-1,subject=lang(...subjects[p][Math.floor(week/3)%6]),stage=lang(...scopes[phase]);
  const action=lang(...actions[p][phase]), n=3+i*7%13;
  const details=lang(['整理出 '+n+' 个核心场景','补齐 '+n+' 处注释','复查 '+n+' 组样例','记录 '+n+' 条评审意见','归档 '+n+' 份材料'][phase],
   ['identified '+n+' core scenarios','added '+n+' annotations','reviewed '+n+' examples','logged '+n+' comments','archived '+n+' files'][phase]);
  const theme=lang(...[
   [['导航路径','Navigation'],['加载时序','Loading'],['键盘访问','Keyboard access'],['阅读顺序','Reading order'],['图片适配','Image sizing']],
   [['访谈样本','Recruitment'],['任务脚本','Study tasks'],['现场观察','Observation'],['需求归类','Synthesis'],['研究摘要','Research brief']],
   [['数据采集','Collection'],['计算口径','Metric rules'],['刷新调度','Refresh timing'],['图表交互','Chart interaction'],['导出核对','Export review']]
  ][p][(week+phase)%5]);
  const count=2+(week*5+phase*3)%11;
  const follow=theme+lang('：',': ')+lang(
    ['梳理'+subject+'相关的 '+count+' 个使用场景，明确本轮验收范围。','围绕'+subject+'整理 '+count+' 个边界案例，补入方案说明。','抽查 '+count+' 组'+subject+'样例，记录与预期有差异的操作。','逐项复核'+subject+'的 '+count+' 条评审意见，明确调整顺序。','将 '+count+' 项'+subject+'相关结论写入交付说明，保留验证依据。'][phase],
    ['Defined acceptance criteria for '+count+' scenarios covering '+subject+'.','Documented '+count+' edge cases for '+subject+'.','Checked '+count+' examples for '+subject+' and recorded unexpected behavior.','Prioritized '+count+' review comments for '+subject+'.','Added '+count+' findings on '+subject+' to the handoff with supporting evidence.'][phase]);
  const next=lang(...[
   [['链接校对：修复页脚导航中失效的锚点。','Links: Fixed stale anchors in footer navigation.'],['移动端导航：补充菜单展开和收起的过渡说明。','Mobile navigation: Documented menu transitions.'],['视觉检查：核对三档屏宽下的按钮对齐。','Visual QA: Verified button alignment at three widths.'],['资源整理：合并重复图标，统一导出尺寸。','Assets: Merged duplicate icons and standardized sizes.'],['页面上线准备：更新重定向清单与回退步骤。','Launch plan: Updated redirects and rollback instructions.']],
   [['研究排期：按岗位安排访谈时段，预留复访时间。','Schedule: Grouped sessions by role and allowed time for follow-ups.'],['提问方式调整：将封闭式问题改为具体操作回顾。','Interview guide: Replaced yes/no questions with walkthroughs.'],['笔记核对：分开记录观察结果和参与者个人判断。','Notes: Separated observed behavior from participant opinions.'],['案例索引：将相似问题按操作阶段归档。','Case index: Grouped similar issues by task stage.'],['研究交付：列出仍需实测的假设和下一轮观察重点。','Research handoff: Listed open assumptions and follow-up questions.']],
   [['数据源核查：比对明细与汇总表的时间范围。','Data sources: Reconciled date ranges in detail and summary views.'],['看板筛选：补充空值和多选条件的组合规则。','Filters: Defined combinations of null and multi-select values.'],['异常排查：用固定数据复现跨日统计偏差。','Investigation: Reproduced a midnight boundary issue on fixed data.'],['趋势展示：标明缺失区间，防止折线误连。','Trends: Marked gaps instead of connecting missing points.'],['报表交付：整理本期指标变化与历史数据兼容规则。','Reporting: Documented changes and compatibility with historical data.']]
  ][p][phase]);
  const extra=phase===4&&week%2 ? '\n4. '+lang('阶段复盘：整理本周'+subject+'工作中遗留的问题，确认下轮优先项。','Weekly review: Documented open questions about '+subject+' and agreed on priorities.') : '';
  records.push({date,project:names[p],work:'1. '+subject+' · '+stage+lang('：',': ')+action+lang('，',', ')+details+lang('。','.')+'\n2. '+follow+'\n3. '+next+extra});
  const time=(h,m)=>h+':'+String(m).padStart(2,'0')+':00';
  hours[date]=[time('09',i*13%31),time(i%7===2?'19':'18',(i*17+4)%60)];
 }
 marks['2026-11-14']={type:'overtime'};
 spec.records=records;
 return spec;
}
for(const key of ['zh-CN','en']) build(key==='en',SYNTHETIC_DATASETS[key]);
module.exports={SYNTHETIC_DATASETS};
