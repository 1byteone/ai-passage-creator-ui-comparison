import { db, estimateWords, initializeDatabase } from './database'
import { maybeDelay, maybeFail } from './test-controls'
import type { JSONContent } from '@tiptap/react'
import type { AgentRun, AgentStep, CanvasEdge, CanvasNode, DocumentStatus, DocumentVersion, KnowledgeBase, KnowledgeCitation, PassageDocument, Project, PublishRecord, UiKit } from './types'

export interface DocumentQuery {
  search?: string
  status?: DocumentStatus | 'all'
  projectId?: string | 'all'
  page?: number
  pageSize?: number
  sort?: 'updatedAt' | 'title' | 'wordCount'
  direction?: 'asc' | 'desc'
}

export type ProjectDocumentFilter = 'all' | 'active' | 'empty'

export const workspaceService = {
  async getSnapshot() {
    await maybeDelay('getSnapshot')
    maybeFail('getSnapshot')
    const [projects, documents, templates, prompts, knowledgeBases, versions, agentRuns, canvasNodes, canvasEdges, usage, publications] = await Promise.all([
      db.projects.orderBy('updatedAt').reverse().toArray(), db.documents.orderBy('updatedAt').reverse().toArray(), db.templates.toArray(), db.prompts.toArray(), db.knowledgeBases.toArray(), db.versions.orderBy('createdAt').reverse().toArray(), db.agentRuns.orderBy('createdAt').reverse().toArray(), db.canvasNodes.toArray(), db.canvasEdges.toArray(), db.usage.orderBy('createdAt').reverse().toArray(), db.publications.orderBy('publishedAt').reverse().toArray(),
    ])
    return { projects, documents, templates, prompts, knowledgeBases, versions, agentRuns, canvasNodes, canvasEdges, usage, publications }
  },
  async queryDocuments(query: DocumentQuery) {
    await maybeDelay('queryDocuments')
    maybeFail('queryDocuments')
    const search = query.search?.trim().toLocaleLowerCase() ?? ''
    const all = await db.documents.toArray()
    const filtered = all.filter((doc) => {
      const project = query.projectId && query.projectId !== 'all' ? doc.projectId === query.projectId : true
      const status = !query.status || query.status === 'all' ? true : doc.status === query.status
      const matches = !search || `${doc.title} ${doc.tags.join(' ')}`.toLocaleLowerCase().includes(search)
      return project && status && matches
    })
    const sort = query.sort ?? 'updatedAt'
    const direction = query.direction === 'asc' ? 1 : -1
    filtered.sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'zh-CN') * direction
      if (sort === 'wordCount') return (a.wordCount - b.wordCount) * direction
      return a.updatedAt.localeCompare(b.updatedAt) * direction
    })
    const pageSize = Math.max(1, query.pageSize ?? 8)
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
    const page = Math.min(Math.max(1, query.page ?? 1), pageCount)
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageCount }
  },
  filterProjects(projects: Project[], documentsByProject: ReadonlyMap<string, readonly PassageDocument[]>, search: string, filter: ProjectDocumentFilter) {
    const query = search.trim().toLocaleLowerCase('zh-CN')
    return projects.filter((project) => {
      const hasDocuments = Boolean(documentsByProject.get(project.id)?.length)
      if (filter === 'active' && !hasDocuments) return false
      if (filter === 'empty' && hasDocuments) return false
      return [project.name, project.description, ...project.tags].some((value) => value.toLocaleLowerCase('zh-CN').includes(query))
    })
  },
  async createProject(input: Pick<Project, 'name' | 'description' | 'tags'>) {
    await maybeDelay('createProject')
    maybeFail('createProject')
    const name = input.name.trim()
    if (!name) throw new Error('项目名称不能为空。')
    const now = new Date().toISOString()
    const project: Project = { id: crypto.randomUUID(), name, description: input.description.trim(), cover: 'moss', tags: input.tags, createdAt: now, updatedAt: now, favorite: false }
    await db.projects.add(project)
    return project
  },
  async updateProject(id: string, input: Partial<Pick<Project, 'name' | 'description' | 'tags' | 'favorite'>>) {
    await maybeDelay('updateProject')
    maybeFail('updateProject')
    if (input.name !== undefined && !input.name.trim()) throw new Error('项目名称不能为空。')
    const changed = await db.projects.update(id, { ...input, name: input.name?.trim(), updatedAt: new Date().toISOString() })
    if (!changed) throw new Error('项目不存在或已被删除。')
  },
  async deleteProject(id: string) {
    await maybeDelay('deleteProject')
    maybeFail('deleteProject')
    const docs = await db.documents.where('projectId').equals(id).count()
    if (docs > 0) throw new Error(`该项目仍关联 ${docs} 篇文档。请先将文档移出项目或删除文档。`)
    await db.projects.delete(id)
  },
  async createDocument(projectId: string | null, title = '未命名文章') {
    await maybeDelay('createDocument')
    maybeFail('createDocument')
    if (projectId && !(await db.projects.get(projectId))) throw new Error('目标项目不存在。')
    const now = new Date().toISOString()
    const doc: PassageDocument = { id: crypto.randomUUID(), projectId, title, content: { type: 'doc', content: [{ type: 'paragraph' }] }, status: 'draft', wordCount: 0, createdAt: now, updatedAt: now, version: 1, favorite: false, tags: [] }
    await db.transaction('rw', db.documents, db.versions, async () => {
      await db.documents.add(doc)
      await this.createVersion(doc, '创建文档')
    })
    return doc
  },
  async createCanvasDocument(input: { projectId: string; title: string; sections: Array<{ title: string; body: string }> }) {
    const title = input.title.trim()
    const sections = input.sections.map((section) => ({ title: section.title.trim(), body: section.body.trim() }))
    if (!title || !input.projectId || !sections.length || sections.some((section) => !section.title || !section.body)) {
      throw new Error('请选择项目，并填写文章标题和每一节的内容。')
    }
    await maybeDelay('createDocument')
    maybeFail('createDocument')
    const content: JSONContent = { type: 'doc', content: sections.flatMap((section) => [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: section.title }] },
      ...section.body.split(/\r?\n/u).filter((line) => line.trim()).map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })),
    ]) }
    return db.transaction('rw', db.projects, db.documents, db.versions, async () => {
      if (!(await db.projects.get(input.projectId))) throw new Error('目标项目已删除，请重新选择。')
      const now = new Date().toISOString()
      const doc: PassageDocument = {
        id: crypto.randomUUID(), projectId: input.projectId, title, content, status: 'editing',
        wordCount: estimateWords(content), createdAt: now, updatedAt: now, version: 1, favorite: false, tags: [],
      }
      await db.documents.add(doc)
      // A failed version write must also roll back the article.
      maybeFail('updateDocument')
      const version = await this.createVersion(doc, '从创作画布转入')
      return { document: doc, version }
    })
  },
  async updateDocument(id: string, patch: Partial<Pick<PassageDocument, 'title' | 'summary' | 'citations' | 'content' | 'status' | 'favorite' | 'projectId' | 'tags'>>, skipTestControls = false) {
    if (!skipTestControls) {
      await maybeDelay('updateDocument')
      maybeFail('updateDocument')
    }
    if (patch.title !== undefined && !patch.title.trim()) throw new Error('文章标题不能为空。')
    if (patch.projectId && !(await db.projects.get(patch.projectId))) throw new Error('目标项目不存在。')
    const current = await db.documents.get(id)
    if (!current) throw new Error('文档不存在或已被删除。')
    const content = patch.content ?? current.content
    const { title, ...changes } = patch
    await db.documents.update(id, { ...changes, ...(title === undefined ? {} : { title: title.trim() }), wordCount: estimateWords(content), updatedAt: new Date().toISOString() })
  },
  async moveDocument(id: string, projectId: string | null) {
    if (projectId && !(await db.projects.get(projectId))) throw new Error('目标项目不存在。')
    await this.updateDocument(id, { projectId })
  },
  async deleteDocument(id: string) {
    await maybeDelay('deleteDocument')
    maybeFail('deleteDocument')
    await db.transaction('rw', [db.documents, db.versions, db.agentRuns, db.publications, db.canvasNodes, db.canvasEdges], async () => {
      const linkedNodeIds = await db.canvasNodes.where('documentId').equals(id).primaryKeys()
      if (linkedNodeIds.length) {
        await db.canvasEdges.where('from').anyOf(linkedNodeIds as string[]).delete()
        await db.canvasEdges.where('to').anyOf(linkedNodeIds as string[]).delete()
      }
      await db.canvasNodes.where('documentId').equals(id).delete()
      await db.documents.delete(id)
      await db.versions.where('documentId').equals(id).delete()
      await db.agentRuns.where('documentId').equals(id).delete()
      await db.publications.where('documentId').equals(id).delete()
    })
  },
  async createVersion(doc: PassageDocument, note: string) {
    const version: DocumentVersion = { id: crypto.randomUUID(), documentId: doc.id, version: doc.version, title: doc.title, content: structuredClone(doc.content), citations: structuredClone(doc.citations), createdAt: new Date().toISOString(), note }
    await db.versions.add(version)
    return version
  },
  async snapshotDocument(id: string, note: string) {
    return db.transaction('rw', db.documents, db.versions, async () => {
      const doc = await db.documents.get(id)
      if (!doc) throw new Error('文档不存在。')
      const nextVersion = doc.version + 1
      const createdAt = new Date().toISOString()
      const version: DocumentVersion = { id: crypto.randomUUID(), documentId: doc.id, version: nextVersion, title: doc.title, content: structuredClone(doc.content), citations: structuredClone(doc.citations), createdAt, note }
      await db.documents.update(id, { version: nextVersion, updatedAt: createdAt })
      await db.versions.add(version)
      return version
    })
  },
  async restoreVersion(versionId: string) {
    await maybeDelay('restoreVersion')
    maybeFail('restoreVersion')
    await db.transaction('rw', db.documents, db.versions, async () => {
      const version = await db.versions.get(versionId)
      if (!version) throw new Error('找不到要恢复的版本。')
      const doc = await db.documents.get(version.documentId)
      if (!doc) throw new Error('对应文档已不存在。')
      const backupVersion = doc.version + 1
      const nextVersion = backupVersion + 1
      const restoredAt = new Date().toISOString()
      const content = structuredClone(version.content)
      await db.versions.add({ id: crypto.randomUUID(), documentId: doc.id, version: backupVersion, title: doc.title, content: structuredClone(doc.content), citations: structuredClone(doc.citations), createdAt: restoredAt, note: '恢复前的正文' })
      await db.documents.update(doc.id, { title: version.title, content, citations: structuredClone(version.citations), wordCount: estimateWords(content), version: nextVersion, updatedAt: restoredAt })
      await db.versions.add({ id: crypto.randomUUID(), documentId: doc.id, version: nextVersion, title: version.title, content, citations: structuredClone(version.citations), createdAt: restoredAt, note: `恢复自版本 ${version.version}` })
    })
  },
  async getVersions(documentId: string) {
    return db.versions.where('documentId').equals(documentId).reverse().sortBy('createdAt')
  },
  async recordUsage(task: string, documentId?: string, words = 0) {
    await maybeDelay('recordUsage')
    maybeFail('recordUsage')
    await db.usage.add({ id: crypto.randomUUID(), task, documentId, createdAt: new Date().toISOString(), words })
  },
  async toggleTemplate(id: string) {
    const template = await db.templates.get(id)
    if (!template) throw new Error('模板不存在。')
    await db.templates.update(id, { favorite: !template.favorite })
  },
  async togglePrompt(id: string) {
    const prompt = await db.prompts.get(id)
    if (!prompt) throw new Error('提示词不存在。')
    await db.prompts.update(id, { favorite: !prompt.favorite, updatedAt: new Date().toISOString() })
  },
  async publishDocument(input: Omit<PublishRecord, 'id' | 'publishedAt'>) {
    if (!input.title.trim()) throw new Error('发布标题不能为空。')
    const doc = await db.documents.get(input.documentId)
    if (!doc) throw new Error('文档不存在。')
    const record: PublishRecord = { ...input, id: crypto.randomUUID(), publishedAt: new Date().toISOString() }
    await db.transaction('rw', db.publications, db.documents, async () => {
      await db.publications.add(record)
      await db.documents.update(doc.id, { status: 'published', publishedAt: record.publishedAt, updatedAt: record.publishedAt })
    })
    return record
  },
  async retrieveKnowledge(projectId: string, sourceIds: string[], query: string): Promise<KnowledgeCitation[]> {
    if (!sourceIds.length) return []
    const bases = (await db.knowledgeBases.toArray()).filter((base) => !base.projectId || base.projectId === projectId)
    const terms = [...new Set(query.toLowerCase().match(/[a-z0-9]{2,}|[\p{Script=Han}]{2}/gu) ?? [])]
    return sourceIds.map((sourceId) => {
      const base = bases.find((item) => item.sources.some((source) => source.id === sourceId))
      const source = base?.sources.find((item) => item.id === sourceId)
      if (!base || !source || !source.chunks.length || (source.type === 'pdf' && source.extraction !== 'manual')) {
        throw new Error('有已选资料被删除或无法使用。请返回创作简报重新选择。')
      }
      const ranked = source.chunks.map((text, index) => ({ text, index, score: terms.filter((term) => text.toLowerCase().includes(term)).length }))
        .sort((first, second) => second.score - first.score || first.index - second.index)
      const best = ranked[0]
      return { baseId: base.id, sourceId, sourceName: source.name, chunkIndex: best.index, text: best.text }
    })
  },
  async saveKnowledgeBase(item: KnowledgeBase) {
    await maybeDelay('saveKnowledgeBase')
    maybeFail('saveKnowledgeBase')
    if (!item.name.trim()) throw new Error('知识库名称不能为空。')
    if (item.projectId && !(await db.projects.get(item.projectId))) throw new Error('绑定的项目已不存在。')
    await db.knowledgeBases.put(item)
  },
  async deleteKnowledgeBase(id: string) {
    await db.knowledgeBases.delete(id)
  },
  async saveCanvas(nodes: CanvasNode[], edges: CanvasEdge[]) {
    await maybeDelay('saveCanvas')
    maybeFail('saveCanvas')
    await db.transaction('rw', db.canvasNodes, db.canvasEdges, async () => {
      await db.canvasNodes.clear()
      await db.canvasEdges.clear()
      if (nodes.length) await db.canvasNodes.bulkPut(nodes)
      if (edges.length) await db.canvasEdges.bulkPut(edges)
    })
  },
  async completeAgentRun(run: AgentRun, input: Pick<PassageDocument, 'title' | 'content' | 'citations'>) {
    await maybeDelay('updateDocument')
    maybeFail('updateDocument')
    await maybeDelay('recordUsage')
    return db.transaction('rw', db.documents, db.versions, db.agentRuns, db.usage, async () => {
      await this.updateDocument(run.documentId, { title: input.title, content: input.content, citations: input.citations, status: 'editing' }, true)
      await this.snapshotDocument(run.documentId, '智能体工作流正文初稿')
      maybeFail('recordUsage')
      await db.usage.add({ id: crypto.randomUUID(), task: '六阶段智能体工作流', documentId: run.documentId, createdAt: run.updatedAt, words: estimateWords(input.content) })
      await db.agentRuns.put(run)
      const document = await db.documents.get(run.documentId)
      if (!document) throw new Error('文档不存在或已被删除。')
      return document
    })
  },
  async markInterruptedRun(id: string) {
    await db.transaction('rw', db.agentRuns, async () => {
      const run = await db.agentRuns.get(id)
      if (!run || !['pending', 'running', 'paused'].includes(run.status)) return
      const step = run.steps.find((item) => item.status === 'running') ?? run.steps.find((item) => item.status === 'pending')
      if (step) { step.status = 'cancelled'; step.log.push('页面重新加载，执行已中断。可使用原配置新建。') }
      for (const remaining of run.steps) {
        if (remaining.status === 'pending') remaining.status = 'skipped'
      }
      await db.agentRuns.put({ ...run, status: 'cancelled', cancellationReason: 'reload', updatedAt: new Date().toISOString() })
    })
  },
  async saveAgentRun(run: AgentRun) {
    await db.agentRuns.put(run)
  },
  async getBackup() {
    return db.transaction('r', db.tables, async () => {
      const data = await Promise.all(db.tables.map(async (table) => [table.name, await table.toArray()] as const))
      return { exportedAt: new Date().toISOString(), ...Object.fromEntries(data) }
    })
  },
  async resetDemoData() {
    await db.delete()
    await db.open()
    await initializeDatabase()
    return db.transaction('r', db.canvasNodes, db.canvasEdges, async () => ({
      canvasNodes: await db.canvasNodes.toArray(),
      canvasEdges: await db.canvasEdges.toArray(),
    }))
  },
  async currentKit(): Promise<UiKit> {
    const value = localStorage.getItem('lingxi-ui-kit')
    return value === 'align' || value === 'daisy' || value === 'heroui' ? value : 'coss'
  },
}

export function newAgentSteps(topic: string): AgentStep[] {
  const names = ['Topic Agent', 'Title Agent', 'Outline Agent', 'Writing Agent', 'Review Agent', 'Final Editor']
  return names.map((name) => ({ name, status: 'pending', input: topic, output: '', durationMs: 0, log: ['等待上一步输出。'] }))
}
