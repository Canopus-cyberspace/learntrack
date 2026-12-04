export default function PageHeader({ icon: Icon, title, subtitle, action, badge, eyebrow = '' }) {
  return (
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4 animate-slide-up">
      <div className="flex items-start gap-4">
        {Icon && (
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-200/70 bg-gradient-to-br from-white to-brand-50 text-brand-600 shadow-soft transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-card">
            <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-400" />
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div>
          {eyebrow && <div className="mb-1 text-[9px] font-extrabold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</div>}
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">{title}</h1>
            {badge && <span className="badge-brand">{badge}</span>}
          </div>
          {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0 animate-fade-in">{action}</div>}
    </div>
  )
}
