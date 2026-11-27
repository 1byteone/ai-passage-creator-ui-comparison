import type { JSONContent } from '@tiptap/react'
import { maybeDelay } from './test-controls'
import type { AgentStep, PassageDocument } from './types'

export interface WritingBrief {
  topic: string
  type: string
  audience: string
  style: string
  length: 'short' | 'medium' | 'long'
  instructions?: string
}

export const mockAi = {
  generateTitles(brief: WritingBrief, variation = 0) {
    const topic = brief.topic.trim() || '内容协作'
    const suffixes = ['：一份编辑团队的实用指南', '如何创建可持续的工作方法', '从真实问题到清晰行动']
    const offset = ((variation % suffixes.length) + suffixes.length) % suffixes.length
    return suffixes.map((_, index) => {
      const angleIndex = (index + offset) % suffixes.length
      return { id: `title-${variation}-${index + 1}`, title: `${topic}${suffixes[angleIndex]}`, angle: ['实务方法', '工作流程', '读者价值'][angleIndex] }
    })
  },
  generateOutline(brief: WritingBrief, title: string) {
    return [
      { id: 'section-1', title: '从读者正在面对的问题开始', brief: `界定「${brief.topic}」的具体情境，说明读者为什么现在需要这份内容。` },
      { id: 'section-2', title: '拆解关键选择与常见误区', brief: `以${brief.audience}能理解的方式，区分事实、判断和仍待确认的部分。` },
      { id: 'section-3', title: '创建可执行的方法', brief: `用${brief.style}语气整理步骤、所需资料与成功判断条件。` },
      { id: 'section-4', title: '说明适用边界与下一步', brief: `回应「${title}」中的承诺，列出限制和读者可以采取的行动。` },
    ]
  },
  generateArticle(brief: WritingBrief, title: string, outline: Array<{ title: string; brief: string }>): JSONContent {
    const instructions = brief.instructions?.trim() ? `创作要求：${brief.instructions.trim()}。` : ''
    const intro = `这篇文章面向${brief.audience}，聚焦于「${brief.topic}」。它以${brief.style}的方式整理可验证的做法，并保留需要编辑确认的边界。${instructions}`
    return {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: intro }] },
        ...outline.flatMap((section, index) => [
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: section.title }] },
            { type: 'paragraph', content: [{ type: 'text', text: `${section.brief} 对「${title}」而言，第一步不是扩大承诺，而是把现有资讯、目标读者和可交付的结果放在同一个上下文中。编辑可以先记录输入条件，再标记哪些结论需要来源支持。` }] },
            { type: 'paragraph', content: [{ type: 'text', text: `在实际工作中，第 ${index + 1} 个环节应留下可供团队检查的依据。当资料不足时，明确提出待确认问题，比用笼统描述填补空白更可靠。完成后再检查结果是否回应了原始任务，以及是否说清楚适用范围。` }] },
        ]),
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '结语：让内容可以被核实和继续使用' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '交付前再次核对来源、结论和行动建议。对不确定的资讯保留标记，对已完成的部分提供清楚入口，让后续编辑能在现有成果上继续工作。' }] },
      ],
    }
  },
  rewrite(text: string, tone = '清晰、直接') {
    const normalized = text.trim().replace(/\s+/g, ' ')
    if (!normalized) return '请先选取一段文字，再提出改写要求。'
    const clean = normalized.replace(/[，,。；;]+$/u, '')
    return `${clean}。这项调整以${tone}呈现，保留原有意思，并让读者更容易辨认其中的具体行动与适用条件。`
  },
  summarize(doc: PassageDocument) {
    const text = collectText(doc.content).replace(/\s+/g, ' ').trim()
    const sentence = text.split(/[。！？]/u).filter(Boolean).slice(0, 2).join('。')
    return sentence ? `${sentence}。` : `${doc.title}：整理主要观点、实践步骤和需要注意的适用边界。`
  },
  review(doc: PassageDocument) {
    const text = collectText(doc.content)
    const checks = [
      { label: '主张与证据', state: text.length > 180 ? '已检查' : '建议补充', detail: text.length > 180 ? '正文包含可进一步核对的说明段落。' : '正文较短，建议补充资料来源或具体案例。' },
      { label: '适用边界', state: /限制|适用|目前|尚未/u.test(text) ? '已提及' : '建议补充', detail: /限制|适用|目前|尚未/u.test(text) ? '内容提及条件或限制。' : '建议标记适用范围与已知限制。' },
      { label: '读者行动', state: /步骤|开始|可以|建议/u.test(text) ? '已提及' : '建议补充', detail: '发布前确认下一步行动明确且可完成。' },
    ]
    return { score: checks.filter((item) => item.state.includes('已')).length, checks }
  },
  async stream(text: string, onChunk: (part: string) => void, signal?: AbortSignal) {
    if (import.meta.env.DEV) await maybeDelay('streamAi', signal)
    const words = text.match(/.{1,12}/gu) ?? [text]
    let output = ''
    for (const word of words) {
      if (signal?.aborted) throw new DOMException('已取消生成', 'AbortError')
      await new Promise((resolve) => window.setTimeout(resolve, 22))
      if (signal?.aborted) throw new DOMException('已取消生成', 'AbortError')
      output += word
      onChunk(output)
    }
    return output
  },
}

export function collectText(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  const node = value as { text?: unknown; content?: unknown }
  const text = typeof node.text === 'string' ? node.text : ''
  const children = Array.isArray(node.content) ? node.content.map(collectText) : []
  return [text, ...children].filter(Boolean).join(' ')
}

export function titleForStep(step: AgentStep, topic: string) {
  if (step.name === 'Topic Agent') return `主题已聚焦：${topic}`
  if (step.name === 'Title Agent') return mockAi.generateTitles({ topic, type: '指南', audience: '内容团队', style: '清晰', length: 'medium' })[0].title
  return step.output
}
