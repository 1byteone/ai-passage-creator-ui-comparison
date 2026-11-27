import { useRef, type ChangeEvent, type Ref } from 'react'
import { Button as HeroButton, Card as HeroCard, Chip as HeroChip, Input as HeroInput } from '@heroui/react'
import { Input as CossInput } from '../components/ui/coss-input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/coss-table'
import { formatRelative } from '../lib/utils'
import type { PassageDocument, Project, UiKit } from '../lib/types'
import { UiBadge } from './primitives'
import { ChevronRight, FileText, FolderKanban, Pencil, Search } from 'lucide-react'

export interface ProjectViewProps {
  kit: UiKit
  projects: Project[]
  documents: PassageDocument[]
  selectedProjectId: string | null
  query: string
  onQuery: (value: string) => void
  onSelect: (project: Project) => void
  onEdit: (project: Project) => void
  onCreate: () => void
}

export function ProjectCatalog(props: ProjectViewProps) {
  const searchInput = useRef<HTMLInputElement>(null)
  const results = filteredProjects(props)
  const search = <ProjectSearchField kit={props.kit} query={props.query} onQuery={props.onQuery} inputRef={searchInput} />
  const summary = `显示 ${results.length} / ${props.projects.length} 个项目`
  const count = props.kit === 'heroui'
    ? <span role="status"><HeroChip className="project-result-count" size="sm" variant="soft">{summary}</HeroChip></span>
    : <span className="project-result-count" role="status">{summary}</span>
  const listProps = { ...props, projects: results }
  const empty = <ProjectEmpty {...props} onClear={() => { props.onQuery(''); searchInput.current?.focus() }} />

  if (props.kit === 'coss') return <div className="project-catalog project-catalog-coss">
    <div className="project-catalog-toolbar">{search}{count}</div>
    {results.length ? <CossProjects {...listProps} /> : empty}
  </div>
  if (props.kit === 'daisy') return <div className="project-catalog project-catalog-daisy">
    <div className="stats project-daisy-summary" aria-label="项目组合概览">
      <div className="stat"><div className="stat-figure"><FolderKanban size={18} aria-hidden="true" /></div><div className="stat-title">内容项目</div><div className="stat-value">{props.projects.length}</div></div>
      <div className="stat"><div className="stat-figure"><FileText size={18} aria-hidden="true" /></div><div className="stat-title">关联文章</div><div className="stat-value">{props.documents.length}</div></div>
      <div className="stat"><div className="stat-title">已发布</div><div className="stat-value">{props.documents.filter((doc) => doc.status === 'published').length}</div></div>
    </div>
    <div className="project-catalog-toolbar">{search}{count}</div>
    {results.length ? <DaisyProjects {...listProps} /> : empty}
  </div>
  return <div className="project-catalog project-catalog-heroui">
    <div className="project-catalog-toolbar">{search}{count}</div>
    {results.length ? <HeroProjects {...listProps} /> : empty}
  </div>
}

function ProjectSearchField({ kit, query, onQuery, inputRef }: { kit: UiKit; query: string; onQuery: (value: string) => void; inputRef: Ref<HTMLInputElement> }) {
  const props = { 'aria-label': '搜索项目', placeholder: '搜索项目名称、描述或标签', value: query, ref: inputRef, onChange: (event: ChangeEvent<HTMLInputElement>) => onQuery(event.target.value) }
  if (kit === 'coss') return <label className="project-search project-search-coss" data-control-api="coss-input">
    <Search size={15} aria-hidden="true" /><CossInput {...props} />
  </label>
  if (kit === 'daisy') return <label className="input project-search project-search-daisy" data-control-api="daisy-input">
    <Search size={15} aria-hidden="true" /><input {...props} />
  </label>
  return <label className="project-search project-search-heroui" data-control-api="heroui-input">
    <Search size={15} aria-hidden="true" /><HeroInput className="w-full min-w-0" {...props} />
  </label>
}

function CossProjects(props: ProjectViewProps) {
  const { projects } = props
  return <section className="project-coss-register">
    <header><div><p>项目登记</p><h2>内容项目</h2></div><span>{props.documents.length.toLocaleString('zh-CN')} 篇关联文章</span></header>
    <Table aria-label="Coss UI 项目登记表" className="project-coss-table">
      <TableHeader><TableRow><TableHead>项目</TableHead><TableHead className="project-register-secondary">标签</TableHead><TableHead>文章</TableHead><TableHead className="project-register-secondary">已发布</TableHead><TableHead className="project-register-secondary">最近更新</TableHead><TableHead><span className="sr-only">操作</span></TableHead></TableRow></TableHeader>
      <TableBody>{projects.map((project) => {
        const metrics = projectMetrics(project, props.documents)
        return <TableRow key={project.id} data-selected={props.selectedProjectId === project.id}>
          <TableCell><button className="project-coss-name" aria-label={`${project.name} ${project.description} 查看详情`} onClick={() => props.onSelect(project)}><strong>{project.name}</strong><small>{project.description}</small></button></TableCell>
          <TableCell className="project-register-secondary"><div className="project-tag-list">{project.tags.map((tag) => <UiBadge kit="coss" key={tag}>{tag}</UiBadge>)}</div></TableCell>
          <TableCell>{metrics.total}</TableCell>
          <TableCell className="project-register-secondary">{metrics.published}</TableCell>
          <TableCell className="project-register-secondary">{formatRelative(project.updatedAt)}</TableCell>
          <TableCell><button className="project-icon-action" aria-label={`编辑 ${project.name}`} title={`编辑 ${project.name}`} onClick={() => props.onEdit(project)}><Pencil size={14} /></button></TableCell>
        </TableRow>
      })}</TableBody>
    </Table>
  </section>
}

function DaisyProjects(props: ProjectViewProps) {
  const { projects } = props
  return <ul className="list project-daisy-list" aria-label="daisyUI 项目列表">
    {projects.map((project) => {
      const metrics = projectMetrics(project, props.documents)
      return <li key={project.id} className={`list-row project-daisy-row ${props.selectedProjectId === project.id ? 'is-selected' : ''}`}>
        <span className="project-daisy-mark" aria-hidden="true">{project.name.slice(0, 1)}</span>
        <div className="project-daisy-main">
          <button type="button" aria-label={`${project.name} 查看详情`} aria-haspopup="dialog" onClick={() => props.onSelect(project)}><strong>{project.name}</strong><ChevronRight size={14} aria-hidden="true" /></button>
          <p>{project.description || '尚未填写项目描述。'}</p>
          <div className="project-tag-list">{project.tags.map((tag) => <span className="badge badge-sm" key={tag}>{tag}</span>)}</div>
          <div className="project-daisy-publish"><progress className="progress progress-primary" value={metrics.published} max={Math.max(metrics.total, 1)} aria-label={`${project.name} 已发布文章占比`} /><small>{metrics.published} / {metrics.total} 篇已发布</small></div>
        </div>
        <div className="project-daisy-actions"><span className="badge badge-ghost">{metrics.total} 篇</span><button className="btn btn-ghost btn-square btn-sm" aria-label={`编辑 ${project.name}`} title={`编辑 ${project.name}`} onClick={() => props.onEdit(project)}><Pencil size={14} /></button></div>
      </li>
    })}
  </ul>
}

function HeroProjects(props: ProjectViewProps) {
  const { projects } = props
  return <div className="project-hero-grid">
    {projects.map((project) => {
      const metrics = projectMetrics(project, props.documents)
      return <HeroCard key={project.id} className={`project-hero-card ${props.selectedProjectId === project.id ? 'is-selected' : ''}`}>
        <HeroCard.Header><span className="project-hero-mark" aria-hidden="true">{project.name.slice(0, 1)}</span><HeroCard.Description>{metrics.total} 篇文章 · 更新 {formatRelative(project.updatedAt)}</HeroCard.Description><HeroButton isIconOnly variant="tertiary" size="sm" aria-label={`编辑 ${project.name}`} onPress={() => props.onEdit(project)}><Pencil size={14} aria-hidden="true" /></HeroButton></HeroCard.Header>
        <HeroCard.Content><HeroCard.Title>{project.name}</HeroCard.Title><p>{project.description || '尚未填写项目描述。'}</p><div className="project-tag-list">{project.tags.map((tag) => <HeroChip size="sm" variant="soft" key={tag}>{tag}</HeroChip>)}</div></HeroCard.Content>
        <HeroCard.Footer><span><strong>{metrics.published}</strong> 已发布 <span className="project-hero-separator" aria-hidden="true">/</span> <strong>{metrics.drafts}</strong> 草稿</span><HeroButton variant="secondary" size="sm" aria-label={`${project.name} 查看详情`} aria-haspopup="dialog" onPress={() => props.onSelect(project)}>查看详情<ChevronRight size={13} aria-hidden="true" /></HeroButton></HeroCard.Footer>
      </HeroCard>
    })}
  </div>
}

function ProjectEmpty(props: ProjectViewProps & { onClear: () => void }) {
  const hasQuery = Boolean(props.query.trim())
  return <div className={`project-empty project-empty-${props.kit}`}>
    <span>{hasQuery ? '没有匹配的项目' : '还没有项目'}</span>
    {hasQuery ? <button type="button" onClick={props.onClear}>清除搜索条件</button> : <button type="button" onClick={props.onCreate}>创建第一个项目</button>}
  </div>
}

function filteredProjects({ projects, query }: ProjectViewProps) {
  const term = query.trim().toLocaleLowerCase()
  return projects.filter((project) => `${project.name} ${project.description} ${project.tags.join(' ')}`.toLocaleLowerCase().includes(term))
}

function projectMetrics(project: Project, documents: PassageDocument[]) {
  const items = documents.filter((document) => document.projectId === project.id)
  return {
    total: items.length,
    published: items.filter((document) => document.status === 'published').length,
    drafts: items.filter((document) => document.status === 'draft').length,
  }
}
