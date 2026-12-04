import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Brain, ChevronDown, ChevronUp, MessageSquare } from 'lucide-react'
import { fetchCourseProgress, fetchProfile } from '../../services/api'
import ProfileDashboard from '../../components/profile/ProfileDashboard'
import LoadingState from '../../components/ui/LoadingState'
import { CourseSessionHint } from '../../components/SessionHint'
import { useCourseContext } from '../../hooks/useCourseContext'
import { useCourseSession } from '../../hooks/useCourseSession'
import { DIM_LABELS, dimFilled } from '../../utils/profileMetrics'
import { formatProfileDimension } from '../../utils/profileDisplay'

function DimensionDetail({ label, value }) {
  const [open, setOpen] = useState(false)
  const ok = dimFilled(value)
  if (!ok) return null
  const short = formatProfileDimension(value, 80)
  const needMore = value.length > 80

  return (
    <div className="rounded-xl border border-slate-100 bg-white px-3 py-2">
      <button
        type="button"
        onClick={() => needMore && setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        {needMore && (open ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />)}
      </button>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{open ? value : short}</p>
    </div>
  )
}

export default function ProfilePage({ refreshKey = 0 }) {
  const [profile, setProfile] = useState(null)
  const [courseProgress, setCourseProgress] = useState(null)
  const [showDetail, setShowDetail] = useState(false)
  const { courseId, inCourse } = useCourseContext()
  const { sessionId } = useCourseSession()
  const chatLink = inCourse ? `/app/c/${encodeURIComponent(courseId)}/chat` : '/app/chat'

  useEffect(() => {
    if (!sessionId) return
    fetchProfile(sessionId).then(setProfile).catch(() => setProfile(null))
    fetchCourseProgress(sessionId)
      .then(setCourseProgress)
      .catch(() => setCourseProgress(null))
  }, [sessionId, refreshKey])

  if (!sessionId) {
    return (
      <div className="animate-fade-in">
        <div className="mb-4 flex items-center gap-2">
          <Brain className="h-5 w-5 text-brand-600" />
          <h1 className="text-lg font-extrabold text-slate-950">学习画像</h1>
        </div>
        {inCourse ? <CourseSessionHint courseId={courseId} /> : <CourseSessionHint courseId="" />}
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="animate-fade-in">
        <LoadingState label="画像加载中…" />
      </div>
    )
  }

  const pct = Math.round((profile.completeness || 0) * 100)
  const filledCount = Object.keys(DIM_LABELS).filter((k) => dimFilled(profile.dimensions?.[k])).length

  return (
    <div className="animate-fade-in mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-slate-950">学习画像分析</h1>
          <p className="text-sm text-slate-500">
            {inCourse ? `《${courseId}》` : '全局'} · 图形化报告 · 完整度 {pct}%
          </p>
        </div>
        <Link to={chatLink} className="btn-secondary text-xs">
          <MessageSquare className="h-3.5 w-3.5" />
          去对话完善
        </Link>
      </div>

      <ProfileDashboard
        profile={profile}
        courseId={courseId}
        pct={pct}
        filledCount={filledCount}
        courseProgress={courseProgress}
      />

      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-soft">
        <button
          type="button"
          onClick={() => setShowDetail((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-700"
        >
          维度文字详情
          {showDetail ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showDetail && (
          <div className="grid gap-2 border-t border-slate-100 p-3 sm:grid-cols-2">
            {Object.entries(DIM_LABELS).map(([key, label]) => (
              <DimensionDetail key={key} label={label} value={profile.dimensions?.[key]} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
