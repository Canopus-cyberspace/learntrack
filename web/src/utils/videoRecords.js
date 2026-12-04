import { resolveMediaUrl } from '../services/api'

export function extractVideoMeta(answer = '') {
  const marker = answer.match(/<!--lt-video-->\s*([\s\S]*?)\s*<!--\/lt-video-->/)
  if (!marker) return null
  try {
    return JSON.parse(marker[1])
  } catch {
    return null
  }
}

export function extractVideoPath(answer = '') {
  const payload = extractVideoMeta(answer)
  if (payload?.video_url) return payload.video_url
  if (payload?.videoUrl) return payload.videoUrl

  const link = answer.match(/\]\((\/api\/media\/videos\/[^)]+)\)/)
  if (link) return link[1]

  const raw = answer.match(/(\/api\/media\/videos\/[^\s"'<>]+\.mp4)/)
  return raw ? raw[1] : ''
}

export function resolveVideoProvider(provider = '') {
  if (provider === 'minimax') return 'MiniMax 海螺'
  if (provider === 'seedance') return '豆包 Seedance'
  if (provider === 'wan') return '通义万相 Wan'
  if (provider === 'cache') return '本地缓存'
  return provider || '视频讲解'
}

export function listTutorVideos(history = [], { newestFirst = true } = {}) {
  const base = (history || [])
    .map((item, idx) => {
      const answer = item?.answer || ''
      const videoPath = extractVideoPath(answer)
      if (!videoPath) return null
      const meta = extractVideoMeta(answer)
      return {
        id: `${idx}-${videoPath}`,
        title: meta?.title || item?.question || '视频讲解',
        question: item?.question || '',
        provider: resolveVideoProvider(meta?.provider),
        providerRaw: meta?.provider || '',
        videoUrl: resolveMediaUrl(videoPath),
        summary: meta?.summary || '',
      }
    })
    .filter(Boolean)

  return newestFirst ? base.reverse() : base
}

