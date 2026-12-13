export type FileType = 'image' | 'video' | 'document' | 'archive' | 'code' | 'presentation' | 'spreadsheet'

export interface StoredFile {
  id: string
  name: string
  type: FileType
  size: number
  mimeType: string
  createdAt: string
  updatedAt: string
  url: string
  tags: string[]
  projectId: string | null
  projectName: string | null
  public: boolean
  width: number | null
  height: number | null
  duration: number | null
}

export interface ProjectDTO {
  id: string
  name: string
  description: string
  coverImage: string | null
  status: 'active' | 'archived'
  tags: string[]
  fileCount: number
  postCount: number
  createdAt: string
  updatedAt: string
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** index
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))
}
