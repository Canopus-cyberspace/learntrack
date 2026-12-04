export default function LoadingState({ label = '加载中...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
      <div className="relative">
        <div className="absolute inset-0 animate-ping rounded-full bg-brand-200 opacity-30" />
        <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-200 bg-white shadow-soft">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        </div>
      </div>
      <p className="mt-5 animate-pulse-soft text-sm text-slate-500">{label}</p>
    </div>
  )
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="card-elevated space-y-3 p-6">
      <div className="skeleton h-4 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-3" style={{ width: `${100 - i * 15}%` }} />
      ))}
    </div>
  )
}
