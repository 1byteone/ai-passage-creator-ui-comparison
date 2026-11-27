import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Project, UiKit } from '../lib/types'
import { UiButton, UiInput, UiSelect, UiTextarea } from './primitives'
import { WorkspaceOverlay } from './WorkspaceOverlay'

const projectSchema = z.object({
  name: z.string().trim().min(1, '请填写项目名称。').max(60, '名称最多 60 个字。'),
  description: z.string().max(240, '描述最多 240 个字。'),
  tags: z.string(),
})
type ProjectForm = z.infer<typeof projectSchema>

export function ProjectDialog({ kit, project, onClose, onSubmit }: { kit: UiKit; project: Project | null; onClose: () => void; onSubmit: (input: Pick<Project, 'name' | 'description' | 'tags'>) => Promise<void> }) {
  const form = useForm<ProjectForm>({ resolver: zodResolver(projectSchema), defaultValues: { name: project?.name ?? '', description: project?.description ?? '', tags: project?.tags.join(', ') ?? '' } })
  const nameErrorId = 'project-name-error'
  const descriptionErrorId = 'project-description-error'
  const rootErrorId = 'project-form-error'
  useEffect(() => { form.reset({ name: project?.name ?? '', description: project?.description ?? '', tags: project?.tags.join(', ') ?? '' }) }, [project, form])
  const submit = form.handleSubmit(async (values) => {
    try { await onSubmit({ name: values.name, description: values.description, tags: values.tags.split(/[,，]/u).map((tag) => tag.trim()).filter(Boolean) }) }
    catch (error) { form.setError('root', { message: error instanceof Error ? error.message : '保存项目失败。' }) }
  })
  return <DialogShell kit={kit} title={project ? '编辑项目' : '创建项目'} description="项目资料会保存到本地工作区。" onClose={onClose}>
    <form onSubmit={submit} noValidate>
      <label className="form-label">项目名称<UiInput kit={kit} autoFocus maxLength={60} placeholder="例如：品牌内容中心" aria-invalid={form.formState.errors.name ? 'true' : undefined} aria-describedby={form.formState.errors.name ? nameErrorId : undefined} {...form.register('name')} /></label>
      {form.formState.errors.name && <p id={nameErrorId} className="form-error" role="alert">{form.formState.errors.name.message}</p>}
      <label className="form-label">描述<UiTextarea kit={kit} placeholder="这个项目将整理哪些内容？" aria-invalid={form.formState.errors.description ? 'true' : undefined} aria-describedby={form.formState.errors.description ? descriptionErrorId : undefined} {...form.register('description')} /></label>
      {form.formState.errors.description && <p id={descriptionErrorId} className="form-error" role="alert">{form.formState.errors.description.message}</p>}
      <label className="form-label">标签<UiInput kit={kit} placeholder="以逗号分隔，例如：品牌、产品" {...form.register('tags')} /></label>
      {form.formState.errors.root && <p id={rootErrorId} className="form-error" role="alert">{form.formState.errors.root.message}</p>}
      <div className="dialog-actions"><UiButton kit={kit} variant="neutral" onClick={onClose}>取消</UiButton><UiButton kit={kit} variant="primary" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? '保存中…' : project ? '保存修改' : '创建项目'}</UiButton></div>
    </form>
  </DialogShell>
}

const documentSchema = z.object({ title: z.string().trim().min(1, '文章标题不能为空。').max(120, '标题最多 120 个字。'), projectId: z.string() })

export function DocumentDialog({ kit, projects, initialProjectId, onClose, onSubmit }: { kit: UiKit; projects: Project[]; initialProjectId?: string; onClose: () => void; onSubmit: (title: string, projectId: string | null) => Promise<void> }) {
  const form = useForm<z.infer<typeof documentSchema>>({ resolver: zodResolver(documentSchema), defaultValues: { title: '', projectId: initialProjectId ?? projects[0]?.id ?? '' } })
  const titleErrorId = 'document-title-error'
  const rootErrorId = 'document-form-error'
  const submit = form.handleSubmit(async (values) => {
    try { await onSubmit(values.title, values.projectId || null) }
    catch (error) { form.setError('root', { message: error instanceof Error ? error.message : '创建文章失败。' }) }
  })
  return <DialogShell kit={kit} title="新建文章" description="先创建文档，再从空白开始编辑或使用创作向导。" onClose={onClose}>
    <form onSubmit={submit} noValidate>
      <label className="form-label">文章标题<UiInput kit={kit} autoFocus maxLength={120} placeholder="输入文章标题" aria-invalid={form.formState.errors.title ? 'true' : undefined} aria-describedby={form.formState.errors.title ? titleErrorId : undefined} {...form.register('title')} /></label>
      {form.formState.errors.title && <p id={titleErrorId} className="form-error" role="alert">{form.formState.errors.title.message}</p>}
      <label className="form-label">所属项目<UiSelect kit={kit} {...form.register('projectId')}><option value="">未分类</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</UiSelect></label>
      {form.formState.errors.root && <p id={rootErrorId} className="form-error" role="alert">{form.formState.errors.root.message}</p>}
      <div className="dialog-actions"><UiButton kit={kit} variant="neutral" onClick={onClose}>取消</UiButton><UiButton kit={kit} variant="primary" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? '创建中…' : '创建并编辑'}</UiButton></div>
    </form>
  </DialogShell>
}

export const DialogShell = WorkspaceOverlay
