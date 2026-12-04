import { useOutletContext, useParams } from 'react-router-dom'

export function useCourseContext() {
  const outlet = useOutletContext() || {}
  const params = useParams()
  const courseId = outlet.courseId || (params.courseId ? decodeURIComponent(params.courseId) : '')
  return { courseId }
}
