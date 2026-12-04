import { useState } from 'react'
import { Check } from 'lucide-react'

export default function ChoiceWidget({ widget, onSubmit, disabled }) {
  const mode = widget.mode === 'multi' ? 'multi' : 'single'
  const [selected, setSelected] = useState(() => new Set())
  const options = widget.options || []

  const toggle = (id) => {
    if (disabled) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (mode === 'single') {
        return new Set([id])
      }
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const submit = () => {
    if (disabled || selected.size === 0) return
    const values = options
      .filter((o) => selected.has(o.id))
      .map((o) => o.value || o.label)
    onSubmit?.(mode === 'single' ? values[0] : values.join('；'))
  }

  return (
    <div className="my-3 rounded-2xl border border-brand-500/25 bg-brand-500/5 p-3">
      {widget.title && <p className="mb-2 text-sm font-semibold text-white">{widget.title}</p>}
      <div className="space-y-2">
        {options.map((opt) => {
          const active = selected.has(opt.id)
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(opt.id)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                active
                  ? 'border-brand-400 bg-brand-500/20 text-white'
                  : 'border-panel-border bg-panel-muted/60 text-slate-300 hover:border-brand-500/40'
              } disabled:opacity-50`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                  active ? 'border-brand-400 bg-brand-500 text-white' : 'border-slate-500'
                }`}
              >
                {active && <Check className="h-3.5 w-3.5" />}
              </span>
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={submit}
        disabled={disabled || selected.size === 0}
        className="btn-primary mt-3 w-full py-2 text-sm disabled:opacity-40"
      >
        {mode === 'multi' ? '确认选择' : '提交'}
      </button>
    </div>
  )
}
