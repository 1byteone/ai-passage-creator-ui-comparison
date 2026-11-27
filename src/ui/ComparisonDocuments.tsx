import { ArrowUpRight, FileText, MoreHorizontal, Plus } from 'lucide-react'
import { Card as HeroCard } from '@heroui/react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/coss-table'
import { documentStatusLabels } from '../lib/document-status'
import type { PassageDocument, Project, UiKit } from '../lib/types'
import { formatRelative } from '../lib/utils'
import { UiBadge, UiButton } from './primitives'

const statusColors = {
  draft: 'neutral', editing: 'blue', complete: 'green', published: 'green', archived: 'amber',
} as const

type PreviewProps = {
  kit: UiKit
  name: string
  documents: PassageDocument[]
  projects: Project[]
  onOpen: (document: PassageDocument) => void
  onCreate: () => void
}

export function ComparisonDocuments({ kit, name, documents, projects, onOpen, onCreate, queryState }: PreviewProps & { queryState: 'loading' | 'success' | 'error' }) {
  return <div className={`comparison-documents docs-${kit}`}>
    <div className="comparison-documents-head">
      <UiButton kit={kit} size="sm" variant="primary" onClick={onCreate}><Plus size={14} aria-hidden="true" />新建文章</UiButton>
    </div>
    {queryState !== 'success' ? <p className="comparison-empty">{queryState === 'loading' ? '正在查询文档…' : '暂时无法显示文档'}</p> : documents.length ? <DocumentLayout kit={kit} name={name} documents={documents} projects={projects} onOpen={onOpen} /> : (
      <div className="comparison-empty"><FileText size={19} aria-hidden="true" />没有匹配的文章</div>
    )}
  </div>
}

export function DocumentLayout({ kit, name, documents, projects, onOpen, showDetails = false }: Omit<PreviewProps, 'onCreate'> & { showDetails?: boolean }) {
  const projectName = (document: PassageDocument) => projects.find(({ id }) => id === document.projectId)?.name ?? '未分类'
  const metadata = (document: PassageDocument) => showDetails
    ? `${projectName(document)} · ${document.wordCount.toLocaleString('zh-CN')} 字 · ${formatRelative(document.updatedAt)}`
    : projectName(document)
  const status = (document: PassageDocument) => (
    <UiBadge kit={kit} tone={statusColors[document.status]}>{documentStatusLabels[document.status]}</UiBadge>
  )
  const open = (document: PassageDocument, appearance: 'neutral' | 'ghost' = 'ghost') => (
    <UiButton kit={kit} className="comparison-open-doc" size="sm" variant={appearance} aria-label={showDetails ? `打开 ${document.title} 详情` : `打开文章：${document.title}`} onClick={() => onOpen(document)}>
      {showDetails ? <MoreHorizontal size={16} aria-hidden="true" /> : <ArrowUpRight size={14} aria-hidden="true" />}
    </UiButton>
  )
  const title = (document: PassageDocument) => <>{showDetails && document.favorite && '★ '}{document.title}</>

  return <>
      {kit === 'coss' && <Table aria-label={`${name} 文档表格`} className="comparison-editorial-table">
        <TableHeader><TableRow><TableHead scope="col">文章</TableHead><TableHead scope="col">状态</TableHead><TableHead scope="col"><span className="sr-only">操作</span></TableHead></TableRow></TableHeader>
        <TableBody>{documents.map((document) => <TableRow key={document.id}>
          <TableCell><strong title={document.title}>{title(document)}</strong><small>{metadata(document)}</small></TableCell>
          <TableCell>{status(document)}</TableCell><TableCell>{open(document)}</TableCell>
        </TableRow>)}</TableBody>
      </Table>}
      {kit === 'align' && <ol className="comparison-queue" aria-label={`${name} 文档队列`}>
        {documents.map((document) => <li key={document.id}>
          <FileText size={17} aria-hidden="true" className="comparison-doc-icon" />
          <div className="comparison-doc-meta"><strong title={document.title}>{title(document)}</strong><small>{metadata(document)}</small></div>
          <div className="comparison-queue-footer">{status(document)}{open(document, 'neutral')}</div>
        </li>)}
      </ol>}
      {kit === 'daisy' && <ul className="list comparison-daisy-list" aria-label={`${name} 文档列表`}>
        {documents.map((document) => <li key={document.id} className="list-row">
          <FileText size={17} aria-hidden="true" className="comparison-doc-icon" />
          <div className="comparison-doc-meta"><strong title={document.title}>{title(document)}</strong><small>{metadata(document)}</small></div>
          {open(document)}<div className="list-col-wrap comparison-daisy-status">{status(document)}</div>
        </li>)}
      </ul>}
      {kit === 'heroui' && <div className="comparison-card-stack" aria-label={`${name} 文档卡片`}>
        {documents.map((document) => <HeroCard key={document.id} className="comparison-hero-doc">
          <HeroCard.Header className="comparison-hero-doc-head">
            <div className="comparison-doc-meta">
              <HeroCard.Title title={document.title}>{title(document)}</HeroCard.Title>
              <HeroCard.Description>{metadata(document)}</HeroCard.Description>
            </div>
            {open(document)}
          </HeroCard.Header>
          <HeroCard.Footer className="comparison-hero-doc-footer">{status(document)}</HeroCard.Footer>
        </HeroCard>)}
      </div>}
  </>
}
