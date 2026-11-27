import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, Boxes, FileText, Focus, Image as ImageIcon, Link2, LocateFixed, Minus, MousePointer2, Plus, Sparkles, StickyNote, Trash2, WandSparkles } from 'lucide-react'
import { mockAi } from '../lib/mock-ai'
import { useWorkspaceStore } from '../store/workspace'
import type { CanvasNode, PassageDocument, UiKit } from '../lib/types'
import { UiButton, UiInput, UiSelect, UiTextarea } from './primitives'
import { CanvasConversion } from './CanvasConversion'
import { AlignButtonRoot } from '../components/ui/align-button'
import { PageHeading } from './HomeProjects'
import { WorkspaceOverlay } from './WorkspaceOverlay'

const nodeTypes: Array<{ type: CanvasNode['type']; label: string; icon: typeof StickyNote; color: string }> = [
  { type: 'inspiration', label: '灵感', icon: Sparkles, color: 'sage' }, { type: 'text', label: '文字', icon: StickyNote, color: 'paper' }, { type: 'image', label: '图片', icon: ImageIcon, color: 'coral' }, { type: 'outline', label: '大纲', icon: FileText, color: 'blue' }, { type: 'document', label: '文档', icon: FileText, color: 'gold' }, { type: 'ai-result', label: 'AI 结果', icon: WandSparkles, color: 'mint' },
]

function alignCanvasView(stage: HTMLDivElement, nodes: CanvasNode[]) {
  if (nodes.length === 0) return { zoom: 1, offset: { x: 40, y: 24 } }
  const elements = new Map([...stage.querySelectorAll<HTMLElement>('[data-node-id]')].map((element) => [element.dataset.nodeId, element]))
  const left = Math.min(...nodes.map((node) => node.x))
  const top = Math.min(...nodes.map((node) => node.y))
  const right = Math.max(...nodes.map((node) => node.x + (elements.get(node.id)?.offsetWidth ?? 220)))
  const bottom = Math.max(...nodes.map((node) => node.y + (elements.get(node.id)?.offsetHeight ?? 180)))
  const width = right - left
  const height = bottom - top
  const zoom = Math.min(1, Math.max(1, stage.clientWidth - 32) / width, Math.max(1, stage.clientHeight - 32) / height)
  return { zoom, offset: { x: (stage.clientWidth - zoom * width) / 2 - left * zoom, y: (stage.clientHeight - zoom * height) / 2 - top * zoom } }
}

function findCanvasNodePosition(nodes: CanvasNode[], stage: HTMLDivElement | null) {
  const elements = new Map([...stage?.querySelectorAll<HTMLElement>('[data-node-id]') ?? []].map((element) => [element.dataset.nodeId, element]))
  const occupied = nodes.map((node) => ({
    x: node.x,
    y: node.y,
    width: elements.get(node.id)?.offsetWidth ?? 220,
    height: elements.get(node.id)?.offsetHeight ?? 220,
  }))
  const width = 220
  const height = 220
  const gap = 24

  for (let row = 0; row <= nodes.length; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const position = { x: 90 + column * 270, y: 70 + row * 250 }
      const overlaps = occupied.some((node) =>
        position.x < node.x + node.width + gap
        && position.x + width + gap > node.x
        && position.y < node.y + node.height + gap
        && position.y + height + gap > node.y,
      )
      if (!overlaps) return position
    }
  }

  return { x: 90, y: 70 + (nodes.length + 1) * 250 }
}

export function CanvasPage({ kit, documents, onToast, onOpenDocument, onCreated }: { kit: UiKit; documents: PassageDocument[]; onToast: (text: string, tone?: 'success' | 'error') => void; onOpenDocument: (id: string) => void; onCreated: (doc: PassageDocument) => void }) {
  const nodes = useWorkspaceStore((state) => state.canvasNodes)
  const projects = useWorkspaceStore((state) => state.projects)
  const saveStatus = useWorkspaceStore((state) => state.canvasSaveStatus)
  const canvasMaintenance = useWorkspaceStore((state) => state.canvasMaintenance)
  const beforeConversion = useWorkspaceStore((state) => state.waitForCanvasSave)
  const [conversion, setConversion] = useState<CanvasNode[] | null>(null)
  const [nodePicker, setNodePicker] = useState<{ type: CanvasNode['type']; error: string } | null>(null)
  const edges = useWorkspaceStore((state) => state.canvasEdges)
  const [selected, setSelected] = useState<string[]>([])
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 40, y: 24 })
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const dragPosition = useRef<{ x: number; y: number } | null>(null)
  const [pan, setPan] = useState<{ x: number; y: number; originX: number; originY: number } | null>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const hasInitialView = useRef(false)
  const typeLabel = (type: CanvasNode['type']) => nodeTypes.find((item) => item.type === type)?.label ?? type

  const showNodes = (items: CanvasNode[]) => {
    const stage = canvasRef.current
    if (!stage) return
    const view = alignCanvasView(stage, items)
    setZoom(view.zoom)
    setOffset(view.offset)
  }
  useLayoutEffect(() => {
    if (kit !== 'align' || hasInitialView.current || !nodes.length || !canvasRef.current) return
    hasInitialView.current = true
    showNodes(nodes)
  }, [kit, nodes])

  const zoomAlign = (factor: number) => {
    const stage = canvasRef.current
    if (!stage) return
    const nextZoom = Math.max(Math.min(.05, zoom), Math.min(1.4, zoom * factor))
    const centerX = stage.clientWidth / 2
    const centerY = stage.clientHeight / 2
    setOffset({ x: centerX - (centerX - offset.x) * nextZoom / zoom, y: centerY - (centerY - offset.y) * nextZoom / zoom })
    setZoom(nextZoom)
  }

  const currentCanvas = () => {
    const state = useWorkspaceStore.getState()
    const { canvasNodes, canvasEdges } = state.pendingCanvasWrite ?? state
    return { nodes: canvasNodes, edges: canvasEdges }
  }
  const persist = async (nextNodes: CanvasNode[], nextEdges: typeof edges, retainFailedWrite = true) => {
    try {
      await useWorkspaceStore.getState().saveCanvas({ canvasNodes: nextNodes, canvasEdges: nextEdges }, retainFailedWrite)
      return true
    } catch (error) {
      onToast(error instanceof Error ? error.message : '画布保存失败。', 'error')
      return false
    }
  }
  const addNode = async (type: CanvasNode['type'], retainFailedWrite = true) => {
    const current = currentCanvas()
    const position = findCanvasNodePosition(current.nodes, canvasRef.current)
    const item: CanvasNode = { id: crypto.randomUUID(), type, title: `${typeLabel(type)}节点`, body: type === 'outline' ? '背景与问题\n主要观点\n证据与案例\n结论与行动' : '双击文字栏位编辑内容。', ...position, color: nodeTypes.find((row) => row.type === type)?.color ?? 'paper', updatedAt: new Date().toISOString() }
    if (!await persist([...current.nodes, item], current.edges, retainFailedWrite)) return false
    setSelected([item.id])
    return true
  }
  const updateNode = (id: string, patch: Partial<CanvasNode>) => {
    if (useWorkspaceStore.getState().canvasMaintenance) return
    const current = currentCanvas()
    const updatedAt = new Date().toISOString()
    const applyPatch = (node: CanvasNode) => node.id === id ? { ...node, ...patch, updatedAt } : node
    useWorkspaceStore.setState((state) => ({ canvasNodes: state.canvasNodes.map(applyPatch) }))
    void persist(current.nodes.map(applyPatch), current.edges)
  }
  const removeNodes = (ids: string[]) => {
    const current = currentCanvas()
    return persist(current.nodes.filter((node) => !ids.includes(node.id)), current.edges.filter((edge) => !ids.includes(edge.from) && !ids.includes(edge.to)))
  }
  const removeSelected = async () => {
    if (!selected.length) return
    if (!window.confirm(`删除选中的 ${selected.length} 个节点及其连线？`)) return
    if (!await removeNodes(selected)) return
    setSelected([])
    onToast('节点和关联连线已删除。')
  }
  const connectSelected = async () => {
    if (selected.length !== 2) { onToast('请先选中两个节点再创建连线。', 'error'); return }
    const [from, to] = selected
    const current = currentCanvas()
    if (!current.nodes.some((node) => node.id === from) || !current.nodes.some((node) => node.id === to)) return
    if (current.edges.some((edge) => edge.from === from && edge.to === to)) { onToast('这两个节点已存在连线。', 'error'); return }
    const next = [...current.edges, { id: crypto.randomUUID(), from, to, label: '关联' }]
    if (!await persist(current.nodes, next)) return
    onToast('节点连线已保存。')
  }
  const autoLayout = async () => {
    const current = currentCanvas()
    const next = current.nodes.map((node, index) => ({ ...node, x: 80 + (index % 4) * 270, y: 70 + Math.floor(index / 4) * 220, updatedAt: new Date().toISOString() }))
    if (!await persist(next, current.edges)) return
    if (kit === 'align') showNodes(next)
    else {
      setOffset({ x: 36, y: 22 })
      setZoom(1)
    }
    onToast('已按列重排画布节点。')
  }
  const sendSelectionToAi = async () => {
    const current = currentCanvas()
    const selectedNodes = current.nodes.filter((node) => selected.includes(node.id))
    if (!selectedNodes.length) { onToast('请先选中一个或多个节点。', 'error'); return }
    const topic = selectedNodes.map((node) => `${node.title}：${node.body}`).join('；')
    const generated = mockAi.generateTitles({ topic, type: '观点文章', audience: '内容团队', style: '清晰', length: 'medium' })
    const item: CanvasNode = { id: crypto.randomUUID(), type: 'ai-result', title: 'AI 整理结果', body: generated.map((title) => title.title).join('\n'), x: Math.max(...selectedNodes.map((node) => node.x)) + 300, y: Math.min(...selectedNodes.map((node) => node.y)), color: 'mint', updatedAt: new Date().toISOString() }
    if (!await persist([...current.nodes, item], [...current.edges, ...selectedNodes.map((node) => ({ id: crypto.randomUUID(), from: node.id, to: item.id, label: 'AI 整理' }))])) return
    setSelected([item.id])
    onToast('AI 已根据所选节点生成可编辑结果。')
  }
  const handlePointerMove = (event: React.PointerEvent) => {
    if (drag) {
      const bounds = canvasRef.current?.getBoundingClientRect()
      if (!bounds) return
      const x = (event.clientX - bounds.left - offset.x) / zoom - drag.dx
      const y = (event.clientY - bounds.top - offset.y) / zoom - drag.dy
      dragPosition.current = { x, y }
      useWorkspaceStore.setState((state) => ({ canvasNodes: state.canvasNodes.map((node) => node.id === drag.id ? { ...node, x, y } : node) }))
    } else if (pan) setOffset({ x: pan.originX + event.clientX - pan.x, y: pan.originY + event.clientY - pan.y })
  }
  const finishPointer = () => {
    if (drag && dragPosition.current) updateNode(drag.id, dragPosition.current)
    dragPosition.current = null
    setDrag(null)
    setPan(null)
  }
  const selectedNodes = selected.flatMap((id) => nodes.filter((node) => node.id === id))
  const nodeBounds = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  if (canvasMaintenance) return <div className="page-stack canvas-page"><h1>创作画布</h1><p role="status">正在更新画布…</p></div>
  const saving = saveStatus === 'saving'
  const nodeTools = <div className="canvas-node-tools">{nodeTypes.map(({ type, label, icon: Icon }) => <button key={type} onClick={() => addNode(type)} title={`新增${label}节点`}><Icon size={15} /><span>{label}</span></button>)}</div>
  const canvasActions = <div className="canvas-actions"><button aria-label="所选节点连线" title="选中两个节点后连线" onClick={connectSelected}><Link2 size={15} />连线</button><button disabled={!selected.length} onClick={sendSelectionToAi}><Sparkles size={15} />发送给 AI</button><button disabled={!selected.length} aria-label="删除选中节点" title="删除选中节点" onClick={removeSelected}><Trash2 size={15} /></button><span className="canvas-separator" /><button aria-label="缩小" onClick={() => setZoom((value) => Math.max(.55, value - .1))}><Minus size={15} /></button><span className="zoom-value">{Math.round(zoom * 100)}%</span><button aria-label="放大" onClick={() => setZoom((value) => Math.min(1.4, value + .1))}><Plus size={15} /></button><button aria-label="重置缩放" onClick={() => { setZoom(1); setOffset({ x: 40, y: 24 }) }}><MousePointer2 size={15} /></button></div>
  const canvasToolbar = kit === 'coss'
    ? <div className="canvas-toolbar-groups"><div className="canvas-tool-group"><span className="canvas-tool-label">节点</span>{nodeTools}</div><div className="canvas-tool-group"><span className="canvas-tool-label">画布</span>{canvasActions}</div></div>
    : kit === 'align'
      ? <div className="align-canvas-commands">
        <div role="group" aria-label="节点操作">
          <AlignButtonRoot type="button" size="small" variant="neutral" mode="ghost" disabled={selected.length !== 2 || saving} onClick={connectSelected}><Link2 size={15} aria-hidden="true" />连线</AlignButtonRoot>
          <AlignButtonRoot type="button" size="small" variant="neutral" mode="ghost" disabled={!selected.length || saving} onClick={sendSelectionToAi}><Sparkles size={15} aria-hidden="true" />发送给 AI</AlignButtonRoot>
          <AlignButtonRoot type="button" size="small" variant="error" mode="ghost" disabled={!selected.length || saving} aria-label="删除选中节点" onClick={removeSelected}><Trash2 size={15} aria-hidden="true" /></AlignButtonRoot>
        </div>
        <div role="group" aria-label="画布缩放">
          <AlignButtonRoot type="button" size="small" variant="neutral" mode="ghost" aria-label="缩小" disabled={zoom <= .05} onClick={() => zoomAlign(1 / 1.25)}><Minus size={15} aria-hidden="true" /></AlignButtonRoot>
          <span className="zoom-value">{Math.round(zoom * 100)}%</span>
          <AlignButtonRoot type="button" size="small" variant="neutral" mode="ghost" aria-label="放大" disabled={zoom >= 1.4} onClick={() => zoomAlign(1.25)}><Plus size={15} aria-hidden="true" /></AlignButtonRoot>
          <AlignButtonRoot type="button" size="small" variant="neutral" mode="ghost" disabled={!nodes.length} onClick={() => showNodes(nodes)}><Focus size={15} aria-hidden="true" />查看全图</AlignButtonRoot>
        </div>
      </div>
      : kit === 'daisy'
        ? <div className="canvas-toolbar-daisy"><div className="join">{nodeTools}</div><div className="join">{canvasActions}</div></div>
        : <div className="canvas-toolbar-hero"><div className="canvas-hero-node-grid">{nodeTypes.map(({ type, label, icon: Icon }) => <button key={type} onClick={() => addNode(type)}><Icon size={15} /><span>{label}</span></button>)}</div><div className="canvas-hero-actions">{canvasActions}</div></div>

  return <div className={`page-stack canvas-page canvas-page-${kit}`}><PageHeading eyebrow={kit === 'align' ? '' : '创作画布'} title="创作画布" description={kit === 'align' ? '' : '把灵感、大纲和正式文章放在同一张可持久化的画布上。'} actions={<><UiButton kit={kit} variant="neutral" disabled={kit === 'align' && saving} onClick={autoLayout}><Boxes size={14} />自动布局</UiButton>{kit === 'align'
    ? <AlignButtonRoot type="button" variant="primary" mode="filled" disabled={saveStatus !== 'saved'} aria-haspopup="dialog" onClick={() => setNodePicker({ type: 'text', error: '' })}><Plus size={14} aria-hidden="true" />新增节点</AlignButtonRoot>
    : <UiButton kit={kit} variant="primary" onClick={() => addNode('text')}><Plus size={14} />新增节点</UiButton>}</>} />
    <div className={`canvas-toolbar canvas-toolbar-${kit}`}>{canvasToolbar}</div>
    {kit === 'coss' && <section className="coss-canvas-selection" aria-labelledby="coss-canvas-selection-title">
      <div className="coss-canvas-selection-header">
        <h2 id="coss-canvas-selection-title">节点选集</h2>
        <p>{selectedNodes.length} 个节点已选中</p>
      </div>
      <ul className="coss-canvas-selection-list">{nodes.map((node) => <li key={node.id}>
        <label>
          <input type="checkbox" checked={selected.includes(node.id)} onChange={(event) => {
            const checked = event.currentTarget.checked
            setSelected((items) => checked ? [...items, node.id] : items.filter((id) => id !== node.id))
          }} />
          <span>{node.title || '未命名节点'}</span>
        </label>
      </li>)}</ul>
      <UiButton kit="coss" variant="primary" size="sm" aria-haspopup="dialog" disabled={!selectedNodes.length || saveStatus !== 'saved'} onClick={() => setConversion(selectedNodes)}>
        <ArrowDownToLine size={14} aria-hidden="true" />转换成文章
      </UiButton>
    </section>}
    <div className={kit === 'align' ? 'align-canvas-workarea' : undefined}><div ref={canvasRef} className="canvas-stage" tabIndex={kit === 'align' ? -1 : undefined} role={kit === 'align' ? 'region' : undefined} aria-label={kit === 'align' ? '节点画布' : undefined} onPointerMove={handlePointerMove} onPointerUp={finishPointer} onPointerLeave={finishPointer} onPointerCancel={finishPointer} onWheel={(event) => { if (event.ctrlKey || event.metaKey) { if (kit === 'align') zoomAlign(event.deltaY > 0 ? 1 / 1.1 : 1.1); else setZoom((value) => Math.max(.55, Math.min(1.4, value - Math.sign(event.deltaY) * .04))) } }} onPointerDown={(event) => { if (!(event.target as Element).closest('.canvas-node')) setPan({ x: event.clientX, y: event.clientY, originX: offset.x, originY: offset.y }) }}>
      <div className="canvas-grid" />
      <div className="canvas-world" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}>
        <svg className="canvas-edges" width="3000" height="2000" aria-label="节点连线">{edges.map((edge) => { const from = nodeBounds.get(edge.from); const to = nodeBounds.get(edge.to); if (!from || !to) return null; const x1 = from.x + 220; const y1 = from.y + 85; const x2 = to.x; const y2 = to.y + 85; const middle = (x1 + x2) / 2; return <g key={edge.id}><path d={`M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`} /><text x={middle} y={(y1 + y2) / 2 - 8}>{edge.label}</text></g> })}</svg>
        {nodes.map((node) => {
          const type = nodeTypes.find((item) => item.type === node.type)!
          const Icon = type.icon
          return <article key={node.id} data-node-id={node.id} className={`canvas-node node-${node.color} ${selected.includes(node.id) ? 'selected' : ''}`} style={{ left: node.x, top: node.y }} onClick={(event) => { if ((event as React.MouseEvent).metaKey || (event as React.MouseEvent).ctrlKey) setSelected((items) => items.includes(node.id) ? items.filter((id) => id !== node.id) : [...items, node.id]); else setSelected([node.id]) }} onPointerDown={(event) => { event.stopPropagation(); const bounds = canvasRef.current?.getBoundingClientRect(); if (!bounds || event.ctrlKey || event.metaKey) return; setDrag({ id: node.id, dx: (event.clientX - bounds.left - offset.x) / zoom - node.x, dy: (event.clientY - bounds.top - offset.y) / zoom - node.y }) }}>
            <div className="canvas-node-head"><span><Icon size={14} />{type.label}</span><button title="删除节点" aria-label={`删除${node.title}`} onPointerDown={(event) => event.stopPropagation()} onClick={async () => {
              if (!window.confirm(`删除「${node.title}」及其连线？`)) return
              if (await removeNodes([node.id])) setSelected((items) => items.filter((id) => id !== node.id))
            }}><Trash2 size={13} /></button></div>
            <UiInput kit={kit} aria-label={`${node.title}标题`} value={node.title} onChange={(event) => updateNode(node.id, { title: event.target.value })} onPointerDown={(event) => event.stopPropagation()} />
            <UiTextarea kit={kit} aria-label={`${node.title}内容`} rows={3} value={node.body} onChange={(event) => updateNode(node.id, { body: event.target.value })} onPointerDown={(event) => event.stopPropagation()} />
            {node.documentId && !documents.some((doc) => doc.id === node.documentId) && <small>关联文档已删除</small>}
            {node.documentId && documents.some((doc) => doc.id === node.documentId) && <button className="canvas-document-link" onPointerDown={(event) => event.stopPropagation()} onClick={() => onOpenDocument(node.documentId!)}><FileText size={13} />打开关联文档</button>}
            {kit !== 'align' && node.type === 'outline' && <button className="canvas-document-link" onPointerDown={(event) => event.stopPropagation()} onClick={() => setConversion([node])}><ArrowDownToLine size={13} />转换成文章</button>}
          </article>
        })}
      </div>
      {kit !== 'align' && <div className="canvas-selection-info">{kit === 'coss' || !selected.length ? '点击选择节点 · Ctrl/Cmd 点击多选 · 拖动画布空白处平移' : `${selected.length} 个节点已选中`}</div>}
    </div>
    {kit === 'align' && <aside className="align-canvas-selection" aria-label="画布选集">
      <h2>画布选集</h2>
      <p>{selectedNodes.length ? `所选 ${selectedNodes.length} 个节点将按勾选顺序转稿。` : '选择节点，整理需要写入稿件的内容。'}</p>
      <ul>{nodes.map((node) => <li key={node.id}><label>
        <input type="checkbox" checked={selected.includes(node.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, node.id] : selected.filter((id) => id !== node.id))} />
        <span>{node.title || '未命名节点'}<small>{typeLabel(node.type)}</small></span>
      </label><AlignButtonRoot type="button" variant="neutral" mode="ghost" size="xsmall" aria-label={`定位 ${node.title || '未命名节点'}`} title="定位节点" onClick={() => {
        showNodes([node])
        canvasRef.current?.focus({ preventScroll: true })
        canvasRef.current?.scrollIntoView({ block: 'nearest' })
      }}><LocateFixed size={15} aria-hidden="true" /></AlignButtonRoot></li>)}</ul>
      <AlignButtonRoot type="button" variant="primary" mode="filled" disabled={!selectedNodes.length || saveStatus === 'saving'} onClick={() => setConversion(selectedNodes)}><ArrowDownToLine size={15} />转换成文章</AlignButtonRoot>
    </aside>}
    </div>
    <div className="canvas-footer"><span>{nodes.length} 个节点 · {edges.length} 条连线</span><span role="status">{saveStatus === 'saving' ? '正在保存画布…' : saveStatus === 'failed' ? '画布保存失败' : '画布已保存'}</span>{saveStatus === 'failed' && <UiButton kit={kit} size="sm" onClick={() => { const write = useWorkspaceStore.getState().pendingCanvasWrite; if (write) void persist(write.canvasNodes, write.canvasEdges) }}>重试保存画布</UiButton>}</div>
    {nodePicker && <WorkspaceOverlay kit="align" title="新增节点" kind="preview" onClose={() => { if (!saving) setNodePicker(null) }}>
      <form className="align-canvas-node-form" onSubmit={async (event) => {
        event.preventDefault()
        if (useWorkspaceStore.getState().pendingCanvasWrite) return
        setNodePicker({ ...nodePicker, error: '' })
        if (await addNode(nodePicker.type, false)) setNodePicker(null)
        else setNodePicker({ ...nodePicker, error: '节点保存失败，请重试。' })
      }}>
        <label className="form-label">节点类型<UiSelect kit="align" value={nodePicker.type} disabled={saving} onChange={(event) => {
          const type = nodeTypes.find((item) => item.type === event.target.value)?.type
          if (type) setNodePicker({ type, error: '' })
        }}>{nodeTypes.map(({ type, label }) => <option key={type} value={type}>{label}</option>)}</UiSelect></label>
        {nodePicker.error && <p className="form-error" role="alert">{nodePicker.error}</p>}
        <div className="align-canvas-node-actions">
          <AlignButtonRoot type="button" variant="neutral" mode="ghost" disabled={saving} onClick={() => setNodePicker(null)}>取消</AlignButtonRoot>
          <AlignButtonRoot type="submit" variant="primary" mode="filled" disabled={saving}>{saving ? '正在保存…' : '创建节点'}</AlignButtonRoot>
        </div>
      </form>
    </WorkspaceOverlay>}
    {conversion && <CanvasConversion kit={kit} nodes={conversion} projects={projects} onClose={() => setConversion(null)} beforeSave={beforeConversion} onCreated={({ document: doc, version }) => {
      setConversion(null)
      useWorkspaceStore.setState((state) => ({ documents: [doc, ...state.documents], versions: [version, ...state.versions] }))
      onCreated(doc)
      onToast('已在所选项目中创建稿件。')
    }} />}
  </div>
}
