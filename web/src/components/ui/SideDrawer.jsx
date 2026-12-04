import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function SideDrawer({ open, title, subtitle, onOpenChange, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape' && open) onOpenChange(false)
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, onOpenChange])

  if (!open) return null

  return (
    <aside
      ref={ref}
      className="animate-slide-in-right fixed inset-y-0 right-0 z-40 w-full max-w-md border-l border-white/70 bg-white/95 shadow-sidebar backdrop-blur-xl"
    >
      <div className="flex h-14 items-center justify-between border-b border-white/70 px-4">
        <div className="min-w-0">
          {subtitle && <div className="truncate text-xs font-semibold uppercase tracking-widest text-slate-400">{subtitle}</div>}
          <div className="truncate text-sm font-extrabold text-slate-950">{title}</div>
        </div>
        <button
          type="button"
          className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100"
          onClick={() => onOpenChange(false)}
          aria-label="关闭抽屉"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="h-[calc(100dvh-3.5rem)] overflow-y-auto p-4">{children}</div>
    </aside>
  )
}

