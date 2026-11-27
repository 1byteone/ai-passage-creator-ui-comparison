import type { JSONContent } from '@tiptap/react'

export type UiKit = 'coss' | 'align' | 'daisy' | 'heroui'
export type DocumentStatus = 'draft' | 'editing' | 'complete' | 'published' | 'archived'
export type AgentStatus = 'idle' | 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'skipped' | 'cancelled'

export interface Project {
  id: string
  name: string
  description: string
  cover: string
  tags: string[]
  createdAt: string
  updatedAt: string
  favorite: boolean
}

export interface PassageDocument {
  id: string
  projectId: string | null
  title: string
  summary?: string
  citations?: KnowledgeCitation[]
  content: JSONContent
  status: DocumentStatus
  wordCount: number
  createdAt: string
  updatedAt: string
  version: number
  favorite: boolean
  publishedAt?: string
  tags: string[]
}

export interface DocumentVersion {
  id: string
  documentId: string
  version: number
  title: string
  content: JSONContent
  createdAt: string
  note: string
  citations?: KnowledgeCitation[]
}

export interface AgentStep {
  name: string
  status: AgentStatus
  input: string
  output: string
  durationMs: number
  log: string[]
}

export interface AgentRun {
  id: string
  documentId: string
  topic: string
  status: AgentStatus
  progress: number
  createdAt: string
  updatedAt: string
  steps: AgentStep[]
  configuration?: AgentRunConfiguration
  cancellationReason?: 'user' | 'navigation' | 'reload'
}

export interface AgentRunConfiguration {
  brief: import('./mock-ai').WritingBrief
  // Older records already include their applied instructions in brief.
  prompt?: AppliedPrompt | null
  projectId: string
  title: string
  templateId: string
  sourceIds: string[]
  outline: Array<{ id: string; title: string; brief: string }>
}

export interface KnowledgeCitation {
  baseId: string
  sourceId: string
  sourceName: string
  chunkIndex: number
  text: string
}

export interface KnowledgeBase {
  id: string
  name: string
  description: string
  projectId: string | null
  createdAt: string
  sources: KnowledgeSource[]
}

export interface KnowledgeSource {
  id: string
  name: string
  type: 'pdf' | 'markdown' | 'text'
  content: string
  extraction?: 'simulated' | 'manual'
  chunks: string[]
  createdAt: string
}

export interface CanvasNode {
  id: string
  type: 'inspiration' | 'text' | 'image' | 'outline' | 'document' | 'ai-result'
  title: string
  body: string
  x: number
  y: number
  color: string
  documentId?: string
  updatedAt: string
}

export interface CanvasEdge {
  id: string
  from: string
  to: string
  label?: string
}

export interface TemplateRecord {
  id: string
  title: string
  category: string
  description: string
  outline: string[]
  favorite: boolean
}

export interface PromptRecord {
  id: string
  title: string
  category: string
  body: string
  favorite: boolean
  updatedAt: string
}

export type AppliedPrompt = Pick<PromptRecord, 'title' | 'body'> & { id?: string }

export interface AiUsageRecord {
  id: string
  task: string
  documentId?: string
  createdAt: string
  words: number
}

export interface PublishRecord {
  id: string
  documentId: string
  title: string
  summary: string
  category: string
  tags: string[]
  publishedAt: string
}
