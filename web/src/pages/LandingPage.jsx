import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  MessageSquare,
  Route,
  Sparkles,
  Target,
} from 'lucide-react'
import { brand } from '../brand'
import AgentPipeline from '../components/AgentPipeline'
import Logo, { LogoMark } from '../components/Logo'

const FEATURES = [
  {
    icon: MessageSquare,
    title: '对话建立画像',
    desc: '聊几句即可记录知识基础、学习目标与薄弱点，自动维护 6 维画像。',
  },
  {
    icon: FileText,
    title: '按需生成资料',
    desc: '文档、导图、习题与代码，多角色协同生成并审阅。',
  },
  {
    icon: Route,
    title: '7 天学习路径',
    desc: '结合画像安排每日任务，并将已生成资料推送到对应步骤。',
  },
  {
    icon: BookOpen,
    title: '教材辅导答疑',
    desc: '基于课程知识库检索，引导式答疑并保留辅导记录。',
  },
  {
    icon: BarChart3,
    title: '学习效果报告',
    desc: '汇总对话、资源与路径进度，输出可视化评估报告。',
  },
  {
    icon: ClipboardList,
    title: '完整学习闭环',
    desc: '从摸底到规划、执行与复盘，形成清晰、连续的学习闭环。',
  },
]

const WORKFLOW = [
  { step: '01', title: '摸底对话', desc: '说明年级、目标与困惑' },
  { step: '02', title: '生成资料', desc: '选择知识点，生成笔记习题' },
  { step: '03', title: '执行路径', desc: '按 7 天计划学习' },
  { step: '04', title: '辅导评估', desc: '教材答疑与效果报告' },
]

const TRUST_STATS = [
  { value: '6 维', label: '动态学习画像' },
  { value: '5 + 1', label: '协同智能体' },
  { value: '7 天', label: '自适应路径' },
  { value: '100%', label: '生成链路可追溯' },
]

function HeroPreview() {
  return (
    <div className="landing-preview hero-preview">
      <div className="landing-preview-bar">
        <span className="landing-dot bg-red-300" />
        <span className="landing-dot bg-amber-300" />
        <span className="landing-dot bg-emerald-300" />
        <span className="mx-auto rounded-md bg-white px-8 py-1 text-[9px] font-medium text-slate-400 shadow-xs">
          app.learntrack.cn/workspace
        </span>
      </div>
      <div className="grid min-h-[25rem] grid-cols-[3.75rem_minmax(0,1fr)] bg-surface-muted/75">
        <div className="border-r border-white bg-white/75 p-2.5">
          <div className="mb-5 flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-[10px] font-extrabold text-white shadow-brand">
            LT
          </div>
          <div className="space-y-2">
            {[BarChart3, BookOpen, MessageSquare, Route].map((Icon, index) => (
              <div
                key={index}
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  index === 0 ? 'bg-brand-50 text-brand-700' : 'text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[9px] font-bold tracking-[0.18em] text-brand-600">学习空间</div>
              <div className="mt-1 text-sm font-extrabold text-slate-900">下午好，林同学</div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[9px] text-slate-400 sm:block">搜索功能…</div>
              <div className="h-7 w-7 rounded-full bg-gradient-to-br from-brand-500 to-brand-300" />
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(10rem,0.75fr)]">
            <div className="overflow-hidden rounded-2xl bg-panel p-4 text-white shadow-card">
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[8px] font-bold uppercase tracking-wider text-brand-200">
                  当前课程
                </span>
                <Sparkles className="h-3.5 w-3.5 text-brand-300" />
              </div>
              <h3 className="mt-5 text-lg font-extrabold">数据结构</h3>
              <p className="mt-1 text-[10px] leading-4 text-white/45">今日重点 · 栈、队列与递归</p>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-brand-400 to-brand-200" />
              </div>
              <div className="mt-2 flex justify-between text-[8px] text-white/45">
                <span>本周进度</span>
                <span>68%</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white bg-white/90 p-4 shadow-card">
              <div className="flex items-center justify-between">
                <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">今日计划</div>
                <Clock3 className="h-3.5 w-3.5 text-brand-500" />
              </div>
              <div className="mt-4 space-y-3">
                {['完成概念摸底', '阅读队列笔记', '练习 5 道习题'].map((item, index) => (
                  <div key={item} className="flex items-center gap-2 text-[9px] text-slate-600">
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full ${index === 0 ? 'bg-brand-500 text-white' : 'border border-slate-200 bg-white text-transparent'}`}>
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span className={index === 0 ? 'text-slate-400 line-through' : ''}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {[
              ['画像完整度', '82%', BarChart3],
              ['学习资料', '24', FileText],
              ['连续学习', '6 天', Target],
            ].map(([label, value, Icon]) => (
              <div key={label} className="rounded-xl border border-white bg-white/85 p-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[8px] font-semibold text-slate-400">{label}</span>
                  <Icon className="h-3 w-3 shrink-0 text-brand-500" />
                </div>
                <div className="mt-2 text-base font-extrabold text-slate-900">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LandingPage({ authed }) {
  return (
    <div className="landing-page obsidian-theme">
      <header className="sticky top-0 z-50 border-b border-white/70 bg-white/80 shadow-xs backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Logo to="/" size="md" subtitle={brand.nameCn} />
          <nav className="hidden items-center gap-8 text-sm text-slate-500 md:flex">
            {[
              ['#features', '功能'],
              ['#workflow', '流程'],
              ['#system', '架构'],
            ].map(([href, label]) => (
              <a key={href} href={href} className="transition-colors hover:text-brand-600">
                {label}
              </a>
            ))}
            <Link to="/app/lab" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 transition-colors hover:text-brand-500">
              <Sparkles className="h-3.5 w-3.5" />
              知识拓扑
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            {authed ? (
              <Link to="/app" className="btn-primary text-sm">
                进入工作台
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-sm font-medium text-slate-600 hover:text-brand-600">
                  登录
                </Link>
                <Link to="/login?mode=register" className="btn-primary text-sm">
                  免费试用
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="landing-hero-bg relative isolate overflow-hidden">
        <div className="pointer-events-none absolute -left-40 top-24 -z-10 h-96 w-96 rounded-full bg-brand-100/70 blur-3xl" />
        <div className="pointer-events-none absolute -right-40 top-0 -z-10 h-[32rem] w-[32rem] rounded-full bg-brand-200/45 blur-3xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 py-16 lg:grid-cols-2 lg:py-24">
          <div className="animate-slide-up">
            <div className="mb-7 inline-flex items-center gap-3 rounded-full border border-brand-100 bg-white/80 py-2 pl-2 pr-4 shadow-soft backdrop-blur-xl">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50">
                <LogoMark size={31} />
              </span>
              <div>
                <div className="text-sm font-extrabold leading-tight text-slate-950">
                  <span className="text-brand-700">Learn</span><span className="text-brand-400">Track</span>
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-slate-400">AI 驱动的个性化学习工作台</div>
              </div>
            </div>

            <h1 className="mt-5 text-[2.5rem] font-extrabold leading-[1.05] tracking-[-0.04em] text-slate-950 sm:text-[3.25rem] lg:text-[3.65rem]">
              让每一次学习，
              <span className="mt-2 block text-gradient-brand">都有清晰路径。</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-8 text-slate-500">
              学径先理解你的基础与目标，再把教材、AI 辅导、学习资料和每日任务组织成一条持续进化的学习路径。
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={authed ? '/app/chat' : '/login?mode=register'}
                className="btn-primary rounded-full px-8 py-3 text-sm"
              >
                {authed ? '开始对话' : '免费开始'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#workflow" className="btn-secondary rounded-full px-6 py-3 text-sm">
                查看学习流程
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
              {['多模型故障切换', '真实知识库检索', '完整学习闭环'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-brand-500" />
                  {t}
                </span>
              ))}
            </div>
          </div>

          <div className="animate-slide-up lg:pl-4" style={{ animationDelay: '120ms' }}>
            <HeroPreview />
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-6 pb-16 lg:pb-20">
          <div className="grid overflow-hidden rounded-3xl border border-white/80 bg-white/70 shadow-card backdrop-blur-xl sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_STATS.map(({ value, label }, index) => (
              <div key={label} className={`px-6 py-5 text-center ${index ? 'border-t border-slate-100 sm:border-l sm:border-t-0' : ''}`}>
                <div className="text-2xl font-extrabold tracking-tight text-slate-950">{value}</div>
                <div className="mt-1 text-xs font-medium text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-slate-100 bg-slate-50/50 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-700">
              <Sparkles className="h-3.5 w-3.5" /> 核心能力
            </div>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">覆盖完整学习闭环</h2>
            <p className="mt-4 leading-7 text-slate-500">从摸底到评估，六个模块把每次学习行动连接起来</p>
          </div>
          <div className="stagger mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="group card-interactive p-6"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-500 group-hover:text-white">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="font-extrabold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 shadow-xs">
              使用方式
            </div>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">四步形成学习闭环</h2>
            <p className="mt-4 text-slate-500">每一步都继承前序上下文，也为下一步留下依据</p>
          </div>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW.map(({ step, title, desc }, i) => (
              <div key={step} className="relative rounded-3xl border border-white/80 bg-white/90 p-6 shadow-card backdrop-blur">
                {i < WORKFLOW.length - 1 && (
                  <span className="absolute -right-2 top-1/2 hidden h-px w-4 bg-brand-200 lg:block" />
                )}
                <div className="flex items-center justify-between">
                  <div className="text-3xl font-extrabold text-brand-200">{step}</div>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-brand-600"><ArrowRight className="h-3.5 w-3.5" /></span>
                </div>
                <h3 className="mt-5 font-extrabold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* System */}
      <section id="system" className="border-t border-slate-100 bg-slate-50/50 py-24">
        <div className="mx-auto max-w-6xl px-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-700">
            协同生成
          </div>
          <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">多智能体协同生成</h2>
          <p className="mt-4 text-slate-500">角色分工、统一审阅、证据留存，过程清晰可解释</p>
          <div className="mt-10 overflow-x-auto rounded-3xl border border-white/80 bg-white/90 p-8 shadow-elevated backdrop-blur-xl">
            <AgentPipeline activeStep="workers" />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="hero-card px-8 py-16 text-center sm:px-16 sm:py-20">
          <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-brand-400/30 blur-3xl" />
          <div className="relative mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-brand-200">
            <Sparkles className="h-5 w-5" />
          </div>
          <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">开始建立你的学习路径</h2>
          <p className="relative mx-auto mt-4 max-w-md leading-7 text-brand-100">
            注册账号，几分钟走完从对话摸底到路径规划的完整流程
          </p>
          <Link
            to={authed ? '/app' : '/login?mode=register'}
            className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-white px-8 py-3 text-sm font-semibold text-brand-700 shadow-lg transition hover:bg-brand-50"
          >
            {authed ? '进入工作台' : '免费注册'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8 text-center text-xs text-slate-400">
        {brand.nameCn} · {brand.nameEn} — 让学习更有路径
      </footer>
    </div>
  )
}
