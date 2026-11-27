import { useState } from 'react'
import { AlignButtonRoot } from '../components/ui/align-button'
import type { AgentRun, PassageDocument } from '../lib/types'
import { formatAgentName, formatAgentStatus, formatDate } from '../lib/utils'
import { AgentRunSteps } from './AgentRunSteps'

export function AlignRunHistory({ runs, documents, initialRunId, onStart, onRetry, onOpen }: {
  runs: AgentRun[]
  documents: PassageDocument[]
  initialRunId?: string
  onStart: () => void
  onRetry: (run: AgentRun) => void
  onOpen: (id: string) => void
}) {
  const [filter, setFilter] = useState('')
  const [selectedId, setSelectedId] = useState(initialRunId ?? '')
  const visibleRuns = [...runs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).filter((item) => !filter || item.status === filter)
  const selected = visibleRuns.find((item) => item.id === selectedId) ?? visibleRuns[0]
  const document = documents.find((item) => item.id === selected?.documentId)
  const failedStep = selected?.steps.find((item) => item.status === 'failed')
  return <div className="page-stack agent-page agent-page-align align-materials-page">
    <header className="align-materials-heading"><h1>AI 智能体</h1><AlignButtonRoot type="button" variant="primary" mode="filled" onClick={onStart}>发起创作</AlignButtonRoot></header>
    <div className="agent-inspection-board align-materials-board align-runs-board">
      <section className="align-materials-list" aria-label="执行记录"><label className="form-label">运行状态<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">全部状态</option>{['pending', 'running', 'paused', 'completed', 'failed', 'cancelled'].map((status) => <option key={status} value={status}>{formatAgentStatus(status)}</option>)}</select></label>
        {visibleRuns.length ? <ul>{visibleRuns.map((item) => <li key={item.id} data-run-id={item.id} data-run-status={item.status}>
          <button type="button" className="align-materials-select" aria-pressed={selected?.id === item.id} onClick={() => setSelectedId(item.id)}><strong>{item.topic}</strong><small>{formatAgentStatus(item.status)} · {formatDate(item.updatedAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></button>
        </li>)}</ul> : <div className="align-materials-empty"><p>当前没有符合条件的执行记录。</p>{filter && <AlignButtonRoot variant="neutral" mode="stroke" onClick={() => setFilter('')}>查看全部记录</AlignButtonRoot>}</div>}
      </section>
      {selected && <section className="align-materials-preview align-run-details" aria-label="运行详情" data-active-run={selected.id}>
        <h2>{selected.topic}</h2>
        <p>{formatAgentStatus(selected.status)} · {selected.progress}%{failedStep ? ` · ${formatAgentName(failedStep.name)}` : ''}</p>
        {failedStep && <p className="form-error">{failedStep.log.at(-1)}</p>}
        {document && <p>关联文档 · {document.title}</p>}
        <div className="align-materials-actions">
          {document && <AlignButtonRoot type="button" variant="neutral" mode="stroke" onClick={() => onOpen(document.id)}>查看文档</AlignButtonRoot>}
          {['failed', 'cancelled'].includes(selected.status) && <AlignButtonRoot type="button" variant="primary" mode="filled" onClick={() => onRetry(selected)}>{selected.configuration ? '使用原配置新建' : '使用原主题新建'}</AlignButtonRoot>}
        </div>
        <AgentRunSteps key={selected.id} kit="align" steps={selected.steps} />
      </section>}
    </div>
  </div>
}
