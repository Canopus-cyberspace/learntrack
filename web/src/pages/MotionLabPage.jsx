import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  CircleAlert,
  Crosshair,
  Download,
  Grip,
  Layers3,
  LoaderCircle,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Waypoints,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import { fetchMyCourses, fetchPathDag } from '../services/api'

const TONES = ['mint', 'sky', 'violet', 'amber', 'rose']

const TONE_CLASS = {
  mint: 'border-brand-300/35 bg-brand-300/10 text-brand-200',
  sky: 'border-sky-300/35 bg-sky-300/10 text-sky-200',
  violet: 'border-violet-300/35 bg-violet-300/10 text-violet-200',
  amber: 'border-amber-300/35 bg-amber-300/10 text-amber-200',
  rose: 'border-rose-300/35 bg-rose-300/10 text-rose-200',
}

const DIFFICULTY_META = {
  easy: { label: '基础', tone: 'mint' },
  medium: { label: '进阶', tone: 'violet' },
  hard: { label: '挑战', tone: 'rose' },
}

function getInitialCanvasView(level = 'courses') {
  if (typeof window !== 'undefined' && window.innerWidth < 640) {
    return level === 'courses' ? { x: 20, y: 46, scale: 0.62 } : { x: 18, y: 48, scale: 0.52 }
  }
  return level === 'courses' ? { x: 42, y: 52, scale: 0.82 } : { x: 34, y: 48, scale: 0.68 }
}

function normalizeCourses(items = []) {
  return items
    .map((course) => ({
      id: String(course?.id || course || '').trim(),
      builtin: Boolean(course?.builtin),
      createdAt: course?.created_at || '',
    }))
    .filter((course) => course.id)
}

function layoutCourseGraph(courses) {
  const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(Math.max(courses.length, 1)))))
  const nodes = courses.map((course, index) => ({
    id: `course:${course.id}`,
    courseId: course.id,
    title: course.id,
    label: course.builtin ? '内置课程' : '自建课程',
    kind: 'course',
    tone: TONES[index % TONES.length],
    x: 110 + (index % columns) * 280,
    y: 90 + Math.floor(index / columns) * 190,
  }))
  return {
    nodes,
    connections: [],
    width: Math.max(1280, columns * 280 + 260),
    height: Math.max(780, Math.ceil(nodes.length / columns) * 190 + 220),
  }
}

function layoutKnowledgeGraph(data) {
  const rawNodes = Array.isArray(data?.nodes) ? data.nodes : []
  const order = Array.isArray(data?.order) && data.order.length > 0 ? data.order : rawNodes
  const orderIds = order.map((node) => String(node.id))
  const nodeIds = new Set(rawNodes.map((node) => String(node.id)))
  const rawEdges = Array.isArray(data?.edges) ? data.edges : []
  const validEdges = rawEdges.filter((edge) => nodeIds.has(String(edge.from)) && nodeIds.has(String(edge.to)))
  const edges = validEdges

  const depth = Object.fromEntries(orderIds.map((id) => [id, 0]))
  orderIds.forEach((id) => {
    edges.filter((edge) => String(edge.from) === id).forEach((edge) => {
      const target = String(edge.to)
      depth[target] = Math.max(depth[target] || 0, (depth[id] || 0) + 1)
    })
  })

  const groups = {}
  rawNodes.forEach((node) => {
    const nodeDepth = depth[String(node.id)] || 0
    groups[nodeDepth] = [...(groups[nodeDepth] || []), node]
  })

  const nodes = rawNodes.map((node, index) => {
    const id = String(node.id)
    const nodeDepth = depth[id] || 0
    const row = groups[nodeDepth].findIndex((item) => String(item.id) === id)
    const difficulty = DIFFICULTY_META[node.difficulty] || DIFFICULTY_META.medium
    return {
      id,
      title: node.title || `知识点 ${index + 1}`,
      label: `${difficulty.label}知识点`,
      difficulty: node.difficulty || 'medium',
      sequence: orderIds.indexOf(id) + 1,
      kind: 'topic',
      tone: difficulty.tone,
      x: 90 + nodeDepth * 270,
      y: 70 + row * 150,
    }
  })

  const maxDepth = Math.max(0, ...Object.values(depth))
  const maxRows = Math.max(1, ...Object.values(groups).map((group) => group.length))
  return {
    nodes,
    connections: edges.map((edge) => [String(edge.from), String(edge.to)]),
    width: Math.max(1280, (maxDepth + 1) * 270 + 260),
    height: Math.max(780, maxRows * 150 + 180),
  }
}

function KnowledgeTopologyCanvas({ courses, coursesLoading, coursesError }) {
  const viewportRef = useRef(null)
  const interactionRef = useRef(null)
  const suppressClickRef = useRef(false)
  const [activeCourse, setActiveCourse] = useState('')
  const [dagData, setDagData] = useState(null)
  const [graph, setGraph] = useState(() => layoutCourseGraph([]))
  const [view, setView] = useState(() => getInitialCanvasView('courses'))
  const [selected, setSelected] = useState('')
  const [dragging, setDragging] = useState(false)
  const [panelOpen, setPanelOpen] = useState(true)
  const [query, setQuery] = useState('')
  const [topologyLoading, setTopologyLoading] = useState(false)
  const [topologyError, setTopologyError] = useState('')

  const level = activeCourse ? 'topics' : 'courses'
  const { nodes, connections } = graph
  const selectedNode = nodes.find((node) => node.id === selected) || nodes[0] || null
  const nodeMap = useMemo(() => Object.fromEntries(nodes.map((node) => [node.id, node])), [nodes])
  const filteredNodes = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return nodes
    return nodes.filter((node) => `${node.title} ${node.label}`.toLowerCase().includes(normalized))
  }, [nodes, query])
  const relatedNodes = useMemo(() => {
    if (!selectedNode) return []
    return connections
      .filter(([from, to]) => from === selectedNode.id || to === selectedNode.id)
      .map(([from, to]) => nodeMap[from === selectedNode.id ? to : from])
      .filter(Boolean)
  }, [connections, nodeMap, selectedNode])

  useEffect(() => {
    if (activeCourse) return
    const nextGraph = layoutCourseGraph(courses)
    setGraph(nextGraph)
    setSelected(nextGraph.nodes[0]?.id || '')
  }, [activeCourse, courses])

  useEffect(() => {
    if (!activeCourse) return undefined
    let ignored = false
    setTopologyLoading(true)
    setTopologyError('')
    setDagData(null)
    setGraph(layoutKnowledgeGraph(null))
    setSelected('')
    setQuery('')
    setView(getInitialCanvasView('topics'))

    fetchPathDag(activeCourse)
      .then((data) => {
        if (ignored) return
        const nextGraph = layoutKnowledgeGraph(data)
        setDagData(data)
        setGraph(nextGraph)
        setSelected(nextGraph.nodes[0]?.id || '')
      })
      .catch((error) => {
        if (ignored) return
        setTopologyError(error.message || '知识点拓扑加载失败')
      })
      .finally(() => {
        if (!ignored) setTopologyLoading(false)
      })

    return () => {
      ignored = true
    }
  }, [activeCourse])

  const showCourses = () => {
    setActiveCourse('')
    setDagData(null)
    setTopologyError('')
    setQuery('')
    setView(getInitialCanvasView('courses'))
  }

  const enterCourse = (courseId) => {
    if (!courseId) return
    setActiveCourse(courseId)
  }

  const beginPan = (event) => {
    if (event.button !== 0 || event.target.closest('[data-canvas-node]')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    interactionRef.current = {
      type: 'pan',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: view.x,
      originY: view.y,
    }
    setDragging(true)
  }

  const beginNodeDrag = (event, node) => {
    if (event.button !== 0) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    suppressClickRef.current = false
    interactionRef.current = {
      type: 'node',
      pointerId: event.pointerId,
      nodeId: node.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: node.x,
      originY: node.y,
      scale: view.scale,
    }
    setSelected(node.id)
    setDragging(true)
  }

  const movePointer = (event) => {
    const interaction = interactionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return
    const dx = event.clientX - interaction.startX
    const dy = event.clientY - interaction.startY
    if (interaction.type === 'pan') {
      setView((current) => ({ ...current, x: interaction.originX + dx, y: interaction.originY + dy }))
      return
    }
    if (Math.abs(dx) + Math.abs(dy) > 5) suppressClickRef.current = true
    setGraph((current) => ({
      ...current,
      nodes: current.nodes.map((node) => (
        node.id === interaction.nodeId
          ? { ...node, x: interaction.originX + dx / interaction.scale, y: interaction.originY + dy / interaction.scale }
          : node
      )),
    }))
  }

  const endPointer = (event) => {
    if (interactionRef.current?.pointerId !== event.pointerId) return
    interactionRef.current = null
    setDragging(false)
  }

  const activateNode = (node) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    setSelected(node.id)
    if (node.kind === 'course') enterCourse(node.courseId)
  }

  const focusNode = (node) => {
    const viewport = viewportRef.current
    if (!node || !viewport) return
    const rect = viewport.getBoundingClientRect()
    setView((current) => ({
      ...current,
      x: rect.width / 2 - (node.x + 94) * current.scale,
      y: rect.height / 2 - (node.y + 52) * current.scale,
    }))
    setSelected(node.id)
  }

  const zoomAtCenter = (factor) => {
    setView((current) => ({ ...current, scale: Math.min(1.55, Math.max(0.42, current.scale * factor)) }))
  }

  const handleWheel = (event) => {
    event.preventDefault()
    const viewport = viewportRef.current
    if (!viewport) return
    const rect = viewport.getBoundingClientRect()
    const pointerX = event.clientX - rect.left
    const pointerY = event.clientY - rect.top
    const nextScale = Math.min(1.55, Math.max(0.42, view.scale * (event.deltaY < 0 ? 1.08 : 0.92)))
    const ratio = nextScale / view.scale
    setView({
      scale: nextScale,
      x: pointerX - (pointerX - view.x) * ratio,
      y: pointerY - (pointerY - view.y) * ratio,
    })
  }

  const reset = () => {
    const nextGraph = activeCourse ? layoutKnowledgeGraph(dagData) : layoutCourseGraph(courses)
    setGraph(nextGraph)
    setSelected(nextGraph.nodes[0]?.id || '')
    setView(getInitialCanvasView(level))
  }

  const exportTopology = () => {
    const payload = {
      level,
      course: activeCourse || null,
      nodes: nodes.map(({ id, title, label, kind, difficulty }) => ({ id, title, label, kind, difficulty })),
      edges: connections.map(([from, to]) => ({ from, to })),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = activeCourse ? `${activeCourse}-知识拓扑.json` : '课程知识拓扑.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const emptyMessage = coursesError || topologyError || (activeCourse ? '该课程暂未配置知识点拓扑' : '暂无课程')
  const isLoading = coursesLoading || topologyLoading

  return (
    <div className="motion-canvas-shell" data-testid="motion-canvas">
      <div className="motion-canvas-toolbar">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="motion-tool-button"
            onClick={() => setPanelOpen((value) => !value)}
            aria-label={panelOpen ? '收起节点面板' : '打开节点面板'}
          >
            {panelOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>
          {activeCourse && (
            <button type="button" className="motion-tool-button" onClick={showCourses} aria-label="返回全部课程" data-testid="back-to-courses">
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-300/10 text-brand-200">
            {activeCourse ? <Network className="h-4 w-4" /> : <Layers3 className="h-4 w-4" />}
          </span>
          <div>
            <div className="text-xs font-bold text-slate-800" data-testid="topology-level">
              {activeCourse ? `${activeCourse} · 知识点` : '全部课程'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <span className="mr-1 hidden font-mono text-[9px] text-slate-500 sm:inline">
            <span data-testid="node-count">{nodes.length}</span> 个节点 · <span data-testid="edge-count">{connections.length}</span> 条连接
          </span>
          <button type="button" className="motion-tool-button" onClick={exportTopology} aria-label="导出知识拓扑" data-testid="export-graph">
            <Download className="h-4 w-4" />
          </button>
          <button type="button" className="motion-tool-button" onClick={() => zoomAtCenter(0.88)} aria-label="缩小画布">
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-12 text-center font-mono text-[10px] text-slate-500" data-testid="canvas-zoom">
            {Math.round(view.scale * 100)}%
          </span>
          <button type="button" className="motion-tool-button" onClick={() => zoomAtCenter(1.12)} aria-label="放大画布">
            <ZoomIn className="h-4 w-4" />
          </button>
          <button type="button" className="motion-tool-button ml-1" onClick={reset} aria-label="重置画布">
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className={`motion-canvas-body ${panelOpen ? '' : 'is-panel-closed'}`}>
        <aside className="motion-graph-sidebar" data-testid="graph-sidebar">
          <div className="border-b border-brand-200/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="motion-graph-search"
                placeholder={activeCourse ? '搜索知识点…' : '搜索课程…'}
                aria-label={activeCourse ? '搜索知识点' : '搜索课程'}
                data-testid="graph-search"
              />
            </div>
          </div>

          <div className="motion-node-library">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[9px] font-bold tracking-[0.16em] text-slate-500">{activeCourse ? '知识点' : '课程'}</span>
              <span className="font-mono text-[9px] text-slate-400">{filteredNodes.length}/{nodes.length}</span>
            </div>
            <div className="space-y-1">
              {filteredNodes.map((node) => {
                const Icon = node.kind === 'course' ? BookOpen : Waypoints
                return (
                  <button
                    key={node.id}
                    type="button"
                    className={`motion-node-list-item ${selectedNode?.id === node.id ? 'is-active' : ''}`}
                    onClick={() => node.kind === 'course' ? enterCourse(node.courseId) : focusNode(node)}
                    data-testid={`node-list-${node.id}`}
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-xl border ${TONE_CLASS[node.tone]}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-xs font-bold text-slate-800">{node.title}</span>
                      <span className="mt-0.5 block truncate text-[9px] text-slate-500">{node.label}</span>
                    </span>
                    {node.kind === 'course' && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                  </button>
                )
              })}
            </div>
          </div>

          {selectedNode && (
            <div className="motion-node-inspector">
              <div className="mb-3 text-[9px] font-bold tracking-[0.16em] text-slate-500">
                {selectedNode.kind === 'course' ? '课程信息' : '知识点信息'}
              </div>
              <div className="rounded-xl border border-brand-200/60 bg-white/55 p-3">
                <div className="text-xs font-bold text-slate-800">{selectedNode.title}</div>
                <div className="mt-1 text-[10px] text-slate-500">{selectedNode.label}</div>
              </div>
              {selectedNode.kind === 'course' ? (
                <button
                  type="button"
                  className="motion-inspector-button is-primary mt-3 w-full"
                  onClick={() => enterCourse(selectedNode.courseId)}
                  data-testid="enter-course"
                >
                  <Network className="h-3.5 w-3.5" /> 查看知识点拓扑
                </button>
              ) : (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>拓扑顺序</span>
                    <span className="font-mono text-slate-700">{selectedNode.sequence || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>关联知识点</span>
                    <span className="font-mono text-slate-700">{relatedNodes.length}</span>
                  </div>
                  {relatedNodes.length > 0 && (
                    <div className="border-t border-brand-200/60 pt-2">
                      {relatedNodes.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[10px] text-slate-500 transition hover:bg-brand-100/45 hover:text-slate-700"
                          onClick={() => focusNode(node)}
                        >
                          <Waypoints className="h-3 w-3 text-brand-300" />
                          <span className="truncate">{node.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>

        <div
          ref={viewportRef}
          className={`motion-canvas-viewport ${dragging ? 'is-dragging' : ''}`}
          onPointerDown={beginPan}
          onPointerMove={movePointer}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onWheel={handleWheel}
          data-view-x={Math.round(view.x)}
          data-view-y={Math.round(view.y)}
          data-view-scale={view.scale.toFixed(2)}
          data-dragging={dragging ? 'true' : 'false'}
          data-testid="canvas-viewport"
          style={{ '--canvas-x': `${view.x}px`, '--canvas-y': `${view.y}px` }}
        >
          {isLoading && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#f5f2e7]/80 backdrop-blur-sm">
              <div className="text-center text-slate-500">
                <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-brand-300" />
                <div className="mt-3 text-xs">正在加载知识拓扑…</div>
              </div>
            </div>
          )}
          {!isLoading && nodes.length === 0 && (
            <div className="absolute inset-0 z-30 flex items-center justify-center p-8">
              <div className="max-w-sm text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-200/70 bg-white/60 text-slate-500">
                  <CircleAlert className="h-5 w-5" />
                </span>
                <div className="mt-4 text-sm font-bold text-slate-700">{emptyMessage}</div>
                {activeCourse && (
                  <button type="button" className="motion-inspector-button is-primary mx-auto mt-4" onClick={showCourses}>
                    <ArrowLeft className="h-3.5 w-3.5" /> 返回全部课程
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            className="motion-canvas-stage"
            style={{
              width: graph.width,
              height: graph.height,
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
            }}
          >
            <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="topology-line" x1="0" x2="1">
                  <stop offset="0" stopColor="#8ed4b8" stopOpacity="0.18" />
                  <stop offset="0.5" stopColor="#8ed4b8" stopOpacity="0.72" />
                  <stop offset="1" stopColor="#7dd3fc" stopOpacity="0.18" />
                </linearGradient>
              </defs>
              {connections.map(([fromId, toId], connectionIndex) => {
                const from = nodeMap[fromId]
                const to = nodeMap[toId]
                if (!from || !to) return null
                const x1 = from.x + 188
                const y1 = from.y + 52
                const x2 = to.x
                const y2 = to.y + 52
                const curve = Math.max(70, Math.abs(x2 - x1) * 0.42)
                return (
                  <path
                    key={`${fromId}-${toId}-${connectionIndex}`}
                    d={`M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke="url(#topology-line)"
                    strokeWidth="2"
                    strokeDasharray="7 9"
                    className="motion-connector"
                  />
                )
              })}
            </svg>

            {nodes.map((node, index) => {
              const Icon = node.kind === 'course' ? BookOpen : Waypoints
              return (
                <button
                  key={node.id}
                  type="button"
                  data-canvas-node
                  data-testid={`canvas-node-${node.id}`}
                  className={`motion-canvas-node ${selected === node.id ? 'is-selected' : ''}`}
                  style={{ left: node.x, top: node.y, '--node-delay': `${index * 120}ms`, animation: 'none' }}
                  onPointerDown={(event) => beginNodeDrag(event, node)}
                  onClick={() => activateNode(node)}
                  aria-label={node.kind === 'course' ? `${node.title}课程，查看知识点拓扑` : node.title}
                >
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${TONE_CLASS[node.tone]}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-extrabold text-slate-800">{node.title}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-slate-500">{node.label}</span>
                  </span>
                  {node.kind === 'course' ? <ChevronRight className="h-4 w-4 shrink-0 text-brand-600/70" /> : <Grip className="h-4 w-4 shrink-0 text-slate-400" />}
                </button>
              )
            })}
          </div>

          <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2 rounded-full border border-brand-200/70 bg-[#fbf8ed]/80 px-3 py-1.5 text-[9px] font-semibold text-slate-500 shadow-soft backdrop-blur">
            <Crosshair className="h-3 w-3 text-brand-300" />
            X {Math.round(view.x)} · Y {Math.round(view.y)} · {Math.round(view.scale * 100)}%
          </div>
        </div>
      </div>
    </div>
  )
}

export default function MotionLabPage() {
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignored = false
    fetchMyCourses()
      .then((data) => {
        if (!ignored) setCourses(normalizeCourses(data.courses || []))
      })
      .catch((requestError) => {
        if (!ignored) setError(requestError.message || '课程加载失败')
      })
      .finally(() => {
        if (!ignored) setLoading(false)
      })
    return () => {
      ignored = true
    }
  }, [])

  return (
    <div className="page-enter mx-auto max-w-7xl">
      <PageHeader
        icon={Waypoints}
        title="知识拓扑"
        subtitle="按课程查看知识结构与知识点依赖关系"
        badge={!loading && !error ? `${courses.length} 门课程` : undefined}
      />
      <KnowledgeTopologyCanvas courses={courses} coursesLoading={loading} coursesError={error} />
    </div>
  )
}
