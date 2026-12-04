import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Brain, Database, FileText, Film, LayoutDashboard, Network, Route } from 'lucide-react'
import {
  fetchGenerationEvidence,
  fetchKnowledgeStatus,
  fetchPath,
  fetchProfile,
  fetchResources,
  fetchTutorHistory,
  getStoredSessionId,
} from '../../services/api'
import PageHeader from '../../components/ui/PageHeader'
import SessionHint from '../../components/SessionHint'
import { listTutorVideos } from '../../utils/videoRecords'

function readActiveSessionId() {
  const course = localStorage.getItem('activeCourseId') || ''
  if (course) return getStoredSessionId(course)
  return localStorage.getItem('sessionId') || ''
}

function SummaryCard({ icon: Icon, title, value, desc, actionTo, actionLabel }) {
  return (
    <div className="card-interactive group flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="metric-label">{title}</div>
          <div className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">{value}</div>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-600 transition-all group-hover:bg-brand-600 group-hover:text-white">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-500">{desc}</p>
      <Link
        to={actionTo}
        className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700"
      >
        {actionLabel} <ArrowRight className="h-3 w-3" />
      </Link>
    </div>
  )
}

export default function OverviewPage() {
  const activeCourse = localStorage.getItem('activeCourseId') || ''
  const [sessionId, setSessionId] = useState(readActiveSessionId)
  const [profile, setProfile] = useState(null)
  const [resourceCount, setResourceCount] = useState(0)
  const [recentResources, setRecentResources] = useState([])
  const [evidence, setEvidence] = useState(null)
  const [videos, setVideos] = useState([])
  const [pathInfo, setPathInfo] = useState({ done: 0, total: 0, activeTopic: '' })
  const [kb, setKb] = useState({ ready: false, fileCount: 0, chunkCount: 0 })
  const [errors, setErrors] = useState([])

  const reportError = (label, err) => {
    const message = `${label}：${err?.message || '加载失败'}`
    setErrors((current) => [...current.filter((item) => !item.startsWith(`${label}：`)), message])
  }

  const clearError = (label) => {
    setErrors((current) => current.filter((item) => !item.startsWith(`${label}：`)))
  }

  useEffect(() => {
    setSessionId(readActiveSessionId())
  }, [])

  useEffect(() => {
    if (!sessionId) return
    setErrors([])
    fetchProfile(sessionId).then((data) => { setProfile(data); clearError('学习画像') }).catch((err) => reportError('学习画像', err))
    fetchResources(sessionId)
      .then((d) => {
        const list = d.resources || []
        setResourceCount(list.length)
        setRecentResources(list.slice(0, 6))
        clearError('学习资源')
      })
      .catch((err) => reportError('学习资源', err))
    fetchGenerationEvidence(sessionId).then((data) => { setEvidence(data); clearError('协同证据') }).catch((err) => reportError('协同证据', err))
    fetchTutorHistory(sessionId)
      .then((d) => { setVideos(listTutorVideos(d.history || [], { newestFirst: true })); clearError('辅导记录') })
      .catch((err) => reportError('辅导记录', err))
    fetchPath(sessionId)
      .then((d) => {
        const steps = d.path || []
        const progress = d.progress || 0
        const active = steps.find((s) => !s.completed && s.step > progress) || steps[progress]
        setPathInfo({
          done: progress,
          total: d.total || steps.length || 0,
          activeTopic: active?.topic || '',
        })
        clearError('学习路径')
      })
      .catch((err) => reportError('学习路径', err))
  }, [sessionId])

  useEffect(() => {
    fetchKnowledgeStatus()
      .then((k) => {
        setKb({
          ready: !!k.chroma_ready,
          fileCount: k.file_count || 0,
          chunkCount: k.chunk_count || 0,
        })
        clearError('知识库')
      })
      .catch((err) => reportError('知识库', err))
  }, [])

  if (!sessionId) {
    return (
      <div className="page-enter">
        <PageHeader
          icon={LayoutDashboard}
          title="概览总结"
          subtitle="开始学习会话后，可在这里查看画像、知识库、资料和路径总结"
        />
        <SessionHint
          message={
            activeCourse
              ? `检测到最近学习的课程「${activeCourse}」，请进入课程对话后再查看概览。`
              : undefined
          }
        />
      </div>
    )
  }

  const dimensions = profile?.dimensions || {}
  const pct = profile ? Math.round((profile.completeness || 0) * 100) : 0
  const filled = Object.values(dimensions).filter((v) => v && v !== '待补充' && v !== '待了解').length
  const pathPct = pathInfo.total > 0 ? Math.round((pathInfo.done / pathInfo.total) * 100) : 0
  const currentGoal = dimensions.learning_goal || '暂未形成明确学习目标'
  const weakPoints = profile?.full_profile?.weak_points || []

  return (
    <div className="page-enter mx-auto max-w-6xl space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        title="概览总结"
        subtitle={
          activeCourse
            ? `当前课程：${activeCourse} · 集中查看画像、知识库、资料与路径`
            : '集中查看学生画像、知识库、学习资料和路径进度'
        }
      />

      {errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          部分概览数据加载失败：{errors.join('；')}
        </div>
      )}

      <section className="glass-card overflow-hidden p-0">
        <div className="grid gap-0 lg:grid-cols-[1fr_22rem]">
          <div className="p-6 sm:p-8">
            <div className="text-xs font-semibold tracking-widest text-brand-600">学习概览</div>
            <h2 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-4xl">
              {currentGoal}
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-500">
              {weakPoints.length > 0
                ? `当前建议重点关注：${weakPoints.slice(0, 3).join('、')}。`
                : '随着学习对话和答题记录增加，这里会沉淀更清晰的总结。'}
            </p>
          </div>
          <div className="border-t border-slate-100 bg-gradient-to-br from-brand-50 to-white p-6 lg:border-l lg:border-t-0">
            <div className="metric-label">画像完整度</div>
            <div className="mt-2 text-4xl font-extrabold tabular-nums text-brand-700">{pct}%</div>
            <div className="progress-bar mt-5">
              <div className="progress-bar-fill" style={{ '--bar-width': `${pct}%` }} />
            </div>
            <p className="mt-4 text-sm text-slate-500">已识别维度：{filled} / 6</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={Brain}
          title="学习画像"
          value={`${pct}%`}
          desc={`已识别 ${filled} 个画像维度，用于辅助路径规划和资料生成。`}
          actionTo="/app/profile"
          actionLabel="查看画像"
        />
        <SummaryCard
          icon={Database}
          title="知识库"
          value={kb.ready ? '已就绪' : '待索引'}
          desc={`教材 ${kb.fileCount} 个，知识切片 ${kb.chunkCount} 个。`}
          actionTo="/app/knowledge"
          actionLabel="管理知识库"
        />
        <SummaryCard
          icon={Route}
          title="学习路径"
          value={pathInfo.total ? `${pathPct}%` : '未生成'}
          desc={pathInfo.total ? `当前节点：${pathInfo.activeTopic || '待确认'}。` : '可先根据学习目标生成 7 天路径。'}
          actionTo="/app/path"
          actionLabel="查看路径"
        />
        <SummaryCard
          icon={FileText}
          title="学习资料"
          value={resourceCount}
          desc="已生成的文档、导图、习题与代码会在这里汇总统计。"
          actionTo="/app/resources"
          actionLabel="查看资料"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-3">
        <div className="glass-card p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <div className="metric-label">最近生成</div>
              <h3 className="mt-1 text-lg font-extrabold text-slate-950">资源记录</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                汇总最近生成的学习资料，便于快速回看、复用或补充证据链。
              </p>
            </div>
            <Link to="/app/resources" className="btn-ghost px-3 text-xs">
              全部资源
            </Link>
          </div>

          {recentResources.length > 0 ? (
            <div className="space-y-2">
              {recentResources.map((r) => (
                <Link
                  key={r.id}
                  to={`/app/resources?topic=${encodeURIComponent(r.topic)}&type=${encodeURIComponent(r.type)}`}
                  className="block rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{r.topic}</div>
                      <div className="mt-1 line-clamp-1 text-xs text-slate-500">{r.preview}</div>
                    </div>
                    <span className="badge-brand shrink-0 text-[10px]">{r.type}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              暂无生成记录。可到「资源工坊」输入一个知识点开始生成。
            </div>
          )}
        </div>

        <div className="glass-card p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <div className="metric-label">视频工坊</div>
              <h3 className="mt-1 text-lg font-extrabold text-slate-950">讲解视频</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                从教材辅导沉淀的视频讲解记录，便于随时回看和复习。
              </p>
            </div>
            <Link to="/app/video" className="btn-ghost px-3 text-xs">
              打开
            </Link>
          </div>

          {videos.length > 0 ? (
            <div className="space-y-2">
              {videos.slice(0, 5).map((v) => (
                <Link
                  key={v.id}
                  to={`/app/video?focus=${encodeURIComponent(v.id)}`}
                  className="block rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{v.title}</div>
                      <div className="mt-1 line-clamp-1 text-xs text-slate-500">
                        {v.provider}
                        {v.question ? ` · Q: ${v.question}` : ''}
                      </div>
                    </div>
                    <span className="badge-brand shrink-0 text-[10px]">
                      <span className="inline-flex items-center gap-1">
                        <Film className="h-3 w-3" />
                        视频
                      </span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              暂无视频记录。可到「教材辅导」选择“视频讲解”生成一次内容。
            </div>
          )}
        </div>

        <div className="glass-card p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <div className="metric-label">协同证据</div>
              <h3 className="mt-1 text-lg font-extrabold text-slate-950">可追溯指标</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                汇总生成数量、审阅覆盖与最新提醒。
              </p>
            </div>
            <Link to="/app/evidence" className="btn-ghost px-3 text-xs">
              打开证据页
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                <FileText className="h-4 w-4" />
                资源数量
              </div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
                {evidence?.resource_count ?? resourceCount}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                <Network className="h-4 w-4" />
                审阅覆盖
              </div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
                {evidence?.review?.reviewed_count ?? '—'}
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white/70 p-4">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">最新告警</div>
            <div className="mt-2 text-sm leading-relaxed text-slate-700">
              {evidence?.review?.latest_warning || '无'}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
