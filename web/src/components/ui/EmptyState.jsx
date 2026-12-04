import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
  children,
}) {
  return (
    <div className="relative isolate flex animate-fade-in flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed border-brand-200/70 bg-white/75 px-6 py-16 text-center shadow-card backdrop-blur">
      <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-56 w-56 -translate-x-1/2 rounded-full bg-brand-100/55 blur-3xl" />
      {Icon && (
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-200 bg-gradient-to-br from-white to-brand-50 text-brand-600 shadow-soft transition-transform duration-300 hover:-translate-y-1 hover:shadow-card">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h3 className="text-base font-extrabold text-slate-950">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">{description}</p>}
      {children}
      {actionLabel && actionTo && (
        <Link to={actionTo} className="btn-primary mt-5">
          {actionLabel}
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
      {actionLabel && onAction && !actionTo && (
        <button type="button" onClick={onAction} className="btn-primary mt-5">
          {actionLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
