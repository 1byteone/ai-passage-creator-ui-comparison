import * as React from 'react'
import { Button as HeroButton, Input as HeroInput, Chip as HeroChip } from '@heroui/react'
import { cn } from '../lib/utils'
import type { UiKit } from '../lib/types'
import { Button as CossButton } from '../components/ui/button'
import { Input as CossInput } from '../components/ui/coss-input'
import { AlignButtonRoot } from '../components/ui/align-button'
import { AlignInput } from '../components/ui/align-input'

export type UiButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { kit: UiKit; variant?: 'primary' | 'neutral' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg' }

export function UiButton({ kit, variant = 'neutral', size = 'md', className, children, type = 'button', disabled, ...props }: UiButtonProps) {
  if (kit === 'coss') return <CossButton variant={variant === 'primary' ? 'default' : variant === 'danger' ? 'destructive' : variant === 'ghost' ? 'ghost' : 'outline'} size={size === 'md' ? 'default' : size} type={type} disabled={disabled} className={className} {...props}>{children}</CossButton>
  if (kit === 'align') return <AlignButtonRoot variant={variant === 'danger' ? 'error' : variant === 'ghost' ? 'neutral' : variant} mode={variant === 'ghost' ? 'ghost' : variant === 'neutral' ? 'stroke' : 'filled'} size={size === 'lg' ? 'medium' : size === 'sm' ? 'xsmall' : 'small'} type={type} disabled={disabled} className={className} {...props}>{children}</AlignButtonRoot>
  if (kit === 'daisy') return <button type={type} disabled={disabled} className={cn('btn', size === 'lg' ? 'btn-md' : 'btn-sm', variant === 'primary' && 'btn-primary', variant === 'neutral' && 'btn-outline', variant === 'ghost' && 'btn-ghost', variant === 'danger' && 'btn-error', className)} {...props}>{children}</button>
  return <HeroButton type={type} variant={variant === 'danger' ? 'danger' : variant === 'primary' ? 'primary' : variant === 'ghost' ? 'ghost' : 'secondary'} size={size} isDisabled={disabled} className={className} aria-label={props['aria-label']} aria-pressed={props['aria-pressed']} onPress={(event) => props.onClick?.(event as unknown as React.MouseEvent<HTMLButtonElement>)}>{children}</HeroButton>
}

export type UiInputProps = React.InputHTMLAttributes<HTMLInputElement> & { kit: UiKit }

export function UiInput({ kit, className, ...props }: UiInputProps) {
  const shared = cn('w-full min-w-0 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]', className)
  if (kit === 'daisy') return <input className={cn('input input-bordered input-sm w-full', shared)} {...props} />
  if (kit === 'heroui') return <HeroInput className={shared} {...props} />
  if (kit === 'align') return <AlignInput className={className} {...props} />
  return <CossInput className={className} {...props} />
}

export type UiTextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { kit: UiKit }

export function UiTextarea({ kit, className, ...props }: UiTextareaProps) {
  return <textarea className={cn('min-h-24 w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none placeholder:text-[var(--foreground-muted)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]', kit === 'daisy' && 'textarea textarea-bordered', kit === 'align' && 'rounded-[10px]', className)} {...props} />
}

export function UiBadge({ kit, children, tone = 'neutral' }: { kit: UiKit; children: React.ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' }) {
  const toneClass = {
    neutral: 'bg-[var(--surface-muted)] text-[var(--foreground-soft)]',
    green: 'bg-[#e8f2eb] text-[#3e704e]', amber: 'bg-[#f8f0df] text-[#916b2a]',
    red: 'bg-[#fae9e7] text-[#a64d44]', blue: 'bg-[#e8eff7] text-[#426a92]',
  }[tone]
  if (kit === 'daisy') return <span className={cn('badge badge-sm', tone === 'green' && 'badge-success', tone === 'amber' && 'badge-warning', tone === 'red' && 'badge-error', tone === 'blue' && 'badge-info')}>{children}</span>
  if (kit === 'heroui') return <HeroChip size="sm" variant="soft" color={tone === 'green' ? 'success' : tone === 'amber' ? 'warning' : tone === 'red' ? 'danger' : tone === 'blue' ? 'accent' : 'default'}>{children}</HeroChip>
  return <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium', kit === 'align' ? 'rounded-md' : 'rounded-full', toneClass)}>{children}</span>
}

export function UiSelect({ kit, className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { kit: UiKit }) {
  return <select className={cn('h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]', kit === 'daisy' && 'select select-bordered select-sm', kit === 'align' && 'rounded-[10px]', className)} {...props} />
}

export function UiCard({ kit, className, children, ...props }: Omit<React.ComponentPropsWithoutRef<'section'>, 'className'> & { kit: UiKit; className?: string }) {
  return <section className={cn('min-w-0 bg-[var(--surface)]', kit === 'coss' && 'rounded-xl border border-[var(--border)] shadow-sm', kit === 'align' && 'rounded-xl border border-[var(--border)] shadow-[0_2px_8px_rgba(20,30,40,.04)]', kit === 'daisy' && 'card rounded-box border border-base-300 bg-base-100', kit === 'heroui' && 'rounded-2xl border border-[var(--border)] shadow-sm', className)} {...props}>{children}</section>
}
