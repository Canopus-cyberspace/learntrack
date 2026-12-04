export default function Card({ children, className = '', interactive = false, padding = 'p-6' }) {
  return (
    <div className={`${interactive ? 'card-interactive' : 'card-elevated'} ${padding} ${className}`}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        {title && <h3 className="text-base font-extrabold tracking-tight text-slate-950">{title}</h3>}
        {subtitle && <p className="mt-1 text-sm leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  )
}
