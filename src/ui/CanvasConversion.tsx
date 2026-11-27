import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { workspaceService } from '../lib/services'
import type { CanvasNode, DocumentVersion, PassageDocument, Project, UiKit } from '../lib/types'
import { AlignButtonRoot } from '../components/ui/align-button'
import { AlignInput } from '../components/ui/align-input'
import { DialogShell } from './Dialogs'
import { UiButton, UiInput, UiSelect, UiTextarea } from './primitives'

export function CanvasConversion({ nodes, projects, kit, onClose, beforeSave, onCreated }: {
  nodes: CanvasNode[]
  projects: Project[]
  kit: UiKit
  onClose: () => void
  beforeSave: () => Promise<void>
  onCreated: (created: { document: PassageDocument; version: DocumentVersion }) => void
}) {
  const [title, setTitle] = useState(nodes[0]?.title ?? '')
  const [projectId, setProjectId] = useState('')
  const [sections, setSections] = useState(() => nodes.map((node) => ({ id: node.id, title: node.title, body: node.body })))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const move = (index: number, offset: number) => setSections((items) => {
    const next = [...items]
    const target = index + offset
    if (target < 0 || target >= next.length) return items
    ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })
  const patch = (id: string, update: Partial<{ title: string; body: string }>) =>
    setSections((items) => items.map((item) => item.id === id ? { ...item, ...update } : item))
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await beforeSave()
      const created = await workspaceService.createCanvasDocument({ projectId, title, sections })
      onCreated(created)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '转稿失败，请重试。')
    } finally {
      setSaving(false)
    }
  }
  const titleProps = { value: title, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setTitle(event.target.value), required: true, maxLength: 120 }
  return <DialogShell kit={kit} title="转为项目稿件" description="确认项目和章节顺序。每个节点的文字将写入稿件，初始版本随稿件保存。" onClose={() => { if (!saving) onClose() }}>
    <form onSubmit={save} className="canvas-conversion-form" aria-busy={saving}>
      <div className="canvas-conversion-scroll">
        <fieldset className="canvas-conversion-fields" disabled={saving}>
        <label className="form-label">文章标题{kit === 'align' ? <AlignInput {...titleProps} /> : <UiInput kit={kit} {...titleProps} />}</label>
        <label className="form-label">所属项目<UiSelect kit={kit} value={projectId} required onChange={(event) => setProjectId(event.target.value)}>
          <option value="">选择一个项目</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </UiSelect></label>
        {projects.length === 0 && <p className="form-error">请先在「我的项目」中创建项目。</p>}
        <ol className="canvas-conversion-sections">{sections.map((section, index) => <li key={section.id}>
          <div className="canvas-conversion-ordinal"><strong>第 {index + 1} 节</strong><div>
            <button type="button" className="icon-quiet" aria-label={`上移第 ${index + 1} 节`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
            <button type="button" className="icon-quiet" aria-label={`下移第 ${index + 1} 节`} disabled={index === sections.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
          </div></div>
          <UiInput kit={kit} aria-label={`第 ${index + 1} 节标题`} required value={section.title} onChange={(event) => patch(section.id, { title: event.target.value })} />
          <UiTextarea kit={kit} aria-label={`第 ${index + 1} 节内容`} required rows={3} value={section.body} onChange={(event) => patch(section.id, { body: event.target.value })} />
        </li>)}</ol>
        </fieldset>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="dialog-actions">
        <UiButton kit={kit} onClick={onClose} disabled={saving}>取消</UiButton>
        {kit === 'align'
          ? <AlignButtonRoot type="submit" variant="primary" mode="filled" disabled={saving || !projects.length}>{saving ? '正在保存…' : '创建并打开稿件'}</AlignButtonRoot>
          : <UiButton kit={kit} type="submit" variant="primary" disabled={saving || !projects.length}>{saving ? '正在保存…' : '创建并打开稿件'}</UiButton>}
      </div>
    </form>
  </DialogShell>
}
