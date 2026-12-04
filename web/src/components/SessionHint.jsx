import { MessageSquare } from 'lucide-react'
import { brand } from '../brand'
import EmptyState from './ui/EmptyState'

export default function SessionHint({
  message = `请先从「我的课程」进入并开始对话，${brand.nameCn} 将自动建立画像。`,
  title = '尚未开始学习会话',
  actionLabel = '前往我的课程',
  actionTo = '/app/courses',
}) {
  return (
    <EmptyState
      icon={MessageSquare}
      title={title}
      description={message}
      actionLabel={actionLabel}
      actionTo={actionTo}
    />
  )
}

/** 课程工作台内使用的会话提示 */
export function CourseSessionHint({ courseId }) {
  const chat = courseId ? `/app/c/${encodeURIComponent(courseId)}/chat` : '/app/courses'
  return (
    <SessionHint
      message={`请先在《${courseId || '当前课程'}》中开始对话，系统会绑定本会话。`}
      actionLabel="去课程对话"
      actionTo={chat}
    />
  )
}