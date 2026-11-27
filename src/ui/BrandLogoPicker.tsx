import { Check } from 'lucide-react'
import type { BrandLogo } from '../lib/brand-logo'
import { brandLogoFamilies } from '../lib/brand-logo'
import type { UiKit } from '../lib/types'
import { kitNames } from './KitChrome'
import { WorkspaceOverlay } from './WorkspaceOverlay'
import '../brand-logos.css'

export function BrandLogoPicker({ kit, logos, selected, error, onChoose, onClose }: {
  kit: UiKit
  logos: BrandLogo[]
  selected: BrandLogo
  error: string
  onChoose: (id: string) => void
  onClose: () => void
}) {
  return <WorkspaceOverlay kit={kit} kind="preview" title="切换品牌标志" description={`${kitNames[kit]} · 此浏览器会记住本方案的选择。`} onClose={onClose}>
    <div className="brand-logo-picker">
      <p className="brand-logo-feedback" role={error ? 'alert' : 'status'}>{error || `当前标志 · ${selected.name}`}</p>
      {brandLogoFamilies.map(({ id, label }) => <section key={id} aria-label={label} data-brand-family={id}>
        <h3>{label}</h3>
        <div className="brand-logo-options">
          {logos.filter((logo) => logo.family === id).map((logo) => <button
            key={logo.id} type="button" className="brand-logo-option" data-brand-option={logo.id}
            aria-pressed={logo.id === selected.id} onClick={() => onChoose(logo.id)}
          >
            <img src={logo.src} alt="" width="44" height="44" />
            <span>{logo.name}</span>
            {logo.id === selected.id && <Check className="brand-logo-check" size={13} aria-hidden="true" />}
          </button>)}
        </div>
      </section>)}
    </div>
  </WorkspaceOverlay>
}
