import type { JSONContent } from '@tiptap/react'
import type { PassageDocument } from '../lib/types'

function inlineText(node: JSONContent): string {
  if (node.type === 'hardBreak') return ' '
  return node.text ?? node.content?.map(inlineText).join('') ?? ''
}

function firstParagraph(node: JSONContent): string {
  if (node.type === 'paragraph') return inlineText(node).replace(/\s+/g, ' ').trim()
  for (const child of node.content ?? []) {
    const paragraph = firstParagraph(child)
    if (paragraph) return paragraph
  }
  return ''
}

export function AlignDraftExcerpt({ document, className, fullSummary = false }: { document: PassageDocument; className: string; fullSummary?: boolean }) {
  const summary = document.summary?.trim()
  const text = summary || firstParagraph(document.content)
  const characters = Array.from(text)
  const preview = characters.length > 140 && !(fullSummary && summary) ? `${characters.slice(0, 140).join('').trimEnd()}…` : text

  return <div className={className}>
    <h3>{summary ? '摘要' : '正文节选'}</h3>
    <p>{preview || '暂无正文'}</p>
  </div>
}
