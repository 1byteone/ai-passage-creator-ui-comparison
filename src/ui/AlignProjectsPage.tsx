import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, FolderOpen, Plus, Search } from 'lucide-react'
import { AlignButtonRoot } from '../components/ui/align-button'
import { AlignInput } from '../components/ui/align-input'
import { workspaceService, type ProjectDocumentFilter } from '../lib/services'
import { formatRelative } from '../lib/utils'
import type { PassageDocument, Project } from '../lib/types'
import { useCompactAlignWorkspace } from './KitChrome'
import { WorkspaceOverlay } from './WorkspaceOverlay'

export type AlignProjectsProps = {
  detailObscured: boolean
  projects: Project[]
  documents: PassageDocument[]
  selectedProject: Project | null
  onSelect: (id: string | null) => void
  onCreate: () => void
  onEdit: (project: Project) => void
  onOpenDoc: (document: PassageDocument) => void
  onOpenQueue: (projectId: string) => void
  onToast: (message: string, tone?: 'success' | 'error') => void
  onRefresh: () => Promise<void>
}

export function AlignProjectsPage(props: AlignProjectsProps) {
  const { projects, documents, selectedProject, onSelect, onCreate, onEdit, onOpenDoc, onOpenQueue, onToast, onRefresh } = props
  const compact = useCompactAlignWorkspace()
  const searchRef = useRef<HTMLInputElement>(null)
  const rowOpener = useRef<HTMLButtonElement | null>(null)
  const returnToProjectList = useCallback(() => rowOpener.current?.isConnected ? rowOpener.current : searchRef.current, [])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ProjectDocumentFilter>('all')
  const [confirmProject, setConfirmProject] = useState<Project | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const byProject = useMemo(() => {
    const groups = new Map<string, PassageDocument[]>()
    const recent = [...documents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    for (const item of recent) {
      if (!item.projectId) continue
      const group = groups.get(item.projectId) ?? []
      group.push(item)
      groups.set(item.projectId, group)
    }
    return groups
  }, [documents])
  const results = workspaceService.filterProjects(projects, byProject, query, filter)
  const inspected = results.find(({ id }) => id === selectedProject?.id)
  const inspectedDocs = inspected ? byProject.get(inspected.id) ?? [] : []

  useEffect(() => {
    if (selectedProject && !inspected) onSelect(null)
  }, [selectedProject, inspected, onSelect])

  function requestDelete(project: Project) {
    setDeleteError('')
    setConfirmProject(project)
  }

  async function removeProject() {
    if (!confirmProject || deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      await workspaceService.deleteProject(confirmProject.id)
      await onRefresh()
      setConfirmProject(null)
      onSelect(null)
      onToast(`已删除项目「${confirmProject.name}」。`)
      window.requestAnimationFrame(() => searchRef.current?.focus())
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '删除项目失败，请重试。')
    } finally {
      setDeleting(false)
    }
  }

  const detail = inspected && <div className="align-project-detail">
    {inspected.description && <p>{inspected.description}</p>}
    {inspected.tags.length > 0 && <p className="align-project-tags">{inspected.tags.join(' · ')}</p>}
    <dl>
      <div><dt>关联文档</dt><dd>{inspectedDocs.length} 篇</dd></div>
      <div><dt>项目更新</dt><dd>{formatRelative(inspected.updatedAt)}</dd></div>
    </dl>
    {inspectedDocs.length > 0 && <section aria-label="最近更新的项目文档">
      <h3>最近更新的文档</h3>
      <ul>{inspectedDocs.slice(0, 3).map((item) => <li key={item.id}><button type="button" onClick={() => onOpenDoc(item)}>{item.title}<ArrowUpRight size={14} aria-hidden="true" /></button></li>)}</ul>
    </section>}
    <div className="align-project-actions">
      <AlignButtonRoot type="button" size="small" variant="primary" mode="filled" onClick={() => onOpenQueue(inspected.id)}>查看项目文档</AlignButtonRoot>
      <AlignButtonRoot type="button" size="small" variant="neutral" mode="stroke" onClick={() => onEdit(inspected)}>编辑项目</AlignButtonRoot>
      <AlignButtonRoot type="button" size="small" variant="error" mode="ghost" onClick={() => requestDelete(inspected)}>删除项目</AlignButtonRoot>
    </div>
  </div>

  return <section className="page-stack projects-page projects-page-align" data-testid="projects-align">
    <header className="project-page-heading project-page-heading-align">
      <h1>我的项目</h1>
      <AlignButtonRoot type="button" variant="primary" mode="filled" size="small" onClick={onCreate}><Plus size={15} aria-hidden="true" />新建项目</AlignButtonRoot>
    </header>
    <div className="project-catalog project-catalog-align">
      <div className="align-project-filters">
        <label className="project-search project-search-align" data-control-api="align-input"><Search size={15} aria-hidden="true" /><AlignInput ref={searchRef} aria-label="搜索项目" placeholder="搜索项目名称、描述或标签" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label><span>文档关联</span><select aria-label="文档关联" value={filter} onChange={(event) => setFilter(event.target.value as ProjectDocumentFilter)}><option value="all">全部项目</option><option value="active">有文档</option><option value="empty">无文档</option></select></label>
        <span className="align-project-result" role="status">{results.length} 个项目</span>
      </div>
      <div className="align-project-layout">
        <div>
          {results.length > 0 ? <ul className="project-align-ledger" aria-label="Align UI 项目审阅清单">
            {results.map((project) => <li key={project.id}>
              <button type="button" className="align-project-select" data-project-id={project.id} aria-pressed={compact ? undefined : inspected?.id === project.id} aria-haspopup={compact ? 'dialog' : undefined} onClick={(event) => {
                if (compact) rowOpener.current = event.currentTarget
                onSelect(project.id)
              }}>
                <FolderOpen size={17} aria-hidden="true" />
                <span><strong>{project.name}</strong>{project.description && <small>{project.description}</small>}</span>
                <span className="align-project-count">{byProject.get(project.id)?.length ?? 0} 篇</span><ChevronRight size={14} aria-hidden="true" />
              </button>
            </li>)}
          </ul> : <div className="align-project-empty"><p>{query || filter !== 'all' ? '没有符合条件的项目' : '暂无项目'}</p>
            {query || filter !== 'all' ? <AlignButtonRoot size="small" variant="neutral" mode="ghost" onClick={() => { setQuery(''); setFilter('all'); searchRef.current?.focus() }}>清除筛选</AlignButtonRoot> : <AlignButtonRoot size="small" variant="neutral" mode="ghost" onClick={onCreate}>新建项目</AlignButtonRoot>}
          </div>}
        </div>
        {!compact && <aside className="align-project-inspector" aria-label="项目检查器">
          {inspected ? <><h2>{inspected.name}</h2>{detail}</> : <p>选择项目，查看关联文档和项目资料。</p>}
        </aside>}
      </div>
    </div>
    {compact && inspected && !confirmProject && !props.detailObscured && <WorkspaceOverlay kit="align" kind="detail" title={inspected.name} alignReturnFocusTo={returnToProjectList} onClose={() => onSelect(null)}>{detail}</WorkspaceOverlay>}
    {confirmProject && <WorkspaceOverlay kit="align" title="删除项目" onClose={() => { if (!deleting) setConfirmProject(null) }}>
      <p>确定删除「{confirmProject.name}」？有关联文档的项目需要先移走文档。</p>
      {deleteError && <p className="project-action-feedback" role="alert">{deleteError}</p>}
      <div className="align-project-actions">
        <AlignButtonRoot size="small" variant="neutral" mode="stroke" disabled={deleting} onClick={() => setConfirmProject(null)}>返回项目</AlignButtonRoot>
        <AlignButtonRoot size="small" variant="error" mode="filled" disabled={deleting} onClick={() => void removeProject()}>{deleting ? '正在删除…' : '确认删除'}</AlignButtonRoot>
      </div>
    </WorkspaceOverlay>}
  </section>
}
