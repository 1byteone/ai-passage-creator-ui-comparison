import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import * as RadixDialog from '@radix-ui/react-dialog'
import { Drawer } from '@heroui/react'
import { FileText, FolderPlus, X } from 'lucide-react'
import type { UiKit } from '../lib/types'

interface OverlayProps {
  kit: UiKit
  title: string
  description?: string
  label?: string
  kind?: 'form' | 'detail' | 'preview'
  children: ReactNode
  onClose: () => void
  alignReturnFocusTo?: () => HTMLElement | null
  returnFocusTo?: () => HTMLElement | null
}

function DaisyModal({ children, name, onClose, labelledBy, describedBy }: {
  children: ReactNode
  name?: string
  onClose: () => void
  labelledBy: string
  describedBy?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return <dialog ref={ref} className="modal modal-bottom workspace-daisy-modal" data-ui-overlay="daisy" aria-label={name}
    aria-labelledby={name ? undefined : labelledBy} aria-describedby={describedBy}
    onCancel={(event) => { event.preventDefault(); onClose() }}>
    <div className="modal-box workspace-overlay-panel daisy-overlay-panel">{children}</div>
    <form method="dialog" className="modal-backdrop" onSubmit={(event) => { event.preventDefault(); onClose() }}>
      <button tabIndex={-1} aria-hidden="true">关闭浮层</button>
    </form>
  </dialog>
}

export function WorkspaceOverlay({ kit, title, description, label, kind = 'form', children, onClose, alignReturnFocusTo, returnFocusTo }: OverlayProps) {
  const titleId = useId()
  const descriptionId = useId()
  const openerRef = useRef<HTMLElement | null>(typeof document === 'undefined' ? null : document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const isDetail = kind === 'detail'
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const overlay = document.querySelector<HTMLElement>('[data-ui-overlay]')
      const field = overlay?.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])')
      const control = overlay?.querySelector<HTMLElement>('button:not([disabled])')
      ;(isDetail ? control ?? field : field ?? control)?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [isDetail])
  useEffect(() => () => {
    if (kit === 'align' || returnFocusTo) return
    const opener = openerRef.current
    if (opener?.isConnected) window.requestAnimationFrame(() => { if (opener.isConnected) opener.focus() })
  }, [kit, returnFocusTo])
  const accessibleName = label ?? title
  const handleOpenChange = (open: boolean) => { if (!open) onClose() }
  const icon = isDetail ? <FileText size={20} /> : <FolderPlus size={20} />
  const close = <button type="button" className="icon-quiet overlay-close" onClick={onClose}
    aria-label={isDetail ? '关闭详情' : '关闭对话框'}><X size={18} /></button>
  const details = description ? <p id={descriptionId} className="overlay-description">{description}</p> : null
  const headerClass = 'workspace-overlay-heading'
  const describedBy = description ? descriptionId : undefined
  const variant = isDetail ? 'overlay-detail' : 'overlay-form'

  if (kit === 'coss') {
    // Dialog composition adapted from Coss UI's registry on Base UI.
    return <BaseDialog.Root open onOpenChange={handleOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="workspace-overlay-backdrop coss-overlay-backdrop" />
        <BaseDialog.Viewport className={`workspace-overlay-viewport coss-overlay-viewport ${variant}`}>
          <BaseDialog.Popup className="kit-coss workspace-overlay-panel coss-overlay-panel" data-ui-overlay="coss" aria-label={accessibleName} finalFocus={returnFocusTo}>
            <header className={headerClass}>
              <BaseDialog.Title className="overlay-title">{title}</BaseDialog.Title>
              {description && <BaseDialog.Description className="overlay-description">{description}</BaseDialog.Description>}
              {close}
            </header>
            <div className="workspace-overlay-body">{children}</div>
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  }

  if (kit === 'align') {
    // Align UI's open-source Modal uses a Radix portal, nested overlay, and icon header.
    return <RadixDialog.Root open onOpenChange={handleOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="workspace-overlay-backdrop align-overlay-backdrop">
          <RadixDialog.Content className={`kit-align workspace-overlay-panel align-overlay-panel${kind === 'preview' ? ' align-overlay-preview' : ''}`} data-ui-overlay="align"
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              // Wait for the closing focus scope to release the workspace.
              window.requestAnimationFrame(() => {
                if (document.querySelector('[data-ui-overlay="align"][data-state="open"]')) return
                const target = alignReturnFocusTo?.() ?? openerRef.current
                if (target?.isConnected) target.focus({ preventScroll: true })
              })
            }}
            aria-label={accessibleName} {...(!description ? { 'aria-describedby': undefined } : {})}>
            <header className={headerClass}>
              {kind !== 'preview' && <span className="align-overlay-icon" aria-hidden="true">{icon}</span>}
              <RadixDialog.Title className="overlay-title">{title}</RadixDialog.Title>
              {description && <RadixDialog.Description className="overlay-description">{description}</RadixDialog.Description>}
              {close}
            </header>
            <div className="workspace-overlay-body">{children}</div>
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  }

  if (kit === 'daisy') {
    return <DaisyModal name={label} onClose={onClose} labelledBy={titleId} describedBy={describedBy}>
      <header className={headerClass}>
        <span className="daisy-overlay-handle" aria-hidden="true" />
        <h2 id={titleId} className="overlay-title">{title}</h2>
        {details}{close}
      </header>
      <div className="workspace-overlay-body">{children}</div>
    </DaisyModal>
  }

  return <Drawer>
    <Drawer.Backdrop isOpen onOpenChange={handleOpenChange} className="workspace-overlay-backdrop hero-overlay-backdrop" variant="opaque">
      <Drawer.Content placement="right" className="workspace-hero-drawer">
        <Drawer.Dialog className="kit-heroui workspace-overlay-panel hero-overlay-panel" data-ui-overlay="heroui"
          aria-label={accessibleName} aria-describedby={describedBy}>
          <Drawer.Header className={headerClass}>
            <Drawer.Heading className="overlay-title">{title}</Drawer.Heading>
            {details}{close}
          </Drawer.Header>
          <Drawer.Body className="workspace-overlay-body">{children}</Drawer.Body>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  </Drawer>
}
