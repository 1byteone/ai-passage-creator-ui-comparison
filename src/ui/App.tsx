import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import { initializeDatabase } from '../lib/database'
import { workspaceService } from '../lib/services'
import { clearPromptContext } from '../lib/prompt-context'
import { brandLogoOptions, readBrandPreferences, saveBrandLogo } from '../lib/brand-logo'
import { useWorkspaceStore } from '../store/workspace'
import type { AgentRun, PassageDocument, Project, UiKit } from '../lib/types'
import { KitChrome, navItems, type PageKey } from './KitChrome'
import { HomePage, ProjectsPage } from './HomeProjects'
import { DocumentsPage } from './DocumentsPage'
import { AlignProjectsPage } from './AlignProjectsPage'
import { CossProjectsPage } from './CossProjectsPage'
import '../coss-workspace.css'
import { emptyDocumentQueue, readDocumentQueue, writeDocumentQueue } from './document-queue'
import { StudioPage } from './StudioPage'
import { CanvasPage } from './CanvasPage'
import { KnowledgePage } from './KnowledgePage'
import { LibraryPage, HistoryPage, AgentsPage, SettingsPage } from './SecondaryPages'
import { DocumentDialog, ProjectDialog } from './Dialogs'
import { PageStateView, type DemoPageState } from './PageState'
import { BrandLogoPicker } from './BrandLogoPicker'
import { RouteContent, type RouteModule } from './RouteContent'

const editorRoute: RouteModule<ComponentProps<typeof import('./EditorPage').EditorPage>> = {
  load: () => import('./EditorPage').then(({ EditorPage }) => EditorPage),
}
const comparisonRoute: RouteModule<ComponentProps<typeof import('./ComparisonPage').ComparisonPage>> = {
  load: () => import('./ComparisonPage').then(({ ComparisonPage }) => ComparisonPage),
}

export type { PageKey } from './KitChrome'

export function App() {
  const refresh = useWorkspaceStore((state) => state.refresh)
  const projects = useWorkspaceStore((state) => state.projects)
  const documents = useWorkspaceStore((state) => state.documents)
  const loading = useWorkspaceStore((state) => state.loading)
  const loadError = useWorkspaceStore((state) => state.loadError)
  const [kit, setKit] = useState<UiKit>(() => readKit())
  const [brandPreferences, setBrandPreferences] = useState(readBrandPreferences)
  const [brandLogosOpen, setBrandLogosOpen] = useState(false)
  const [brandLogoError, setBrandLogoError] = useState('')
  const logos = brandLogoOptions(kit)
  const brandLogo = logos.find(({ id }) => brandPreferences[kit] === id) ?? logos[0]
  const [page, setPage] = useState<PageKey>(() => readPage())
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [searchFocusRequested, setSearchFocusRequested] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem('lingxi-theme') === 'dark')
  const [demoStates, setDemoStates] = useState<Partial<Record<PageKey, DemoPageState>>>(() => readDemoStates())
  const demoState = demoStates[page] ?? 'success'
  const [selectedDocId, setSelectedDocId] = useState(() => readDocumentId())
  const [historyDocId, setHistoryDocId] = useState(() => readPage() === 'history' ? new URLSearchParams(window.location.search).get('documentId') ?? '' : '')
  const [requestedRunId, setRequestedRunId] = useState(() => new URLSearchParams(window.location.search).get('runId') ?? '')
  const [documentQueue, setDocumentQueue] = useState(readDocumentQueue)
  const [restoreQueueFocus, setRestoreQueueFocus] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [projectDialog, setProjectDialog] = useState<'create' | 'edit' | null>(null)
  const [docDialogKit, setDocDialogKit] = useState<UiKit | null>(null)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const selectedDoc = documents.find((document) => document.id === selectedDocId) ?? documents[0] ?? null
  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null

  const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone })
    window.setTimeout(() => setToast(null), 3200)
  }
  const workspaceBoot = useRef<Promise<void> | null>(null)
  const loadWorkspace = useCallback(() => {
    if (workspaceBoot.current) return workspaceBoot.current
    useWorkspaceStore.setState({ loading: true, loadError: null })
    const task = (async () => {
      await initializeDatabase()
      const interruptedId = sessionStorage.getItem('lingxi-executing-run')
      if (interruptedId) {
        await workspaceService.markInterruptedRun(interruptedId)
        sessionStorage.removeItem('lingxi-executing-run')
      }
      await refresh()
    })().catch((error: unknown) => {
      useWorkspaceStore.setState({ loading: false, loadError: error instanceof Error ? error.message : '初始化本地资料失败。' })
    }).finally(() => { workspaceBoot.current = null })
    workspaceBoot.current = task
    return task
  }, [refresh])
  useEffect(() => { void loadWorkspace() }, [loadWorkspace])
  useEffect(() => {
    const favicon = document.getElementById('brand-favicon')
    favicon?.setAttribute('href', brandLogo.src)
  }, [brandLogo.src])
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.set('kit', kit)
    window.history.replaceState({}, '', url)
    localStorage.setItem('lingxi-ui-kit', kit)
    document.documentElement.dataset.kit = kit
  }, [kit])
  useEffect(() => {
    const url = new URL(window.location.href)
    if (readPage() !== page) url.searchParams.delete('demoState')
    url.searchParams.set('page', page)
    if (page !== 'knowledge') for (const key of ['kb', 'source', 'chunk']) url.searchParams.delete(key)
    if (page === 'compare' || page === 'documents') url.searchParams.set('view', page)
    else if (url.searchParams.has('view')) url.searchParams.delete('view')
    window.history.replaceState({}, '', url)
  }, [page])
  useEffect(() => {
    const url = new URL(window.location.href)
    if (page === 'editor' && selectedDoc) url.searchParams.set('documentId', selectedDoc.id)
    else if (page === 'history' && historyDocId) url.searchParams.set('documentId', historyDocId)
    else url.searchParams.delete('documentId')
    window.history.replaceState({}, '', url)
  }, [page, selectedDoc, historyDocId])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('lingxi-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    const url = new URL(window.location.href)
    const carriesQueue = (kit === 'align' || kit === 'coss') && ['documents', 'editor', 'history'].includes(page)
    writeDocumentQueue(url, carriesQueue ? documentQueue : undefined)
    window.history.replaceState({}, '', url)
  }, [kit, page, documentQueue])
  useEffect(() => {
    const url = new URL(window.location.href)
    if (page === 'agents' && requestedRunId) url.searchParams.set('runId', requestedRunId)
    else url.searchParams.delete('runId')
    window.history.replaceState({}, '', url)
  }, [page, requestedRunId])

  const openProjectQueue = (projectId: string) => {
    setRestoreQueueFocus(false)
    setDocumentQueue({ ...emptyDocumentQueue, projectId })
    setSelectedProjectId(null)
    setPage('documents')
  }
  const goToPage = (nextPage: PageKey) => {
    if (nextPage === 'agents') setRequestedRunId('')
    if (nextPage === 'documents') {
      setRestoreQueueFocus(false)
      setDocumentQueue(emptyDocumentQueue)
    }
    setPage(nextPage)
  }
  const openRun = (id: string) => {
    setRequestedRunId(id)
    setPage('agents')
  }

  const openBrandLogos = () => {
    setBrandLogoError('')
    setBrandLogosOpen(true)
  }

  const chooseBrandLogo = (id: string) => {
    try {
      setBrandPreferences(saveBrandLogo(kit, id))
      setBrandLogoError('')
    } catch {
      setBrandLogoError('无法保存品牌标志，请检查浏览器存储设置后重试。')
    }
  }

  const openEditor = (document: PassageDocument) => {
    if (page !== 'documents' && page !== 'history') setDocumentQueue(emptyDocumentQueue)
    setSelectedDocId(document.id)
    setSelectedProjectId(null)
    setPage('editor')
  }
  const openStudio = (preserveContext = false) => {
    if (!preserveContext) {
      localStorage.removeItem('lingxi-active-template')
      clearPromptContext()
      localStorage.removeItem('lingxi-retry-topic')
      sessionStorage.removeItem('lingxi-retry-run')
    }
    setSelectedProjectId(null)
    setPage('studio')
  }
  const retryRun = (run: AgentRun) => {
    sessionStorage.setItem('lingxi-retry-run', run.id)
    openStudio(true)
    showToast(run.configuration ? '已载入上次简报、标题、大纲和资料选择。' : '已将原主题载入创作向导。')
  }
  const createDocument = async (title: string, projectId: string | null) => {
    if (demoState === 'permission') throw new Error('当前演示状态为只读，无法创建文章。')
    const doc = await workspaceService.createDocument(projectId, title)
    await refresh()
    if (docDialogKit) setKit(docDialogKit)
    setDocDialogKit(null)
    setPageDemoState('success')
    updatePageDemoState('editor', 'success')
    openEditor(doc)
    showToast('文章已创建并保存到本地工作区。')
  }
  const createProject = async (input: Pick<Project, 'name' | 'description' | 'tags'>) => {
    if (demoState === 'permission') throw new Error('当前演示状态为只读，无法创建项目。')
    const item = await workspaceService.createProject(input)
    await refresh()
    setProjectDialog(null)
    setPageDemoState('success')
    updatePageDemoState('projects', 'success')
    setEditingProject(null)
    setSelectedProjectId(item.id)
    setPage('projects')
    showToast('项目已创建。')
  }
  const updateProject = async (input: Pick<Project, 'name' | 'description' | 'tags'>) => {
    if (!editingProject) return
    await workspaceService.updateProject(editingProject.id, input)
    await refresh()
    setProjectDialog(null)
    setEditingProject(null)
    showToast('项目资料已更新。')
  }
  const title = page === 'editor' ? selectedDoc?.title ?? '文章编辑器' : page === 'studio' ? '创作向导' : page === 'compare' ? 'UI 方案对照' : navItems.find((item) => item.id === page)?.label ?? '工作区'
  const updatePageDemoState = useCallback((targetPage: PageKey, nextState: DemoPageState) => {
    setDemoStates((current) => {
      const next = { ...current }
      if (nextState === 'success') delete next[targetPage]
      else next[targetPage] = nextState
      localStorage.setItem('lingxi-demo-page-states', JSON.stringify(next))
      return next
    })
  }, [])
  const setPageDemoState = useCallback((nextState: DemoPageState) => {
    const url = new URL(window.location.href)
    if (url.searchParams.has('demoState')) {
      url.searchParams.delete('demoState')
      window.history.replaceState(window.history.state, '', url)
    }
    updatePageDemoState(page, nextState)
  }, [page, updatePageDemoState])
  const reloadWorkspace = useCallback(async () => {
    await refresh()
    return useWorkspaceStore.getState().loadError === null
  }, [refresh])
  const requestDocumentSearch = () => {
    setMobileNavOpen(false)
    setSelectedProjectId(null)
    setSearchFocusRequested(true)
    goToPage('documents')
  }
  const openDocumentForm = (nextKit: UiKit = kit) => {
    if (demoState === 'permission') { showToast('当前演示状态为只读，无法创建文章。', 'error'); return }
    setDocDialogKit(nextKit)
  }
  const createFromEmpty = () => {
    if (demoState === 'permission') { showToast('当前演示状态为只读，无法创建内容。', 'error'); return }
    if (page === 'projects') setProjectDialog('create')
    else openDocumentForm()
  }

  if (loading && !documents.length) return <div role="status" className="grid min-h-screen place-items-center bg-paper text-sm text-muted">正在载入本地工作区…</div>
  if (loadError) return <div className="grid min-h-screen place-items-center bg-paper p-6"><div className="max-w-md text-center"><p className="text-base font-semibold text-ink">工作区载入失败</p><p className="mt-2 text-sm text-muted" role="alert">{loadError}</p><button className="mt-4 underline" onClick={() => void loadWorkspace()}>重新载入</button></div></div>

  return <>
    <KitChrome
      kit={kit}
      page={page}
      title={title}
      dark={dark}
      brandLogo={brandLogo}
      sidebarOpen={sidebarOpen}
      mobileNavOpen={mobileNavOpen}
      selectedProjectId={selectedProjectId}
      projects={projects}
      documents={documents}
      onNavigate={(nextPage) => {
        if (nextPage === 'history') setHistoryDocId('')
        if (nextPage === 'studio') openStudio()
        else goToPage(nextPage)
        setSelectedProjectId(null)
      }}
      onStart={() => openStudio()}
      onCreateProject={() => { if (demoState === 'permission') showToast('当前演示状态为只读，无法创建项目。', 'error'); else setProjectDialog('create') }}
      onCreateDocument={() => openDocumentForm()}
      onSelectProject={(projectId) => { setSelectedProjectId(projectId); setPage('projects') }}
      onSelectKit={setKit}
      onOpenBrandLogos={openBrandLogos}
      onSearchDocuments={requestDocumentSearch}
      onCompare={() => setPage('compare')}
      onToggleTheme={() => setDark(!dark)}
      onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
      onOpenMobileNav={() => setMobileNavOpen(true)}
      onCloseMobileNav={() => setMobileNavOpen(false)}
    >
        {demoState !== 'success' ? <PageStateView kit={kit} pageTitle={title} state={demoState} onStateChange={setPageDemoState} onReload={reloadWorkspace} onCreate={createFromEmpty} /> : <>
        {page === 'home' && <HomePage kit={kit} projects={projects} documents={documents} onCreateProject={() => setProjectDialog('create')} onCreateDoc={() => openDocumentForm()} onOpenDoc={openEditor} onOpenProject={(project) => { setSelectedProjectId(project.id); setPage('projects') }} onOpenRun={openRun} onRetryRun={retryRun} onStart={() => openStudio()} onNavigate={goToPage} onCompare={() => setPage('compare')} />}
        {page === 'projects' && (kit === 'align'
          ?         <AlignProjectsPage projects={projects} documents={documents} selectedProject={selectedProject} detailObscured={Boolean(projectDialog)} onSelect={setSelectedProjectId} onCreate={() => setProjectDialog('create')} onEdit={(project) => { setEditingProject(project); setProjectDialog('edit') }} onOpenDoc={openEditor} onOpenQueue={openProjectQueue} onToast={showToast} onRefresh={refresh} />
          : kit === 'coss'
          ?         <CossProjectsPage projects={projects} documents={documents} selectedProject={selectedProject} detailObscured={Boolean(projectDialog)} onSelect={setSelectedProjectId} onCreate={() => setProjectDialog('create')} onEdit={(project) => { setEditingProject(project); setProjectDialog('edit') }} onOpenDoc={openEditor} onOpenQueue={openProjectQueue} onToast={showToast} onRefresh={refresh} />
          :         <ProjectsPage kit={kit} projects={projects} documents={documents} selectedProject={projectDialog ? null : selectedProject} onSelect={setSelectedProjectId} onCreate={() => setProjectDialog('create')} onEdit={(project) => { setEditingProject(project); setProjectDialog('edit') }} onOpenDoc={openEditor} onToast={showToast} onRefresh={refresh} />)}
        {page === 'documents' && <DocumentsPage kit={kit} restoreQueueFocus={restoreQueueFocus} queue={kit === 'align' || kit === 'coss' ? documentQueue : undefined} onQueueChange={setDocumentQueue} projects={projects} documents={documents} searchFocusRequested={searchFocusRequested} onSearchFocused={() => setSearchFocusRequested(false)} onOpen={openEditor} onCreate={() => openDocumentForm()} onToast={showToast} onRefresh={refresh} />}
        {page === 'editor' && selectedDoc && <RouteContent key={selectedDoc.id} kit={kit} route={editorRoute} componentProps={{
          kit, document: selectedDoc, projects, onRefresh: refresh, onToast: showToast,
          onBack: () => { setRestoreQueueFocus(true); setPage('documents') },
          onHistory: () => { setHistoryDocId(selectedDoc.id); setPage('history') },
        }} />}
        {page === 'studio' && <StudioPage kit={kit} projects={projects} onOpen={openEditor} onOpenRun={openRun} onToast={showToast} onRefresh={refresh} />}
        {page === 'canvas' && <CanvasPage kit={kit} documents={documents} onCreated={openEditor} onToast={showToast} onOpenDocument={(id) => { const doc = documents.find((item) => item.id === id); if (doc) openEditor(doc) }} />}
        {page === 'knowledge' && <KnowledgePage kit={kit} projects={projects} onToast={showToast} onRefresh={refresh} />}
        {page === 'templates' && <LibraryPage mode="templates" kit={kit} onStart={openStudio} onToast={showToast} onRefresh={refresh} />}
        {page === 'prompts' && <LibraryPage mode="prompts" kit={kit} onStart={openStudio} onToast={showToast} onRefresh={refresh} />}
        {page === 'agents' && <AgentsPage key={requestedRunId} kit={kit} initialRunId={requestedRunId} onRetry={retryRun} onStart={() => openStudio()} onOpenDocument={(id) => { const doc = documents.find((item) => item.id === id); if (doc) openEditor(doc) }} />}
        {page === 'history' && <HistoryPage kit={kit} documents={documents} documentId={historyDocId} onSelectDocument={setHistoryDocId} onOpenDocument={openEditor} onBack={() => setPage('documents')} onRefresh={refresh} />}
        {page === 'settings' && <SettingsPage kit={kit} dark={dark} demoState={demoState} onDemoState={setPageDemoState} onTheme={() => setDark(!dark)} onBrandLogos={openBrandLogos} onRefresh={refresh} onToast={showToast} />}
        {page === 'compare' && <RouteContent kit={kit} route={comparisonRoute} componentProps={{
          kit, theme: dark ? 'dark' : 'light', documents, projects, onSelect: setKit,
          onEnter: (nextKit) => { setKit(nextKit); goToPage('documents') },
          onBack: () => setPage('home'), onStart: () => openStudio(),
          onOpenDocument: openEditor, onCreateDocument: openDocumentForm,
        }} />}
        </>}
    </KitChrome>
    {brandLogosOpen && <BrandLogoPicker kit={kit} logos={logos} selected={brandLogo} error={brandLogoError} onChoose={chooseBrandLogo} onClose={() => setBrandLogosOpen(false)} />}
    {toast && <div className={`toast-message ${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}><span>{toast.tone === 'success' ? '✓' : '!'}</span>{toast.text}</div>}
    {projectDialog && <ProjectDialog kit={kit} project={projectDialog === 'edit' ? editingProject : null} onClose={() => { setProjectDialog(null); setEditingProject(null) }} onSubmit={projectDialog === 'edit' ? updateProject : createProject} />}
    {docDialogKit && <DocumentDialog kit={docDialogKit} projects={projects} initialProjectId={kit === 'align' && page === 'documents' && projects.some((project) => project.id === documentQueue.projectId) ? documentQueue.projectId : undefined} onClose={() => setDocDialogKit(null)} onSubmit={createDocument} />}
  </>
}

function readKit(): UiKit {
  const value = new URLSearchParams(window.location.search).get('kit') ?? localStorage.getItem('lingxi-ui-kit')
  return value === 'align' || value === 'daisy' || value === 'heroui' ? value : 'coss'
}

function readPage(): PageKey {
  const params = new URLSearchParams(window.location.search)
  const candidate = params.get('page') ?? params.get('view')
  const pageKeys: PageKey[] = ['home', 'projects', 'documents', 'canvas', 'templates', 'knowledge', 'agents', 'prompts', 'history', 'settings', 'studio', 'editor', 'compare']
  return candidate && pageKeys.includes(candidate as PageKey) ? candidate as PageKey : 'home'
}

function readDocumentId(): string {
  return new URLSearchParams(window.location.search).get('documentId') ?? 'doc-001'
}

function readDemoStates(): Partial<Record<PageKey, DemoPageState>> {
  const page = readPage()
  const stored = localStorage.getItem('lingxi-demo-page-states')
  let states: Partial<Record<PageKey, DemoPageState>> = {}
  if (stored) {
    try { states = JSON.parse(stored) as Partial<Record<PageKey, DemoPageState>> } catch { states = {} }
  } else {
    const legacy = localStorage.getItem('lingxi-demo-page-state')
    if (isDemoPageState(legacy)) states[page] = legacy
    localStorage.removeItem('lingxi-demo-page-state')
  }
  const requested = new URLSearchParams(window.location.search).get('demoState')
  if (isDemoPageState(requested)) states[page] = requested
  return states
}

function isDemoPageState(value: string | null): value is DemoPageState {
  return value === 'success' || value === 'loading' || value === 'empty' || value === 'error' || value === 'permission'
}
