const WIDGET_RE = /```learntrack-widget\s*([\s\S]*?)```/gi

export function parseWidgetJson(raw) {
  try {
    return JSON.parse(raw.trim())
  } catch {
    return null
  }
}

/** 将助手回复拆成 markdown 段与 widget 段 */
export function parseRichContent(content) {
  if (!content) return []

  const segments = []
  let lastIndex = 0
  let match

  while ((match = WIDGET_RE.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const md = content.slice(lastIndex, match.index).trim()
      if (md) segments.push({ type: 'markdown', content: md })
    }
    const widget = parseWidgetJson(match[1])
    if (widget?.type) {
      segments.push({ type: 'widget', widget })
    } else {
      segments.push({ type: 'markdown', content: match[0] })
    }
    lastIndex = match.index + match[0].length
  }

  const tail = content.slice(lastIndex).trim()
  if (tail) {
    // 流式输出中未闭合的 widget 块先当 markdown 隐藏，避免闪烁
    const openIdx = tail.lastIndexOf('```learntrack-widget')
    if (openIdx >= 0 && !tail.slice(openIdx).includes('```', 20)) {
      const before = tail.slice(0, openIdx).trim()
      if (before) segments.push({ type: 'markdown', content: before })
    } else {
      segments.push({ type: 'markdown', content: tail })
    }
  }

  if (segments.length === 0) {
    segments.push({ type: 'markdown', content })
  }
  return segments
}
