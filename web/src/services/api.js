import { appConfig } from '../config'

const API_BASE = appConfig.apiBase
const STREAM_API_BASE = appConfig.streamApiBase

function authHeaders() {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function parseJson(resp) {
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok) {
    const detail = data.detail
    if (resp.status === 404 && !detail) {
      throw new Error('接口不存在，请重启后端服务')
    }
    if (Array.isArray(detail)) {
      throw new Error(detail.map((d) => d.msg).join('；') || '请求失败')
    }
    if (resp.status === 404) {
      throw new Error(typeof detail === 'string' && detail === 'Not Found' ? '接口不存在，请重启后端服务' : (detail || '资源不存在'))
    }
    throw new Error(typeof detail === 'string' ? detail : '请求失败')
  }
  return data
}

async function apiFetch(url, options = {}) {
  const { timeoutMs = 10000, ...fetchOptions } = options
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...fetchOptions, signal: fetchOptions.signal || controller.signal })
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('请求超时，请确认后端服务已启动')
    }
    throw new Error('无法连接后端，请确认后端已启动')
  } finally {
    clearTimeout(timeout)
  }
}

// ── 认证 ──
export async function login(username, password) {
  const resp = await apiFetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  return parseJson(resp)
}

export async function register(username, password) {
  const resp = await apiFetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  return parseJson(resp)
}

export async function fetchMe() {
  const resp = await apiFetch(`${API_BASE}/auth/me`, { headers: authHeaders(), timeoutMs: 5000 })
  return parseJson(resp)
}

// ── 配置 / 健康 ──
export async function fetchHealth() {
  const resp = await apiFetch(`${API_BASE}/health`, { timeoutMs: 30000 })
  return parseJson(resp)
}

export async function fetchConfigStatus() {
  const resp = await apiFetch(`${API_BASE}/config/status`, { headers: authHeaders(), timeoutMs: 30000 })
  return parseJson(resp)
}

// ── 会话 / 对话 ──
export function sessionStorageKey(courseId = '') {
  return courseId ? `sessionId:${courseId}` : 'sessionId'
}

export function getStoredSessionId(courseId = '') {
  if (courseId) {
    return localStorage.getItem(sessionStorageKey(courseId)) || ''
  }
  return localStorage.getItem('sessionId') || ''
}

export function setStoredSessionId(courseId, sessionId) {
  if (courseId) {
    localStorage.setItem(sessionStorageKey(courseId), sessionId)
    localStorage.setItem('activeCourseId', courseId)
  }
  localStorage.setItem('sessionId', sessionId)
}

export async function createSession(title = '新对话', course = '') {
  const resp = await apiFetch(`${API_BASE}/chat/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title, course: course || undefined }),
    timeoutMs: 15000,
  })
  return parseJson(resp)
}

export async function deleteSession(sessionId) {
  const resp = await apiFetch(`${API_BASE}/chat/session/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJson(resp)
}

export async function listSessions(course = '') {
  const q = course ? `?course=${encodeURIComponent(course)}` : ''
  const resp = await apiFetch(`${API_BASE}/chat/sessions${q}`, { headers: authHeaders() })
  return parseJson(resp)
}

const resolveInflight = new Map()

async function validateSessionId(sessionId) {
  if (!sessionId) return false
  try {
    await fetchChatHistory(sessionId)
    return true
  } catch (err) {
    if (err.message === '资源不存在') return false
    throw err
  }
}

/** 恢复已有会话；仅当 createIfEmpty 且无历史会话时才新建（防重复创建） */
export async function resolveCourseSession(courseId = '', { createIfEmpty = true } = {}) {
  const key = `${courseId || '_global'}:${createIfEmpty ? '1' : '0'}`
  if (resolveInflight.has(key)) return resolveInflight.get(key)

  const promise = (async () => {
    if (!localStorage.getItem('token')) {
      throw new Error('请先登录后再使用对话功能')
    }

    const storageKey = sessionStorageKey(courseId)
    let sid = getStoredSessionId(courseId)
    if (sid && (await validateSessionId(sid))) {
      setStoredSessionId(courseId, sid)
      return sid
    }

    localStorage.removeItem(storageKey)
    if (!courseId) localStorage.removeItem('sessionId')

    const sessionList = await listSessions(courseId)
    const existing = sessionList.sessions || []
    if (existing.length > 0) {
      sid = existing[0].session_id
      setStoredSessionId(courseId, sid)
      return sid
    }

    if (!createIfEmpty) return ''

    const data = await createSession('新对话', courseId)
    setStoredSessionId(courseId, data.session_id)
    return data.session_id
  })().finally(() => {
    resolveInflight.delete(key)
  })

  resolveInflight.set(key, promise)
  return promise
}

async function ensureValidSession(sessionId, courseId = '') {
  if (sessionId && (await validateSessionId(sessionId))) {
    setStoredSessionId(courseId, sessionId)
    return sessionId
  }
  return resolveCourseSession(courseId, { createIfEmpty: true })
}

export async function getOrCreateSession(sessionId = '', courseId = '') {
  const sid = sessionId || getStoredSessionId(courseId)
  if (sid && (await validateSessionId(sid))) {
    setStoredSessionId(courseId, sid)
    return sid
  }
  return resolveCourseSession(courseId, { createIfEmpty: true })
}

export async function fetchProfile(sessionId) {
  const resp = await apiFetch(`${API_BASE}/profile/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

async function consumeSse(resp, onEvent) {
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({}))
    throw new Error(data.detail || `请求失败 (${resp.status})`)
  }
  if (!resp.body) {
    throw new Error('浏览器不支持流式响应')
  }
  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n\n')
    buffer = parts.pop() || ''
    for (const part of parts) {
      if (!part.trim()) continue
      const dataLines = part.split('\n').filter((l) => l.startsWith('data:'))
      for (const line of dataLines) {
        const payload = line.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        let event
        try {
          event = JSON.parse(payload)
        } catch {
          continue
        }
        onEvent(event)
        if (event?.type === 'error') {
          throw new Error(event.message || '流式请求失败')
        }
      }
    }
  }
}

export async function chatSend(sessionId, message, courseId = '') {
  const sid = await ensureValidSession(sessionId, courseId)
  const resp = await apiFetch(`${API_BASE}/chat/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sid, message }),
    timeoutMs: 120000,
  })
  const data = await parseJson(resp)
  return { sessionId: sid, ...data }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 可靠对话：优先 SSE，超时或无 token 时降级为同步 /send */
export async function chatReplyReliable(sessionId, message, onToken, onDone, options = {}) {
  const { chunkSize = 10, chunkDelay = 8, streamTimeoutMs = 8000, courseId = '' } = options
  const sid = await ensureValidSession(sessionId, courseId)
  let gotToken = false

  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), streamTimeoutMs)
    const resp = await fetch(`${STREAM_API_BASE}/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ session_id: sid, message }),
      signal: ctrl.signal,
    })
    await consumeSse(resp, (payload) => {
      if (payload.type === 'token' && payload.content) {
        gotToken = true
        clearTimeout(timer)
        onToken(payload.content)
      }
      if (payload.type === 'done') onDone?.(payload)
    })
    clearTimeout(timer)
    if (gotToken) return sid
  } catch {
    // 流式失败，走同步接口
  }

  const data = await chatSend(sid, message, courseId)
  const reply = data.reply || ''
  if (!reply) {
    throw new Error('模型未返回内容，请检查千问 API 或稍后重试')
  }
  if (!gotToken) {
    for (let i = 0; i < reply.length; i += chunkSize) {
      onToken(reply.slice(i, i + chunkSize))
      if (chunkDelay > 0) await sleep(chunkDelay)
    }
  }
  onDone?.(data)
  return sid
}

export async function streamChat(sessionId, message, onToken, onDone) {
  const sid = await ensureValidSession(sessionId)
  let gotToken = false
  const resp = await fetch(`${STREAM_API_BASE}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sid, message }),
  })
  try {
    await consumeSse(resp, (payload) => {
      if (payload.type === 'token' && payload.content) {
        gotToken = true
        onToken(payload.content)
      }
      if (payload.type === 'done') onDone?.(payload)
    })
  } catch (err) {
    const fallback = await chatSend(sid, message)
    onToken(fallback.reply || '')
    onDone?.(fallback)
    return sid
  }
  if (!gotToken) {
    const fallback = await chatSend(sid, message)
    onToken(fallback.reply || '')
    onDone?.(fallback)
  }
  return sid
}

export async function streamMultimodalChat(sessionId, message, attachmentIds, onEvent) {
  const sid = await ensureValidSession(sessionId)
  let gotToken = false
  const resp = await fetch(`${STREAM_API_BASE}/chat/multimodal/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sid, message, attachment_ids: attachmentIds }),
  })
  try {
    await consumeSse(resp, (payload) => {
      if (payload.type === 'token' && payload.content) gotToken = true
      onEvent(payload)
    })
  } catch (err) {
    throw err
  }
  if (!gotToken) {
    throw new Error('多模态接口未返回分析结果，附件不会降级为普通文本请求')
  }
  return sid
}

export async function fetchChatHistory(sessionId) {
  const resp = await apiFetch(`${API_BASE}/chat/history/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function uploadChatAttachment(sessionId, file) {
  const form = new FormData()
  form.append('session_id', sessionId)
  form.append('file', file)
  const resp = await apiFetch(`${API_BASE}/attachments/upload`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
    timeoutMs: 60000,
  })
  return parseJson(resp)
}

export async function fetchResource(resourceId) {
  const resp = await apiFetch(`${API_BASE}/generate/${resourceId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function completePathStep(sessionId, stepNo) {
  const resp = await apiFetch(`${API_BASE}/learning-path/${sessionId}/step/${stepNo}`, {
    method: 'PUT',
    headers: authHeaders(),
  })
  return parseJson(resp)
}

export async function fetchEvaluationHistory(sessionId) {
  const resp = await apiFetch(`${API_BASE}/evaluate/history/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchTutorHistory(sessionId) {
  const resp = await apiFetch(`${API_BASE}/tutor/history/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchTutorCapabilities() {
  const resp = await apiFetch(`${API_BASE}/tutor/capabilities`, { headers: authHeaders() })
  return parseJson(resp)
}

// ── 资源生成 ──
export async function fetchResourceTypes() {
  const resp = await apiFetch(`${API_BASE}/generate/types`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchResources(sessionId) {
  const resp = await apiFetch(`${API_BASE}/generate/list/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchGenerationEvidence(sessionId) {
  const resp = await apiFetch(`${API_BASE}/generate/evidence/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function streamGenerate(sessionId, topic, types, onEvent) {
  const resp = await fetch(`${API_BASE}/generate/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, topic, types }),
  })
  await consumeSse(resp, onEvent)
}

// ── 学习路径 ──
export async function fetchPath(sessionId) {
  const resp = await apiFetch(`${API_BASE}/learning-path/${sessionId}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchPathDag(course) {
  const resp = await apiFetch(`${API_BASE}/learning-path/dag/${encodeURIComponent(course)}`, {
    headers: authHeaders(),
  })
  return parseJson(resp)
}

export async function generatePath(sessionId, goal) {
  const resp = await apiFetch(`${API_BASE}/learning-path/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, goal }),
    timeoutMs: 120000,
  })
  return parseJson(resp)
}

// ── 辅导 / 评估 / 知识库 ──
export async function streamTutor(sessionId, question, onToken, onEvent) {
  const resp = await fetch(`${STREAM_API_BASE}/tutor/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, question }),
  })
  await consumeSse(resp, (p) => {
    if (p.type === 'token') onToken(p.content)
    onEvent?.(p)
  })
}

export function resolveMediaUrl(path) {
  if (!path) return ''
  if (path.startsWith('http')) return path
  const base = STREAM_API_BASE || API_BASE
  const origin = base.replace(/\/api\/?$/, '')
  if (origin.startsWith('http')) {
    return `${origin}${path.startsWith('/') ? path : `/${path}`}`
  }
  return path.startsWith('/') ? path : `/${path}`
}

export async function streamTutorVideo(sessionId, question, onEvent) {
  const resp = await fetch(`${STREAM_API_BASE}/tutor/video/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, question }),
  })
  await consumeSse(resp, onEvent)
}

export async function generateTutorVideo(sessionId, question) {
  const resp = await apiFetch(`${API_BASE}/tutor/video/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, question }),
    timeoutMs: 300000,
  })
  return parseJson(resp)
}

export async function streamTutorVisual(sessionId, question, onEvent) {
  const resp = await fetch(`${STREAM_API_BASE}/tutor/visual/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, question }),
  })
  await consumeSse(resp, onEvent)
}

export async function runEvaluation(sessionId) {
  const resp = await apiFetch(`${API_BASE}/evaluate/comprehensive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId }),
    timeoutMs: 120000,
  })
  return parseJson(resp)
}

export async function fetchKnowledgeStatus() {
  const resp = await apiFetch(`${API_BASE}/knowledge/status`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchKnowledgeCourses() {
  const resp = await apiFetch(`${API_BASE}/knowledge/courses`, { headers: authHeaders() })
  return parseJson(resp)
}

// ── 我的课程（用户可新建/删除）──
export async function fetchMyCourses() {
  const resp = await apiFetch(`${API_BASE}/course/my-courses`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function createMyCourse(name) {
  const resp = await apiFetch(`${API_BASE}/course/my-courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ name }),
  })
  return parseJson(resp)
}

export async function deleteMyCourse(courseName) {
  const resp = await apiFetch(`${API_BASE}/course/my-courses/${encodeURIComponent(courseName)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJson(resp)
}

export async function uploadKnowledgeFile(file, course = '') {
  const form = new FormData()
  form.append('file', file)
  if (course) form.append('course', course)
  const resp = await apiFetch(`${API_BASE}/knowledge/upload`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  })
  return parseJson(resp)
}

export async function deleteKnowledgeFile(path) {
  const resp = await apiFetch(`${API_BASE}/knowledge/files?path=${encodeURIComponent(path)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJson(resp)
}

export async function trainKnowledge(course, forceRebuild = false) {
  const resp = await apiFetch(`${API_BASE}/knowledge/train`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ course: course || null, force_rebuild: forceRebuild }),
  })
  return parseJson(resp)
}

export async function searchKnowledge(query, topK = 3, course = null) {
  const resp = await apiFetch(`${API_BASE}/knowledge/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ query, top_k: topK, course }),
  })
  return parseJson(resp)
}

// ── 习题 / 课程进度 ──
export async function saveQuizAnswer(payload) {
  const resp = await apiFetch(`${API_BASE}/quiz/record`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  })
  return parseJson(resp)
}

export async function submitQuizBatch(sessionId, answers) {
  const resp = await apiFetch(`${API_BASE}/quiz/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, answers }),
  })
  return parseJson(resp)
}

export async function fetchQuizHistory(sessionId) {
  const q = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''
  const resp = await apiFetch(`${API_BASE}/quiz/history${q}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function fetchCourseProgress(sessionId) {
  const q = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''
  const resp = await apiFetch(`${API_BASE}/course/progress${q}`, { headers: authHeaders() })
  return parseJson(resp)
}

export async function updateCourseProgress(data) {
  const resp = await apiFetch(`${API_BASE}/course/progress`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  return parseJson(resp)
}
