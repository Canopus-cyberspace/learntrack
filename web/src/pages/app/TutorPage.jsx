import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Copy, Database, Film, GraduationCap, LayoutDashboard, Link2, ListChecks, MessageSquareText, Sparkles } from 'lucide-react'

import {
  fetchTutorHistory,
  fetchTutorCapabilities,
  getOrCreateSession,
  getStoredSessionId,
  resolveMediaUrl,
  resolveCourseSession,
  setStoredSessionId,
  streamTutor,
  streamTutorVideo,
  streamTutorVisual,
} from '../../services/api'
import MarkdownBody from '../../components/MarkdownBody'
import TutorVisualPanel from '../../components/tutor/TutorVisualPanel'
import PageHeader from '../../components/ui/PageHeader'
import EmptyState from '../../components/ui/EmptyState'
import TypingDots from '../../components/ui/TypingDots'
import { useCourseContext } from '../../hooks/useCourseContext'
import { getTutorPrompts } from '../../utils/coursePrompts'
import {
  buildVisualRecord,
  isVisualAnswer,
  parseVisualPayload,
  resolvePanelKind,
  resolveVisualFromRecord,
} from '../../utils/tutorVisual'

const MODES = [
  { id: 'text', label: '文字解答', icon: MessageSquareText },
  { id: 'visual', label: '图形化讲解', icon: LayoutDashboard },
  { id: 'video', label: '视频讲解', icon: Film },
]

function extractVideoMeta(answer = '') {
  const marker = answer.match(/<!--lt-video-->\s*([\s\S]*?)\s*<!--\/lt-video-->/)
  if (!marker) return null
  try {
    return JSON.parse(marker[1])
  } catch {
    return null
  }
}

function extractTutorSources(answer = '') {
  const marker = answer.match(/<!--lt-sources-->\s*([\s\S]*?)\s*<!--\/lt-sources-->/)
  if (!marker) return []
  try {
    const value = JSON.parse(marker[1])
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function stripTutorSources(answer = '') {
  return answer.replace(/\s*<!--lt-sources-->[\s\S]*?<!--\/lt-sources-->\s*/g, '').trim()
}

function stripVideoMeta(answer = '') {
  return answer.replace(/\s*<!--lt-video-->[\s\S]*?<!--\/lt-video-->\s*/g, '').trim()
}

function extractVideoPath(answer = '') {
  const payload = extractVideoMeta(answer)
  if (payload?.video_url) return payload.video_url
  if (payload?.videoUrl) return payload.videoUrl

  const link = answer.match(/\]\((\/api\/media\/videos\/[^)]+)\)/)
  if (link) return link[1]

  const raw = answer.match(/(\/api\/media\/videos\/[^\s"'<>]+\.mp4)/)
  return raw ? raw[1] : ''
}

function resolveVideoProvider(provider = '', hasVideo = false) {
  if (provider === 'minimax') return 'MiniMax 海螺'
  if (provider === 'seedance') return '豆包 Seedance'
  if (provider === 'wan') return '通义万相 Wan'
  if (provider === 'cache') return '本地缓存'
  if (provider) return provider
  return hasVideo ? '视频讲解' : ''
}

function toViewRecord(item) {
  if (!item) return null

  const rawAnswer = item.answer || ''
  const sources = extractTutorSources(rawAnswer)
  const answerWithVideoMeta = stripTutorSources(rawAnswer)
  const visual = parseVisualPayload(rawAnswer)
  if (visual) {
    return {
      question: item.question || '',
      answer: answerWithVideoMeta,
      visual,
      videoUrl: '',
      isVideo: false,
      isVisual: true,
      provider: '图形化讲解',
      title: visual.title || item.question || '',
      sources,
    }
  }

  const videoMeta = extractVideoMeta(answerWithVideoMeta)
  const videoPath = extractVideoPath(answerWithVideoMeta)
  return {
    question: item.question || '',
    answer: stripVideoMeta(answerWithVideoMeta),
    visual: null,
    videoUrl: videoPath ? resolveMediaUrl(videoPath) : '',
    isVideo: Boolean(videoPath),
    isVisual: false,
    provider: resolveVideoProvider(videoMeta?.provider, Boolean(videoPath)),
    title: videoMeta?.title || item.question || '',
    sources,
  }
}

function historyKind(item) {
  if (isVisualAnswer(item.answer)) return '图形'
  if (extractVideoPath(item.answer)) return '视频'
  return '文字'
}

function buildVideoRecord(question, payload) {
  const title = payload?.title || question
  const videoUrl = payload?.video_url ? resolveMediaUrl(payload.video_url) : ''
  return {
    question,
    answer: payload?.summary ? `## ${title}\n\n${payload.summary}` : '',
    videoUrl,
    isVideo: Boolean(videoUrl),
    isVisual: false,
    visual: null,
    provider: resolveVideoProvider(payload?.provider, Boolean(videoUrl)),
    title,
  }
}

export default function TutorPage() {
  const { courseId } = useCourseContext()
  const [sessionId, setSessionId] = useState(() => getStoredSessionId(courseId))
  const [mode, setMode] = useState('text')
  const [panelTab, setPanelTab] = useState('answer')
  const [question, setQuestion] = useState('')
  const [history, setHistory] = useState([])
  const [current, setCurrent] = useState(null)
  const [activeIdx, setActiveIdx] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [videoProgress, setVideoProgress] = useState('')
  const [visualProgress, setVisualProgress] = useState('')
  const [copiedHint, setCopiedHint] = useState('')
  const [error, setError] = useState('')
  const [capabilities, setCapabilities] = useState(null)

  useEffect(() => {
    if (!localStorage.getItem('token')) return
    resolveCourseSession(courseId, { createIfEmpty: false })
      .then((sid) => {
        if (!sid) return
        setSessionId(sid)
        setStoredSessionId(courseId, sid)
      })
      .catch((err) => setError(err.message || '课程会话加载失败'))
  }, [courseId])

  useEffect(() => {
    if (!localStorage.getItem('token')) return
    fetchTutorCapabilities()
      .then(setCapabilities)
      .catch((err) => setError(err.message || '辅导能力状态加载失败'))
  }, [])

  const loadHistory = async (sid, pickLast = true) => {
    const data = await fetchTutorHistory(sid)
    const list = data.history || []
    setHistory(list)

    if (pickLast && list.length > 0) {
      const idx = list.length - 1
      const record = toViewRecord(list[idx])
      setActiveIdx(idx)
      setCurrent(record)
      if (record?.isVideo) setMode('video')
      else if (record?.isVisual) setMode('visual')
      else setMode('text')
    }
    return list
  }

  useEffect(() => {
    if (!sessionId) return
    loadHistory(sessionId).catch((err) => setError(err.message || '辅导历史加载失败'))
  }, [sessionId])

  const ensureSession = async () => {
    if (sessionId) return sessionId
    const sid = await getOrCreateSession('', courseId)
    setSessionId(sid)
    return sid
  }

  const quickPrompts = getTutorPrompts(courseId)

  const askText = async (override) => {
    const q = (override ?? question).trim()
    if (!q) return

    const sid = await ensureSession()
    setLoading(true)
    setError('')
    setQuestion('')
    setStreamText('')
    setVideoProgress('')
    setVisualProgress('')
    setPanelTab('answer')
    setCurrent({ question: q, answer: '', videoUrl: '', isVideo: false, isVisual: false, visual: null, sources: [] })
    setMode('text')

    try {
      let acc = ''
      let sources = []
      await streamTutor(sid, q, (token) => {
        acc += token
        setStreamText(acc)
      }, (event) => {
        if (event.type === 'done') sources = event.sources || []
      })
      const list = await loadHistory(sid, false)
      const last = list[list.length - 1]
      const record = toViewRecord(last) || {
        question: q,
        answer: acc,
        videoUrl: '',
        isVideo: false,
        isVisual: false,
        visual: null,
        sources,
      }
      if (!record.answer && acc) record.answer = acc
      if (!record.sources?.length && sources.length) record.sources = sources
      setCurrent(record)
      setActiveIdx(list.length - 1)
      setStreamText('')
    } catch (err) {
      setError(err.message || '请求失败')
      setCurrent({ question: q, answer: '', videoUrl: '', isVideo: false, isVisual: false, visual: null, sources: [] })
    } finally {
      setLoading(false)
    }
  }

  const askVisual = async (override) => {
    const q = (override ?? question).trim()
    if (!q) return

    const sid = await ensureSession()
    setLoading(true)
    setError('')
    setQuestion('')
    setStreamText('')
    setVideoProgress('')
    setVisualProgress('准备构建…')
    setPanelTab('answer')
    setCurrent({ question: q, answer: '', visual: null, isVisual: true, isVideo: false, videoUrl: '' })
    setMode('visual')

    try {
      let doneRecord = null
      await streamTutorVisual(sid, q, (ev) => {
        if (ev.type === 'progress') setVisualProgress(ev.message || '生成中…')
        if (ev.type === 'done' && ev.visual) {
          doneRecord = buildVisualRecord(q, ev.visual)
          setCurrent(doneRecord)
          setVisualProgress('')
        }
        if (ev.type === 'error') setVisualProgress(ev.message || '生成失败')
      })

      const list = await loadHistory(sid, false)
      if (doneRecord) {
        setCurrent(doneRecord)
        setActiveIdx(list.length - 1)
      } else if (list.length > 0) {
        const idx = list.length - 1
        setActiveIdx(idx)
        setCurrent(toViewRecord(list[idx]))
      }
    } catch (err) {
      setVisualProgress(err.message || '生成失败')
    } finally {
      setLoading(false)
    }
  }

  const askVideo = async (override) => {
    const q = (override ?? question).trim()
    if (!q) return

    const sid = await ensureSession()
    setLoading(true)
    setError('')
    setQuestion('')
    setStreamText('')
    setVisualProgress('')
    setVideoProgress('准备生成…')
    setPanelTab('answer')
    setCurrent({ question: q, answer: '', videoUrl: '', isVideo: true, isVisual: false, visual: null })
    setMode('video')

    try {
      let doneRecord = null
      await streamTutorVideo(sid, q, (ev) => {
        if (ev.type === 'progress') setVideoProgress(ev.message || '生成中…')
        if (ev.type === 'done') {
          doneRecord = buildVideoRecord(q, ev)
          setCurrent(doneRecord)
          setVideoProgress('')
        }
      })

      const list = await loadHistory(sid, false)
      if (doneRecord) {
        setCurrent(doneRecord)
        setActiveIdx(list.length - 1)
      } else if (list.length > 0) {
        const idx = list.length - 1
        setActiveIdx(idx)
        setCurrent(toViewRecord(list[idx]))
      }
    } catch (err) {
      setVideoProgress(err.message || '生成失败')
    } finally {
      setLoading(false)
    }
  }

  const ask = (override) => {
    if (mode === 'video') return askVideo(override)
    if (mode === 'visual') return askVisual(override)
    return askText(override)
  }

  const selectHistory = (idx) => {
    setActiveIdx(idx)
    setCurrent(toViewRecord(history[idx]))
    setStreamText('')
    setVideoProgress('')
    setVisualProgress('')
  }

  const displayAnswer = streamText || current?.answer || ''
  const displayQuestion = current?.question || question.trim()
  const displayVisual = resolveVisualFromRecord(current)
  const displayVideo = current?.videoUrl || ''
  const panelKind = resolvePanelKind({ current, streamText, loading, mode })

  const steps = (() => {
    const visualSteps = displayVisual?.steps
    if (Array.isArray(visualSteps) && visualSteps.length > 0) return visualSteps
    const lines = (displayAnswer || '').split('\n')
    const headings = lines
      .map((l) => l.trim())
      .filter((l) => /^##\s+/.test(l))
      .map((l) => l.replace(/^##\s+/, '').trim())
    if (headings.length > 0) return headings.slice(0, 12)
    const bullets = lines
      .map((l) => l.trim())
      .filter((l) => /^[-*]\s+/.test(l))
      .map((l) => l.replace(/^[-*]\s+/, '').trim())
    return bullets.slice(0, 12)
  })()

  const citations = (() => {
    const result = (current?.sources || []).map((source) => ({ type: 'material', ...source }))
    const urlMatches = (displayAnswer || '').match(/https?:\/\/[^\s)>\]]+/g) || []
    urlMatches.forEach((u) => {
      const cleaned = u.replace(/[.,;:!?]+$/, '')
      if (!result.some((item) => item.url === cleaned)) result.push({ type: 'url', url: cleaned })
    })
    return result.slice(0, 10)
  })()

  const copyToClipboard = async (label, text) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedHint(`${label} 已复制`)
      window.setTimeout(() => setCopiedHint(''), 1200)
    } catch {
      setCopiedHint('复制失败')
      window.setTimeout(() => setCopiedHint(''), 1200)
    }
  }

  let panelTitle = '辅导结果'
  if (panelKind === 'visual') panelTitle = '图形化讲解'
  if (panelKind === 'video') panelTitle = '视频讲解'
  if (panelKind === 'text') panelTitle = '文字解答'

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        icon={GraduationCap}
        title="教材辅导"
        subtitle="围绕课程知识点提供文字、图形化和视频讲解"
        action={
          <Link to="/app/knowledge" className="btn-secondary">
            查看知识库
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
              Smart Tutor Studio
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">文字、图形和视频三种辅导方式</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
              推荐先用文字解答快速确认问题，再用图形化讲解强化结构理解，最后针对重点知识点生成视频讲解。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {MODES.map(({ id, label, icon: Icon }) => (
              (() => {
                const capability = capabilities?.modes?.[id]
                const disabled = capability && !capability.enabled
                return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                disabled={disabled || loading}
                title={disabled ? `${label}尚未配置真实服务` : ''}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  mode === id ? 'bg-white text-brand-700' : 'bg-white/10 text-white hover:bg-white/20'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
                )
              })()
            ))}
          </div>
        </div>
      </div>

      {capabilities && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {MODES.map(({ id, label, icon: Icon }) => {
            const item = capabilities.modes?.[id] || {}
            return (
              <div key={id} className={`tutor-capability ${item.enabled ? 'tutor-capability-ready' : 'tutor-capability-off'}`}>
                <Icon className="h-4 w-4" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">{label}</div>
                  <div className="truncate text-[10px] opacity-70">{item.enabled ? item.provider : '未配置真实服务'}</div>
                </div>
                {item.enabled && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              </div>
            )
          })}
          <div className={`tutor-capability ${capabilities.knowledge?.ready ? 'tutor-capability-ready' : 'tutor-capability-off'}`}>
            <Database className="h-4 w-4" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold">教材检索</div>
              <div className="truncate text-[10px] opacity-70">{capabilities.knowledge?.chunk_count || 0} 个真实知识切片</div>
            </div>
            {capabilities.knowledge?.ready && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <div className="space-y-5">
          <div className="glass-card p-5">
            <div className="metric-label mb-3">快捷提问</div>
            <div className="flex flex-wrap gap-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => ask(prompt)}
                  disabled={loading}
                  className="tag-chip tag-chip-inactive"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="metric-label mb-3">输入问题</div>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={5}
              className="input-field min-h-[8rem] resize-none"
              placeholder="例如：二叉树前序遍历为什么适合用递归实现？"
              disabled={loading}
            />
            <button
              onClick={() => ask()}
              disabled={loading || !question.trim()}
              className="btn-primary mt-4 w-full"
            >
              {loading ? '处理中...' : `开始${MODES.find((m) => m.id === mode)?.label || '辅导'}`}
            </button>
          </div>

          <div className="glass-card p-5">
            <div className="metric-label mb-3">历史记录</div>
            {history.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {history.map((item, idx) => (
                  <button
                    key={`${item.question}-${idx}`}
                    type="button"
                    onClick={() => selectHistory(idx)}
                    className={`max-w-full rounded-xl border px-3 py-2 text-left text-xs transition ${
                      idx === activeIdx
                        ? 'border-brand-300 bg-brand-50 text-brand-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className="line-clamp-1 font-medium">{item.question}</span>
                    <span className="mt-0.5 block text-[10px] opacity-70">{historyKind(item)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={GraduationCap}
                title="还没有辅导记录"
                description="输入一个问题，系统会把文字、图形或视频讲解结果保存在这里。"
              />
            )}
          </div>
        </div>

        <div className="glass-card flex min-h-[520px] flex-col p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800">{panelTitle}</h3>
              {displayQuestion && <p className="mt-1 truncate text-xs text-slate-500">Q: {displayQuestion}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {current?.provider && (panelKind === 'video' || panelKind === 'visual') && (
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                  {current.provider}
                </span>
              )}
              {copiedHint && <span className="badge-brand text-[10px]">{copiedHint}</span>}
              <button
                type="button"
                className="btn-ghost px-3 text-xs"
                onClick={() =>
                  copyToClipboard(
                    '回答',
                    displayVisual ? JSON.stringify(displayVisual, null, 2) : (displayAnswer || current?.answer || ''),
                  )
                }
                disabled={loading}
              >
                <Copy className="h-4 w-4" />
                复制
              </button>
            </div>
          </div>

          <div className="mb-3 flex items-center gap-5 border-b border-slate-100">
            <button
              type="button"
              className={`tab-item ${panelTab === 'answer' ? 'tab-item-active' : ''}`}
              onClick={() => setPanelTab('answer')}
            >
              回答
            </button>
            <button
              type="button"
              className={`tab-item ${panelTab === 'steps' ? 'tab-item-active' : ''}`}
              onClick={() => setPanelTab('steps')}
            >
              <span className="inline-flex items-center gap-2">
                <ListChecks className="h-4 w-4" />
                步骤
              </span>
            </button>
            <button
              type="button"
              className={`tab-item ${panelTab === 'citations' ? 'tab-item-active' : ''}`}
              onClick={() => setPanelTab('citations')}
            >
              <span className="inline-flex items-center gap-2">
                <Link2 className="h-4 w-4" />
                引用
              </span>
            </button>
            <button
              type="button"
              className={`tab-item ${panelTab === 'output' ? 'tab-item-active' : ''}`}
              onClick={() => setPanelTab('output')}
            >
              导出
            </button>
          </div>

          {panelTab === 'answer' && (
            <>
              {panelKind === 'text' ? (
                <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-4">
                  {loading && !displayAnswer && <TypingDots />}
                  {displayAnswer ? (
                    <MarkdownBody content={displayAnswer} tone="light" />
                  ) : (
                    !loading && <p className="text-sm text-slate-400">提问后，完整回答会显示在这里。</p>
                  )}
                </div>
              ) : panelKind === 'visual' ? (
                <TutorVisualPanel
                  visual={displayVisual}
                  loading={loading && mode === 'visual'}
                  progress={visualProgress}
                  question={displayQuestion}
                />
              ) : (
                <div className="flex flex-1 flex-col gap-3 overflow-hidden">
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                    {displayVideo ? (
                      <video
                        key={displayVideo}
                        src={displayVideo}
                        controls
                        playsInline
                        className="aspect-video w-full bg-black"
                      />
                    ) : (
                      <div className="flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center">
                        {loading ? (
                          <>
                            <TypingDots />
                            <p className="text-sm text-slate-300">{videoProgress || '正在生成视频…'}</p>
                          </>
                        ) : (
                          <p className="text-sm text-slate-400">{videoProgress || '生成后会在这里播放 MP4。'}</p>
                        )}
                      </div>
                    )}
                    {current?.title && displayVideo && (
                      <div className="border-t border-slate-700 bg-slate-800/80 px-4 py-2 text-xs text-slate-300">
                        {current.title}
                      </div>
                    )}
                  </div>

                  {current?.answer && (
                    <div className="overflow-y-auto rounded-2xl border border-slate-100 bg-white p-4">
                      <MarkdownBody content={current.answer} tone="light" />
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {panelTab === 'steps' && (
            <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-4">
              {steps.length > 0 ? (
                <ol className="space-y-2 text-sm text-slate-700">
                  {steps.map((s, idx) => (
                    <li key={`${s}-${idx}`} className="flex gap-3 rounded-xl border border-slate-200/70 bg-white/60 p-3">
                      <span className="badge-brand shrink-0">{idx + 1}</span>
                      <span className="leading-relaxed">{String(s)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-slate-500">当前回答未包含可解析的步骤结构。</p>
              )}
            </div>
          )}

          {panelTab === 'citations' && (
            <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-4">
              {citations.length > 0 ? (
                <div className="space-y-2">
                  {citations.map((c, index) =>
                    c.type === 'url' ? (
                      <a key={c.url} href={c.url} target="_blank" rel="noreferrer" className="citation-card">
                        {c.url}
                      </a>
                    ) : (
                      <div key={`${c.source}-${c.page}-${index}`} className="citation-card">
                        <div className="font-semibold text-slate-800">{c.title || c.source || '教材资料'}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {c.source}{c.page ? ` · 第 ${c.page} 页` : ''}{c.score ? ` · 相关度 ${Math.round(c.score * 100)}%` : ''}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">当前回答未检测到可展示的外部引用链接。</p>
              )}
            </div>
          )}

          {panelTab === 'output' && (
            <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-4">
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200/70 bg-white/60 p-4">
                  <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">导出与复用</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={loading}
                      onClick={() => copyToClipboard('回答', displayAnswer || current?.answer || '')}
                    >
                      <Copy className="h-4 w-4" />
                      复制回答
                    </button>
                    {displayVisual && (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={loading}
                        onClick={() => copyToClipboard('结构化结果', JSON.stringify(displayVisual, null, 2))}
                      >
                        <Copy className="h-4 w-4" />
                        复制结构
                      </button>
                    )}
                    {displayVideo && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => window.open(displayVideo, '_blank', 'noreferrer')}
                      >
                        打开视频
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/70 bg-white/60 p-4">
                  <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">跳转</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link to="/app/knowledge" className="btn-secondary">
                      查看知识库
                    </Link>
                    <Link to="/app/resources" className="btn-secondary">
                      生成资源
                    </Link>
                    <Link to="/app/evidence" className="btn-secondary">
                      查看证据
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
