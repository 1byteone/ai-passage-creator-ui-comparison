import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Files, LayoutDashboard, Search, X } from 'lucide-react'
import { documentStatusLabels } from '../lib/document-status'
import { workspaceService } from '../lib/services'
import type { DocumentStatus, PassageDocument, Project, UiKit } from '../lib/types'
import { ComparisonDocuments } from './ComparisonDocuments'
import { UiButton, UiInput, UiSelect } from './primitives'

const kitShowcases: Array<{ id: UiKit; name: string; documents: string; form: string }> = [
  { id: 'coss', name: 'Coss UI', documents: '按列浏览标题与状态', form: 'Coss UI Button 和 Input' },
  { id: 'align', name: 'Align UI', documents: '沿审阅队列逐篇查看', form: 'Align UI Button 和 Input' },
  { id: 'daisy', name: 'daisyUI', documents: '沿列表查看项目与状态', form: 'daisyUI Button、Input 和 Select' },
  { id: 'heroui', name: 'HeroUI', documents: '按文章卡片浏览', form: 'HeroUI Button 和 Input' },
]

interface ComparisonPageProps {
  kit: UiKit
  theme: 'light' | 'dark'
  documents: PassageDocument[]
  projects: Project[]
  onSelect: (kit: UiKit) => void
  onEnter: (kit: UiKit) => void
  onBack: () => void
  onStart: () => void
  onOpenDocument: (document: PassageDocument) => void
  onCreateDocument: (kit: UiKit) => void
}

export function ComparisonPage({ kit, theme, documents, projects, onSelect, onEnter, onBack, onStart, onOpenDocument, onCreateDocument }: ComparisonPageProps) {
  const [scene, setScene] = useState<'documents' | 'form'>('documents')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>('all')
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ items: PassageDocument[]; total: number } | null>(null)
  const [queryError, setQueryError] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (scene !== 'documents') return
    let current = true
    setResult(null)
    setQueryError('')
    workspaceService.queryDocuments({ search: query, status: statusFilter, pageSize: 3, sort: 'updatedAt', direction: 'desc' })
      .then((response) => { if (current) setResult(response) })
      .catch((error: unknown) => { if (current) setQueryError(error instanceof Error ? error.message : '文档查询失败。') })
    return () => { current = false }
  }, [scene, query, statusFilter, documents, attempt])

  const loading = scene === 'documents' && !result && !queryError
  const previewCount = result?.items.length ?? 0

  return <div className="page-stack comparison-page">
    <header className="comparison-heading">
      <h1>同一批文档，四种界面</h1>
      <UiButton kit={kit} variant="ghost" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />返回工作区
      </UiButton>
    </header>
    <div className="comparison-toolbar">
      <div className="comparison-scenes" role="group" aria-label="对照场景">
        <button type="button" aria-pressed={scene === 'documents'} onClick={() => setScene('documents')}><Files size={15} aria-hidden="true" />文档列表</button>
        <button type="button" aria-pressed={scene === 'form'} onClick={() => setScene('form')}><LayoutDashboard size={15} aria-hidden="true" />创作表单</button>
      </div>
      {scene === 'documents' && <div className="comparison-filters" role="group" aria-label="四套方案共用的文档筛选">
        <div className="comparison-search">
          <Search size={15} aria-hidden="true" />
          <input ref={searchInput} aria-label="搜索四套方案的文档" placeholder="搜索标题或标签" value={query} onChange={(event) => setQuery(event.target.value)} />
          {query && <button type="button" aria-label="清空搜索" onClick={() => { setQuery(''); searchInput.current?.focus() }}><X size={14} aria-hidden="true" /></button>}
        </div>
        <UiSelect kit={kit} aria-label="按文档状态筛选" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as DocumentStatus | 'all')}>
          <option value="all">全部状态</option>
          {Object.entries(documentStatusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </UiSelect>
      </div>}
    </div>
    {scene === 'documents' && queryError && <div className="comparison-query-feedback">
      <span role="alert">{queryError}</span>
      <UiButton kit={kit} size="sm" onClick={() => { setAttempt((value) => value + 1); searchInput.current?.focus() }}>重试查询</UiButton>
    </div>}
    {scene === 'documents' && <p className="comparison-summary" role="status">
      {loading && '正在查询四套方案的共享文档…'}
      {result && (result.total > previewCount ? `各方案显示最近 ${previewCount} 篇，共 ${result.total} 篇匹配` : `${result.total} 篇匹配 · 四套方案同步显示`)}
    </p>}
    <div className="comparison-cards" role="group" aria-label="四种 UI 组件方案" aria-busy={loading}>
      {kitShowcases.map((item) => <section className={`comparison-card kit-${item.id}`} data-theme={theme} key={item.id} data-testid={`kit-preview-${item.id}`} aria-labelledby={`comparison-title-${item.id}`}>
        <header className="comparison-kit-heading">
          <div className="kit-showcase-title">
            <h2 id={`comparison-title-${item.id}`}>{item.name}</h2>
            {kit === item.id && <span className="comparison-current-tag"><Check size={12} aria-hidden="true" />当前方案</span>}
          </div>
          <p>{item[scene]}</p>
        </header>
        {scene === 'documents' ? <ComparisonDocuments kit={item.id} name={item.name} documents={result?.items ?? []} projects={projects} queryState={queryError ? 'error' : result ? 'success' : 'loading'}
          onOpen={(document) => { onSelect(item.id); onOpenDocument(document) }}
          onCreate={() => onCreateDocument(item.id)} />
          : <KitFormPreview kit={item.id} name={item.name} onStart={() => { onSelect(item.id); onStart() }} />}
        {scene === 'documents' && <footer className="comparison-kit-actions">
          <UiButton kit={item.id} variant="ghost" size="sm" aria-label={`进入文档页 · ${item.name}`} onClick={() => onEnter(item.id)}>进入文档页<ChevronRight size={14} aria-hidden="true" /></UiButton>
        </footer>}
      </section>)}
    </div>
  </div>
}

function KitFormPreview({ kit, name, onStart }: { kit: UiKit; name: string; onStart: () => void }) {
  const [workflowName, setWorkflowName] = useState('春季品牌内容计划')
  const [format, setFormat] = useState('深度文章')
  const [includeKnowledge, setIncludeKnowledge] = useState(true)
  const [feedback, setFeedback] = useState('')
  const nameError = feedback.startsWith('请先')
  const feedbackId = `comparison-form-feedback-${kit}`

  const validate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!workflowName.trim()) {
      setFeedback('请先填写工作流名称。')
      event.currentTarget.querySelector<HTMLInputElement>('[name="workflowName"]')?.focus()
      return
    }
    setFeedback(`校验通过：${format} · ${includeKnowledge ? '已勾选知识库' : '未勾选知识库'}`)
  }

  return <div className="kit-specimen">
    <form className="specimen-form" onSubmit={validate}>
      <label className="component-field">
        工作流名称
        <UiInput kit={kit} name="workflowName" aria-label={`${name} 工作流名称`} aria-required="true" aria-invalid={nameError || undefined} aria-describedby={nameError ? feedbackId : undefined} value={workflowName} onChange={(event) => { setWorkflowName(event.target.value); setFeedback('') }} />
      </label>
      <label className="component-field">
        文章类型
        <UiSelect kit={kit} aria-label={`${name} 文章类型`} value={format} onChange={(event) => { setFormat(event.target.value); setFeedback('') }}>
          <option>深度文章</option><option>产品介绍</option><option>营销文案</option>
        </UiSelect>
      </label>
      <label className="specimen-check">
        <input type="checkbox" checked={includeKnowledge} onChange={(event) => { setIncludeKnowledge(event.target.checked); setFeedback('') }} />
        <span>关联品牌知识库</span>
      </label>
      <UiButton kit={kit} type="submit" variant="primary" className="specimen-submit">验证表单</UiButton>
      <p id={feedbackId} className={`specimen-feedback ${nameError ? 'has-error' : ''}`} role="status">{feedback}</p>
    </form>
    <UiButton kit={kit} variant="ghost" className="specimen-start" onClick={onStart}>进入真实创作向导<ChevronRight size={14} aria-hidden="true" /></UiButton>
  </div>
}
