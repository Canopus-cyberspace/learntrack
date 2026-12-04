import { useMemo } from 'react'
import { buildTreeLevels } from '../../utils/diagramLayout'

const NODE_R = 22

function TreeEdge({ x1, y1, x2, y2, markerId }) {
  const midY = (y1 + y2) / 2
  return (
    <path
      d={`M ${x1} ${y1 + NODE_R} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2 - NODE_R}`}
      fill="none"
      stroke="#94a3b8"
      strokeWidth="2"
      markerEnd={`url(#${markerId})`}
    />
  )
}

export default function BinaryTreeSvg({ tree, className = '' }) {
  const markerId = useMemo(() => `tree-arrow-${Math.random().toString(36).slice(2, 9)}`, [])

  const layout = useMemo(() => {
    if (!tree?.nodes?.length) return null
    const byId = Object.fromEntries(tree.nodes.map((n) => [n.id, n]))
    const rootId = tree.root || tree.nodes[0]?.id
    const levels = buildTreeLevels(rootId, tree.edges || [])
    if (!levels.length) return null

    const left = {}
    const right = {}
    ;(tree.edges || []).forEach((e) => {
      if (e.side === 'left') left[e.from] = e.to
      else if (e.side === 'right') right[e.from] = e.to
    })

    const maxCols = Math.max(...levels.map((l) => l.length), 1)
    const width = Math.max(320, maxCols * 88)
    const rowH = 72
    const height = levels.length * rowH + 40
    const pos = {}

    levels.forEach((row, li) => {
      const span = width / (row.length + 1)
      row.forEach((id, idx) => {
        pos[id] = { x: span * (idx + 1), y: 28 + li * rowH, node: byId[id] }
      })
    })

    const edgeList = []
    Object.keys(pos).forEach((id) => {
      if (left[id] && pos[left[id]]) edgeList.push({ from: id, to: left[id], kind: 'left' })
      if (right[id] && pos[right[id]]) edgeList.push({ from: id, to: right[id], kind: 'right' })
    })

    const orderMap = {}
    if (Array.isArray(tree.visit_order)) {
      tree.visit_order.forEach((id, i) => {
        orderMap[id] = i + 1
      })
    } else {
      tree.nodes.forEach((n) => {
        if (n.order != null) orderMap[n.id] = n.order
      })
    }

    return { width, height, pos, edgeList, orderMap, rootId }
  }, [tree])

  if (!layout) {
    return <div className="text-xs text-slate-400">暂无树结构</div>
  }

  const { width, height, pos, edgeList, orderMap } = layout
  const caption = tree.caption || tree.traversal_label

  return (
    <div className={`rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4 ${className}`}>
      {caption && (
        <p className="mb-3 text-center text-xs font-semibold text-brand-700">{caption}</p>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto w-full max-w-lg" role="img" aria-label="二叉树结构图">
        <defs>
          <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
          </marker>
          <filter id="node-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodOpacity="0.12" />
          </filter>
        </defs>
        {edgeList.map((e) => {
          const a = pos[e.from]
          const b = pos[e.to]
          if (!a || !b) return null
          return (
            <TreeEdge
              key={`${e.from}-${e.to}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              markerId={markerId}
            />
          )
        })}
        {Object.entries(pos).map(([id, p]) => {
          const visit = orderMap[id]
          const active = visit != null
          return (
            <g key={id} filter="url(#node-shadow)">
              <circle
                cx={p.x}
                cy={p.y}
                r={NODE_R}
                fill={active ? '#ecfdf5' : '#fff'}
                stroke={active ? '#2d6a5f' : '#cbd5e1'}
                strokeWidth={active ? 2.5 : 1.5}
              />
              <text
                x={p.x}
                y={p.y + 4}
                textAnchor="middle"
                className="fill-slate-800 text-[11px] font-bold"
              >
                {p.node?.label ?? id}
              </text>
              {active && (
                <g>
                  <circle cx={p.x + NODE_R - 4} cy={p.y - NODE_R + 4} r="9" fill="#2d6a5f" />
                  <text
                    x={p.x + NODE_R - 4}
                    y={p.y - NODE_R + 7}
                    textAnchor="middle"
                    className="fill-white text-[8px] font-bold"
                  >
                    {visit}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>
      {Object.keys(orderMap).length > 0 && (
        <p className="mt-2 text-center text-[10px] text-slate-500">
          数字角标为访问顺序
        </p>
      )}
    </div>
  )
}
