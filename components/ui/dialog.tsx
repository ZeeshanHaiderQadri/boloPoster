'use client'

import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import clsx from 'clsx'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}

export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className={clsx('m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl border border-white/15 bg-[#141419] p-0 text-white shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm', className)}
    >
      <div className="flex items-start gap-4 border-b border-white/10 p-5">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-lg font-semibold tracking-tight">{title}</h2>
          {description && <p id={descriptionId} className="mt-1 text-[13px] leading-5 text-white/50">{description}</p>}
        </div>
        <button type="button" onClick={onClose} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white" aria-label="Close dialog">
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
