import { useEffect } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, LockKeyhole, RefreshCw, Sparkles } from 'lucide-react'
import type { UiKit } from '../lib/types'
import { UiButton, UiSelect } from './primitives'

export type DemoPageState = 'success' | 'loading' | 'empty' | 'error' | 'permission'

const stateLabels: Record<DemoPageState, string> = { success: '正常数据', loading: '加载中', empty: '空数据', error: '加载错误', permission: '只读演示' }

export function PageStateView({ kit, pageTitle, state, onStateChange, onReload, onCreate }: { kit: UiKit; pageTitle: string; state: DemoPageState; onStateChange: (state: DemoPageState) => void; onReload: () => Promise<boolean>; onCreate: () => void }) {
  useEffect(() => {
    if (state !== 'loading') return
    let active = true
    void onReload().then((success) => { if (active) onStateChange(success ? 'success' : 'error') })
      .catch(() => { if (active) onStateChange('error') })
    return () => { active = false }
  }, [onReload, onStateChange, state])

  const config = {
    loading: { icon: <LoaderCircle className="animate-spin" size={24} />, title: '正在载入页面资料', description: '正在从本地 Repository 读取页面数据，请稍候。', tone: 'loading' },
    empty: { icon: <Sparkles size={24} />, title: `${pageTitle}还没有可展示的数据`, description: '创建一条真实记录后即可继续使用当前工作区。', tone: 'empty' },
    error: { icon: <AlertTriangle size={24} />, title: `${pageTitle}暂时无法载入`, description: '本地数据读取失败。请重新载入；如果问题持续，请重置演示数据。', tone: 'error' },
    permission: { icon: <LockKeyhole size={24} />, title: '当前页面处于只读演示状态', description: '此状态单独保存在当前页面，用于验证权限反馈；它不代表已接入真实账号权限服务。', tone: 'permission' },
    success: { icon: <CheckCircle2 size={24} />, title: '工作区已就绪', description: '', tone: 'success' },
  }[state]

  return <section className={`page-state page-state-${config.tone}`} data-page-state={state} aria-live="polite" aria-busy={state === 'loading'}>
    <div className="page-state-icon">{config.icon}</div>
    <p className="section-kicker">页面状态 / {stateLabels[state]}</p>
    <h2>{config.title}</h2>
    <p>{config.description}</p>
    <div className="page-state-actions">
      <label className="page-state-select">演示状态<UiSelect kit={kit} aria-label="演示页面状态" value={state} onChange={(event) => onStateChange(event.target.value as DemoPageState)}>{Object.entries(stateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</UiSelect></label>
      {state === 'loading' && <span className="page-state-note" role="status">正在重新读取本地工作区。</span>}
      {state === 'error' && <UiButton kit={kit} variant="primary" onClick={() => onStateChange('loading')}><RefreshCw size={14} />重新载入</UiButton>}
      {state === 'permission' && <UiButton kit={kit} variant="neutral" onClick={() => onStateChange('success')}><LockKeyhole size={14} />切换到可编辑工作区</UiButton>}
      {state === 'empty' && <UiButton kit={kit} variant="primary" onClick={onCreate}><Sparkles size={14} />创建第一条内容</UiButton>}
    </div>
  </section>
}
