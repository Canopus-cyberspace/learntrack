import { buildAlgoFlowMermaid, escLabel, sanitizeMermaid } from './diagramLayout'

const MARKER_START = '<!--lt-visual-->'
const MARKER_END = '<!--/lt-visual-->'

export function parseVisualPayload(text = '') {
  if (!text) return null
  const start = text.indexOf(MARKER_START)
  const end = text.indexOf(MARKER_END)
  if (start === -1 || end === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start + MARKER_START.length, end).trim())
  } catch {
    return null
  }
}

export function isVisualAnswer(text = '') {
  return Boolean(parseVisualPayload(text))
}

export function resolveVisualFromRecord(current) {
  if (!current) return null
  return current.visual || parseVisualPayload(current.answer || '')
}

export function buildMermaidFromVisual(visual) {
  if (visual?.mermaid_flow?.trim()) return sanitizeMermaid(visual.mermaid_flow)
  if (visual?.mermaid?.trim()) return sanitizeMermaid(visual.mermaid)

  const steps = visual?.steps || []
  if (steps.length >= 2) return buildAlgoFlowMermaid(steps)

  const right = visual?.right
  if (right?.nodes?.length) {
    const lines = ['flowchart TD']
    right.nodes.forEach((n) => {
      lines.push(`    ${n.id}["${escLabel(n.label)}"]`)
    })
    ;(right.edges || []).forEach((e) => {
      const lbl = e.label ? `|${escLabel(e.label, 8)}|` : ''
      lines.push(`    ${e.from} -->${lbl} ${e.to}`)
    })
    return lines.join('\n')
  }

  return ''
}

export function buildVisualRecord(question, visual, provider = '图形化') {
  const enriched = {
    ...visual,
    mermaid: buildMermaidFromVisual(visual),
    mermaid_flow: visual.mermaid_flow || buildMermaidFromVisual(visual),
  }
  const title = enriched?.title || question
  const body = JSON.stringify(enriched, null, 0)
  return {
    question,
    answer: `## 图形化讲解 · ${title}\n\n${MARKER_START}\n${body}\n${MARKER_END}\n`,
    visual: enriched,
    isVisual: true,
    provider,
    title,
  }
}

export function resolvePanelKind({ current, streamText, loading, mode }) {
  const visual = resolveVisualFromRecord(current)
  const isVideo = Boolean(current?.isVideo || current?.videoUrl)

  if (loading && mode === 'visual' && !visual) return 'visual'
  if (loading && mode === 'video' && !isVideo) return 'video'
  if (visual && !streamText) return 'visual'
  if (isVideo) return 'video'
  if (streamText || (current?.answer && !isVisualAnswer(current.answer))) return 'text'
  if (mode === 'visual') return 'visual'
  if (mode === 'video') return 'video'
  return 'text'
}
