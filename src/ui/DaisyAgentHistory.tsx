import { ChevronRight, FileText, RotateCcw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { collectText } from '../lib/mock-ai'
import type { AgentRun, AgentStep, PassageDocument } from '../lib/types'
import { describeRunInterruption, formatAgentName, formatAgentStatus, formatDate } from '../lib/utils'

function stepResult(step: AgentStep) {
  if (step.status === 'skipped') return undefined
  if (!step.output) return step.log.at(-1) || '尚无输出'
  try {
    const output = JSON.parse(step.output) as {
      topic?: string
      title?: string
      brief?: { audience?: string; type?: string }
      outline?: { title: string }[]
      content?: unknown
      review?: { checks?: { label: string; detail: string }[] }
    }
    if (Array.isArray(output.review?.checks)) return output.review.checks.map(({ label, detail }) => `${label}：${detail}`).join('\n')
    if (output.content) {
      const text = collectText(output.content)
      return text.length > 160 ? `${text.slice(0, 160)}…` : text || output.title
    }
    if (Array.isArray(output.outline)) return output.outline.map(({ title }) => title).filter(Boolean).join('\n')
    if (output.brief?.audience && !output.title) return `${output.brief.type || '文章'}，面向${output.brief.audience}。`
    return output.title || output.topic || step.output
  } catch {
    return step.output.startsWith('稿件已保存 · ') ? '稿件已保存。' : step.output
  }
}

function readablePayload(value: string) {
  try { return JSON.stringify(JSON.parse(value), null, 2) }
  catch { return value }
}

export function DaisyAgentHistory({ runs, documents, expandedId, initialRunId, onToggle, onRetry, onOpenDocument }: {
  runs: AgentRun[]
  documents: PassageDocument[]
  expandedId: string | null
  initialRunId?: string
  onToggle: (id: string) => void
  onRetry: (run: AgentRun) => void
  onOpenDocument: (id: string) => void
}) {
  const requestedRun = useRef<HTMLButtonElement>(null)
  useEffect(() => { requestedRun.current?.focus() }, [initialRunId])

  return <section className="agent-daisy-board" aria-label="运行记录">
    {runs.map((run) => {
      const expanded = expandedId === run.id
      const document = documents.find(({ id }) => id === run.documentId)
      const failedStep = run.steps.find(({ status }) => status === 'failed')
      const failure = failedStep?.log.at(-1) || failedStep?.output
      const interruption = describeRunInterruption(run)
      const canRetry = run.status === 'failed' || run.status === 'cancelled'
      const completed = run.steps.filter(({ status }) => status === 'completed').length
      const panelId = `agent-run-${run.id}`
      return <div className={`collapse collapse-arrow ${expanded ? 'collapse-open' : 'collapse-close'}`} key={run.id}>
        <button ref={run.id === initialRunId ? requestedRun : undefined} type="button" className="collapse-title agent-daisy-run-toggle" aria-expanded={expanded} aria-controls={panelId} onClick={() => onToggle(run.id)}>
          <strong>{run.topic}</strong>
          <span className="agent-daisy-run-labels"><span className="agent-daisy-status" data-status={run.status}>{interruption ? '已中断' : formatAgentStatus(run.status)}</span><time dateTime={run.updatedAt}>{formatDate(run.updatedAt, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></span>
        </button>
        <div className="collapse-content" id={panelId}>
          {expanded && <>
            <div className="agent-daisy-run-meta">
              <span>已完成 {completed} / {run.steps.length} 步</span>
            </div>
            {failedStep && <div className="agent-daisy-outcome">
              <strong className="agent-daisy-status" data-status="failed">失败步骤：{formatAgentName(failedStep.name)}</strong>
              {failure && <p className="agent-daisy-result">{failure}</p>}
            </div>}
            {interruption && <p className="agent-daisy-result agent-daisy-outcome">{interruption}</p>}
            <div className="agent-daisy-run-actions">
              {canRetry && <button type="button" className="btn btn-sm btn-soft btn-primary" onClick={() => onRetry(run)}><RotateCcw size={14} aria-hidden="true" />{run.configuration ? '使用原配置新建' : '使用原主题新建'}</button>}
              {document && <button type="button" className="btn btn-sm btn-ghost" onClick={() => onOpenDocument(document.id)}><FileText size={14} aria-hidden="true" /> 打开关联文档 <ChevronRight size={14} aria-hidden="true" /></button>}
            </div>
            <ol className="steps steps-vertical agent-daisy-steps" role="list" aria-label="执行步骤">
              {run.steps.map((step, index) => {
                const result = stepResult(step)
                return <li key={step.name} className="step" data-status={step.status}>
                  <span className="step-icon" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <div className="agent-daisy-step-copy">
                    <div className="agent-daisy-step-heading">
                      <strong>{formatAgentName(step.name)}</strong>
                      <span className="agent-daisy-step-meta"><span className="agent-daisy-status" data-status={step.status}>{formatAgentStatus(step.status)}</span>{step.durationMs > 0 && <span>{step.durationMs} 毫秒</span>}</span>
                    </div>
                    {result && <p className="agent-daisy-result">{result}</p>}
                    {(step.input || step.output || step.log.length > 0) && <details className="agent-daisy-log">
                      <summary>输入、输出与日志</summary>
                      <dl>
                        <dt>输入</dt><dd><pre>{step.input ? readablePayload(step.input) : '无输入'}</pre></dd>
                        <dt>原始输出</dt><dd><pre>{step.output ? readablePayload(step.output) : '无输出'}</pre></dd>
                        <dt>日志</dt><dd>{step.log.length > 0 ? <ul>{step.log.map((line, logIndex) => <li key={logIndex}>{line}</li>)}</ul> : '无日志'}</dd>
                      </dl>
                    </details>}
                  </div>
                </li>
              })}
            </ol>
          </>}
        </div>
      </div>
    })}
  </section>
}
