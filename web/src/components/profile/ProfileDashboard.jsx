import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Lightbulb,
  Target,
  Tags,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  buildRadarData,
  buildStrengths,
  buildSuggestion,
  buildWeaknesses,
  dimFilled,
  extractKeywords,
} from '../../utils/profileMetrics'

const TAG_SIZE = {
  xl: 'text-lg font-bold',
  lg: 'text-base font-semibold',
  md: 'text-sm font-medium',
  sm: 'text-xs',
}

const TAG_COLOR = [
  'text-brand-700 bg-brand-50',
  'text-sky-700 bg-sky-50',
  'text-violet-700 bg-violet-50',
  'text-amber-700 bg-amber-50',
  'text-rose-700 bg-rose-50',
  'text-emerald-700 bg-emerald-50',
]

function ChartCard({ title, accent, icon: Icon, footer, children }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-soft">
      <div className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white ${accent}`}>
        {Icon && <Icon className="h-4 w-4 opacity-90" />}
        {title}
      </div>
      <div className="flex-1 p-4">{children}</div>
      {footer && (
        <p className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
          {footer}
        </p>
      )}
    </div>
  )
}

const chartTooltip = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  fontSize: 12,
}

export default function ProfileDashboard({ profile, courseId, pct, filledCount, courseProgress }) {
  const dimensions = profile?.dimensions || {}
  const radarData = buildRadarData(dimensions)
  const keywords = extractKeywords(profile)
  const strengths = buildStrengths(profile)
  const weaknesses = buildWeaknesses(profile)
  const suggestion = buildSuggestion(profile, courseId)

  const mastery = profile?.full_profile?.mastery || {}
  const barData = Object.entries(mastery)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, value]) => ({ name: name.length > 6 ? `${name.slice(0, 6)}…` : name, score: Math.round(value * 100) }))

  if (barData.length === 0) {
    radarData.forEach((d) => {
      if (d.score > 40) barData.push({ name: d.subject, score: d.score })
    })
  }

  return (
    <div className="space-y-4">
      {courseProgress && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-soft">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">当前章节</div>
            <div className="mt-1 text-lg font-bold text-slate-800">
              第 {courseProgress.current_chapter || 1} 章
            </div>
            <p className="mt-1 truncate text-xs text-slate-500">{courseProgress.current_topic || '待更新'}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-soft">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">已完成章节</div>
            <div className="mt-1 text-lg font-bold text-brand-700">
              {(courseProgress.completed_chapters || []).length} 章
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-soft">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">薄弱点</div>
            <div className="mt-1 text-sm font-medium text-amber-700">
              {(courseProgress.weak_points || []).slice(0, 2).join('、') || '暂无'}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="六维学习画像"
          accent="bg-gradient-to-r from-brand-700 to-brand-600"
          icon={Target}
          footer="基于对话抽取的 6 个维度，分值随信息完整度动态估算，对话越多越准确。"
        >
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="72%">
                <PolarGrid stroke="#cbd5e1" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 11 }} />
                <Radar
                  name="当前水平"
                  dataKey="score"
                  stroke="#2a7f76"
                  fill="#2a7f76"
                  fillOpacity={0.35}
                  strokeWidth={2}
                />
                <Tooltip contentStyle={chartTooltip} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-2 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-brand-600" />
              当前画像 · 完整度 {pct}%
            </span>
            <span>已更新 {filledCount}/6 维</span>
          </div>
        </ChartCard>

        <ChartCard
          title="知识点掌握度"
          accent="bg-gradient-to-r from-sky-600 to-cyan-600"
          icon={BarChart3}
          footer="来自习题答题与对话推断；答题越多，柱状数据越丰富。"
        >
          {barData.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <Tooltip contentStyle={chartTooltip} />
                  <Bar dataKey="score" fill="#0ea5e9" radius={[6, 6, 0, 0]} name="掌握度" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 flex-col items-center justify-center text-center text-sm text-slate-400">
              <BarChart3 className="mb-2 h-8 w-8 opacity-40" />
              暂无习题数据
              <span className="mt-1 text-xs">完成练习后将显示柱状图</span>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="学习关键词"
          accent="bg-gradient-to-r from-amber-500 to-orange-500"
          icon={Tags}
          footer="从目标、兴趣、薄弱点与掌握度中提炼，字号越大表示当前讨论权重越高。"
        >
          <div className="flex min-h-[10rem] flex-wrap items-center justify-center gap-2 py-2">
            {keywords.length > 0 ? (
              keywords.map((kw, i) => (
                <span
                  key={kw.text}
                  className={`rounded-full px-3 py-1 ${TAG_SIZE[kw.size]} ${TAG_COLOR[i % TAG_COLOR.length]}`}
                >
                  {kw.text}
                </span>
              ))
            ) : (
              <span className="text-sm text-slate-400">对话后将自动生成关键词云</span>
            )}
          </div>
        </ChartCard>

        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-soft">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-800">优势与待提升</h3>
          </div>
          <div className="grid gap-0 sm:grid-cols-2">
            <div className="border-b border-slate-100 p-4 sm:border-b-0 sm:border-r">
              <h4 className="mb-3 text-xs font-bold text-emerald-700">个人优势</h4>
              <ul className="space-y-2">
                {strengths.map((s) => (
                  <li key={s} className="flex gap-2 text-xs leading-relaxed text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-4">
              <h4 className="mb-3 text-xs font-bold text-amber-700">待提升项</h4>
              <ul className="space-y-2">
                {weaknesses.map((w) => (
                  <li key={w} className="flex gap-2 text-xs leading-relaxed text-slate-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3">
            <div className="flex gap-2 text-xs text-slate-600">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
              <p className="leading-relaxed">{suggestion}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
