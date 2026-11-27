import { useId, useState } from 'react'
import { Accordion } from '@base-ui/react/accordion'
import { Tabs } from '@heroui/react'
import { Check, ChevronDown, LoaderCircle } from 'lucide-react'
import type { AgentStep, UiKit } from '../lib/types'
import { formatAgentName, formatAgentStatus } from '../lib/utils'
import { collectText } from '../lib/mock-ai'
import { AlignButtonRoot } from '../components/ui/align-button'
import { UiBadge } from './primitives'

export function AgentRunSteps({ kit, steps, compact = false }: { kit: UiKit; steps: AgentStep[]; compact?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null)
  const detailId = useId()
  if (!steps.length) return <p>这条运行记录还没有步骤。</p>
  if (kit === 'coss') {
    return <Accordion.Root multiple className="agent-step-list" data-run-view="coss">
      {steps.map((step, index) => <Accordion.Item key={step.name} className={`agent-step-row status-${step.status}`}>
        <Accordion.Header><Accordion.Trigger className="agent-step-summary"><StepLabel kit={kit} step={step} index={index} /><ChevronDown size={14} /></Accordion.Trigger></Accordion.Header>
        <Accordion.Panel><StepDetail step={step} /></Accordion.Panel>
      </Accordion.Item>)}
    </Accordion.Root>
  }
  if (kit === 'align') {
    const failed = steps.findIndex((step) => step.status === 'failed')
    const running = steps.findIndex((step) => step.status === 'running')
    const active = selected ?? (failed >= 0 ? failed : Math.max(running, 0))
    return <div className="agent-review-layout" data-run-view="align">
      <div className="agent-review-queue" role="group" aria-label="选择智能体日志">
        {steps.map((step, index) => <AlignButtonRoot type="button" key={step.name} variant="neutral" mode="ghost" size="small" aria-pressed={active === index} aria-controls={detailId} onClick={() => setSelected(index)}>
          <StepLabel kit={kit} step={step} index={index} hideNumber />
        </AlignButtonRoot>)}
      </div>
      <div id={detailId} className="agent-review-detail" role="region" aria-label="智能体详情"><StructuredStepDetail key={steps[active].name} step={steps[active]} className="align-step-detail" /></div>
    </div>
  }
  if (kit === 'daisy') {
    if (compact) {
      return <ol className="agent-run-disclosure-list" data-run-view="daisy" role="list" aria-label="执行步骤">
        {steps.map((step, index) => <li key={step.name}>
          <details className="collapse collapse-arrow agent-timeline-item">
            <summary className="collapse-title agent-step-summary"><StepLabel kit={kit} step={step} index={index} showRepeatedStatus={false} /></summary>
            <div className="collapse-content"><StructuredStepDetail step={step} className="daisy-execution-step-detail" /></div>
          </details>
        </li>)}
      </ol>
    }
    return <ol className="steps steps-vertical agent-timeline" data-run-view="daisy">
      {steps.map((step, index) => <li key={step.name} className={`step ${step.status === 'completed' || step.status === 'running' ? 'step-primary' : ''}`}>
        <details className="collapse collapse-arrow agent-timeline-item">
          <summary className="collapse-title agent-step-summary"><StepLabel kit={kit} step={step} index={index} hideNumber /></summary>
          <div className="collapse-content"><StepDetail step={step} /></div>
        </details>
      </li>)}
    </ol>
  }
  const defaultStep = steps.find((step) => step.status === 'failed') ?? steps[0]
  return <Tabs className="agent-tabbed" data-run-view="heroui" orientation={compact ? 'horizontal' : 'vertical'} defaultSelectedKey={defaultStep.name}>
    <Tabs.ListContainer><Tabs.List aria-label="智能体日志阶段">
      {steps.map((step) => <Tabs.Tab key={step.name} id={step.name}>{formatAgentName(step.name)}<Tabs.Indicator /></Tabs.Tab>)}
    </Tabs.List></Tabs.ListContainer>
    {steps.map((step, index) => <Tabs.Panel key={step.name} id={step.name}>
      <div className="agent-result-card">
        <div className={`agent-step-summary status-${step.status}`}><StepLabel kit={kit} step={step} index={index} hideNumber /></div>
        <StructuredStepDetail step={step} className="hero-step-detail" />
      </div>
    </Tabs.Panel>)}
  </Tabs>
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
}

function listField(value: unknown, field: string) {
  if (!Array.isArray(value)) return ''
  return value.map((item) => readRecord(item)?.[field]).filter((item): item is string => typeof item === 'string').join('、')
}

function StepPayload({ label, raw, fallback }: { label: string; raw: string; fallback: string }) {
  let data: Record<string, unknown> | undefined
  try { data = readRecord(JSON.parse(raw)) } catch { /* Older records contain plain text. */ }
  if (!data) return <><dt>{label}</dt><dd>{raw || fallback}</dd></>

  const brief = readRecord(data.brief) ?? data
  const review = readRecord(data.review)
  const excerpt = collectText(data.content)
  const fields = [
    ['主题', brief.topic], ['读者', brief.audience], ['标题', data.title],
    ['章节', listField(data.outline, 'title')], ['引用资料', listField(data.citations, 'sourceName')],
    ['检查项目', listField(review?.checks, 'label')],
    ['正文节选', excerpt.length > 120 ? `${excerpt.slice(0, 120)}…` : excerpt],
  ].filter((entry): entry is [string, string] => typeof entry[1] === 'string' && Boolean(entry[1]))
  return <><dt>{label}</dt><dd>
    {fields.map(([name, value]) => <p key={name}><strong>{name}</strong> {value}</p>)}
    <details><summary>查看原始{label}</summary><pre>{raw}</pre></details>
  </dd></>
}

function StructuredStepDetail({ step, className }: { step: AgentStep; className: string }) {
  return <div className={className}>
    <dl>
      <StepPayload label="输入" raw={step.input} fallback="等待上一步输出" />
      <StepPayload label="输出" raw={step.output} fallback="尚无输出" />
    </dl>
    {step.log.length > 0 && <ul aria-label="步骤日志">{step.log.map((line, index) => <li key={index}>{line}</li>)}</ul>}
  </div>
}

function StepLabel({ kit, step, index, hideNumber = false, showRepeatedStatus = kit !== 'align' }: { kit: UiKit; step: AgentStep; index: number; hideNumber?: boolean; showRepeatedStatus?: boolean }) {
  return <>{!hideNumber && <span className="agent-step-number" aria-hidden="true">{step.status === 'completed' ? <Check size={14} /> : step.status === 'running' ? <LoaderCircle className="animate-spin" size={14} /> : String(index + 1).padStart(2, '0')}</span>}
    <span className="agent-step-name"><strong>{formatAgentName(step.name)}</strong>{(showRepeatedStatus || Boolean(step.durationMs)) && <small>{step.durationMs ? `${step.durationMs} 毫秒` : formatAgentStatus(step.status)}</small>}</span>
    <UiBadge kit={kit} tone={step.status === 'completed' ? 'green' : step.status === 'running' ? 'blue' : step.status === 'failed' ? 'red' : 'neutral'}>{formatAgentStatus(step.status)}</UiBadge>
  </>
}

function StepDetail({ step }: { step: AgentStep }) {
  return <div className="agent-step-detail"><p><strong>输入</strong>{step.input || '等待上一步输出'}</p><p><strong>输出</strong>{step.output || '尚无输出'}</p>{step.log.map((line, index) => <small key={index}>{line}</small>)}</div>
}
