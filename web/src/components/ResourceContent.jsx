import { resolveMediaUrl } from '../services/api'
import MarkdownBody from './MarkdownBody'
import QuizCard, { isQuizContent } from './QuizCard'

function extractVideoMeta(content = '') {
  const marker = content.match(/<!--lt-video-->\s*([\s\S]*?)\s*<!--\/lt-video-->/)
  if (!marker) return null
  try {
    return JSON.parse(marker[1])
  } catch {
    return null
  }
}

export default function ResourceContent({ content, type, sessionId = '', topic = '' }) {
  if (type === 'quiz' && isQuizContent(content)) {
    return <QuizCard content={content} sessionId={sessionId} topic={topic} />
  }

  if (type === 'video') {
    const payload = extractVideoMeta(content)
    const videoUrl = payload?.video_url ? resolveMediaUrl(payload.video_url) : ''
    return (
      <div className="space-y-4">
        {videoUrl && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
            <video src={videoUrl} controls playsInline className="aspect-video w-full bg-black" />
          </div>
        )}
        <MarkdownBody content={content} />
      </div>
    )
  }

  return <MarkdownBody content={content} />
}
