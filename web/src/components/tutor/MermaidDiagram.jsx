import { useEffect, useId, useRef, useState } from 'react'
import mermaid from 'mermaid'
import { sanitizeMermaid } from '../../utils/diagramLayout'

let mermaidReady = false

function ensureMermaid() {
  if (mermaidReady) return
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    themeVariables: {
      fontSize: '13px',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      primaryColor: '#ecfdf5',
      primaryTextColor: '#134e4a',
      primaryBorderColor: '#2d6a5f',
      lineColor: '#64748b',
      secondaryColor: '#f0f9ff',
      secondaryTextColor: '#0c4a6e',
      secondaryBorderColor: '#0284c7',
      tertiaryColor: '#fff7ed',
      tertiaryTextColor: '#92400e',
      tertiaryBorderColor: '#d97706',
      clusterBkg: '#f8fafc',
      clusterBorder: '#cbd5e1',
      titleColor: '#334155',
    },
    flowchart: {
      curve: 'basis',
      padding: 16,
      htmlLabels: true,
      nodeSpacing: 40,
      rankSpacing: 48,
      diagramPadding: 12,
    },
    securityLevel: 'loose',
  })
  mermaidReady = true
}

function patchSvg(svg) {
  return svg.replace('<svg ', '<svg style="max-width:100%;height:auto;" ')
}

export default function MermaidDiagram({ chart, className = '', minHeight = 180 }) {
  const containerRef = useRef(null)
  const reactId = useId().replace(/:/g, '')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const cleanChart = sanitizeMermaid(chart)

  useEffect(() => {
    if (!cleanChart || !containerRef.current) return
    let cancelled = false
    setLoading(true)
    setError('')
    ensureMermaid()
    const renderId = `mmd-${reactId}-${Date.now()}`

    mermaid
      .render(renderId, cleanChart)
      .then(({ svg }) => {
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = patchSvg(svg)
          setError('')
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(String(err?.message || err))
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [cleanChart, reactId])

  if (!cleanChart) return null

  return (
    <div
      className={`relative overflow-x-auto rounded-xl border border-slate-200/80 bg-white p-4 ${className}`}
      style={{ minHeight }}
    >
      {loading && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        </div>
      )}
      {error ? (
        <div className="space-y-2">
          <p className="text-xs text-rose-600">流程图渲染失败，已尝试简化显示</p>
          <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600">
            {cleanChart}
          </pre>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="flex justify-center [&_svg]:mx-auto [&_svg]:max-w-full"
        />
      )}
    </div>
  )
}
