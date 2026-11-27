import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, FileText, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/coss-input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/coss-table'
import { workspaceService, type ProjectDocumentFilter } from '../lib/services'
import { formatDate, formatRelative } from '../lib/utils'
import type { PassageDocument, Project } from '../lib/types'
import { WorkspaceOverlay } from './WorkspaceOverlay'
import { CossMenu } from './CossMenu'
import type { AlignProjectsProps } from './AlignProjectsPage'

export function CossProjectsPage({ projects, documents, selectedProject, detailObscured, onSelect, onCreate, onEdit, onOpenDoc, onOpenQueue, onToast, onRefresh }: AlignProjectsProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ProjectDocumentFilter>('all')
  const [confirm, setConfirm] = useState<Project | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const byProject = useMemo(() => {
    const map = new Map<string, PassageDocument[]>()
    for (const doc of documents) {
      if (!doc.projectId) continue
      const group = map.get(doc.projectId) ?? []
      group.push(doc)
      map.set(doc.projectId, group)
    }
    return map
  }, [documents])
  const results = workspaceService.filterProjects(projects, byProject, query, filter)
  const detail = selectedProject && !detailObscured && !confirm ? selectedProject : null
  const detailDocs = detail ? byProject.get(detail.id) ?? [] : []
  const returnFocus = () => opener.current?.isConnected ? opener.current : search.current
  function requestDelete(project: Project) {
    setError('')
    setConfirm(project)
  }
  async function remove() {
    if (!confirm || pending) return
    setPending(true)
    setError('')
    try {
      await workspaceService.deleteProject(confirm.id)
      await onRefresh()
      setConfirm(null)
      onSelect(null)
      onToast(`已删除项目「${confirm.name}」。`)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '删除项目失败，请重试。')
    } finally {
      setPending(false)
    }
  }
  return <section className="projects-page projects-page-coss coss-workspace-page" data-testid="projects-coss">
    <header className="coss-page-heading"><h1>我的项目</h1><Button size="sm" onClick={onCreate}><Plus size={15} />新建项目</Button></header>
    <div className="project-catalog-coss coss-register">
      <div className="coss-register-controls">
        <label className="project-search project-search-coss" data-control-api="coss-input"><Search size={15} aria-hidden="true" /><Input ref={search} aria-label="搜索项目" placeholder="搜索项目名称、描述或标签" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="coss-filter-field"><span>文档关联</span><select aria-label="文档关联" value={filter} onChange={(event) => setFilter(event.target.value as ProjectDocumentFilter)}><option value="all">全部项目</option><option value="active">有文档</option><option value="empty">无文档</option></select></label>
        <span className="coss-register-count" role="status">显示 {results.length} / {projects.length} 个项目</span>
      </div>
      <Table className="coss-register-table coss-project-table" aria-label="Coss UI 项目登记表">
        <TableHeader><TableRow><TableHead scope="col">项目</TableHead><TableHead scope="col">文档</TableHead><TableHead scope="col">最近更新</TableHead><TableHead scope="col"><span className="sr-only">操作</span></TableHead></TableRow></TableHeader>
        <TableBody>{results.map((project) => {
          const count = byProject.get(project.id)?.length ?? 0
          return <TableRow key={project.id} data-project-id={project.id}>
            <TableCell><button type="button" className="coss-register-title" aria-label={`${project.name} 查看详情`} aria-haspopup="dialog" onClick={(event) => { opener.current = event.currentTarget; onSelect(project.id) }}><strong>{project.name}</strong></button>{project.description && <small className="coss-row-meta">{project.description}</small>}<small className="coss-row-meta coss-mobile-meta">{count} 篇 · {formatRelative(project.updatedAt)}</small></TableCell>
            <TableCell>{count} 篇</TableCell><TableCell>{formatRelative(project.updatedAt)}</TableCell>
            <TableCell><CossMenu label={`项目操作：${project.name}`} icon={<MoreHorizontal size={17} />} compact items={[
              { label: '查看项目文档', icon: <FileText size={15} />, action: () => onOpenQueue(project.id) },
              { label: '编辑项目', icon: <Pencil size={15} />, action: () => onEdit(project) },
              { label: '删除项目', icon: <Trash2 size={15} />, action: () => { opener.current = null; requestDelete(project) }, danger: true },
            ]} /></TableCell>
          </TableRow>
        })}</TableBody>
      </Table>
      {!results.length && <div className="coss-register-empty"><p>{query || filter !== 'all' ? '没有匹配的项目' : '还没有项目'}</p>{query || filter !== 'all' ? <Button variant="outline" size="sm" onClick={() => { setQuery(''); setFilter('all'); search.current?.focus() }}>清除筛选</Button> : <Button size="sm" onClick={onCreate}>创建第一个项目</Button>}</div>}
    </div>
    {detail && <WorkspaceOverlay kit="coss" kind="detail" title={detail.name} returnFocusTo={returnFocus} onClose={() => onSelect(null)}>
      {detail.description && <p className="drawer-description">{detail.description}</p>}
      {detail.tags.length > 0 && <p className="coss-detail-meta">{detail.tags.join(' · ')}</p>}
      <dl className="detail-list"><div><dt>关联文档</dt><dd>{detailDocs.length} 篇</dd></div><div><dt>最近更新</dt><dd>{formatRelative(detail.updatedAt)}</dd></div><div><dt>创建日期</dt><dd>{formatDate(detail.createdAt, { year: 'numeric', month: 'numeric', day: 'numeric' })}</dd></div></dl>
      {detailDocs.length > 0 && <><h3 className="coss-detail-section">最近更新的文档</h3><div className="drawer-doc-list">{detailDocs.slice(0, 8).map((doc) => <button type="button" key={doc.id} onClick={() => onOpenDoc(doc)}><FileText size={14} /><span>{doc.title}</span><ArrowUpRight size={14} /></button>)}</div></>}
      <div className="drawer-actions"><Button size="sm" onClick={() => onOpenQueue(detail.id)}>查看项目文档</Button><Button size="sm" variant="outline" onClick={() => onEdit(detail)}>编辑项目</Button><Button size="sm" variant="destructive" onClick={() => requestDelete(detail)}>删除项目</Button></div>
    </WorkspaceOverlay>}
    {confirm && <WorkspaceOverlay kit="coss" title="删除项目" description={`确定删除「${confirm.name}」？有关联文档时无法删除。`} returnFocusTo={returnFocus} onClose={() => { if (!pending) setConfirm(null) }}>
      {error && <p role="alert" className="project-action-feedback">{error}</p>}
      <div className="drawer-actions"><Button size="sm" variant="outline" disabled={pending} onClick={() => setConfirm(null)}>取消</Button><Button size="sm" variant="destructive" disabled={pending} onClick={() => void remove()}>{pending ? '正在删除…' : '确认删除'}</Button></div>
    </WorkspaceOverlay>}
  </section>
}
