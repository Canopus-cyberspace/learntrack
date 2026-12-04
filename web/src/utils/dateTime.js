/** 后端 naive ISO 时间为 UTC，补 Z 后按本地时区展示 */
export function parseApiDate(iso) {
  if (!iso) return null
  const raw = String(iso).trim()
  if (!raw) return null
  const hasZone = /[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)
  const normalized = hasZone ? raw : `${raw}Z`
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatSessionTime(iso) {
  const d = parseApiDate(iso)
  if (!d) return ''
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}
