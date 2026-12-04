import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FileText,
  Film,
  Layers,
  MessageSquare,
  Network,
  TriangleAlert,
} from 'lucide-react'
import { fetchGenerationEvidence, fetchResources, fetchTutorHistory, getStoredSessionId } from '../../services/api'
import SideDrawer from './SideDrawer'
import { listTutorVideos } from '../../utils/videoRecords'

/* ------------------------------------------------------------------ */
/*  unified timeline helpers                                           */
/* ------------------------------------------------------------------ */

const TYPE_ICON = {
  doc: FileText,
  mindmap: FileText,
  quiz: FileText,
  code: FileText,
  video: Film,
}

const TYPE_BADGE = {
  doc: { label: '文档', cls: 'badge-neutral' },
  mindmap: { label: '导图', cls: 'badge-brand' },
  quiz: { label: '习题', cls: 'badge-warning' },
  code: { label: '代码', cls: 'badge-neutral' },
  video: { label: '视频', cls: 'badge-brand' },
}

function buildTimeline(resources = [], videos = []) {
  const resItems = resources.map((r) => ({
    kind: 'resource',
    id: r.id,
    title: r.topic || '',
    desc: r.preview || '',
    type: r.type || 'doc',
    to: null, // filled later
  }))

  const vidItems = videos.map((v) => ({
    kind: 'video',
    id: v.id,
    title: v.title || '',
    desc: v.provider || '',
    type: 'video',
    to: null,
    videoId: v.id,
  }))

  return [...resItems, ...vidItems].slice(0, 10)
}

/* ------------------------------------------------------------------ */
/*  component                                                          */
/* ------------------------------------------------------------------ */

export default function TaskDrawer({ open, onOpenChange }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [courseId, setCourseId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [resources, setResources] = useState([])
  const [evidence, setEvidence] = useState(null)
  const [videos, setVideos] = useState([])

  const basePath = useMemo(() => {
    if (!courseId) return '/app'
    return `/app/c/${encodeURIComponent(courseId)}`
  }, [courseId])

  useEffect(() => {
    if (!open) return
    setError('')

    const activeCourseId = localStorage.getItem('activeCourseId') || ''
    const sid = getStoredSessionId(activeCourseId) || getStoredSessionId('')
    setCourseId(activeCourseId)
    setSessionId(sid)
    setEvidence(null)
    setResources([])
    setVideos([])

    if (!sid) return

    setLoading(true)
    Promise.all([fetchResources(sid), fetchGenerationEvidence(sid), fetchTutorHistory(sid)])
      .then(([r, e, t]) => {
        setResources(r.resources || [])
        setEvidence(e)
        setVideos(listTutorVideos(t.history || [], { newestFirst: true }))
      })
      .catch((err) => setError(err.message || '加载失败'))
      .finally(() => setLoading(false))
  }, [open])

  /* ---- derived data ---- */

  const timeline = useMemo(() => buildTimeline(resources, videos), [resources, videos])

  const resolvedTimeline = useMemo(
    () =>
      timeline.map((item) => {
        if (item.kind === 'video') {
          return { ...item, to: `${basePath}/video?focus=${encodeURIComponent(item.videoId)}` }
        }
        return {
          ...item,
          to: `${basePath}/resources?topic=${encodeURIComponent(item.title)}&type=${encodeURIComponent(item.type)}`,
        }
      }),
    [timeline, basePath],
  )

  const isEmpty = !loading && resources.length === 0 && videos.length === 0

  /* ---- render ---- */

  return (
    <SideDrawer open={open} onOpenChange={onOpenChange} subtitle="Task Center" title="任务中心">
      {/* ---- error ---- */}
      {error && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <div className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="h-4 w-4" />
            加载失败
          </div>
          <p className="mt-2 leading-relaxed">{error}</p>
        </div>
      )}

      {/* ---- session badge ---- */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-slate-500">
            <MessageSquare className="h-3.5 w-3.5" />
            会话
          </div>
          <span className="truncate font-mono text-xs text-slate-700">
            {sessionId ? `${sessionId.slice(0, 18)}…` : '—'}
          </span>
        </div>
      </div>

      {/* ---- no-session empty state ---- */}
      {!sessionId && (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center">
          <Layers className="mx-auto h-8 w-8 text-slate-300" />
          <div className="mt-3 text-sm font-semibold text-slate-800">暂无可追踪的任务</div>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            先进入导学或资源工坊创建一次会话。
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link to={`${basePath}/chat`} className="btn-primary">
              去 AI 导学
            </Link>
            <Link to={`${basePath}/resources`} className="btn-secondary">
              去资源工坊
            </Link>
          </div>
        </div>
      )}

      {sessionId && (
        <div className="space-y-5">
          {/* ---- summary stats ---- */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-3 py-3">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">资源</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-950">
                {loading ? '—' : resources.length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-3 py-3">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">视频</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-950">
                {loading ? '—' : videos.length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-3 py-3">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">证据</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-950">
                {loading ? '—' : evidence?.resource_count ?? 0}
              </div>
            </div>
          </div>

          {/* ---- evidence compact ---- */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                <Network className="h-4 w-4" />
                协同证据
              </div>
              <Link to={`${basePath}/evidence`} className="btn-ghost px-3 text-xs">
                打开
              </Link>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/70 bg-white/60 px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">审阅覆盖</div>
                <div className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                  {evidence?.review?.reviewed_count ?? '—'} / {evidence?.resource_count ?? '—'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/70 bg-white/60 px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">最新告警</div>
                <div className="mt-1 line-clamp-2 text-sm text-slate-700">
                  {evidence?.review?.latest_warning || '无'}
                </div>
              </div>
            </div>
          </div>

          {/* ---- unified timeline ---- */}
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">任务时间线</div>

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={`sk-${i}`} className="skeleton h-12 w-full rounded-2xl" />
                ))}
              </div>
            ) : isEmpty ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-4 py-8 text-center">
                <Layers className="mx-auto h-7 w-7 text-slate-300" />
                <div className="mt-2 text-sm font-semibold text-slate-800">暂无任务记录</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  去资源工坊生成资料，或在教材辅导中生成视频讲解。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {resolvedTimeline.map((item, idx) => {
                  const badge = TYPE_BADGE[item.type] || TYPE_BADGE.doc
                  const Icon = TYPE_ICON[item.type] || FileText
                  return (
                    <Link
                      key={`${item.kind}-${item.id || idx}`}
                      to={item.to}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">{item.title}</span>
                          <span className={`${badge.cls} shrink-0 text-[10px]`}>{badge.label}</span>
                        </div>
                        <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">{item.desc}</div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* ---- quick actions ---- */}
          <div className="grid gap-2 sm:grid-cols-2">
            <Link to={`${basePath}/resources`} className="btn-secondary justify-center">
              <FileText className="h-4 w-4" />
              继续生成
            </Link>
            <Link to={`${basePath}/evidence`} className="btn-primary justify-center">
              <Network className="h-4 w-4" />
              查看证据
            </Link>
          </div>
        </div>
      )}
    </SideDrawer>
  )
}
