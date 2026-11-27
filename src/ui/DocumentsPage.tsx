import { useEffect, useId, useMemo, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, FileText, Files, MoreHorizontal, Pencil, Plus, Search, Star, Tag, Trash2, X } from 'lucide-react'
import { Card as HeroCard, Button as HeroButton, Chip as HeroChip, Input as HeroInput, ListBox, Select } from '@heroui/react'
import { AlignButtonRoot } from '../components/ui/align-button'
import { AlignInput } from '../components/ui/align-input'
import { Button as CossButton } from '../components/ui/button'
import { Input as CossInput } from '../components/ui/coss-input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/coss-table'
import { collectText } from '../lib/mock-ai'
import { workspaceService } from '../lib/services'
import { useWorkspaceStore } from '../store/workspace'
import { formatDate, formatRelative } from '../lib/utils'
import type { DocumentStatus, PassageDocument, Project, UiKit } from '../lib/types'
import { UiBadge } from './primitives'
import { useCompactAlignWorkspace } from './KitChrome'
import { WorkspaceOverlay } from './WorkspaceOverlay'
import { emptyDocumentQueue, type DocumentQueue } from './document-queue'
import { AlignDraftExcerpt } from './AlignDraftExcerpt'

const statusLabels: Record<DocumentStatus, string> = { draft: '草稿', editing: '编辑中', complete: '已完成', published: '已发布', archived: '已归档' }
const statusTone: Record<DocumentStatus, 'neutral' | 'green' | 'amber' | 'red' | 'blue'> = { draft: 'neutral', editing: 'blue', complete: 'green', published: 'green', archived: 'amber' }

type SortKey = 'updatedAt' | 'title' | 'wordCount'
type ViewProps = {
  kit: UiKit
  projects: Project[]
  documents: PassageDocument[]
  items: PassageDocument[]
  total: number
  page: number
  pageCount: number
  pending: boolean
  error: string
  search: string
  status: DocumentStatus | 'all'
  projectId: string
  sort: SortKey
  direction: 'asc' | 'desc'
  onSearch: (value: string) => void
  onStatus: (value: DocumentStatus | 'all') => void
  onProject: (value: string) => void
  onSort: (value: SortKey) => void
  onDirection: () => void
  onPage: (value: number) => void
  onOpen: (document: PassageDocument) => void
  onRetry: () => void
  onCreate: () => void
  inspectedId: string
  onInspect: (id: string) => void
  onDetails: (document: PassageDocument) => void
  onToast: (message: string, tone?: 'success' | 'error') => void
  onRefresh: () => Promise<void>
}

export function DocumentsPage(props: {
  kit: UiKit
  projects: Project[]
  documents: PassageDocument[]
  queue?: DocumentQueue
  onQueueChange: Dispatch<SetStateAction<DocumentQueue>>
  onOpen: (doc: PassageDocument) => void
  restoreQueueFocus?: boolean
  searchFocusRequested: boolean
  onSearchFocused: () => void
  onCreate: () => void
  onToast: (text: string, tone?: 'success' | 'error') => void
  onRefresh: () => Promise<void>
}) {
  const { kit, projects, documents, onOpen, onCreate, onToast, onRefresh } = props
  const { searchFocusRequested, onSearchFocused } = props
  const workspace = useRef<HTMLDivElement>(null)
  const [localQueue, setLocalQueue] = useState(emptyDocumentQueue)
  const queue = props.queue ?? localQueue
  const setQueue = props.queue ? props.onQueueChange : setLocalQueue
  const { search, status, projectId, sort, direction, page, selectedId, scroll } = queue
  const updateFilters = (patch: Partial<DocumentQueue>) => setQueue((current) => ({ ...current, page: 1, selectedId: '', scroll: 0, ...patch }))
  const [queryResult, setQueryResult] = useState({ items: [] as PassageDocument[], total: 0, page: 1, pageCount: 1 })
  const { items, total, pageCount } = queryResult
  const [selected, setSelected] = useState<PassageDocument | null>(null)
  const [queryError, setQueryError] = useState('')
  const [queryPending, setQueryPending] = useState(true)
  const [queryAttempt, setQueryAttempt] = useState(0)
  const [detailAction, setDetailAction] = useState<{ status: 'idle' | 'pending' | 'completed' | 'failed'; message: string }>({ status: 'idle', message: '' })
  const querySequence = useRef(0)

  useEffect(() => {
    if (!searchFocusRequested) return
    workspace.current?.querySelector<HTMLInputElement>('input[aria-label="搜索文章"]')?.focus()
    onSearchFocused()
  }, [searchFocusRequested, onSearchFocused])

  useEffect(() => {
    let cancelled = false
    const sequence = ++querySequence.current
    setQueryPending(true)
    setQueryError('')
    workspaceService.queryDocuments({ search, status, projectId, page, pageSize: 8, sort, direction })
      .then((result) => {
        if (!cancelled && sequence === querySequence.current) {
          setQueryResult(result)
          if (result.page !== page) setQueue((current) => ({ ...current, page: result.page, selectedId: '', scroll: 0 }))
        }
      })
      .catch((error: unknown) => {
        if (!cancelled && sequence === querySequence.current) setQueryError(error instanceof Error ? error.message : '文档查询失败。')
      })
      .finally(() => { if (!cancelled && sequence === querySequence.current) setQueryPending(false) })
    return () => { cancelled = true }
  }, [search, status, projectId, page, sort, direction, documents, queryAttempt, setQueue])

  const didRestoreScroll = useRef(false)
  useEffect(() => {
    if (didRestoreScroll.current || queryPending || queryError || !props.queue) return
    didRestoreScroll.current = true
    if (props.restoreQueueFocus && selectedId) {
      const row = Array.from(workspace.current?.querySelectorAll<HTMLButtonElement>('button[data-document-id]') ?? [])
        .find((item) => item.dataset.documentId === selectedId)
      row?.focus({ preventScroll: true })
    }
    if (props.restoreQueueFocus || scroll) window.scrollTo(0, scroll)
  }, [props.queue, props.restoreQueueFocus, queryPending, queryError, scroll, selectedId])

  const openDocument = (document: PassageDocument) => {
    if (props.queue) setQueue((current) => ({ ...current, selectedId: document.id, scroll: window.scrollY }))
    onOpen(document)
  }
  const remove = async (document: PassageDocument) => {
    if (detailAction.status === 'pending') return
    if (!window.confirm(`确定删除「${document.title}」及其版本历史？`)) return
    setDetailAction({ status: 'pending', message: '正在删除文档及其关联版本…' })
    try {
      await useWorkspaceStore.getState().deleteDocument(document.id)
      setSelected(null)
      await onRefresh()
      onToast('文档及其版本记录已删除。')
      setDetailAction({ status: 'completed', message: '文档及其版本记录已删除。' })
    } catch (error) {
      const message = error instanceof Error ? error.message : '删除失败。'
      setDetailAction({ status: 'failed', message })
      onToast(message, 'error')
    }
  }
  const toggleFavorite = async (document: PassageDocument) => {
    if (detailAction.status === 'pending') return
    const nextFavorite = !document.favorite
    setDetailAction({ status: 'pending', message: '正在更新收藏状态…' })
    try {
      await workspaceService.updateDocument(document.id, { favorite: nextFavorite })
      await onRefresh()
      setSelected((current) => current?.id === document.id ? { ...current, favorite: nextFavorite } : current)
      const message = nextFavorite ? '已加入收藏。' : '已取消收藏。'
      setDetailAction({ status: 'completed', message })
      onToast(message)
    } catch (error) {
      const message = error instanceof Error ? error.message : '收藏状态更新失败。'
      setDetailAction({ status: 'failed', message })
      onToast(message, 'error')
    }
  }
  const visibleItems = queryPending || queryError ? [] : items
  const resultSummary = total
    ? `共 ${total} 篇文档。当前页码 ${queryResult.page}，共 ${pageCount} 页。`
    : '未找到符合当前条件的文档。'
  const viewProps: ViewProps = {
    kit, projects, documents, items: visibleItems, total: queryPending || queryError ? 0 : total, page, pageCount: queryPending || queryError ? 1 : pageCount, pending: queryPending, error: queryError,
    search, status, projectId, sort, direction,
    onSearch: (value) => updateFilters({ search: value }), onStatus: (value) => updateFilters({ status: value }), onProject: (value) => updateFilters({ projectId: value }),
    onSort: (value) => updateFilters({ sort: value }), onDirection: () => updateFilters({ direction: direction === 'asc' ? 'desc' : 'asc' }),
    onPage: (value) => updateFilters({ page: value }), onOpen: openDocument, onRetry: () => setQueryAttempt((attempt) => attempt + 1), onCreate, inspectedId: selectedId, onInspect: (id) => setQueue((current) => ({ ...current, selectedId: id })), onDetails: setSelected, onToast, onRefresh,
  }

  return <>
    {kit === 'coss' && <div className="sr-only" role="status" aria-label="文档查询结果" aria-atomic="true">
      {!queryPending && !queryError && resultSummary}
    </div>}
    <div ref={workspace} className={`doc-workspace doc-workspace-${kit}`} aria-busy={queryPending}>
      {kit === 'coss' && <CossDocuments {...viewProps} />}
      {kit === 'align' && <AlignDocuments {...viewProps} />}
      {kit === 'daisy' && <DaisyDocuments {...viewProps} />}
      {kit === 'heroui' && <HeroDocuments {...viewProps} />}
      {selected && <DocumentDetails kit={kit} document={selected} projects={projects} actionStatus={detailAction.status} actionMessage={detailAction.message} onClose={() => { setSelected(null); setDetailAction({ status: 'idle', message: '' }) }} onOpen={() => openDocument(selected)} onRemove={() => remove(selected)} onFavorite={() => toggleFavorite(selected)} />}
    </div>
  </>
}

function CossDocuments(props: ViewProps) {
  const { items, total, pending, error, page, pageCount, onPage } = props
  const scope = props.projects.find(({ id }) => id === props.projectId)
  return <section className="doc-view-coss coss-workspace-page" data-testid="documents-coss">
    <header className="coss-page-heading"><div><h1>文档</h1>{scope && <p className="coss-detail-meta">{scope.name}</p>}</div></header>
    <section className="coss-register" aria-label="文档登记">
      <CossDocumentFilters {...props} appearance="coss" />
      <Table className="coss-register-table coss-documents-table" aria-label="Coss UI 文档表格">
        <TableHeader><TableRow><TableHead scope="col">文章标题</TableHead><TableHead scope="col">所属项目</TableHead><TableHead scope="col">状态</TableHead><TableHead scope="col">字数</TableHead><TableHead scope="col">最近更新</TableHead><TableHead scope="col"><span className="sr-only">编辑</span></TableHead></TableRow></TableHeader>
        <TableBody>{items.map((document) => <TableRow key={document.id} data-record-id={document.id}>
          <TableCell><button type="button" className="coss-register-title" aria-label={`打开 ${document.title} 详情`} aria-haspopup="dialog" onClick={() => props.onDetails(document)}>
            <strong>{document.favorite && <Star size={13} fill="currentColor" aria-hidden="true" />}{document.title}</strong>
          </button>
            {document.tags.length > 0 && <small className="coss-row-meta coss-desktop-meta">{document.tags.slice(0, 3).join(' · ')}</small>}
            <small className="coss-row-meta coss-mobile-meta">{projectName(document, props.projects)} · {formatRelative(document.updatedAt)}</small>
          </TableCell>
          <TableCell>{projectName(document, props.projects)}</TableCell>
          <TableCell><span className={`coss-status coss-status-${document.status}`}>{statusLabels[document.status]}</span></TableCell>
          <TableCell>{document.wordCount.toLocaleString('zh-CN')}</TableCell>
          <TableCell><time dateTime={document.updatedAt}>{formatRelative(document.updatedAt)}</time></TableCell>
          <TableCell><CossButton variant="ghost" size="icon-sm" data-document-id={document.id} aria-label={`编辑：${document.title}`} title="打开编辑器" onClick={() => props.onOpen(document)}><Pencil size={16} aria-hidden="true" /></CossButton></TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <QueryFeedback pending={pending} error={error} empty={!items.length} announceEmpty={false} onRetry={props.onRetry} onClear={clearFrom(props)} />
      {!error && !pending && <Pagination kit="coss" page={page} pageCount={pageCount} onPage={onPage} total={total} />}
    </section>
  </section>
}

function AlignDocuments(props: ViewProps) {
  const { items, total, page, pageCount, onPage } = props
  const mobile = useCompactAlignWorkspace()
  const inspected = items.find((document) => document.id === props.inspectedId)
  const inspect = (document: PassageDocument, openDetail: boolean) => {
    props.onInspect(document.id)
    if (openDetail) props.onDetails(document)
  }
  return <section className="doc-view doc-view-align" data-testid="documents-align">
    <header className="doc-page-header doc-page-header-align">
      <div><h1>文档队列</h1>
        {props.projectId !== 'all' && <p className="align-queue-scope">{props.projects.find(({ id }) => id === props.projectId)?.name ?? '该项目已不存在'} <AlignButtonRoot size="xsmall" variant="neutral" mode="ghost" onClick={() => props.onProject('all')}>返回全部文档</AlignButtonRoot></p>}
      </div>
      <AlignButtonRoot variant="neutral" mode="stroke" size="small" onClick={props.onCreate}><Plus size={15} aria-hidden="true" />创建文章</AlignButtonRoot>
    </header>
    <DocumentFilters {...props} appearance="align" />
    <div className="doc-align-layout">
      <section className="doc-align-main" aria-labelledby="align-results-title">
        <header className="doc-align-list-head"><h2 id="align-results-title">筛选结果</h2>{!props.pending && !props.error && <span>{total} 篇</span>}</header>
        {items.length > 0 && <ol className="doc-align-queue" aria-label="Align UI 文档队列">
          {items.map((document) => <li key={document.id} className={!mobile && inspected?.id === document.id ? 'is-inspected' : undefined}>
            <button type="button" className="doc-align-select" data-document-id={document.id} aria-pressed={mobile ? undefined : inspected?.id === document.id} aria-haspopup={mobile ? 'dialog' : undefined}
              onClick={() => inspect(document, mobile)}>
              <FileText size={17} aria-hidden="true" />
              <span className="doc-queue-file"><strong>{document.favorite && <Star size={12} fill="currentColor" aria-label="已收藏" />} {document.title}</strong><small>{projectName(document, props.projects)} · {formatRelative(document.updatedAt)}</small></span>
              <StatusBadge kit="align" status={document.status} />
              {mobile && <ChevronRight size={15} aria-hidden="true" />}
            </button>
            {!mobile && <button type="button" className="doc-icon-action" aria-haspopup="dialog" aria-label={`打开 ${document.title} 详情`} title="打开详情" onClick={() => inspect(document, true)}><ArrowUpRight size={16} aria-hidden="true" /></button>}
          </li>)}
        </ol>}
        <QueryFeedback pending={props.pending} error={props.error} empty={!items.length} onRetry={props.onRetry} onClear={clearFrom(props)} />
        {items.length > 0 &&
        <Pagination kit="align" page={page} pageCount={pageCount} onPage={onPage} total={total} />
        }
      </section>
      {!mobile && <aside className="doc-inspector" aria-label="内容检查器" aria-live="polite">
        {inspected ? <>
          <h2>{inspected.title}</h2>
          <dl><div><dt>所属项目</dt><dd>{projectName(inspected, props.projects)}</dd></div><div><dt>状态</dt><dd>{statusLabels[inspected.status]}</dd></div><div><dt>字数</dt><dd>{inspected.wordCount.toLocaleString('zh-CN')} 字</dd></div><div><dt>版本</dt><dd>v{inspected.version}</dd></div></dl>
          <AlignDraftExcerpt className="doc-inspector-summary" document={inspected} />
          <div className="doc-inspector-actions"><AlignButtonRoot variant="primary" mode="filled" size="small" onClick={() => props.onOpen(inspected)}>打开编辑器 <ArrowUpRight size={14} aria-hidden="true" /></AlignButtonRoot><AlignButtonRoot variant="neutral" mode="ghost" size="small" aria-haspopup="dialog" onClick={() => props.onDetails(inspected)}>完整详情</AlignButtonRoot></div>
        </> : <p className="doc-inspector-empty">未选中稿件</p>}
      </aside>}
    </div>
  </section>
}

function DaisyDocuments(props: ViewProps) {
  const { items, total, pending, error, page, pageCount, onPage } = props
  const statusCounts = useMemo(() => props.documents.reduce<Record<string, number>>((counts, document) => { counts[document.status] = (counts[document.status] ?? 0) + 1; return counts }, {}), [props.documents])
  return <section className="doc-view doc-view-daisy" data-testid="documents-daisy">
    <header className="doc-page-header doc-page-header-daisy">
      <h1>我的文档</h1>
      <button className="btn btn-primary btn-sm doc-daisy-create" onClick={props.onCreate}><Plus size={15} />新建文章</button>
    </header>
    <div className="doc-daisy-stats" role="group" aria-label="按文档状态筛选">
      {(['all', ...Object.keys(statusLabels) as DocumentStatus[]] as const).map((status) => (
        <button type="button" className="btn btn-ghost btn-sm doc-daisy-stat" key={status}
          aria-pressed={props.status === status} onClick={() => props.onStatus(status)}>
          {status === 'all' ? '全部' : statusLabels[status]}
          <span>{status === 'all' ? props.documents.length : statusCounts[status] ?? 0}</span>
        </button>
      ))}
    </div>
    <DocumentFilters {...props} appearance="daisy" />
    <section className="doc-daisy-panel" aria-label="daisyUI 文档清单">
      <div className="doc-daisy-panel-head"><h2>内容清单</h2>{!pending && !error && <span>{total} 篇</span>}</div>
      <div className="table-scroll doc-daisy-scroll">
        <ul className="list doc-daisy-list" aria-label="daisyUI 文档列表">
          {items.map((document) => <li className="list-row" key={document.id}>
            <div className="doc-daisy-file-icon"><FileText size={19} /></div>
            <div className="doc-daisy-row-content"><DocumentTitleButton document={document} kit="daisy" onClick={() => props.onDetails(document)} /><div className="doc-daisy-meta"><span>{projectName(document, props.projects)}</span><span>{document.wordCount.toLocaleString('zh-CN')} 字</span><span>{formatRelative(document.updatedAt)}</span></div><div className="doc-daisy-tags">{document.tags.slice(0, 3).map((tag) => <span className="badge badge-ghost" key={tag}><Tag size={10} />{tag}</span>)}</div></div>
            <div className="doc-daisy-row-end"><StatusBadge kit="daisy" status={document.status} /><button className="btn btn-ghost btn-square btn-sm" aria-label={`查看文档操作：${document.title}`} onClick={() => props.onDetails(document)}><MoreHorizontal size={17} /></button></div>
          </li>)}
        </ul>
        <QueryFeedback pending={pending} error={error} empty={!items.length} onRetry={props.onRetry} onClear={clearFrom(props)} />
      </div>
      <Pagination kit="daisy" page={page} pageCount={pageCount} onPage={onPage} total={total} />
    </section>
  </section>
}

function HeroDocuments(props: ViewProps) {
  const { items, total, pending, error, page, pageCount, onPage } = props
  return <section className="doc-view doc-view-heroui" data-testid="documents-heroui">
    <header className="doc-page-header doc-page-header-hero">
      <h1>文档中心</h1>
      <HeroButton variant="primary" size="md" onPress={props.onCreate}><Plus size={16} />新建文章</HeroButton>
    </header>
    <HeroDocumentFilters {...props} appearance="heroui" />
    <div className="doc-hero-results-head"><h2>筛选结果</h2>{!pending && !error && <span>{total} 篇</span>}</div>
    <div className="table-scroll doc-hero-scroll">
      <div className="comparison-card-stack doc-hero-card-grid" aria-label="HeroUI 文档卡片">
        {items.map((document) => <HeroCard key={document.id} className="doc-hero-card">
          <HeroCard.Header className="doc-hero-card-head"><span className="doc-hero-card-file"><FileText size={17} /></span><div className="doc-hero-card-title"><HeroCard.Title title={document.title}>{document.favorite && <Star size={13} fill="currentColor" />} {document.title}</HeroCard.Title><HeroCard.Description>{projectName(document, props.projects)} · {document.wordCount.toLocaleString('zh-CN')} 字</HeroCard.Description></div><HeroButton isIconOnly variant="tertiary" aria-label={`打开 ${document.title} 详情`} onPress={() => props.onDetails(document)}><ArrowUpRight size={16} /></HeroButton></HeroCard.Header>
          {document.summary && <HeroCard.Content className="doc-hero-card-body">{document.summary}</HeroCard.Content>}
          <HeroCard.Footer className="doc-hero-card-footer"><StatusBadge kit="heroui" status={document.status} /><span><Clock3 size={12} />{formatRelative(document.updatedAt)}</span><div>{document.tags.slice(0, 2).map((tag) => <HeroChip size="sm" variant="soft" key={tag}>{tag}</HeroChip>)}</div></HeroCard.Footer>
        </HeroCard>)}
      </div>
      <QueryFeedback pending={pending} error={error} empty={!items.length} onRetry={props.onRetry} onClear={clearFrom(props)} />
    </div>
    <Pagination kit="heroui" page={page} pageCount={pageCount} onPage={onPage} total={total} />
  </section>
}

function DocumentFilters(props: ViewProps & { appearance: UiKit }) {
  if (props.appearance === 'coss') return <CossDocumentFilters {...props} />
  if (props.appearance === 'align') return <AlignDocumentFilters {...props} />
  if (props.appearance === 'daisy') return <DaisyDocumentFilters {...props} />
  return <HeroDocumentFilters {...props} />
}

function CossDocumentFilters(props: ViewProps & { appearance: UiKit }) {
  return <div className="doc-filter-bar doc-filter-bar-coss" data-filter-api="coss-native">
    <label className="doc-search-field doc-search-coss"><Search size={15} /><CossInput aria-label="搜索文章" placeholder="搜索标题或标签…" value={props.search} onChange={(event) => props.onSearch(event.target.value)} />{props.search && <button aria-label="清除搜索" onClick={() => props.onSearch('')}><X size={14} /></button>}</label>
    <NativeDocumentSelect className="coss-filter-select" aria-label="状态筛选" value={props.status} onChange={(value) => props.onStatus(value as DocumentStatus | 'all')} options={[{ value: 'all', label: '全部状态' }, ...Object.entries(statusLabels).map(([value, label]) => ({ value, label }))]} />
    <NativeDocumentSelect className="coss-filter-select" aria-label="项目筛选" value={props.projectId} onChange={props.onProject} options={[{ value: 'all', label: '全部项目' }, ...props.projects.map((project) => ({ value: project.id, label: project.name }))]} />
    <NativeDocumentSelect className="coss-filter-select" aria-label="排序方式" value={props.sort} onChange={(value) => props.onSort(value as SortKey)} options={[{ value: 'updatedAt', label: '最近更新' }, { value: 'title', label: '标题顺序' }, { value: 'wordCount', label: '字数' }]} />
    <SortDirectionButton direction={props.direction} onClick={props.onDirection} />
  </div>
}

function AlignDocumentFilters(props: ViewProps & { appearance: UiKit }) {
  return <div className="doc-filter-bar doc-filter-bar-align" data-filter-api="align-review-controls">
    <div className="doc-search-field doc-search-align"><AlignInput aria-label="搜索文章" placeholder="搜索标题或标签" value={props.search} onChange={(event) => props.onSearch(event.target.value)} /><Search size={16} aria-hidden="true" />{props.search && <button aria-label="清除搜索" onClick={() => props.onSearch('')}><X size={14} aria-hidden="true" /></button>}</div>
    <NativeDocumentSelect className="align-filter-select" aria-label="状态筛选" value={props.status} onChange={(value) => props.onStatus(value as DocumentStatus | 'all')} options={[{ value: 'all', label: '全部状态' }, ...Object.entries(statusLabels).map(([value, label]) => ({ value, label }))]} />
    <NativeDocumentSelect className="align-filter-select" aria-label="项目筛选" value={props.projectId} onChange={props.onProject} options={[{ value: 'all', label: '全部项目' }, ...props.projects.map((project) => ({ value: project.id, label: project.name }))]} />
    <NativeDocumentSelect className="align-filter-select" aria-label="排序方式" value={props.sort} onChange={(value) => props.onSort(value as SortKey)} options={[{ value: 'updatedAt', label: '最近更新' }, { value: 'title', label: '标题顺序' }, { value: 'wordCount', label: '字数' }]} />
    <SortDirectionButton direction={props.direction} onClick={props.onDirection} />
  </div>
}

function DaisyDocumentFilters(props: ViewProps & { appearance: UiKit }) {
  return <div className="doc-filter-bar doc-filter-bar-daisy" data-filter-api="daisy-semantics">
    <label className="doc-search-field doc-search-daisy"><Search size={15} /><input className="input input-bordered input-sm" aria-label="搜索文章" placeholder="搜索标题或标签…" value={props.search} onChange={(event) => props.onSearch(event.target.value)} />{props.search && <button aria-label="清除搜索" onClick={() => props.onSearch('')}><X size={14} /></button>}</label>
    <NativeDocumentSelect className="select select-bordered select-sm daisy-filter-select" aria-label="项目筛选" value={props.projectId} onChange={props.onProject} options={[{ value: 'all', label: '全部项目' }, ...props.projects.map((project) => ({ value: project.id, label: project.name }))]} />
    <NativeDocumentSelect className="select select-bordered select-sm daisy-filter-select" aria-label="排序方式" value={props.sort} onChange={(value) => props.onSort(value as SortKey)} options={[{ value: 'updatedAt', label: '最近更新' }, { value: 'title', label: '标题顺序' }, { value: 'wordCount', label: '字数' }]} />
    <SortDirectionButton direction={props.direction} onClick={props.onDirection} />
  </div>
}

function HeroDocumentFilters(props: ViewProps & { appearance: UiKit }) {
  return <div className="doc-hero-toolbar doc-filter-bar-heroui" data-filter-api="heroui-composite">
    <label className="doc-hero-search"><Search size={16} aria-hidden="true" /><HeroInput className="w-full min-w-0" aria-label="搜索文章" placeholder="搜索标题或标签" value={props.search} onChange={(event) => props.onSearch(event.target.value)} /></label>
    <label className="doc-hero-filter"><span>状态</span><HeroSelect aria-label="状态筛选" value={props.status} onChange={(value) => props.onStatus(value as DocumentStatus | 'all')} options={[{ value: 'all', label: '全部状态' }, ...Object.entries(statusLabels).map(([value, label]) => ({ value, label }))]} /></label>
    <label className="doc-hero-filter"><span>项目</span><HeroSelect aria-label="项目筛选" value={props.projectId} onChange={props.onProject} options={[{ value: 'all', label: '全部项目' }, ...props.projects.map((project) => ({ value: project.id, label: project.name }))]} /></label>
    <HeroSelect aria-label="排序方式" value={props.sort} onChange={(value) => props.onSort(value as SortKey)} options={[{ value: 'updatedAt', label: '最近更新' }, { value: 'title', label: '标题' }, { value: 'wordCount', label: '字数' }]} />
    <button className="doc-hero-sort" aria-label="切换排序方向" onClick={props.onDirection}>{props.direction === 'desc' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}</button>
  </div>
}

function NativeDocumentSelect({ className, value, onChange, options, ...props }: { className?: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange' | 'children'>) {
  return <select {...props} className={className} value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
}

function SortDirectionButton({ direction, onClick }: { direction: 'asc' | 'desc'; onClick: () => void }) {
  return <button className="doc-sort-direction" aria-label="切换排序方向" title={direction === 'desc' ? '从新到旧' : '从旧到新'} onClick={onClick}>{direction === 'desc' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}</button>
}

function HeroSelect({ value, onChange, options, ...props }: { value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> } & Omit<React.ComponentProps<typeof Select>, 'selectedKey' | 'onSelectionChange' | 'onChange' | 'children' | 'items'>) {
  return <Select {...props} className="doc-hero-select" variant="secondary" selectedKey={value} onSelectionChange={(key) => { if (key !== null) onChange(String(key)) }}>
    <Select.Trigger><Select.Value /><Select.Indicator><ChevronDown size={14} /></Select.Indicator></Select.Trigger>
    <Select.Popover><ListBox>{options.map((option) => <ListBox.Item key={option.value} id={option.value} textValue={option.label}>{option.label}<ListBox.ItemIndicator><Check size={14} /></ListBox.ItemIndicator></ListBox.Item>)}</ListBox></Select.Popover>
  </Select>
}

function DocumentTitleButton({ document, kit, onClick }: { document: PassageDocument; kit: UiKit; onClick: () => void }) {
  const tags = document.tags.slice(0, 3).join(' · ') || '未添加标签'
  return <button type="button" className={`doc-title-button doc-title-${kit}`} aria-label={`打开 ${document.title} ${tags} 详情`} onClick={onClick}>
    <span className="doc-title-leading"><FileText size={15} /></span><span><strong>{document.favorite && <Star size={12} fill="currentColor" />} {document.title}</strong><small>{tags}</small></span>
  </button>
}

function StatusBadge({ kit, status }: { kit: UiKit; status: DocumentStatus }) {
  if (kit === 'heroui') return <HeroChip size="sm" variant="soft" color={statusTone[status] === 'green' ? 'success' : statusTone[status] === 'blue' ? 'accent' : statusTone[status] === 'amber' ? 'warning' : 'default'}>{statusLabels[status]}</HeroChip>
  if (kit === 'daisy') return <span className={`badge badge-sm ${statusTone[status] === 'green' ? 'badge-success' : statusTone[status] === 'blue' ? 'badge-info' : statusTone[status] === 'amber' ? 'badge-warning' : ''}`}>{statusLabels[status]}</span>
  return <UiBadge kit={kit} tone={statusTone[status]}>{statusLabels[status]}</UiBadge>
}

function QueryFeedback({ pending, error, empty, announceEmpty = true, onRetry, onClear }: { pending: boolean; error: string; empty: boolean; announceEmpty?: boolean; onRetry: () => void; onClear: () => void }) {
  if (pending) return <div className="doc-feedback" role="status" aria-live="polite"><span className="loading loading-spinner loading-sm" />正在读取文档…</div>
  if (error) return <div className="doc-feedback is-error" role="alert"><strong>文档暂时无法载入</strong><span>{error}</span><button onClick={onRetry}>重试</button></div>
  if (empty) return <div className="doc-feedback is-empty" role={announceEmpty ? 'status' : undefined} aria-live={announceEmpty ? 'polite' : undefined}><Files size={22} /><strong>没有符合条件的文章</strong><span>试试其他关键词或清除筛选条件。</span><button onClick={onClear}>清除筛选</button></div>
  return null
}

function Pagination({ kit, page, pageCount, total, onPage }: { kit: UiKit; page: number; pageCount: number; total: number; onPage: (page: number) => void }) {
  return <footer className={`doc-pagination doc-pagination-${kit}`}>
    <span>显示 {total === 0 ? 0 : Math.min((page - 1) * 8 + 1, total)}–{Math.min(page * 8, total)} 条，共 {total} 条</span>
    <div><button disabled={page <= 1} aria-label="上一页" onClick={() => onPage(Math.max(1, page - 1))}><ChevronLeft size={15} /></button><span>第 {page} 页 <i>/</i> {pageCount}</span><button disabled={page >= pageCount} aria-label="下一页" onClick={() => onPage(Math.min(pageCount, page + 1))}><ChevronRight size={15} /></button></div>
  </footer>
}

function DocumentDetails({ kit, document, projects, actionStatus, actionMessage, onClose, onOpen, onRemove, onFavorite }: { kit: UiKit; document: PassageDocument; projects: Project[]; actionStatus: 'idle' | 'pending' | 'completed' | 'failed'; actionMessage: string; onClose: () => void; onOpen: () => void; onRemove: () => void; onFavorite: () => void }) {
  const actionProps = { actionStatus, actionMessage, onOpen, onFavorite, onRemove }
  const content = kit === 'coss'
    ? <CossDocumentDetail document={document} projects={projects} {...actionProps} />
    : kit === 'align'
      ? <AlignDocumentDetail document={document} projects={projects} {...actionProps} />
      : kit === 'daisy'
        ? <DaisyDocumentDetail key={document.id} document={document} projects={projects} {...actionProps} />
        : <HeroDocumentDetail document={document} projects={projects} {...actionProps} />
  return <WorkspaceOverlay kit={kit} kind="detail" title={document.title} label={document.title} onClose={onClose}>{content}</WorkspaceOverlay>
}

type DocumentDetailProps = { document: PassageDocument; projects: Project[]; actionStatus: 'idle' | 'pending' | 'completed' | 'failed'; actionMessage: string; onOpen: () => void; onFavorite: () => void; onRemove: () => void }

function DocumentActionFeedback({ status, message }: { status: DocumentDetailProps['actionStatus']; message: string }) {
  if (status === 'idle' || !message) return null
  return <p className="doc-action-feedback" role={status === 'failed' ? 'alert' : 'status'} aria-live="polite" data-action-status={status}>{message}</p>
}

function CossDocumentDetail({ document, projects, actionStatus, actionMessage, onOpen, onFavorite, onRemove }: DocumentDetailProps) {
  const busy = actionStatus === 'pending'
  return <div className="doc-detail doc-detail-coss" data-detail-api="coss-record">
    <header className="coss-doc-detail-record"><div><small>所属项目</small><strong>{projectName(document, projects)}</strong></div><span className={`coss-status coss-status-${document.status}`}>{statusLabels[document.status]}</span></header>
    <p className="doc-detail-summary">{document.summary || '暂无摘要。打开编辑器继续撰写，或通过创作助手完善文章结构与表达。'}</p>
    <dl className="doc-detail-ledger"><div><dt>字数</dt><dd>{document.wordCount.toLocaleString('zh-CN')}</dd></div><div><dt>版本</dt><dd>v{document.version}</dd></div><div><dt>标签</dt><dd>{document.tags.length}</dd></div></dl>
    <DetailDates document={document} />
    <DetailTags kit="coss" document={document} />
    <DocumentActionFeedback status={actionStatus} message={actionMessage} />
    <div className="doc-detail-actions doc-detail-actions-coss"><CossButton disabled={busy} onClick={onOpen}><ArrowUpRight size={15} />打开编辑器</CossButton><CossButton disabled={busy} variant="outline" aria-pressed={document.favorite} onClick={onFavorite}>{document.favorite ? <Check size={15} /> : <Star size={15} />}{busy ? '正在更新…' : document.favorite ? '已收藏' : '收藏文档'}</CossButton><CossButton disabled={busy} variant="destructive" onClick={onRemove}>{busy ? '正在处理…' : '删除文档'}</CossButton></div>
  </div>
}

function AlignDocumentDetail({ document, projects, actionStatus, actionMessage, onOpen, onFavorite, onRemove }: DocumentDetailProps) {
  const busy = actionStatus === 'pending'
  return <section className="doc-review-detail" data-detail-api="align-review-inspector">
    <div className="doc-review-detail-heading"><p>{projectName(document, projects)}</p><StatusBadge kit="align" status={document.status} /></div>
    <AlignDraftExcerpt className="doc-review-summary" document={document} fullSummary />
    <dl className="doc-review-facts"><div><dt>字数</dt><dd>{document.wordCount.toLocaleString('zh-CN')}</dd></div><div><dt>版本</dt><dd>v{document.version}</dd></div><div><dt>标签</dt><dd>{document.tags.length}</dd></div></dl>
    <DetailDates document={document} />
    <DetailTags kit="align" document={document} />
    <DocumentActionFeedback status={actionStatus} message={actionMessage} />
    <div className="doc-review-actions"><AlignButtonRoot disabled={busy} variant="primary" mode="filled" size="small" onClick={onOpen}><ArrowUpRight size={15} aria-hidden="true" />打开编辑器</AlignButtonRoot><AlignButtonRoot disabled={busy} variant="neutral" mode="stroke" size="small" aria-pressed={document.favorite} onClick={onFavorite}>{document.favorite ? <Check size={15} /> : <Star size={15} />}{busy ? '正在更新…' : document.favorite ? '已收藏' : '收藏文档'}</AlignButtonRoot><AlignButtonRoot disabled={busy} variant="error" mode="ghost" size="small" onClick={onRemove}>{busy ? '正在处理…' : '删除文档'}</AlignButtonRoot></div>
  </section>
}

const daisyDetailTabs = [
  { key: 'content', label: '内容' },
  { key: 'metadata', label: '元数据' },
] as const

function DaisyDocumentDetail({ document, projects, actionStatus, actionMessage, onOpen, onFavorite, onRemove }: DocumentDetailProps) {
  const id = useId()
  const [activeTab, setActiveTab] = useState<(typeof daisyDetailTabs)[number]['key']>('content')
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([])
  const summary = document.summary?.trim()
  const body = summary ? '' : collectText(document.content).replace(/\s+/g, ' ').trim()
  const characters = Array.from(body)
  const excerpt = characters.length > 140 ? `${characters.slice(0, 140).join('').trimEnd()}…` : body
  const busy = actionStatus === 'pending'

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const lastIndex = daisyDetailTabs.length - 1
    let nextIndex: number
    switch (event.key) {
      case 'ArrowLeft':
        nextIndex = index === 0 ? lastIndex : index - 1
        break
      case 'ArrowRight':
        nextIndex = index === lastIndex ? 0 : index + 1
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = lastIndex
        break
      default:
        return
    }
    event.preventDefault()
    setActiveTab(daisyDetailTabs[nextIndex].key)
    tabButtons.current[nextIndex]?.focus()
  }

  return <div className="doc-detail-daisy-stack" data-detail-api="daisy-modal">
    <div className="tabs tabs-box doc-detail-tabs" role="tablist" aria-label="文档详情">
      {daisyDetailTabs.map(({ key, label }, index) => (
        <button
          key={key}
          type="button"
          className={activeTab === key ? 'tab tab-active' : 'tab'}
          id={`${id}-${key}-tab`}
          role="tab"
          aria-selected={activeTab === key}
          aria-controls={`${id}-${key}-panel`}
          tabIndex={activeTab === key ? 0 : -1}
          ref={(element) => { tabButtons.current[index] = element }}
          onKeyDown={(event) => handleTabKeyDown(event, index)}
          onClick={() => setActiveTab(key)}
        >{label}</button>
      ))}
    </div>
    <section className="doc-detail-daisy-panel" id={`${id}-content-panel`} role="tabpanel" aria-labelledby={`${id}-content-tab`} hidden={activeTab !== 'content'} tabIndex={0}>
      {(summary || excerpt) && <h3>{summary ? '摘要' : '正文节选'}</h3>}
      <p className="doc-detail-summary">{summary || excerpt || '暂无正文'}</p>
    </section>
    <section className="doc-detail-daisy-panel" id={`${id}-metadata-panel`} role="tabpanel" aria-labelledby={`${id}-metadata-tab`} hidden={activeTab !== 'metadata'} tabIndex={0}>
      <dl className="doc-detail-daisy-meta">
        <div><dt>所属项目</dt><dd>{projectName(document, projects)}</dd></div>
        <div><dt>状态</dt><dd><StatusBadge kit="daisy" status={document.status} /></dd></div>
        <div><dt>字数</dt><dd>{document.wordCount.toLocaleString('zh-CN')}</dd></div>
        <div><dt>版本</dt><dd>v{document.version}</dd></div>
        <div><dt>标签</dt><dd>{document.tags.length ? <DetailTags kit="daisy" document={document} /> : '暂无标签'}</dd></div>
      </dl>
      <DetailDates document={document} />
    </section>
    <DocumentActionFeedback status={actionStatus} message={actionMessage} />
    <div className="doc-detail-actions-daisy">
      <div className="join">
        <button type="button" disabled={busy} className="btn btn-primary join-item" onClick={onOpen}><ArrowUpRight size={15} aria-hidden="true" />打开编辑器</button>
        <button type="button" disabled={busy} className="btn btn-soft join-item" aria-pressed={document.favorite} onClick={onFavorite}>{document.favorite ? <Check size={15} aria-hidden="true" /> : <Star size={15} aria-hidden="true" />}{busy ? '正在更新…' : document.favorite ? '已收藏' : '收藏文档'}</button>
      </div>
      <button type="button" disabled={busy} className="btn btn-ghost doc-detail-delete" onClick={onRemove}><Trash2 size={15} aria-hidden="true" />{busy ? '正在处理…' : '删除文档'}</button>
    </div>
  </div>
}

function HeroDocumentDetail({ document, projects, actionStatus, actionMessage, onOpen, onFavorite, onRemove }: DocumentDetailProps) {
  const busy = actionStatus === 'pending'
  return <HeroCard className="hero-document-detail" data-detail-api="heroui-card-detail">
    <HeroCard.Header><span className="doc-hero-card-file"><FileText size={18} /></span><div><HeroCard.Title>{document.title}</HeroCard.Title><HeroCard.Description>{projectName(document, projects)} · {formatRelative(document.updatedAt)}</HeroCard.Description></div><StatusBadge kit="heroui" status={document.status} /></HeroCard.Header>
    <HeroCard.Content><p className="doc-detail-summary">{document.summary || '暂无摘要。打开编辑器继续撰写，或通过创作助手完善文章结构与表达。'}</p><div className="hero-detail-facts"><span><strong>{document.wordCount.toLocaleString('zh-CN')}</strong> 字</span><span><strong>v{document.version}</strong> 版本</span><span><strong>{document.tags.length}</strong> 个标签</span></div><DetailDates document={document} /><DetailTags kit="heroui" document={document} /></HeroCard.Content>
    <HeroCard.Footer><DocumentActionFeedback status={actionStatus} message={actionMessage} /><HeroButton isDisabled={busy} variant="primary" onPress={onOpen}><ArrowUpRight size={15} />打开编辑器</HeroButton><HeroButton isDisabled={busy} variant="secondary" aria-pressed={document.favorite} onPress={onFavorite}>{document.favorite ? <Check size={15} /> : <Star size={15} />}{busy ? '正在更新…' : document.favorite ? '已收藏' : '收藏文档'}</HeroButton><HeroButton isDisabled={busy} variant="danger" onPress={onRemove}>{busy ? '正在处理…' : '删除文档'}</HeroButton></HeroCard.Footer>
  </HeroCard>
}

function DetailDates({ document }: { document: PassageDocument }) {
  return <dl className="doc-detail-dates"><div><dt>创建时间</dt><dd>{formatDate(document.createdAt, { year: 'numeric', month: 'long', day: 'numeric' })}</dd></div><div><dt>最近更新</dt><dd>{formatDate(document.updatedAt, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</dd></div></dl>
}

function DetailTags({ kit, document }: { kit: UiKit; document: PassageDocument }) {
  return document.tags.length > 0 ? <div className="doc-detail-tags">{document.tags.map((tag) => <UiBadge kit={kit} key={tag}><Tag size={11} />{tag}</UiBadge>)}</div> : null
}

function projectName(document: PassageDocument, projects: Project[]) {
  return projects.find((project) => project.id === document.projectId)?.name ?? '未分类'
}

function clearFrom(props: ViewProps) {
  return () => { props.onSearch(''); props.onStatus('all'); props.onProject('all'); props.onPage(1) }
}
