import type { KeyboardEvent, ReactNode, Ref } from 'react'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { AlignButtonRoot } from '../components/ui/align-button'
import { Button as CossButton } from '../components/ui/button'
import { useWorkspaceStore } from '../store/workspace'
import { Button as HeroButton, Card as HeroCard } from '@heroui/react'
import { BookOpen, Boxes, ChevronLeft, ChevronRight, Columns2, Command, FilePlus2, Files, FolderKanban, History, Home, Library, Menu, Moon, MoreHorizontal, Plus, Search, Settings2, Sun, Workflow, X } from 'lucide-react'
import type { PassageDocument, Project, UiKit } from '../lib/types'
import type { BrandLogo } from '../lib/brand-logo'

export type PageKey = 'home' | 'projects' | 'documents' | 'canvas' | 'templates' | 'knowledge' | 'agents' | 'prompts' | 'history' | 'settings' | 'studio' | 'editor' | 'compare'
export const kitNames: Record<UiKit, string> = { coss: 'Coss UI', align: 'Align UI', daisy: 'daisyUI', heroui: 'HeroUI' }
export const navItems: Array<{ id: PageKey; label: string; icon: typeof Home }> = [
  { id: 'home', label: '首页', icon: Home }, { id: 'projects', label: '我的项目', icon: FolderKanban }, { id: 'documents', label: '文档', icon: Files }, { id: 'canvas', label: '画布', icon: Boxes }, { id: 'templates', label: '模板', icon: Library }, { id: 'knowledge', label: '知识库', icon: BookOpen }, { id: 'agents', label: 'AI 智能体', icon: Workflow }, { id: 'prompts', label: '提示词库', icon: Command }, { id: 'history', label: '历史记录', icon: History }, { id: 'settings', label: '设置', icon: Settings2 },
]

const navigationGroups: { label: string; pages: PageKey[] }[] = [
  { label: '写作', pages: ['home', 'projects', 'documents', 'canvas'] },
  { label: '素材', pages: ['templates', 'knowledge', 'prompts'] },
  { label: '运行与设置', pages: ['agents', 'history', 'settings'] },
]

export interface KitChromeProps {
  kit: UiKit
  page: PageKey
  title: string
  dark: boolean
  brandLogo: BrandLogo
  sidebarOpen: boolean
  mobileNavOpen: boolean
  selectedProjectId: string | null
  projects: Project[]
  documents: PassageDocument[]
  children: ReactNode
  onNavigate: (page: PageKey) => void
  onStart: () => void
  onCreateProject: () => void
  onCreateDocument: () => void
  onSelectProject: (projectId: string) => void
  onSelectKit: (kit: UiKit) => void
  onOpenBrandLogos: () => void
  onSearchDocuments: () => void
  onCompare: () => void
  onToggleTheme: () => void
  onToggleSidebar: () => void
  onOpenMobileNav: () => void
  onCloseMobileNav: () => void
}

function createWidthHook(query: string) {
  const subscribe = (callback: () => void) => {
    const media = window.matchMedia(query)
    media.addEventListener('change', callback)
    return () => media.removeEventListener('change', callback)
  }
  const matches = () => window.matchMedia(query).matches
  return () => useSyncExternalStore(subscribe, matches)
}

const useMobileWorkspace = createWidthHook('(max-width: 760px)')
export const useCompactAlignWorkspace = createWidthHook('(max-width: 980px)')

export function KitChrome(props: KitChromeProps) {
  const mobile = useMobileWorkspace()
  const mobileNavOpen = mobile && props.mobileNavOpen
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const hadMobileNav = useRef(false)

  useLayoutEffect(() => {
    if (mobileNavOpen) closeButton.current?.focus()
    else if (hadMobileNav.current && mobile) menuTrigger.current?.focus()
    hadMobileNav.current = mobileNavOpen
  }, [mobileNavOpen, mobile])

  return <div className={`app-shell kit-${props.kit} shell-${props.kit}`} data-theme={props.dark ? 'dark' : 'light'} data-ui-kit={props.kit}>
    <div className={`sidebar-backdrop ${mobileNavOpen ? 'is-open' : ''}`} onClick={props.onCloseMobileNav} />
    <KitSidebar {...props} sidebarOpen={mobile || props.sidebarOpen} mobileNavOpen={mobileNavOpen} hiddenOnMobile={mobile && !mobileNavOpen} closeButton={closeButton} />
    <div className="app-main" inert={mobileNavOpen}><KitTopbar {...props} mobileNavOpen={mobileNavOpen} menuTrigger={menuTrigger} /><main className={`page-content ${props.page === 'editor' ? 'is-editor-page' : ''}`}>{props.children}</main></div>
  </div>
}

function KitSidebar(props: KitChromeProps & { hiddenOnMobile: boolean; closeButton: Ref<HTMLButtonElement> }) {
  const { kit, page, sidebarOpen, mobileNavOpen, projects, documents, selectedProjectId } = props
  const handleDrawerKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return
    if (event.key === 'Escape') {
      event.preventDefault()
      props.onCloseMobileNav()
    }
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)'))
      .filter((element) => element.tabIndex >= 0 && element.checkVisibility())
    const edge = event.shiftKey ? controls[0] : controls.at(-1)
    if (event.target !== edge) return
    event.preventDefault()
    const destination = event.shiftKey ? controls.at(-1) : controls[0]
    destination?.focus()
  }
  return <aside id="workspace-sidebar" className={`app-sidebar shell-sidebar-${kit} ${sidebarOpen ? '' : 'is-collapsed'} ${mobileNavOpen ? 'mobile-open' : ''}`} inert={props.hiddenOnMobile} role={mobileNavOpen ? 'dialog' : undefined} aria-modal={mobileNavOpen || undefined} aria-label={mobileNavOpen ? '工作区导航' : undefined} onKeyDown={mobileNavOpen ? handleDrawerKey : undefined}>
    <div className="brand-row">
      <button type="button" className="brand-logo-trigger" aria-label={`灵犀智能写作 ${kitNames[kit]} · 切换品牌标志`} aria-haspopup="dialog" title="切换品牌标志" onClick={props.onOpenBrandLogos}>
        <img src={props.brandLogo.src} width="34" height="34" alt="" data-brand-logo={props.brandLogo.id} />
        {sidebarOpen && <span className="min-w-0"><span className="brand-name block">灵犀智能写作</span><span className="brand-caption">{kitNames[kit]}</span></span>}
      </button>
      {mobileNavOpen
        ? <button ref={props.closeButton} type="button" className="sidebar-collapse" aria-label="关闭导航" onClick={props.onCloseMobileNav}><X size={17} /></button>
        : <button type="button" className="sidebar-collapse" aria-controls="workspace-sidebar" aria-expanded={sidebarOpen} aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'} title={sidebarOpen ? '收起侧栏' : '展开侧栏'} onClick={props.onToggleSidebar}><ChevronLeft size={15} /></button>}
    </div>
    <div className="sidebar-scroll scrollbar-thin">
      <WorkspaceIdentity kit={kit} sidebarOpen={sidebarOpen} />
      <DesignButton kit={kit} className="sidebar-create" fullWidth onPress={() => { props.onStart(); props.onCloseMobileNav() }} title="开始创作" aria-label="开始创作"><Plus size={15} />{sidebarOpen && <span>开始创作</span>}</DesignButton>
      <KitNavigation kit={kit} page={page} sidebarOpen={sidebarOpen} onNavigate={(nextPage) => { props.onNavigate(nextPage); props.onCloseMobileNav() }} />
      <div className="sidebar-section-head"><p className="sidebar-label">项目</p><button aria-label="新增项目" title="新增项目" onClick={props.onCreateProject}><Plus size={14} /></button></div>
      <div className={`project-nav-list project-nav-${kit}`}>{projects.slice(0, 6).map((project, index) => <DesignButton key={project.id} kit={kit} className={`project-nav-item ${selectedProjectId === project.id ? 'is-selected' : ''}`} active={selectedProjectId === project.id} fullWidth onPress={() => { props.onSelectProject(project.id); props.onCloseMobileNav() }} title={project.name}><span className={`project-dot color-${index % 4}`} />{sidebarOpen && <><span className="truncate">{project.name}</span><span className="project-doc-count">{documents.filter((doc) => doc.projectId === project.id).length}</span></>}</DesignButton>)}</div>
    </div>
    <SidebarFooter {...props} />
  </aside>
}

function WorkspaceIdentity({ kit, sidebarOpen }: { kit: UiKit; sidebarOpen: boolean }) {
  const avatar = <div className="workspace-avatar" aria-hidden="true">灵</div>
  if (kit === 'heroui') return <HeroCard className="workspace-switcher hero-workspace-switcher"><HeroCard.Header className="hero-workspace-header">{avatar}{sidebarOpen && <div className="min-w-0 flex-1"><HeroCard.Title className="workspace-name">灵犀工作区</HeroCard.Title><HeroCard.Description className="workspace-plan">个人工作区</HeroCard.Description></div>}</HeroCard.Header></HeroCard>
  return <div className={`workspace-switcher workspace-switcher-${kit}`}>
    {avatar}{sidebarOpen && <div className="min-w-0 flex-1"><p className="workspace-name">灵犀工作区</p><p className="workspace-plan">个人工作区</p></div>}
  </div>
}

function KitNavigation({ kit, page, sidebarOpen, onNavigate }: { kit: UiKit; page: PageKey; sidebarOpen: boolean; onNavigate: (page: PageKey) => void }) {
  const running = useWorkspaceStore((state) => state.agentRuns.some((run) => run.status === 'running'))
  const items = new Map(navItems.map(({ id, label, icon: Icon }) => [id, <DesignButton key={id} kit={kit} className="nav-item" active={page === id} fullWidth onPress={() => onNavigate(id)} title={!sidebarOpen ? label : undefined} aria-label={label} aria-current={page === id ? 'page' : undefined}>
    <Icon size={16} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>{id === 'agents' && running && <i className="live-dot" aria-hidden="true" />}
  </DesignButton>]))
  return <nav aria-label="主导航" className={`shell-navigation shell-navigation-${kit}`}>
    {navigationGroups.map(({ label, pages }) => <div className="sidebar-nav-group" role="group" aria-label={label} key={label}>
      {sidebarOpen && <span className="sidebar-nav-caption" aria-hidden="true">{label}</span>}
      {kit === 'daisy'
        ? <ul className="menu menu-sm shell-daisy-menu">{pages.map((id) => <li key={id}>{items.get(id)}</li>)}</ul>
        : <div className="nav-list">{pages.map((id) => items.get(id))}</div>}
    </div>)}
  </nav>
}

function DesignButton({ kit, children, className, active = false, variant = 'neutral', iconOnly = false, fullWidth = false, onPress, ...props }: {
  kit: UiKit
  children: ReactNode
  className?: string
  active?: boolean
  variant?: 'primary' | 'neutral' | 'ghost'
  iconOnly?: boolean
  fullWidth?: boolean
  onPress: () => void
  title?: string
  'aria-label'?: string
  'aria-current'?: 'page' | boolean | 'step' | 'location' | 'date' | 'time' | 'true' | 'false'
}) {
  const classes = [className, active && 'is-active'].filter(Boolean).join(' ')
  if (kit === 'coss') return <CossButton type="button" variant={variant === 'primary' ? 'default' : 'ghost'} size="sm" className={classes} onClick={onPress} {...props}>{children}</CossButton>
  if (kit === 'align') return <AlignButtonRoot type="button" data-ui-component="align-button" variant={variant === 'primary' || active ? 'primary' : 'neutral'} mode={variant === 'primary' ? 'filled' : active ? 'lighter' : 'ghost'} size="small" className={classes} onClick={onPress} {...props}>{children}</AlignButtonRoot>
  if (kit === 'daisy') return <button type="button" className={`btn btn-sm ${variant === 'primary' ? 'btn-primary' : 'btn-ghost'} ${classes ?? ''}`} onClick={onPress} {...props}>{children}</button>
  return <HeroButton type="button" size="sm" isIconOnly={iconOnly} fullWidth={fullWidth} variant={variant === 'primary' ? 'primary' : active ? 'secondary' : 'tertiary'} className={classes} onPress={onPress} {...props}>{children}</HeroButton>
}

function SidebarFooter(props: KitChromeProps) {
  const { kit, sidebarOpen } = props
  return <div className={`sidebar-footer sidebar-footer-${kit}`}>
    <div className="kit-picker-row">{sidebarOpen && <label htmlFor="kit-select">UI 方案</label>}<select id="kit-select" value={kit} onChange={(event) => props.onSelectKit(event.target.value as UiKit)} aria-label="切换 UI 方案" title="切换 UI 方案">{Object.entries(kitNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
    <button type="button" className="compare-link" aria-label="方案对照与说明" aria-current={props.page === 'compare' ? 'page' : undefined} title="方案对照与说明" onClick={() => { props.onCompare(); props.onCloseMobileNav() }}>
      <Columns2 size={15} aria-hidden="true" />{sidebarOpen && <><span>方案对照与说明</span><ChevronRight size={13} aria-hidden="true" /></>}
    </button>
    <div className="account-row"><div className="account-avatar">林</div>{sidebarOpen && <div className="min-w-0 flex-1"><p className="account-name">林编辑</p><p className="account-email">editor@lingxi.local</p></div>}<button title="账户设定" aria-label="账户设定" onClick={() => { props.onNavigate('settings'); props.onCloseMobileNav() }}><MoreHorizontal size={17} /></button></div>
  </div>
}

function KitTopbar(props: KitChromeProps & { menuTrigger: Ref<HTMLButtonElement> }) {
  const { kit, title, dark } = props
  return <header className={`app-topbar topbar-${kit} ${kit === 'daisy' ? 'navbar' : ''}`}>
    <div className="topbar-left"><button ref={props.menuTrigger} type="button" className="mobile-menu" aria-label="打开导航" aria-controls="workspace-sidebar" aria-expanded={props.mobileNavOpen} onClick={props.onOpenMobileNav}><Menu size={19} /></button><div className="breadcrumb"><span>灵犀工作区</span><span className="breadcrumb-sep">/</span><strong>{title}</strong></div></div>
    <div className="topbar-actions">
      <DesignButton kit={kit} className="topbar-search" variant="ghost" aria-label="查找文档" title="查找文档" onPress={props.onSearchDocuments}>
        <Search size={15} aria-hidden="true" /><span>查找文档</span>
      </DesignButton>
      <DesignButton kit={kit} className="icon-button theme-toggle" variant="ghost" iconOnly onPress={props.onToggleTheme} aria-label={dark ? '切换亮色主题' : '切换暗色主题'} title={dark ? '亮色主题' : '暗色主题'}>{dark ? <Sun size={16} /> : <Moon size={16} />}</DesignButton>
      <DesignButton kit={kit} className="topbar-create" variant="primary" onPress={props.onCreateDocument}><FilePlus2 size={15} /><span>新建文章</span></DesignButton>
    </div>
  </header>
}
