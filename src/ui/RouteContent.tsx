import { useEffect, useState, type ComponentType } from 'react'
import type { UiKit } from '../lib/types'
import { UiButton } from './primitives'

export interface RouteModule<Props> {
  load: () => Promise<ComponentType<Props>>
  component?: ComponentType<Props>
}

export function RouteContent<Props extends object>({ kit, route, componentProps }: {
  kit: UiKit
  route: RouteModule<Props>
  componentProps: Props
}) {
  const [Page, setPage] = useState(() => route.component)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (Page) return
    let active = true
    route.load().then((component) => {
      route.component = component
      if (active) setPage(() => component)
    }, () => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [Page, route])

  if (failed) {
    return <section className="page-state page-state-error">
      <h2 role="alert">页面加载失败</h2>
      <p>请重新加载当前页面。</p>
      <UiButton kit={kit} variant="primary" onClick={() => window.location.reload()}>重新加载页面</UiButton>
    </section>
  }

  if (Page) return <Page {...componentProps} />
  return <p className="px-5 py-6 text-sm" role="status">正在载入页面…</p>
}
