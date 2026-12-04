/** 课程知识 DAG 拓扑预览（简化节点流） */
export default function CourseDagPanel({ nodes = [], order = [], activeTopics = [] }) {
  if (!nodes.length) {
    return (
      <p className="text-xs text-slate-400">暂无 DAG 数据，可在知识库中补充课程章节。</p>
    )
  }

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
  const sorted = order.length
    ? order.map((id) => byId[id]).filter(Boolean)
    : nodes

  const activeSet = new Set(
    activeTopics.map((t) => String(t).toLowerCase()),
  )

  const isActive = (title) => {
    const lower = String(title).toLowerCase()
    for (const t of activeSet) {
      if (lower.includes(t) || t.includes(lower)) return true
    }
    return false
  }

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex min-w-max items-center gap-1">
        {sorted.map((node, i) => {
          const active = isActive(node.title)
          const diff = node.difficulty || 'medium'
          const diffColor =
            diff === 'easy' ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : diff === 'hard' ? 'border-rose-200 bg-rose-50 text-rose-800'
            : 'border-sky-200 bg-sky-50 text-sky-800'
          return (
            <div key={node.id} className="flex items-center gap-1">
              <div
                className={`rounded-xl border px-2.5 py-2 text-center transition ${
                  active ? 'ring-2 ring-brand-400 ring-offset-1 ' + diffColor : diffColor
                }`}
                title={node.title}
              >
                <div className="max-w-[5.5rem] truncate text-[10px] font-semibold">{node.title}</div>
              </div>
              {i < sorted.length - 1 && (
                <span className="text-slate-300">→</span>
              )}
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-[10px] text-slate-400">
        按知识依赖排序 · 高亮为当前路径相关节点
      </p>
    </div>
  )
}
