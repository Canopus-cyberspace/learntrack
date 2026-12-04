const DIM_LABELS = {
  knowledge_base: '知识基础',
  cognitive_style: '认知风格',
  error_patterns: '易错点',
  learning_goal: '学习目标',
  learning_progress: '学习进度',
  interest_direction: '兴趣方向',
}

export function dimFilled(value) {
  return Boolean(value && value !== '待补充' && value !== '待了解')
}

/** 将文本维度映射为雷达图分数（无数值画像时的启发式） */
export function dimensionToScore(value) {
  if (!dimFilled(value)) return 32
  const len = value.replace(/\s+/g, '').length
  if (len > 60) return 85
  if (len > 30) return 68
  return 52
}

export function buildRadarData(dimensions = {}) {
  return Object.entries(DIM_LABELS).map(([key, label]) => ({
    subject: label,
    score: dimensionToScore(dimensions[key]),
    fullMark: 100,
  }))
}

/** 从画像提取关键词（简易词云） */
export function extractKeywords(profile) {
  const dims = profile?.dimensions || {}
  const mastery = profile?.full_profile?.mastery || {}
  const weak = profile?.full_profile?.weak_points || []
  const pool = [
    dims.interest_direction,
    dims.learning_goal,
    dims.knowledge_base,
    dims.cognitive_style,
    ...Object.keys(mastery),
    ...weak,
  ]
    .filter(Boolean)
    .join('、，,；; ')

  const stop = new Set(['学生', '目前', '正在', '学习', '希望', '想要', '已经', '对于', '关于', '通过', '进行'])
  const counts = {}
  for (const part of pool.split(/[、，,；;。\s]+/)) {
    const w = part.trim().replace(/[的了吗呢吧]/g, '')
    if (w.length < 2 || w.length > 12 || stop.has(w)) continue
    counts[w] = (counts[w] || 0) + 1
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([text, weight], i) => ({
      text,
      weight,
      size: i < 2 ? 'xl' : i < 5 ? 'lg' : i < 8 ? 'md' : 'sm',
    }))
}

export function buildStrengths(profile) {
  const dims = profile?.dimensions || {}
  const mastery = profile?.full_profile?.mastery || {}
  const items = []

  if (dimFilled(dims.cognitive_style)) {
    items.push(formatShort(dims.cognitive_style, 36))
  }
  if (dimFilled(dims.learning_goal)) {
    items.push(formatShort(dims.learning_goal, 36))
  }
  Object.entries(mastery)
    .filter(([, s]) => s >= 0.7)
    .slice(0, 3)
    .forEach(([topic]) => items.push(`掌握较好：${topic}`))

  if (items.length === 0 && dimFilled(dims.knowledge_base)) {
    items.push(formatShort(dims.knowledge_base, 40))
  }
  if (items.length === 0) {
    items.push('继续对话即可生成优势分析')
  }
  return items.slice(0, 5)
}

export function buildWeaknesses(profile) {
  const dims = profile?.dimensions || {}
  const weak = profile?.full_profile?.weak_points || []
  const mastery = profile?.full_profile?.mastery || {}
  const items = [...weak.slice(0, 4)]

  if (dimFilled(dims.error_patterns)) {
    items.push(formatShort(dims.error_patterns, 36))
  }
  Object.entries(mastery)
    .filter(([, s]) => s < 0.55)
    .slice(0, 3)
    .forEach(([topic]) => items.push(`需加强：${topic}`))

  if (items.length === 0) {
    items.push('暂无明确薄弱项，多做习题可自动标记')
  }
  return items.slice(0, 5)
}

export function buildSuggestion(profile, courseId) {
  const goal = profile?.dimensions?.learning_goal
  const weak = profile?.full_profile?.weak_points?.[0]
  const course = courseId ? `《${courseId}》` : '当前课程'
  if (weak && dimFilled(goal)) {
    return `建议在 ${course} 中围绕「${formatShort(goal, 20)}」制定计划，优先巩固「${weak}」相关练习与辅导。`
  }
  if (dimFilled(goal)) {
    return `建议围绕「${formatShort(goal, 24)}」在 ${course} 内分阶段学习，并通过对话持续更新画像。`
  }
  return `在 ${course} 对话中说明你的基础、目标与困惑，系统将自动生成更精准的图形化画像。`
}

function formatShort(text, max) {
  const t = (text || '').replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max)}…`
}

export { DIM_LABELS }
