import { Link, useOutletContext } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileText,
  MessageSquare,
  Network,
  Route,
  Sparkles,
  Target,
} from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import ProgressRing from '../../components/ui/ProgressRing'
import Surface from '../../components/ui/Surface'

const ACTIONS = [
  {
    to: '/app/courses',
    icon: BookOpen,
    label: '进入课程',
    desc: '选择学习上下文，继续最近的课程对话',
    tone: 'bg-brand-50 text-brand-700 group-hover:bg-brand-600 group-hover:text-white',
  },
  {
    to: '/app/chat',
    icon: MessageSquare,
    label: 'AI 导学',
    desc: '通过对话完成摸底，更新六维学习画像',
    tone: 'bg-sky-50 text-sky-700 group-hover:bg-sky-600 group-hover:text-white',
  },
  {
    to: '/app/resources',
    icon: FileText,
    label: '生成资料',
    desc: '生成笔记、导图、习题与代码资源',
    tone: 'bg-violet-50 text-violet-700 group-hover:bg-violet-600 group-hover:text-white',
  },
  {
    to: '/app/evidence',
    icon: Network,
    label: '协同证据',
    desc: '查看 Agent 分工、审阅与可追溯链路',
    tone: 'bg-amber-50 text-amber-700 group-hover:bg-amber-500 group-hover:text-white',
  },
]

const LEARNING_FLOW = [
  { icon: MessageSquare, label: '对话摸底', desc: '形成学习画像' },
  { icon: FileText, label: '生成资料', desc: '补齐知识缺口' },
  { icon: Route, label: '执行路径', desc: '完成每日任务' },
  { icon: ClipboardCheck, label: '评估复盘', desc: '沉淀学习报告' },
]

const CAPABILITIES = [
  { icon: Brain, value: '6 维', label: '动态学习画像', desc: '目标、基础、薄弱点与偏好持续更新' },
  { icon: Sparkles, value: '5 + 1', label: '协同智能体', desc: '五类生成角色与统一审阅角色协作' },
  { icon: Target, value: '7 天', label: '自适应学习路径', desc: '将学习目标拆解成每天可执行的任务' },
]

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

function FlowStep({ item, index }) {
  const Icon = item.icon
  return (
    <div className="relative flex gap-3">
      {index < LEARNING_FLOW.length - 1 && (
        <span className="absolute left-[17px] top-9 h-[calc(100%-0.25rem)] w-px bg-slate-200" />
      )}
      <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-100 bg-brand-50 text-brand-600">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 pb-4">
        <div className="text-sm font-bold text-slate-900">{item.label}</div>
        <div className="mt-0.5 text-xs text-slate-500">{item.desc}</div>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { user } = useOutletContext() || {}
  const activeCourse = localStorage.getItem('activeCourseId') || ''
  const displayName = user?.display_name || user?.username || '学习者'
  const today = new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date())

  return (
    <div className="page-enter mx-auto max-w-7xl space-y-6">
      <section className="dashboard-hero">
        <div className="grid min-h-[21rem] lg:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-10">
            <div>
              <div className="dashboard-kicker">
                <Sparkles className="h-3.5 w-3.5" />
                个人学习空间
              </div>
              <h1 className="mt-6 max-w-2xl text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl">
                {getGreeting()}，{displayName}
                <span className="mt-2 block text-brand-300">从一条清晰的学习路径开始。</span>
              </h1>
              <p className="mt-5 max-w-xl text-sm leading-7 text-white/60 sm:text-base">
                学径把对话、教材、生成资料与学习评估组织在同一个工作流中，让每一步都有上下文，也都有证据。
              </p>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button as={Link} to={activeCourse ? `/app/c/${encodeURIComponent(activeCourse)}/chat` : '/app/courses'} size="lg" className="rounded-full !bg-brand-400 px-7 text-sm !text-brand-900 hover:!bg-brand-300">
                {activeCourse ? '继续当前课程' : '选择课程开始'}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button as={Link} to="/app/overview" variant="ghost" size="lg" className="rounded-full !border !border-white/15 !bg-white/10 px-7 text-sm !text-white hover:!bg-white/15 hover:!text-white">
                查看学习概览
              </Button>
            </div>
          </div>

          <div className="border-t border-white/10 bg-white/[0.055] p-6 backdrop-blur lg:border-l lg:border-t-0 lg:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[10px] font-bold tracking-[0.18em] text-brand-200">今日</div>
                <div className="mt-2 text-sm font-bold text-white">{today}</div>
              </div>
              <ProgressRing value={100} size={78} stroke={7} label="服务" />
            </div>
            <div className="mt-7 rounded-2xl border border-white/10 bg-black/10 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-white/50">当前学习上下文</span>
                <Badge variant={activeCourse ? 'success' : 'neutral'} className="!border-white/10 !bg-white/10 !text-white">
                  {activeCourse ? '已就绪' : '待选择'}
                </Badge>
              </div>
              <div className="mt-3 truncate text-lg font-extrabold text-white">
                {activeCourse || '尚未选择课程'}
              </div>
              <p className="mt-2 text-xs leading-5 text-white/50">
                {activeCourse ? '课程画像与历史对话会自动加入后续任务。' : '选择课程后，系统会保持跨页面的学习上下文。'}
              </p>
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-white/60">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                <Check className="h-3.5 w-3.5" />
              </span>
              后端、知识库与任务中心已连接
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <Surface className="p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="metric-label">常用入口</div>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-950">接下来要做什么？</h2>
              <p className="mt-1 text-sm text-slate-500">从常用入口继续，不必重新整理上下文。</p>
            </div>
            <Button as={Link} to="/app/overview" variant="ghost" size="sm" className="px-3">
              查看全部数据
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {ACTIONS.map(({ to, icon: Icon, label, desc, tone }) => (
              <Link key={to} to={to} className="dashboard-quick-action group">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-slate-950">{label}</div>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-1 group-hover:text-brand-600" />
                </div>
              </Link>
            ))}
          </div>
        </Surface>

        <Surface className="p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <div className="metric-label">学习流程</div>
              <h2 className="mt-1 text-lg font-extrabold text-slate-950">推荐学习流程</h2>
            </div>
            <Badge variant="brand">4 步闭环</Badge>
          </div>
          <div>
            {LEARNING_FLOW.map((item, index) => (
              <FlowStep key={item.label} item={item} index={index} />
            ))}
          </div>
          <Button as={Link} to="/app/courses" variant="secondary" className="mt-1 w-full">
            打开我的课程
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Surface>
      </div>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <div className="metric-label">学习工具</div>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-950">学习系统能力</h2>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {CAPABILITIES.map(({ icon: Icon, value, label, desc }) => (
            <Surface key={label} variant="interactive" className="group p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-3xl font-extrabold tracking-tight text-slate-950">{value}</div>
                  <div className="mt-2 text-sm font-bold text-slate-800">{label}</div>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">{desc}</p>
            </Surface>
          ))}
        </div>
      </section>
    </div>
  )
}
