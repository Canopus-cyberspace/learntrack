import { useState } from 'react'
import { ArrowRight, GitBranch, GitCompare, ListOrdered, Workflow } from 'lucide-react'
import BinaryTreeSvg from './BinaryTreeSvg'
import ConceptGraphSvg from './ConceptGraphSvg'
import MermaidDiagram from './MermaidDiagram'
import {
  buildAlgoFlowMermaid,
  buildCompareFlowMermaid,
  enrichVisualForDisplay,
  pickDiagramType,
  sanitizeMermaid,
} from '../../utils/diagramLayout'
import { buildMermaidFromVisual } from '../../utils/tutorVisual'

const TABS = [
  { id: 'structure', label: '结构图', icon: GitBranch },
  { id: 'flow', label: '算法流程', icon: Workflow },
  { id: 'compare', label: '认知对比', icon: GitCompare },
]

function SidePanel({ side, tone }) {
  if (!side) return null
  const headerTone =
    tone === 'left'
      ? 'border-slate-200 bg-slate-50 text-slate-700'
      : 'border-brand-200 bg-brand-50 text-brand-800'

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
      <div className={`border-b px-3 py-2 ${headerTone}`}>
        <div className="text-xs font-bold">{side.title}</div>
        {side.caption && <div className="text-[10px] opacity-75">{side.caption}</div>}
      </div>
      <div className="min-h-[160px] bg-gradient-to-b from-slate-50/80 to-white p-3">
        <ConceptGraphSvg nodes={side.nodes} edges={side.edges} direction="TB" />
      </div>
      {side.snippet && (
        <p className="border-t border-slate-100 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
          {side.snippet}
        </p>
      )}
    </div>
  )
}

function StepTimeline({ steps = [] }) {
  if (!steps.length) return null
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex min-w-max items-start gap-0">
        {steps.map((s, i) => (
          <div key={s.order || s.title} className="flex items-start">
            <div className="flex w-28 flex-col items-center px-1 text-center">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white shadow-soft">
                {s.order ?? i + 1}
              </span>
              <p className="mt-1.5 text-[11px] font-semibold text-slate-800">{s.title}</p>
              {s.detail && (
                <p className="mt-0.5 line-clamp-3 text-[10px] leading-snug text-slate-500">{s.detail}</p>
              )}
            </div>
            {i < steps.length - 1 && (
              <ArrowRight className="mx-0.5 mt-2 h-4 w-4 shrink-0 text-slate-300" />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function TutorVisualPanel({ visual, loading, progress, question = '' }) {
  const [tab, setTab] = useState(null)

  if (loading && !visual) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        <p className="text-sm text-slate-500">{progress || '正在绘制结构图与流程图…'}</p>
      </div>
    )
  }

  if (!visual) {
    return (
      <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-200 p-8">
        <p className="text-sm text-slate-400">提问后将生成树结构图、算法流程图与认知对比</p>
      </div>
    )
  }

  const enriched = enrichVisualForDisplay(visual, question)
  const { metrics = [], left, right, bridge, steps = [], takeaway, lens, tree } = enriched
  const diagramType = pickDiagramType(enriched, question)
  const flowChart = sanitizeMermaid(enriched.mermaid_flow || buildAlgoFlowMermaid(steps) || buildMermaidFromVisual(enriched))
  const compareChart = sanitizeMermaid(enriched.mermaid_compare || buildCompareFlowMermaid(left, right, bridge))
  const activeTab = tab ?? (diagramType === 'tree' ? 'structure' : 'flow')

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-base font-bold text-slate-800">{visual.title}</h4>
          {visual.subtitle && <p className="mt-0.5 text-xs text-slate-500">{visual.subtitle}</p>}
        </div>
        {lens && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-[10px] font-semibold text-white">
            <Workflow className="h-3 w-3" />
            {lens}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100/80 p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              activeTab === id ? 'bg-white text-brand-700 shadow-soft' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'structure' && (
        <div className="rounded-2xl border border-brand-100 bg-gradient-to-b from-white to-brand-50/20 p-3 shadow-soft">
          {diagramType === 'tree' && tree?.nodes?.length ? (
            <BinaryTreeSvg tree={tree} />
          ) : (
            <MermaidDiagram chart={compareChart} minHeight={200} />
          )}
        </div>
      )}

      {activeTab === 'flow' && (
        <div className="rounded-2xl border border-sky-100 bg-gradient-to-b from-white to-sky-50/20 p-3 shadow-soft">
          <MermaidDiagram chart={flowChart} minHeight={220} />
        </div>
      )}

      {activeTab === 'compare' && (
        <div className="grid gap-2 lg:grid-cols-[1fr_auto_1fr] lg:items-stretch">
          <SidePanel side={left} tone="left" />
          <div className="flex flex-row items-center justify-center gap-1 px-1 lg:flex-col lg:py-6">
            <div className="rounded-full bg-rose-50 px-2 py-1 text-center text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">
              {bridge?.label || '认知跳转'}
            </div>
            <ArrowRight className="hidden h-5 w-5 text-slate-300 lg:block" />
            <ArrowRight className="h-5 w-5 rotate-90 text-slate-300 lg:hidden" />
            {bridge?.hint && (
              <p className="max-w-[7rem] text-center text-[10px] leading-snug text-slate-500">{bridge.hint}</p>
            )}
          </div>
          <SidePanel side={right} tone="right" />
        </div>
      )}

      {metrics.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center shadow-soft"
            >
              <div className="text-[10px] font-medium text-slate-400">{m.label}</div>
              <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-800">{m.value}</div>
            </div>
          ))}
        </div>
      )}

      {steps.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-soft">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-700">
            <ListOrdered className="h-3.5 w-3.5 text-brand-600" />
            理解路径
          </div>
          <StepTimeline steps={steps} />
        </div>
      )}

      {takeaway && (
        <div className="rounded-xl border border-brand-100 bg-brand-50/80 px-3 py-2 text-xs text-brand-900">
          <span className="font-bold">要点：</span>
          {takeaway}
        </div>
      )}
    </div>
  )
}
