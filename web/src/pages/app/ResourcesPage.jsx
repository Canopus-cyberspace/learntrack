import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, Sparkles } from 'lucide-react'
import { fetchResource, fetchResources, fetchResourceTypes, streamGenerate } from '../../services/api'
import AgentPipeline from '../../components/AgentPipeline'
import ResourceContent from '../../components/ResourceContent'
import PageHeader from '../../components/ui/PageHeader'
import EmptyState from '../../components/ui/EmptyState'
import { CourseSessionHint } from '../../components/SessionHint'
import { useCourseSession } from '../../hooks/useCourseSession'
import { useCourseContext } from '../../hooks/useCourseContext'

const TYPE_LABELS = { doc: '文档', mindmap: '导图', quiz: '习题', code: '代码', video: '视频' }

export default function ResourcesPage() {
  const [params] = useSearchParams()
  const { courseId, inCourse } = useCourseContext()
  const { sessionId } = useCourseSession()
  const [types, setTypes] = useState([])
  const [selected, setSelected] = useState(['doc', 'mindmap', 'quiz'])
  const [topic, setTopic] = useState(courseId === '操作系统' ? '进程与线程' : courseId === '计算机网络' ? 'TCP三次握手' : '链表')
  const [items, setItems] = useState([])
  const [log, setLog] = useState('')
  const [loading, setLoading] = useState(false)
  const [detail, setDetail] = useState(null)
  const [activeAgent, setActiveAgent] = useState('workers')
  const [reviewWarning, setReviewWarning] = useState('')
  const [error, setError] = useState('')

  const loadList = () => {
    if (!sessionId) return
    fetchResources(sessionId)
      .then((d) => setItems(d.resources || []))
      .catch((err) => setError(err.message || '资源列表加载失败'))
  }

  useEffect(() => {
    fetchResourceTypes()
      .then((d) => setTypes(d.types || []))
      .catch((err) => setError(err.message || '资源类型加载失败'))
    loadList()
  }, [sessionId])

  useEffect(() => {
    const t = params.get('topic')
    const rtype = params.get('type')
    if (t) setTopic(t)
    if (rtype) setSelected([rtype])
  }, [params])

  const generate = async () => {
    if (!sessionId || !topic.trim()) return
    setLoading(true)
    setLog('')
    setDetail(null)
    setReviewWarning('')
    setError('')
    setActiveAgent('workers')
    try {
      await streamGenerate(sessionId, topic.trim(), selected, (ev) => {
        if (ev.type === 'agent_start') {
          setActiveAgent(ev.agent === 'review' ? 'review' : 'workers')
          setLog((s) => s + `▶ ${ev.label} 启动\n`)
        }
        if (ev.type === 'resource_done') {
          setLog((s) => s + `✓ ${TYPE_LABELS[ev.resource_type] || ev.resource_type} 完成\n`)
          if (ev.review_warning) setReviewWarning(ev.review_warning)
          if (ev.content) {
            setDetail({
              type: ev.resource_type,
              topic: topic.trim(),
              content: ev.content,
              sources: ev.sources,
            })
          }
        }
        if (ev.type === 'done') loadList()
      })
    } catch (e) {
      setLog(e.message)
      setError(e.message || '资源生成失败')
    } finally {
      setLoading(false)
      setActiveAgent('path')
    }
  }

  if (!sessionId) return inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        icon={FileText}
        title="资料生成"
        subtitle="输入知识点，多角色协同生成并审阅"
        action={
          <Link to={courseId ? `/app/c/${encodeURIComponent(courseId)}/evidence` : '/app/evidence'} className="btn-secondary">
            查看协同证据
          </Link>
        }
      />

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="hero-card p-5 sm:p-6">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
              <Sparkles className="h-3.5 w-3.5" />
              Multi-Agent Resource Studio
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">围绕一个知识点生成完整学习材料</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
              Worker 负责产出不同类型资源，Reviewer 会结合知识库检查内容一致性，生成结果可直接推送到学习路径。
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <div className="text-[10px] uppercase tracking-widest text-brand-50/70">已生成</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-white">{items.length}</div>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <div className="text-[10px] uppercase tracking-widest text-brand-50/70">已选择</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-white">{selected.length}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/70 px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">生成流水线</span>
          <AgentPipeline activeStep={activeAgent} compact />
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-slate-200/80 p-5 lg:border-b-0 lg:border-r">
            <label className="label-field">知识点</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="input-field"
              placeholder="如：二叉树遍历、快排"
            />
            <div className="label-field mt-4">资料类型</div>
            <div className="flex flex-wrap gap-2">
              {types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    setSelected((prev) =>
                      prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id],
                    )
                  }
                  className={`tag-chip ${selected.includes(t.id) ? 'tag-chip-active' : 'tag-chip-inactive'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button onClick={generate} disabled={loading} className="btn-primary mt-5 w-full py-3">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  生成中...
                </span>
              ) : (
                '开始生成'
              )}
            </button>
            {(log || loading) && (
              <pre className="panel-log mt-4 max-h-48 overflow-y-auto whitespace-pre-wrap">
                {log || ''}
                {loading && !log && '等待输出...'}
              </pre>
            )}
          </div>

          <div className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="metric-label">已生成 · {items.length}</div>
              {items.length > 0 && <span className="badge-brand text-[10px]">资源库</span>}
            </div>
            {items.length === 0 ? (
              <EmptyState icon={FileText} title="暂无资料" description="选择类型并点击「开始生成」" />
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {items.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setError('')
                      fetchResource(r.id)
                        .then(setDetail)
                        .catch((err) => setError(err.message || '资源详情加载失败'))
                    }}
                    className={`list-row ${detail?.topic === r.topic && detail?.type === r.type ? 'list-row-active' : ''}`}
                  >
                    <span className="font-medium text-slate-800">
                      [{TYPE_LABELS[r.type] || r.type}] {r.topic}
                    </span>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">{r.preview}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {detail && (
        <div className="glass-card animate-slide-up p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              [{TYPE_LABELS[detail.type] || detail.type}] {detail.topic}
            </h3>
            <button type="button" onClick={() => setDetail(null)} className="btn-ghost text-xs">
              关闭预览
            </button>
          </div>
          {reviewWarning && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              审阅提示：{reviewWarning}
            </div>
          )}
          {detail.sources?.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {detail.sources.map((s) => (
                <span key={s} className="badge-brand text-[10px]">
                  {s}
                </span>
              ))}
            </div>
          )}
          <div className="max-h-[50vh] overflow-y-auto">
            <ResourceContent
              content={detail.content}
              type={detail.type}
              sessionId={sessionId}
              topic={detail.topic || topic}
            />
          </div>
        </div>
      )}
    </div>
  )
}
