import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const PIE_COLORS = ['#2a7f76', '#5bb5a8', '#8ed4b8', '#f59e0b', '#6366f1', '#ec4899']

const tooltipStyle = {
  background: '#1a1d21',
  border: '1px solid rgba(42,127,118,0.4)',
  borderRadius: 8,
  fontSize: 12,
}

export default function ChartWidget({ widget }) {
  const data = (widget.data || []).map((d) => ({
    name: d.name ?? d.label ?? '',
    value: Number(d.value ?? d.score ?? 0),
  }))
  const chartType = widget.chartType || 'bar'

  if (data.length === 0) return null

  return (
    <div className="my-3 rounded-2xl border border-panel-border bg-panel/80 p-3">
      {widget.title && <p className="mb-2 text-sm font-semibold text-white">{widget.title}</p>}
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'line' ? (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="value" stroke="#5bb5a8" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          ) : chartType === 'pie' ? (
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={72} label>
                {data.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
            </PieChart>
          ) : chartType === 'radar' ? (
            <RadarChart data={data}>
              <PolarGrid stroke="#334155" />
              <PolarAngleAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Radar dataKey="value" stroke="#5bb5a8" fill="#2a7f76" fillOpacity={0.45} />
              <Tooltip contentStyle={tooltipStyle} />
            </RadarChart>
          ) : (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" fill="#2a7f76" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}
