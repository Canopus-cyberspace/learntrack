import { useId, useMemo } from 'react'

const KIND = {
  concept: { fill: '#e0f2fe', stroke: '#0284c7', text: '#0c4a6e' },
  process: { fill: '#fef3c7', stroke: '#d97706', text: '#92400e' },
  result: { fill: '#d1fae5', stroke: '#059669', text: '#065f46' },
  warning: { fill: '#ffe4e6', stroke: '#e11d48', text: '#9f1239' },
}

function computeLevels(nodes, edges) {
  const ids = nodes.map((n) => n.id)
  const indeg = Object.fromEntries(ids.map((id) => [id, 0]))
  edges.forEach((e) => {
    if (indeg[e.to] !== undefined) indeg[e.to] += 1
  })
  const level = {}
  const queue = ids.filter((id) => indeg[id] === 0)
  if (!queue.length && ids.length) queue.push(ids[0])
  queue.forEach((id) => {
    level[id] = 0
  })
  const out = {}
  edges.forEach((e) => {
    out[e.from] = out[e.from] || []
    out[e.from].push(e.to)
  })
  const seen = new Set(queue)
  while (queue.length) {
    const cur = queue.shift()
    ;(out[cur] || []).forEach((nxt) => {
      level[nxt] = Math.max(level[nxt] ?? 0, (level[cur] ?? 0) + 1)
      if (!seen.has(nxt)) {
        seen.add(nxt)
        queue.push(nxt)
      }
    })
  }
  ids.forEach((id) => {
    if (level[id] === undefined) level[id] = 0
  })
  return level
}

function wrapLabel(text, maxChars = 6) {
  const s = String(text)
  if (s.length <= maxChars) return [s]
  const mid = Math.ceil(s.length / 2)
  return [s.slice(0, mid), s.slice(mid)]
}

export default function ConceptGraphSvg({ nodes = [], edges = [], direction = 'TB' }) {
  const markerId = useId().replace(/:/g, '')

  const layout = useMemo(() => {
    if (!nodes.length) return null
    const levels = computeLevels(nodes, edges)
    const byLevel = {}
    nodes.forEach((n) => {
      const lv = levels[n.id] ?? 0
      byLevel[lv] = byLevel[lv] || []
      byLevel[lv].push(n)
    })
    const levelKeys = Object.keys(byLevel).map(Number).sort((a, b) => a - b)
    const maxCols = Math.max(...levelKeys.map((k) => byLevel[k].length), 1)
    const nodeW = 76
    const nodeH = 36
    const pad = 12
    const width = Math.max(260, maxCols * (nodeW + 16) + pad * 2)
    const height = Math.max(140, levelKeys.length * (nodeH + 28) + pad * 2)
    const pos = {}

    if (direction === 'TB') {
      levelKeys.forEach((lv, li) => {
        const row = byLevel[lv]
        const span = width / (row.length + 1)
        row.forEach((n, idx) => {
          pos[n.id] = { x: span * (idx + 1) - nodeW / 2, y: pad + li * (nodeH + 28), node: n }
        })
      })
    } else {
      levelKeys.forEach((lv) => {
        const col = byLevel[lv]
        const ySpan = height / (col.length + 1)
        col.forEach((n, idx) => {
          pos[n.id] = { x: pad + lv * (nodeW + 40), y: ySpan * (idx + 1) - nodeH / 2, node: n }
        })
      })
    }

    return { width, height, pos, nodeW, nodeH }
  }, [nodes, edges, direction])

  if (!layout) {
    return <div className="text-xs text-slate-400">暂无关系图</div>
  }

  const { width, height, pos, nodeW, nodeH } = layout

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="概念关系图">
      <defs>
        <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#64748b" />
        </marker>
      </defs>
      {edges.map((e, i) => {
        const a = pos[e.from]
        const b = pos[e.to]
        if (!a || !b) return null
        const x1 = a.x + nodeW / 2
        const y1 = a.y + nodeH
        const x2 = b.x + nodeW / 2
        const y2 = b.y
        const my = (y1 + y2) / 2
        const path =
          direction === 'TB'
            ? `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`
            : `M ${a.x + nodeW} ${a.y + nodeH / 2} C ${(a.x + nodeW + b.x) / 2} ${a.y + nodeH / 2}, ${(a.x + nodeW + b.x) / 2} ${b.y + nodeH / 2}, ${b.x} ${b.y + nodeH / 2}`
        return (
          <g key={`${e.from}-${e.to}-${i}`}>
            <path d={path} fill="none" stroke="#94a3b8" strokeWidth="1.8" markerEnd={`url(#${markerId})`} />
            {e.label && (
              <text
                x={(x1 + x2) / 2}
                y={direction === 'TB' ? my - 4 : (a.y + b.y) / 2 + nodeH / 2 - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[9px] font-medium"
              >
                {e.label}
              </text>
            )}
          </g>
        )
      })}
      {nodes.map((n) => {
        const p = pos[n.id]
        if (!p) return null
        const style = KIND[n.kind] || KIND.concept
        const lines = wrapLabel(n.label, 5)
        return (
          <g key={n.id}>
            <rect
              x={p.x}
              y={p.y}
              width={nodeW}
              height={nodeH}
              rx={10}
              fill={style.fill}
              stroke={style.stroke}
              strokeWidth="1.8"
            />
            {lines.map((line, li) => (
              <text
                key={li}
                x={p.x + nodeW / 2}
                y={p.y + (lines.length === 1 ? nodeH / 2 + 4 : 14 + li * 12)}
                textAnchor="middle"
                className="text-[9px] font-semibold"
                fill={style.text}
              >
                {line}
              </text>
            ))}
          </g>
        )
      })}
    </svg>
  )
}
