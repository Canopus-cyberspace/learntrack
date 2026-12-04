/** 画像维度展示：压缩冗长 LLM 输出 */
export function formatProfileDimension(text, maxLen = 56) {
  if (!text || text === '待补充' || text === '待了解') return text || '待补充'
  const cleaned = text
    .replace(/\s+/g, ' ')
    .replace(/[；;]\s*/g, '；')
    .trim()
  if (cleaned.length <= maxLen) return cleaned
  const cut = cleaned.slice(0, maxLen)
  const lastPause = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('；'), cut.lastIndexOf('，'))
  if (lastPause > maxLen * 0.4) return `${cut.slice(0, lastPause + 1)}…`
  return `${cut}…`
}

export function profileDimensionLong(text) {
  if (!text) return false
  return text.replace(/\s+/g, ' ').trim().length > 56
}
