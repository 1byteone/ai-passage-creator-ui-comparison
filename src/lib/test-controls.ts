type FaultOperation =
  | 'getSnapshot'
  | 'queryDocuments'
  | 'createProject'
  | 'updateProject'
  | 'deleteProject'
  | 'createDocument'
  | 'saveCanvas'
  | 'saveKnowledgeBase'
  | 'updateDocument'
  | 'deleteDocument'
  | 'restoreVersion'
  | 'recordUsage'
  | 'streamAi'

const queuedFaults = new Map<FaultOperation, string[]>()
const queuedDelays = new Map<FaultOperation, number[]>()

const snapshotDelay = typeof window === 'undefined' ? 0 : Number(new URLSearchParams(window.location.search).get('testDelaySnapshot'))
if (import.meta.env.DEV && snapshotDelay > 0) queuedDelays.set('getSnapshot', [Math.min(snapshotDelay, 3000)])

export function maybeFail(operation: FaultOperation) {
  const queue = queuedFaults.get(operation)
  const message = queue?.shift()
  if (!queue?.length) queuedFaults.delete(operation)
  if (message) throw new Error(message)
}

export async function maybeDelay(operation: FaultOperation, signal?: AbortSignal) {
  const queue = queuedDelays.get(operation)
  const delay = queue?.shift() ?? 0
  if (!queue?.length) queuedDelays.delete(operation)
  if (delay <= 0 || signal?.aborted) return
  await new Promise<void>((resolve) => {
    const finish = () => {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', finish)
      resolve()
    }
    const timer = window.setTimeout(finish, delay)
    signal?.addEventListener('abort', finish, { once: true })
  })
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__LINGXI_TEST_HOOKS__ = {
    failNext(operation, message = `测试注入：${operation}失败。`) {
      queuedFaults.set(operation, [...(queuedFaults.get(operation) ?? []), message])
    },
    delayNext(operation, milliseconds) {
      queuedDelays.set(operation, [...(queuedDelays.get(operation) ?? []), Math.max(0, milliseconds)])
    },
    clearFaults() {
      queuedFaults.clear()
      queuedDelays.clear()
    },
  }
}

declare global {
  interface Window {
    __LINGXI_TEST_HOOKS__?: {
      failNext: (operation: FaultOperation, message?: string) => void
      delayNext: (operation: FaultOperation, milliseconds: number) => void
      clearFaults: () => void
    }
  }
}
