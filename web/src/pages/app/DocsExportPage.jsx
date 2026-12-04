import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Clipboard,
  ClipboardCheck,
  Code,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Network,
  Sparkles,
} from 'lucide-react'
import { fetchEvaluationHistory, fetchPath, fetchProfile, fetchResources, getStoredSessionId } from '../../services/api'
import LoadingState from '../../components/ui/LoadingState'
import PageHeader from '../../components/ui/PageHeader'
import { CourseSessionHint } from '../../components/SessionHint'
import { useCourseSession } from '../../hooks/useCourseSession'
import { useCourseContext } from '../../hooks/useCourseContext'

const TYPE_ICON = { doc: FileText, mindmap: FileText, quiz: ClipboardCheck, code: Code }
const TYPE_LABEL = { doc: '文档', mindmap: '导图', quiz: '习题', code: '代码' }

function exportAsJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function DocsExportPage() {
  const { courseId, inCourse } = useCourseContext()
  const { sessionId } = useCourseSession()
  const [loading, setLoading] = useState(true)
  const [resources, setResources] = useState([])
  const [profile, setProfile] = useState(null)
  const [path, setPath] = useState(null)
  const [evalReport, setEvalReport] = useState(null)
  const [copied, setCopied] = useState('')
  const [errors, setErrors] = useState([])

  useEffect(() => {
    if (!sessionId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setErrors([])
    Promise.allSettled([
      fetchResources(sessionId),
      fetchProfile(sessionId),
      fetchPath(sessionId),
      fetchEvaluationHistory(sessionId),
    ])
      .then((results) => {
        const labels = ['资源', '学习画像', '学习路径', '评估报告']
        const failures = results.flatMap((result, index) =>
          result.status === 'rejected'
            ? [`${labels[index]}：${result.reason?.message || '加载失败'}`]
            : [],
        )
        setErrors(failures)

        const [r, p, pa, e] = results
        if (r.status === 'fulfilled') setResources(r.value.resources || [])
        if (p.status === 'fulfilled') setProfile(p.value)
        if (pa.status === 'fulfilled') setPath(pa.value)
        if (e.status === 'fulfilled' && e.value?.history?.length) setEvalReport(e.value.history[0])
      })
      .finally(() => setLoading(false))
  }, [sessionId])

  const grouped = useMemo(() => {
    const map = {}
    resources.forEach((r) => {
      const t = r.type || 'doc'
      if (!map[t]) map[t] = []
      map[t].push(r)
    })
    return map
  }, [resources])

  /* ---- export bundles ---- */

  const buildFullBundle = () => ({
    exportedAt: new Date().toISOString(),
    courseId: courseId || 'global',
    sessionId,
    profile: profile
      ? { completeness: profile.completeness, dimensions: profile.dimensions }
      : null,
    path: path ? { progress: path.progress, total: path.total, steps: path.path } : null,
    evaluation: evalReport
      ? { completeness: evalReport.completeness, stats: evalReport.stats, summary: evalReport.summary }
      : null,
    resources: resources.map((r) => ({ type: r.type, topic: r.topic, preview: r.preview })),
  })

  const handleCopy = async (label, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      setTimeout(() => setCopied(''), 1200)
    } catch {
      setCopied('err')
      setTimeout(() => setCopied(''), 1200)
    }
  }

  if (!sessionId) return inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />

  return (
    <div className="page-enter space-y-6">
      <PageHeader
        icon={ClipboardCheck}
        title="文档与导出"
        subtitle="一键打包或逐项导出课程资料、评估报告、学习画像与证据链"
        action={
          resources.length > 0 && (
            <button
              type="button"
              onClick={() => exportAsJson(buildFullBundle(), `learntrack-${courseId || 'global'}-${Date.now()}.json`)}
              className="btn-primary"
            >
              <Download className="h-4 w-4" />
              导出完整 JSON
            </button>
          )
        }
      />

      {errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          部分档案加载失败：{errors.join('；')}
        </div>
      )}

      {loading ? (
        <div className="glass-card">
          <LoadingState label="加载档案数据..." />
        </div>
      ) : (
        <div className="space-y-6">
          {/* ---- hero ---- */}
          <div className="hero-card p-5 sm:p-6">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
                  <Sparkles className="h-3.5 w-3.5" />
                  资料归档
                </div>
                <h2 className="mt-4 text-2xl font-extrabold tracking-tight">学习资料一键打包</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
                  可以逐份导出 JSON，也可以打包所有档案，便于整理和长期保存。
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                {[
                  ['资源', resources.length],
                  ['画像维度', profile ? Object.values(profile.dimensions || {}).filter((v) => v && v !== '待补充').length : 0],
                  ['评估', evalReport ? 1 : 0],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-2xl bg-white/10 px-4 py-3">
                    <div className="text-[10px] uppercase tracking-widest text-brand-50/70">{label}</div>
                    <div className="mt-1 text-xl font-bold tabular-nums text-white">{val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ---- resources by type ---- */}
          {Object.keys(grouped).length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-extrabold text-slate-950">按类型导出</h3>
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {Object.entries(grouped).map(([type, items]) => {
                  const Icon = TYPE_ICON[type] || FileText
                  return (
                    <div key={type} className="card-interactive p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="badge-brand text-[10px]">{TYPE_LABEL[type]}</span>
                      </div>
                      <div className="mt-3">
                        <div className="text-lg font-extrabold tabular-nums text-slate-950">{items.length} 份</div>
                        <div className="mt-2 space-y-1">
                          {items.slice(0, 3).map((r, i) => (
                            <div key={r.id || i} className="line-clamp-1 text-xs text-slate-500">{r.topic}</div>
                          ))}
                          {items.length > 3 && (
                            <div className="text-xs text-slate-400">+{items.length - 3} 份</div>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            exportAsJson(
                              { type, count: items.length, items: items.map((r) => ({ topic: r.topic, preview: r.preview, content: r.content })) },
                              `learntrack-${type}-${Date.now()}.json`,
                            )
                          }
                          className="btn-primary flex-1 py-1.5 text-xs"
                        >
                          <Download className="h-3 w-3" />
                          导出
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(type, JSON.stringify(items.map((r) => ({ topic: r.topic, type: r.type })), null, 2))}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          {copied === type ? '已复制' : <Clipboard className="h-3 w-3" />}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* ---- standalone exports ---- */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {/* profile */}
            {profile && (
              <div className="card-interactive p-5">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-brand-600" />
                  <h3 className="text-sm font-extrabold text-slate-950">学习画像</h3>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  完整度 {Math.round((profile.completeness || 0) * 100)}%，可用于路径规划与效果复盘。
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => exportAsJson(profile, `learntrack-profile-${Date.now()}.json`)}
                    className="btn-primary flex-1 py-1.5 text-xs"
                  >
                    <Download className="h-3 w-3" />
                    导出画像
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('profile', JSON.stringify(profile, null, 2))}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    {copied === 'profile' ? '已复制' : <Clipboard className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            )}

            {/* path */}
            {path && (
              <div className="card-interactive p-5">
                <div className="flex items-center gap-2">
                  <Network className="h-4 w-4 text-brand-600" />
                  <h3 className="text-sm font-extrabold text-slate-950">学习路径</h3>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  已完成 {path.progress}/{path.total} 节点，{(path.path || []).length} 个步骤。
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => exportAsJson(path, `learntrack-path-${Date.now()}.json`)}
                    className="btn-primary flex-1 py-1.5 text-xs"
                  >
                    <Download className="h-3 w-3" />
                    导出路径
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('path', JSON.stringify(path, null, 2))}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    {copied === 'path' ? '已复制' : <Clipboard className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            )}

            {/* evaluation */}
            {evalReport && (
              <div className="card-interactive p-5">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-brand-600" />
                  <h3 className="text-sm font-extrabold text-slate-950">评估报告</h3>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  {evalReport.stats ? `${evalReport.stats.chat_count || 0} 轮对话，${evalReport.stats.resource_count || 0} 份资料` : '报告已生成'}
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => exportAsJson(evalReport, `learntrack-evaluation-${Date.now()}.json`)}
                    className="btn-primary flex-1 py-1.5 text-xs"
                  >
                    <Download className="h-3 w-3" />
                    导出报告
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('eval', JSON.stringify(evalReport, null, 2))}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    {copied === 'eval' ? '已复制' : <Clipboard className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            )}

            {/* no standalone data hint */}
            {!profile && !path && !evalReport && (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center md:col-span-2 xl:col-span-3">
                <Layers className="mx-auto h-8 w-8 text-slate-300" />
                <div className="mt-3 text-sm font-semibold text-slate-800">暂无可导出的档案</div>
                <p className="mt-2 text-sm text-slate-500">
                  完成学习对话、生成资料或运行评估后，这里将出现可导出的档案。
                </p>
              </div>
            )}
          </div>

          {/* 关联协同记录 */}
          {resources.length > 0 && (
            <div className="rounded-2xl border border-brand-200/80 bg-brand-50/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold tracking-widest text-brand-700">资料归档</div>
                  <p className="mt-2 text-sm leading-relaxed text-brand-800">
                    已生成 {resources.length} 份资料，可在「协同证据」页面查看完整生成记录。
                  </p>
                </div>
                <Link
                  to={courseId ? `/app/c/${encodeURIComponent(courseId)}/evidence` : '/app/evidence'}
                  className="btn-primary"
                >
                  查看协同证据
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
