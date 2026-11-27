import type { JSONContent } from '@tiptap/react'
import type { AgentRun, AiUsageRecord, PassageDocument, Project, PromptRecord, TemplateRecord } from './types'
import { countWords } from './utils'

export const seedProjects: Project[] = [
  {
    id: 'project-editorial',
    name: '品牌内容中心',
    description: '统一品牌叙事与内容资产，面向官网、公众号和行业媒体。',
    cover: 'moss',
    tags: ['品牌', '内容运营'],
    createdAt: '2026-09-08T09:00:00.000Z',
    updatedAt: '2026-11-22T14:20:00.000Z',
    favorite: true,
  },
  {
    id: 'project-product',
    name: '产品与增长',
    description: '产品发布、用户教育与增长实验内容。',
    cover: 'coral',
    tags: ['产品', '增长'],
    createdAt: '2026-09-18T09:00:00.000Z',
    updatedAt: '2026-11-21T10:15:00.000Z',
    favorite: false,
  },
  {
    id: 'project-research',
    name: '行业观察',
    description: '研究型长文、访谈纪要与趋势分析。',
    cover: 'blue',
    tags: ['研究', '行业'],
    createdAt: '2026-10-02T09:00:00.000Z',
    updatedAt: '2026-11-19T16:45:00.000Z',
    favorite: false,
  },
]

const articles = [
  ['从一次发布开始：创建可信的产品叙事', '完整的产品叙事不是一句口号，而是一组能够彼此验证的承诺。它连接用户遇到的问题、产品做出的选择，以及团队愿意长期承担的结果。'],
  ['如何把复杂功能写成清楚的用户价值', '功能说明应该从用户正在完成的任务开始。先写清触发场景、决策成本和可见结果，再决定哪些实现细节值得进入正文。'],
  ['编辑团队的 AI 协作：从草稿到交付', '协作式 AI 的关键不在于一键生成，而在于编辑能够控制上下文、比较修改、保留原稿，并将最终内容交付到既有流程。'],
  ['内容设计中的证据、语气与节奏', '一篇可信的内容需要证据支撑，语气需要与读者关系一致，节奏则应服务于理解，而不是为了制造声量。'],
  ['B2B 产品案例文章的采访提纲', '好的客户案例从具体变化开始：原先的流程如何运转，阻力发生在哪里，团队又如何判断改变确实带来了价值。'],
  ['写给新用户的第一封产品邮件', '欢迎邮件不需要复述所有功能。它应当帮助新用户完成第一件有意义的小事，并告诉他们遇到问题时可以从哪里继续。'],
  ['季度内容复盘：从阅读数据回到问题', '指标的作用是提示下一步要问什么。阅读完成率下降时，先核对流量来源、文章结构和目标读者是否仍然一致。'],
  ['如何撰写不夸大的产品更新说明', '更新说明的可信度来自具体边界：哪些能力已经开放、哪些场景仍不支持，以及用户现在可以采取的行动。'],
  ['访谈纪要如何转化成可发布文章', '访谈原话提供细节和张力，文章则需要新的结构。编辑要保留受访者的真实判断，同时补足读者理解所需的背景。'],
  ['内容运营中的选题优先级方法', '选题排序不能只看热度。团队需要同时评估读者问题、业务窗口、可用证据和维护成本，并记录暂缓原因。'],
  ['让产品教程更容易被搜索和复用', '教程应从任务入口组织，而不是从菜单结构组织。标题、步骤、边界条件和故障排查共同决定内容是否可复用。'],
  ['品牌语气指南：把形容词变成编辑动作', '“亲切”“专业”这样的词需要落到具体句式、词汇选择和禁用表达，才能在多人协作时形成稳定判断。'],
  ['用用户问题组织一次功能发布', '发布稿可以按用户从发现问题到采取行动的路径展开，让产品细节自然地回答每一步的疑问。'],
  ['如何写清楚一份内部研究摘要', '管理者需要快速了解结论和证据，执行团队需要知道方法和限制。摘要应同时满足两类阅读速度。'],
  ['营销文案中的承诺边界', '每一句承诺都应该能被产品能力、服务流程或公开证据支持。明确限制并不会削弱表达，反而减少预期落差。'],
  ['构建可持续的编辑日历', '日历要容纳稳定栏目、临时议题和审核缓冲。把每篇文章的决策节点显式化，比单纯填满发布日期更有用。'],
  ['长文开头的四种进入方式', '读者可以从一个具体场景、一项关键数据、一个常见误解或一个待解决的问题进入长文。选择取决于证据和阅读意图。'],
  ['案例研究如何呈现方法而非口号', '方法部分要呈现选择过程和适用条件，使读者能够判断哪些做法可以迁移，哪些依赖特定团队环境。'],
  ['知识库资料如何进入创作上下文', '知识库的价值取决于检索片段是否可追溯、是否保留来源以及是否能被编辑快速核实，而不仅是资料数量。'],
  ['把行业趋势写成对团队有用的判断', '趋势文章应解释变化的证据、影响范围和不确定性，再讨论读者可以观察的信号，而不是预测一个确定结局。'],
  ['编辑如何检查一篇文章的论证链', '检查论证时，从主张回溯证据，再确认中间推理没有跳步。删掉无法支撑结论的句子，通常比增加形容词更有效。'],
  ['将一次产品演示转化为教程', '演示记录的是讲解顺序，教程服务的是用户任务。重写时需要补上前置条件、预期结果和遇到异常时的分支。'],
  ['面向决策者的内容摘要结构', '决策摘要先给结论，再说明依据、影响和待决问题。用短段落组织信息，保留来源，避免把不确定性藏在脚注里。'],
  ['从用户反馈中形成可验证选题', '反馈适合生成问题，不适合直接证明问题普遍存在。下一步应补充样本、使用场景和影响程度，再决定是否扩展为专题。'],
]

function articleContent(title: string, lead: string, index: number): JSONContent {
  const paragraphs = [
    lead,
    `在「${title}」这个主题里，编辑的第一项工作是把判断和事实分开。事实需要可追溯，判断需要交代适用条件；两者边界清楚，读者才知道下一步如何使用信息。`,
    `实际操作时，可以先列出读者要完成的任务，再把资料、论点和例子放入对应位置。第 ${index + 1} 份草稿会保留这一结构，便于团队逐段核对、改写和补充来源。`,
    '发布前建议检查三件事：关键结论是否有证据，行动建议是否具体，文章是否说明当前已知的限制。完成这些检查后，再统一标题、摘要和渠道格式。',
  ]
  return {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '先从读者任务开始' }] },
      ...paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '编辑检查清单' }] },
      { type: 'bulletList', content: ['核对资料来源与发布日期', '标记结论适用范围', '确认标题、摘要和正文一致'].map((text) => ({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })) },
    ],
  }
}

export const seedDocuments: PassageDocument[] = articles.map(([title, lead], index) => {
  const day = 22 - (index % 22)
  const updatedAt = new Date(Date.UTC(2026, 10, Math.max(day, 1), 8 + (index % 9), 20)).toISOString()
  const status: PassageDocument['status'] = index === 0 ? 'editing' : index % 8 === 0 ? 'published' : index % 5 === 0 ? 'complete' : 'draft'
  const content = articleContent(title, lead, index)
  return {
    id: `doc-${String(index + 1).padStart(3, '0')}`,
    projectId: seedProjects[index % seedProjects.length].id,
    title,
    content,
    status,
    wordCount: countWords(content),
    createdAt: new Date(Date.UTC(2026, 8, 8 + index, 9, 0)).toISOString(),
    updatedAt,
    version: Math.max(1, 2 + (index % 4)),
    favorite: index === 0 || index === 7,
    publishedAt: status === 'published' ? updatedAt : undefined,
    tags: index % 2 === 0 ? ['编辑方法', '内容策略'] : ['产品内容', '工作流'],
  }
})

export const seedAgentRuns: AgentRun[] = [
  {
    id: 'run-seed-completed', documentId: 'doc-001', topic: '为产品发布文章建立可信的内容结构', status: 'completed', progress: 100,
    createdAt: '2026-11-22T13:10:00.000Z', updatedAt: '2026-11-22T13:14:28.000Z',
    steps: [
      { name: 'Topic Agent', status: 'completed', input: '产品发布文章需要让读者理解用户问题、产品选择和承诺边界。', output: '主题聚焦于如何用可验证的信息建立产品叙事。', durationMs: 812, log: ['识别核心读者为产品决策者。', '输出主题与读者目标。'] },
      { name: 'Title Agent', status: 'completed', input: '主题聚焦于用可验证的信息建立产品叙事。', output: '从一次发布开始：创建可信的产品叙事', durationMs: 640, log: ['结合目标受众生成标题候选。'] },
      { name: 'Outline Agent', status: 'completed', input: '标题：从一次发布开始：创建可信的产品叙事', output: '读者遇到的问题\n产品做出的选择\n用证据验证承诺\n说明适用边界', durationMs: 1130, log: ['按读者理解顺序排列章节。'] },
      { name: 'Writing Agent', status: 'completed', input: '使用已确认的大纲撰写文章初稿。', output: '已根据四个章节生成结构化正文，并保留待编辑的证据位置。', durationMs: 1400, log: ['完成正文初稿。'] },
      { name: 'Review Agent', status: 'completed', input: '检查正文中的主张、证据和适用范围。', output: '发现一处需要补充来源的产品能力说明。', durationMs: 720, log: ['完成逻辑与边界检查。'] },
      { name: 'Final Editor', status: 'completed', input: '应用审核意见并整理交付结构。', output: '生成可供编辑继续修改的交付版本。', durationMs: 510, log: ['输出最终编辑建议。'] },
    ],
  },
  {
    id: 'run-seed-review', documentId: 'doc-003', topic: '从用户反馈中形成可验证选题', status: 'failed', progress: 50,
    createdAt: '2026-11-21T09:30:00.000Z', updatedAt: '2026-11-21T09:31:42.000Z',
    steps: [
      { name: 'Topic Agent', status: 'completed', input: '整理近期用户反馈并形成文章选题。', output: '选题：把反馈中的重复问题转化为可验证的产品假设。', durationMs: 760, log: ['合并同类问题并保留用户场景。'] },
      { name: 'Title Agent', status: 'completed', input: '围绕重复反馈生成准确、不夸大的标题。', output: '从用户反馈中形成可验证选题', durationMs: 590, log: ['选择描述性标题。'] },
      { name: 'Outline Agent', status: 'completed', input: '为选题构造包含证据检查的文章大纲。', output: '反馈来源\n问题归类\n验证方法\n下一步行动', durationMs: 980, log: ['输出章节顺序。'] },
      { name: 'Writing Agent', status: 'failed', input: '根据已确认的大纲撰写草稿。', output: '', durationMs: 210, log: ['缺少可引用的访谈样本，已停止生成并保留当前大纲。'] },
      { name: 'Review Agent', status: 'skipped', input: '', output: '', durationMs: 0, log: ['前置阶段未完成，跳过审核。'] },
      { name: 'Final Editor', status: 'skipped', input: '', output: '', durationMs: 0, log: ['前置阶段未完成，跳过最终编辑。'] },
    ],
  },
]

export const seedUsage: AiUsageRecord[] = [
  { id: 'usage-seed-title', task: '标题生成', documentId: 'doc-001', createdAt: '2026-11-22T13:11:00.000Z', words: 42 },
  { id: 'usage-seed-outline', task: '大纲生成', documentId: 'doc-001', createdAt: '2026-11-22T13:11:45.000Z', words: 96 },
  { id: 'usage-seed-writing', task: '正文生成', documentId: 'doc-001', createdAt: '2026-11-22T13:12:30.000Z', words: 684 },
  { id: 'usage-seed-review', task: '内容审核', documentId: 'doc-003', createdAt: '2026-11-21T09:31:00.000Z', words: 18 },
  { id: 'usage-seed-rewrite', task: '语气改写', documentId: 'doc-002', createdAt: '2026-11-20T15:24:00.000Z', words: 126 },
]

export const seedTemplates: TemplateRecord[] = [
  { id: 'tpl-guide', title: '产品教程', category: '教程', description: '围绕一个明确任务组织步骤、前置条件和故障处理。', outline: ['适用场景', '开始前准备', '操作步骤', '常见问题', '下一步'], favorite: true },
  { id: 'tpl-launch', title: '产品发布稿', category: '产品介绍', description: '从用户问题、产品变化和行动入口讲清一次发布。', outline: ['用户遇到的问题', '本次变化', '关键能力', '可用范围', '开始使用'], favorite: false },
  { id: 'tpl-analysis', title: '行业观察', category: '行业分析', description: '用来源和数据支撑趋势判断，清楚呈现不确定性。', outline: ['核心判断', '变化信号', '影响范围', '不同解释', '观察指标'], favorite: false },
  { id: 'tpl-opinion', title: '观点文章', category: '观点文章', description: '提出具体主张，给出证据、反方观点和适用边界。', outline: ['主张', '背景', '论据', '可能的异议', '结论与边界'], favorite: false },
  { id: 'tpl-news', title: '新闻稿', category: '新闻稿', description: '以事实为主线，提供准确的组织、产品与时间信息。', outline: ['新闻要点', '背景信息', '负责人说明', '相关资料', '联系方式'], favorite: false },
  { id: 'tpl-marketing', title: '营销文案', category: '营销文案', description: '从受众需求和可验证价值出发，形成清晰行动路径。', outline: ['受众场景', '核心价值', '证明材料', '适用对象', '行动入口'], favorite: false },
]

export const seedPrompts: PromptRecord[] = [
  { id: 'prompt-clear', title: '清晰的产品解释', category: '产品内容', body: '从读者要完成的任务开始。用可核实的事实说明产品如何提供帮助，避免未经验证的绝对承诺。', favorite: true, updatedAt: '2026-11-10T10:00:00.000Z' },
  { id: 'prompt-editor', title: '编辑审阅清单', category: '编辑', body: '逐段检查主张、证据与推理。保留作者原意，标出缺少来源、适用范围和下一步行动。不要替作者虚构资料。', favorite: false, updatedAt: '2026-11-12T10:00:00.000Z' },
  { id: 'prompt-research', title: '研究型长文结构', category: '研究', body: '区分已知事实、合理推论与不确定性。引用来源时保留名称和日期，呈现不同解释并说明结论适用边界。', favorite: false, updatedAt: '2026-11-14T10:00:00.000Z' },
  { id: 'prompt-warm', title: '把语气调整得更自然', category: '语气', body: '保持信息准确，把冗长句拆成自然短句。避免口号式语言，直接称呼读者并提供具体、可完成的建议。', favorite: false, updatedAt: '2026-11-18T10:00:00.000Z' },
  { id: 'prompt-seo', title: '搜索摘要与标题', category: 'SEO', body: '使用读者可能搜索的清晰词语。标题承诺应与正文一致；摘要概括文章解决的问题，不堆叠关键词。', favorite: false, updatedAt: '2026-11-20T10:00:00.000Z' },
]
