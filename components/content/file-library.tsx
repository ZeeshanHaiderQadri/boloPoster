'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  Check,
  Copy,
  Download,
  File,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  Grid2X2,
  Image as ImageIcon,
  List,
  Loader2,
  Pencil,
  Presentation,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Dialog } from '@/components/ui/dialog'
import { formatBytes, formatDate, type FileType, type ProjectDTO, type StoredFile } from '@/lib/content-types'

const typeLabels: Record<FileType, string> = {
  image: 'Image',
  video: 'Video',
  document: 'Document',
  archive: 'Archive',
  code: 'Code',
  presentation: 'Presentation',
  spreadsheet: 'Spreadsheet',
}

const typeIcons = {
  image: ImageIcon,
  video: Video,
  document: FileText,
  archive: Archive,
  code: FileCode2,
  presentation: Presentation,
  spreadsheet: FileSpreadsheet,
}

const typeColors: Record<FileType, string> = {
  image: 'text-[#5ee7c6]',
  video: 'text-[#f59e8c]',
  document: 'text-[#7bb8ff]',
  archive: 'text-[#d4a5ff]',
  code: 'text-[#a5d66f]',
  presentation: 'text-[#ffc078]',
  spreadsheet: 'text-[#8dd89a]',
}

const accept = '.jpg,.jpeg,.png,.gif,.webp,.avif,.mp4,.mov,.webm,.pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx,.zip,.js,.ts,.jsx,.tsx,.py,.json'
const imageAccept = '.jpg,.jpeg,.png,.gif,.webp,.avif'

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

function FilePreview({ file, large = false }: { file: StoredFile; large?: boolean }) {
  const Icon = typeIcons[file.type] || File
  if (file.type === 'image') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={file.url} alt={file.name} className={clsx('h-full w-full object-cover', large && 'max-h-[52vh]')} loading="lazy" />
    )
  }
  if (file.type === 'video') {
    return <video src={file.url} controls={large} preload="metadata" className="h-full w-full object-contain" aria-label={`Preview of ${file.name}`} />
  }
  return (
    <div className={clsx('flex h-full w-full items-center justify-center bg-white/[0.025]', large ? 'min-h-64' : 'min-h-32')}>
      <div className="text-center">
        <Icon className={clsx('mx-auto h-10 w-10', typeColors[file.type])} strokeWidth={1.4} aria-hidden="true" />
        {large && <p className="mt-4 max-w-sm break-words px-6 text-sm text-white/55">{file.name}</p>}
      </div>
    </div>
  )
}

export function FileLibrary({ mode = 'all' }: { mode?: 'all' | 'images' }) {
  const [files, setFiles] = useState<StoredFile[]>([])
  const [projects, setProjects] = useState<ProjectDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [projectId, setProjectId] = useState('all')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [uploadProject, setUploadProject] = useState('')
  const [uploadTags, setUploadTags] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editTags, setEditTags] = useState('')
  const [editProject, setEditProject] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<StoredFile | null>(null)
  const [deleting, setDeleting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [filesResponse, projectsResponse] = await Promise.all([
        fetch('/api/files', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
      ])
      if (!filesResponse.ok) throw new Error(await readError(filesResponse))
      if (!projectsResponse.ok) throw new Error(await readError(projectsResponse))
      const filesData = await filesResponse.json()
      const projectsData = await projectsResponse.json()
      setFiles(filesData.files)
      setProjects(projectsData.projects)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load your local library.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const requestedProject = new URLSearchParams(window.location.search).get('project')
    if (requestedProject) setProjectId(requestedProject)
  }, [load])

  const visibleFiles = useMemo(() => {
    const term = search.trim().toLowerCase()
    return files.filter((file) => {
      if (mode === 'images' && file.type !== 'image') return false
      if (type !== 'all' && file.type !== type) return false
      if (projectId !== 'all' && file.projectId !== projectId) return false
      return !term || file.name.toLowerCase().includes(term) || file.tags.some((tag) => tag.toLowerCase().includes(term))
    })
  }, [files, mode, projectId, search, type])

  const selectedFile = files.find((file) => file.id === selectedId) || null
  const totalSize = files.reduce((sum, file) => sum + file.size, 0)

  function addFiles(incoming: FileList | File[]) {
    const additions = Array.from(incoming)
    const allowed = additions.filter((file) => mode !== 'images' || file.type.startsWith('image/'))
    if (allowed.length !== additions.length) toast.error('Choose image files for the image library.')
    const oversized = allowed.filter((file) => file.size > 25 * 1024 * 1024)
    if (oversized.length) toast.error('Each file must be 25 MB or smaller.')
    const valid = allowed.filter((file) => file.size <= 25 * 1024 * 1024)
    setPendingFiles((current) => [...current, ...valid].slice(0, 20))
  }

  async function uploadFiles(event: React.FormEvent) {
    event.preventDefault()
    if (!pendingFiles.length || uploading) return
    setUploading(true)
    let uploaded = 0
    const queue = [...pendingFiles]
    try {
      for (const pending of queue) {
        const form = new FormData()
        form.append('file', pending)
        if (uploadProject) form.append('projectId', uploadProject)
        if (uploadTags.trim()) form.append('tags', uploadTags.trim())
        const response = await fetch('/api/files', { method: 'POST', body: form })
        if (!response.ok) throw new Error(`${pending.name}: ${await readError(response)}`)
        uploaded += 1
        setPendingFiles(queue.slice(uploaded))
      }
      toast.success(`${uploaded} ${uploaded === 1 ? 'file' : 'files'} saved locally.`)
      setUploadOpen(false)
      setPendingFiles([])
      setUploadTags('')
      setUploadProject('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      await load()
    } catch (uploadError) {
      setPendingFiles(queue.slice(uploaded))
      toast.error(uploaded ? `${uploaded} saved. ${uploadError instanceof Error ? uploadError.message : 'Upload failed.'}` : uploadError instanceof Error ? uploadError.message : 'Upload failed.')
      await load()
    } finally {
      setUploading(false)
    }
  }

  function openEditor(file: StoredFile) {
    setSelectedId(file.id)
    setEditing(true)
    setEditName(file.name)
    setEditTags(file.tags.join(', '))
    setEditProject(file.projectId || '')
  }

  async function saveMetadata(event: React.FormEvent) {
    event.preventDefault()
    if (!selectedFile || saving) return
    setSaving(true)
    try {
      const response = await fetch(`/api/files/${selectedFile.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          tags: editTags.split(',').map((tag) => tag.trim()).filter(Boolean),
          projectId: editProject || null,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      toast.success('File details updated.')
      setEditing(false)
      await load()
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Could not update this file.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteFile() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      const response = await fetch(`/api/files/${deleteTarget.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      toast.success('File removed from local storage.')
      if (selectedId === deleteTarget.id) setSelectedId(null)
      setDeleteTarget(null)
      await load()
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : 'Could not delete this file.')
    } finally {
      setDeleting(false)
    }
  }

  async function copyLink(file: StoredFile) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${file.url}`)
      toast.success('Local preview link copied.')
    } catch {
      toast.error('Clipboard access is unavailable in this browser.')
    }
  }

  return (
    <div className="mx-auto max-w-7xl p-4 pt-8 md:p-6 md:pt-10 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">{mode === 'images' ? 'Images' : 'Files'}</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-white/50">
            {mode === 'images' ? 'Your local image library, ready for posts and project covers.' : 'Upload, organize, and preview your content. Nothing leaves this device.'}
          </p>
        </div>
        <button type="button" onClick={() => setUploadOpen(true)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#00d4aa] px-4 text-[13px] font-semibold text-[#06231d] transition-colors hover:bg-[#5ee7c6] disabled:opacity-50">
          <Upload className="h-4 w-4" /> Upload {mode === 'images' ? 'images' : 'files'}
        </button>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-white/10 py-3 text-[12px] text-white/45">
        <span><strong className="font-medium text-white/80">{mode === 'images' ? files.filter((file) => file.type === 'image').length : files.length}</strong> {mode === 'images' ? 'images' : 'files'}</span>
        <span><strong className="font-medium text-white/80">{formatBytes(mode === 'images' ? files.filter((file) => file.type === 'image').reduce((sum, file) => sum + file.size, 0) : totalSize)}</strong> stored locally</span>
        <span className="ml-auto hidden items-center gap-1.5 text-[#72d9be] sm:flex"><Check className="h-3.5 w-3.5" /> Local storage</span>
      </div>

      <div className="mt-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
          <label className="relative flex min-h-10 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 focus-within:border-[#00d4aa]/60">
            <Search className="h-4 w-4 shrink-0 text-white/35" aria-hidden="true" />
            <span className="sr-only">Search {mode === 'images' ? 'images' : 'files'}</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search names or tags" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-white/35" />
          </label>
          {mode === 'all' && (
            <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by file type" className="min-h-10 rounded-lg border border-white/10 bg-[#141419] px-3 text-[13px] text-white/65">
              <option value="all">All types</option>
              {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}s</option>)}
            </select>
          )}
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Filter by project" className="min-h-10 rounded-lg border border-white/10 bg-[#141419] px-3 text-[13px] text-white/65">
            <option value="all">All projects</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </div>
        <div className="flex w-fit rounded-lg border border-white/10 bg-white/5 p-1" aria-label="Library view">
          <button type="button" onClick={() => setView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'} className={clsx('rounded-md p-2', view === 'grid' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white')}><Grid2X2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'} className={clsx('rounded-md p-2', view === 'list' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white')}><List className="h-4 w-4" /></button>
        </div>
      </div>

      {loading ? (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4" aria-label="Loading local library">
          {Array.from({ length: 8 }).map((_, index) => <div key={index} className="aspect-[4/5] animate-pulse rounded-xl border border-white/10 bg-white/5" />)}
        </div>
      ) : error ? (
        <div className="mt-8 rounded-xl border border-red-400/20 bg-red-400/5 p-8 text-center">
          <p className="text-sm text-red-200">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-4 rounded-lg border border-white/15 px-4 py-2 text-[13px] hover:bg-white/10">Try again</button>
        </div>
      ) : visibleFiles.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-white/15 px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#00d4aa]/10 text-[#5ee7c6]"><Upload className="h-5 w-5" /></div>
          <h2 className="mt-4 text-base font-semibold">{files.length ? 'No matching files' : `Your ${mode === 'images' ? 'image library' : 'file library'} is empty`}</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-white/45">{files.length ? 'Try a different search or clear the filters.' : `Upload ${mode === 'images' ? 'images' : 'files'} to keep your content organized and available on this device.`}</p>
          <button type="button" onClick={() => files.length ? (setSearch(''), setType('all'), setProjectId('all')) : setUploadOpen(true)} className="mt-5 rounded-lg bg-white/10 px-4 py-2 text-[13px] font-medium hover:bg-white/15">{files.length ? 'Clear filters' : `Upload ${mode === 'images' ? 'images' : 'files'}`}</button>
        </div>
      ) : view === 'grid' ? (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {visibleFiles.map((file) => {
            const Icon = typeIcons[file.type] || File
            return (
              <article key={file.id} className="group overflow-hidden rounded-xl border border-white/10 bg-white/[0.035] transition-colors hover:border-white/20">
                <button type="button" onClick={() => setSelectedId(file.id)} className="relative block aspect-[4/3] w-full overflow-hidden text-left" aria-label={`Preview ${file.name}`}>
                  <FilePreview file={file} />
                  <span className="absolute left-2 top-2 rounded-md border border-white/10 bg-black/65 px-2 py-1 text-[10px] font-medium text-white/75 backdrop-blur-sm">{typeLabels[file.type]}</span>
                </button>
                <div className="p-3">
                  <button type="button" onClick={() => setSelectedId(file.id)} className="block max-w-full truncate text-left text-[13px] font-medium hover:text-[#5ee7c6]">{file.name}</button>
                  <p className="mt-1 text-[11px] text-white/40">{formatBytes(file.size)} · {formatDate(file.createdAt)}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-[10px] text-white/40"><Folder className="h-3 w-3 shrink-0" />{file.projectName || 'Unassigned'}</span>
                    <div className="flex shrink-0 gap-1">
                      <a href={`${file.url}?download=1`} download={file.name} className="rounded-md p-1.5 text-white/45 hover:bg-white/10 hover:text-white" aria-label={`Download ${file.name}`}><Download className="h-3.5 w-3.5" /></a>
                      <button type="button" onClick={() => setDeleteTarget(file)} className="rounded-md p-1.5 text-white/45 hover:bg-red-400/10 hover:text-red-300" aria-label={`Delete ${file.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-xl border border-white/10">
          <div className="hidden grid-cols-[minmax(0,1fr)_110px_140px_130px_100px] gap-4 border-b border-white/10 bg-white/5 px-4 py-3 text-[10px] font-medium uppercase tracking-wider text-white/40 md:grid">
            <span>Name</span><span>Size</span><span>Project</span><span>Added</span><span className="text-right">Actions</span>
          </div>
          {visibleFiles.map((file) => {
            const Icon = typeIcons[file.type] || File
            return (
              <div key={file.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-white/10 px-3 py-3 last:border-0 hover:bg-white/[0.025] md:grid-cols-[minmax(0,1fr)_110px_140px_130px_100px] md:gap-4 md:px-4">
                <button type="button" onClick={() => setSelectedId(file.id)} className="flex min-w-0 items-center gap-3 text-left">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5"><Icon className={clsx('h-4 w-4', typeColors[file.type])} /></span>
                  <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{file.name}</span><span className="mt-0.5 block text-[10px] text-white/40 md:hidden">{formatBytes(file.size)} · {file.projectName || 'Unassigned'}</span></span>
                </button>
                <span className="hidden text-[11px] text-white/45 md:block">{formatBytes(file.size)}</span>
                <span className="hidden truncate text-[11px] text-white/45 md:block">{file.projectName || 'Unassigned'}</span>
                <span className="hidden text-[11px] text-white/45 md:block">{formatDate(file.createdAt)}</span>
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openEditor(file)} className="rounded-md p-2 text-white/45 hover:bg-white/10 hover:text-white" aria-label={`Edit ${file.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                  <a href={`${file.url}?download=1`} download={file.name} className="rounded-md p-2 text-white/45 hover:bg-white/10 hover:text-white" aria-label={`Download ${file.name}`}><Download className="h-3.5 w-3.5" /></a>
                  <button type="button" onClick={() => setDeleteTarget(file)} className="rounded-md p-2 text-white/45 hover:bg-red-400/10 hover:text-red-300" aria-label={`Delete ${file.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={uploadOpen} onClose={() => !uploading && setUploadOpen(false)} title={`Upload ${mode === 'images' ? 'images' : 'files'}`} description="Files are saved to your local Bolo Poster workspace.">
        <form onSubmit={uploadFiles} className="space-y-4 p-5">
          <div
            onDragOver={(event) => { event.preventDefault(); setDragActive(true) }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => { event.preventDefault(); setDragActive(false); addFiles(event.dataTransfer.files) }}
            className={clsx('rounded-xl border border-dashed p-6 text-center transition-colors', dragActive ? 'border-[#00d4aa] bg-[#00d4aa]/5' : 'border-white/20 bg-white/[0.025]')}
          >
            <Upload className="mx-auto h-6 w-6 text-[#5ee7c6]" />
            <p className="mt-3 text-[13px] text-white/65">Drop {mode === 'images' ? 'images' : 'files'} here, or choose from your device</p>
            <p className="mt-1 text-[11px] text-white/35">Up to 25 MB per file</p>
            <input ref={fileInputRef} type="file" multiple accept={mode === 'images' ? imageAccept : accept} onChange={(event) => event.target.files && addFiles(event.target.files)} className="mt-4 block w-full text-[12px] file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
          </div>
          {pendingFiles.length > 0 && (
            <div className="max-h-36 space-y-2 overflow-y-auto">
              {pendingFiles.map((file, index) => (
                <div key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-[12px]">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-white/40" /><span className="min-w-0 flex-1 truncate">{file.name}</span><span className="shrink-0 text-white/35">{formatBytes(file.size)}</span>
                  <button type="button" onClick={() => setPendingFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name}`} className="text-white/40 hover:text-white"><X className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-[12px] text-white/60">Project<select value={uploadProject} onChange={(event) => setUploadProject(event.target.value)} className="block min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px] text-white"><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
            <label className="space-y-1.5 text-[12px] text-white/60">Tags<input value={uploadTags} onChange={(event) => setUploadTags(event.target.value)} placeholder="campaign, launch" className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px] outline-none placeholder:text-white/25 focus:border-[#00d4aa]/60" /></label>
          </div>
          <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
            <button type="button" disabled={uploading} onClick={() => setUploadOpen(false)} className="rounded-lg px-4 py-2 text-[13px] text-white/60 hover:bg-white/10 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={!pendingFiles.length || uploading} className="inline-flex min-w-28 items-center justify-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-50">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{uploading ? 'Uploading' : 'Upload'}</button>
          </div>
        </form>
      </Dialog>

      <Dialog open={Boolean(selectedFile && !editing)} onClose={() => setSelectedId(null)} title={selectedFile?.name || 'File preview'} description={selectedFile ? `${typeLabels[selectedFile.type]} · ${formatBytes(selectedFile.size)} · Added ${formatDate(selectedFile.createdAt)}` : undefined} className="max-w-3xl">
        {selectedFile && (
          <div>
            <div className="flex max-h-[55vh] min-h-48 items-center justify-center overflow-auto bg-black/30 p-4"><FilePreview file={selectedFile} large /></div>
            <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-4">
              {selectedFile.tags.map((tag) => <span key={tag} className="rounded-full bg-white/5 px-2.5 py-1 text-[10px] text-white/55">{tag}</span>)}
              <span className="mr-auto text-[11px] text-white/40">{selectedFile.projectName || 'Unassigned'}</span>
              <button type="button" onClick={() => void copyLink(selectedFile)} className="rounded-lg p-2 text-white/55 hover:bg-white/10 hover:text-white" aria-label="Copy local link"><Copy className="h-4 w-4" /></button>
              <button type="button" onClick={() => openEditor(selectedFile)} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-[12px] hover:bg-white/10"><Pencil className="h-3.5 w-3.5" /> Edit details</button>
              <a href={`${selectedFile.url}?download=1`} download={selectedFile.name} className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-3 py-2 text-[12px] font-semibold text-[#06231d] hover:bg-[#5ee7c6]"><Download className="h-3.5 w-3.5" /> Download</a>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={editing} onClose={() => !saving && setEditing(false)} title="Edit file details" description="Organize this asset without changing its contents.">
        <form onSubmit={saveMetadata} className="space-y-4 p-5">
          <label className="block space-y-1.5 text-[12px] text-white/60">Name<input required maxLength={180} value={editName} onChange={(event) => setEditName(event.target.value)} className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px] outline-none focus:border-[#00d4aa]/60" /></label>
          <label className="block space-y-1.5 text-[12px] text-white/60">Project<select value={editProject} onChange={(event) => setEditProject(event.target.value)} className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px]"><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="block space-y-1.5 text-[12px] text-white/60">Tags<input value={editTags} onChange={(event) => setEditTags(event.target.value)} placeholder="campaign, launch" className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0f0f14] px-3 text-[13px] outline-none focus:border-[#00d4aa]/60" /><span className="block text-[10px] font-normal text-white/30">Separate tags with commas.</span></label>
          <div className="flex justify-end gap-2 border-t border-white/10 pt-4"><button type="button" disabled={saving} onClick={() => setEditing(false)} className="rounded-lg px-4 py-2 text-[13px] text-white/60 hover:bg-white/10">Cancel</button><button type="submit" disabled={saving || !editName.trim()} className="inline-flex min-w-24 items-center justify-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save changes</button></div>
        </form>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} title="Delete this file?" description="The file will be permanently removed from this device. This cannot be undone.">
        <div className="p-5">
          {deleteTarget && <div className="flex items-center gap-3 rounded-lg bg-white/5 p-3"><FileText className="h-4 w-4 shrink-0 text-white/45" /><span className="min-w-0 flex-1 truncate text-[13px]">{deleteTarget.name}</span><span className="text-[11px] text-white/35">{formatBytes(deleteTarget.size)}</span></div>}
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)} className="rounded-lg px-4 py-2 text-[13px] text-white/60 hover:bg-white/10">Keep file</button><button type="button" disabled={deleting} onClick={() => void deleteFile()} className="inline-flex items-center gap-2 rounded-lg bg-red-400 px-4 py-2 text-[13px] font-semibold text-[#2b0909] hover:bg-red-300 disabled:opacity-50">{deleting && <Loader2 className="h-4 w-4 animate-spin" />} Delete permanently</button></div>
        </div>
      </Dialog>
    </div>
  )
}
