import { useState } from 'react'
import { AlignInput } from '../components/ui/align-input'
import { AlignButtonRoot } from '../components/ui/align-button'
import type { TemplateRecord } from '../lib/types'
import { DialogShell } from './Dialogs'
import { useCompactAlignWorkspace } from './KitChrome'

export function AlignTemplates({ templates, onApply, onFavorite }: {
  templates: TemplateRecord[]
  onApply: (item: TemplateRecord) => void
  onFavorite: (id: string) => Promise<void>
}) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const compact = useCompactAlignWorkspace()
  const filtered = templates.filter((item) => (!category || item.category === category) && [item.title, item.description, item.category].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0]
  const preview = compact ? templates.find((item) => item.id === previewId) : undefined
  const details = (item: TemplateRecord) => <div className="align-template-outline">
    <p>{item.description}</p>
    <h3>章节结构</h3>
    <ol>{item.outline.map((section, index) => <li key={`${index}-${section}`}>{section}</li>)}</ol>
  </div>
  const actions = (item: TemplateRecord) => <div className="align-materials-actions">
    <AlignButtonRoot type="button" variant="neutral" mode="stroke" size="small" aria-pressed={item.favorite} onClick={() => void onFavorite(item.id)}>{item.favorite ? '取消收藏' : '收藏模板'}</AlignButtonRoot>
    <AlignButtonRoot type="button" variant="primary" mode="filled" size="small" onClick={() => onApply(item)}>使用模板</AlignButtonRoot>
  </div>

  return <div className="page-stack library-page library-page-align align-materials-page align-templates"><header className="align-materials-heading"><h1>模板中心</h1></header>
    <div className="library-review-board align-materials-board">
      <section aria-label="模板目录" className="align-materials-list">
        <div className="align-materials-filters"><AlignInput aria-label="搜索模板" placeholder="搜索模板" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select aria-label="模板分类" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">全部分类</option>{[...new Set(templates.map((item) => item.category))].map((item) => <option key={item}>{item}</option>)}</select></div>
        {filtered.length ? <ul>{filtered.map((item) => <li className="library-card" key={item.id} data-template-id={item.id}>
          <button type="button" className="align-materials-select"
            aria-pressed={compact ? undefined : item.id === selected?.id}
            aria-haspopup={compact ? 'dialog' : undefined}
            onClick={() => { setSelectedId(item.id); if (compact) setPreviewId(item.id) }}>
            <strong>{item.title}</strong><small>{item.category}{item.favorite ? ' · 已收藏' : ''}</small>
          </button>
        </li>)}</ul> : <div className="align-materials-empty"><p>没有符合条件的模板。</p><AlignButtonRoot type="button" variant="neutral" mode="stroke" size="small" onClick={() => { setCategory(''); setSearch('') }}>清除筛选</AlignButtonRoot></div>}
      </section>
      {!compact && selected && <aside className="align-materials-preview" aria-label="所选模板">
        <h2>{selected.title}</h2>{details(selected)}{actions(selected)}
      </aside>}
    </div>
    {preview && <DialogShell kit="align" kind="preview" title={preview.title} onClose={() => setPreviewId(null)}>
      {details(preview)}{actions(preview)}
    </DialogShell>}
  </div>
}
