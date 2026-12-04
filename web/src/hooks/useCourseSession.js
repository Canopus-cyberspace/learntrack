import { useEffect, useState } from 'react'
import { getStoredSessionId, resolveCourseSession, setStoredSessionId } from '../services/api'
import { useCourseContext } from './useCourseContext'

/** 当前课程下的会话 ID（仅恢复已有，不自动新建） */
export function useCourseSession() {
  const { courseId } = useCourseContext()
  const [sessionId, setSessionId] = useState(() => getStoredSessionId(courseId))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!localStorage.getItem('token')) return
    let active = true
    setError('')
    resolveCourseSession(courseId, { createIfEmpty: false })
      .then((sid) => {
        if (!active) return
        if (sid) {
          setSessionId(sid)
          setStoredSessionId(courseId, sid)
        } else {
          setSessionId('')
        }
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || '课程会话加载失败')
      })
    return () => {
      active = false
    }
  }, [courseId])

  return { courseId, sessionId, inCourse: Boolean(courseId), error }
}
