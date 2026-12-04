/** Mermaid 清洗 + 树布局工具 */

export function sanitizeMermaid(raw = '') {
  if (!raw) return ''
  let chart = String(raw).trim()
  chart = chart.replace(/^```(?:mermaid)?\s*/i, '').replace(/```\s*$/, '')
  chart = chart.replace(/\\n/g, '\n')
  chart = chart.replace(/\r/g, '')
  if (!/^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram)/i.test(chart)) {
    chart = `flowchart TD\n${chart}`
  }
  return chart
}

export function pickDiagramType(visual, question = '') {
  if (visual?.diagram_type) return visual.diagram_type
  if (visual?.tree?.nodes?.length) return 'tree'
  const q = `${visual?.title || ''} ${question}`
  if (/二叉树|前序|中序|后序|层序|遍历|树/.test(q)) return 'tree'
  return 'flowchart'
}

export function escLabel(text = '', max = 14) {
  return String(text).replace(/"/g, "'").replace(/[\[\]{}#]/g, ' ').trim().slice(0, max)
}

export function buildAlgoFlowMermaid(steps = []) {
  if (steps.length < 2) return ''
  const lines = [
    'flowchart TD',
    '    classDef start fill:#ecfdf5,stroke:#2d6a5f,stroke-width:2px',
    '    classDef step fill:#f0f9ff,stroke:#0284c7,stroke-width:1.5px',
    '    classDef endNode fill:#fef3c7,stroke:#d97706,stroke-width:2px',
  ]
  steps.forEach((s, i) => {
    const id = `S${i + 1}`
    lines.push(`    ${id}["${escLabel(s.title || `步骤${i + 1}`)}"]`)
    if (i === 0) lines.push(`    class ${id} start`)
    else if (i === steps.length - 1) lines.push(`    class ${id} endNode`)
    else lines.push(`    class ${id} step`)
    if (i > 0) lines.push(`    S${i} --> S${i + 1}`)
  })
  return lines.join('\n')
}

export function buildCompareFlowMermaid(left, right, bridge) {
  const lines = [
    'flowchart LR',
    '    subgraph naive["初学直觉"]',
    '      direction TB',
  ]
  ;(left?.nodes || []).slice(0, 4).forEach((n, i) => {
    lines.push(`      L${i}["${escLabel(n.label)}"]`)
    if (i > 0) lines.push(`      L${i - 1} --> L${i}`)
  })
  lines.push('    end')
  lines.push(`    naive -->|"${escLabel(bridge?.label || '重构', 8)}"| structured`)
  lines.push('    subgraph structured["结构化理解"]')
  lines.push('      direction TB')
  ;(right?.nodes || []).slice(0, 4).forEach((n, i) => {
    lines.push(`      R${i}["${escLabel(n.label)}"]`)
    if (i > 0) lines.push(`      R${i - 1} --> R${i}`)
  })
  lines.push('    end')
  return lines.join('\n')
}

export function buildTreeLevels(rootId, edges = []) {
  const left = {}
  const right = {}
  edges.forEach((e) => {
    if (e.side === 'left') left[e.from] = e.to
    else if (e.side === 'right') right[e.from] = e.to
  })
  if (!rootId) return []
  const levels = [[rootId]]
  for (let li = 0; li < levels.length; li += 1) {
    const next = []
    levels[li].forEach((id) => {
      if (left[id]) next.push(left[id])
      if (right[id]) next.push(right[id])
    })
    if (next.length) levels.push(next)
    if (li > 8) break
  }
  return levels
}

export function enrichVisualForDisplay(visual, question = '') {
  if (!visual) return null
  return visual
}
