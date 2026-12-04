import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { brand } from '../brand'
import { login, register } from '../services/api'
import { LogoStacked } from '../components/Logo'

const PERKS = ['6 维学习画像', '多角色资料生成', '7 天学习路径', '教材知识库']

export default function LoginPage({ onLogin }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const initialRegister = useMemo(() => params.get('mode') === 'register', [params])
  const [isLogin, setIsLogin] = useState(!initialRegister)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await (isLogin ? login : register)(username.trim(), password)
      onLogin(data)
      navigate('/app', { replace: true })
    } catch (err) {
      setError(err.message || '操作失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="obsidian-theme flex min-h-screen bg-white">
      {/* 左侧：品牌与产品价值 */}
      <div className="relative m-3 hidden w-[48%] flex-col items-center justify-center overflow-hidden rounded-[2rem] bg-panel px-12 lg:flex">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -right-20 h-80 w-80 rounded-full bg-brand-300/15 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:28px_28px]" />

        <div className="relative flex max-w-md flex-col items-center text-center animate-slide-up">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-200 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            个人学习空间
          </div>
          <div className="rounded-3xl bg-white/95 px-8 py-5 shadow-elevated">
            <LogoStacked width={250} />
          </div>
          <p className="mt-8 text-2xl font-extrabold leading-snug tracking-tight text-white">
            {brand.slogan}
          </p>
          <p className="mt-3 text-sm leading-6 text-white/50">
            从对话摸底到效果评估，把分散的学习动作组织成一条清晰、可追溯的成长路径。
          </p>
          <ul className="stagger mt-9 grid w-full gap-2.5 text-left sm:grid-cols-2">
            {PERKS.map((p) => (
              <li key={p} className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-xs font-medium text-white/70 backdrop-blur">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-300" />
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div className="absolute bottom-7 left-8 right-8 flex items-center justify-between text-[10px] text-white/30">
          <span>© 2026 {brand.nameCn} Team</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3 w-3" /> 本地数据安全存储</span>
        </div>
      </div>

      {/* 右侧：登录 / 注册 */}
      <div className="relative flex flex-1 flex-col justify-center overflow-hidden px-6 py-12 sm:px-12 lg:px-16">
        <div className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-brand-50 blur-3xl" />
        <Link to="/" className="absolute left-6 top-6 inline-flex items-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-brand-600 sm:left-10 sm:top-8">
          <ArrowLeft className="h-3.5 w-3.5" />
          返回首页
        </Link>
        <div className="mx-auto w-full max-w-[400px] animate-slide-up">
          <div className="mb-8 flex flex-col items-center lg:items-start">
            <div className="lg:hidden">
              <LogoStacked width={200} />
            </div>
            <div className="mb-4 hidden h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 lg:flex">
              <UserRound className="h-5 w-5" />
            </div>
            <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-slate-950 lg:mt-0">
              {isLogin ? '欢迎回来' : '创建账号'}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {isLogin ? '登录后进入学习工作台' : '注册即可体验完整学习链路'}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-2 shadow-elevated">
            <div className="grid grid-cols-2 rounded-2xl bg-slate-100/80 p-1">
              {[
                { label: '登录', login: true },
                { label: '注册', login: false },
              ].map(({ label, login: tab }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setIsLogin(tab)
                    setError('')
                  }}
                  className={`rounded-xl py-2.5 text-sm font-bold transition-all duration-200 ${
                    isLogin === tab
                      ? 'bg-white text-brand-700 shadow-soft'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 px-4 pb-4 pt-6 sm:px-5 sm:pb-5">
              <div>
                <label className="label-field">用户名</label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="input-field h-12 pl-10"
                    placeholder="请输入用户名"
                    autoComplete="username"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="label-field">密码</label>
                  {!isLogin && <span className="mb-1.5 text-[10px] text-slate-400">至少 4 位</span>}
                </div>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field h-12 px-10"
                    placeholder="请输入密码"
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-600">
                  {error}
                </div>
              )}
              <button type="submit" disabled={loading} className="btn-primary h-12 w-full rounded-xl">
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    处理中...
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    {isLogin ? '登录' : '注册并进入'}
                    <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs leading-5 text-slate-400">
            继续即表示你同意学径的服务条款与隐私政策
          </p>
        </div>
      </div>
    </div>
  )
}
