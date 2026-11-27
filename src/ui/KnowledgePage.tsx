import { useMemo, useRef, useState } from 'react'
import { BookOpen, FilePlus2, FileText, Search, Trash2, UploadCloud } from 'lucide-react'
import { workspaceService } from '../lib/services'
import { useWorkspaceStore } from '../store/workspace'
import type { KnowledgeBase, Project, UiKit } from '../lib/types'
import { UiBadge, UiButton, UiCard, UiInput, UiSelect, UiTextarea } from './primitives'
import { PageHeading } from './HomeProjects'
import { AlignButtonRoot } from '../components/ui/align-button'
import { AlignInput } from '../components/ui/align-input'
import { DialogShell } from './Dialogs'

function chunkText(text: string) {
  const sentences = text.split(/(?<=[。！？.!?])\s*/u).map((part) => part.trim()).filter(Boolean)
  const chunks: string[] = []
  for (let index = 0; index < sentences.length; index += 3) chunks.push(sentences.slice(index, index + 3).join(' '))
  return chunks.length ? chunks : [text.slice(0, 360)]
}

export function KnowledgePage({ kit, projects, onToast, onRefresh }: { kit: UiKit; projects: Project[]; onToast: (text: string, tone?: 'success' | 'error') => void; onRefresh: () => Promise<void> }) {
  const bases = useWorkspaceStore((state) => state.knowledgeBases)
  const [reference] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const chunk = params.get('chunk')
    return { baseId: params.get('kb'), sourceId: params.get('source'), index: chunk === null ? null : Number(chunk) }
  })
  const [selectedId, setSelectedId] = useState(reference.baseId ?? bases[0]?.id ?? '')
  const [selectedSourceId, setSelectedSourceId] = useState(reference.sourceId ?? '')
  const [fileStatus, setFileStatus] = useState<'idle' | 'reading' | 'failed' | 'completed'>('idle')
  const [fileError, setFileError] = useState('')
  const [confirm, setConfirm] = useState<{ baseId: string; sourceId?: string; name: string } | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [mutating, setMutating] = useState(false)
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newProject, setNewProject] = useState('')
  const [editSource, setEditSource] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const selected = bases.find((base) => base.id === selectedId) ?? bases[0] ?? null
  const results = useMemo(() => selected?.sources.flatMap((source) => source.chunks.map((chunk, index) => ({ source, chunk, index }))).filter((item) => !search.trim() || `${item.source.name} ${item.chunk}`.toLowerCase().includes(search.trim().toLowerCase())) ?? [], [selected, search])

  const selectedSource = selected?.sources.find((source) => source.id === selectedSourceId)
  const visibleSources = selected?.sources.filter((source) => !search.trim() || results.some((item) => item.source.id === source.id)) ?? []
  const focusedSource = search.trim() && !visibleSources.includes(selectedSource!) ? visibleSources[0] : selectedSource ?? visibleSources[0]
  const viewingReference = reference.sourceId !== null && reference.baseId === selectedId
  const citedSource = viewingReference && selected?.id === selectedId
    ? selected.sources.find((source) => source.id === reference.sourceId)
    : undefined
  const citedChunk = reference.index === null ? undefined : citedSource?.chunks[reference.index]
  const referenceMissing = viewingReference && (!citedSource || (reference.index !== null && citedChunk === undefined))
    ? <p className="knowledge-reference-notice" role="status">原资料已不可用。稿件仍保留生成时引用的文字。</p>
    : null
  const mutate = async (operation: () => Promise<void>) => {
    if (mutating) return
    setMutating(true)
    try { await operation() }
    catch (error) { onToast(error instanceof Error ? error.message : '操作失败，请重试。', 'error') }
    finally { setMutating(false) }
  }
  const createBase = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!newName.trim()) { onToast('请输入知识库名称。', 'error'); return }
    const base: KnowledgeBase = { id: crypto.randomUUID(), name: newName.trim(), description: newDescription.trim(), projectId: newProject || null, createdAt: new Date().toISOString(), sources: [] }
    await mutate(async () => { await workspaceService.saveKnowledgeBase(base); await onRefresh(); setSelectedId(base.id); setSelectedSourceId(''); setCreateOpen(false); setNewName(''); setNewDescription(''); onToast('知识库已创建。') })
  }
  const importFile = async (file: File) => {
    if (!selected) { onToast('请先创建或选择一个知识库。', 'error'); return }
    if (fileStatus === 'reading' || mutating) return
    setPendingFile(null)
    setFileStatus('reading')
    setFileError('')
    try {
      const extension = file.name.split('.').pop()?.toLowerCase()
      if (!['pdf', 'md', 'markdown', 'txt'].includes(extension ?? '')) throw new Error('目前仅支持 PDF、Markdown 和 TXT 文件。')
      if (!file.size) throw new Error('文件内容为空。')
      if (file.size > 5 * 1024 * 1024) throw new Error('文件不能超过 5 MB。')
      setPendingFile(file)
      const type = extension === 'pdf' ? 'pdf' : extension === 'txt' ? 'text' : 'markdown'
      const content = type === 'pdf' ? '尚未提取 PDF 正文。请编辑资料并录入可核实的摘要。' : await file.text()
      if (!content.trim()) { setPendingFile(null); throw new Error('文件内容为空。') }
      const source: KnowledgeBase['sources'][number] = { id: crypto.randomUUID(), name: file.name, type, content, ...(type === 'pdf' ? { extraction: 'simulated' } : {}), chunks: type === 'pdf' ? [] : chunkText(content), createdAt: new Date().toISOString() }
      await workspaceService.saveKnowledgeBase({ ...selected, sources: [...selected.sources, source] })
      await onRefresh()
      setSelectedSourceId(source.id)
      setSearch('')
      setPendingFile(null)
      setFileStatus('completed')
      onToast(type === 'pdf' ? 'PDF 已登记。录入摘要后才能引用。' : `已导入 ${source.chunks.length} 个资料片段。`)
    } catch (error) {
      const message = error instanceof Error ? error.message : '导入文件失败。'
      setFileError(message)
      setFileStatus('failed')
    }
  }
  const remove = async (target: { baseId: string; sourceId?: string; name: string }) => {
    const base = bases.find((item) => item.id === target.baseId)
    if (!base) return
    await mutate(async () => {
      if (target.sourceId) await workspaceService.saveKnowledgeBase({ ...base, sources: base.sources.filter((source) => source.id !== target.sourceId) })
      else await workspaceService.deleteKnowledgeBase(target.baseId)
      await onRefresh()
      setConfirm(null)
      onToast(target.sourceId ? '资料来源已删除。' : '知识库和所属资料已删除。')
    })
  }
  const deleteSource = (sourceId: string) => {
    const source = selected?.sources.find((item) => item.id === sourceId)
    if (!selected || !source) return
    const target = { baseId: selected.id, sourceId, name: source.name }
    if (kit === 'align') setConfirm(target)
    else if (window.confirm('确定从知识库移除此资料来源？')) void remove(target)
  }
  const updateSourceText = async (sourceId: string, content: string) => {
    if (!selected || !content.trim()) { onToast('来源内容不能为空。', 'error'); return }
    const sources = selected.sources.map((source) => source.id === sourceId ? { ...source, content, extraction: 'manual' as const, chunks: chunkText(content) } : source)
    await mutate(async () => {
      await workspaceService.saveKnowledgeBase({ ...selected, sources })
      await onRefresh()
      setEditSource(null)
      onToast('资料已更新并重新分块。')
    })
  }
  const deleteBase = () => {
    if (!selected) return
    const target = { baseId: selected.id, name: selected.name }
    if (kit === 'align') setConfirm(target)
    else if (window.confirm(`确定删除知识库「${selected.name}」及 ${selected.sources.length} 个来源？`)) void remove(target)
  }
  const changeProject = async (projectId: string) => {
    if (!selected) return
    await mutate(async () => {
      await workspaceService.saveKnowledgeBase({ ...selected, projectId: projectId || null })
      await onRefresh()
      onToast('知识库项目绑定已更新。')
    })
  }
  const disabled = mutating || fileStatus === 'reading'
  const upload = <input ref={fileInput} type="file" accept=".pdf,.md,.markdown,.txt" hidden onChange={(event) => {
    const file = event.target.files?.[0]
    if (file) void importFile(file)
    event.currentTarget.value = ''
  }} />
  const projectChoices = <><option value="">不绑定项目</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</>
  const overlays = <>
    {createOpen && <DialogShell kit={kit} title="新建知识库" description="绑定到项目后，该项目的创作向导可以选择其中的资料。" onClose={() => { if (!mutating) setCreateOpen(false) }}>
      <form onSubmit={createBase}><label className="form-label">知识库名称<UiInput kit={kit} required value={newName} onChange={(event) => setNewName(event.target.value)} /></label>
        <label className="form-label">描述<UiTextarea kit={kit} value={newDescription} onChange={(event) => setNewDescription(event.target.value)} /></label>
        <label className="form-label">绑定项目<UiSelect kit={kit} value={newProject} onChange={(event) => setNewProject(event.target.value)}>{projectChoices}</UiSelect></label>
        <div className="dialog-actions"><UiButton kit={kit} disabled={mutating} onClick={() => setCreateOpen(false)}>取消</UiButton><UiButton kit={kit} variant="primary" disabled={mutating} type="submit">创建知识库</UiButton></div>
      </form>
    </DialogShell>}
    {editSource && selected?.sources.find((item) => item.id === editSource) && <EditSourceDialog kit={kit} source={selected.sources.find((item) => item.id === editSource)!} busy={mutating} onClose={() => { if (!mutating) setEditSource(null) }} onSave={(content) => updateSourceText(editSource, content)} />}
    {confirm && <DialogShell kit={kit} title={confirm.sourceId ? '删除资料' : '删除知识库'} description={`将删除「${confirm.name}」。已生成文档保留引用文本，原资料将无法打开。`} onClose={() => { if (!mutating) setConfirm(null) }}>
      <div className="dialog-actions"><UiButton kit={kit} disabled={mutating} onClick={() => setConfirm(null)}>取消</UiButton><UiButton kit={kit} variant="danger" disabled={mutating} onClick={() => void remove(confirm)}>确认删除</UiButton></div>
    </DialogShell>}
  </>
  const uploadStatus = <>
    {fileStatus === 'reading' && <p role="status">正在导入资料…</p>}
    {fileStatus === 'failed' && <div className="align-materials-error"><p role="alert">{fileError}</p>{pendingFile && <UiButton kit={kit} size="sm" onClick={() => void importFile(pendingFile)}>重试导入</UiButton>}</div>}
  </>
  if (kit === 'align') return <div className="page-stack knowledge-page knowledge-page-align align-materials-page">
    <header className="align-materials-heading"><h1>知识库</h1><div className="align-materials-actions"><AlignButtonRoot type="button" variant="neutral" mode="stroke" onClick={() => setCreateOpen(true)} disabled={disabled}>新建知识库</AlignButtonRoot>
      <AlignButtonRoot type="button" variant="primary" mode="filled" onClick={() => fileInput.current?.click()} disabled={!selected || disabled}>导入资料</AlignButtonRoot></div>{upload}</header>
    <div className="align-knowledge-controls"><label className="form-label">当前知识库<select value={selected?.id ?? ''} disabled={disabled || !bases.length} onChange={(event) => { setSelectedId(event.target.value); setSelectedSourceId(''); setSearch(''); setFileStatus('idle') }}>
      {!bases.length && <option value="">没有知识库</option>}{bases.map((base) => <option value={base.id} key={base.id}>{base.name}</option>)}</select></label>
      {selected && <label className="form-label">绑定项目<select value={selected.projectId ?? ''} disabled={disabled} onChange={(event) => void changeProject(event.target.value)}>{projectChoices}</select></label>}
      {selected && <AlignButtonRoot type="button" variant="error" mode="ghost" size="small" disabled={disabled} onClick={deleteBase}>删除知识库</AlignButtonRoot>}
    </div>
    {uploadStatus}
    {referenceMissing}
    {selected ? <div className="align-materials-board"><section className="align-materials-list" aria-label="资料文件">
      <AlignInput aria-label="搜索知识片段" placeholder="在当前知识库搜索" value={search} onChange={(event) => setSearch(event.target.value)} />
      {visibleSources.length ? <ul>{visibleSources.map((source) => <li key={source.id} data-source-id={source.id}>
        <button className="align-materials-select" type="button" aria-pressed={focusedSource?.id === source.id} onClick={() => setSelectedSourceId(source.id)}><strong>{source.name}</strong><small>{source.type === 'pdf' && source.extraction !== 'manual' ? 'PDF · 待录入摘要' : `${source.type === 'pdf' ? 'PDF 摘要' : source.type === 'text' ? 'TXT' : 'Markdown'} · ${source.chunks.length} 个片段`}</small></button>
      </li>)}</ul> : <div className="align-materials-empty"><p>{search ? '没有匹配的资料或片段。' : '还没有资料。可导入 Markdown、TXT 或 PDF。'}</p>{search && <AlignButtonRoot type="button" variant="neutral" mode="stroke" size="small" onClick={() => setSearch('')}>清除搜索</AlignButtonRoot>}</div>}
    </section>
    {focusedSource && <section aria-label="资料详情" className="align-materials-preview" data-active-source={focusedSource.id}>
      <h2>{focusedSource.name}</h2>
      <div className="align-materials-actions"><AlignButtonRoot type="button" variant="neutral" mode="stroke" size="small" disabled={disabled} onClick={() => setEditSource(focusedSource.id)}>编辑资料</AlignButtonRoot>
        <AlignButtonRoot type="button" variant="error" mode="ghost" size="small" disabled={disabled} onClick={() => deleteSource(focusedSource.id)}>删除资料</AlignButtonRoot></div>
      <h3>检索片段</h3>
      {!focusedSource.chunks.length && <p>{focusedSource.content}</p>}
      <ol>{results.filter((item) => item.source.id === focusedSource.id).map((item) => <li key={item.index} data-cited={reference.sourceId === focusedSource.id && item.index === reference.index || undefined}><p>{item.chunk}</p></li>)}</ol>
    </section>}</div> : <p>创建一个知识库即可导入资料。</p>}
    {overlays}
  </div>

  return <div className={`page-stack knowledge-page knowledge-page-${kit}`}><PageHeading eyebrow="知识库" title="知识库" description="整理可追溯资料，让创作建议有来源可以核对。" actions={<UiButton kit={kit} variant="primary" onClick={() => setCreateOpen(true)}><FilePlus2 size={14} />新建知识库</UiButton>} />
    {referenceMissing}
    {citedSource && citedChunk !== undefined && reference.index !== null && <section aria-label="稿件引用的片段" className="knowledge-reference-notice" data-active-source={citedSource.id}>
      <h2>{citedSource.name} · 片段 {reference.index + 1}</h2>
      <p data-cited="true">{citedChunk}</p>
    </section>}
    <div className={`knowledge-layout knowledge-layout-${kit}`}><aside className="knowledge-sidebar"><div className="knowledge-sidebar-head"><span>{kit === 'daisy' ? '资料目录' : kit === 'heroui' ? '知识空间' : '我的知识库'}</span><span>{bases.length}</span></div>{bases.map((base, index) => <button key={base.id} className={`knowledge-base-item ${selected?.id === base.id ? 'active' : ''}`} onClick={() => { setSelectedId(base.id); setFileStatus('idle') }}><span className="knowledge-base-index">{kit === 'coss' ? String(index + 1).padStart(2, '0') : <BookOpen size={15} />}</span><span><strong>{base.name}</strong><small>{base.sources.length} 个来源</small></span></button>)}{!bases.length && <div className="mini-empty">还没有知识库</div>}</aside>
      <section className="knowledge-main">{selected ? <><div className="knowledge-main-head"><div><p className="section-kicker">知识库资料</p><h2>{selected.name}</h2><p>{selected.description || '尚未添加描述。'}</p></div><div className="knowledge-actions"><UiButton kit={kit} variant="neutral" size="sm" onClick={deleteBase}><Trash2 size={14} />删除知识库</UiButton><UiButton kit={kit} variant="primary" size="sm" onClick={() => fileInput.current?.click()}><UploadCloud size={14} />导入资料</UiButton>{upload}</div></div>
          {uploadStatus}<div className="knowledge-settings"><label>绑定项目<UiSelect kit={kit} value={selected.projectId ?? ''} onChange={(event) => void changeProject(event.target.value)}><option value="">不绑定项目</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</UiSelect></label><div><strong>{selected.sources.length} 个来源</strong><span>·</span><strong>{selected.sources.reduce((sum, source) => sum + source.chunks.length, 0)} 个片段</strong></div><div className="search-field"><Search size={14} /><input aria-label="搜索知识片段" placeholder="搜索资料与片段…" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
          <div className="source-list">{selected.sources.map((source) => <UiCard kit={kit} className="source-card" key={source.id}><div className="source-card-head"><div className="source-file-icon"><FileText size={16} /></div><div><strong>{source.name}</strong><small>{source.type.toUpperCase()} · {source.chunks.length} 个片段 · {new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date(source.createdAt))}</small></div><div className="source-card-actions"><UiBadge kit={kit} tone={source.type === 'pdf' ? 'amber' : 'green'}>{source.type === 'pdf' ? '演示解析' : '已解析'}</UiBadge><button title="编辑来源" aria-label={`编辑 ${source.name}`} onClick={() => setEditSource(source.id)}>编辑</button><button title="删除来源" aria-label={`删除 ${source.name}`} onClick={() => void deleteSource(source.id)}><Trash2 size={14} /></button></div></div><p className="source-preview">{source.content.slice(0, 220)}{source.content.length > 220 ? '…' : ''}</p></UiCard>)}{!selected.sources.length && <div className="empty-state"><BookOpen size={24} /><strong>这个知识库还没有资料</strong><p>导入 Markdown、TXT 或 PDF，并查看解析后的引用片段。</p><UiButton kit={kit} variant="neutral" onClick={() => fileInput.current?.click()}><UploadCloud size={14} />选择文件</UiButton></div>}</div>
          <div className="retrieval-results"><div className="section-head"><div><p className="section-kicker">检索预览</p><h3>知识片段</h3></div><UiBadge kit={kit}>{results.length} 条匹配</UiBadge></div>{results.slice(0, 10).map((item) => <div className="retrieval-result" key={`${item.source.id}-${item.index}`}><span className="citation-index">{String(item.index + 1).padStart(2, '0')}</span><div><p>{item.chunk}</p><small>来源：{item.source.name} · 片段 {item.index + 1}</small></div></div>)}{results.length === 0 && <p className="context-empty">没有符合搜索词的知识片段。</p>}</div>
        </> : <div className="empty-state knowledge-empty"><BookOpen size={26} /><strong>创建第一个知识库</strong><p>创建后可以导入资料、绑定项目并预览检索结果。</p><UiButton kit={kit} variant="primary" onClick={() => setCreateOpen(true)}>新建知识库</UiButton></div>}</section>
    </div>
    {overlays}
  </div>
}

function EditSourceDialog({ kit, source, busy, onClose, onSave }: { kit: UiKit; source: KnowledgeBase['sources'][number]; busy: boolean; onClose: () => void; onSave: (content: string) => Promise<void> }) {
  const [content, setContent] = useState(source.content)
  return <DialogShell kit={kit} title="编辑资料来源" description={`${source.name} · 保存后会重新分块。`} onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); void onSave(content) }}><label className="form-label">来源内容<UiTextarea kit={kit} rows={9} value={content} required onChange={(event) => setContent(event.target.value)} /></label><div className="dialog-actions"><UiButton kit={kit} variant="neutral" onClick={onClose}>取消</UiButton><UiButton kit={kit} variant="primary" type="submit" disabled={busy}>保存并重新分块</UiButton></div></form></DialogShell>
}
