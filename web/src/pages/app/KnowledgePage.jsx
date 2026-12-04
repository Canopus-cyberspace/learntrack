import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Database, RefreshCw, Search, Sparkles, Trash2, Upload } from 'lucide-react'
import {
  deleteKnowledgeFile,
  fetchConfigStatus,
  fetchKnowledgeCourses,
  fetchKnowledgeStatus,
  searchKnowledge,
  trainKnowledge,
  uploadKnowledgeFile,
} from '../../services/api'
import PageHeader from '../../components/ui/PageHeader'
import LoadingState from '../../components/ui/LoadingState'
import EmptyState from '../../components/ui/EmptyState'

const FORMAT_HINT = '支持 PDF、Word(.docx)、PPT(.pptx)、Markdown、TXT'

export default function KnowledgePage() {
  const [kb, setKb] = useState(null)
  const [courses, setCourses] = useState([])
  const [catalog, setCatalog] = useState([])
  const [cfg, setCfg] = useState(null)
  const [activeCourse, setActiveCourse] = useState('')
  const [manualCourse, setManualCourse] = useState('')
  const [fileFilter, setFileFilter] = useState('')
  const [query, setQuery] = useState('链表')
  const [hits, setHits] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const fileRef = useRef(null)

  const load = useCallback(() => {
    Promise.all([fetchKnowledgeStatus(), fetchKnowledgeCourses(), fetchConfigStatus()])
      .then(([k, c, cfgData]) => {
        setKb(k)
        setCourses(c.courses || [])
        setCatalog(c.catalog || k.courses?.map((x) => x.id) || [])
        setCfg(cfgData)
        setActiveCourse((prev) => prev || c.catalog?.[0] || k.course || '')
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const importKb = async (force = false) => {
    setBusy(true)
    setError('')
    try {
      const r = await trainKnowledge(activeCourse || null, force)
      setUploadMsg(`索引完成：${r.imported_files} 个文件，${r.total_chunks} 个切片`)
      load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const onFiles = async (fileList) => {
    if (!fileList?.length) return
    setBusy(true)
    setError('')
    setUploadMsg('')
    const results = []
    for (const file of fileList) {
      try {
        const r = await uploadKnowledgeFile(file, manualCourse || '')
        results.push(`${file.name} → ${r.course}（${r.method}）`)
      } catch (e) {
        setError(`${file.name}: ${e.message}`)
      }
    }
    if (results.length) {
      setUploadMsg(results.join('；'))
      await importKb(false)
    }
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const onDelete = async (path) => {
    if (!confirm(`删除 ${path}？`)) return
    setBusy(true)
    try {
      await deleteKnowledgeFile(path)
      load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const search = async () => {
    setBusy(true)
    setHits([])
    try {
      const d = await searchKnowledge(query.trim(), 5, activeCourse || null)
      setHits(d.results || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const active = courses.find((course) => course.id === activeCourse)
  const filteredFiles = useMemo(() => {
    const files = active?.files || []
    const keyword = fileFilter.trim().toLowerCase()
    if (!keyword) return files
    return files.filter((file) => file.toLowerCase().includes(keyword))
  }, [active?.files, fileFilter])

  if (error && !kb) {
    return <div className="card-elevated p-5 text-sm text-red-600">{error}</div>
  }

  if (!kb || !cfg) {
    return (
      <div className="card-elevated">
        <LoadingState label="知识库加载中..." />
      </div>
    )
  }

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        icon={Database}
        title="知识库"
        subtitle="上传老师课件，自动识别课程并建立向量索引"
        badge={kb.chroma_ready ? '已就绪' : '待索引'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => importKb(false)} disabled={busy} className="btn-secondary">
              <RefreshCw className="h-4 w-4" />
              增量更新
            </button>
            <button onClick={() => importKb(true)} disabled={busy} className="btn-primary">
              {busy ? '处理中...' : '全量重建'}
            </button>
          </div>
        }
      />

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {uploadMsg && (
        <div className="rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
          {uploadMsg}
        </div>
      )}

      <div className="hero-card p-5 sm:p-6">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-50">
              <Sparkles className="h-3.5 w-3.5" />
              课程知识库
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">把课程资料变成可检索知识底座</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-50/90">
              上传课件后自动分类、切片和索引，供教材辅导、资料生成和评估模块复用。
            </p>
          </div>
          <span className={`${kb.chroma_ready ? 'badge-success' : 'badge-warning'} relative z-10`}>
            {kb.chroma_ready ? '向量索引已就绪' : '等待索引'}
          </span>
        </div>
      </div>

      <div className="metric-strip">
        {[
          ['教材文件', kb.file_count],
          ['向量切片', kb.chunk_count ?? 0],
          ['支持格式', kb.supported_formats?.length ?? 5],
          ['向量引擎', kb.embedding || '—'],
        ].map(([label, val], i) => (
          <div key={label} className="metric-cell animate-slide-up" style={{ animationDelay: `${i * 50}ms` }}>
            <div className="metric-label">{label}</div>
            <div className="metric-value text-sm">{val}</div>
          </div>
        ))}
      </div>

      {kb.featured_course && (
        <div className="glass-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="metric-label">重点课程</div>
              <h3 className="mt-1 text-lg font-extrabold text-slate-950">{kb.featured_course.id}</h3>
              <p className="mt-2 text-sm text-slate-500">{kb.featured_summary}</p>
            </div>
            <span className={kb.featured_course.is_complete ? 'badge-success' : 'badge-warning'}>
              {kb.featured_course.is_complete ? '完整课程证据已满足' : '建议继续补充章节'}
            </span>
          </div>
        </div>
      )}

      <div className="glass-card p-5">
        <div className="mb-4">
          <div className="metric-label">课程完整度</div>
          <h3 className="mt-1 text-lg font-extrabold text-slate-950">按课程核对章节覆盖与 DAG 证据</h3>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {courses.map((course) => {
            const ratio = Math.round((course.completeness_ratio || 0) * 100)
            return (
              <div key={course.id} className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">
                    {course.id}
                    {course.is_featured && <span className="ml-2 badge-brand text-[10px]">重点课程</span>}
                  </div>
                  <span className={course.is_complete ? 'badge-success' : 'badge-warning'}>
                    {course.is_complete ? '已完整' : `${ratio}%`}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 text-sm text-slate-600">
                  <div>
                    <div className="metric-label">章节</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {course.chapter_count}/{course.target_chapter_count || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="metric-label">文件</div>
                    <div className="mt-1 font-semibold text-slate-900">{course.file_count}</div>
                  </div>
                  <div>
                    <div className="metric-label">DAG</div>
                    <div className="mt-1 font-semibold text-slate-900">{course.has_dag ? '已配置' : '缺失'}</div>
                  </div>
                </div>
                {course.chapter_files?.length > 0 && (
                  <p className="mt-3 text-xs leading-relaxed text-slate-500">
                    已覆盖章节：{course.chapter_files.slice(0, 6).join('、')}
                    {course.chapter_files.length > 6 ? ' ...' : ''}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* 上传区 */}
      <div className="glass-card p-5">
        <div className="metric-label mb-3">上传教材</div>
        <p className="mb-4 text-sm text-slate-500">{FORMAT_HINT}。不指定课程时将根据文件名与内容自动分类。</p>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[160px]">
            <label className="label-field">指定课程（可选）</label>
            <select
              value={manualCourse}
              onChange={(e) => setManualCourse(e.target.value)}
              className="input-field"
            >
              <option value="">自动识别</option>
              {catalog.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,.docx,.ppt,.pptx,.md,.txt"
            className="hidden"
            onChange={(e) => onFiles(e.target.files)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="btn-primary"
          >
            <Upload className="h-4 w-4" />
            选择文件上传
          </button>
        </div>

        <div
          className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-brand-200/80 bg-gradient-to-br from-brand-50/70 to-white px-6 py-12 transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50 hover:shadow-soft"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            onFiles(e.dataTransfer.files)
          }}
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="h-9 w-9 text-brand-500" />
          <p className="mt-3 text-sm font-semibold text-slate-800">拖拽文件到此处上传</p>
          <p className="mt-1 text-xs text-slate-400">单文件最大 50MB</p>
        </div>
      </div>

      {/* 课程列表 */}
      <div className="glass-card p-5">
        <div className="metric-label mb-3">按课程浏览</div>
        <div className="mb-4 flex flex-wrap gap-2">
          {catalog.map((cid) => {
            const c = courses.find((x) => x.id === cid)
            const n = c?.file_count ?? 0
            return (
              <button
                key={cid}
                type="button"
                onClick={() => setActiveCourse(cid)}
                className={`tag-chip ${activeCourse === cid ? 'tag-chip-active' : 'tag-chip-inactive'}`}
              >
                {cid} ({n})
              </button>
            )
          })}
        </div>

        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[240px] flex-1">
            <label className="label-field">文件搜索</label>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-3 py-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                placeholder="按文件名过滤"
                className="w-full border-0 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => importKb(false)}
            disabled={busy}
            className="btn-secondary"
          >
            <RefreshCw className="h-4 w-4" />
            更新该课程索引
          </button>
        </div>

        {filteredFiles.length ? (
          <ul className="space-y-2">
            {filteredFiles.map((f) => (
              <li
                key={f}
                className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/70 px-3 py-2 text-sm transition hover:border-brand-200 hover:bg-brand-50/40"
              >
                <span className="truncate text-slate-700">{f}</span>
                <button
                  type="button"
                  onClick={() => onDelete(f)}
                  className="btn-ghost shrink-0 text-red-500 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Database} title="该课程暂无文件" description="上传课件后会显示在这里" />
        )}
      </div>

      {/* 检索 */}
      <div className="glass-card p-5">
        <div className="metric-label mb-3">检索测试 · {activeCourse || '全部'}</div>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
            className="input-field flex-1"
            placeholder="如：TCP 三次握手、进程调度"
            disabled={busy}
          />
          <button onClick={search} disabled={busy} className="btn-secondary">
            检索
          </button>
        </div>
        {hits.length > 0 && (
          <div className="stagger mt-4 space-y-2">
            {hits.map((h, i) => (
              <div key={i} className="rounded-2xl border border-slate-200/80 bg-white/70 p-3 transition hover:border-brand-200 hover:bg-brand-50/30">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-brand-700">{h.source}</span>
                  <span className="text-slate-400">
                    {h.course} · p.{h.page} · {(h.score * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="mt-2 line-clamp-4 text-sm text-slate-700">{h.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card-flat p-4 text-xs text-slate-500">
        <p>LLM：{cfg.llm?.active} · 课程自动分类：{cfg.knowledge?.auto_classify ? '开' : '关'}</p>
        <p className="mt-1">
          后续可在 backend/.env 填写：星火 Key（对话/分类）、Embedding Key、百度 OCR Key（扫描版 PDF）
        </p>
      </div>
    </div>
  )
}
