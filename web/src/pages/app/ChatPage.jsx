import { useCallback, useEffect, useRef, useState } from 'react'
import { Bot, FileText, Image, MessageSquare, Mic, MicOff, Paperclip, Send, Sparkles, User, X } from 'lucide-react'
import { chatReplyReliable, createSession, deleteSession, fetchChatHistory, getOrCreateSession, getStoredSessionId, listSessions, resolveCourseSession, setStoredSessionId, streamMultimodalChat, uploadChatAttachment } from '../../services/api'
import ChatSidebar from '../../components/chat/ChatSidebar'
import QuizCard, { isQuizContent } from '../../components/QuizCard'
import RichMessage from '../../components/RichMessage'
import PageHeader from '../../components/ui/PageHeader'
import TypingDots from '../../components/ui/TypingDots'
import { useCourseContext } from '../../hooks/useCourseContext'
import { useSpeechInput } from '../../hooks/useSpeechInput'
import { brand } from '../../brand'
import { getChatSuggestions } from '../../utils/coursePrompts'

const AGENT_STATUS_LABELS = {
  safety: '内容安全检查未通过',
  session: '会话已恢复',
  disabled: '当前能力暂未启用',
  'qwen-vl': '已读取图片内容',
  'qwen-rag': '已引用课程资料',
  tutor: '已结合教材完成讲解',
  profile: '学习画像已更新',
  path_planner: '学习路径建议已生成',
  tutor_video_hint: '可继续生成视频讲解',
  'worker:doc': '讲解文档已生成',
  'worker:mindmap': '思维导图已生成',
  'worker:quiz': '练习题已生成',
  'worker:code': '代码案例已生成',
}

function toUserStatus(agent) {
  if (!agent || agent === 'chat') return ''
  if (AGENT_STATUS_LABELS[agent]) return AGENT_STATUS_LABELS[agent]
  // 后端会返回用于调度的内部标识；界面只呈现学习者能理解的结果状态。
  if (/^[a-z0-9:_-]+$/i.test(agent)) return '回答已生成'
  return agent
}

function AssistantContent({ content, sessionId, onInteract, interactDisabled }) {
  if (isQuizContent(content)) {
    return <QuizCard content={content} sessionId={sessionId} />
  }
  return (
    <RichMessage
      content={content}
      tone="light"
      onInteract={onInteract}
      interactDisabled={interactDisabled}
    />
  )
}

function AttachmentCard({ attachment, onRemove }) {
  const isImage = attachment.kind === 'image'
  return (
    <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-600 shadow-xs">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        {isImage ? <Image className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
      </span>
      <span className="min-w-0 truncate">{attachment.file_name}</span>
      {attachment.status && attachment.status !== 'uploaded' && (
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
          {attachment.status}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(attachment.id)}
          className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

export default function ChatPage({ onProfileUpdated }) {
  const { courseId } = useCourseContext()
  const inCourse = Boolean(courseId)
  const suggestions = getChatSuggestions(courseId)
  const [sessionId, setSessionId] = useState(() => getStoredSessionId(courseId))
  const [sessions, setSessions] = useState([])
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [agentHint, setAgentHint] = useState('')
  const [attachments, setAttachments] = useState([])
  const [uploading, setUploading] = useState(false)
  const bottomRef = useRef(null)
  const fileRef = useRef(null)
  const voiceBaseRef = useRef('')

  const handleVoiceTranscript = useCallback((text) => {
    if (!text) return
    setInput(`${voiceBaseRef.current}${text}`.trim())
  }, [])

  const { listening, supported: voiceSupported, toggle: toggleVoice, stop: stopVoice } = useSpeechInput({
    onTranscript: handleVoiceTranscript,
  })

  const onVoiceClick = () => {
    if (loading || uploading) return
    if (!listening) {
      voiceBaseRef.current = input.trim() ? `${input.trim()} ` : ''
      toggleVoice()
    } else {
      stopVoice()
    }
  }

  const refreshSessions = async () => {
    if (!inCourse) return
    try {
      const d = await listSessions(courseId)
      setSessions(d.sessions || [])
    } catch (err) {
      setSessions([])
      setAgentHint(err.message || '会话列表加载失败')
    }
  }

  const loadSessionMessages = async (sid) => {
    if (!sid) {
      setMessages([])
      return
    }
    const d = await fetchChatHistory(sid)
    const msgs = d.messages || []
    setMessages(msgs)
    const last = msgs[msgs.length - 1]
    if (last?.role === 'user' && last.content) {
      await completePendingReply(sid, last.content, msgs)
    }
  }

  const completePendingReply = async (sid, userText, baseMessages) => {
    setMessages([...baseMessages, { role: 'assistant', content: '' }])
    setLoading(true)
    let acc = ''
    try {
      const newSid = await chatReplyReliable(
        sid,
        userText,
        (token) => {
          acc += token
          setMessages((prev) => {
            const next = [...prev]
            next[next.length - 1] = { role: 'assistant', content: acc }
            return next
          })
        },
        (meta) => {
          const status = toUserStatus(meta.agent)
          if (status) setAgentHint(status)
          if (meta.profile_updated) onProfileUpdated?.()
        },
        { courseId }
      )
      if (newSid && newSid !== sessionId) {
        setSessionId(newSid)
        setStoredSessionId(courseId, newSid)
        await refreshSessions()
      }
    } catch (err) {
      setMessages(baseMessages)
      setAgentHint(err.message || '补全回复失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('token')) return
    const init = async () => {
      try {
        if (inCourse) {
          const sid = await resolveCourseSession(courseId, { createIfEmpty: true })
          setSessionId(sid)
          setStoredSessionId(courseId, sid)
          await refreshSessions()
          await loadSessionMessages(sid)
          return
        }
        let sid = sessionId
        if (sid) {
          try {
            await loadSessionMessages(sid)
            return
          } catch {
            localStorage.removeItem('sessionId')
            sid = ''
          }
        }
        const data = await createSession()
        setStoredSessionId('', data.session_id)
        setSessionId(data.session_id)
        setMessages([])
      } catch (err) {
        setMessages([])
        setAgentHint(err.message || '会话初始化失败，请重新登录')
      }
    }
    init()
  }, [courseId])

  const handleNewChat = async () => {
    if (loading) return
    try {
      const data = await createSession('新对话', courseId)
      setStoredSessionId(courseId, data.session_id)
      setSessionId(data.session_id)
      setMessages([])
      setAgentHint('')
      await refreshSessions()
    } catch (err) {
      setAgentHint(err.message || '创建失败')
    }
  }

  const handleDeleteSession = async (sid) => {
    if (loading) return
    if (!window.confirm('确定删除这条对话？相关画像与记录将一并移除。')) return
    try {
      await deleteSession(sid)
      const remaining = sessions.filter((s) => s.session_id !== sid)
      setSessions(remaining)
      if (sid === sessionId) {
        if (remaining.length > 0) {
          const next = remaining[0].session_id
          setSessionId(next)
          setStoredSessionId(courseId, next)
          await loadSessionMessages(next)
        } else {
          const data = await createSession('新对话', courseId)
          setSessionId(data.session_id)
          setStoredSessionId(courseId, data.session_id)
          setMessages([])
          await refreshSessions()
        }
      }
    } catch (err) {
      setAgentHint(err.message || '删除失败')
    }
  }

  const handleSelectSession = async (sid) => {
    if (loading || sid === sessionId) return
    setSessionId(sid)
    setStoredSessionId(courseId, sid)
    setAgentHint('')
    setLoading(true)
    try {
      await loadSessionMessages(sid)
    } catch (err) {
      setMessages([])
      setAgentHint(err.message || '会话记录加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const onFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (files.length === 0) return
    setUploading(true)
    try {
      const sid = await getOrCreateSession(sessionId, courseId)
      if (sid !== sessionId) setSessionId(sid)
      for (const file of files) {
        const data = await uploadChatAttachment(sid, file)
        setAttachments((prev) => [...prev, data.attachment])
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: err.message || '附件上传失败' },
      ])
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeAttachment = (id) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  const send = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if ((!text && attachments.length === 0) || uploading) return
    if (loading) {
      setAgentHint('上一条还在生成，请稍候…')
      return
    }
    if (!localStorage.getItem('token')) {
      setMessages((prev) => [...prev, { role: 'assistant', content: '请先登录后再使用对话功能' }])
      return
    }
    const outgoingAttachments = attachments
    stopVoice()
    setInput('')
    setAttachments([])
    setAgentHint('')
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: text || '请分析这些附件', attachments: outgoingAttachments },
      { role: 'assistant', content: '' },
    ])
    setLoading(true)
    try {
      let acc = ''
      const setAssistantContent = (token) => {
        acc += token
        setMessages((prev) => {
          const next = [...prev]
          next[next.length - 1] = { ...next[next.length - 1], role: 'assistant', content: acc }
          return next
        })
      }
      if (outgoingAttachments.length > 0) {
        const newSid = await streamMultimodalChat(sessionId || '', text, outgoingAttachments.map((a) => a.id), (event) => {
          if (event.type === 'token') setAssistantContent(event.content)
          if (event.type === 'attachment_status') {
            setAgentHint('正在读取附件')
          }
          if (event.type === 'sources') {
            setMessages((prev) => {
              const next = [...prev]
              next[next.length - 1] = { ...next[next.length - 1], sources: event.sources || [] }
              return next
            })
          }
          if (event.type === 'done') {
            const status = toUserStatus(event.agent)
            if (status) setAgentHint(status)
            if (event.profile_updated) onProfileUpdated?.()
          }
        })
        if (newSid && newSid !== sessionId) setSessionId(newSid)
      } else {
        const newSid = await chatReplyReliable(
          sessionId || '',
          text,
          setAssistantContent,
          (meta) => {
            const status = toUserStatus(meta.agent)
            if (status) setAgentHint(status)
            if (meta.profile_updated) onProfileUpdated?.()
          },
          { courseId }
        )
        if (newSid && newSid !== sessionId) {
          setSessionId(newSid)
          setStoredSessionId(courseId, newSid)
          await refreshSessions()
        }
      }
    } catch (err) {
      setMessages((prev) => {
        const next = [...prev]
        if (next[next.length - 1]?.role === 'assistant') next.pop()
        return next
      })
      setAgentHint(err.message || '发送失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={inCourse ? 'flex h-full min-h-0 flex-col' : 'page-enter'}>
      {!inCourse && (
        <PageHeader
          icon={MessageSquare}
          title="学习对话"
          subtitle="支持语音输入、交互选择框与学习图表；推荐从「我的课程」进入多会话模式"
        />
      )}

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/80 bg-white/90 shadow-elevated backdrop-blur-xl ${
          inCourse ? 'h-full' : 'h-[calc(100dvh-11rem)] min-h-[460px] lg:h-[calc(100dvh-10rem)]'
        }`}
      >
        <div className="flex min-h-0 flex-1">
          {inCourse && (
            <ChatSidebar
              sessions={sessions}
              activeSessionId={sessionId}
              loading={loading}
              courseId={courseId}
              onNewChat={handleNewChat}
              onSelect={handleSelectSession}
              onDelete={handleDeleteSession}
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur-xl">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-brand-500" />
            课程学习对话
          </span>
          <div className="flex items-center gap-2">
            {agentHint && (
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-600">
                {agentHint}
              </span>
            )}
            {loading && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-600 animate-pulse-soft">
                正在生成回答…
              </span>
            )}
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs tabular-nums text-slate-500">
              {messages.length} 条
            </span>
          </div>
        </div>

        <div
          className="flex-1 space-y-4 overflow-y-auto bg-panel p-5 text-sm"
          style={{
            background:
              'radial-gradient(circle at 18% 12%, rgba(42,127,118,0.20), transparent 30%), radial-gradient(circle at 90% 0%, rgba(142,212,184,0.11), transparent 26%), #1a1d21',
          }}
        >
          {messages.length === 0 && (
            <div className="mx-auto max-w-lg animate-fade-in py-10 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-500/20 bg-brand-500/10 shadow-glow">
                <Bot className="h-6 w-6 text-brand-400" />
              </div>
              <h3 className="text-base font-bold text-white">开始与 {brand.companion} 对话</h3>
              <p className="mt-2 text-sm text-slate-400">
                {inCourse
                  ? `围绕《${courseId}》说出基础、目标和困惑，系统会自动更新 6 维学习画像。`
                  : '说出基础、目标和困惑，系统会自动更新 6 维学习画像。'}
              </p>
              <div className="mt-6 grid gap-2 sm:grid-cols-3">
                {suggestions.map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-2xl border border-panel-border bg-panel-muted/90 px-3 py-3 text-xs leading-relaxed text-brand-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-500/60 hover:bg-brand-500/10 hover:text-white"
                    style={{ animationDelay: `${i * 80}ms` }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`bubble-in flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
              style={{ animationDelay: `${Math.min(idx * 40, 200)}ms` }}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform ${
                  m.role === 'user'
                    ? 'bg-brand-500 text-white shadow-soft'
                    : 'border border-panel-border bg-panel-muted text-slate-400'
                }`}
              >
                {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div
                className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm transition-all ${
                  m.role === 'user'
                    ? 'bg-brand-600 text-white'
                    : 'border border-panel-border bg-panel-muted text-slate-800'
                }`}
              >
                {m.role === 'user' ? (
                  <>
                    {m.content}
                    {m.attachments?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {m.attachments.map((a) => (
                          <AttachmentCard key={a.id} attachment={a} />
                        ))}
                      </div>
                    )}
                  </>
                ) : m.content ? (
                  <>
                    <AssistantContent
                      content={m.content}
                      sessionId={sessionId}
                      onInteract={(text) => send(text)}
                      interactDisabled={loading}
                    />
                    {m.sources?.length > 0 && (
                      <div className="mt-3 rounded-xl border border-panel-border bg-panel px-3 py-2 text-xs text-slate-400">
                        引用附件：{m.sources.slice(0, 3).map((s) => s.source || s.title).filter(Boolean).join('、')}
                      </div>
                    )}
                  </>
                ) : loading && idx === messages.length - 1 ? (
                  <TypingDots />
                ) : (
                  <span className="text-xs text-slate-500">未收到回复，请重新发送</span>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <div
          className="border-t border-slate-200/80 bg-white/90 p-3 backdrop-blur-xl"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            onFiles(e.dataTransfer.files)
          }}
        >
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((a) => (
                <AttachmentCard key={a.id} attachment={a} onRemove={removeAttachment} />
              ))}
            </div>
          )}
          <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-soft">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.pdf,.docx,.ppt,.pptx,.md,.txt"
              className="hidden"
              onChange={(e) => onFiles(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={loading || uploading}
              className="rounded-xl px-3 text-slate-500 transition hover:bg-slate-100 hover:text-brand-700 disabled:opacity-50"
              title="上传图片或文档"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            {voiceSupported && (
              <button
                type="button"
                onClick={onVoiceClick}
                disabled={loading || uploading}
                className={`rounded-xl px-3 transition disabled:opacity-50 ${
                  listening
                    ? 'bg-red-50 text-red-600 animate-pulse-soft'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-brand-700'
                }`}
                title={listening ? '停止语音输入' : '语音输入'}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
              placeholder={
                listening
                  ? '正在聆听，请说话…'
                  : uploading
                    ? '附件上传中...'
                    : '输入或语音说出你的学习问题…'
              }
              className="flex-1 rounded-xl border-0 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:ring-0"
              disabled={loading || uploading}
            />
            <button
              onClick={() => send()}
              disabled={loading || uploading || (!input.trim() && attachments.length === 0)}
              className="btn-primary shrink-0 px-5"
            >
              {loading || uploading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              发送
            </button>
          </div>
        </div>
          </div>
        </div>
      </div>
    </div>
  )
}
