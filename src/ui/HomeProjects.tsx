import { useMemo, useState } from 'react'
import { Button as HeroButton, Tabs as HeroTabs } from '@heroui/react'
import { ChevronRight, Files, Plus } from 'lucide-react'
import { documentStatusLabels } from '../lib/document-status'
import { formatDate } from '../lib/utils'
import { workspaceService } from '../lib/services'
import { useWorkspaceStore } from '../store/workspace'
import type { AgentRun, PassageDocument, Project, UiKit } from '../lib/types'
import type { PageKey } from './App'
import { UiBadge, UiButton } from './primitives'
import { WorkspaceOverlay } from './WorkspaceOverlay'
import { DashboardView } from './DashboardViews'
import { ProjectCatalog } from './ProjectViews'


export function PageHeading({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: React.ReactNode }) {
  return <section className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{actions && <div className="heading-actions">{actions}</div>}</section>
}

export function HomePage({ kit, projects, documents, onCreateProject, onCreateDoc, onOpenDoc, onOpenProject, onOpenRun, onRetryRun, onStart, onNavigate, onCompare }: {
  kit: UiKit; projects: Project[]; documents: PassageDocument[]; onCreateProject: () => void; onCreateDoc: () => void; onOpenDoc: (document: PassageDocument) => void; onOpenProject: (project: Project) => void; onOpenRun: (id: string) => void; onRetryRun: (run: AgentRun) => void; onStart: () => void; onNavigate: (page: PageKey) => void; onCompare: () => void
}) {
  const usage = useWorkspaceStore((state) => state.usage)
  const agentRuns = useWorkspaceStore((state) => state.agentRuns)
  const published = documents.filter((doc) => doc.status === 'published').length
  const drafts = documents.filter((doc) => doc.status === 'draft').length
  const words = documents.reduce((sum, doc) => sum + doc.wordCount, 0)
  const activity = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setDate(date.getDate() - (6 - index))
    return { label: new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(date), count: documents.filter((doc) => new Date(doc.updatedAt).toDateString() === date.toDateString()).length }
  }), [documents])
  return <DashboardView kit={kit} projects={projects} documents={documents} agentRuns={agentRuns} usageCount={usage.length} publishedCount={published} draftCount={drafts} wordCount={words} activity={activity} onCreateProject={onCreateProject} onCreateDoc={onCreateDoc} onOpenDoc={onOpenDoc} onOpenProject={onOpenProject} onOpenRun={onOpenRun} onRetryRun={onRetryRun} onStart={onStart} onNavigate={onNavigate} onCompare={onCompare} />
}

export function ProjectsPage({ kit, projects, documents, selectedProject, onSelect, onCreate, onEdit, onOpenDoc, onToast, onRefresh }: {
  kit: UiKit; projects: Project[]; documents: PassageDocument[]; selectedProject: Project | null; onSelect: (id: string | null) => void; onCreate: () => void; onEdit: (project: Project) => void; onOpenDoc: (doc: PassageDocument) => void; onToast: (text: string, tone?: 'success' | 'error') => void; onRefresh: () => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [removeState, setRemoveState] = useState<{ status: 'idle' | 'pending' | 'failed'; message: string }>({ status: 'idle', message: '' })
  const selectedDocs = selectedProject ? documents.filter((doc) => doc.projectId === selectedProject.id) : []
  const removeProject = async (project: Project) => {
    if (removeState.status === 'pending') return
    if (!window.confirm(`确定删除「${project.name}」？有文档关联时会阻止删除。`)) return
    setRemoveState({ status: 'pending', message: '正在检查关联文章并删除项目…' })
    try {
      await workspaceService.deleteProject(project.id)
      await onRefresh()
      onSelect(null)
      onToast('项目已删除。')
      setRemoveState({ status: 'idle', message: '' })
    } catch (error) {
      const message = error instanceof Error ? error.message : '删除失败。'
      setRemoveState({ status: 'failed', message })
      onToast(message, 'error')
    }
  }
  return <div className={`page-stack projects-page projects-page-${kit}`}><ProjectPageHeading kit={kit} onCreate={onCreate} />
    <ProjectCatalog kit={kit} projects={projects} documents={documents} selectedProjectId={selectedProject?.id ?? null} query={query} onQuery={setQuery} onSelect={(project) => onSelect(project.id)} onEdit={onEdit} onCreate={onCreate} />
    {selectedProject && <WorkspaceOverlay key={selectedProject.id} kit={kit} kind="detail" title={selectedProject.name} onClose={() => onSelect(null)}>
      <div className={kit === 'heroui' ? 'hero-project-overview' : undefined}>
        <p className="drawer-description">{selectedProject.description || '尚未新增项目描述。'}</p>
        {selectedProject.tags.length > 0 && <div className="drawer-tags">{selectedProject.tags.map((tag) => <UiBadge kit={kit} key={tag}>{tag}</UiBadge>)}</div>}
        <dl className="detail-list">
          <div><dt>创建时间</dt><dd>{formatDate(selectedProject.createdAt, { year: 'numeric', month: 'long', day: 'numeric' })}</dd></div>
          <div><dt>最近更新</dt><dd>{formatDate(selectedProject.updatedAt, { year: 'numeric', month: 'long', day: 'numeric' })}</dd></div>
          <div><dt>文章数量</dt><dd>{selectedDocs.length}</dd></div>
        </dl>
      </div>
      {kit !== 'heroui' && <>
        <div className="drawer-section-head"><h3>项目文档</h3><span>{selectedDocs.length}</span></div>
        <div className="drawer-doc-list">{selectedDocs.slice(0, 8).map((doc) => <button key={doc.id} onClick={() => onOpenDoc(doc)}><Files size={14} /><span>{doc.title}</span><ChevronRight size={13} /></button>)}</div>
      </>}
      {removeState.message && <p className="project-action-feedback" role={removeState.status === 'failed' ? 'alert' : 'status'} aria-live="polite" data-action-status={removeState.status}>{removeState.message}</p>}
      <div className="drawer-actions">
        <UiButton kit={kit} variant="neutral" disabled={removeState.status === 'pending'} onClick={() => onEdit(selectedProject)}>编辑项目</UiButton>
        {kit === 'heroui'
          ? <HeroButton variant="danger-soft" isDisabled={removeState.status === 'pending'} onPress={() => removeProject(selectedProject)}>{removeState.status === 'pending' ? '正在删除…' : '删除项目'}</HeroButton>
          : <UiButton kit={kit} variant="danger" disabled={removeState.status === 'pending'} onClick={() => removeProject(selectedProject)}>{removeState.status === 'pending' ? '正在删除…' : '删除项目'}</UiButton>}
      </div>
      {kit === 'heroui' && <HeroProjectDocuments documents={selectedDocs} onOpenDoc={onOpenDoc} />}
    </WorkspaceOverlay>}
  </div>
}

function isWritingDocument(document: PassageDocument) {
  return document.status === 'draft' || document.status === 'editing'
}

function HeroProjectDocuments({ documents, onOpenDoc }: { documents: PassageDocument[]; onOpenDoc: (document: PassageDocument) => void }) {
  const newestFirst = [...documents].sort((first, second) => Date.parse(second.updatedAt) - Date.parse(first.updatedAt))
  const writingDocuments = newestFirst.filter(isWritingDocument)

  const renderDocuments = (items: PassageDocument[], emptyMessage: string) => items.length > 0 ? (
    <ul role="list" className="hero-project-document-list">
      {items.map((document) => {
        const action = isWritingDocument(document) ? '继续写作' : '打开文档'
        return <li key={document.id}>
          <div className="hero-project-document-info">
            <strong>{document.title}</strong>
            <div className="hero-project-document-meta">
              <UiBadge kit="heroui" tone={document.status === 'editing' ? 'blue' : 'neutral'}>{documentStatusLabels[document.status]}</UiBadge>
              <time dateTime={document.updatedAt}>更新于 {formatDate(document.updatedAt, { year: 'numeric', month: 'numeric', day: 'numeric' })}</time>
            </div>
          </div>
          <UiButton kit="heroui" variant="ghost" size="sm" aria-label={`${action}：${document.title}`} onClick={() => onOpenDoc(document)}>
            {action}<ChevronRight size={14} aria-hidden="true" />
          </UiButton>
        </li>
      })}
    </ul>
  ) : <p className="hero-project-document-empty">{emptyMessage}</p>

  return <section className="hero-project-documents">
    <h3>项目文档</h3>
    <HeroTabs defaultSelectedKey="writing">
      <HeroTabs.ListContainer><HeroTabs.List aria-label="项目文档">
        <HeroTabs.Tab id="writing">待续写<HeroTabs.Indicator /></HeroTabs.Tab>
        <HeroTabs.Tab id="all">全部文档<HeroTabs.Indicator /></HeroTabs.Tab>
      </HeroTabs.List></HeroTabs.ListContainer>
      <HeroTabs.Panel id="writing">{renderDocuments(writingDocuments, documents.length ? '暂无待续写文档。可在「全部文档」查看项目内的其他文档。' : '此项目还没有文档。')}</HeroTabs.Panel>
      <HeroTabs.Panel id="all">{renderDocuments(newestFirst, '此项目还没有文档。')}</HeroTabs.Panel>
    </HeroTabs>
  </section>
}

function ProjectPageHeading({ kit, onCreate }: { kit: UiKit; onCreate: () => void }) {
  return <header className={`project-page-heading project-page-heading-${kit}`}>
    <h1>我的项目</h1>
    <UiButton kit={kit} size="sm" variant="primary" onClick={onCreate}><Plus size={15} aria-hidden="true" />新建项目</UiButton>
  </header>
}
