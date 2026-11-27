import { useState, type KeyboardEvent } from 'react'
import { Button as HeroButton, Card as HeroCard, Chip as HeroChip } from '@heroui/react'
import { AlignButtonRoot } from '../components/ui/align-button'
import { Button as CossButton } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/coss-table'
import { describeRunInterruption, formatAgentName, formatAgentStatus, formatRelative } from '../lib/utils'
import type { AgentRun, DocumentStatus, PassageDocument, Project } from '../lib/types'
import { useCompactAlignWorkspace, type PageKey } from './KitChrome'
import { WorkspaceOverlay } from './WorkspaceOverlay'
import { AlignDraftExcerpt } from './AlignDraftExcerpt'
import { ArrowUpRight, BrainCircuit, ChevronDown, ChevronRight, FilePlus2, Files, FolderKanban, History, Plus, RotateCcw, Sparkles, Workflow } from 'lucide-react'

export interface DashboardViewProps {
  projects: Project[]
  documents: PassageDocument[]
  agentRuns: AgentRun[]
  usageCount: number
  publishedCount: number
  draftCount: number
  wordCount: number
  activity: Array<{ label: string; count: number }>
  onCreateProject: () => void
  onCreateDoc: () => void
  onOpenDoc: (document: PassageDocument) => void
  onOpenProject: (project: Project) => void
  onOpenRun: (id: string) => void
  onRetryRun: (run: AgentRun) => void
  onStart: () => void
  onNavigate: (page: PageKey) => void
  onCompare: () => void
}

const statusLabels: Record<DocumentStatus, string> = {
  draft: '草稿', editing: '编辑中', complete: '已完成', published: '已发布', archived: '已归档',
}

export function DashboardView({ kit, ...props }: DashboardViewProps & { kit: 'coss' | 'align' | 'daisy' | 'heroui' }) {
  if (kit === 'coss') return <CossDashboard {...props} />
  if (kit === 'align') return <AlignDashboard {...props} />
  if (kit === 'daisy') return <DaisyDashboard {...props} />
  return <HeroDashboard {...props} />
}

function CossDashboard(props: DashboardViewProps) {
  const recent = props.documents.slice(0, 6)
  const runs = props.agentRuns.slice(0, 3)
  const weeklyUpdates = props.activity.reduce((total, { count }) => total + count, 0)
  const maxUpdates = Math.max(1, ...props.activity.map(({ count }) => count))
  return <div className="dashboard-page page-stack dashboard-coss">
    <div className="coss-dashboard-grid">
        <section className="coss-document-section" aria-labelledby="coss-dashboard-title">
          <header className="coss-dashboard-heading">
            <h1 id="coss-dashboard-title">最近编辑</h1>
            <div className="dashboard-actions">
              <CossButton data-testid="dashboard-stat-documents" variant="ghost" onClick={() => props.onNavigate('documents')}>全部文档 <ChevronRight aria-hidden="true" /></CossButton>
              <CossButton data-testid="dashboard-create-blank" onClick={props.onCreateDoc}><FilePlus2 aria-hidden="true" />新建文档</CossButton>
            </div>
          </header>
          {recent.length > 0 ? <Table aria-label="最近编辑文档" className="coss-dashboard-table">
            <colgroup><col /><col className="coss-dashboard-project-col" /><col className="coss-dashboard-status-col" /><col className="coss-dashboard-time-col" /></colgroup>
            <TableHeader><TableRow><TableHead scope="col">文档名称</TableHead><TableHead scope="col">所属项目</TableHead><TableHead scope="col">状态</TableHead><TableHead scope="col">最近更新</TableHead></TableRow></TableHeader>
            <TableBody>
              {recent.map((document) => <TableRow key={document.id}>
                <TableCell><CossButton data-testid="dashboard-recent-document" variant="ghost" className="coss-document-link" onClick={() => props.onOpenDoc(document)}>
                  <Files aria-hidden="true" /><span>{document.title}<small>{projectName(document, props.projects)} · {formatRelative(document.updatedAt)}</small></span>
                </CossButton></TableCell>
                <TableCell>{projectName(document, props.projects)}</TableCell>
                <TableCell><span className={`coss-status coss-status-${document.status}`}>{statusLabels[document.status]}</span></TableCell>
                <TableCell><time dateTime={document.updatedAt}>{formatRelative(document.updatedAt)}</time></TableCell>
              </TableRow>)}
            </TableBody>
          </Table> : <p className="coss-dashboard-empty">还没有文档</p>}
          <footer className="coss-document-footer">
            <p><strong>{props.documents.length}</strong> 篇文档 · {props.draftCount} 篇草稿 · {props.publishedCount} 篇已发布</p>
          </footer>
        </section>
      <aside className="coss-dashboard-supplement" aria-label="项目和任务">
        <section aria-labelledby="coss-projects-title">
          <header className="coss-dashboard-heading"><h2 id="coss-projects-title">我的项目</h2><CossButton data-testid="dashboard-stat-projects" variant="ghost" size="sm" onClick={() => props.onNavigate('projects')}>全部 <ChevronRight aria-hidden="true" /></CossButton></header>
          {props.projects.length > 0 ? <ul className="coss-project-rows">{props.projects.slice(0, 4).map((project) => <li key={project.id}>
            <CossButton data-testid="dashboard-project" variant="ghost" onClick={() => props.onOpenProject(project)}><FolderKanban aria-hidden="true" /><strong>{project.name}</strong><small>{props.documents.filter((document) => document.projectId === project.id).length} 篇</small></CossButton>
          </li>)}</ul> : <p className="coss-dashboard-note">还没有项目</p>}
          <CossButton variant="ghost" size="sm" onClick={props.onCreateProject}><Plus aria-hidden="true" />新建项目</CossButton>
        </section>
        <section aria-labelledby="coss-runs-title">
          <header className="coss-dashboard-heading"><h2 id="coss-runs-title">最近 AI 任务</h2><CossButton data-testid="dashboard-stat-ai" variant="ghost" size="sm" onClick={() => props.onNavigate('agents')}>执行记录 <ChevronRight aria-hidden="true" /></CossButton></header>
          {runs.length > 0 ? <ul className="coss-run-rows">{runs.map((run) => <li key={run.id}>
            <CossButton type="button" variant="ghost" className="coss-run-link" data-run-id={run.id} onClick={() => props.onOpenRun(run.id)}>
              <span className={`run-dot ${run.status}`} aria-hidden="true" /><span><strong>{run.topic}</strong><small>{formatAgentStatus(run.status)} · {formatRelative(run.updatedAt)}</small></span><ChevronRight size={14} aria-hidden="true" />
            </CossButton>
          </li>)}</ul> : <p className="coss-dashboard-note">尚无 AI 任务记录</p>}
        </section>
      </aside>
      <section className="coss-weekly-section" aria-labelledby="coss-weekly-title">
        <header className="coss-dashboard-heading"><h2 id="coss-weekly-title">近 7 天更新 <small>{weeklyUpdates} 篇</small></h2><CossButton variant="ghost" size="sm" onClick={() => props.onNavigate('history')}>历史记录 <ChevronRight aria-hidden="true" /></CossButton></header>
        <ol className="coss-week-activity">{props.activity.map(({ label, count }) => <li key={label}>
          <span>{label}</span><meter aria-label={`${label}更新篇数`} min={0} max={maxUpdates} value={count} /><strong>{count}</strong>
        </li>)}</ol>
      </section>
    </div>
  </div>
}

function AlignDashboard(props: DashboardViewProps) {
  const mobile = useCompactAlignWorkspace()
  const [selectedId, setSelectedId] = useState<string>()
  const [dialogOpen, setDialogOpen] = useState(false)
  const inProgress = props.documents.filter(({ status }) => status === 'draft' || status === 'editing').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const reviewDocs = inProgress.slice(0, 5)
  const selected = reviewDocs.find(({ id }) => id === selectedId) ?? reviewDocs[0]
  const attention = props.agentRuns.filter(({ status }) => status === 'failed' || status === 'pending' || status === 'running')
  const runs = (attention.length ? attention : props.agentRuns).slice(0, 3)
  const preview = selected && <>
    <dl className="align-preview-facts">
      <div><dt>所属项目</dt><dd>{projectName(selected, props.projects)}</dd></div>
      <div><dt>状态</dt><dd>{statusLabels[selected.status]}</dd></div>
      <div><dt>最近编辑</dt><dd>{formatRelative(selected.updatedAt)}</dd></div>
      <div><dt>字数</dt><dd>{selected.wordCount.toLocaleString('zh-CN')} 字</dd></div>
    </dl>
    <AlignDraftExcerpt className="align-preview-summary" document={selected} />
    <AlignButtonRoot data-testid="dashboard-open-selected-document" variant="primary" mode="filled" size="small" onClick={() => props.onOpenDoc(selected)}>打开编辑器 <ArrowUpRight size={15} aria-hidden="true" /></AlignButtonRoot>
  </>
  return <div className="dashboard-page page-stack dashboard-align">
    <section aria-labelledby="align-dashboard-title">
      <header className="align-section-heading">
        <div><h1 id="align-dashboard-title">待继续编辑</h1><p>共 {inProgress.length} 篇</p></div>
        <AlignButtonRoot data-testid="dashboard-stat-documents" size="small" variant="neutral" mode="ghost" onClick={() => props.onNavigate('documents')}>全部文档 <ChevronRight size={15} aria-hidden="true" /></AlignButtonRoot>
      </header>
      <div className="align-dashboard-columns">
        <div className="align-review-panel">
          {reviewDocs.length ? <ol className="align-review-queue" aria-label="待继续编辑的稿件">
            {reviewDocs.map((row) => <li key={row.id}>
              <button type="button" data-testid="dashboard-recent-document" data-document-id={row.id} aria-pressed={mobile ? undefined : selected?.id === row.id} aria-haspopup={mobile ? 'dialog' : undefined}
                onClick={() => { setSelectedId(row.id); if (mobile) setDialogOpen(true) }}>
                <Files size={17} aria-hidden="true" />
                <span><strong>{row.title}</strong><small>{projectName(row, props.projects)} · {formatRelative(row.updatedAt)}</small></span>
                <span className={`align-priority priority-${row.status}`}>{statusLabels[row.status]}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </li>)}
          </ol> : <p className="align-dashboard-empty">没有草稿或编辑中的文档</p>}
          <AlignButtonRoot data-testid="dashboard-create-blank" size="small" variant="neutral" mode="ghost" onClick={props.onCreateDoc}><FilePlus2 size={15} aria-hidden="true" />新建空白文档</AlignButtonRoot>
        </div>
        {!mobile && selected && <aside className="align-draft-preview" aria-label="稿件预览" aria-live="polite">
          <h2>{selected.title}</h2>{preview}
        </aside>}
      </div>
    </section>
    <div className="align-dashboard-secondary">
      <section className="align-run-panel" aria-labelledby="align-run-title">
        <header className="align-section-heading"><h2 id="align-run-title">{attention.length ? '需关注的任务' : '最近任务'}</h2><AlignButtonRoot data-testid="dashboard-stat-ai" size="small" variant="neutral" mode="ghost" onClick={() => props.onNavigate('agents')}>查看执行记录 <ChevronRight size={15} aria-hidden="true" /></AlignButtonRoot></header>
        {runs.length ? <ul className="align-run-list">{runs.map((run) => <li key={run.id}>
          <button type="button" className="align-run-row" data-run-id={run.id} onClick={() => props.onOpenRun(run.id)}>
            <Workflow size={16} aria-hidden="true" />
            <span className="dashboard-row-content"><strong>{run.topic}</strong><small>{formatRelative(run.updatedAt)}</small></span>
            <span>{formatAgentStatus(run.status)}</span><ChevronRight size={14} aria-hidden="true" />
          </button>
        </li>)}</ul> : <p className="align-dashboard-empty">暂无执行记录</p>}
      </section>
      <section aria-labelledby="align-project-title">
        <header className="align-section-heading"><h2 id="align-project-title">我的项目</h2><AlignButtonRoot data-testid="dashboard-stat-projects" size="small" variant="neutral" mode="ghost" onClick={() => props.onNavigate('projects')}>全部项目 <ChevronRight size={15} aria-hidden="true" /></AlignButtonRoot></header>
        {props.projects.length ? <ul className="align-project-list">{props.projects.slice(0, 4).map((project) => <li key={project.id}>
          <button type="button" data-testid="dashboard-project" onClick={() => props.onOpenProject(project)}><FolderKanban size={16} aria-hidden="true" /><strong>{project.name}</strong><span>{props.documents.filter(({ projectId }) => projectId === project.id).length} 篇</span><ChevronRight size={14} aria-hidden="true" /></button>
        </li>)}</ul> : <AlignButtonRoot size="small" variant="neutral" mode="stroke" onClick={props.onCreateProject}><Plus size={15} aria-hidden="true" />新建项目</AlignButtonRoot>}
      </section>
    </div>
    <footer className="align-dashboard-totals">{props.documents.length} 篇文档 · {props.publishedCount} 篇已发布 · 累计 {props.wordCount.toLocaleString('zh-CN')} 字</footer>
    {mobile && dialogOpen && selected && <WorkspaceOverlay kit="align" kind="detail" title={selected.title} onClose={() => setDialogOpen(false)}>
      <div className="align-draft-dialog">{preview}</div>
    </WorkspaceOverlay>}
  </div>
}

const daisyDashboardTabs = [
  { id: 'drafts', label: '待继续稿件' },
  { id: 'runs', label: '执行记录' },
] as const

function DaisyDashboard(props: DashboardViewProps) {
  const [view, setView] = useState<(typeof daisyDashboardTabs)[number]['id']>('drafts')
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null)
  const drafts = props.documents.filter(({ status }) => status === 'draft' || status === 'editing')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5)
  const runs = props.agentRuns.slice(0, 4)
  const weeklyUpdates = props.activity.reduce((total, { count }) => total + count, 0)
  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = daisyDashboardTabs.length - 1
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break
      case 'ArrowRight': next = index === last ? 0 : index + 1; break
      case 'Home': next = 0; break
      case 'End': next = last; break
      default: return
    }
    event.preventDefault()
    const tab = daisyDashboardTabs[next].id
    setView(tab)
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#daisy-dashboard-tab-${tab}`)?.focus()
  }
  return <div className="dashboard-page page-stack dashboard-daisy">
    <header className="daisy-dashboard-heading">
      <h1>创作工作台</h1>
      <div className="dashboard-actions">
        <button type="button" className="btn btn-ghost btn-sm" data-testid="dashboard-create-blank" onClick={props.onCreateDoc}><FilePlus2 size={16} aria-hidden="true" />空白文档</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={props.onStart}><Sparkles size={16} aria-hidden="true" />开始创作</button>
      </div>
    </header>
    <div className="daisy-dashboard-columns">
      <section className="daisy-dashboard-work" aria-label="创作任务">
        <div className="tabs tabs-box daisy-dashboard-tabs" role="tablist" aria-label="工作台视图">
          {daisyDashboardTabs.map(({ id, label }, index) => <button
            key={id}
            type="button"
            role="tab"
            id={`daisy-dashboard-tab-${id}`}
            className={`tab${view === id ? ' tab-active' : ''}`}
            aria-controls={`daisy-dashboard-panel-${id}`}
            aria-selected={view === id}
            tabIndex={view === id ? 0 : -1}
            onClick={() => setView(id)}
            onKeyDown={(event) => handleTabKey(event, index)}
          >{label}</button>)}
        </div>
        <div role="tabpanel" id="daisy-dashboard-panel-drafts" aria-labelledby="daisy-dashboard-tab-drafts" hidden={view !== 'drafts'}>
          {drafts.length ? <ul className="list daisy-dashboard-list" role="list" aria-label="待继续稿件">
            {drafts.map((document) => <li className="list-row" key={document.id}>
              <button type="button" className="daisy-row-action" data-testid="dashboard-recent-document" data-document-id={document.id} onClick={() => props.onOpenDoc(document)}>
                <Files size={17} aria-hidden="true" />
                <span className="dashboard-row-content"><strong>{document.title}</strong><small>{projectName(document, props.projects)} · {formatRelative(document.updatedAt)}</small></span>
                <span className={`badge badge-sm ${document.status === 'editing' ? 'badge-info badge-soft' : 'badge-ghost'}`}>{statusLabels[document.status]}</span>
              </button>
            </li>)}
          </ul> : <p className="dashboard-empty">没有待续写的稿件。可以新建空白文档或开始创作。</p>}
          <button type="button" className="btn btn-ghost btn-sm daisy-dashboard-more" onClick={() => props.onNavigate('documents')}>全部文档 <ChevronRight size={14} aria-hidden="true" /></button>
        </div>
        <div role="tabpanel" id="daisy-dashboard-panel-runs" aria-labelledby="daisy-dashboard-tab-runs" hidden={view !== 'runs'}>
          {runs.length ? <ul className="list daisy-dashboard-list daisy-run-list" role="list" aria-label="最近任务">
            {runs.map((run) => {
              const expanded = expandedRunId === run.id
              const document = props.documents.find(({ id }) => id === run.documentId)
              const failed = run.steps.find(({ status }) => status === 'failed')
              const interruption = describeRunInterruption(run)
              const completed = run.steps.filter(({ status }) => status === 'completed').length
              const detailId = `daisy-dashboard-details-${run.id}`
              return <li className="list-row" key={run.id}>
                <div className={`collapse daisy-dashboard-run ${expanded ? 'collapse-open' : 'collapse-close'}`}>
                  <button type="button" className="collapse-title daisy-row-action" aria-expanded={expanded} aria-controls={detailId} onClick={() => setExpandedRunId(expanded ? null : run.id)}>
                    <span className="dashboard-row-content"><strong>{run.topic}</strong><small>{formatRelative(run.updatedAt)}</small></span>
                    <span className={`badge badge-sm badge-soft ${daisyRunBadge[run.status]}`}>{interruption ? '已中断' : formatAgentStatus(run.status)}</span>
                    <ChevronDown size={15} aria-hidden="true" />
                  </button>
                  <div className="collapse-content daisy-dashboard-run-details" id={detailId}>
                    {expanded && <>
                      <p>进度 {run.progress}% · 已完成 {completed} / {run.steps.length} 步</p>
                      {interruption && <p>{interruption}</p>}
                      {failed && <div className="daisy-dashboard-failure">
                        <strong>失败步骤：{formatAgentName(failed.name)}</strong>
                        {failed.log.map((line, index) => <p key={index}>{line}</p>)}
                        {!failed.log.length && failed.output && <p>{failed.output}</p>}
                      </div>}
                      <div className="daisy-dashboard-run-actions">
                        {document && <button type="button" className="btn btn-ghost btn-sm" onClick={() => props.onOpenDoc(document)}><Files size={14} aria-hidden="true" />打开关联文档</button>}
                        {(run.status === 'failed' || run.status === 'cancelled') && <button type="button" className="btn btn-soft btn-primary btn-sm" onClick={() => props.onRetryRun(run)}><RotateCcw size={14} aria-hidden="true" />{run.configuration ? '使用原配置新建' : '使用原主题新建'}</button>}
                        <button type="button" className="btn btn-ghost btn-sm" data-run-id={run.id} onClick={() => props.onOpenRun(run.id)}>查看执行详情 <ChevronRight size={14} aria-hidden="true" /></button>
                      </div>
                    </>}
                  </div>
                </div>
              </li>
            })}
          </ul> : <p className="dashboard-empty">还没有执行记录。开始创作后，可在这里查看生成进度。</p>}
          <button type="button" className="btn btn-ghost btn-sm daisy-dashboard-more" onClick={() => props.onNavigate('agents')}>查看全部执行记录 <ChevronRight size={14} aria-hidden="true" /></button>
        </div>
      </section>
      <section className="daisy-project-panel" aria-labelledby="daisy-project-title">
        <div className="dashboard-section-heading"><h2 id="daisy-project-title">我的项目</h2><button type="button" className="btn btn-ghost btn-sm" onClick={props.onCreateProject}><Plus size={15} aria-hidden="true" />新建项目</button></div>
        {props.projects.length ? <ul className="list daisy-dashboard-list" role="list">
          {props.projects.slice(0, 4).map((project) => <li className="list-row" key={project.id}>
            <button type="button" className="daisy-row-action" data-testid="dashboard-project" onClick={() => props.onOpenProject(project)}>
              <FolderKanban size={17} aria-hidden="true" />
              <span className="dashboard-row-content"><strong>{project.name}</strong><small>{props.documents.filter(({ projectId }) => projectId === project.id).length} 篇文档</small></span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </li>)}
        </ul> : <p className="dashboard-empty">还没有项目。</p>}
      </section>
    </div>
    <div className="stats daisy-dashboard-stats" role="group" aria-label="工作区概况">
      <button type="button" className="stat" data-testid="dashboard-stat-documents" onClick={() => props.onNavigate('documents')}>
        <span className="stat-title">全部文档</span><strong className="stat-value">{props.documents.length}</strong><Files className="stat-figure" size={19} aria-hidden="true" />
      </button>
      <button type="button" className="stat" data-testid="dashboard-stat-projects" onClick={() => props.onNavigate('projects')}>
        <span className="stat-title">我的项目</span><strong className="stat-value">{props.projects.length}</strong><FolderKanban className="stat-figure" size={19} aria-hidden="true" />
      </button>
      <button type="button" className="stat" data-testid="dashboard-stat-ai" onClick={() => props.onNavigate('agents')}>
        <span className="stat-title">执行记录</span><strong className="stat-value">{props.agentRuns.length}</strong><BrainCircuit className="stat-figure" size={19} aria-hidden="true" />
      </button>
      <button type="button" className="stat" onClick={() => props.onNavigate('history')} aria-label={`近 7 天更新 ${weeklyUpdates} 篇，查看历史记录`}>
        <span className="stat-title">近 7 天更新</span><strong className="stat-value">{weeklyUpdates}</strong><History className="stat-figure" size={19} aria-hidden="true" />
      </button>
    </div>
  </div>
}

const daisyRunBadge: Record<AgentRun['status'], string> = {
  idle: 'badge-ghost', pending: 'badge-ghost', running: 'badge-info', paused: 'badge-warning',
  completed: 'badge-success', failed: 'badge-error', skipped: 'badge-ghost', cancelled: 'badge-ghost',
}

const heroRunColor: Record<AgentRun['status'], 'default' | 'accent' | 'success' | 'danger'> = {
  idle: 'default', pending: 'default', running: 'accent', paused: 'default',
  completed: 'success', failed: 'danger', skipped: 'default', cancelled: 'default',
}

function HeroDashboard(props: DashboardViewProps) {
  const featured = props.documents.find(({ status }) => status === 'draft' || status === 'editing')
  const recent = props.documents.filter(({ id }) => id !== featured?.id).slice(0, 4)
  const runs = props.agentRuns.slice(0, 3)
  return <div className="dashboard-page page-stack dashboard-heroui">
    <header className="hero-dashboard-heading">
      <h1>我的创作</h1>
      <div className="dashboard-actions">
        <HeroButton variant="outline" size="sm" data-testid="dashboard-create-blank" onPress={props.onCreateDoc}><FilePlus2 size={16} aria-hidden="true" />空白文档</HeroButton>
        <HeroButton variant="tertiary" size="sm" onPress={props.onStart}><Sparkles size={16} aria-hidden="true" />开始创作</HeroButton>
      </div>
    </header>
    <HeroCard className="hero-featured-draft" aria-labelledby="hero-featured-title">
      <HeroCard.Header>
        <h2 id="hero-featured-title">继续写作</h2>
        {featured && <HeroChip size="sm" variant="soft" color={featured.status === 'editing' ? 'accent' : 'default'}>{statusLabels[featured.status]}</HeroChip>}
      </HeroCard.Header>
      <HeroCard.Content>
        {featured ? <>
          <h3>{featured.title}</h3>
          <p className="hero-featured-meta">{projectName(featured, props.projects)} · {formatRelative(featured.updatedAt)} · {featured.wordCount.toLocaleString('zh-CN')} 字</p>
          <AlignDraftExcerpt className="hero-featured-excerpt" document={featured} />
        </> : <p className="dashboard-empty">当前没有待续写的稿件。</p>}
      </HeroCard.Content>
      <HeroCard.Footer>
        {featured ? <HeroButton data-testid="dashboard-recent-document" variant="primary" size="sm" onPress={() => props.onOpenDoc(featured)}>打开编辑器 <ArrowUpRight size={15} aria-hidden="true" /></HeroButton>
          : <HeroButton variant="primary" size="sm" onPress={props.onCreateDoc}>新建空白文档</HeroButton>}
      </HeroCard.Footer>
    </HeroCard>
    <div className="hero-dashboard-columns">
      <section aria-labelledby="hero-recent-title">
        <div className="dashboard-section-heading"><h2 id="hero-recent-title">最近编辑</h2><HeroButton variant="tertiary" size="sm" data-testid="dashboard-stat-documents" onPress={() => props.onNavigate('documents')}>全部文档 <ChevronRight size={15} aria-hidden="true" /></HeroButton></div>
        {recent.length ? <ul className="hero-dashboard-list">
          {recent.map((document) => <li key={document.id}>
            <HeroButton variant="ghost" className="hero-row-action" data-testid="dashboard-recent-document" onPress={() => props.onOpenDoc(document)}>
              <Files size={17} aria-hidden="true" />
              <span className="dashboard-row-content"><strong>{document.title}</strong><small>{projectName(document, props.projects)} · {formatRelative(document.updatedAt)}</small></span>
              <HeroChip size="sm" variant="soft" color={document.status === 'published' ? 'success' : document.status === 'editing' ? 'accent' : 'default'}>{statusLabels[document.status]}</HeroChip>
            </HeroButton>
          </li>)}
        </ul> : <p className="dashboard-empty">{featured ? '没有其他近期文档。' : '还没有文档。'}</p>}
      </section>
      <div className="hero-dashboard-secondary">
        <section aria-labelledby="hero-project-title">
          <div className="dashboard-section-heading"><h2 id="hero-project-title">我的项目</h2><HeroButton variant="tertiary" size="sm" data-testid="dashboard-stat-projects" onPress={() => props.onNavigate('projects')}>全部项目 <ChevronRight size={15} aria-hidden="true" /></HeroButton></div>
          {props.projects.length ? <ul className="hero-dashboard-list">
            {props.projects.slice(0, 3).map((project) => <li key={project.id}>
              <HeroButton variant="ghost" className="hero-row-action" data-testid="dashboard-project" onPress={() => props.onOpenProject(project)}>
                <FolderKanban size={17} aria-hidden="true" />
                <span className="dashboard-row-content"><strong>{project.name}</strong><small>{props.documents.filter(({ projectId }) => projectId === project.id).length} 篇文档</small></span>
                <ChevronRight size={14} aria-hidden="true" />
              </HeroButton>
            </li>)}
          </ul> : <HeroButton variant="outline" size="sm" onPress={props.onCreateProject}><Plus size={15} aria-hidden="true" />新建项目</HeroButton>}
        </section>
        <section aria-labelledby="hero-runs-title">
          <div className="dashboard-section-heading"><h2 id="hero-runs-title">最近任务</h2><HeroButton variant="tertiary" size="sm" data-testid="dashboard-stat-ai" onPress={() => props.onNavigate('agents')}>全部任务 <ChevronRight size={15} aria-hidden="true" /></HeroButton></div>
          {runs.length ? <ul className="hero-dashboard-list">
            {runs.map((run) => <li key={run.id}>
              <HeroButton variant="ghost" className="hero-row-action" data-run-id={run.id} onPress={() => props.onOpenRun(run.id)}>
                <Workflow size={17} aria-hidden="true" />
                <span className="dashboard-row-content"><strong>{run.topic}</strong><small>{formatRelative(run.updatedAt)}</small></span>
                <HeroChip size="sm" variant="soft" color={heroRunColor[run.status]}>{formatAgentStatus(run.status)}</HeroChip>
              </HeroButton>
            </li>)}
          </ul> : <p className="dashboard-empty">暂无执行记录。</p>}
        </section>
      </div>
    </div>
  </div>
}

function projectName(document: PassageDocument, projects: Project[]) {
  return projects.find((project) => project.id === document.projectId)?.name ?? '未分类'
}
