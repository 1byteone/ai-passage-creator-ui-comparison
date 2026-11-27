import { create } from 'zustand'
import { workspaceService } from '../lib/services'
import type { AgentRun, AiUsageRecord, CanvasEdge, CanvasNode, DocumentVersion, KnowledgeBase, PassageDocument, Project, PromptRecord, PublishRecord, TemplateRecord } from '../lib/types'

interface CanvasWrite {
  canvasNodes: CanvasNode[]
  canvasEdges: CanvasEdge[]
}

function withoutDocumentNodes(canvas: CanvasWrite, documentId: string): CanvasWrite {
  const removed = new Set(canvas.canvasNodes.filter((node) => node.documentId === documentId).map((node) => node.id))
  return {
    canvasNodes: canvas.canvasNodes.filter((node) => !removed.has(node.id)),
    canvasEdges: canvas.canvasEdges.filter((edge) => !removed.has(edge.from) && !removed.has(edge.to)),
  }
}

interface WorkspaceState {
  projects: Project[]
  documents: PassageDocument[]
  templates: TemplateRecord[]
  prompts: PromptRecord[]
  knowledgeBases: KnowledgeBase[]
  versions: DocumentVersion[]
  agentRuns: AgentRun[]
  canvasNodes: CanvasNode[]
  canvasEdges: CanvasEdge[]
  pendingCanvasWrite: CanvasWrite | null
  canvasSaveStatus: 'saved' | 'saving' | 'failed'
  canvasMaintenance: number
  saveCanvas: (write: CanvasWrite, retainFailedWrite?: boolean) => Promise<void>
  waitForCanvasSave: () => Promise<void>
  deleteDocument: (id: string) => Promise<void>
  resetDemoData: () => Promise<void>
  usage: AiUsageRecord[]
  publications: PublishRecord[]
  loading: boolean
  loadError: string | null
  refresh: () => Promise<void>
}

let refreshRequest = 0
let canvasSaveQueue = Promise.resolve()

function enqueueCanvasOperation(operation: () => Promise<void>) {
  const task = canvasSaveQueue.then(operation)
  canvasSaveQueue = task.catch(() => {})
  return task
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  projects: [], documents: [], templates: [], prompts: [], knowledgeBases: [], versions: [], agentRuns: [], canvasNodes: [], canvasEdges: [], usage: [], publications: [], loading: true, loadError: null,
  pendingCanvasWrite: null,
  canvasSaveStatus: 'saved',
  canvasMaintenance: 0,
  saveCanvas: (write, retainFailedWrite = true) => {
    if (get().canvasMaintenance) return Promise.reject(new Error('正在更新画布，请稍后重试。'))
    set({ pendingCanvasWrite: write, canvasSaveStatus: 'saving' })
    return enqueueCanvasOperation(async () => {
      try {
        await workspaceService.saveCanvas(write.canvasNodes, write.canvasEdges)
        if (get().pendingCanvasWrite === write) set({ ...write, pendingCanvasWrite: null, canvasSaveStatus: 'saved' })
      } catch (error) {
        if (get().pendingCanvasWrite === write) {
          // The node form owns its retry and can discard a failed creation.
          set({ pendingCanvasWrite: retainFailedWrite ? write : null, canvasSaveStatus: retainFailedWrite ? 'failed' : 'saved' })
        }
        throw error
      }
    })
  },
  waitForCanvasSave: async () => {
    while (get().canvasSaveStatus === 'saving') await canvasSaveQueue
    if (get().pendingCanvasWrite) throw new Error('画布保存失败。请先重试保存画布。')
  },
  deleteDocument: (id) => maintainCanvas(async () => {
    await workspaceService.deleteDocument(id)
    set((state) => ({
      ...withoutDocumentNodes(state, id),
      pendingCanvasWrite: state.pendingCanvasWrite ? withoutDocumentNodes(state.pendingCanvasWrite, id) : null,
    }))
  }),
  resetDemoData: () => maintainCanvas(async () => {
    const canvas = await workspaceService.resetDemoData()
    set({ ...canvas, pendingCanvasWrite: null, canvasSaveStatus: 'saved' })
  }),
  refresh: async () => {
    const request = ++refreshRequest
    const canvasWrites = canvasSaveQueue
    set({ loading: true, loadError: null })
    try {
      await canvasWrites
      const { canvasNodes, canvasEdges, ...data } = await workspaceService.getSnapshot()
      if (request !== refreshRequest) return
      const canvas = canvasWrites === canvasSaveQueue && !get().pendingCanvasWrite ? { canvasNodes, canvasEdges } : {}
      set({ ...data, ...canvas, loading: false })
    } catch (error) {
      if (request !== refreshRequest) return
      set({ loading: false, loadError: error instanceof Error ? error.message : '载入本地资料失败。' })
    }
  },
}))

function maintainCanvas(operation: () => Promise<void>) {
  useWorkspaceStore.setState((state) => ({ canvasMaintenance: state.canvasMaintenance + 1 }))
  return enqueueCanvasOperation(operation).finally(() => {
    useWorkspaceStore.setState((state) => ({ canvasMaintenance: state.canvasMaintenance - 1 }))
  })
}
