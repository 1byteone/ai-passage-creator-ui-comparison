import type { InputHTMLAttributes, Ref } from 'react'
import { tv } from 'tailwind-variants'
import { cn } from '../../lib/utils'

// AlignUI Input v1.2, adapted to the text field slots used in this workspace.
// Source and license are documented in docs/ui-library-research.md.
const inputVariants = tv({
  slots: {
    root: 'group relative inline-flex w-full overflow-hidden rounded-10 bg-bg-white-0 text-text-strong-950 shadow-regular-xs transition duration-200 ease-out before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:ring-1 before:ring-inset before:ring-stroke-soft-200 has-[input:focus-visible]:shadow-button-important-focus has-[input:focus-visible]:before:ring-stroke-strong-950 has-[input:disabled]:opacity-55',
    wrapper: 'flex w-full cursor-text items-center gap-2 px-3 has-[input:disabled]:bg-bg-weak-50',
    input: 'h-10 w-full min-w-0 bg-transparent text-sm text-text-strong-950 outline-none placeholder:text-[var(--foreground-muted)] focus-visible:outline-none',
  },
  variants: {
    hasError: {
      true: { root: 'before:ring-error-base has-[input:focus-visible]:shadow-button-error-focus has-[input:focus-visible]:before:ring-error-base' },
    },
  },
})

export function AlignInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  const { root, wrapper, input } = inputVariants({ hasError: props['aria-invalid'] === true || props['aria-invalid'] === 'true' })
  return <span className={root()} data-slot="align-input-root">
    <span className={wrapper()}>
      <input className={cn(input(), className)} {...props} />
    </span>
  </span>
}
