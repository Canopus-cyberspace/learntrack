import { NavLink, Outlet, useParams } from 'react-router-dom'
import { ArrowLeft, Brain, ClipboardCheck, FileText, GraduationCap, MessageSquare, Network, Route } from 'lucide-react'

const TABS = [
  { to: 'chat', label: '对话', icon: MessageSquare },
  { to: 'tutor', label: '辅导', icon: GraduationCap },
  { to: 'profile', label: '画像', icon: Brain },
  { to: 'path', label: '路径', icon: Route },
  { to: 'resources', label: '资料', icon: FileText },
  { to: 'evidence', label: '证据', icon: Network },
  { to: 'evaluation', label: '评估', icon: ClipboardCheck },
]

export default function CourseLayout() {
  const { courseId: raw } = useParams()
  const courseId = decodeURIComponent(raw || '')

  return (
    <div className="page-enter flex h-[calc(100dvh-7.5rem)] min-h-[520px] flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <NavLink
          to="/app/courses"
          className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          全部课程
        </NavLink>
        <h1 className="text-lg font-extrabold text-slate-950">{courseId}</h1>
        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-semibold text-brand-700">
          课程工作台
        </span>
      </div>

      <div className="mb-3 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 p-1 shadow-xs">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={`/app/c/${encodeURIComponent(courseId)}/${to}`}
            className={({ isActive }) =>
              `inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                isActive ? 'bg-brand-600 text-white shadow-soft' : 'text-slate-600 hover:bg-slate-50'
              }`
            }
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </NavLink>
        ))}
      </div>

      <div className="min-h-0 flex-1">
        <Outlet context={{ courseId }} />
      </div>
    </div>
  )
}
