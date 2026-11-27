import type { DocumentStatus } from './types'

export const documentStatusLabels: Record<DocumentStatus, string> = {
  draft: '草稿', editing: '编辑中', complete: '已完成', published: '已发布', archived: '已归档',
}
