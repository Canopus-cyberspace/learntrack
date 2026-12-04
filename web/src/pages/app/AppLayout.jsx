import { Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  Brain,
  ClipboardCheck,
  Database,
  FileText,
  Film,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  MessageSquare,
  Orbit,
  Route,
  Search,
  X,
} from 'lucide-react'
import Logo from '../../components/Logo'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import TaskDrawer from '../../components/ui/TaskDrawer'
import RouteProgress from '../../components/ui/RouteProgress'

const NAV_GROUPS = [
  {
    label: '工作台',
    items: [
      { to: '/app', icon: Home, label: '首页', end: true },
      { to: '/app/courses', icon: BookOpen, label: '我的课程' },
      { to: '/app/overview', icon: LayoutDashboard, label: '概览' },
      { to: '/app/profile', icon: Brain, label: '学习画像' },
      { to: '/app/lab', icon: Orbit, label: '知识拓扑' },
    ],
  },
  {
    label: '导学与生成',
    items: [
      { to: '/app/chat', icon: MessageSquare, label: 'AI 导学' },
      { to: '/app/tutor', icon: GraduationCap, label: '教材辅导' },
      { to: '/app/video', icon: Film, label: '视频工坊' },
      { to: '/app/resources', icon: FileText, label: '资源工坊' },
      { to: '/app/path', icon: Route, label: '学习路径' },
    ],
  },
  {
    label: '评估与证据',
    items: [
      { to: '/app/evaluation', icon: ClipboardCheck, label: '学习评估' },
      { to: '/app/knowledge', icon: Database, label: '知识库' },
      { to: '/app/evidence', icon: Network, label: '协同证据' },
      { to: '/app/docs', icon: ClipboardCheck, label: '文档导出' },
    ],
  },
]

const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items)

function NavigationSearch() {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const matches = query.trim()
    ? ALL_NAV.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6)
    : []

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
      }
      if (event.key === 'Escape') {
        setOpen(false)
        inputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const selectItem = (item) => {
    navigate(item.to)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  return (
    <div className="app-search">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
        }}
        onFocus={() => query && setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && matches[0]) selectItem(matches[0])
        }}
        className="app-search-field"
        placeholder="搜索页面或功能…"
        aria-label="搜索页面或功能"
      />
      <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
        Ctrl K
      </kbd>
      {open && query && (
        <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2 shadow-elevated">
          {matches.length > 0 ? (
            matches.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.to}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectItem(item)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
                    <Icon className="h-4 w-4" />
                  </span>
                  {item.label}
                </button>
              )
            })
          ) : (
            <div className="px-4 py-6 text-center text-sm text-slate-500">未找到“{query}”相关页面</div>
          )}
        </div>
      )}
    </div>
  )
}

function PageRouteFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-brand-100 border-t-brand-500" />
        <p className="mt-3 text-xs font-semibold text-slate-400">正在加载页面…</p>
      </div>
    </div>
  )
}

function NavItems({ onNavigate }) {
  return (
    <>
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-6">
          <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {group.label}
          </div>
          <div className="space-y-0.5">
            {group.items.map(({ to, icon: Icon, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `nav-item ${isActive ? 'nav-item-active' : 'nav-item-inactive'}`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

export default function AppLayout({ user, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [taskOpen, setTaskOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  const pageTitle = ALL_NAV.find((n) =>
    n.end ? location.pathname === n.to : location.pathname.startsWith(n.to),
  )?.label

  return (
    <div className="app-shell obsidian-theme">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="关闭菜单"
        />
      )}

      {taskOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setTaskOpen(false)}
          aria-label="关闭任务中心"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`app-sidebar transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/70 px-5">
          <Logo to="/app" size="md" className="min-w-0 flex-1" subtitle="学习空间" />
          <button
            type="button"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <NavItems onNavigate={() => setSidebarOpen(false)} />
        </nav>

        <div className="border-t border-white/70 p-3">
          <div className="mb-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-3 shadow-soft">
            <div className="mb-3 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
              <span className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5" />
                学习空间
              </span>
              <Badge variant="success" className="px-2 py-0.5 text-[9px]">在线</Badge>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-xs font-bold text-white shadow-brand transition-transform hover:scale-105">
                {(user?.username || 'U')[0].toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-slate-800">{user?.username || '学习者'}</div>
                <div className="mt-0.5 text-[10px] text-slate-400">个人学习空间</div>
              </div>
            </div>
          </div>
          <Button variant="ghost" onClick={onLogout} className="w-full justify-start text-red-500 hover:bg-red-50 hover:text-red-600">
            <LogOut className="h-4 w-4" />
            退出登录
          </Button>
        </div>
      </aside>

      {/* Main */}
      <div className="app-main min-w-0">
        <RouteProgress />
        <header className="app-topbar gap-4">
          <div className="flex min-w-0 items-center gap-3 lg:w-52">
            <button
              type="button"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="打开导航菜单"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-slate-950">{pageTitle || '工作台'}</h2>
            </div>
          </div>
          <NavigationSearch />
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-brand-100 bg-brand-50/70 px-3 py-1.5 text-[11px] font-semibold text-brand-700 xl:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]" />
              系统就绪
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="relative px-3"
              onClick={() => setTaskOpen(true)}
              aria-label="打开任务中心"
            >
              <Bell className="h-4 w-4" />
              <span className="hidden sm:inline">任务中心</span>
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-brand-500 ring-2 ring-white" />
            </Button>
          </div>
        </header>

        <main className="app-content">
          <div key={location.pathname} className="animate-fade-in">
            <Suspense fallback={<PageRouteFallback />}>
              <Outlet context={{ user }} />
            </Suspense>
          </div>
        </main>
      </div>

      <TaskDrawer open={taskOpen} onOpenChange={setTaskOpen} />
    </div>
  )
}
