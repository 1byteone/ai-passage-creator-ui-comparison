import type { AppliedPrompt, PromptRecord } from './types'

const promptKey = 'lingxi-active-prompt'
const metadataKey = 'lingxi-active-prompt-source'

export function applyPromptContext(prompt: PromptRecord) {
  localStorage.setItem(promptKey, prompt.body)
  localStorage.setItem(metadataKey, JSON.stringify({ id: prompt.id, title: prompt.title, body: prompt.body }))
}

export function readPromptContext(): AppliedPrompt | null {
  const body = localStorage.getItem(promptKey)
  if (!body?.trim()) return null
  try {
    const source = JSON.parse(localStorage.getItem(metadataKey) ?? 'null')
    if (source?.body === body && typeof source.title === 'string' && typeof source.id === 'string') {
      return { id: source.id, title: source.title, body }
    }
  } catch { /* Older workspaces only store the instruction text. */ }
  return { title: '已保存的提示词', body }
}

export function clearPromptContext() {
  localStorage.removeItem(promptKey)
  localStorage.removeItem(metadataKey)
}
