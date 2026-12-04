const STEPS = [
  { id: 'profile', label: 'Profile', title: '画像抽取' },
  { id: 'orch', label: 'Orchestrator', title: '任务调度' },
  { id: 'workers', label: '5× Worker', title: '资源生成' },
  { id: 'review', label: 'Reviewer', title: '知识审阅' },
  { id: 'path', label: 'PathPlanner', title: '路径推送' },
]

export default function AgentPipeline({ activeStep = 'orch', compact = false }) {
  const activeIndex = Math.max(0, STEPS.findIndex((s) => s.id === activeStep))

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? 'text-[10px]' : 'text-xs'}`}>
      {STEPS.map((s, i) => {
        const on = s.id === activeStep
        const done = i < activeIndex
        return (
          <div key={s.id} className="flex items-center gap-2">
            <div
              className={`group flex items-center gap-2 rounded-full border px-3 py-1.5 font-medium transition-all duration-300 ${
                on
                  ? 'border-brand-300 bg-brand-50 text-brand-700 shadow-glow'
                  : done
                    ? 'border-brand-100 bg-white text-brand-600'
                    : 'border-slate-200 bg-white/80 text-slate-500'
              }`}
              title={s.title}
            >
              <span
                className={`h-2 w-2 rounded-full transition-all duration-300 ${
                  on ? 'animate-pulse-soft bg-brand-500 shadow-glow' : done ? 'bg-brand-300' : 'bg-slate-300'
                }`}
              />
              {compact ? s.label : s.title}
            </div>
            {i < STEPS.length - 1 && (
              <span className={`h-px w-5 transition-colors duration-300 ${done || on ? 'bg-brand-300' : 'bg-slate-200'}`}>
                <span className="sr-only">到下一步</span>
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
