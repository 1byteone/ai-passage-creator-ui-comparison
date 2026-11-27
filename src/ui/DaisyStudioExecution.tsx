import { useEffect, useRef } from 'react'
import { AlertCircle, Check, ChevronLeft, ChevronRight, LoaderCircle, Pause, Play, RotateCcw, X } from 'lucide-react'
import type { AgentRun, AgentStep, PassageDocument } from '../lib/types'
import { formatAgentName } from '../lib/utils'
import { AgentRunSteps } from './AgentRunSteps'
import { UiButton, UiCard } from './primitives'
import './daisy-studio-execution.css'

export type StudioRunState = 'idle' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'

type DaisyStudioExecutionProps = {
  title: string
  sectionCount: number
  run: AgentRun | null
  state: StudioRunState
  steps: AgentStep[]
  result?: PassageDocument
  saving: boolean
  cancelling: boolean
  error: string
  onRun: () => void
  onPauseOrResume: () => void
  onCancel: () => void
  onBack: () => void
  onOpen: (document: PassageDocument) => void
  onOpenRun: (id: string) => void
}

export function DaisyStudioExecution({
  title, sectionCount, run, state, steps, result, saving, cancelling, error,
  onRun, onPauseOrResume, onCancel, onBack, onOpen, onOpenRun,
}: DaisyStudioExecutionProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const primaryAction = useRef<HTMLButtonElement>(null)
  useEffect(() => { heading.current?.focus() }, [])

  const active = state === 'running' || state === 'paused'
  const progress = run?.progress ?? 0
  const activeStep = steps.find((step) => step.status === 'running') ?? steps.find((step) => step.status === 'pending')
  const activeStepName = activeStep ? formatAgentName(activeStep.name) : ''
  const stepDetails = state === 'paused'
    ? steps.map((step) => step.status === 'running' ? { ...step, status: 'paused' as const } : step)
    : steps
  const failed = state === 'failed'
  const completed = state === 'completed'
  const blocked = saving || cancelling || (completed && !result)
  const retry = failed || state === 'cancelled'
  const primary = completed
    ? { label: '打开编辑器', Icon: ChevronRight, run: () => { if (result) onOpen(result) } }
    : active
      ? { label: state === 'paused' ? '继续' : '暂停', Icon: state === 'paused' ? Play : Pause, run: onPauseOrResume }
      : { label: retry ? '重新执行' : '执行工作流', Icon: retry ? RotateCcw : Play, run: onRun }
  const status = cancelling ? '正在取消工作流…'
    : saving ? '正在保存正文…'
    : state === 'running' ? (activeStepName ? `正在执行 · ${activeStepName}` : '正在准备工作流…')
    : state === 'paused' ? `工作流已暂停 · ${activeStepName}`
    : state === 'cancelled' ? '工作流已取消，已完成步骤保留在记录中。'
    : completed ? '正文已保存至文档'
    : failed ? '' : '等待执行'
  const failedStep = run?.steps.find((step) => step.status === 'failed')

  return <div className="page-stack studio-page studio-page-daisy daisy-studio-execution">
    <header className="daisy-execution-heading">
      <div>
        <p aria-current="step">第 9 步 / 9 · 正文</p>
        <h1 ref={heading} tabIndex={-1}>执行创作工作流</h1>
      </div>
      {!active && <UiButton kit="daisy" variant="ghost" className="daisy-execution-back" onClick={onBack}><ChevronLeft size={16} aria-hidden="true" />返回大纲</UiButton>}
    </header>
    <UiCard kit="daisy" className="daisy-execution-card" aria-label="正文生成">
      <div className="daisy-execution-draft">
        <h2>{title}</h2>
        <p>{completed && result ? `${result.wordCount.toLocaleString()} 字 · v${result.version}` : `${sectionCount} 个大纲章节`}</p>
      </div>

      <div className="daisy-execution-progress">
        <div aria-hidden="true"><span>整体进度</span><strong>{progress}%</strong></div>
        <progress aria-label="整体进度" className="progress progress-primary" max={100} value={progress} />
      </div>

      <div className="daisy-execution-response">
        <div className="daisy-execution-feedback">
          <div role="status" className="daisy-execution-status">
            {!failed && <>{completed ? <Check size={17} aria-hidden="true" /> : state === 'running' && !cancelling && <LoaderCircle size={17} className="daisy-execution-spinner" aria-hidden="true" />}<span>{status}</span></>}
          </div>
          {(failed || error) && <div role="alert" className="daisy-execution-error">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              {failed && <strong>工作流执行失败{failedStep && ` · ${formatAgentName(failedStep.name)}`}</strong>}
              <p>{error || '请检查大纲后重新执行。'}</p>
            </div>
          </div>}
        </div>
        <div className="daisy-execution-actions">
          <button ref={primaryAction} type="button" className="btn btn-primary" aria-disabled={blocked || undefined} onClick={() => { if (!blocked) primary.run() }}>
            <primary.Icon size={16} aria-hidden="true" />{primary.label}
          </button>
          {active && <UiButton kit="daisy" variant="ghost" size="lg" aria-disabled={blocked || undefined} onClick={() => {
            if (blocked) return
            primaryAction.current?.focus()
            onCancel()
          }}><X size={16} aria-hidden="true" />取消</UiButton>}
          {run && !active && !blocked && <UiButton kit="daisy" variant="ghost" size="lg" onClick={() => onOpenRun(run.id)}>查看本次执行记录</UiButton>}
        </div>
      </div>

      <details className="daisy-execution-logs">
        <summary>智能体步骤与日志<ChevronRight size={16} aria-hidden="true" /></summary>
        <AgentRunSteps key={run?.id ?? 'idle'} kit="daisy" steps={stepDetails} compact />
      </details>
    </UiCard>
  </div>
}
