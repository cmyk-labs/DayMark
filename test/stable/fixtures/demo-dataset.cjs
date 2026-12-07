// 100% synthetic showcase datasets (en & zh-CN) for Live Demo and README screenshots.
// Contains zero real user records, project names, or personal paths.

const SYNTHETIC_DATASETS = {
  en: {
    today: '2026-11-18',
    startDate: '2026-10-19',
    folderLabel: 'daymark-demo (in-memory)',
    groups: [
      { id: 'demo-group-core', name: 'Product & Experience' },
      { id: 'demo-group-tooling', name: 'Content & Events' }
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
      'Content Planning': {
        groupId: 'demo-group-tooling',
        color: 'purple',
        status: 'active',
        description: 'Plan monthly articles, product stories, and guides with a shared writing and review schedule.',
        versions: [
          { id: 'ver-sp-112', title: 'v0.2 · December Topics', date: '2026-11-17', note: '1. Schedule: Agreed on article topics, draft dates, and the review order.' }
        ]
      },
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
    records: [
      { date: '2026-10-19', project: 'Website Refresh', work: '1. Refresh Goals: Listed the questions the homepage should answer, along with pages and assets needed.' },
      { date: '2026-10-20', project: 'Website Refresh', work: '1. Content Review: Organized existing descriptions and FAQs, and marked missing information.' },
      { date: '2026-10-21', project: 'Product Research', work: '1. Research Plan: Defined interview participants and questions, and scheduled the research round.' },
      { date: '2026-10-22', project: 'Product Research', work: '1. Interview Guide: Reordered questions and added work-log and weekly-summary scenarios.' },
      { date: '2026-10-23', project: 'Product Research', work: '1. Practice Interview: Tried the note template and added follow-up prompts and review steps.' },
      { date: '2026-10-24', project: '', work: 'Rest day' },
      { date: '2026-10-25', project: '', work: 'Rest day' },
      { date: '2026-10-26', project: 'Website Refresh', work: '1. Homepage Prototype: Drafted the hero section, product overview, and FAQ layout.' },
      { date: '2026-10-27', project: 'Website Refresh', work: '1. Page Connections: Added navigation and contact links, and reviewed the main browsing paths.' },
      { date: '2026-10-28', project: 'Website Refresh', work: '1. Prototype Review: Collected feedback and agreed on the pages moving into visual design.' },
      { date: '2026-10-29', project: 'Autumn Workshop', work: '1. Event Preparation: Checked slides, agenda, and materials, then rehearsed the schedule.' },
      { date: '2026-10-30', project: 'Autumn Workshop', work: '1. Event Review: Collected feedback and presentation materials, and archived the event checklist.' },
      { date: '2026-10-31', project: '', work: 'Rest day' },
      { date: '2026-11-01', project: '', work: 'Rest day' },
      { date: '2026-11-02', project: 'Content Planning', work: '1. Monthly Topics: Collected common questions and outlined product stories and guides.' },
      { date: '2026-11-03', project: 'Content Planning', work: '1. Draft Schedule: Planned writing and review dates, and noted illustration needs.' },
      { date: '2026-11-04', project: 'Product Research', work: '1. User Interviews: Explored daily work-recording habits and captured key observations.' },
      { date: '2026-11-05', project: 'Product Research', work: '1. Workflow Review: Compared note-taking habits across roles and mapped weekly-summary steps.' },
      { date: '2026-11-06', project: 'Product Research', work: '1. Interview Notes: Grouped the week’s findings into recording, retrieval, and reflection.' },
      { date: '2026-11-07', project: '', work: 'Rest day' },
      { date: '2026-11-08', project: '', work: 'Rest day' },
      { date: '2026-11-09', project: 'Product Research', work: '1. Research Themes: Organized recurring questions and linked them to use scenarios.\n2. Supporting Notes: Added concrete examples from the interviews.' },
      { date: '2026-11-10', project: 'Product Research', work: '1. Evidence Review: Checked needs against interview notes and combined repeated questions.' },
      { date: '2026-11-11', project: 'Product Research', work: '1. Design Discussion: Sketched flows for finding records and preparing weekly summaries.' },
      { date: '2026-11-12', project: 'Product Research', work: '1. Interim Findings: Completed the theme descriptions and listed questions for further research.' },
      { date: '2026-11-13', project: 'Website Refresh', work: '1. Visual Design: Completed homepage colors, typography, and card styles.\n2. Asset Review: Checked product images and listed missing scenario illustrations.' },
      { date: '2026-11-14', project: 'Website Refresh', work: '1. Weekend Review: Organized design feedback and agreed on next week’s revision order.' },
      { date: '2026-11-15', project: '', work: 'Rest day' },
      { date: '2026-11-16', project: 'Website Refresh', work: '1. Mobile Layouts: Completed narrow-screen designs for the homepage and product page.\n2. Copy Alignment: Revised buttons and hints for consistent wording.' },
      { date: '2026-11-17', project: 'Website Refresh', work: '1. Delivery Review: Organized designs, images, and page notes, and confirmed missing assets.' },
      { date: '2026-11-17', order: 1, id: 'r:demo-extra-1117', project: 'Content Planning', work: '1. December Topics: Agreed on themes for guides and product stories.\n2. Review Schedule: Added draft dates with time for revisions and illustrations.' },
      {
        date: '2026-11-18',
        project: 'Product Research',
        work: '1. Research Summary: Completed interview findings and scenario notes for the review.\n2. Next Steps: Turned open questions into the next interview guide.',
        tasks: [
          { checked: true, text: 'Organize interview notes and the needs list' },
          { checked: false, text: 'Prepare questions for the next interview round' }
        ]
      }
    ],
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
      { id: 'demo-group-tooling', name: '内容与活动' }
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
      '内容规划': {
        groupId: 'demo-group-tooling',
        color: 'purple',
        status: 'active',
        description: '规划每月文章、产品故事与使用指南，统一选题、撰写和审核安排。',
        versions: [
          { id: 'ver-sp-112', title: 'v0.2 · 十二月选题表', date: '2026-11-17', note: '1. 内容安排：确认文章主题、交稿时间与审核顺序。' }
        ]
      },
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
    records: [
      { date: '2026-10-19', project: '官网改版', work: '1. 改版目标：梳理首页需要回答的问题，列出页面与素材清单。' },
      { date: '2026-10-20', project: '官网改版', work: '1. 内容盘点：整理现有介绍和常见问题，标记需要补充的内容。' },
      { date: '2026-10-21', project: '产品调研', work: '1. 研究准备：明确访谈对象与研究问题，安排本轮访谈计划。' },
      { date: '2026-10-22', project: '产品调研', work: '1. 提纲讨论：调整提问顺序，增加工作记录与周报整理场景。' },
      { date: '2026-10-23', project: '产品调研', work: '1. 访谈预演：试用记录模板，补充追问提示与会后整理步骤。' },
      { date: '2026-10-24', project: '', work: '休息日' },
      { date: '2026-10-25', project: '', work: '休息日' },
      { date: '2026-10-26', project: '官网改版', work: '1. 首页原型：完成首屏、产品介绍和常见问题的布局草稿。' },
      { date: '2026-10-27', project: '官网改版', work: '1. 页面串联：补齐导航与联系入口，检查主要浏览路径。' },
      { date: '2026-10-28', project: '官网改版', work: '1. 原型评审：汇总讨论意见，确认进入视觉设计的页面范围。' },
      { date: '2026-10-29', project: '秋季分享会', work: '1. 活动准备：核对讲稿、议程与现场物料，完成流程预演。' },
      { date: '2026-10-30', project: '秋季分享会', work: '1. 会后复盘：整理现场反馈和分享资料，归档活动清单。' },
      { date: '2026-10-31', project: '', work: '休息日' },
      { date: '2026-11-01', project: '', work: '休息日' },
      { date: '2026-11-02', project: '内容规划', work: '1. 月度选题：收集使用问题，整理产品故事与教程方向。' },
      { date: '2026-11-03', project: '内容规划', work: '1. 排期草案：按主题安排撰写与审核时间，补充配图需求。' },
      { date: '2026-11-04', project: '产品调研', work: '1. 用户访谈：围绕日常工作记录了解习惯，整理关键观察。' },
      { date: '2026-11-05', project: '产品调研', work: '1. 场景梳理：对比不同岗位的记录方式，补充周报整理流程。' },
      { date: '2026-11-06', project: '产品调研', work: '1. 访谈整理：汇总本周笔记，将问题归入记录、查找与复盘主题。' },
      { date: '2026-11-07', project: '', work: '休息日' },
      { date: '2026-11-08', project: '', work: '休息日' },
      { date: '2026-11-09', project: '产品调研', work: '1. 需求归类：整理用户提到的高频问题，标注对应的使用场景。\n2. 记录补充：将访谈中的具体例子补入研究笔记。' },
      { date: '2026-11-10', project: '产品调研', work: '1. 资料复核：对照访谈笔记核实需求描述，合并重复问题。' },
      { date: '2026-11-11', project: '产品调研', work: '1. 方案讨论：围绕查找记录与整理周报，绘制流程草图。' },
      { date: '2026-11-12', project: '产品调研', work: '1. 阶段总结：完成需求主题说明，列出需要进一步验证的问题。' },
      { date: '2026-11-13', project: '官网改版', work: '1. 视觉设计：完成首页的配色、字体与卡片样式。\n2. 素材整理：核对产品配图，列出需要补充的场景图片。' },
      { date: '2026-11-14', project: '官网改版', work: '1. 周末评审：整理页面评审意见，确认下周的调整顺序。' },
      { date: '2026-11-15', project: '', work: '休息日' },
      { date: '2026-11-16', project: '官网改版', work: '1. 手机端适配：补齐首页与产品页的窄屏设计。\n2. 文案统一：调整按钮和提示语，统一页面表达。' },
      { date: '2026-11-17', project: '官网改版', work: '1. 交付核对：整理设计稿、图片和页面说明，确认待补素材。' },
      { date: '2026-11-17', order: 1, id: 'r:demo-extra-1117', project: '内容规划', work: '1. 十二月选题：确认使用指南与产品故事的主题安排。\n2. 审核计划：补齐初稿日期，预留修改和配图时间。' },
      {
        date: '2026-11-18',
        project: '产品调研',
        work: '1. 调研总结：完成本轮访谈发现与场景说明，整理评审材料。\n2. 后续计划：将待验证问题转成下一轮访谈提纲。',
        tasks: [
          { checked: true, text: '整理本轮访谈笔记与需求清单' },
          { checked: false, text: '准备下一轮访谈的问题提纲' }
        ]
      }
    ],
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

module.exports = { SYNTHETIC_DATASETS };
