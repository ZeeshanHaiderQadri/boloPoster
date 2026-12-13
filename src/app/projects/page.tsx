'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Archive,
  ArrowUpRight,
  CalendarDays,
  FileText,
  Folder,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Dialog } from '@/components/ui/dialog'
import { formatDate, type ProjectDTO, type StoredFile } from '@/lib/content-types'

interface ProjectForm {
  name: string
  description: string
  tags: string
  status: 'active' | 'archived'
  coverImage: string
}

const emptyForm: ProjectForm = { name: '', description: '', tags: '', status: 'active', coverImage: '' }

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

function ProjectLibrary() {
  const [projects, setProjects] = useState<ProjectDTO[]>([])
  const [images, setImages] = useState<StoredFile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'archived'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ProjectForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProjectDTO | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [projectsResponse, filesResponse] = await Promise.all([
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/files', { cache: 'no-store' }),
      ])
      if (!projectsResponse.ok) throw new Error(await readError(projectsResponse))
      if (!filesResponse.ok) throw new Error(await readError(filesResponse))
      const projectsData = await projectsResponse.json()
      const filesData = await filesResponse.json()
      setProjects(projectsData.projects)
      setImages(filesData.files.filter((file: StoredFile) => file.type === 'image'))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load projects.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const visibleProjects = useMemo(() => {
    const term = search.trim().toLowerCase()
    return projects.filter((project) => {
      if (status !== 'all' && project.status !== status) return false
      return !term || project.name.toLowerCase().includes(term) || project.description.toLowerCase().includes(term) || project.tags.some((tag) => tag.toLowerCase().includes(term))
    })
  }, [projects, search, status])

  const activeCount = projects.filter((project) => project.status === 'active').length
  const fileCount = projects.reduce((sum, project) => sum + project.fileCount, 0)
  const postCount = projects.reduce((sum, project) => sum + project.postCount, 0)

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  function openEdit(project: ProjectDTO) {
    setEditingId(project.id)
    setForm({ name: project.name, description: project.description, tags: project.tags.join(', '), status: project.status, coverImage: project.coverImage || '' })
    setFormOpen(true)
  }

  async function saveProject(event: React.FormEvent) {
    event.preventDefault()
    if (saving || !form.name.trim()) return
    setSaving(true)
    try {
      const response = await fetch(editingId ? `/api/projects/${editingId}` : '/api/projects', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim(),
          tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
          status: form.status,
          coverImage: form.coverImage || null,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      toast.success(editingId ? 'Project updated.' : 'Project created.')
      setFormOpen(false)
      await load()
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Could not save this project.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleArchive(project: ProjectDTO) {
    if (updatingId) return
    setUpdatingId(project.id)
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: project.status === 'active' ? 'archived' : 'active' }),
      })
      if (!response.ok) throw new Error(await readError(response))
      toast.success(project.status === 'active' ? 'Project archived.' : 'Project restored.')
      await load()
    } catch (archiveError) {
      toast.error(archiveError instanceof Error ? archiveError.message : 'Could not update this project.')
    } finally {
      setUpdatingId(null)
    }
  }

  async function deleteProject() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      const response = await fetch(`/api/projects/${deleteTarget.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      toast.success('Project deleted. Its files are still in your library.')
      setDeleteTarget(null)
      await load()
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : 'Could not delete this project.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl p-4 pt-8 md:p-6 md:pt-10 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Projects</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-white/50">Group assets and content around the work that matters.</p>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#00d4aa] px-4 text-[13px] font-semibold text-[#06231d] transition-colors hover:bg-[#5ee7c6]"><Plus className="h-4 w-4" /> New project</button>
      </div>

      <div className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-4">
        {[
          { label: 'All projects', value: projects.length },
          { label: 'Active', value: activeCount },
          { label: 'Project files', value: fileCount },
          { label: 'Project posts', value: postCount },
        ].map((stat) => (
          <div key={stat.label} className="bg-[#101015] px-4 py-4">
            <p className="text-[10px] font-medium uppercase tracking-wider text-white/35">{stat.label}</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex min-h-10 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 focus-within:border-[#00d4aa]/60">
          <Search className="h-4 w-4 text-white/35" aria-hidden="true" /><span className="sr-only">Search projects</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects or tags" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-white/35" />
        </label>
        <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} aria-label="Filter projects by status" className="min-h-10 rounded-lg border border-white/10 bg-[#141419] px-3 text-[13px] text-white/65">
          <option value="all">All projects</option><option value="active">Active</option><option value="archived">Archived</option>
        </select>
      </div>

      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-72 animate-pulse rounded-xl border border-white/10 bg-white/5" />)}</div>
      ) : error ? (
        <div className="mt-8 rounded-xl border border-red-400/20 bg-red-400/5 p-8 text-center"><p className="text-sm text-red-200">{error}</p><button type="button" onClick={() => void load()} className="mt-4 rounded-lg border border-white/15 px-4 py-2 text-[13px] hover:bg-white/10">Try again</button></div>
      ) : visibleProjects.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-white/15 px-6 py-16 text-center">
          <Folder className="mx-auto h-10 w-10 text-[#5ee7c6]" strokeWidth={1.4} />
          <h2 className="mt-4 text-base font-semibold">{projects.length ? 'No matching projects' : 'Start your first project'}</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-white/45">{projects.length ? 'Try another search or status filter.' : 'Create a home for a campaign, client, or content series.'}</p>
          <button type="button" onClick={projects.length ? () => { setSearch(''); setStatus('all') } : openCreate} className="mt-5 rounded-lg bg-white/10 px-4 py-2 text-[13px] font-medium hover:bg-white/15">{projects.length ? 'Clear filters' : 'New project'}</button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleProjects.map((project) => (
            <article key={project.id} className="group overflow-hidden rounded-xl border border-white/10 bg-white/[0.035] transition-colors hover:border-white/20">
              <Link href={`/files?project=${project.id}`} className="relative block aspect-[16/8] overflow-hidden bg-[#121219] text-left" aria-label={`Open files in ${project.name}`}>
                {project.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={project.coverImage} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" loading="lazy" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#00d4aa]/10 via-transparent to-[#1d9bf0]/10"><Folder className="h-9 w-9 text-white/20" strokeWidth={1.2} /></div>
                )}
                <span className={clsx('absolute left-3 top-3 rounded-full border px-2.5 py-1 text-[10px] font-medium backdrop-blur-sm', project.status === 'active' ? 'border-[#00d4aa]/25 bg-[#08251f]/85 text-[#75e5c9]' : 'border-white/15 bg-black/60 text-white/55')}>{project.status}</span>
                <span className="absolute bottom-3 right-3 rounded-lg border border-white/10 bg-black/60 p-2 text-white/70 opacity-0 transition-opacity group-hover:opacity-100"><ArrowUpRight className="h-4 w-4" /></span>
              </Link>
              <div className="p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1"><h2 className="truncate text-[15px] font-semibold">{project.name}</h2><p className="mt-1 line-clamp-2 min-h-10 text-[12px] leading-5 text-white/45">{project.description || 'No description yet.'}</p></div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => openEdit(project)} className="rounded-md p-1.5 text-white/40 hover:bg-white/10 hover:text-white" aria-label={`Edit ${project.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => setDeleteTarget(project)} className="rounded-md p-1.5 text-white/40 hover:bg-red-400/10 hover:text-red-300" aria-label={`Delete ${project.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-4 border-t border-white/10 pt-3 text-[11px] text-white/40">
                  <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />{project.fileCount} files</span>
                  <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{project.postCount} posts</span>
                  <button type="button" disabled={Boolean(updatingId)} onClick={() => void toggleArchive(project)} className="ml-auto inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 hover:bg-white/10 hover:text-white disabled:opacity-50"><Archive className="h-3 w-3" />{updatingId === project.id ? 'Updating…' : project.status === 'active' ? 'Archive' : 'Restore'}</button>
                </div>
                {project.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{project.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-white/45">{tag}</span>)}</div>}
                <p className="mt-3 text-[10px] text-white/25">Updated {formatDate(project.updatedAt)}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={formOpen} onClose={() => !saving && setFormOpen(false)} title={editingId ? 'Edit project' : 'New project'} description="Keep related assets and content together in your local workspace.">
        <form onSubmit={saveProject} className="space-y-4 p-5">
          <label className="block space-y-1.5 text-[12px] text-white/60">Project name<input autoFocus required maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Summer launch" className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px] outline-none placeholder:text-white/25 focus:border-[#00d4aa]/60" /></label>
          <label className="block space-y-1.5 text-[12px] text-white/60">Description<textarea maxLength={600} rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="What is this project for?" className="w-full resize-y rounded-lg border border-white/15 bg-[#0f0f14] px-3 py-2 text-[13px] leading-5 outline-none placeholder:text-white/25 focus:border-[#00d4aa]/60" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-[12px] text-white/60">Status<select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as ProjectForm['status'] }))} className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px]"><option value="active">Active</option><option value="archived">Archived</option></select></label>
            <label className="block space-y-1.5 text-[12px] text-white/60">Cover image<select value={form.coverImage} onChange={(event) => setForm((current) => ({ ...current, coverImage: event.target.value }))} className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px]"><option value="">No cover</option>{images.map((image) => <option key={image.id} value={image.url}>{image.name}</option>)}</select></label>
          </div>
          {!images.length && <p className="flex items-center gap-2 text-[11px] text-white/35"><ImageIcon className="h-3.5 w-3.5" />Upload an image in your library to use it as a cover.</p>}
          <label className="block space-y-1.5 text-[12px] text-white/60">Tags<input value={form.tags} onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))} placeholder="campaign, launch" className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px] outline-none placeholder:text-white/25 focus:border-[#00d4aa]/60" /><span className="block text-[10px] font-normal text-white/30">Separate tags with commas.</span></label>
          <div className="flex justify-end gap-2 border-t border-white/10 pt-4"><button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="rounded-lg px-4 py-2 text-[13px] text-white/60 hover:bg-white/10">Cancel</button><button type="submit" disabled={saving || !form.name.trim()} className="inline-flex min-w-28 items-center justify-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />}{editingId ? 'Save changes' : 'Create project'}</button></div>
        </form>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} title="Delete this project?" description="The project will be removed. Uploaded files will remain in your library and become unassigned.">
        <div className="p-5">
          {deleteTarget && <div className="rounded-lg bg-white/5 p-3"><p className="truncate text-[13px] font-medium">{deleteTarget.name}</p><p className="mt-1 text-[11px] text-white/40">{deleteTarget.fileCount} files will be kept</p></div>}
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)} className="rounded-lg px-4 py-2 text-[13px] text-white/60 hover:bg-white/10">Cancel</button><button type="button" disabled={deleting} onClick={() => void deleteProject()} className="inline-flex items-center gap-2 rounded-lg bg-red-400 px-4 py-2 text-[13px] font-semibold text-[#2b0909] hover:bg-red-300 disabled:opacity-50">{deleting && <Loader2 className="h-4 w-4 animate-spin" />} Delete project</button></div>
        </div>
      </Dialog>
    </div>
  )
}

export default function ProjectsPage() {
  return <ProjectLibrary />
}
