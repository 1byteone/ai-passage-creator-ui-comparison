import { Button, Card, Spinner, Tabs } from '@heroui/react'
import { Check, GitCompareArrows } from 'lucide-react'
import { useId } from 'react'
import type { UiKit } from '../lib/types'
import { AlignButtonRoot } from '../components/ui/align-button'
import { UiButton } from './primitives'

type ApplyMode = 'replace' | 'insert'

export type HeroRewriteState =
  | { status: 'running'; original: string; generated: string }
  | { status: 'failed'; message: string }
  | { status: 'cancelled' }
  | { status: 'stale' }
  | { status: 'ready'; original: string; proposed: string }

const heroReviewTitles: Record<HeroRewriteState['status'], string> = {
  running: '正在改写',
  failed: '改写失败',
  cancelled: '改写已取消',
  stale: '选区已变化',
  ready: '建议改写',
}

export function HeroRewriteReview({ state, onBack, onRetry, onCancel, onApply }: {
  state: HeroRewriteState
  onBack: () => void
  onRetry?: () => void
  onCancel?: () => void
  onApply: (mode: ApplyMode) => void
}) {
  const titleId = useId()
  const noticeId = useId()
  const { status } = state
  const notice = status === 'failed' ? state.message : status === 'stale' ? '请返回正文，重新选取需要改写的内容。' : undefined

  return <Card className="hero-rewrite-review" role="region" aria-labelledby={titleId}
    data-rewrite-status={status} data-rewrite-view={status === 'ready' ? 'heroui' : undefined}>
    <Card.Header className="hero-rewrite-header">
      <Card.Title className="hero-rewrite-title" id={titleId} tabIndex={-1} aria-describedby={notice ? noticeId : undefined}>
        {heroReviewTitles[status]}
      </Card.Title>
      {status === 'running' && <Spinner size="sm" color="current" aria-hidden="true" />}
    </Card.Header>
    <span className="sr-only" role="status">{status === 'stale' ? '选区已变化，请重新选取需要改写的内容。' : ''}</span>
    {(status === 'running' || status === 'ready') && <Card.Content className="hero-rewrite-content">
      <Tabs defaultSelectedKey="proposed">
        <Tabs.ListContainer>
          <Tabs.List aria-label="比较原文与改写">
            <Tabs.Tab id="original">选中原文<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="proposed">{status === 'running' ? '改写预览' : '修改建议'}<Tabs.Indicator /></Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <Tabs.Panel id="original">
          <div className="hero-rewrite-text" role="region" aria-label="选中原文内容" tabIndex={0}>{state.original}</div>
        </Tabs.Panel>
        <Tabs.Panel id="proposed">
          {status === 'ready' ? <div className="hero-rewrite-text hero-rewrite-proposed" role="region" aria-label="改写建议内容" tabIndex={0}>
            <ins>{state.proposed}</ins>
          </div> : <p className="hero-rewrite-text" tabIndex={state.generated ? 0 : undefined}>
            {state.generated || '正在等待改写内容…'}
          </p>}
        </Tabs.Panel>
      </Tabs>
    </Card.Content>}
    {notice && <Card.Content className="hero-rewrite-content"><p className="hero-rewrite-notice" id={noticeId}>{notice}</p></Card.Content>}
    <Card.Footer className="hero-rewrite-actions">
      {status === 'ready' && <>
        <Button type="button" variant="tertiary" size="sm" onPress={onBack}>拒绝</Button>
        <Button type="button" variant="secondary" size="sm" onPress={() => onApply('insert')}>插入</Button>
        <Button type="button" variant="primary" size="sm" onPress={() => onApply('replace')}>替换原文</Button>
      </>}
      {status === 'running' && onCancel && <Button type="button" variant="tertiary" size="sm" onPress={onCancel}>取消改写</Button>}
      {(status === 'failed' || status === 'cancelled' || status === 'stale') && <>
        <Button type="button" variant="tertiary" size="sm" onPress={onBack}>返回正文</Button>
        {status !== 'stale' && onRetry && <Button type="button" variant="primary" size="sm" onPress={onRetry}>重试改写</Button>}
      </>}
    </Card.Footer>
  </Card>
}

export function RewriteDiff({ kit, original, proposed, onReject, onApply }: {
  kit: UiKit
  original: string
  proposed: string
  onReject: () => void
  onApply: (mode: ApplyMode) => void
}) {
  if (kit === 'heroui') {
    return <HeroRewriteReview state={{ status: 'ready', original, proposed }} onBack={onReject} onApply={onApply} />
  }
  const approved = <p className="diff-text diff-inserted" tabIndex={0} aria-label="改写建议内容"><ins>{proposed}</ins></p>
  const removed = <p className="diff-text diff-removed"><del>{original}</del></p>
  if (kit === 'align') {
    return <section className="align-diff" data-rewrite-view="align" aria-label="改写对比">
      <h3>建议改写</h3>
      <dl className="align-diff-pair">
        <div><dt>选中原文</dt><dd>{removed}</dd></div>
        <div><dt>修改建议</dt><dd>{approved}</dd></div>
      </dl>
      <div className="diff-actions">
        <AlignButtonRoot variant="neutral" mode="ghost" size="small" onClick={onReject}>拒绝</AlignButtonRoot>
        <AlignButtonRoot variant="neutral" mode="stroke" size="small" onClick={() => onApply('insert')}>插入</AlignButtonRoot>
        <AlignButtonRoot variant="primary" mode="filled" size="small" onClick={() => onApply('replace')}>替换原文</AlignButtonRoot>
      </div>
    </section>
  }
  const footer = <div className="diff-actions">
    <UiButton kit={kit} variant="ghost" size="sm" onClick={onReject}>拒绝</UiButton>
    <UiButton kit={kit} variant="neutral" size="sm" onClick={() => onApply('insert')}>插入</UiButton>
    <UiButton kit={kit} variant="primary" size="sm" onClick={() => onApply('replace')}><Check size={13} />替换原文</UiButton>
  </div>
  return <section className="diff-card" data-rewrite-view={kit} aria-label="改写对比">
    <div className="diff-card-head"><strong>建议改写</strong><GitCompareArrows size={16} /></div>
    {kit === 'daisy' ? <div className="diff-card-content">
      <div className="diff-comparison"><span>修改建议</span>{approved}</div>
      <details className="collapse collapse-arrow diff-original-disclosure">
        <summary className="collapse-title">展开选中原文</summary><div className="collapse-content">{removed}</div>
      </details>
    </div> : <div className={`diff-card-content ${kit === 'coss' ? 'diff-columns' : 'diff-review'}`}>
      <div className="diff-comparison"><span>选中原文</span>{removed}</div>
      <div className="diff-comparison"><span>修改建议</span>{approved}</div>
    </div>}
    <div className="diff-card-footer">{footer}</div>
  </section>
}
