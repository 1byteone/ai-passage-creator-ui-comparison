import Dexie, { type EntityTable } from 'dexie'
import type { AgentRun, AiUsageRecord, CanvasEdge, CanvasNode, DocumentVersion, KnowledgeBase, PassageDocument, Project, PromptRecord, PublishRecord, TemplateRecord } from './types'
import { seedAgentRuns, seedDocuments, seedProjects, seedPrompts, seedTemplates, seedUsage } from './seed'
import { countWords } from './utils'

export class PassageDatabase extends Dexie {
  projects!: EntityTable<Project, 'id'>
  documents!: EntityTable<PassageDocument, 'id'>
  versions!: EntityTable<DocumentVersion, 'id'>
  agentRuns!: EntityTable<AgentRun, 'id'>
  knowledgeBases!: EntityTable<KnowledgeBase, 'id'>
  canvasNodes!: EntityTable<CanvasNode, 'id'>
  canvasEdges!: EntityTable<CanvasEdge, 'id'>
  templates!: EntityTable<TemplateRecord, 'id'>
  prompts!: EntityTable<PromptRecord, 'id'>
  usage!: EntityTable<AiUsageRecord, 'id'>
  publications!: EntityTable<PublishRecord, 'id'>

  constructor() {
    super('lingxi-writing-workspace')
    this.version(1).stores({
      projects: 'id, name, updatedAt, favorite',
      documents: 'id, projectId, title, status, updatedAt, favorite, *tags',
      versions: 'id, documentId, version, createdAt',
      agentRuns: 'id, documentId, status, createdAt',
      knowledgeBases: 'id, projectId, name',
      canvasNodes: 'id, type, updatedAt, documentId',
      canvasEdges: 'id, from, to',
      templates: 'id, category, favorite',
      prompts: 'id, category, favorite, updatedAt',
      usage: 'id, task, createdAt, documentId',
      publications: 'id, documentId, publishedAt',
    })
  }
}

export const db = new PassageDatabase()

function estimateWords(value: unknown): number {
  return countWords(value)
}

export { estimateWords }

let initializationPromise: Promise<void> | null = null

const legacyPromptCopy = {
  'prompt-editor': {
    title: '編輯審閱清單',
    category: '編輯',
    body: '逐段檢查主張、證據與推理。保留作者原意，標出缺少來源、適用範圍和下一步行動。不要替作者虛構資料。',
  },
  'prompt-research': {
    title: '研究型長文結構',
    category: '研究',
    body: '區分已知事實、合理推論與不確定性。引用來源時保留名稱和日期，呈現不同解釋並說明結論適用邊界。',
  },
  'prompt-warm': {
    title: '把語氣調整得更自然',
    category: '語氣',
    body: '保持資訊準確，把冗長句拆成自然短句。避免口號式語言，直接稱呼讀者並提供具體、可完成的建議。',
  },
  'prompt-seo': {
    title: '搜尋摘要與標題',
    category: 'SEO',
    body: '使用讀者可能搜尋的清晰詞語。標題承諾應與正文一致；摘要概括文章解決的問題，不堆疊關鍵詞。',
  },
} as const

export function initializeDatabase() {
  if (!initializationPromise) {
    initializationPromise = seedInitialData().finally(() => { initializationPromise = null })
  }
  return initializationPromise
}

async function seedInitialData() {
  const projectCount = await db.projects.count()
  if (projectCount === 0) {
    const first = seedDocuments[0]
    await db.transaction('rw', db.projects, db.documents, db.versions, db.templates, db.prompts, async () => {
      await db.projects.bulkAdd(seedProjects)
      await db.documents.bulkAdd(seedDocuments)
      await db.templates.bulkAdd(seedTemplates)
      await db.prompts.bulkAdd(seedPrompts)
      await db.versions.add({ id: `${first.id}-v1`, documentId: first.id, version: 1, title: first.title, content: first.content, createdAt: first.createdAt, note: '初稿' })
      await db.versions.add({ id: `${first.id}-v2`, documentId: first.id, version: 2, title: first.title, content: first.content, createdAt: first.updatedAt, note: '编辑工作副本' })
    })
    await db.transaction('rw', db.knowledgeBases, db.canvasNodes, db.canvasEdges, async () => {
      await db.knowledgeBases.add({
        id: 'kb-brand', name: '品牌与产品资料', description: '品牌语气、产品事实与编辑政策。', projectId: seedProjects[0].id, createdAt: '2026-10-12T09:00:00.000Z',
        sources: [
          { id: 'src-tone', name: '品牌语气指南.md', type: 'markdown', content: '表达清晰、诚实、具体。先描述用户任务，再说明产品能力。避免绝对化承诺。', chunks: ['表达清晰、诚实、具体。先描述用户任务，再说明产品能力。', '避免绝对化承诺；说明适用范围与已知限制。'], createdAt: '2026-10-12T09:00:00.000Z' },
          { id: 'src-product', name: '产品事实清单.txt', type: 'text', content: '灵犀支持协作文档、版本快照、知识片段引用和 Markdown 导出。', chunks: ['支持协作文档与版本快照。', '支持知识片段引用和 Markdown 导出。'], createdAt: '2026-10-14T09:00:00.000Z' },
        ],
      })
      await db.canvasNodes.bulkAdd([
        { id: 'node-inspiration', type: 'inspiration', title: '选题灵感', body: '从编辑如何验证 AI 建议切入，强调原文控制权。', x: 80, y: 90, color: 'sage', updatedAt: new Date().toISOString() },
        { id: 'node-outline', type: 'outline', title: '文章结构', body: '编辑痛点\n可审阅的建议\n接受与恢复\n团队工作流', x: 420, y: 90, color: 'blue', updatedAt: new Date().toISOString() },
        { id: 'node-document', type: 'document', title: '产品叙事初稿', body: '关联已有文章，作为正式文档继续编辑。', x: 760, y: 90, color: 'coral', documentId: first.id, updatedAt: new Date().toISOString() },
      ])
      await db.canvasEdges.bulkAdd([{ id: 'edge-1', from: 'node-inspiration', to: 'node-outline', label: '整理为' }, { id: 'edge-2', from: 'node-outline', to: 'node-document', label: '形成文章' }])
    })
  }
  if (await db.templates.count() === 0) await db.templates.bulkAdd(seedTemplates)
  if (await db.prompts.count() === 0) await db.prompts.bulkAdd(seedPrompts)
  await migrateLegacyPromptCopy()
  const documentIds = new Set((await db.documents.toCollection().primaryKeys()).map(String))
  if (await db.agentRuns.count() === 0) {
    const runs = seedAgentRuns.filter((run) => documentIds.has(run.documentId))
    if (runs.length) await db.agentRuns.bulkAdd(runs)
  }
  if (await db.usage.count() === 0) {
    const usage = seedUsage.filter((record) => !record.documentId || documentIds.has(record.documentId))
    if (usage.length) await db.usage.bulkAdd(usage)
  }
}

async function migrateLegacyPromptCopy() {
  await db.transaction('rw', db.prompts, async () => {
    await Promise.all(seedPrompts.map(async (current) => {
      const legacy = legacyPromptCopy[current.id as keyof typeof legacyPromptCopy]
      if (!legacy) return
      const record = await db.prompts.get(current.id)
      if (!record) return
      const changes: Partial<PromptRecord> = {}
      for (const field of ['title', 'category', 'body'] as const) {
        if (record[field] === legacy[field] && record[field] !== current[field]) changes[field] = current[field]
      }
      if (Object.keys(changes).length > 0) await db.prompts.update(current.id, changes)
    }))
  })
}
