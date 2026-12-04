import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, FileText, Network, Route, ShieldCheck } from 'lucide-react'
import AgentPipeline from '../../components/AgentPipeline'
import { CourseSessionHint } from '../../components/SessionHint'
import LoadingState from '../../components/ui/LoadingState'
import PageHeader from '../../components/ui/PageHeader'
import SideDrawer from '../../components/ui/SideDrawer'
import { useCourseSession } from '../../hooks/useCourseSession'
import { useCourseContext } from '../../hooks/useCourseContext'
import { fetchGenerationEvidence, fetchKnowledgeStatus } from '../../services/api'

const TYPE_LABELS = { doc: '文档', mindmap: '导图', quiz: '习题', code: '代码', video: '视频' }

function MetricCard({ label, value, desc }) {
  return (
    <div className="card-interactive p-5">
      <div className="metric-label">{label}</div>
      <div className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">{value}</div>
      <p className="mt-3 text-sm leading-relaxed text-slate-500">{desc}</p>
    </div>
  )
}

export default function EvidencePage() {
  const { courseId, inCourse } = useCourseContext()
  const { sessionId } = useCourseSession()
  const [evidence, setEvidence] = useState(null)
  const [kb, setKb] = useState(null)
  const [loading, setLoading] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [activeItem, setActiveItem] = useState(null)

  useEffect(() => {
    if (!sessionId) return
    setLoading(true)
    Promise.all([fetchGenerationEvidence(sessionId), fetchKnowledgeStatus()])
      .then(([evidenceData, kbData]) => {
        setEvidence(evidenceData)
        setKb(kbData)
      })
      .finally(() => setLoading(false))
  }, [sessionId])

  if (!sessionId) {
    return inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />
  }

  if (loading || !evidence || !kb) {
    return (
      <div className="glass-card">
        <LoadingState label="协同证据加载中..." />
      </div>
    )
  }

  const featuredCourse = kb.featured_course
  const typeEntries = Object.entries(evidence.types || {})
  const timeline = evidence.timeline || []

  return (
    <div className="page-enter space-y-6">
      {drawerOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
          aria-label="关闭证据详情"
        />
      )}

      <PageHeader
        icon={Network}
        title="多智能体协同证据"
        subtitle="集中查看调度、生成、审阅与推送记录"
        badge={timeline.length > 0 ? '有会话证据' : '等待生成'}
        action={
          <Link to={courseId ? `/app/c/${encodeURIComponent(courseId)}/resources` : '/app/resources'} className="btn-secondary">
            去资料生成
          </Link>
        }
      />

      <div className="hero-card p-5 sm:p-6">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
              <ShieldCheck className="h-3.5 w-3.5" />
              协同记录
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">完整的协同链路</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
              当前会话的资料生成会经过任务调度、内容生成、质量审阅，再推送到学习路径。
            </p>
          </div>
          <AgentPipeline activeStep={timeline.length > 0 ? 'path' : 'orch'} />
        </div>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="生成资源"
          value={evidence.resource_count}
          desc="当前学习会话中已落库的资源总数。"
        />
        <MetricCard
          label="审阅覆盖"
          value={`${evidence.review.reviewed_count}/${evidence.resource_count}`}
          desc="带 Reviewer 审阅元数据的资源数量。"
        />
        <MetricCard
          label="平均重叠度"
          value={evidence.review.avg_overlap ?? '—'}
          desc="资源内容与知识库命中片段的一致性指标。"
        />
        <MetricCard
          label="主课程完整度"
          value={
            featuredCourse?.target_chapter_count
              ? `${featuredCourse.chapter_count}/${featuredCourse.target_chapter_count}`
              : '—'
          }
          desc={kb.featured_summary || '课程知识库当前状态。'}
        />
      </section>

      <section className="glass-card p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="metric-label">证据卡片</div>
            <h3 className="mt-1 text-lg font-extrabold text-slate-950">本会话资源概览</h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">
              点击卡片可查看输入输出摘要、审阅提示与引用来源，并可跳转回对应资源页复核。
            </p>
          </div>
          {timeline.length > 0 && <span className="badge-brand">可追溯</span>}
        </div>

        {timeline.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {timeline.slice(0, 12).map((item) => (
              <button
                key={item.resource_id}
                type="button"
                onClick={() => {
                  setActiveItem(item)
                  setDrawerOpen(true)
                }}
                className="card-interactive p-4 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-500">
                      {TYPE_LABELS[item.type] || item.type}
                    </div>
                    <div className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">{item.topic}</div>
                  </div>
                  <span className="badge-brand shrink-0">{item.reviewer ? '已审阅' : '待审阅'}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="badge-brand text-[10px]">{item.worker || 'worker'}</span>
                  <span className="badge-brand text-[10px]">重叠度 {item.review_overlap ?? '—'}</span>
                </div>
                {item.sources?.length > 0 && (
                  <div className="mt-3 line-clamp-1 text-xs text-slate-500">
                    引用：{item.sources.slice(0, 3).join('、')}
                  </div>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
            先到资料页生成一次资源，这里会自动沉淀会话级协同证据。
          </div>
        )}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="glass-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="metric-label">角色分工</div>
              <h3 className="mt-1 text-lg font-extrabold text-slate-950">多 Agent 不同职责</h3>
            </div>
            <span className="badge-brand">记录完整</span>
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="text-sm font-semibold text-slate-900">任务调度</div>
              <p className="mt-1 text-sm text-slate-500">{evidence.pipeline.orchestrator}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="text-sm font-semibold text-slate-900">Worker 集群</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {evidence.pipeline.workers.map((worker) => (
                  <span key={worker.id} className="badge-brand">
                    {worker.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="text-sm font-semibold text-slate-900">质量审阅</div>
              <p className="mt-1 text-sm text-slate-500">{evidence.pipeline.reviewer}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="text-sm font-semibold text-slate-900">路径规划</div>
              <p className="mt-1 text-sm text-slate-500">{evidence.pipeline.path_planner}</p>
            </div>
          </div>
        </div>

        <div className="glass-card p-5">
          <div className="metric-label">本会话产出分布</div>
          <h3 className="mt-1 text-lg font-extrabold text-slate-950">资源类型统计</h3>
          <div className="mt-4 space-y-3">
            {typeEntries.length > 0 ? (
              typeEntries.map(([type, count]) => (
                <div key={type} className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-800">{TYPE_LABELS[type] || type}</span>
                    <span className="badge-brand">{count}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                当前会话还没有资源记录。
              </div>
            )}
          </div>

          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <div className="font-semibold">Reviewer 最新提示</div>
            <p className="mt-1">{evidence.review.latest_warning || '当前没有审阅告警。'}</p>
          </div>
        </div>
      </section>

      <section className="glass-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="metric-label">过程回放</div>
            <h3 className="mt-1 text-lg font-extrabold text-slate-950">最近一次协同时间线</h3>
          </div>
          <div className="flex gap-2">
            <Link to={courseId ? `/app/c/${encodeURIComponent(courseId)}/path` : '/app/path'} className="btn-ghost">
              <Route className="h-4 w-4" />
              学习路径
            </Link>
            <Link to={courseId ? `/app/c/${encodeURIComponent(courseId)}/resources` : '/app/resources'} className="btn-ghost">
              <FileText className="h-4 w-4" />
              资料页
            </Link>
            <Link to="/app/knowledge" className="btn-ghost">
              <BookOpen className="h-4 w-4" />
              知识库
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          {timeline.length > 0 ? (
            timeline.map((item, index) => (
              <div key={item.resource_id} className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {index + 1}. [{TYPE_LABELS[item.type] || item.type}] {item.topic}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {item.worker} 生成，{item.reviewer ? '已进入 Reviewer 审阅' : '尚无审阅记录'}。
                    </p>
                  </div>
                  <span className="badge-brand">{item.generated_at || '刚刚'}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.sources?.slice(0, 3).map((source) => (
                    <span key={source} className="badge-brand text-[10px]">
                      {source}
                    </span>
                  ))}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
                    审阅重叠度：{item.review_overlap ?? '—'}
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
                    审阅提示：{item.review_warning || '无'}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              先到资料页生成一次资源，这里会自动沉淀会话级协同证据。
            </div>
          )}
        </div>

        <Link
          to={courseId ? `/app/c/${encodeURIComponent(courseId)}/resources` : '/app/resources'}
          className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
        >
          继续生成并刷新证据 <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={(next) => {
          setDrawerOpen(next)
          if (!next) setActiveItem(null)
        }}
        subtitle="Evidence Detail"
        title={activeItem ? `${TYPE_LABELS[activeItem.type] || activeItem.type} · 证据详情` : '证据详情'}
      >
        {activeItem ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
              <div className="text-xs font-semibold text-slate-500">主题</div>
              <div className="mt-1 text-sm font-semibold text-slate-950">{activeItem.topic}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="badge-brand text-[10px]">worker：{activeItem.worker || '—'}</span>
                <span className="badge-brand text-[10px]">时间：{activeItem.generated_at || '—'}</span>
                <span className="badge-brand text-[10px]">重叠度：{activeItem.review_overlap ?? '—'}</span>
              </div>
            </div>

            {activeItem.review_warning && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <div className="font-semibold">审阅提示</div>
                <p className="mt-1 leading-relaxed">{activeItem.review_warning}</p>
              </div>
            )}

            {activeItem.sources?.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">引用来源</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {activeItem.sources.map((source) => (
                    <span key={source} className="badge-brand text-[10px]">
                      {source}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Link
                to={`/app/resources?topic=${encodeURIComponent(activeItem.topic)}&type=${encodeURIComponent(activeItem.type)}`}
                className="btn-primary"
              >
                打开资源
              </Link>
              <Link to="/app/knowledge" className="btn-secondary">
                查看知识库
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-sm text-slate-500">
            选择一条证据后可查看详情。
          </div>
        )}
      </SideDrawer>
    </div>
  )
}
