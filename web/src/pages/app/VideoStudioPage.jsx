import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Film, Play, Search, Sparkles, TriangleAlert } from 'lucide-react'

import { CourseSessionHint } from '../../components/SessionHint'
import SideDrawer from '../../components/ui/SideDrawer'
import EmptyState from '../../components/ui/EmptyState'
import LoadingState from '../../components/ui/LoadingState'
import PageHeader from '../../components/ui/PageHeader'
import { useCourseSession } from '../../hooks/useCourseSession'
import { fetchTutorHistory } from '../../services/api'
import { listTutorVideos } from '../../utils/videoRecords'

export default function VideoStudioPage() {
  const { courseId, sessionId, inCourse } = useCourseSession()
  const [params, setParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [videos, setVideos] = useState([])
  const [providerFilter, setProviderFilter] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [active, setActive] = useState(null)

  useEffect(() => {
    if (!sessionId) return
    setLoading(true)
    setError('')
    fetchTutorHistory(sessionId)
      .then((d) => {
        setVideos(listTutorVideos(d.history || [], { newestFirst: true }))
      })
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }, [sessionId])

  const providers = useMemo(() => {
    const set = new Set()
    videos.forEach((v) => set.add(v.provider || '视频讲解'))
    return ['all', ...Array.from(set)]
  }, [videos])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return videos.filter((v) => {
      if (providerFilter !== 'all' && v.provider !== providerFilter) return false
      if (!kw) return true
      return (
        (v.title || '').toLowerCase().includes(kw) ||
        (v.question || '').toLowerCase().includes(kw) ||
        (v.provider || '').toLowerCase().includes(kw)
      )
    })
  }, [videos, providerFilter, keyword])

  useEffect(() => {
    const focus = params.get('focus') || ''
    if (!focus) return
    if (loading) return
    const match = videos.find((v) => v.id === focus)
    if (!match) return
    setActive(match)
    setDrawerOpen(true)
  }, [params, loading, videos])

  const basePath = useMemo(() => {
    if (!courseId) return '/app'
    return `/app/c/${encodeURIComponent(courseId)}`
  }, [courseId])

  if (!sessionId) {
    return inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />
  }

  return (
    <div className="page-enter space-y-6">
      {drawerOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
          aria-label="关闭视频详情"
        />
      )}

      <PageHeader
        icon={Film}
        title="视频工坊"
        subtitle="汇总教材辅导的公开视频讲解记录，支持回看、复用与证据沉淀"
        action={
          <div className="flex items-center gap-2">
            <Link to={`${basePath}/tutor`} className="btn-secondary">
              去教材辅导
            </Link>
            <Link to={`${basePath}/evidence`} className="btn-secondary">
              去协同证据
            </Link>
          </div>
        }
      />

      <div className="hero-card p-5 sm:p-6">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
              <Sparkles className="h-3.5 w-3.5" />
              Video Studio
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">把关键知识点沉淀为可回看的讲解视频</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
              这里汇总当前会话中所有可用的视频讲解记录，便于回看和复习。
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <div className="text-[10px] uppercase tracking-widest text-brand-50/70">视频数量</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-white">{videos.length}</div>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <div className="text-[10px] uppercase tracking-widest text-brand-50/70">会话</div>
              <div className="mt-1 text-xs font-mono text-brand-50/90">{sessionId.slice(0, 10)}…</div>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="label-field">搜索</div>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-3 py-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="按标题 / 问题 / 提供方过滤"
                className="w-full border-0 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {providers.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProviderFilter(p)}
                className={`tag-chip ${providerFilter === p ? 'tag-chip-active' : 'tag-chip-inactive'}`}
              >
                {p === 'all' ? '全部' : p}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>显示 {filtered.length} / {videos.length}</span>
          {providerFilter !== 'all' && (
            <button
              type="button"
              className="btn-ghost px-3 text-xs"
              onClick={() => setProviderFilter('all')}
            >
              清除筛选
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <div className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="h-4 w-4" />
            加载失败
          </div>
          <p className="mt-2 leading-relaxed">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="glass-card">
          <LoadingState label="视频记录加载中..." />
        </div>
      ) : videos.length === 0 ? (
        <div className="glass-card p-5">
          <EmptyState
            icon={Film}
            title="暂无视频讲解记录"
            description="先到「教材辅导」选择“视频讲解”生成一次内容，这里会自动汇总展示。"
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-5">
          <EmptyState icon={Film} title="没有匹配的视频" description="尝试清除筛选条件或更换关键词。" />
        </div>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setActive(v)
                setDrawerOpen(true)
                setParams((prev) => {
                  const next = new URLSearchParams(prev)
                  next.set('focus', v.id)
                  return next
                })
              }}
              className="card-interactive p-5 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-500">{v.provider}</div>
                  <div className="mt-1 line-clamp-2 text-base font-semibold text-slate-950">{v.title}</div>
                </div>
                <span className="rounded-2xl border border-brand-200 bg-brand-50 p-2 text-brand-700">
                  <Play className="h-4 w-4" />
                </span>
              </div>
              {v.question && <div className="mt-3 line-clamp-2 text-sm text-slate-500">Q: {v.question}</div>}
              <div className="mt-3 line-clamp-1 text-xs text-slate-400">{v.videoUrl}</div>
            </button>
          ))}
        </section>
      )}

      <SideDrawer
        open={drawerOpen}
        onOpenChange={(next) => {
          setDrawerOpen(next)
          if (!next) {
            setActive(null)
            setParams((prev) => {
              const nextParams = new URLSearchParams(prev)
              nextParams.delete('focus')
              return nextParams
            })
          }
        }}
        subtitle="Video Detail"
        title={active?.title || '视频详情'}
      >
        {active ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-900 p-3">
              <video key={active.videoUrl} src={active.videoUrl} controls playsInline className="aspect-video w-full rounded-xl bg-black" />
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">元信息</div>
              <div className="mt-3 space-y-2 text-sm text-slate-700">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">提供方</span>
                  <span className="font-semibold text-slate-900">{active.provider}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">链接</span>
                  <span className="truncate font-mono text-xs text-slate-700">{active.videoUrl}</span>
                </div>
              </div>
            </div>

            {active.summary && (
              <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 text-sm text-slate-700">
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">摘要</div>
                <p className="mt-2 leading-relaxed">{active.summary}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => window.open(active.videoUrl, '_blank', 'noreferrer')}>
                打开视频
              </button>
              <Link to={`${basePath}/tutor`} className="btn-secondary">
                回到教材辅导
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-sm text-slate-500">
            选择一条视频记录后可查看详情。
          </div>
        )}
      </SideDrawer>
    </div>
  )
}
