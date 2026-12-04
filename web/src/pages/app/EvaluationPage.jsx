import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ClipboardCheck, Sparkles } from 'lucide-react'
import { fetchEvaluationHistory, runEvaluation } from '../../services/api'
import MarkdownBody from '../../components/MarkdownBody'
import PageHeader from '../../components/ui/PageHeader'
import EmptyState from '../../components/ui/EmptyState'
import { CourseSessionHint } from '../../components/SessionHint'
import { useCourseSession } from '../../hooks/useCourseSession'
import { useCourseContext } from '../../hooks/useCourseContext'
import { brand } from '../../brand'

export default function EvaluationPage() {
  const { courseId, inCourse } = useCourseContext()
  const { sessionId } = useCourseSession()
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!sessionId) return
    fetchEvaluationHistory(sessionId)
      .then((d) => {
        if (d.history?.length) setReport(d.history[0])
      })
      .catch((err) => setError(err.message || '评估历史加载失败'))
  }, [sessionId])

  const run = async () => {
    if (!sessionId) return
    setLoading(true)
    setError('')
    try {
      setReport(await runEvaluation(sessionId))
    } catch (err) {
      setError(err.message || '评估报告生成失败')
    } finally {
      setLoading(false)
    }
  }

  if (!sessionId) return inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />

  const chartData = report?.dimensions
    ? Object.entries(report.dimensions).map(([name, value]) => ({
        name,
        score: Math.round(value * 100),
      }))
    : []

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        icon={ClipboardCheck}
        title="学习评估"
        subtitle="综合对话、资料、路径与画像，生成学习效果报告"
        action={
          <button onClick={run} disabled={loading} className="btn-primary">
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                评估中...
              </span>
            ) : (
              '生成报告'
            )}
          </button>
        }
      />

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !report && (
        <div className="card-elevated flex items-center justify-center gap-3 py-16 text-sm text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
          正在汇总学习数据并生成报告...
        </div>
      )}

      {report ? (
        <div className="space-y-5">
          <div className="hero-card p-5 sm:p-6">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
                  <Sparkles className="h-3.5 w-3.5" />
                  Learning Insight Report
                </div>
                <h2 className="mt-4 text-2xl font-extrabold tracking-tight">学习效果报告已生成</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
                  报告综合对话、资料、路径、习题和画像数据，可直接用于学习复盘。
                </p>
              </div>
              <div className="rounded-3xl border border-white/20 bg-white/10 px-5 py-4 text-center backdrop-blur">
                <div className="text-[10px] uppercase tracking-widest text-brand-50/70">画像完整度</div>
                <div className="mt-1 text-3xl font-extrabold tabular-nums text-white">
                  {((report.completeness || 0) * 100).toFixed(0)}%
                </div>
              </div>
            </div>
          </div>

          {report.stats && (
            <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                ['对话轮次', report.stats.chat_count],
                ['生成资料', report.stats.resource_count],
                ['路径进度', `${report.stats.path_progress}/${report.stats.path_total}`],
                ['习题正确率', report.stats.quiz_total
                  ? `${Math.round((report.stats.quiz_accuracy || 0) * 100)}% (${report.stats.quiz_total}题)`
                  : '暂无'],
                ['画像完整度', `${((report.completeness || 0) * 100).toFixed(0)}%`],
              ].map(([label, val], i) => (
                <div
                  key={label}
                  className="card-interactive p-4 text-center animate-slide-up"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <div className="metric-label">{label}</div>
                  <div className="metric-value">{val}</div>
                </div>
              ))}
            </div>
          )}

          {report.stats?.weak_points?.length > 0 && (
            <div className="glass-card animate-slide-up p-5" style={{ animationDelay: '240ms' }}>
              <div className="metric-label mb-2">薄弱知识点</div>
              <div className="flex flex-wrap gap-2">
                {report.stats.weak_points.map((w) => (
                  <span key={w} className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-700">
                    {w}
                  </span>
                ))}
              </div>
            </div>
          )}

          {chartData.length > 0 && (
            <div className="glass-card animate-slide-up p-5" style={{ animationDelay: '200ms' }}>
              <div className="metric-label mb-3">维度得分</div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8eaed" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => [`${v}%`, '得分']} contentStyle={{ borderRadius: 16, borderColor: '#dcf3ec' }} />
                    <Bar dataKey="score" fill={brand.logoColor} radius={[4, 4, 0, 0]} animationDuration={800} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="glass-card animate-slide-up p-5" style={{ animationDelay: '280ms' }}>
            <MarkdownBody content={report.summary} />
          </div>
        </div>
      ) : (
        !loading && (
          <EmptyState
            icon={ClipboardCheck}
            title="尚未生成评估报告"
            description="点击「生成报告」获取学习效果分析与图表。"
            actionLabel="生成报告"
            onAction={run}
          />
        )
      )}
    </div>
  )
}
