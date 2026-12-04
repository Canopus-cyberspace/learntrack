import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Layers3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import Surface from '../../components/ui/Surface'
import { createMyCourse, deleteMyCourse, fetchMyCourses } from '../../services/api'

const COURSE_TONES = [
  { gradient: 'from-brand-500/18 via-brand-100/30 to-white', icon: 'bg-brand-600 text-white', accent: 'bg-brand-500' },
  { gradient: 'from-violet-500/15 via-violet-100/25 to-white', icon: 'bg-violet-600 text-white', accent: 'bg-violet-500' },
  { gradient: 'from-sky-500/15 via-sky-100/25 to-white', icon: 'bg-sky-600 text-white', accent: 'bg-sky-500' },
  { gradient: 'from-amber-500/15 via-amber-100/25 to-white', icon: 'bg-amber-500 text-white', accent: 'bg-amber-500' },
  { gradient: 'from-rose-500/15 via-rose-100/25 to-white', icon: 'bg-rose-500 text-white', accent: 'bg-rose-500' },
  { gradient: 'from-slate-400/15 via-slate-100/25 to-white', icon: 'bg-slate-700 text-white', accent: 'bg-slate-500' },
]

function CourseSkeleton() {
  return (
    <div className="rounded-3xl border border-white bg-white/70 p-5 shadow-card">
      <div className="flex items-center justify-between">
        <div className="skeleton h-11 w-11 rounded-2xl" />
        <div className="skeleton h-5 w-14 rounded-full" />
      </div>
      <div className="skeleton mt-8 h-5 w-2/3" />
      <div className="skeleton mt-3 h-3 w-full" />
      <div className="skeleton mt-2 h-3 w-4/5" />
    </div>
  )
}

export default function CourseHubPage() {
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [pageError, setPageError] = useState('')
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const activeCourse = localStorage.getItem('activeCourseId') || ''

  const loadCourses = useCallback(async () => {
    setLoading(true)
    setPageError('')
    try {
      const data = await fetchMyCourses()
      setCourses(data.courses || [])
    } catch (err) {
      setCourses([])
      setPageError(err.message || '课程列表加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCourses()
  }, [loadCourses])

  useEffect(() => {
    if (!showCreate) return undefined
    const closeOnEscape = (event) => event.key === 'Escape' && setShowCreate(false)
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [showCreate])

  const filteredCourses = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return courses
    return courses.filter((course) => String(course.id || course).toLowerCase().includes(normalized))
  }, [courses, query])

  const enterCourse = (courseId) => {
    localStorage.setItem('activeCourseId', courseId)
    navigate(`/app/c/${encodeURIComponent(courseId)}/chat`)
  }

  const closeCreate = () => {
    setShowCreate(false)
    setError('')
    setNewName('')
  }

  const handleCreate = async () => {
    const name = newName.trim()
    if (!name) {
      setError('请输入课程名称')
      return
    }
    setSaving(true)
    setError('')
    try {
      await createMyCourse(name)
      closeCreate()
      await loadCourses()
    } catch (err) {
      setError(err.message || '创建失败')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (event, courseId) => {
    event.stopPropagation()
    if (!window.confirm(`确定删除课程「${courseId}」？相关对话记录仍保留在数据库中。`)) return
    try {
      await deleteMyCourse(courseId)
      localStorage.removeItem(`sessionId:${courseId}`)
      if (localStorage.getItem('activeCourseId') === courseId) {
        localStorage.removeItem('activeCourseId')
      }
      await loadCourses()
    } catch (err) {
      window.alert(err.message || '删除失败')
    }
  }

  return (
    <div className="page-enter mx-auto max-w-7xl space-y-6">
      <PageHeader
        icon={BookOpen}
        title="我的课程"
        subtitle="为每门课程保留独立的对话、画像、资料与学习路径"
        action={(
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            新建课程
          </Button>
        )}
      />

      {pageError && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {pageError}
        </div>
      )}

      <Surface className="overflow-hidden p-0">
        <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
          <div className="p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-panel text-brand-300 shadow-card">
                <Layers3 className="h-5 w-5" />
              </div>
              <div>
                <div className="metric-label">课程空间</div>
                <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-950">一门课程，一套完整学习上下文</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                  进入课程后，AI 导学、教材辅导和资料生成会自动继承该课程的历史记录。
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 border-t border-slate-100 bg-gradient-to-br from-brand-50/80 to-white lg:border-l lg:border-t-0">
            <div className="flex flex-col justify-center border-r border-slate-100 px-5 py-6 text-center">
              <div className="text-3xl font-extrabold tabular-nums text-slate-950">{courses.length}</div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">课程空间</div>
            </div>
            <div className="flex flex-col justify-center px-5 py-6 text-center">
              <div className="truncate text-sm font-extrabold text-brand-700">{activeCourse || '未选择'}</div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">当前课程</div>
            </div>
          </div>
        </div>
      </Surface>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="input-field h-11 bg-white pl-10"
            placeholder="搜索课程…"
            aria-label="搜索课程"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="清除搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="text-xs text-slate-500">
          {query ? `找到 ${filteredCourses.length} 门课程` : `共 ${courses.length} 门课程`}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => <CourseSkeleton key={item} />)}
        </div>
      ) : filteredCourses.length > 0 || !query ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {!query && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="group flex min-h-[14.5rem] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white/50 p-6 text-slate-500 transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700 hover:shadow-soft"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-soft transition group-hover:bg-brand-600 group-hover:text-white">
                <Plus className="h-5 w-5" />
              </span>
              <span className="mt-4 text-sm font-extrabold">创建新课程</span>
              <span className="mt-1 max-w-[12rem] text-center text-xs leading-5 text-slate-400">从新的课程上下文开始学习</span>
            </button>
          )}

          {filteredCourses.map((course, index) => {
            const id = course.id || course
            const tone = COURSE_TONES[index % COURSE_TONES.length]
            const isActive = activeCourse === id
            return (
              <div
                key={id}
                role="button"
                tabIndex={0}
                onClick={() => enterCourse(id)}
                onKeyDown={(event) => event.key === 'Enter' && enterCourse(id)}
                className={`group relative min-h-[14.5rem] cursor-pointer overflow-hidden rounded-3xl border border-white bg-gradient-to-br p-5 text-left shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-elevated ${tone.gradient}`}
              >
                <span className={`absolute inset-x-0 top-0 h-1 ${tone.accent}`} />
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl shadow-soft ${tone.icon}`}>
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <div className="flex items-center gap-2">
                    {isActive && <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" />当前</Badge>}
                    <button
                      type="button"
                      onClick={(event) => handleDelete(event, id)}
                      className="rounded-xl p-2 text-slate-400 opacity-0 transition hover:bg-white hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                      title="删除课程"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-8">
                  <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">学习空间</div>
                  <h3 className="mt-2 truncate text-xl font-extrabold tracking-tight text-slate-950">{id}</h3>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
                    继续课程对话，查看画像、资料与个性化学习路径。
                  </p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-slate-200/60 pt-4 text-xs font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-brand-500" /> AI 学习空间</span>
                  <span className="inline-flex items-center gap-1 text-brand-700 transition-transform group-hover:translate-x-0.5">
                    进入 <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Surface className="flex min-h-[18rem] flex-col items-center justify-center border-dashed p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Search className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-base font-extrabold text-slate-900">没有找到相关课程</h3>
          <p className="mt-2 text-sm text-slate-500">尝试使用其他关键词，或新建一门课程。</p>
          <div className="mt-5 flex gap-2">
            <Button variant="secondary" onClick={() => setQuery('')}>清除搜索</Button>
            <Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" />新建课程</Button>
          </div>
        </Surface>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm" onClick={closeCreate} aria-label="关闭新建课程弹窗" />
          <div role="dialog" aria-modal="true" aria-labelledby="create-course-title" className="relative w-full max-w-md animate-scale-in rounded-3xl border border-white bg-white p-6 shadow-elevated sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                  <Plus className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="create-course-title" className="text-lg font-extrabold text-slate-950">新建课程</h2>
                  <p className="mt-1 text-xs leading-5 text-slate-500">创建后将拥有独立的对话、画像和资料空间。</p>
                </div>
              </div>
              <button type="button" onClick={closeCreate} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="关闭">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6">
              <label className="label-field">课程名称</label>
              <input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && handleCreate()}
                placeholder="例如：线性代数、矩阵论…"
                className="input-field h-12"
                maxLength={100}
                autoFocus
              />
              {error && <p role="alert" className="mt-2 text-xs font-medium text-red-500">{error}</p>}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" onClick={closeCreate}>取消</Button>
              <Button onClick={handleCreate} disabled={saving || !newName.trim()}>
                {saving ? '创建中…' : '创建课程'}
                {!saving && <ArrowRight className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
