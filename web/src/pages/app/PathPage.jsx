import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Route, Sparkles } from 'lucide-react'
import { completePathStep, fetchPath, fetchPathDag, generatePath } from '../../services/api'
import PageHeader from '../../components/ui/PageHeader'
import EmptyState from '../../components/ui/EmptyState'
import CourseDagPanel from '../../components/path/CourseDagPanel'
import { CourseSessionHint } from '../../components/SessionHint'
import { useCourseSession } from '../../hooks/useCourseSession'
import { useCourseContext } from '../../hooks/useCourseContext'

export default function PathPage() {
  const { courseId, inCourse } = useCourseContext()
  const { sessionId, error: sessionError } = useCourseSession()
  const [path, setPath] = useState([])
  const [summary, setSummary] = useState('')
  const [progress, setProgress] = useState(0)
  const [total, setTotal] = useState(0)
  const [pushed, setPushed] = useState(0)
  const [dagNodes, setDagNodes] = useState([])
  const [dagOrder, setDagOrder] = useState([])
  const [goal, setGoal] = useState(
    courseId ? `掌握《${courseId}》核心知识点` : '掌握数据结构核心知识点',
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!courseId) return
    fetchPathDag(courseId)
      .then((d) => {
        setDagNodes(d.nodes || [])
        setDagOrder(d.order || [])
      })
      .catch((err) => {
        setDagNodes([])
        setDagOrder([])
        setError(err.message || '课程知识图谱加载失败')
      })
  }, [courseId])

  const load = () => {
    if (!sessionId) return
    fetchPath(sessionId)
      .then((d) => {
        const steps = d.path || []
        setPath(steps)
        setSummary(d.summary || '')
        setProgress(d.progress || 0)
        setTotal(d.total || steps.length)
        setPushed(d.pushed_resources ?? steps.filter((s) => s.resource_id).length)
      })
      .catch((err) => setError(err.message || '学习路径加载失败'))
  }

  useEffect(load, [sessionId])

  const generate = async () => {
    if (!sessionId) return
    setLoading(true)
    setError('')
    try {
      const d = await generatePath(sessionId, goal)
      setPath(d.path || [])
      setSummary(d.summary || '')
      setTotal(d.total || (d.path || []).length)
      setPushed(d.pushed_resources || 0)
      setProgress(0)
    } catch (err) {
      setError(err.message || '学习路径生成失败')
    } finally {
      setLoading(false)
    }
  }

  if (!sessionId) return inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />

  const activeTopics = path.map((s) => s.topic).filter(Boolean)
  const completedCount = path.filter((s) => s.completed).length
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0
  const activeStep = path.find((s) => !s.completed)?.step ?? null

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        icon={Route}
        title="学习路径"
        subtitle="根据画像生成 7 天计划，并将已生成资料推送到对应步骤"
      />

      {(error || sessionError) && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error || sessionError}
        </div>
      )}

      <div className="hero-card p-5 sm:p-6">
        <div className="relative z-10 grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
              <Sparkles className="h-3.5 w-3.5" />
              7-Day Adaptive Plan
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">
              {total > 0 ? `已完成 ${progress} / ${total} 个学习节点` : '生成一条可执行的 7 天学习路线'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
              路径会结合学习画像和知识 DAG 排序，并把已生成资料推送到最适合的学习节点。
            </p>
          </div>
          <div className="rounded-3xl border border-white/20 bg-white/10 p-4 backdrop-blur">
            <div className="flex items-center justify-between text-sm text-white">
              <span className="font-semibold">整体完成率</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            <div className="progress-bar mt-3 bg-white/20">
              <div className="progress-bar-fill" style={{ '--bar-width': `${pct}%` }} />
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-brand-50/80">
              <CheckCircle2 className="h-4 w-4" />
              {pushed > 0 ? `已推送 ${pushed} 个资料到路径` : '生成资料后可自动关联到节点'}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-5 transition-shadow hover:shadow-elevated">
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[200px] flex-1">
            <label className="label-field">学习目标</label>
            <input value={goal} onChange={(e) => setGoal(e.target.value)} className="input-field" />
          </div>
          <button onClick={generate} disabled={loading} className="btn-primary">
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                规划中...
              </span>
            ) : (
              '生成 7 天路径'
            )}
          </button>
        </div>

        {total > 0 && (
          <>
            <div className="metric-strip mt-5">
              {[
                ['进度', `${completedCount}/${total}`],
                ['完成率', `${pct}%`, true],
                ['已推送资料', pushed],
              ].map(([label, val, accent], i) => (
                <div
                  key={label}
                  className="metric-cell animate-slide-up"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <div className="metric-label">{label}</div>
                  <div className={`metric-value ${accent ? 'text-brand-600' : ''}`}>{val}</div>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-xs text-slate-500">
                <span>整体进度</span>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <div className="progress-bar mt-1.5">
                <div className="progress-bar-fill" style={{ '--bar-width': `${pct}%` }} />
              </div>
            </div>
          </>
        )}

        {summary && (
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            {summary}
            {path.some((s) => s.dag_node) && (
              <span className="ml-2 badge-brand text-[10px]">DAG 路径</span>
            )}
          </p>
        )}
      </div>

      {dagNodes.length > 0 && (
        <div className="glass-card p-4">
          <div className="metric-label mb-3">课程知识 DAG · {courseId || '默认课程'}</div>
          <CourseDagPanel nodes={dagNodes} order={dagOrder} activeTopics={activeTopics} />
        </div>
      )}

      {path.length > 0 && (
        <div className="glass-card p-4">
          <div className="metric-label mb-3">7 天路线地图</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {path.map((step) => {
              const done = step.completed || step.step <= progress
              const active = step.step === activeStep
              return (
                <div
                  key={step.step}
                  className={`rounded-2xl border px-2 py-3 text-center transition-all ${
                    done
                      ? 'border-brand-200 bg-brand-50 text-brand-700'
                      : active
                        ? 'border-amber-200 bg-amber-50 text-amber-700 shadow-soft'
                        : 'border-slate-200 bg-white/70 text-slate-500'
                  }`}
                >
                  <div className="text-[10px] font-semibold tracking-widest">天</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums">{step.step}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="space-y-0">
        {path.map((step, idx) => {
          const done = Boolean(step.completed)
          const active = step.step === activeStep
          const isLast = idx === path.length - 1
          return (
            <div
              key={step.step}
              className="flex animate-slide-up gap-3"
              style={{ animationDelay: `${idx * 70}ms` }}
            >
              <div className="flex flex-col items-center">
                <div
                  className={`timeline-node ${
                    done ? 'timeline-node-done' : active ? 'timeline-node-active' : 'timeline-node-pending'
                  }`}
                >
                  {done ? '✓' : step.step}
                </div>
                {!isLast && (
                  <div className={`timeline-line ${done ? 'bg-brand-300' : 'bg-slate-200'}`} />
                )}
              </div>
              <div
                className={`card-elevated mb-3 flex-1 p-4 transition-all duration-200 ${
                  active ? 'border-brand-200 shadow-soft' : 'hover:shadow-soft'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge-brand text-[10px]">{step.day || `第${step.step}天`}</span>
                  <span className="font-semibold text-slate-900">{step.topic}</span>
                  <span className="text-xs text-slate-400">{step.estimated_time}</span>
                  {active && <span className="badge-warning text-[10px] animate-pulse-soft">进行中</span>}
                </div>
                <p className="mt-2 text-sm text-slate-600">{step.what_to_do}</p>
                {step.resource_id ? (
                  <div className="mt-2 inline-flex rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs text-brand-700">
                    已推送：{step.resource_title || step.resource_type}
                  </div>
                ) : (
                  step.push_hint && (
                    <Link
                      to={`/app/resources?topic=${encodeURIComponent(step.topic)}&type=${step.resource_type || 'doc'}`}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                    >
                      缺 {step.resource_type || '资料'} · 一键生成 →
                    </Link>
                  )
                )}
                {!done && (
                  <button
                    type="button"
                    onClick={() => {
                      setError('')
                      completePathStep(sessionId, step.step)
                        .then(load)
                        .catch((err) => setError(err.message || '学习进度更新失败'))
                    }}
                    className="btn-secondary mt-3 py-1.5 text-xs"
                  >
                    标记完成
                  </button>
                )}
              </div>
            </div>
          )
        })}
        {path.length === 0 && !loading && (
          <EmptyState
            icon={Route}
            title="尚未生成学习路径"
            description="填写学习目标后点击「生成 7 天路径」，系统将规划每日任务并推送资料。"
          />
        )}
      </div>
    </div>
  )
}
