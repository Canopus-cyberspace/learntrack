import { MessageSquare, Plus, Trash2 } from 'lucide-react'
import { formatSessionTime } from '../../utils/dateTime'

export default function ChatSidebar({
  sessions,
  activeSessionId,
  loading,
  onNewChat,
  onSelect,
  onDelete,
  courseId,
}) {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200/80 bg-slate-50/90 lg:w-60">
      <div className="border-b border-slate-200/80 p-3">
        <button
          type="button"
          onClick={onNewChat}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white shadow-soft transition hover:bg-brand-700 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          新建对话
        </button>
        {courseId && (
          <p className="mt-2 truncate text-center text-[10px] font-medium text-slate-500">{courseId}</p>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {sessions.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-slate-400">暂无对话，点击上方新建</p>
        )}
        {sessions.map((s) => {
          const active = s.session_id === activeSessionId
          return (
            <div
              key={s.session_id}
              className={`group mb-1 flex items-stretch gap-0.5 rounded-xl transition ${
                active ? 'bg-white shadow-soft ring-1 ring-brand-200' : 'hover:bg-white/80'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(s.session_id)}
                className={`flex min-w-0 flex-1 items-start gap-2 px-3 py-2.5 text-left ${
                  active ? 'text-slate-900' : 'text-slate-600'
                }`}
              >
                <MessageSquare className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${active ? 'text-brand-600' : 'text-slate-400'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{s.title || '新对话'}</span>
                  <span className="text-[10px] text-slate-400">{formatSessionTime(s.created_at)}</span>
                </span>
              </button>
              {onDelete && (
                <button
                  type="button"
                  title="删除对话"
                  disabled={loading}
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(s.session_id)
                  }}
                  className="mr-1 hidden shrink-0 self-center rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 group-hover:inline-flex disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
