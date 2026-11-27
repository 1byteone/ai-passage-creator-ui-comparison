import { useEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import type { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableHeader from '@tiptap/extension-table-header'
import TableCell from '@tiptap/extension-table-cell'
import { Accordion as HeroAccordion, Button as HeroButton, Card as HeroCard, Dropdown as HeroDropdown, Tabs as HeroTabs, Tooltip as HeroTooltip } from '@heroui/react'
import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowLeft, Bold, Check, ChevronDown, Code2, Columns3, Ellipsis, FileText, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, LoaderCircle, MessageSquareText, Minus, Plus, Quote, Redo2, RotateCcw, ScanText, Send, Sparkles, Strikethrough, Table2, Underline as UnderlineIcon, Undo2, X } from 'lucide-react'
import type { PassageDocument, Project, UiKit } from '../lib/types'
import { mockAi, collectText } from '../lib/mock-ai'
import { workspaceService } from '../lib/services'
import { slugify } from '../lib/utils'
import { Button as CossButton } from '../components/ui/button'
import { AlignButtonRoot } from '../components/ui/align-button'
import { UiBadge, UiButton, UiInput, UiSelect, UiTextarea } from './primitives'
import { DialogShell } from './Dialogs'
import { HeroRewriteReview, RewriteDiff, type HeroRewriteState } from './RewriteDiff'
import { CossMenu } from './CossMenu'

type SaveState = 'saved' | 'saving' | 'failed'
function readHeadings(editor: Editor) {
  const headings: Array<{ title: string; level: number; pos: number }> = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') headings.push({ title: node.textContent, level: Number(node.attrs.level), pos })
  })
  return headings
}
type AiRunStatus = 'idle' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
type RewriteSource = { documentId: string; from: number; to: number; valid: boolean; original: string }
type RewritePreview = { original: string; generated: string }
type Suggestion = { original: string; proposed: string; source: RewriteSource }

function matchesRewriteSource(editor: Editor, documentId: string, range: RewriteSource) {
  const content = editor.state.doc
  return range.valid && range.documentId === documentId && range.from < range.to
    && range.from >= 0 && range.to <= content.content.size
    && content.textBetween(range.from, range.to, '\n') === range.original
}

const extensions = [
  StarterKit.configure({ link: false, underline: false }),
  Underline,
  Link.configure({ openOnClick: false, autolink: true, defaultProtocol: 'https' }),
  Image.configure({ inline: false, allowBase64: true }),
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Table.configure({ resizable: true }), TableRow, TableHeader, TableCell,
]

export function EditorPage({ kit, document, projects, onRefresh, onToast, onBack, onHistory }: {
  kit: UiKit; document: PassageDocument; projects: Project[]; onRefresh: () => Promise<void>; onToast: (text: string, tone?: 'success' | 'error') => void; onBack: () => void; onHistory: () => void
}) {
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [assistantWidth, setAssistantWidth] = useState(345)
  const [mobileAssistantOpen, setMobileAssistantOpen] = useState(() => kit === 'align' && window.matchMedia('(min-width: 1051px)').matches)
  const [assistantTab, setAssistantTab] = useState<'assistant' | 'context'>('assistant')
  const [rewritePreview, setRewritePreview] = useState<RewritePreview | null>(null)
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [heroRewrite, setHeroRewrite] = useState<HeroRewriteState | null>(null)
  const [summary, setSummary] = useState(document.summary ?? '')
  const [title, setTitle] = useState(document.title)
  const titleSave = useRef<{ title: string; done: Promise<boolean> } | null>(null)
  const [seo, setSeo] = useState('')
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>(
    kit === 'align' || kit === 'heroui' ? [] : [{ role: 'assistant', text: `我已载入「${document.title}」。可以选中一段文字，或从下方选择一项编辑操作。` }],
  )
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [aiStatus, setAiStatus] = useState<AiRunStatus>('idle')
  const [aiError, setAiError] = useState('')
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishTitle, setPublishTitle] = useState(document.title)
  const [publishCategory, setPublishCategory] = useState('产品内容')
  const [exportState, setExportState] = useState<'idle' | 'running' | 'completed' | 'failed'>('idle')
  const [exportMessage, setExportMessage] = useState('')
  const [selectedText, setSelectedText] = useState('')
  const [historyCapabilities, setHistoryCapabilities] = useState({ undo: false, redo: false })
  const saveTimer = useRef<number | null>(null)
  const latestContent = useRef(document.content)
  const saveRevision = useRef(0)
  const persistedRevision = useRef(0)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const aiAbort = useRef<AbortController | null>(null)
  const rewriteSource = useRef<RewriteSource | null>(null)
  const flushSaveRef = useRef<(feedback?: boolean) => Promise<void>>(async () => {})
  const imageInput = useRef<HTMLInputElement>(null)
  const titleInput = useRef<HTMLTextAreaElement>(null)
  const heroAssistantTrigger = useRef<HTMLButtonElement>(null)
  const [headings, setHeadings] = useState<Array<{ title: string; level: number; pos: number }>>([])
  const selectionRange = useRef({ from: 0, to: 0 })

  const editor = useEditor({
    extensions,
    content: document.content,
    editorProps: { attributes: { class: 'editor-content', 'aria-label': '文章正文编辑器' } },
    onCreate: ({ editor: active }) => setHeadings(readHeadings(active)),
    onUpdate: ({ editor: active }) => {
      latestContent.current = active.getJSON()
      saveRevision.current += 1
      setSaveState('saving')
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(() => { void flushSaveRef.current().catch(() => {}) }, 650)
    },
    onSelectionUpdate: ({ editor: active }) => {
      const { from, to } = active.state.selection
      selectionRange.current = { from, to }
      setSelectedText(from === to ? '' : active.state.doc.textBetween(from, to, '\n'))
    },
    onTransaction: ({ editor: active, transaction }) => {
      const source = rewriteSource.current
      if (source?.valid && transaction.docChanged) {
        for (const map of transaction.mapping.maps) {
          map.forEach((start, end) => {
            if (start < source.to && end > source.from) source.valid = false
          })
          source.from = map.map(source.from, 1)
          source.to = map.map(source.to, -1)
        }
        if (kit === 'heroui' && !matchesRewriteSource(active, document.id, source)) {
          source.valid = false
          setSuggestion(null)
          setHeroRewrite({ status: 'stale' })
          aiAbort.current?.abort()
        }
      }
      if (transaction.docChanged) setHeadings(readHeadings(active))
      setHistoryCapabilities({ undo: active.can().undo(), redo: active.can().redo() })
    },
  }, [document.id])

  const flushSave = async (feedback = true) => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = null
    const revision = saveRevision.current
    if (revision === persistedRevision.current) return
    if (feedback) setSaveState('saving')
    const content = structuredClone(latestContent.current)
    const operation = saveQueue.current.catch(() => {}).then(async () => {
      if (revision <= persistedRevision.current) return
      await workspaceService.updateDocument(document.id, { content })
      persistedRevision.current = revision
    })
    saveQueue.current = operation
    try {
      await operation
      if (feedback && revision === saveRevision.current) { setSaveState('saved'); await onRefresh() }
    } catch (error) {
      if (feedback && revision === saveRevision.current) setSaveState('failed')
      throw error
    }
  }
  flushSaveRef.current = flushSave

  const openHistory = async () => {
    try {
      if (!await saveTitle()) return
      while (persistedRevision.current < saveRevision.current) await flushSave()
      onHistory()
    } catch {
      onToast('正文保存失败，请重试保存后再查看历史。', 'error')
    }
  }

  useEffect(() => {
    latestContent.current = document.content
    setSummary(document.summary ?? '')
    setPublishTitle(document.title)
    setTitle(document.title)
  }, [document.id, editor])
  useEffect(() => () => {
    aiAbort.current?.abort()
    void flushSaveRef.current(false).catch(() => {})
  }, [])

  const characterCount = editor?.state.doc.textContent.length ?? document.wordCount
  const projectName = projects.find((project) => project.id === document.projectId)?.name ?? '未分类'
  const toolbar = useMemo(() => editor ? <KitToolbar kit={kit} editor={editor} historyCapabilities={historyCapabilities} imageInput={imageInput} /> : null, [editor, historyCapabilities, kit])
  const failAi = (error: unknown, fallback: string) => {
    const explanation = error instanceof Error && error.message ? error.message : fallback
    setAiError(explanation)
    setAiStatus('failed')
  }
  const runRewrite = async (retry = false) => {
    if (busy || aiAbort.current) return
    if (!editor) return
    const source = retry ? rewriteSource.current?.original ?? '' : selectedText
    if (!source.trim()) { onToast('请先在正文中选取要改写的文字。', 'error'); return }
    const { from, to } = selectionRange.current
    if (!retry && from === to) { onToast('请选中一段正文后再生成建议。', 'error'); return }
    const range = retry ? rewriteSource.current : { documentId: document.id, from, to, valid: true, original: source }
    if (!range) return
    if (kit === 'heroui' && !matchesRewriteSource(editor, document.id, range)) {
      setHeroRewrite({ status: 'stale' })
      return
    }
    rewriteSource.current = range
    const controller = new AbortController()
    aiAbort.current = controller
    setBusy(true)
    setAiStatus('pending')
    setSuggestion(null)
    if (kit === 'align') setRewritePreview({ original: source, generated: '' })
    else if (kit === 'heroui') setHeroRewrite({ status: 'running', original: source, generated: '' })
    else setMessages((items) => [...items, { role: 'user', text: `改写选中内容：${source.slice(0, 80)}${source.length > 80 ? '…' : ''}` }, { role: 'assistant', text: '' }])
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
      controller.signal.throwIfAborted()
      setAiStatus('running')
      const proposed = mockAi.rewrite(source)
      await mockAi.stream(proposed, (value) => {
        if (kit === 'align') setRewritePreview({ original: source, generated: value })
        else if (kit === 'heroui') {
          if (range.valid) setHeroRewrite({ status: 'running', original: source, generated: value })
        }
        else setMessages((items) => items.map((item, index) => index === items.length - 1 ? { ...item, text: value } : item))
      }, controller.signal)
      controller.signal.throwIfAborted()
      await workspaceService.recordUsage('段落改写', document.id, proposed.length)
      if (editor.isDestroyed) return
      controller.signal.throwIfAborted()
      setSuggestion({ original: source, proposed, source: range })
      if (kit === 'heroui') setHeroRewrite({ status: 'ready', original: source, proposed })
      setAiStatus('completed')
    } catch (error) {
      if (kit === 'heroui' && !range.valid) {
        setAiStatus('idle')
        return
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        setAiStatus('cancelled')
        if (kit === 'heroui') setHeroRewrite({ status: 'cancelled' })
        else if (kit !== 'align') setMessages((items) => items.map((item, index) => index === items.length - 1 ? { ...item, text: '已取消本次改写。' } : item))
      } else {
        failAi(error, '改写失败。可重新选择正文并生成建议。')
        if (kit === 'heroui') setHeroRewrite({ status: 'failed', message: error instanceof Error && error.message ? error.message : '生成失败，可以使用原选区重试。' })
      }
    } finally {
      aiAbort.current = null
      setRewritePreview(null)
      setBusy(false)
    }
  }

  const closeHeroAssistant = () => {
    setMobileAssistantOpen(false)
    window.requestAnimationFrame(() => heroAssistantTrigger.current?.focus())
  }

  const returnToManuscript = () => {
    const range = rewriteSource.current
    rewriteSource.current = null
    setSuggestion(null)
    setHeroRewrite(null)
    setAiStatus('idle')
    setMobileAssistantOpen(false)
    window.requestAnimationFrame(() => {
      if (!editor || editor.isDestroyed) return
      if (range && matchesRewriteSource(editor, document.id, range)) {
        editor.commands.setTextSelection({ from: range.from, to: range.to })
      }
      editor.view.focus()
      editor.commands.scrollIntoView()
    })
  }

  const acceptSuggestion = async (mode: 'replace' | 'insert') => {
    if (!editor || !suggestion) return
    const { source: range } = suggestion
    if (!matchesRewriteSource(editor, document.id, range)) {
      setSuggestion(null)
      if (kit === 'heroui') setHeroRewrite({ status: 'stale' })
      else onToast('选中的原文已变化，请重新选择内容并生成建议。', 'error')
      return
    }
    rewriteSource.current = null
    const position = mode === 'insert' ? range.to : { from: range.from, to: range.to }
    const text = mode === 'insert' ? ` ${suggestion.proposed}` : suggestion.proposed
    if (kit === 'heroui') {
      editor.commands.insertContentAt(position, { type: 'text', text })
      returnToManuscript()
    } else {
      editor.chain().focus().insertContentAt(position, text).run()
      setSuggestion(null)
    }
    try {
      await flushSave(false)
      await workspaceService.snapshotDocument(document.id, mode === 'insert' ? '插入 AI 改写' : '接受 AI 改写')
      await workspaceService.recordUsage(mode === 'insert' ? '插入 AI 建议' : '接受 AI 改写', document.id, suggestion.proposed.length)
      await onRefresh()
      if (persistedRevision.current === saveRevision.current) setSaveState('saved')
      onToast(mode === 'insert' ? '建议已插入文章。' : '已应用改写，可在工具栏撤销。')
    } catch (error) {
      setSaveState('failed')
      onToast(error instanceof Error ? error.message : '保存 AI 修改失败。', 'error')
    }
  }

  const reviewArticle = async () => {
    if (!editor || busy) return
    setBusy(true)
    setAiStatus('pending')
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
      setAiStatus('running')
      const result = mockAi.review({ ...document, content: editor.getJSON() })
      const text = result.checks.map(({ label, state, detail }) => `${label}（${state}）${detail}`).join('\n')
      await workspaceService.recordUsage('文章逻辑检查', document.id, text.length)
      setMessages((items) => [...items, { role: 'assistant', text }])
      setAiStatus('completed')
    } catch (error) {
      failAi(error, '逻辑检查失败。可再次运行检查。')
    } finally {
      setBusy(false)
    }
  }

  const generateSummary = async () => {
    if (busy) return
    setBusy(true)
    setAiStatus('pending')
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
      setAiStatus('running')
      const next = mockAi.summarize({ ...document, content: editor?.getJSON() ?? document.content })
      setSummary(next)
      await workspaceService.updateDocument(document.id, { summary: next })
      await workspaceService.recordUsage('文章摘要', document.id, next.length)
      await onRefresh()
      setAiStatus('completed')
      onToast('摘要已保存到文章资料。')
    } catch (error) { failAi(error, '摘要生成失败。可再次生成。') }
    finally { setBusy(false) }
  }
  const generateSeo = () => {
    if (busy) return
    const text = collectText(editor?.getJSON() ?? document.content).replace(/\s+/g, ' ').trim()
    setSeo(`${document.title}｜${text.slice(0, 110)}${text.length > 110 ? '…' : ''}`)
    setAiStatus('completed')
    onToast('SEO 描述已生成。')
  }
  const download = async (format: 'markdown' | 'html') => {
    if (!editor || exportState === 'running') return
    setExportState('running')
    setExportMessage('正在准备下载文件…')
    let downloadStarted = false
    try {
      const body = format === 'markdown' ? toMarkdown(editor.getJSON()) : `<article><h1>${escapeHtml(document.title)}</h1>${editor.getHTML()}</article>`
      const blob = new Blob([body], { type: format === 'markdown' ? 'text/markdown;charset=utf-8' : 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = globalThis.document.createElement('a')
      anchor.href = url
      anchor.download = `${slugify(document.title)}.${format === 'markdown' ? 'md' : 'html'}`
      anchor.click()
      downloadStarted = true
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setExportMessage('文件已生成，正在保存导出记录…')
      await workspaceService.recordUsage(`${format.toUpperCase()} 导出`, document.id)
      await onRefresh()
      setExportState('completed')
      setExportMessage(`${format.toUpperCase()} 文件已下载。`)
      onToast(`${format.toUpperCase()} 文件已下载。`)
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败。'
      setExportState(downloadStarted ? 'completed' : 'failed')
      setExportMessage(downloadStarted ? '文件已下载，但导出记录未能保存。' : message)
      onToast(downloadStarted ? `文件已下载，但导出记录保存失败：${message}` : message, 'error')
    }
  }
  const publish = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const record = await workspaceService.publishDocument({ documentId: document.id, title: publishTitle.trim(), summary: summary || mockAi.summarize(document), category: publishCategory, tags: document.tags })
      setPublishOpen(false)
      await onRefresh()
      onToast(`已发布，记录时间 ${new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(record.publishedAt))}。`)
    } catch (error) { onToast(error instanceof Error ? error.message : '发布失败。', 'error') }
  }
  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!message.trim() || busy) return
    const prompt = message.trim(); setMessage(''); setMessages((items) => [...items, { role: 'user', text: prompt }]); setBusy(true); setAiStatus('pending')
    const controller = new AbortController(); aiAbort.current = controller
    const answer = `针对「${document.title}」，建议先确认：${prompt}。可以从目前选中的段落开始，生成建议后再逐项接受，不会直接覆盖未确认的原文。`
    setMessages((items) => [...items, { role: 'assistant', text: '' }])
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
      setAiStatus('running')
      await mockAi.stream(answer, (value) => setMessages((items) => items.map((item, index) => index === items.length - 1 ? { ...item, text: value } : item)), controller.signal)
      aiAbort.current = null
      await workspaceService.recordUsage('AI 对话', document.id, answer.length)
      await onRefresh()
      setAiStatus('completed')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setAiStatus('cancelled')
        setMessages((items) => items.map((item, index) => index === items.length - 1 ? { ...item, text: '已取消本次生成。' } : item))
      } else {
        setMessage((draft) => draft || prompt)
        setMessages((items) => items.slice(0, -2))
        failAi(error, '对话生成失败。可重新发送消息。')
      }
    } finally { aiAbort.current = null; setBusy(false) }
  }
  const cancelAi = () => aiAbort.current?.abort()

  const saveTitle = (): Promise<boolean> => {
    const nextTitle = title.trim()
    if (!nextTitle) {
      setTitle(document.title)
      onToast('文章标题不能为空。', 'error')
      return Promise.resolve(false)
    }
    const previous = titleSave.current
    if (previous?.title === nextTitle) return previous.done
    if (!previous && nextTitle === document.title) return Promise.resolve(true)
    setSaveState('saving')
    const done = (previous?.done ?? Promise.resolve(true)).then(async () => {
      try {
        await flushSave(false)
        await workspaceService.updateDocument(document.id, { title: nextTitle })
        await workspaceService.snapshotDocument(document.id, '修改文章标题')
        await onRefresh()
        if (persistedRevision.current === saveRevision.current) setSaveState('saved')
        return true
      } catch {
        setSaveState('failed')
        onToast('标题或正文保存失败。', 'error')
        return false
      }
    }).finally(() => { if (titleSave.current?.done === done) titleSave.current = null })
    titleSave.current = { title: nextTitle, done }
    return done
  }

  const returnToQueue = async () => {
    if (!await saveTitle()) return
    try {
      while (persistedRevision.current < saveRevision.current) await flushSave()
      onBack()
    } catch {
      onToast('正文保存失败，请重试保存后再返回文档队列。', 'error')
    }
  }

  const paper = <article className="editor-paper">
    <div className="editor-meta-row">
      <UiBadge kit={kit} tone={document.status === 'published' ? 'green' : document.status === 'editing' ? 'blue' : 'neutral'}>{document.status === 'published' ? '已发布' : document.status === 'complete' ? '已完成' : document.status === 'editing' ? '编辑中' : '草稿'}</UiBadge>
      <span>最后更新 {new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(document.updatedAt))}</span>
      <UiButton kit={kit} className="editor-more" variant="ghost" size="sm" disabled={exportState === 'running'} onClick={() => download('html')}>{exportState === 'running' ? '正在导出…' : '导出 HTML'}</UiButton>
    </div>
    <div className="document-title-input" data-title={title}>
      <textarea ref={titleInput} rows={1} value={title} aria-label="文章标题"
        onChange={(event) => setTitle(event.target.value.replace(/[\r\n]+/g, ' '))}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        onBlur={saveTitle} />
    </div>
    <div className="editor-content-shell"><EditorContent editor={editor} /></div>
    {!!document.citations?.length && <section className="editor-source-links" aria-label="原始资料"><h2>原始资料</h2>
      <ul>{document.citations.map((citation) => <li key={`${citation.sourceId}-${citation.chunkIndex}`}><a href={`/?${new URLSearchParams({ kit, page: 'knowledge', kb: citation.baseId, source: citation.sourceId, chunk: String(citation.chunkIndex) })}`}>{citation.sourceName} · 片段 {citation.chunkIndex + 1}</a></li>)}</ul>
    </section>}
    {summary && <div className="summary-preview"><div><Sparkles size={15} /><strong>文章摘要</strong></div><p>{summary}</p></div>}
    {seo && <div className="summary-preview seo-preview"><div><ScanText size={15} /><strong>SEO 描述预览</strong></div><p>{seo}</p></div>}
  </article>

  const retrySave = async () => {
    if (await saveTitle()) {
      try {
        await flushSave()
        if (persistedRevision.current === saveRevision.current) setSaveState('saved')
      } catch { /* The save queue exposes the failure in the save indicator. */ }
    }
  }
  const assistant = <EditorAssistantPanel kit={kit} document={document} projects={projects}
    assistantWidth={assistantWidth} setAssistantWidth={setAssistantWidth}
    mobileAssistantOpen={mobileAssistantOpen} setMobileAssistantOpen={setMobileAssistantOpen}
    assistantTab={assistantTab} setAssistantTab={setAssistantTab} selectedText={selectedText}
    rewritePreview={rewritePreview} suggestion={suggestion} heroRewrite={heroRewrite}
    messages={messages} message={message} setMessage={setMessage} busy={busy}
    aiStatus={aiStatus} aiError={aiError} canCancelAi={Boolean(aiAbort.current)} cancelAi={cancelAi}
    sendMessage={sendMessage} runRewrite={() => runRewrite()} generateSummary={generateSummary}
    generateSeo={generateSeo} reviewArticle={reviewArticle}
    onCloseHero={closeHeroAssistant} onBackFromHeroReview={returnToManuscript}
    onRetryHero={busy ? undefined : () => runRewrite(true)}
    onRejectSuggestion={() => { rewriteSource.current = null; setSuggestion(null) }} onApplySuggestion={acceptSuggestion} />

  return <>
    <div className={`editor-workspace editor-${kit}`} data-editor-kit={kit}>
      <EditorTopline kit={kit} projectName={projectName} saveState={saveState} onRetrySave={retrySave} exportState={exportState} exportMessage={exportMessage} mobileAssistantOpen={mobileAssistantOpen} setMobileAssistantOpen={setMobileAssistantOpen} heroAssistantTrigger={heroAssistantTrigger} onBack={kit === 'daisy' ? onBack : returnToQueue} onHistory={openHistory} onPublish={() => setPublishOpen(true)} onDownload={() => download('markdown')} />
      <EditorLayout kit={kit} outline={<EditorOutline kit={kit} document={document} headings={headings} characterCount={characterCount} titleInput={titleInput} editor={editor} />} toolbar={toolbar} paper={paper} assistant={assistant} />
    </div>
    {publishOpen && <PublishDialog kit={kit} title={publishTitle} category={publishCategory} onTitle={setPublishTitle} onCategory={setPublishCategory} onClose={() => setPublishOpen(false)} onSubmit={publish} />}
  </>
}

type ToolbarProps = { kit: UiKit; editor: Editor; historyCapabilities: { undo: boolean; redo: boolean }; imageInput: React.RefObject<HTMLInputElement | null> }

function EditorTopline({ kit, projectName, saveState, onRetrySave, exportState, exportMessage, mobileAssistantOpen, setMobileAssistantOpen, heroAssistantTrigger, onBack, onHistory, onPublish, onDownload }: {
  kit: UiKit; projectName: string; saveState: SaveState; onRetrySave: () => void; exportState: 'idle' | 'running' | 'completed' | 'failed'; exportMessage: string; mobileAssistantOpen: boolean; setMobileAssistantOpen: (value: boolean) => void; heroAssistantTrigger: React.RefObject<HTMLButtonElement | null>; onBack: () => void; onHistory: () => void; onPublish: () => void; onDownload: () => void
}) {
  const actions = <>
    <span className={`save-indicator ${saveState}`} role="status" aria-live="polite"><i />{saveState === 'saving' ? '保存中…' : saveState === 'failed' ? '保存失败' : '已保存'}</span>
    {saveState === 'failed' && <button className="icon-quiet" title="重试保存" aria-label="重试保存" onClick={onRetrySave}><RotateCcw size={15} /></button>}
    <button className="icon-quiet" title="版本历史" aria-label="版本历史" onClick={onHistory}><HistoryIcon /></button>
    {exportMessage && <span className="export-feedback" role={exportState === 'failed' ? 'alert' : 'status'} aria-live="polite" data-export-state={exportState}>{exportMessage}</span>}
  </>
  const exportButtonLabel = exportState === 'running' ? '正在导出…' : '导出 Markdown'
  if (kit === 'coss') return <header className="editor-topline editor-topline-coss"><CossButton variant="ghost" size="sm" onClick={onBack}><ArrowLeft size={15} />文档索引</CossButton><span className="editor-project-name">{projectName}</span><div className="editor-topline-actions"><button className="editor-command-link editor-assistant-toggle" aria-pressed={mobileAssistantOpen} onClick={() => setMobileAssistantOpen(!mobileAssistantOpen)}><Sparkles size={14} />助手</button>{actions}<CossButton variant="outline" size="sm" onClick={onPublish}>发布</CossButton><CossButton disabled={exportState === 'running'} size="sm" onClick={onDownload}><ArrowDownToLine size={14} />{exportButtonLabel}</CossButton></div></header>
  if (kit === 'align') return <header className="editor-topline editor-topline-align">
    <button className="back-link" aria-label="返回文档队列" onClick={onBack}><ArrowLeft size={15} />文档队列</button>
    <span className="editor-project-name">{projectName}</span>
    <div className="editor-topline-actions">
      {actions}
      <AlignButtonRoot variant="neutral" mode="ghost" size="xsmall" className="align-assistant-toggle" aria-expanded={mobileAssistantOpen} aria-controls={mobileAssistantOpen ? 'align-editor-assistant' : undefined} onClick={() => setMobileAssistantOpen(!mobileAssistantOpen)}>助手</AlignButtonRoot>
      <AlignButtonRoot className="align-publish" variant="neutral" mode="ghost" size="xsmall" onClick={onPublish}>发布</AlignButtonRoot>
      <AlignButtonRoot className="align-download" disabled={exportState === 'running'} variant="neutral" mode="stroke" size="xsmall" aria-label={exportButtonLabel} onClick={onDownload}><ArrowDownToLine size={15} /><span>{exportButtonLabel}</span></AlignButtonRoot>
    </div>
  </header>
  if (kit === 'daisy') return <header className="editor-topline editor-topline-daisy"><div className="join editor-breadcrumb-join"><button className="btn btn-ghost btn-sm join-item" onClick={onBack}><ArrowLeft size={15} />文档</button><span className="join-item editor-project-name">{projectName}</span></div><div className="editor-topline-actions"><button className="btn btn-ghost btn-sm editor-assistant-toggle" aria-pressed={mobileAssistantOpen} onClick={() => setMobileAssistantOpen(!mobileAssistantOpen)}><Sparkles size={14} />助手</button>{actions}<button className="btn btn-outline btn-sm" onClick={onPublish}>发布</button><button disabled={exportState === 'running'} className="btn btn-primary btn-sm" onClick={onDownload}><ArrowDownToLine size={14} />{exportButtonLabel}</button></div></header>
  return <header className="editor-topline editor-topline-heroui">
    <div className="heroui-breadcrumb">
      <HeroButton variant="tertiary" size="sm" onPress={onBack}><ArrowLeft size={15} />文档</HeroButton>
      <span>{projectName}</span>
    </div>
    <div className="editor-topline-actions">
      <HeroButton ref={heroAssistantTrigger} variant="tertiary" size="sm" className="editor-assistant-toggle"
        aria-expanded={mobileAssistantOpen} aria-controls="hero-editor-assistant" onPress={() => setMobileAssistantOpen(!mobileAssistantOpen)}>
        <Sparkles size={14} />助手
      </HeroButton>
      {actions}
      <HeroButton variant="secondary" size="sm" onPress={onPublish}>发布</HeroButton>
      <HeroButton isDisabled={exportState === 'running'} variant="primary" size="sm" onPress={onDownload}>
        <ArrowDownToLine size={14} />{exportButtonLabel}
      </HeroButton>
    </div>
  </header>
}

function EditorLayout({ kit, outline, toolbar, paper, assistant }: { kit: UiKit; outline: React.ReactNode; toolbar: React.ReactNode; paper: React.ReactNode; assistant: React.ReactNode }) {
  if (kit === 'coss') return <div className="editor-layout editor-layout-coss"><div className="editor-outline-shell editor-outline-shell-coss">{outline}</div><section className="editor-center editor-center-coss"><div className="editor-toolbar editor-toolbar-coss" role="toolbar" aria-label="Coss 命令栏">{toolbar}</div>{paper}</section>{assistant}</div>
  if (kit === 'align') return <div className="editor-layout editor-layout-align"><section className="editor-center editor-center-align"><div className="editor-toolbar editor-toolbar-align" role="toolbar" aria-label="Align 审阅命令">{toolbar}{outline}</div>{paper}</section>{assistant}</div>
  if (kit === 'daisy') return <div className="editor-layout editor-layout-daisy"><div className="editor-outline-shell editor-outline-shell-daisy">{outline}</div><section className="editor-center editor-center-daisy"><div className="editor-toolbar editor-toolbar-daisy" role="toolbar" aria-label="daisyUI 编辑工具组">{toolbar}</div>{paper}</section>{assistant}</div>
  return <div className="editor-layout editor-layout-heroui"><div className="editor-outline-shell editor-outline-shell-heroui">{outline}</div><section className="editor-center editor-center-heroui"><div className="editor-toolbar editor-toolbar-heroui" role="toolbar" aria-label="HeroUI 编辑工具">{toolbar}</div>{paper}</section>{assistant}</div>
}

function EditorOutline({ kit, document, headings, characterCount, titleInput, editor }: { kit: UiKit; document: PassageDocument; headings: Array<{ title: string; level: number; pos: number }>; characterCount: number; titleInput: React.RefObject<HTMLTextAreaElement | null>; editor: Editor | null }) {
  const items = headings.length ? headings.map((heading, index) => <button key={`${heading.pos}-${index}`} className={`outline-item level-${heading.level}`} onClick={() => {
    if (!editor) return
    editor.view.focus()
    editor.chain().setTextSelection(heading.pos + 1).scrollIntoView().run()
  }}>{heading.title || '未命名标题'}</button>) : <p className="outline-empty">正文中的标题会显示在这里。</p>
  const title = <button className="outline-title" onClick={() => titleInput.current?.focus()}>{document.title}</button>
  if (kit === 'coss') return <CossOutline items={items} characterCount={characterCount} />
  if (kit === 'align') return <details className="align-toolbar-disclosure align-outline-disclosure"><summary>目录</summary><div className="align-command-surface"><div className="outline-list" onClick={(event) => {
    if ((event.target as HTMLElement).closest('button')) event.currentTarget.closest('details')?.removeAttribute('open')
  }}>{items}</div><p className="outline-bottom">{characterCount.toLocaleString()} 字符</p></div></details>
  if (kit === 'daisy') return <DaisyOutline title={title} items={items} characterCount={characterCount}
    onInsertHeading={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} />
  return <HeroOutline title={title} items={items} />
}

const compactHeroOutline = '(max-width: 1220px)'

function HeroOutline({ title, items }: { title: React.ReactNode; items: React.ReactNode }) {
  const [expanded, setExpanded] = useState(() => !window.matchMedia(compactHeroOutline).matches)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const media = window.matchMedia(compactHeroOutline)
    const update = () => setExpanded(!media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  return <HeroCard className="editor-outline editor-outline-heroui">
    <HeroAccordion hideSeparator expandedKeys={expanded ? ['outline'] : []} onExpandedChange={(keys) => setExpanded(keys.has('outline'))}>
      <HeroAccordion.Item id="outline">
        <HeroAccordion.Heading>
          <HeroAccordion.Trigger ref={trigger}><List size={16} />文章目录<HeroAccordion.Indicator /></HeroAccordion.Trigger>
        </HeroAccordion.Heading>
        <HeroAccordion.Panel>
          <HeroAccordion.Body className="hero-outline-content" onClick={(event) => {
            if (window.matchMedia(compactHeroOutline).matches && (event.target as Element).closest('button')) setExpanded(false)
          }} onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return
            event.preventDefault()
            setExpanded(false)
            trigger.current?.focus()
          }}>
            {title}
            <nav className="outline-list" aria-label="文章章节">{items}</nav>
          </HeroAccordion.Body>
        </HeroAccordion.Panel>
      </HeroAccordion.Item>
    </HeroAccordion>
  </HeroCard>
}

function DaisyOutline({ title, items, characterCount, onInsertHeading }: { title: React.ReactNode; items: React.ReactNode; characterCount: number; onInsertHeading: () => void }) {
  const disclosure = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const compact = window.matchMedia('(max-width: 1220px)')
    const update = () => {
      if (disclosure.current) disclosure.current.open = !compact.matches
    }
    update()
    compact.addEventListener('change', update)
    return () => compact.removeEventListener('change', update)
  }, [])

  return <aside className="editor-outline editor-outline-daisy" aria-label="文章结构">
    <details ref={disclosure} className="daisy-outline-disclosure" onKeyDown={dismissDaisyDisclosure}>
      <summary className="btn btn-ghost btn-sm"><List size={15} />文章目录<ChevronDown size={14} /></summary>
      <div className="daisy-outline-content" onClick={(event) => {
        if (window.matchMedia('(max-width: 1220px)').matches && (event.target as Element).closest('button') && disclosure.current) {
          disclosure.current.open = false
        }
      }}>
        {title}
        <nav className="menu menu-sm outline-list" aria-label="文章章节">{items}</nav>
        <div className="outline-bottom">
          <span>{characterCount.toLocaleString('zh-CN')} 字符</span>
          <button type="button" className="btn btn-ghost btn-xs" aria-label="插入标题" title="插入标题" onClick={onInsertHeading}><Plus size={14} /></button>
        </div>
      </div>
    </details>
  </aside>
}

function dismissDaisyDisclosure(event: React.KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.open) return
  event.preventDefault()
  event.currentTarget.open = false
  event.currentTarget.querySelector('summary')?.focus()
}

function CossOutline({ items, characterCount }: { items: React.ReactNode; characterCount: number }) {
  const [open, setOpen] = useState(() => !window.matchMedia('(max-width: 1220px)').matches)
  return <aside className="editor-outline editor-outline-coss" aria-label="文章目录">
    <details className="coss-outline-disclosure" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>文章目录</summary>
      <nav className="outline-list" aria-label="文章章节" onClick={(event) => {
        if (window.matchMedia('(max-width: 1220px)').matches && (event.target as Element).closest('button')) setOpen(false)
      }}>{items}</nav>
    </details>
    <p className="outline-bottom">{characterCount.toLocaleString('zh-CN')} 字符</p>
  </aside>
}

type EditorCommand = { label: string; icon: React.ReactNode; action: () => void; active?: boolean }

function KitToolbar({ kit, editor, historyCapabilities, imageInput }: ToolbarProps) {
  const format = <><ToolbarButton kit={kit} label="粗体" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={15} /></ToolbarButton><ToolbarButton kit={kit} label="斜体" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={15} /></ToolbarButton><ToolbarButton kit={kit} label="下划线" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={15} /></ToolbarButton><ToolbarButton kit={kit} label="删除线" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough size={15} /></ToolbarButton></>
  const blockCommands: EditorCommand[] = [
    { label: '无序列表', icon: <List size={15} />, active: editor.isActive('bulletList'), action: () => editor.chain().focus().toggleBulletList().run() },
    { label: '有序列表', icon: <ListOrdered size={15} />, active: editor.isActive('orderedList'), action: () => editor.chain().focus().toggleOrderedList().run() },
    { label: '引用', icon: <Quote size={15} />, active: editor.isActive('blockquote'), action: () => editor.chain().focus().toggleBlockquote().run() },
    { label: '代码块', icon: <Code2 size={15} />, active: editor.isActive('codeBlock'), action: () => editor.chain().focus().toggleCodeBlock().run() },
  ]
  const highlight: EditorCommand = { label: '高亮', icon: <Highlighter size={15} />, active: editor.isActive('highlight'), action: () => editor.chain().focus().toggleHighlight().run() }
  const alignCommands: EditorCommand[] = [
    { label: '左对齐', icon: <AlignLeft size={15} />, action: () => editor.chain().focus().setTextAlign('left').run() },
    { label: '居中', icon: <AlignCenter size={15} />, action: () => editor.chain().focus().setTextAlign('center').run() },
    { label: '右对齐', icon: <AlignRight size={15} />, action: () => editor.chain().focus().setTextAlign('right').run() },
  ]
  const insertCommands: EditorCommand[] = [
    { label: '插入链接', icon: <Link2 size={15} />, action: () => {
      const url = window.prompt('输入链接网址')
      if (url) editor.chain().focus().setLink({ href: url }).run()
    } },
    { label: '插入图片', icon: <ImagePlus size={15} />, action: () => imageInput.current?.click() },
    { label: '插入表格', icon: <Table2 size={15} />, action: () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    { label: '分隔线', icon: <Minus size={15} />, action: () => editor.chain().focus().setHorizontalRule().run() },
  ]
  const renderButton = ({ label, icon, active, action }: EditorCommand) =>
    <ToolbarButton key={label} kit={kit} label={label} active={active} onClick={action}>{icon}</ToolbarButton>
  const blocks = [...blockCommands, highlight].map(renderButton)
  const align = alignCommands.map(renderButton)
  const insert = insertCommands.map(renderButton)
  const history = <><ToolbarButton kit={kit} label="撤销" disabled={!historyCapabilities.undo} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={15} /></ToolbarButton><ToolbarButton kit={kit} label="重做" disabled={!historyCapabilities.redo} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={15} /></ToolbarButton></>
  const select = <select aria-label="段落格式" className={kit === 'daisy' ? 'heading-select select select-sm' : 'heading-select'} value={editor.isActive('heading', { level: 1 }) ? 'h1' : editor.isActive('heading', { level: 2 }) ? 'h2' : editor.isActive('heading', { level: 3 }) ? 'h3' : 'p'} onChange={(event) => { const value = event.target.value; if (value === 'p') editor.chain().focus().setParagraph().run(); else editor.chain().focus().setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 }).run() }}><option value="p">正文</option><option value="h1">标题 1</option><option value="h2">标题 2</option><option value="h3">标题 3</option></select>
  const image = <input ref={imageInput} type="file" accept="image/*" hidden={kit === 'heroui'} className="sr-only" aria-label="上传图片" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' && editor.chain().focus().setImage({ src: reader.result, alt: file.name }).run(); reader.readAsDataURL(file); event.currentTarget.value = '' }} />
  if (kit === 'coss') return <div className="coss-editor-commands">
    <div className="command-group" role="group" aria-label="段落与文字格式">{select}{format}{renderButton(highlight)}</div>
    <div className="command-group" role="group" aria-label="结构与插入">
      <CossMenu label="段落操作" icon={<List size={15} />} items={[...blockCommands, ...alignCommands]} />
      <CossMenu label="插入" icon={<Plus size={15} />} items={insertCommands} />
    </div>
    <div className="command-group" role="group" aria-label="编辑历史">{history}</div>{image}
  </div>
  if (kit === 'align') return <div className="align-review-toolbar">
    {select}
    <div className="command-group">{history}</div>
    <details className="align-toolbar-disclosure"><summary>格式与插入</summary>
      <div className="align-command-surface" aria-label="格式与插入命令">
        <div className="command-group">{format}</div><div className="command-group">{blocks}{align}</div><div className="command-group">{insert}</div>
      </div>
    </details>{image}
  </div>
  if (kit === 'daisy') return <div className="daisy-toolbar-stack">
    {select}
    <div className="join" role="group" aria-label="文字格式">{format}</div>
    <div className="join" role="group" aria-label="编辑历史">{history}</div>
    <details className="daisy-toolbar-more" onKeyDown={dismissDaisyDisclosure} onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
    }}>
      <summary className="btn btn-ghost btn-sm" aria-label="更多编辑命令" title="更多编辑命令"><Ellipsis size={18} /></summary>
      <div className="daisy-toolbar-menu" onClick={(event) => {
        if (!(event.target as Element).closest('button')) return
        const details = event.currentTarget.parentElement as HTMLDetailsElement
        details.querySelector('summary')?.focus()
        details.open = false
      }}>
        <div className="daisy-toolbar-command-group" role="group" aria-label="段落与结构">
          <span>段落与结构</span>
          <div>{blocks}{align}</div>
        </div>
        <div className="daisy-toolbar-command-group" role="group" aria-label="插入内容">
          <span>插入内容</span>
          <div>{insert}</div>
        </div>
      </div>
    </details>
    {image}
  </div>
  const renderMenuItem = ({ label, icon, action }: EditorCommand) =>
    <HeroDropdown.Item key={label} id={label} textValue={label} onAction={action}>{icon}<span>{label}</span></HeroDropdown.Item>
  return <HeroCard className="hero-toolbar-card">
    <HeroCard.Header className="hero-toolbar-row">
      {select}
      <div className="command-group" role="group" aria-label="文字格式">{format}</div>
      <div className="command-group" role="group" aria-label="编辑历史">{history}</div>
      <HeroDropdown>
        <HeroButton type="button" isIconOnly size="sm" variant="tertiary" className="toolbar-button hero-toolbar-more" aria-label="更多编辑命令"><Ellipsis size={18} /></HeroButton>
        <HeroDropdown.Popover className="hero-toolbar-menu" placement="bottom end">
          <HeroDropdown.Menu aria-label="更多编辑命令">
            <HeroDropdown.Section aria-label="段落与文字">{blockCommands.map(renderMenuItem)}{renderMenuItem(highlight)}</HeroDropdown.Section>
            <HeroDropdown.Section aria-label="段落对齐">{alignCommands.map(renderMenuItem)}</HeroDropdown.Section>
            <HeroDropdown.Section aria-label="插入内容">{insertCommands.map(renderMenuItem)}</HeroDropdown.Section>
          </HeroDropdown.Menu>
        </HeroDropdown.Popover>
      </HeroDropdown>
    </HeroCard.Header>
    {image}
  </HeroCard>
}

type AssistantPanelProps = {
  kit: UiKit; document: PassageDocument; projects: Project[]
  assistantWidth: number; setAssistantWidth: (value: number) => void
  mobileAssistantOpen: boolean; setMobileAssistantOpen: (value: boolean) => void
  assistantTab: 'assistant' | 'context'; setAssistantTab: (value: 'assistant' | 'context') => void
  selectedText: string; rewritePreview: RewritePreview | null; suggestion: Suggestion | null
  heroRewrite: HeroRewriteState | null
  messages: Array<{ role: 'user' | 'assistant'; text: string }>; message: string; setMessage: (value: string) => void
  busy: boolean; aiStatus: AiRunStatus; aiError: string; canCancelAi: boolean; cancelAi: () => void
  sendMessage: (event: React.FormEvent) => void; runRewrite: () => void
  generateSummary: () => void; generateSeo: () => void; reviewArticle: () => void
  onCloseHero: () => void; onBackFromHeroReview: () => void; onRetryHero?: () => void
  onRejectSuggestion: () => void; onApplySuggestion: (mode: 'replace' | 'insert') => void
}

function EditorAssistantPanel(props: AssistantPanelProps) {
  if (props.kit === 'heroui') return <HeroEditorAssistant {...props} />
  const { kit, document, projects, assistantWidth, setAssistantWidth, mobileAssistantOpen, setMobileAssistantOpen, assistantTab, setAssistantTab, selectedText, rewritePreview, suggestion, messages, message, setMessage, busy, aiStatus, aiError, canCancelAi, cancelAi, sendMessage, runRewrite, generateSummary, generateSeo, reviewArticle, onRejectSuggestion, onApplySuggestion } = props
  const statusLabels: Record<AiRunStatus, string> = { idle: '', pending: '正在准备', running: '正在生成', completed: '已完成', failed: '执行失败', cancelled: '已取消' }
  const statusFeedback = aiStatus === 'idle' ? null : <div className="assistant-run-feedback" role="status" aria-live="polite" data-ai-status={aiStatus}><div><span>AI 任务：{statusLabels[aiStatus]}</span>{aiStatus === 'failed' && <p className="assistant-run-error">{aiError}</p>}</div>{canCancelAi && <UiButton kit={kit} variant="neutral" size="sm" onClick={cancelAi}>取消生成</UiButton>}</div>
  const assistantContent = <><AssistantActionDeck kit={kit} actions={[{ label: '改写选中内容', icon: <Sparkles size={14} />, onClick: () => runRewrite(), disabled: busy || !selectedText }, { label: '生成文章摘要', icon: <ScanText size={14} />, onClick: generateSummary, disabled: busy }, { label: '生成 SEO 描述', icon: <MessageSquareText size={14} />, onClick: generateSeo, disabled: busy }, { label: '检查文章逻辑', icon: <Check size={14} />, onClick: reviewArticle, disabled: busy }]} /><div className="assistant-conversation" data-has-suggestion={Boolean(suggestion)}>{suggestion && <RewriteDiff kit={kit} original={suggestion.original} proposed={suggestion.proposed} onReject={onRejectSuggestion} onApply={onApplySuggestion} />}{messages.map((item, index) => <div key={`${item.role}-${index}`} className={`assistant-message ${item.role}`}><span className="message-avatar">{item.role === 'assistant' ? <Sparkles size={13} /> : '林'}</span><p>{item.text || (busy && index === messages.length - 1 ? <LoaderCircle className="animate-spin" size={15} /> : '')}</p></div>)}</div><form className="assistant-composer" onSubmit={sendMessage}><textarea aria-label="给 AI 的消息" placeholder={selectedText ? '针对选中内容提问…' : '描述你想完成的编辑任务…'} rows={2} value={message} onChange={(event) => setMessage(event.target.value)} /><div><span>AI 生成需经编辑确认</span><button type="submit" disabled={!message.trim() || busy} aria-label="发送消息"><Send size={15} /></button></div></form></>
  const contextContent = <ContextPanel document={document} projects={projects} kit={kit} selectedText={selectedText} />
  const tabControls = kit === 'daisy' ? <div className="tabs tabs-boxed assistant-tabs assistant-tabs-daisy"><button className={assistantTab === 'assistant' ? 'tab tab-active' : 'tab'} onClick={() => setAssistantTab('assistant')}><MessageSquareText size={14} />助手</button><button className={assistantTab === 'context' ? 'tab tab-active' : 'tab'} onClick={() => setAssistantTab('context')}><FileText size={14} />上下文</button></div> : <div className="assistant-tabs"><button className={assistantTab === 'assistant' ? 'active' : ''} onClick={() => setAssistantTab('assistant')}><MessageSquareText size={14} />助手</button><button className={assistantTab === 'context' ? 'active' : ''} onClick={() => setAssistantTab('context')}><FileText size={14} />上下文</button></div>
  const body = assistantTab === 'assistant' ? assistantContent : contextContent
  const header = <div className="assistant-head"><div className="assistant-title"><span className="assistant-orbit"><Sparkles size={15} /></span><div><strong>AI 写作助手</strong><small>与文章上下文协作</small></div></div><button className="icon-quiet editor-assistant-toggle" aria-label="关闭助手面板" onClick={() => setMobileAssistantOpen(false)}>×</button><button className="icon-quiet" aria-label="AI 面板选项" title="面板宽度" onClick={() => setAssistantWidth(assistantWidth >= 410 ? 320 : assistantWidth + 32)}><Columns3 size={16} /></button></div>
  if (kit === 'coss') return <aside aria-label="AI 写作助手" className={`assistant-panel assistant-panel-coss ${mobileAssistantOpen ? 'mobile-visible' : ''}`} style={{ width: assistantWidth }} data-assistant-layout="command-inspector"><header className="coss-inspector-heading"><div><strong>AI 写作助手</strong><span>{suggestion ? '建议待确认' : busy ? '正在生成' : selectedText ? `已选 ${selectedText.length} 字符` : '未选择正文'}</span></div><CossButton className="editor-assistant-toggle" variant="ghost" size="sm" onClick={() => setMobileAssistantOpen(false)}>关闭</CossButton></header><div className="assistant-tabs assistant-tabs-coss">{tabControls}</div>{statusFeedback}{body}<div className="assistant-resize"><label htmlFor="assistant-width">面板宽度</label><input id="assistant-width" type="range" min="300" max="460" step="20" value={assistantWidth} onChange={(event) => setAssistantWidth(Number(event.target.value))} /></div></aside>
  if (kit === 'align') return <aside id="align-editor-assistant" hidden={!mobileAssistantOpen} aria-label="AI 写作助手" className={`assistant-panel assistant-panel-align ${mobileAssistantOpen ? 'mobile-visible' : ''}`} style={{ width: assistantWidth }} data-assistant-layout="review-inspector">
    <div className="assistant-head"><strong>AI 写作助手</strong><button type="button" className="icon-quiet" aria-label="关闭助手面板" onClick={() => { setMobileAssistantOpen(false); window.document.querySelector<HTMLButtonElement>('.align-assistant-toggle')?.focus() }}>×</button></div>
    <div className="assistant-tabs assistant-tabs-align">{tabControls}</div>{statusFeedback}
    {rewritePreview && <div>
      <p className="align-rewrite-source">本次改写原文 <q>{rewritePreview.original.length > 100 ? `${rewritePreview.original.slice(0, 100)}…` : rewritePreview.original}</q></p>
      {rewritePreview.generated && <p className="align-rewrite-stream">{rewritePreview.generated}</p>}
    </div>}
    {body}
    <div className="assistant-resize"><label htmlFor="assistant-width">助手宽度</label><input id="assistant-width" type="range" min="300" max="460" step="20" value={assistantWidth} onChange={(event) => setAssistantWidth(Number(event.target.value))} /></div>
  </aside>
  if (kit === 'daisy') return <aside aria-label="AI 写作助手" className={`assistant-panel assistant-panel-daisy ${mobileAssistantOpen ? 'mobile-visible' : ''}`} style={{ width: assistantWidth }} data-assistant-layout="daisy-drawer"><div className="collapse collapse-arrow assistant-collapse"><input type="checkbox" aria-label="展开 AI 协作面板" defaultChecked /><div className="collapse-title">AI 协作面板</div><div className="collapse-content">{header}</div></div><div className="assistant-tabs assistant-tabs-daisy-wrap">{tabControls}</div>{statusFeedback}{body}<div className="assistant-resize"><label htmlFor="assistant-width">面板宽度</label><input id="assistant-width" type="range" min="300" max="460" step="20" value={assistantWidth} onChange={(event) => setAssistantWidth(Number(event.target.value))} /></div></aside>
  return null
}

const heroAssistantBreakpoint = '(max-width: 850px)'

function HeroEditorAssistant({
  document, projects, mobileAssistantOpen, assistantTab, setAssistantTab, selectedText, heroRewrite,
  messages, message, setMessage, busy, aiStatus, aiError, canCancelAi, cancelAi, sendMessage, runRewrite,
  generateSummary, generateSeo, reviewArticle, onCloseHero, onBackFromHeroReview, onRetryHero, onApplySuggestion,
}: AssistantPanelProps) {
  const [compact, setCompact] = useState(() => window.matchMedia(heroAssistantBreakpoint).matches)
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const rewriteStatus = heroRewrite?.status

  useEffect(() => {
    const media = window.matchMedia(heroAssistantBreakpoint)
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const sheet = dialog.current
    if (!sheet) return
    if (mobileAssistantOpen && !sheet.open) sheet.showModal()
    if (!mobileAssistantOpen && sheet.open) sheet.close()
  }, [compact, mobileAssistantOpen])

  useEffect(() => {
    if (!rewriteStatus || rewriteStatus === 'stale' || assistantTab !== 'assistant' || (compact && !mobileAssistantOpen)) return
    const panel = card.current
    const active = globalThis.document.activeElement
    if (panel?.contains(active) || active === globalThis.document.body) {
      panel?.querySelector<HTMLElement>('.hero-rewrite-title')?.focus({ preventScroll: true })
    }
  }, [rewriteStatus, assistantTab, compact, mobileAssistantOpen])

  const project = projects.find((item) => item.id === document.projectId)
  const statusLabel = aiStatus === 'failed' ? aiError : aiStatus === 'cancelled' ? '已取消生成' : busy ? '正在生成…' : aiStatus === 'completed' ? '已完成' : ''
  const content = <HeroCard ref={card} className="assistant-card-heroui">
    <HeroCard.Header className="hero-assistant-heading">
      <HeroCard.Title id="hero-editor-assistant-title">AI 写作助手</HeroCard.Title>
      {compact && <HeroButton isIconOnly variant="tertiary" aria-label="关闭助手面板" onPress={onCloseHero}><X size={18} /></HeroButton>}
    </HeroCard.Header>
    <HeroCard.Content className="hero-assistant-content">
      <HeroTabs className="assistant-tabs-heroui" selectedKey={assistantTab}
        onSelectionChange={(key) => setAssistantTab(key === 'context' ? 'context' : 'assistant')}>
        <HeroTabs.ListContainer>
          <HeroTabs.List aria-label="助手视图">
            <HeroTabs.Tab id="assistant">助手<HeroTabs.Indicator /></HeroTabs.Tab>
            <HeroTabs.Tab id="context">上下文<HeroTabs.Indicator /></HeroTabs.Tab>
          </HeroTabs.List>
        </HeroTabs.ListContainer>
        <HeroTabs.Panel id="assistant">
          {heroRewrite ? <HeroRewriteReview state={heroRewrite} onBack={onBackFromHeroReview}
            onRetry={onRetryHero} onCancel={cancelAi} onApply={onApplySuggestion} /> : <>
            <div className="hero-assistant-selection">
              <p>{selectedText.trim() ? `已选 ${selectedText.length} 字` : '在正文选中文字即可改写'}</p>
              <HeroButton size="sm" variant="primary" isDisabled={busy || !selectedText.trim()} onPress={runRewrite}>改写选中内容</HeroButton>
            </div>
            <AssistantActionDeck kit="heroui" actions={[
              { label: '生成文章摘要', icon: <ScanText size={15} />, onClick: generateSummary, disabled: busy },
              { label: '生成 SEO 描述', icon: <MessageSquareText size={15} />, onClick: generateSeo, disabled: busy },
              { label: '检查文章逻辑', icon: <Check size={15} />, onClick: reviewArticle, disabled: busy },
            ]} />
            {statusLabel && <div className="assistant-run-feedback" role="status" data-ai-status={aiStatus}>
              <span>{statusLabel}</span>
              {canCancelAi && <HeroButton size="sm" variant="tertiary" onPress={cancelAi}>取消生成</HeroButton>}
            </div>}
            {messages.length > 0 && <div className="assistant-conversation">
              {messages.map((item, index) => <div key={index} className={`hero-assistant-message ${item.role}`}>
                <strong>{item.role === 'assistant' ? '助手' : '你'}</strong>
                <p>{item.text || '正在生成…'}</p>
              </div>)}
            </div>}
            <form className="hero-assistant-composer" onSubmit={sendMessage}>
              <UiTextarea kit="heroui" aria-label="给 AI 的消息" placeholder="输入问题或编辑要求" rows={2}
                value={message} onChange={(event) => setMessage(event.target.value)} />
              <HeroButton type="submit" size="sm" variant="secondary" isDisabled={!message.trim() || busy}><Send size={14} />发送</HeroButton>
            </form>
          </>}
        </HeroTabs.Panel>
        <HeroTabs.Panel id="context">
          <dl className="hero-assistant-context">
            <div><dt>当前文档</dt><dd>{document.title}</dd></div>
            <div><dt>所属项目</dt><dd>{project?.name ?? '未分类'}</dd></div>
            <div><dt>正文选区</dt><dd>{selectedText || '未选中文字'}</dd></div>
            {document.tags.length > 0 && <div><dt>标签</dt><dd>{document.tags.join('、')}</dd></div>}
          </dl>
        </HeroTabs.Panel>
      </HeroTabs>
    </HeroCard.Content>
  </HeroCard>
  const panelProps = {
    id: 'hero-editor-assistant',
    'aria-labelledby': 'hero-editor-assistant-title',
    'data-assistant-layout': 'heroui-cards',
    className: 'assistant-panel assistant-panel-heroui',
  }
  if (compact) return <dialog {...panelProps} ref={dialog} onCancel={(event) => {
    event.preventDefault()
    onCloseHero()
  }}>{content}</dialog>
  return <aside {...panelProps}>{content}</aside>
}

type AssistantAction = { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean }

function AssistantActionDeck({ kit, actions }: { kit: UiKit; actions: AssistantAction[] }) {
  if (kit === 'coss') return <div className="assistant-actions assistant-actions-coss" data-action-api="coss-command-list">{actions.map((action) => <CossButton key={action.label} variant="ghost" size="sm" className="assistant-action" disabled={action.disabled} onClick={action.onClick}>{action.icon}{action.label}</CossButton>)}</div>
  if (kit === 'align') return <div className="assistant-actions assistant-actions-align" data-action-api="align-review-actions">{actions.map((action) => <AlignButtonRoot key={action.label} variant="neutral" mode="ghost" size="small" className="assistant-action" disabled={action.disabled} onClick={action.onClick}>{action.icon}{action.label}</AlignButtonRoot>)}</div>
  if (kit === 'daisy') return <div className="assistant-actions assistant-actions-daisy" data-action-api="daisy-action-menu">{actions.map((action) => <button key={action.label} className="btn btn-ghost btn-sm assistant-action" disabled={action.disabled} onClick={action.onClick}>{action.icon}{action.label}</button>)}</div>
  return <div className="assistant-actions assistant-actions-heroui" data-action-api="heroui-card-actions">{actions.map((action) => <HeroButton key={action.label} variant="tertiary" size="sm" className="assistant-action" isDisabled={action.disabled} onPress={action.onClick}>{action.icon}{action.label}</HeroButton>)}</div>
}

function ToolbarButton({ kit, label, children, onClick, active = false, disabled = false }: { kit: UiKit; label: string; children: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean }) {
  if (kit === 'coss') return <CossButton type="button" variant={active ? 'default' : 'ghost'} size="icon-sm" className={`toolbar-button ${active ? 'active' : ''}`} title={label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick}>{children}</CossButton>
  if (kit === 'align') return <AlignButtonRoot type="button" variant={active ? 'primary' : 'neutral'} mode={active ? 'filled' : 'ghost'} size="xsmall" className={`toolbar-button ${active ? 'active' : ''}`} title={label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick}>{children}</AlignButtonRoot>
  if (kit === 'daisy') return <button type="button" className={`btn btn-ghost btn-sm toolbar-button ${active ? 'btn-active active' : ''}`} title={label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick}>{children}<span className="daisy-command-label">{label}</span></button>
  return <HeroTooltip delay={500}>
    <HeroButton type="button" isIconOnly size="sm" variant={active ? 'primary' : 'tertiary'} className={`toolbar-button ${active ? 'active' : ''}`} aria-label={label} aria-pressed={active} isDisabled={disabled} onPress={onClick}>{children}</HeroButton>
    <HeroTooltip.Content placement="top">{label}</HeroTooltip.Content>
  </HeroTooltip>
}
function ContextPanel({ document, projects, kit, selectedText }: { document: PassageDocument; projects: Project[]; kit: UiKit; selectedText: string }) {
  const project = projects.find((item) => item.id === document.projectId)
  return <div className="context-panel"><div><p className="context-label">当前文档</p><strong>{document.title}</strong><p>{project?.name ?? '未分类'} · {document.wordCount.toLocaleString()} 字</p></div><div><p className="context-label">选中文本</p>{selectedText ? <blockquote>{selectedText}</blockquote> : <p className="context-empty">在正文中选择一段文字，AI 将只针对这段内容工作。</p>}</div><div><p className="context-label">文章标签</p><div className="drawer-tags">{document.tags.length ? document.tags.map((tag) => <UiBadge kit={kit} key={tag}>{tag}</UiBadge>) : <span className="context-empty">尚未添加标签</span>}</div></div><div><p className="context-label">协作规则</p><ul><li>AI 修改需经人工接受。</li><li>拒绝建议不改变原文。</li><li>历史快照保存在本地。</li></ul></div></div>
}

function PublishDialog({ kit, title, category, onTitle, onCategory, onClose, onSubmit }: { kit: UiKit; title: string; category: string; onTitle: (value: string) => void; onCategory: (value: string) => void; onClose: () => void; onSubmit: (event: React.FormEvent) => void }) {
  return <DialogShell kit={kit} title="发布文章" description="发布记录会保存到本地已发布列表。" onClose={onClose}><form onSubmit={onSubmit}><label className="form-label">发布标题<UiInput kit={kit} value={title} onChange={(event) => onTitle(event.target.value)} required /></label><label className="form-label">分类<UiSelect kit={kit} value={category} onChange={(event) => onCategory(event.target.value)}><option>产品内容</option><option>品牌观点</option><option>教程</option><option>行业分析</option><option>新闻稿</option></UiSelect></label><p className="publish-note">摘要将使用已保存的文章摘要；尚未生成时会根据正文创建。</p><div className="dialog-actions"><UiButton kit={kit} variant="neutral" onClick={onClose}>取消</UiButton><UiButton kit={kit} variant="primary" type="submit">确认发布</UiButton></div></form></DialogShell>
}

function toMarkdown(node: any, depth = 0): string {
  if (!node) return ''
  const children = (node.content ?? []).map((child: unknown) => toMarkdown(child, depth)).join('')
  if (node.type === 'text') {
    return (node.marks ?? []).reduce((text: string, mark: { type: string; attrs?: Record<string, string> }) => {
      if (mark.type === 'bold') return `**${text}**`
      if (mark.type === 'italic') return `*${text}*`
      if (mark.type === 'strike') return `~~${text}~~`
      if (mark.type === 'code') return `\`${text}\``
      if (mark.type === 'link') return `[${text}](${mark.attrs?.href ?? ''})`
      if (mark.type === 'underline') return `<u>${text}</u>`
      return text
    }, node.text ?? '')
  }
  if (node.type === 'heading') return `${'#'.repeat(node.attrs?.level ?? 1)} ${children.trim()}\n\n`
  if (node.type === 'paragraph') return `${children.trim()}\n\n`
  if (node.type === 'bulletList' || node.type === 'orderedList') return `${children}\n`
  if (node.type === 'listItem') return `${'  '.repeat(depth)}${node.attrs?.start ?? '- '}${children.trim()}\n`
  if (node.type === 'blockquote') return children.split('\n').filter(Boolean).map((line: string) => `> ${line}\n`).join('') + '\n'
  if (node.type === 'codeBlock') return `\`\`\`\n${children.trim()}\n\`\`\`\n\n`
  if (node.type === 'horizontalRule') return '---\n\n'
  if (node.type === 'image') return `![${node.attrs?.alt ?? ''}](${node.attrs?.src ?? ''})\n\n`
  if (node.type === 'hardBreak') return '\n'
  if (node.type === 'table') return children + '\n'
  if (node.type === 'tableRow') return `| ${children.trim().replace(/\n/g, ' | ')} |\n`
  if (node.type === 'tableCell' || node.type === 'tableHeader') return `${children.trim()} |`
  return children
}

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char) }
function HistoryIcon() { return <span className="history-icon">↺</span> }
