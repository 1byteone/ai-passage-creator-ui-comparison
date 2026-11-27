import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Pause, Play, Plus, RotateCcw, X } from 'lucide-react'
import { Tabs as HeroTabs } from '@heroui/react'
import { mockAi, type WritingBrief } from '../lib/mock-ai'
import { clearPromptContext, readPromptContext } from '../lib/prompt-context'
import { newAgentSteps, workspaceService } from '../lib/services'
import { useWorkspaceStore } from '../store/workspace'
import type { AgentRun, AgentRunConfiguration, AgentStep, KnowledgeCitation, Project, UiKit } from '../lib/types'
import { UiBadge, UiButton, UiCard, UiInput, UiSelect, UiTextarea } from './primitives'
import { PageHeading } from './HomeProjects'
import { AgentRunSteps } from './AgentRunSteps'
import { DaisyStudioExecution, type StudioRunState } from './DaisyStudioExecution'

const stepLabels = ['主题', '文章类型', '受众', '风格', '篇幅', '工作流', '标题', '大纲', '正文']
const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

export function StudioPage({ kit, projects, onOpen, onOpenRun, onToast, onRefresh }: { kit: UiKit; projects: Project[]; onOpen: (document: import('../lib/types').PassageDocument) => void; onOpenRun: (id: string) => void; onToast: (text: string, tone?: 'success' | 'error') => void; onRefresh: () => Promise<void> }) {
  const templates = useWorkspaceStore((state) => state.templates)
  const libraries = useWorkspaceStore((state) => state.knowledgeBases)
  const [retryRun] = useState(() => useWorkspaceStore.getState().agentRuns.find((item) => item.id === sessionStorage.getItem('lingxi-retry-run')))
  const retryConfiguration = retryRun?.configuration
  const [step, setStep] = useState(1)
  const [brief, setBrief] = useState<WritingBrief>(() => retryConfiguration?.brief ?? {
    topic: retryRun?.topic ?? localStorage.getItem('lingxi-retry-topic') ?? '',
    type: '教程',
    audience: '内容运营与编辑',
    style: '清晰、专业',
    length: 'medium',
  })
  const [templateId, setTemplateId] = useState(() => {
    if (retryRun) return retryConfiguration?.templateId ?? ''
    const stored = localStorage.getItem('lingxi-active-template') ?? ''
    try { return templates.find((item) => item.title === JSON.parse(stored)?.title)?.id ?? stored } catch { return stored }
  })
  const activeTemplate = templates.find((item) => item.id === templateId)
  const [sourceIds, setSourceIds] = useState<string[]>(retryConfiguration?.sourceIds ?? [])
  const [error, setError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const currentRun = useRef<AgentRun | null>(null)
  const runWrites = useRef(Promise.resolve())
  const [activePrompt, setActivePrompt] = useState(() => retryRun ? retryConfiguration?.prompt ?? null : readPromptContext())
  const [titleVariation, setTitleVariation] = useState(0)
  const [projectId, setProjectId] = useState(retryConfiguration?.projectId ?? projects[0]?.id ?? '')
  const [titles, setTitles] = useState<Array<{ id: string; title: string; angle: string }>>([])
  const [title, setTitle] = useState(retryConfiguration?.title ?? '')
  const [outline, setOutline] = useState<Array<{ id: string; title: string; brief: string }>>(retryConfiguration?.outline ?? [])
  const [documentId, setDocumentId] = useState<string | null>(null)
  const [run, setRun] = useState<AgentRun | null>(null)
  const [runState, setRunState] = useState<StudioRunState>('idle')
  const [committing, setCommitting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const outlineHeading = useRef<HTMLHeadingElement>(null)
  const control = useRef({
    cancelled: false, paused: false, committing: false, resume: null as (() => void) | null,
    cancellationReason: undefined as AgentRun['cancellationReason'],
  })
  useEffect(() => {
    if (kit === 'daisy' && step === 8) outlineHeading.current?.focus()
  }, [kit, step])
  useEffect(() => () => {
    const active = control.current
    if (active.cancelled || active.committing) return
    active.cancellationReason = 'navigation'
    active.cancelled = true
    active.paused = false
    active.resume?.()
  }, [])
  const documents = useWorkspaceStore((state) => state.documents)
  const resultDocument = documents.find((doc) => doc.id === documentId)

  const sources = libraries.filter((base) => !base.projectId || base.projectId === projectId)
    .flatMap((base) => base.sources.filter((source) => source.chunks.length && (source.type !== 'pdf' || source.extraction === 'manual')).map((source) => ({ ...source, baseName: base.name })))
  const updateBrief = (patch: Partial<WritingBrief>) => setBrief((current) => ({ ...current, ...patch }))
  const getEffectiveBrief = () => ({ ...brief, instructions: [brief.instructions, activePrompt?.body].filter(Boolean).join('\n') })
  const generateOutline = (currentTitle: string) => {
    const generated = mockAi.generateOutline(getEffectiveBrief(), currentTitle)
    if (!activeTemplate?.outline.length) return generated
    return activeTemplate.outline.map((sectionTitle, index) => ({
      id: `template-${index + 1}`,
      title: sectionTitle,
      brief: generated[index % generated.length]?.brief ?? `围绕「${sectionTitle}」回答读者问题，并遵循当前创作要求。`,
    }))
  }
  const next = async () => {
    if (preparing) return
    if (step === 1 && !brief.topic.trim()) { onToast('请先输入创作主题。', 'error'); return }
    if (step === 6) setTitles(mockAi.generateTitles(getEffectiveBrief(), titleVariation))
    if (step === 7) {
      if (!title.trim()) { onToast('请选择或编辑一个标题。', 'error'); return }
      setPreparing(true)
      try {
        if (documentId) await workspaceService.updateDocument(documentId, { title: title.trim(), projectId: projectId || null })
        else {
          const draft = await workspaceService.createDocument(projectId || null, title.trim())
          setDocumentId(draft.id)
        }
        if (!outline.length) setOutline(generateOutline(title))
        await onRefresh()
      } catch (failure) {
        onToast(failure instanceof Error ? failure.message : '无法保存草稿。', 'error')
        return
      } finally { setPreparing(false) }
    }
    setStep((current) => Math.min(9, current + 1))
  }
  const regenerateTitles = async () => {
    const nextVariation = titleVariation + 1
    setTitleVariation(nextVariation)
    setTitles(mockAi.generateTitles(getEffectiveBrief(), nextVariation))
    await workspaceService.recordUsage('重新生成标题')
    await onRefresh()
    onToast('已根据当前主题重新生成标题候选。')
  }
  const addSection = () => setOutline((items) => [...items, { id: crypto.randomUUID(), title: '新增章节', brief: '描述本节要回答的读者问题。' }])
  const moveSection = (index: number, offset: number) => setOutline((items) => { const nextIndex = index + offset; if (nextIndex < 0 || nextIndex >= items.length) return items; const nextItems = [...items]; [nextItems[index], nextItems[nextIndex]] = [nextItems[nextIndex], nextItems[index]]; return nextItems })
  const patchSection = (id: string, patch: Partial<(typeof outline)[number]>) => setOutline((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item))

  const persistRun = (nextRun: AgentRun) => {
    const snapshot = structuredClone(nextRun)
    currentRun.current = snapshot
    setRun(snapshot)
    const write = runWrites.current.then(async () => {
      await workspaceService.saveAgentRun(snapshot)
      await onRefresh()
    })
    runWrites.current = write.catch(() => undefined)
    return write
  }
  const runWorkflow = async () => {
    if (currentRun.current && ['pending', 'running', 'paused'].includes(currentRun.current.status)) return
    if (!documentId || !outline.length || outline.some((section) => !section.title.trim())) {
      onToast('请先创建草稿并填写每个章节的标题。', 'error')
      return
    }
    setError('')
    const execution: typeof control.current = { cancelled: false, paused: false, committing: false, resume: null, cancellationReason: undefined }
    control.current = execution
    setRunState('running')
    const effectiveBrief = getEffectiveBrief()
    const steps: AgentStep[] = newAgentSteps(brief.topic)
    const configuration: AgentRunConfiguration = { brief, prompt: activePrompt, title: title.trim(), projectId, templateId, sourceIds, outline }
    const running: AgentRun = { id: crypto.randomUUID(), documentId, topic: brief.topic, status: 'pending', progress: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), steps, configuration }
    sessionStorage.setItem('lingxi-executing-run', running.id)
    let previousOutput = JSON.stringify(effectiveBrief)
    const waitWhilePaused = async () => {
      while (execution.paused && !execution.cancelled) await new Promise<void>((resolve) => { execution.resume = resolve })
    }
    const updateRun = () => persistRun({ ...running, status: execution.paused ? 'paused' : running.status, updatedAt: new Date().toISOString() })
    try {
      await updateRun()
      running.status = 'running'
      for (let index = 0; index < steps.length; index += 1) {
        await waitWhilePaused()
        if (execution.cancelled) break
        const current = steps[index]
        current.status = 'running'
        current.input = previousOutput
        current.log = [index === 0 ? '读取创作简报。' : '读取上一步保存的输出。']
        await updateRun()
        const taskStarted = Date.now()
        await delay(420)
        await waitWhilePaused()
        if (execution.cancelled) break
        if (index === 0) {
          const input = JSON.parse(current.input) as WritingBrief
          const citations = await workspaceService.retrieveKnowledge(projectId, sourceIds, [input.topic, title, ...outline.map((section) => section.title)].join(' '))
          previousOutput = JSON.stringify({ brief: { ...input, topic: input.topic.trim() }, citations })
        } else if (index === 1) {
          previousOutput = JSON.stringify({ ...JSON.parse(current.input), title: configuration.title })
        } else if (index === 2) {
          previousOutput = JSON.stringify({ ...JSON.parse(current.input), outline: configuration.outline })
        } else if (index === 3) {
          const input = JSON.parse(current.input) as { brief: WritingBrief; title: string; outline: typeof outline; citations: KnowledgeCitation[] }
          const content = mockAi.generateArticle(input.brief, input.title, input.outline)
          if (input.citations.length) content.content?.push(
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '参考资料' }] },
            ...input.citations.map((citation) => ({ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: `${citation.sourceName}（片段 ${citation.chunkIndex + 1}）：${citation.text}` }] }] })),
          )
          previousOutput = JSON.stringify({ title: input.title, content, citations: input.citations })
        } else if (index === 4) {
          const input = JSON.parse(current.input) as Pick<import('../lib/types').PassageDocument, 'title' | 'content' | 'citations'>
          const draft = useWorkspaceStore.getState().documents.find((doc) => doc.id === documentId)
          if (!draft) throw new Error('草稿不存在，请返回大纲。')
          previousOutput = JSON.stringify({ ...input, review: mockAi.review({ ...draft, ...input }) })
        } else {
          const input = JSON.parse(current.input) as Pick<import('../lib/types').PassageDocument, 'title' | 'content' | 'citations'>
          const completed = structuredClone({ ...running, status: 'completed' as const, progress: 100, updatedAt: new Date().toISOString() })
          const finalStep = completed.steps[index]
          finalStep.status = 'completed'
          finalStep.output = `稿件已保存 · ${documentId}`
          finalStep.durationMs = Date.now() - taskStarted
          finalStep.log.push('正文、引用和初始生成版本已保存。')
          execution.committing = true
          setCommitting(true)
          await runWrites.current
          const savedDocument = await workspaceService.completeAgentRun(completed, input)
          useWorkspaceStore.setState(({ documents, agentRuns }) => ({
            documents: documents.map((document) => document.id === savedDocument.id ? savedDocument : document),
            agentRuns: agentRuns.map((run) => run.id === completed.id ? completed : run),
          }))
          currentRun.current = completed
          setRun(completed)
          setRunState('completed')
          void onRefresh().catch(() => undefined)
          if (kit !== 'daisy') onToast('正文已写入文档，所有智能体步骤已完成。')
          return
        }
        await waitWhilePaused()
        if (execution.cancelled) break
        current.output = previousOutput
        current.durationMs = Date.now() - taskStarted
        current.status = 'completed'
        current.log.push('输出已保存，将传给下一步。')
        running.progress = Math.round(((index + 1) / steps.length) * 100)
        await updateRun()
      }
      running.status = 'cancelled'
      running.cancellationReason = execution.cancellationReason
      const active = steps.find((item) => item.status === 'running') ?? steps.find((item) => item.status === 'pending')
      if (active) {
        active.status = 'cancelled'
        active.log.push(execution.cancellationReason === 'navigation' ? '离开创作向导，执行已中断。' : '编辑者取消了工作流。')
      }
      for (const item of steps.filter((item) => item.status === 'pending')) item.status = 'skipped'
      await updateRun()
      setRunState('cancelled')
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '智能体工作流失败。'
      const active = steps.find((item) => item.status === 'running') ?? steps.find((item) => item.status === 'pending')
      if (active) { active.status = 'failed'; active.log.push(message) }
      running.status = 'failed'
      execution.paused = false
      try { await updateRun() } catch { setError('运行记录无法写入本地存储。') }
      setRunState('failed')
      setError((current) => current ? `${message} ${current}` : message)
      if (kit !== 'daisy') onToast(message, 'error')
    } finally {
      if (sessionStorage.getItem('lingxi-executing-run') === running.id) sessionStorage.removeItem('lingxi-executing-run')
      setCommitting(false)
      setCancelling(false)
    }
  }
  const pauseOrResume = () => {
    const snapshot = currentRun.current
    const execution = control.current
    if (!snapshot || execution.cancelled || execution.committing || !['pending', 'running', 'paused'].includes(snapshot.status)) return
    const paused = !execution.paused
    execution.paused = paused
    setRunState(paused ? 'paused' : 'running')
    void persistRun({ ...snapshot, status: paused ? 'paused' : 'running', updatedAt: new Date().toISOString() })
      .catch(() => setError('无法保存暂停状态。'))
    if (!paused) { execution.resume?.(); execution.resume = null }
  }
  const cancelRun = () => {
    const execution = control.current
    if (execution.cancelled || execution.committing) return
    execution.cancellationReason = 'user'
    execution.cancelled = true
    execution.paused = false
    execution.resume?.()
    execution.resume = null
    setCancelling(true)
  }
  const returnToOutline = () => {
    currentRun.current = null
    setRun(null)
    setRunState('idle')
    setError('')
    setStep(8)
  }
  const renderStepButton = (label: string, index: number) => <button key={label} className={`wizard-step ${step === index + 1 ? 'active' : ''} ${step > index + 1 ? 'complete' : ''}`} aria-current={step === index + 1 ? 'step' : undefined} onClick={() => step > index + 1 && setStep(index + 1)} disabled={index + 1 > step}><span aria-hidden="true">{step > index + 1 ? <Check size={13} /> : index + 1}</span><small>{label}</small></button>
  const wizardProgress = kit === 'coss'
    ? stepLabels.map(renderStepButton)
    : kit === 'align'
      ? <nav className="align-wizard-progress" aria-label="创作步骤"><span aria-current="step">第 {step} 步 / {stepLabels.length} · {stepLabels[step - 1]}</span><progress aria-label="创作步骤进度" value={step} max={stepLabels.length} /></nav>
      : kit === 'daisy'
        ? <ul className="steps steps-horizontal wizard-daisy-steps">{stepLabels.map((label, index) => <li key={label} className={`step ${step === index + 1 ? 'step-primary' : step > index + 1 ? 'step-success' : ''}`}><button className="wizard-step" onClick={() => step > index + 1 && setStep(index + 1)} disabled={index + 1 > step}>{step > index + 1 ? <Check size={13} /> : index + 1}<small>{label}</small></button></li>)}</ul>
        : <HeroTabs className="wizard-hero-tabs" selectedKey={String(step)} onSelectionChange={(key) => { const nextStep = Number(key); if (nextStep <= step) setStep(nextStep) }}><HeroTabs.ListContainer><HeroTabs.List aria-label="创作步骤">{stepLabels.map((label, index) => <HeroTabs.Tab key={label} id={String(index + 1)}>{label}<HeroTabs.Indicator /></HeroTabs.Tab>)}</HeroTabs.List></HeroTabs.ListContainer></HeroTabs>

  const Stage = kit === 'align' ? 'section' : UiCard
  const changeTemplate = (id: string) => {
    setTemplateId(id)
    setOutline([])
    if (retryRun) return
    if (id) localStorage.setItem('lingxi-active-template', id)
    else localStorage.removeItem('lingxi-active-template')
  }
  const removePrompt = () => {
    if (!retryRun) clearPromptContext()
    setActivePrompt(null)
    onToast('已移除提示词。')
    document.getElementById('topic-input')?.focus()
  }
  if (kit === 'daisy' && step === 9) {
    return <DaisyStudioExecution title={title} sectionCount={outline.length} run={run} state={runState}
      steps={run?.steps ?? newAgentSteps(brief.topic)} result={resultDocument} saving={committing} cancelling={cancelling}
      error={error} onRun={runWorkflow} onPauseOrResume={pauseOrResume} onCancel={cancelRun}
      onBack={returnToOutline} onOpen={onOpen} onOpenRun={onOpenRun} />
  }
  return <div className={`page-stack studio-page studio-page-${kit}`}><PageHeading eyebrow={kit === 'align' ? '' : 'AI 创作工作室'} title="从主题到文章" description={kit === 'align' ? '' : '每个智能体都使用前一步的真实输出，生成内容会保存到正式文档。'} actions={step > 1 && !['running', 'paused'].includes(runState) ? <UiButton kit={kit} variant="neutral" onClick={() => setStep((current) => Math.max(1, current - 1))}><ChevronLeft size={14} />上一步</UiButton> : undefined} />
    {kit === 'coss'
      ? <nav className="wizard-progress wizard-progress-coss" aria-label="创作步骤">{wizardProgress}</nav>
      : <div className={`wizard-progress wizard-progress-${kit}`}>{wizardProgress}</div>}
    <Stage {...(kit === 'align' ? {} : { kit }) as { kit: UiKit }} className="wizard-card"><div className="wizard-card-top"><div>{kit !== 'align' && <p className="section-kicker">第 {String(step).padStart(2, '0')} 步 / 09</p>}<h2 ref={kit === 'daisy' && step === 8 ? outlineHeading : undefined} tabIndex={kit === 'daisy' && step === 8 ? -1 : undefined}>{['输入创作主题', '选择文章类型', '设定目标受众', '选择写作风格', '设定文章长度', '选择智能体工作流', '生成并编辑标题', '调整文章大纲', '执行创作工作流'][step - 1]}</h2><p>{['用一句话说清楚文章要解决的问题。', '文章类型会影响大纲结构和资料密度。', '确认文章主要写给谁看。', '选择接近品牌和读者关系的表达方式。', '控制文章的阅读时间与章节深度。', '本次创作将执行六个有明确输入和输出的智能体。', '标题可编辑、重新生成或收藏后再继续。', '每个章节都可以编辑、删除和重新排序。', '执行完成后，正文将保存到正式文档中。'][step - 1]}</p></div>{kit !== 'align' && <UiBadge kit={kit} tone="blue">{stepLabels[step - 1]}</UiBadge>}</div>
      {step === 1 && <><div className="wizard-field"><label htmlFor="topic-input">创作主题</label><UiTextarea kit={kit} id="topic-input" autoFocus rows={kit === 'align' ? 3 : 4} placeholder="例如：内容团队如何用 AI 改写文章，同时保留编辑对原文的控制权" value={brief.topic} onChange={(event) => updateBrief({ topic: event.target.value })} /><small>{brief.topic.trim().length} 个字符 · 建议描述读者问题和文章要回答的核心问题</small></div>
        <details className="studio-materials" open={kit === 'align' || Boolean(activeTemplate)}>
          <summary>创作素材</summary>
          <label className="form-label">素材与稿件所属项目<UiSelect kit={kit} value={projectId} onChange={(event) => { setProjectId(event.target.value); setSourceIds([]) }}><option value="">未分类</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</UiSelect></label>
          <label className="form-label">文章模板<UiSelect kit={kit} value={templateId} onChange={(event) => changeTemplate(event.target.value)}><option value="">不使用模板</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</UiSelect></label>
          {templateId && !activeTemplate && <p role="alert">模板已不可用。请重新选择。</p>}
          {retryRun && <p>已载入上次运行的{retryConfiguration ? '简报、标题、大纲和资料选择' : '主题'}。</p>}
          <fieldset className="studio-sources"><legend>引用资料</legend>
            {sources.length ? sources.map((source) => <label key={source.id}><input type="checkbox" checked={sourceIds.includes(source.id)} onChange={(event) => setSourceIds(event.target.checked ? [...sourceIds, source.id] : sourceIds.filter((id) => id !== source.id))} /><span>{source.name}<small>{source.baseName}</small></span></label>) : <p>当前项目没有可引用的资料。</p>}
            {sourceIds.some((id) => !sources.some((source) => source.id === id)) && <button type="button" className="editor-command-link" onClick={() => setSourceIds(sourceIds.filter((id) => sources.some((source) => source.id === id)))}>移除不可用资料</button>}
          </fieldset>
        </details>
        {activePrompt && <section className="studio-applied-prompt" aria-label="已应用提示词">
          <div><p>{retryRun ? '来源 · 原运行配置' : '来源 · 提示词库'}</p><h3>{activePrompt.title}</h3></div>
          <UiButton kit={kit} size="sm" variant="ghost" onClick={removePrompt}>移除提示词</UiButton>
          <details><summary>查看指令正文</summary><p>{activePrompt.body}</p></details>
        </section>}
      </>}
      {step === 2 && <OptionGrid values={['技术文章', '产品介绍', '营销文案', '行业分析', '新闻稿', '教程', '观点文章']} selected={brief.type} onSelect={(value) => updateBrief({ type: value })} />}
      {step === 3 && <div className="wizard-field"><label htmlFor="audience-input">主要读者</label><UiInput kit={kit} id="audience-input" value={brief.audience} onChange={(event) => updateBrief({ audience: event.target.value })} placeholder="例如：企业内容运营人员" /><div className="audience-presets">{['内容运营与编辑', '产品负责人', '中小企业创业者', '技术读者'].map((value) => <button key={value} className={brief.audience === value ? 'selected' : ''} onClick={() => updateBrief({ audience: value })}>{value}</button>)}</div></div>}
      {step === 4 && <OptionGrid values={['清晰、专业', '温暖、易读', '严谨、研究型', '直接、有说服力', '轻松、有洞察', '简洁、操作导向']} selected={brief.style} onSelect={(value) => updateBrief({ style: value })} />}
      {step === 5 && <div className="length-options">{([{ value: 'short', label: '短文', words: '约 600–900 字', note: '适合快速阅读和单一观点' }, { value: 'medium', label: '标准', words: '约 1,200–1,800 字', note: '适合指南、产品内容和深度解释' }, { value: 'long', label: '长文', words: '约 2,400–3,500 字', note: '适合研究分析和完整教程' }] as const).map((item) => <button key={item.value} className={brief.length === item.value ? 'selected' : ''} onClick={() => updateBrief({ length: item.value })}><span className="length-radio" /><strong>{item.label}</strong><b>{item.words}</b><small>{item.note}</small></button>)}</div>}
      {step === 6 && <div className="workflow-config"><label className="form-label">输出文档所在项目<UiSelect kit={kit} value={projectId} onChange={(event) => { setProjectId(event.target.value); setSourceIds([]) }}><option value="">未分类</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</UiSelect></label><div className="workflow-flow">{['主题整理智能体', '标题生成智能体', '大纲规划智能体', '正文撰写智能体', '内容审核智能体', '最终编辑'].map((name, index) => <div key={name} className="workflow-node"><span>{String(index + 1).padStart(2, '0')}</span><strong>{name}</strong><small>{['整理主题', '形成标题', '搭建结构', '撰写正文', '检查论证', '交付编辑'][index]}</small>{index < 5 && <ChevronRight size={14} />}</div>)}</div><p className="workflow-note">工作流支持暂停、取消和重试；每一步的输入、输出、状态及耗时都会保存到智能体记录。</p></div>}
      {step === 7 && <div className="title-candidates"><div className="section-head"><div><p className="section-kicker">标题候选</p><h3>选一个角度，或自行编辑</h3></div><UiButton kit={kit} variant="neutral" size="sm" onClick={regenerateTitles}><RotateCcw size={14} />重新生成</UiButton></div>{titles.map((candidate) => <button className={`title-candidate ${title === candidate.title ? 'selected' : ''}`} key={candidate.id} onClick={() => setTitle(candidate.title)}><span className="radio-mark">{title === candidate.title && <i />}</span><span><strong>{candidate.title}</strong><small>{candidate.angle}</small></span><UiBadge kit={kit}>{candidate.angle}</UiBadge></button>)}<label className="form-label">编辑标题<UiInput kit={kit} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="选中候选或输入自己的标题" /></label></div>}
      {step === 8 && <div className="outline-editor">
        <div className="section-head"><div><p className="section-kicker">可编辑大纲</p><h3>{title}</h3>{activeTemplate && <small>已应用模板：{activeTemplate.title}</small>}</div><UiButton kit={kit} variant="neutral" size="sm" onClick={() => { setOutline(generateOutline(title)); onToast('已根据当前标题和创作上下文重新生成大纲。') }}><RotateCcw size={14} />重生成大纲</UiButton></div>
        {outline.map((section, index) => <div className="outline-edit-row" key={section.id}><span className="outline-number">{String(index + 1).padStart(2, '0')}</span><div className="outline-edit-fields"><UiInput kit={kit} aria-label={`章节 ${index + 1} 标题`} value={section.title} onChange={(event) => patchSection(section.id, { title: event.target.value })} /><UiTextarea kit={kit} aria-label={`章节 ${index + 1} 说明`} rows={2} value={section.brief} onChange={(event) => patchSection(section.id, { brief: event.target.value })} /></div><div className="outline-row-actions"><button title="上移" aria-label="上移章节" disabled={index === 0} onClick={() => moveSection(index, -1)}><ArrowUp size={14} /></button><button title="下移" aria-label="下移章节" disabled={index === outline.length - 1} onClick={() => moveSection(index, 1)}><ArrowDown size={14} /></button><button title="删除章节" aria-label="删除章节" onClick={() => setOutline((items) => items.filter((item) => item.id !== section.id))}><X size={14} /></button></div></div>)}
        <button className="add-outline-row" onClick={() => addSection()}><Plus size={14} />增加章节</button>
      </div>}
      {step === 9 && <div className="agent-execution"><div className="agent-run-header"><div><p className="section-kicker">智能体工作流</p><h3>{title}</h3><p>{brief.topic} · {outline.length} 个大纲章节</p></div>{runState === 'running' || runState === 'paused' ? <div className="agent-controls"><UiButton kit={kit} variant="neutral" size="sm" disabled={committing} onClick={pauseOrResume}>{runState === 'paused' ? <Play size={14} /> : <Pause size={14} />}{runState === 'paused' ? '继续' : '暂停'}</UiButton><UiButton kit={kit} variant="danger" size="sm" disabled={committing} onClick={cancelRun}><X size={14} />取消</UiButton></div> : <UiButton kit={kit} variant="primary" disabled={runState === 'completed'} onClick={runWorkflow}>{runState === 'completed' ? <Check size={14} /> : <Play size={14} />}{runState === 'completed' ? '工作流已完成' : runState === 'failed' || runState === 'cancelled' ? '重新执行' : '执行工作流'}</UiButton>}</div>
        {run && <div className="agent-progress"><div><span>整体进度</span><strong>{run.progress}%</strong></div><div className="progress-track" role="progressbar" aria-label="整体进度" aria-valuenow={run.progress}><span style={{ width: `${run.progress}%` }} /></div></div>}
        <AgentRunSteps key={run?.id ?? "idle"} kit={kit} steps={run?.steps ?? newAgentSteps(brief.topic)} />
        {runState === 'paused' && <p className="run-feedback">工作流已暂停，当前智能体状态已保存。</p>}{runState === 'cancelled' && <p className="run-feedback">工作流已取消；已完成的步骤和输出保留在记录中。</p>}{runState === 'failed' && <p className="run-feedback error" role="alert">{error || '工作流执行失败，可修复输入后重新执行。'}</p>}
        {runState === 'completed' && resultDocument && <div className="result-ready"><div><Check size={16} /><span><strong>正文已保存至文档</strong><small>{resultDocument.title} · {resultDocument.wordCount.toLocaleString()} 字 · v{resultDocument.version}</small></span></div><UiButton kit={kit} variant="primary" onClick={() => onOpen(resultDocument)}>打开编辑器<ChevronRight size={14} /></UiButton></div>}
      </div>}
      <div className="wizard-footer"><span>{step < 7 ? '所有选择都可以在生成前修改。' : step === 8 ? '调整后的大纲会成为正文撰写智能体的实际输入。' : '执行输出将保存到文档和智能体历史记录。'}</span>{step < 9 && <UiButton kit={kit} variant="primary" onClick={next} disabled={preparing}>{step === 6 ? '生成标题' : step === 7 ? '生成大纲并建草稿' : step === 8 ? '执行智能体工作流' : '下一步'}<ChevronRight size={14} /></UiButton>}</div>
    </Stage>
  </div>
}

function OptionGrid({ values, selected, onSelect }: { values: string[]; selected: string; onSelect: (value: string) => void }) {
  return <div className="wizard-option-grid">{values.map((value) => <button key={value} className={selected === value ? 'selected' : ''} onClick={() => onSelect(value)}><span className="radio-mark">{selected === value && <i />}</span><strong>{value}</strong><ChevronRight size={14} /></button>)}</div>
}
