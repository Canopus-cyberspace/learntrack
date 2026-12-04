export default function StatCard({ label, value, hint, trend, accent = 'brand' }) {
  const borders = {
    brand: 'border-brand-200',
    emerald: 'border-emerald-200',
    amber: 'border-amber-200',
    slate: 'border-slate-200',
  }
  return (
    <div className={`card-elevated border-l-2 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft ${borders[accent] || borders.brand}`}>
      <div className="metric-label">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="metric-value">{value}</span>
        {trend && <span className="text-xs font-medium text-emerald-600">{trend}</span>}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  )
}
