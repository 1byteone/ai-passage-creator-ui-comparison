import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { AgentRun } from './types'

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values))
}

export function formatDate(value: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('zh-CN', options).format(new Date(value))
}

export function formatRelative(value: string) {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 7) return `${days} 天前`
  return formatDate(value)
}

const agentNames: Record<string, string> = {
  'Topic Agent': '主题整理智能体',
  'Title Agent': '标题生成智能体',
  'Outline Agent': '大纲规划智能体',
  'Writing Agent': '正文撰写智能体',
  'Review Agent': '内容审核智能体',
  'Final Editor': '最终编辑',
}

const agentStatuses: Record<string, string> = {
  paused: '已暂停',
  idle: '等待执行',
  pending: '等待执行',
  running: '执行中',
  completed: '已完成',
  failed: '执行失败',
  skipped: '已跳过',
  cancelled: '已取消',
}

export function formatAgentName(name: string) {
  return agentNames[name] ?? name
}

export function formatAgentStatus(status: string) {
  return agentStatuses[status] ?? status
}

export function describeRunInterruption(run: AgentRun) {
  if (run.status !== 'cancelled') return null
  if (run.cancellationReason === 'navigation') return '离开创作向导，执行已中断。'
  if (run.cancellationReason === 'reload' || (!run.cancellationReason && run.steps.some((step) =>
    step.log.some((line) => line.startsWith('页面重新加载，执行已中断'))
  ))) return '页面重新加载，执行已中断。'
  return null
}

export function slugify(value: string) {
  return value.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 64) || 'passage'
}

export function countWords(value: unknown): number {
  if (!value || typeof value !== 'object') return 0
  const node = value as { type?: string; text?: string; content?: unknown[] }
  const own = node.type === 'text' ? (node.text?.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}]+/gu) ?? []).length : 0
  return own + (node.content ?? []).reduce<number>((sum, child) => sum + countWords(child), 0)
}
