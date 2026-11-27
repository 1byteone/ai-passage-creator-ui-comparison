import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, FileText, Heart, History, Moon, RotateCcw, Search, Settings2, Sparkles, Workflow } from 'lucide-react'
import { Card as HeroCard, Button as HeroButton } from '@heroui/react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/coss-table'
import { AlignRunHistory } from './AlignRunHistory'
import { AgentRunSteps } from './AgentRunSteps'
import { AlignTemplates } from './AlignTemplates'
import { collectText } from '../lib/mock-ai'
import { workspaceService } from '../lib/services'
import { useWorkspaceStore } from '../store/workspace'
import type { AgentRun, PassageDocument, PromptRecord, TemplateRecord, UiKit } from '../lib/types'
import { AlignInput } from '../components/ui/align-input'
import { AlignButtonRoot } from '../components/ui/align-button'
import { applyPromptContext, clearPromptContext } from '../lib/prompt-context'
import { formatAgentName, formatAgentStatus, formatDate } from '../lib/utils'
import { UiBadge, UiButton, UiCard, UiSelect } from './primitives'
import { PageHeading } from './HomeProjects'
import { DialogShell } from './Dialogs'
import type { DemoPageState } from './PageState'
import { DaisyAgentHistory } from './DaisyAgentHistory'

export function LibraryPage({ mode, kit, onStart, onToast, onRefresh }: { mode: 'templates' | 'prompts'; kit: UiKit; onStart: (preserveContext?: boolean) => void; onToast: (text: string, tone?: 'success' | 'error') => void; onRefresh: () => Promise<void> }) {
  const templates = useWorkspaceStore((state) => state.templates)
  const storedPrompts = useWorkspaceStore((state) => state.prompts)
  const records = mode === 'templates' ? templates : storedPrompts
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const categories = Array.from(new Set(records.map((item) => item.category)))
  const filtered = records.filter((item) => `${item.title} ${'description' in item ? item.description : item.body} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase()) && (category === 'all' || item.category === category))
  const preview = records.find((item) => item.id === previewId)
  const favorite = async (id: string) => { try { if (mode === 'templates') await workspaceService.toggleTemplate(id); else await workspaceService.togglePrompt(id); await onRefresh() } catch (error) { onToast(error instanceof Error ? error.message : '更新收藏失败。', 'error') } }
  const apply = (item: (typeof records)[number]) => {
    localStorage.removeItem('lingxi-retry-topic')
    sessionStorage.removeItem('lingxi-retry-run')
    if (mode === 'templates') {
      localStorage.setItem('lingxi-active-template', item.id)
    }
    else if ('body' in item) {
      applyPromptContext(item)
    }
    onToast(mode === 'templates' ? '模板已载入创作向导，大纲将以模板结构生成。' : '提示词已加入创作上下文。')
    onStart(true)
  }
  const renderActions = (item: TemplateRecord | PromptRecord) => <div className="library-record-actions library-card-footer">
    {kit !== 'coss' && <button aria-label={`预览 ${item.title}`} onClick={() => setPreviewId(item.id)}>预览 <ChevronRight size={14} /></button>}
    <button aria-label={item.favorite ? `取消收藏 ${item.title}` : `收藏 ${item.title}`} aria-pressed={item.favorite} title={item.favorite ? '取消收藏' : '收藏'} onClick={() => void favorite(item.id)}>{item.favorite ? <Heart size={15} fill="currentColor" /> : <Heart size={15} />}</button>
    <UiButton kit={kit} variant="primary" size="sm" onClick={() => apply(item)}>应用</UiButton>
  </div>
  const recordDescription = (item: TemplateRecord | PromptRecord) => 'description' in item ? item.description : item.body
  if (kit === 'align' && mode === 'templates') return <AlignTemplates templates={templates} onApply={apply} onFavorite={favorite} />
  if (kit === 'align' && mode === 'prompts') return <AlignPromptLibrary prompts={storedPrompts} onApply={apply} onToggleFavorite={favorite} />
  return <div className={`page-stack library-page library-page-${kit}`}><PageHeading eyebrow={mode === 'templates' ? '模板库' : '提示词库'} title={mode === 'templates' ? '模板中心' : '提示词库'} description={mode === 'templates' ? '预览并应用可编辑的文章结构。' : '将经过编辑的提示词加入创作上下文。'} />
    <div className="library-tools"><label className="search-field"><Search size={14} /><input aria-label="搜索内容" placeholder={mode === 'templates' ? '搜索模板…' : '搜索提示词…'} value={search} onChange={(event) => setSearch(event.target.value)} /></label><UiSelect kit={kit} aria-label="分类筛选" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">全部分类</option>{categories.map((value) => <option key={value}>{value}</option>)}</UiSelect><span className="toolbar-count">{filtered.length} 个结果</span></div>
    {kit === 'coss' && <section className="library-registry">
      <Table aria-label={mode === 'templates' ? '模板目录' : '提示词目录'}>
        <TableHeader><TableRow>
          <TableHead scope="col">名称</TableHead>
          <TableHead scope="col">分类</TableHead>
          <TableHead scope="col">内容摘要</TableHead>
          <TableHead scope="col"><span className="sr-only">操作</span></TableHead>
        </TableRow></TableHeader>
        <TableBody>{filtered.map((item) => <TableRow className="library-card" key={item.id}>
          <TableCell><button type="button" className="library-table-title" aria-haspopup="dialog" onClick={() => setPreviewId(item.id)}>
            <strong>{item.title}</strong><small>{item.category}</small>
          </button></TableCell>
          <TableCell><UiBadge kit="coss">{item.category}</UiBadge></TableCell>
          <TableCell><span className="library-table-summary">{recordDescription(item)}</span></TableCell>
          <TableCell>{renderActions(item)}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </section>}
    {kit === 'daisy' && <section className="library-daisy-list"><div className="library-daisy-stats"><div className="stat"><div className="stat-title">可用内容</div><div className="stat-value">{filtered.length}</div><div className="stat-desc">当前筛选结果</div></div><div className="stat"><div className="stat-title">已收藏</div><div className="stat-value">{filtered.filter((item) => item.favorite).length}</div><div className="stat-desc">可快速复用</div></div><div className="stat"><div className="stat-title">分类</div><div className="stat-value">{categories.length}</div><div className="stat-desc">内容组织方式</div></div></div><ul className="menu library-menu">{filtered.map((item) => <li className="library-card" key={item.id}><div className="library-menu-row"><span className="library-menu-icon">{mode === 'templates' ? <FileText size={18} /> : <Sparkles size={18} />}</span><span className="library-menu-copy"><strong>{item.title}</strong><small>{item.category} · {recordDescription(item)}</small></span>{renderActions(item)}</div></li>)}</ul></section>}
    {kit === 'heroui' && <section className="library-hero-grid">{filtered.map((item) => <HeroCard key={item.id} className="library-hero-card library-card"><HeroCard.Header><div className="library-hero-icon">{mode === 'templates' ? <FileText size={18} /> : <Sparkles size={18} />}</div><div><HeroCard.Title>{item.title}</HeroCard.Title><HeroCard.Description>{item.category}</HeroCard.Description></div><HeroButton isIconOnly variant="tertiary" aria-label={item.favorite ? `取消收藏 ${item.title}` : `收藏 ${item.title}`} onPress={() => void favorite(item.id)}>{item.favorite ? <Heart size={16} fill="currentColor" /> : <Heart size={16} />}</HeroButton></HeroCard.Header><HeroCard.Content><p>{recordDescription(item)}</p></HeroCard.Content><HeroCard.Footer>{renderActions(item)}</HeroCard.Footer></HeroCard>)}</section>}
    {filtered.length === 0 && <div className="empty-state"><Search size={22} /><strong>没有符合条件的内容</strong><p>更改搜索词或分类。</p></div>}
    {preview && <DialogShell kit={kit} title={preview.title} description={'description' in preview ? preview.description : kit === 'coss' ? undefined : preview.body} onClose={() => setPreviewId(null)}><div className="template-preview-body">{'outline' in preview ? <ol>{preview.outline.map((line) => <li key={line}>{line}</li>)}</ol> : <p>{preview.body}</p>}</div><div className="dialog-actions"><UiButton kit={kit} variant="neutral" onClick={() => setPreviewId(null)}>关闭</UiButton><UiButton kit={kit} variant="primary" onClick={() => apply(preview)}>应用到创作</UiButton></div></DialogShell>}
  </div>
}

function AlignPromptLibrary({ prompts, onApply, onToggleFavorite }: {
  prompts: PromptRecord[]; onApply: (item: PromptRecord) => void; onToggleFavorite: (id: string) => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [pendingFavorite, setPendingFavorite] = useState(false)
  const categories = [...new Set(prompts.map((prompt) => prompt.category))]
  const terms = query.trim().toLowerCase()
  const matching = prompts.filter((prompt) =>
    (category === 'all' || prompt.category === category) && (!favoritesOnly || prompt.favorite) &&
    `${prompt.title} ${prompt.category} ${prompt.body}`.toLowerCase().includes(terms))
  const selected = matching.find((prompt) => prompt.id === selectedId) ?? matching[0]
  const reset = () => { setQuery(''); setCategory('all'); setFavoritesOnly(false); setSelectedId(null) }

  return <div className="page-stack library-page library-page-align align-prompts">
    <h1>提示词库</h1>
    <div className="align-source-filters" aria-label="提示词筛选">
      <AlignInput aria-label="搜索内容" placeholder="搜索名称或指令内容" value={query} onChange={(event) => setQuery(event.target.value)} />
      <UiSelect kit="align" aria-label="分类筛选" value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="all">全部分类</option>{categories.map((item) => <option key={item}>{item}</option>)}
      </UiSelect>
      <AlignButtonRoot variant="neutral" mode={favoritesOnly ? 'lighter' : 'stroke'} size="small" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>只看收藏</AlignButtonRoot>
      <span className="toolbar-count" role="status">{matching.length} 个结果</span>
    </div>
    {selected ? <div className="align-source-layout">
      <ul className="align-source-list" aria-label="匹配的提示词">
        {matching.map((prompt) => <li key={prompt.id}>
          <button type="button" aria-pressed={selected.id === prompt.id} onClick={() => {
            setSelectedId(prompt.id)
            if (window.matchMedia('(max-width: 760px)').matches) setPreviewOpen(true)
          }}><span>{prompt.category}</span><strong>{prompt.title}</strong>{prompt.favorite && <Heart size={14} fill="currentColor" aria-label="已收藏" />}</button>
        </li>)}
      </ul>
      <section className="align-source-preview" aria-label="指令正文">
        <div className="align-source-title"><h2>{selected.title}</h2>
          <AlignButtonRoot variant="neutral" mode="ghost" size="small" disabled={pendingFavorite} aria-pressed={selected.favorite} aria-label={selected.favorite ? `取消收藏 ${selected.title}` : `收藏 ${selected.title}`} onClick={async () => {
            setPendingFavorite(true)
            try { await onToggleFavorite(selected.id) } finally { setPendingFavorite(false) }
          }}><Heart size={16} fill={selected.favorite ? 'currentColor' : 'none'} />{selected.favorite ? '已收藏' : '收藏'}</AlignButtonRoot>
        </div>
        <p>{selected.body}</p>
        <AlignButtonRoot variant="primary" mode="filled" size="small" onClick={() => onApply(selected)}>应用到创作</AlignButtonRoot>
      </section>
    </div> : <div className="align-source-empty"><p>{prompts.length ? '没有符合条件的内容' : '还没有提示词'}</p>{prompts.length > 0 && <AlignButtonRoot variant="neutral" mode="stroke" size="small" onClick={reset}>清除筛选</AlignButtonRoot>}</div>}
    {previewOpen && selected && <DialogShell kit="align" kind="preview" title={selected.title} onClose={() => setPreviewOpen(false)}>
      <p className="align-source-preview-text">{selected.body}</p>
      <div className="align-source-title">
        <AlignButtonRoot variant="neutral" mode="stroke" size="small" disabled={pendingFavorite} aria-pressed={selected.favorite} onClick={async () => {
          setPendingFavorite(true)
          try { await onToggleFavorite(selected.id) } finally { setPendingFavorite(false) }
        }}>{selected.favorite ? '取消收藏' : '收藏'}</AlignButtonRoot>
        <AlignButtonRoot variant="primary" mode="filled" size="small" onClick={() => onApply(selected)}>应用到创作</AlignButtonRoot>
      </div>
    </DialogShell>}
  </div>
}

export function AgentsPage({ kit, initialRunId, onRetry: retry, onOpenDocument, onStart }: { kit: UiKit; initialRunId?: string; onRetry: (run: AgentRun) => void; onOpenDocument: (id: string) => void; onStart: () => void }) {
  const runs = useWorkspaceStore((state) => state.agentRuns)
  const documents = useWorkspaceStore((state) => state.documents)
  const [expandedId, setExpandedId] = useState<string | null>(() =>
    runs.find(({ id }) => id === initialRunId)?.id ?? (kit === 'daisy' ? null : runs[0]?.id ?? null),
  )
  if (kit === 'align') return <AlignRunHistory runs={runs} documents={documents} initialRunId={initialRunId} onStart={onStart} onRetry={retry} onOpen={onOpenDocument} />
  const statusTone = (status: string) => status === 'completed' ? 'green' as const : status === 'failed' ? 'red' as const : status === 'running' ? 'blue' as const : 'amber' as const
  const renderDetails = (run: (typeof runs)[number]) => { const doc = documents.find((item) => item.id === run.documentId); return <div className="agent-history-detail"><div className="agent-history-meta"><span>执行编号 <code>{run.id.slice(0, 8)}</code></span><span>文档 <strong>{doc?.title ?? '已删除'}</strong></span><span>更新时间 <strong>{formatDate(run.updatedAt, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong></span></div><div className="agent-history-steps">{run.steps.map((step, index) => <div className={`agent-history-step ${step.status}`} key={`${run.id}-${step.name}`}><span className="history-step-index">{step.status === 'completed' ? <Check size={13} /> : String(index + 1).padStart(2, '0')}</span><div><strong>{formatAgentName(step.name)}</strong><small>{formatAgentStatus(step.status)} · {step.durationMs} 毫秒</small><p>{step.output || step.log.at(-1) || '尚无输出'}</p></div></div>)}</div><div className="agent-history-actions">{doc && <button onClick={() => onOpenDocument(doc.id)}>查看文档 <ChevronRight size={13} /></button>}{(run.status === 'failed' || run.status === 'cancelled') && <button onClick={() => retry(run)}><RotateCcw size={13} />重新执行</button>}</div></div> }
  return <div className={`page-stack agent-page agent-page-${kit}`}><PageHeading eyebrow={kit === 'daisy' ? '' : 'AI 智能体'} title="智能体执行记录" description={kit === 'daisy' ? '' : '主题、生成结果与关联文档'} actions={<UiButton kit={kit} variant="primary" onClick={onStart}><Sparkles size={15} />进入创作向导</UiButton>} />
    {kit !== 'daisy' && <div className="agent-summary-row"><div><span>全部执行</span><strong>{runs.length}</strong></div><div><span>已完成</span><strong>{runs.filter((run) => run.status === 'completed').length}</strong></div><div><span>执行中</span><strong>{runs.filter((run) => run.status === 'running').length}</strong></div><div><span>失败/取消</span><strong>{runs.filter((run) => run.status === 'failed' || run.status === 'cancelled').length}</strong></div></div>}
    {kit === 'coss' && runs.length > 0 && <section className="agent-registry">
      <Table aria-label="Coss UI 智能体执行表格">
        <TableHeader><TableRow>
          <TableHead scope="col">主题与文档</TableHead>
          <TableHead scope="col">状态</TableHead>
          <TableHead scope="col" className="agent-table-desktop">进度</TableHead>
          <TableHead scope="col" className="agent-table-desktop">更新时间</TableHead>
        </TableRow></TableHeader>
        <TableBody>{runs.map((run) => {
          const doc = documents.find((item) => item.id === run.documentId)
          return <TableRow key={run.id}>
            <TableCell className="agent-table-main"><button type="button" className="agent-table-title" aria-expanded={expandedId === run.id} aria-controls={`coss-run-${run.id}`} onClick={() => setExpandedId(expandedId === run.id ? null : run.id)}>
              <span><strong>{run.topic}</strong><small>{doc?.title ?? '文档已删除'}</small></span>
              <ChevronDown size={15} aria-hidden="true" />
            </button></TableCell>
            <TableCell><div className="agent-table-status"><UiBadge kit="coss" tone={statusTone(run.status)}>{formatAgentStatus(run.status)}</UiBadge><small className="agent-table-mobile">{run.progress}%</small></div></TableCell>
            <TableCell className="agent-table-desktop"><div className="agent-table-progress"><span className="progress-track"><i style={{ width: `${run.progress}%` }} /></span><small>{run.progress}%</small></div></TableCell>
            <TableCell className="agent-table-desktop"><time dateTime={run.updatedAt}>{formatDate(run.updatedAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></TableCell>
          </TableRow>
        })}</TableBody>
      </Table>
      {runs.map((run) => <div id={`coss-run-${run.id}`} hidden={expandedId !== run.id} key={run.id}>
        {expandedId === run.id && <div className="agent-coss-inspector">{renderDetails(run)}</div>}
      </div>)}
    </section>}
    {kit === 'daisy' && runs.length > 0 && <DaisyAgentHistory runs={runs} documents={documents} expandedId={expandedId} initialRunId={initialRunId} onToggle={(id) => setExpandedId(expandedId === id ? null : id)} onRetry={retry} onOpenDocument={onOpenDocument} />}
    {kit === 'heroui' && runs.length > 0 && <section className="agent-hero-grid" aria-label="运行记录">{runs.map((run) => {
      const doc = documents.find((item) => item.id === run.documentId)
      const expanded = expandedId === run.id
      const canRetry = run.status === 'failed' || run.status === 'cancelled'
      const failedStep = run.steps.find((step) => step.status === 'failed')
      const failure = failedStep?.log.at(-1) || failedStep?.output
      return <HeroCard key={run.id} className="agent-hero-card" data-run-id={run.id} data-run-status={run.status}>
        <HeroCard.Header>
          <div>
            <HeroCard.Title>{run.topic}</HeroCard.Title>
            <HeroCard.Description>{formatAgentStatus(run.status)} · {run.progress}%</HeroCard.Description>
          </div>
          <HeroButton size="sm" variant="tertiary" aria-expanded={expanded} aria-controls={`hero-run-${run.id}`}
            aria-label={`${expanded ? '收起' : '查看'} ${run.topic} 的步骤日志`}
            onPress={() => setExpandedId(expanded ? null : run.id)}>{expanded ? '收起' : '查看'}</HeroButton>
        </HeroCard.Header>
        <HeroCard.Content>
          <small>{doc?.title ?? '文档已删除'}</small>
          {failedStep && failure && <p className="agent-hero-failure"><strong>{formatAgentName(failedStep.name)}</strong>{failure}</p>}
          {(doc || canRetry) && <div className="agent-hero-actions">
            {canRetry && <HeroButton size="sm" onPress={() => retry(run)}>{run.configuration ? '使用原配置新建' : '使用原主题新建'}</HeroButton>}
            {doc && <HeroButton size="sm" variant="secondary" onPress={() => onOpenDocument(doc.id)}>查看文档</HeroButton>}
          </div>}
          <div id={`hero-run-${run.id}`} hidden={!expanded}>
            {expanded && <AgentRunSteps kit="heroui" steps={run.steps} compact />}
          </div>
        </HeroCard.Content>
      </HeroCard>
    })}</section>}
    {runs.length === 0 && <div className="empty-state"><Workflow size={24} /><strong>还没有智能体执行记录</strong><p>在创作向导中运行工作流后，每个智能体的输入、输出和状态都会显示在这里。</p></div>}
  </div>
}

type HistoryProps = { kit: UiKit; documents: PassageDocument[]; documentId: string; onSelectDocument: (id: string) => void; onOpenDocument: (doc: PassageDocument) => void; onBack: () => void; onRefresh: () => Promise<void> }

export function HistoryPage(props: HistoryProps) {
  const documentId = props.documentId || props.documents[0]?.id || ''
  return <DocumentHistory key={documentId} {...props} documentId={documentId} />
}

function DocumentHistory({ kit, documents, documentId, onSelectDocument, onOpenDocument, onBack, onRefresh }: HistoryProps) {
  const storedVersions = useWorkspaceStore((state) => state.versions)
  const document = documents.find((doc) => doc.id === documentId)
  const versions = document ? storedVersions.filter((version) => version.documentId === documentId).sort((a, b) => b.version - a.version) : []
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [restoreState, setRestoreState] = useState<'idle' | 'pending' | 'completed' | 'failed'>('idle')
  const [restoreMessage, setRestoreMessage] = useState('')
  const [confirmRestore, setConfirmRestore] = useState(false)
  const restoreTrigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (restoreState !== 'completed' && restoreState !== 'failed') return
    const trigger = restoreTrigger.current
    restoreTrigger.current = null
    if (window.document.activeElement === window.document.body) trigger?.focus({ preventScroll: true })
  }, [restoreState])
  const selected = versions.find((item) => item.id === selectedId) ?? versions[0]
  const currentText = document ? collectText(document.content) : ''
  const versionText = selected ? collectText(selected.content) : ''
  const closeRestore = () => {
    if (restoreState === 'pending') return
    setConfirmRestore(false)
    setRestoreState('idle')
    setRestoreMessage('')
  }
  const restore = async (trigger?: HTMLButtonElement) => {
    if (restoreState === 'pending') return
    if (!selected) return
    if (kit !== 'align' && !window.confirm(`恢复版本 ${selected.version}？目前内容会保留为一个新的历史快照。`)) return
    restoreTrigger.current = trigger ?? null
    setRestoreState('pending')
    setRestoreMessage('正在恢复历史版本…')
    try {
      await workspaceService.restoreVersion(selected.id)
      await onRefresh()
      setConfirmRestore(false)
      setRestoreState('completed')
      setRestoreMessage(`已恢复版本 ${selected.version}，并创建新的快照。`)
    } catch (error) {
      setRestoreState('failed')
      setRestoreMessage(error instanceof Error ? error.message : '恢复版本失败。')
    }
  }
  const diff = compareLines(versionText, currentText)
  const rawComparison = <div className="version-raw-preview">
    <div><strong>原始版本</strong><p>{versionText.slice(0, 650)}{versionText.length > 650 ? '…' : ''}</p></div>
    <div><strong>当前版本</strong><p>{currentText.slice(0, 650)}{currentText.length > 650 ? '…' : ''}</p></div>
  </div>
  return <div className={`page-stack history-page history-page-${kit}`}><PageHeading eyebrow={kit === 'align' ? '' : '文档历史'} title="版本历史" description={document?.title ?? ''} actions={document && <UiButton kit={kit} variant="neutral" disabled={restoreState === 'pending'} onClick={() => onOpenDocument(document)}>返回正文</UiButton>} />
    <div className="history-document-picker"><label>选择文档<UiSelect kit={kit} disabled={restoreState === 'pending'} value={documentId} onChange={(event) => onSelectDocument(event.target.value)}>{!document && <option value={documentId} disabled>{documentId ? '找不到该文档' : '没有可选文档'}</option>}{documents.map((doc) => <option value={doc.id} key={doc.id}>{doc.title}</option>)}</UiSelect></label>{document && <span>{versions.length} 个快照</span>}</div>
    {!document ? <div className="mini-empty"><p>{documentId ? '此文档不存在，可能已被删除。' : '当前没有文档。'}</p><UiButton kit={kit} variant="neutral" onClick={onBack}>返回文档列表</UiButton></div> : !versions.length ? <p className="mini-empty">此文档暂无版本快照。</p> : <div className={`history-layout history-layout-${kit}`}><aside className="version-timeline" aria-label="版本快照">{versions.map((version, index) => <button key={version.id} className={`version-item ${selected?.id === version.id ? 'active' : ''}`} aria-pressed={selected?.id === version.id} disabled={restoreState === 'pending'} onClick={() => { setSelectedId(version.id); setRestoreMessage('') }}><span className="version-dot">{index === 0 && <i />}</span><span><strong>版本 {version.version}</strong><small>{version.note}</small><small>{formatDate(version.createdAt, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></span></button>)}</aside>
      <section className="version-compare">
        <div className="section-head">
          <div>{kit !== 'align' && <p className="section-kicker">版本对比</p>}<h2>{selected ? `版本 ${selected.version} 与当前文档` : '选择一个版本'}</h2></div>
          {selected && <UiButton kit={kit} variant="primary" size="sm" disabled={restoreState === 'pending'} onClick={(event) => {
            if (kit === 'align') {
              setRestoreMessage('')
              setConfirmRestore(true)
              return
            }
            const trigger = event.currentTarget ?? event.target
            void restore(trigger instanceof HTMLButtonElement ? trigger : undefined)
          }}><RotateCcw size={14} />{restoreState === 'pending' ? '正在恢复…' : '恢复此版本'}</UiButton>}
        </div>
        {restoreMessage && !confirmRestore && <p className="version-action-feedback" role={restoreState === 'failed' ? 'alert' : 'status'} aria-live="polite" data-action-status={restoreState}>{restoreMessage}</p>}
        {selected && <>
          {kit === 'align' && versionText === currentText ? <p className="align-version-note">与所选快照相比，正文文字相同。恢复版本仍会应用快照中的格式。</p> : <>
            <div className="version-pane-labels"><span><b className="diff-deleted-mark">−</b>历史版本</span><span><b className="diff-added-mark">+</b>当前版本</span></div>
            <div className="diff-lines">{diff.map((line, index) => <div className={`diff-line ${line.kind}`} key={`${index}-${line.text}`}><span>{line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}</span><p>{line.text || ' '}</p></div>)}</div>
          </>}
          {kit === 'align' ? <details key={selected.id} className="align-version-excerpts"><summary>并排查看正文节选</summary>{rawComparison}</details> : rawComparison}
        </>}
      </section></div>
    }
    {kit === 'align' && confirmRestore && selected && <DialogShell kit="align" title={`恢复版本 ${selected.version}`} description={`「${document?.title}」的当前内容会作为快照保留。`} onClose={closeRestore}>
      {restoreState === 'failed' && restoreMessage && <p className="form-error" role="alert">{restoreMessage}</p>}
      <div className="dialog-actions">
        <AlignButtonRoot type="button" variant="neutral" mode="stroke" disabled={restoreState === 'pending'} onClick={closeRestore}>取消</AlignButtonRoot>
        <AlignButtonRoot type="button" variant="primary" mode="filled" disabled={restoreState === 'pending'} onClick={() => void restore()}>{restoreState === 'pending' ? '正在恢复…' : '确认恢复'}</AlignButtonRoot>
      </div>
    </DialogShell>}
  </div>
}

function compareLines(before: string, after: string) {
  const left = before.split(/(?<=[。！？.!?])\s*/u).filter(Boolean)
  const right = after.split(/(?<=[。！？.!?])\s*/u).filter(Boolean)
  const rightSet = new Set(right)
  const leftSet = new Set(left)
  return [...left.filter((line) => !rightSet.has(line)).map((text) => ({ kind: 'removed' as const, text })), ...right.map((text) => ({ kind: leftSet.has(text) ? 'same' as const : 'added' as const, text }))]
}

export function SettingsPage({ kit, dark, demoState, onDemoState, onTheme, onBrandLogos, onRefresh, onToast }: { kit: UiKit; dark: boolean; demoState: DemoPageState; onDemoState: (state: DemoPageState) => void; onTheme: () => void; onBrandLogos: () => void; onRefresh: () => Promise<void>; onToast: (text: string, tone?: 'success' | 'error') => void }) {
  const [resetOpen, setResetOpen] = useState(false)
  const [permissionDemo, setPermissionDemo] = useState(false)
  const [busy, setBusy] = useState<'backup' | 'reset' | null>(null)
  const exportBackup = async () => {
    if (busy) return
    setBusy('backup')
    try {
      const backup = await workspaceService.getBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `lingxi-workspace-${backup.exportedAt.slice(0, 10)}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      onToast('工作区 JSON 备份已下载。')
    } catch (error) {
      onToast(error instanceof Error ? error.message : '导出备份失败。', 'error')
    } finally { setBusy(null) }
  }
  const reset = async () => {
    if (busy) return
    setBusy('reset')
    try {
      await useWorkspaceStore.getState().resetDemoData()
      await onRefresh()
      localStorage.removeItem('lingxi-active-template')
      localStorage.removeItem('lingxi-retry-topic')
      clearPromptContext()
      sessionStorage.removeItem('lingxi-retry-run')
      setResetOpen(false)
      onToast('演示数据已恢复为初始状态。')
    } catch (error) { onToast(error instanceof Error ? error.message : '重置失败。', 'error') }
    finally { setBusy(null) }
  }
  if (kit === 'align') return <div className="page-stack settings-page settings-page-align align-materials-page align-preferences">
    <header className="align-materials-heading"><h1>设置</h1></header>
    <section aria-labelledby="align-preferences-title"><h2 id="align-preferences-title">外观</h2>
      <div className="align-preference-row"><div><strong>界面主题</strong><p aria-live="polite">当前使用{dark ? '暗色' : '亮色'}主题。设置保存在此浏览器。</p></div>
        <AlignButtonRoot type="button" variant="neutral" mode="stroke" aria-pressed={dark} onClick={onTheme}>暗色主题</AlignButtonRoot></div>
      <div className="align-preference-row"><div><strong>品牌标志</strong><p>每种 UI 方案单独保存选择。</p></div>
        <AlignButtonRoot type="button" variant="neutral" mode="stroke" aria-haspopup="dialog" onClick={onBrandLogos}>选择标志</AlignButtonRoot></div>
    </section>
    <section aria-labelledby="align-data-title"><h2 id="align-data-title">本地数据</h2>
      <div className="align-preference-row"><div><strong>工作区备份</strong><p>包含项目、稿件、版本、资料和运行记录。</p></div><AlignButtonRoot type="button" variant="neutral" mode="stroke" disabled={!!busy} onClick={exportBackup}>{busy === 'backup' ? '正在导出…' : '导出 JSON'}</AlignButtonRoot></div>
      <div className="align-preference-row"><div><strong>恢复初始示例</strong><p>会清除当前浏览器中的工作区修改。</p></div><AlignButtonRoot type="button" variant="error" mode="stroke" disabled={!!busy} onClick={() => setResetOpen(true)}>重置演示数据</AlignButtonRoot></div>
    </section>
    <section aria-labelledby="align-demo-title"><h2 id="align-demo-title">演示与诊断</h2>
      <div className="align-preference-row"><div><label htmlFor="align-demo-state">设置页面状态</label><p id="align-demo-description">模拟当前设置页的加载、错误和只读反馈。</p></div>
        <select id="align-demo-state" aria-describedby="align-demo-description" value={demoState} onChange={(event) => onDemoState(event.target.value as DemoPageState)}><option value="success">正常数据</option><option value="loading">加载中</option><option value="empty">空数据</option><option value="error">加载错误</option><option value="permission">无权限</option></select></div>
    </section>
    {resetOpen && <DialogShell kit="align" title="重置演示数据" description="此操作会清除当前浏览器中的工作区修改。建议先导出 JSON 备份。" onClose={() => { if (!busy) setResetOpen(false) }}>
      <div className="dialog-actions"><AlignButtonRoot type="button" variant="neutral" mode="stroke" disabled={!!busy} onClick={() => setResetOpen(false)}>取消</AlignButtonRoot><AlignButtonRoot type="button" variant="error" mode="filled" disabled={!!busy} onClick={reset}>{busy === 'reset' ? '正在重置…' : '确认重置'}</AlignButtonRoot></div>
    </DialogShell>}
  </div>
  return <div className={`page-stack settings-page settings-page-${kit}`}><PageHeading eyebrow="设置" title="设置" description="管理编辑偏好、本地数据和演示权限状态。" actions={<UiButton kit={kit} variant="neutral" onClick={onBrandLogos}>选择标志</UiButton>} />
    <div className={`settings-layout settings-layout-${kit}`}><nav className="settings-nav"><button className="active"><Settings2 size={15} />偏好设置</button><button onClick={() => document.getElementById('local-data-section')?.scrollIntoView({ behavior: 'smooth' })}><FileText size={15} />本地数据</button><button onClick={() => document.getElementById('permission-section')?.scrollIntoView({ behavior: 'smooth' })}><History size={15} />演示状态</button></nav>
      <div className="settings-content"><UiCard kit={kit} className="settings-panel"><div className="settings-panel-head"><div><p className="section-kicker">编辑偏好</p><h2>编辑偏好</h2><p>这些设置保存在目前浏览器。</p></div></div><div className="setting-row"><div><strong>外观主题</strong><small>选择适合目前环境的主题</small></div><UiButton kit={kit} variant="neutral" onClick={onTheme}>{dark ? '暗色主题' : '亮色主题'}{dark ? <Moon size={14} /> : <Sparkles size={14} />}</UiButton></div><div className="setting-row"><div><strong>UI 方案</strong><small>切换方案不会清除或复制数据</small></div><span className="settings-current-kit">{kit}</span></div><div className="setting-row"><div><strong>自动保存</strong><small>编辑停止 650ms 后保存到 IndexedDB</small></div><UiBadge kit={kit} tone="green">已启用</UiBadge></div><div className="setting-row"><div><strong>页面状态演示</strong><small>状态只作用于当前页面，并保存在本地；切换页面不会覆盖其他页面的状态。</small></div><UiSelect kit={kit} aria-label="设置页面状态" value={demoState} onChange={(event) => onDemoState(event.target.value as DemoPageState)}><option value="success">正常数据</option><option value="loading">加载中</option><option value="empty">空数据</option><option value="error">加载错误</option><option value="permission">无权限</option></UiSelect></div></UiCard>
        <UiCard kit={kit} className="settings-panel" id="local-data-section"><div className="settings-panel-head"><div><p className="section-kicker">本地数据</p><h2>本地数据</h2><p>所有项目、文档、版本和画布目前保存在 IndexedDB。</p></div></div><div className="setting-row"><div><strong>导出工作区备份</strong><small>下载包含关联资料的 JSON 文件。</small></div><UiButton kit={kit} variant="neutral" onClick={exportBackup}><FileText size={14} />导出 JSON</UiButton></div><div className="setting-row"><div><strong>重置演示数据</strong><small>删除本地修改并恢复预置数据。</small></div><UiButton kit={kit} variant="danger" onClick={() => setResetOpen(true)}><RotateCcw size={14} />重置演示数据</UiButton></div></UiCard>
        <UiCard kit={kit} className="settings-panel" id="permission-section"><div className="settings-panel-head"><div><p className="section-kicker">状态预览</p><h2>演示权限状态</h2><p>用于检查无权访问时的提示样式；不代表真实账户认证。</p></div></div><div className="permission-preview"><span className="permission-icon">{permissionDemo ? '!' : '✓'}</span><div><strong>{permissionDemo ? '示例：只读工作区' : '目前：本地编辑权限'}</strong><small>{permissionDemo ? '当前预览状态不会修改 Repository。' : '本地演示工作区允许编辑和导出。'}</small></div><UiButton kit={kit} variant="neutral" size="sm" onClick={() => setPermissionDemo(!permissionDemo)}>{permissionDemo ? '还原状态' : '预览拒绝状态'}</UiButton></div>{permissionDemo && <div className="permission-denied-state" role="status"><strong>无法执行此操作</strong><p>目前账户没有此工作区的编辑权限。请联系管理员或切换到有权限的工作区。</p><button onClick={() => setPermissionDemo(false)}>返回工作区</button></div>}</UiCard></div>
    </div>
    {resetOpen && <DialogShell kit={kit} title="重置演示数据" description="本操作会删除目前浏览器中的工作区数据，并重新载入初始项目、文档、创作画布和知识库。" onClose={() => setResetOpen(false)}><p className="reset-warning">此操作无法撤销。建议先导出 JSON 备份。</p><div className="dialog-actions"><UiButton kit={kit} variant="neutral" onClick={() => setResetOpen(false)}>取消</UiButton><UiButton kit={kit} variant="danger" onClick={reset}>确认重置</UiButton></div></DialogShell>}
  </div>
}
