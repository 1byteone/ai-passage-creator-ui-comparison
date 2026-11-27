import { Menu } from '@base-ui/react/menu'
import type { ReactNode } from 'react'
import { Button } from '../components/ui/button'

export function CossMenu({ label, icon, items, compact = false }: {
  label: string
  icon: ReactNode
  items: { label: string; icon?: ReactNode; action: () => void; danger?: boolean }[]
  compact?: boolean
}) {
  return <Menu.Root>
    <Menu.Trigger render={<Button variant="ghost" size={compact ? 'icon-sm' : 'sm'} />} aria-label={label} title={label}>
      {icon}{!compact && label}
    </Menu.Trigger>
    <Menu.Portal><Menu.Positioner align="end" sideOffset={5} className="coss-menu-positioner">
      <Menu.Popup className="kit-coss coss-workspace-menu">
        {items.map((item) => <Menu.Item key={item.label} className="coss-workspace-menu-item" data-danger={item.danger || undefined} onClick={item.action}>{item.icon}{item.label}</Menu.Item>)}
      </Menu.Popup>
    </Menu.Positioner></Menu.Portal>
  </Menu.Root>
}
