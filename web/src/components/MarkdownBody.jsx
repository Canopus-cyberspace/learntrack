import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { normalizeMarkdown } from '../utils/normalizeMarkdown'

const toneClass = {
  light: 'text-slate-800',
  dark: 'text-slate-200 [&_h1]:text-white [&_h2]:text-slate-100 [&_h3]:text-slate-100 [&_blockquote]:border-brand-400 [&_blockquote]:text-slate-300 [&_th]:text-slate-200 [&_td]:text-slate-300',
}

export default function MarkdownBody({ content, className = '', tone = 'light' }) {
  if (!content) return null
  const normalized = normalizeMarkdown(content)
  const codeBg = tone === 'dark' ? 'bg-panel-muted text-brand-200' : 'bg-slate-100 text-slate-800'
  const preBg = tone === 'dark' ? 'bg-panel-muted border border-panel-border text-slate-200' : 'bg-slate-900 text-slate-100'
  const quoteBg = tone === 'dark' ? 'bg-brand-500/10 text-slate-300' : 'bg-brand-50/60'
  const tableWrap = tone === 'dark' ? 'border-panel-border' : 'border-slate-200'

  return (
    <div className={`max-w-none text-sm leading-relaxed ${toneClass[tone]} ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => <h1 className="mb-2 mt-4 text-lg font-bold">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-semibold">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-1 mt-2 text-sm font-semibold">{children}</h3>,
          p: ({ children }) => <p className="mb-2">{children}</p>,
          a: ({ children, href }) => (
            <a
              href={href}
              className="font-medium text-brand-400 underline decoration-brand-500/40 underline-offset-4"
              target="_blank"
              rel="noreferrer"
            >
              {children}
            </a>
          ),
          ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>,
          li: ({ children }) => <li>{children}</li>,
          table: ({ children }) => (
            <div className={`my-3 overflow-x-auto rounded-xl border ${tableWrap}`}>
              <table className="min-w-full text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className={tone === 'dark' ? 'bg-panel-muted' : 'bg-slate-50'}>{children}</thead>,
          th: ({ children }) => <th className="px-3 py-2 font-semibold">{children}</th>,
          td: ({ children }) => (
            <td className={`border-t px-3 py-2 align-top ${tone === 'dark' ? 'border-panel-border/60' : 'border-slate-200'}`}>
              {children}
            </td>
          ),
          code: ({ inline, className: codeClass, children }) => {
            const isMath = codeClass?.includes('language-math') || codeClass?.includes('math')
            if (!inline && isMath) {
              return <div className="my-2 overflow-x-auto">{children}</div>
            }
            return inline ? (
              <code className={`rounded px-1 py-0.5 text-xs ${codeBg}`}>{children}</code>
            ) : (
              <pre className={`my-2 overflow-x-auto rounded-lg p-3 text-xs ${preBg}`}>
                <code>{children}</code>
              </pre>
            )
          },
          blockquote: ({ children }) => (
            <blockquote className={`my-3 rounded-r-xl border-l-4 border-brand-300 px-3 py-2 ${quoteBg}`}>{children}</blockquote>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  )
}
