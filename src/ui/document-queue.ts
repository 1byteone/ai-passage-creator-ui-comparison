import type { DocumentQuery } from '../lib/services'
import type { DocumentStatus } from '../lib/types'

export type DocumentQueue = Required<Omit<DocumentQuery, 'pageSize'>> & { selectedId: string; scroll: number }

export const emptyDocumentQueue: DocumentQueue = {
  search: '', status: 'all', projectId: 'all', sort: 'updatedAt', direction: 'desc', page: 1, selectedId: '', scroll: 0,
}

const statuses: DocumentStatus[] = ['draft', 'editing', 'complete', 'published', 'archived']

export function readDocumentQueue(): DocumentQueue {
  const params = new URLSearchParams(window.location.search)
  const status = params.get('status') as DocumentStatus
  const sort = params.get('sort')
  const page = Number(params.get('queuePage'))
  const scroll = Number(params.get('queueScroll'))
  return {
    search: params.get('q') ?? '',
    status: statuses.includes(status) ? status : 'all',
    projectId: params.get('projectId') || 'all',
    sort: sort === 'title' || sort === 'wordCount' ? sort : 'updatedAt',
    direction: params.get('direction') === 'asc' ? 'asc' : 'desc',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    selectedId: params.get('inspectedId') ?? '',
    scroll: Number.isFinite(scroll) && scroll > 0 ? scroll : 0,
  }
}

export function writeDocumentQueue(url: URL, queue: DocumentQueue = emptyDocumentQueue) {
  const params = { q: queue.search, status: queue.status === 'all' ? '' : queue.status,
    projectId: queue.projectId === 'all' ? '' : queue.projectId, sort: queue.sort === 'updatedAt' ? '' : queue.sort,
    direction: queue.direction === 'desc' ? '' : queue.direction, queuePage: queue.page === 1 ? '' : String(queue.page),
    inspectedId: queue.selectedId, queueScroll: queue.scroll ? String(queue.scroll) : '' }
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
}
