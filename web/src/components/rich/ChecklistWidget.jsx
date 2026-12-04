import { useState } from 'react'
import { Check, Square } from 'lucide-react'

/** 多选清单，提交后作为用户回复继续对话 */
export default function ChecklistWidget({ widget, onSubmit, disabled }) {
  const [selected, setSelected] = useState(() => new Set())
  const options = widget.options || []

  const toggle = (id) => {
    if (disabled) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const submit = () => {
    if (disabled || selected.size === 0) return
    const values = options.filter((o) => selected.has(o.id)).map((o) => o.value || o.label)
    onSubmit?.(`我的学习目标：${values.join('、')}`)
  }

  return (
    <div className="my-3 rounded-2xl border border-violet-500/25 bg-violet-500/5 p-3">
      {widget.title && <p className="mb-2 text-sm font-semibold text-white">{widget.title}</p>}
      <div className="space-y-1.5">
        {options.map((opt) => {
          const active = selected.has(opt.id)
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(opt.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition ${
                active ? 'text-brand-200' : 'text-slate-400 hover:text-slate-200'
              } disabled:opacity-50`}
            >
              {active ? (
                <Check className="h-4 w-4 shrink-0 text-brand-400" />
              ) : (
                <Square className="h-4 w-4 shrink-0 text-slate-500" />
              )}
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={submit}
        disabled={disabled || selected.size === 0}
        className="mt-3 w-full rounded-xl border border-brand-500/40 bg-brand-500/15 py-2 text-sm font-medium text-brand-200 transition hover:bg-brand-500/25 disabled:opacity-40"
      >
        确认我的选择
      </button>
    </div>
  )
}
