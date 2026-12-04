import { useMemo, useState } from 'react'
import { saveQuizAnswer } from '../services/api'

const TYPE_COLORS = {
  选择: 'bg-brand-50 text-brand-700',
  填空: 'bg-violet-50 text-violet-700',
  简答: 'bg-sky-50 text-sky-700',
  应用: 'bg-amber-50 text-amber-700',
}

const DIFFICULTY_COLORS = {
  简单: 'bg-emerald-50 text-emerald-700',
  中等: 'bg-amber-50 text-amber-700',
  困难: 'bg-red-50 text-red-700',
}

function parseQuizzes(content) {
  try {
    let json = content
    const fence = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/im)
    if (fence) json = fence[1]
    const brace = json.match(/\{[\s\S]*\}/)
    if (brace) json = brace[0]
    const data = JSON.parse(json)
    return data.quizzes || []
  } catch {
    return null
  }
}

function checkAnswer(quiz, userAnswer) {
  if (!userAnswer) return false
  const answer = quiz.answer?.trim()
  const user = userAnswer?.trim()
  const optionMatch = user.match(/^([A-D])[.、]/)
  if (optionMatch && quiz.options?.length) {
    const letter = optionMatch[1]
    if (answer?.startsWith(`${letter}.`) || answer?.startsWith(`${letter}、`) || answer === letter) {
      return true
    }
  }
  return user === answer || user?.includes(answer) || answer?.includes(user)
}

function isCorrectOption(quiz, opt) {
  if (!quiz.answer) return false
  const answer = quiz.answer.trim()
  if (opt === answer) return true
  const letter = opt.slice(0, 1).toUpperCase()
  if (letter in { A: 1, B: 1, C: 1, D: 1 }) {
    return answer === letter || answer.startsWith(`${letter}.`) || answer.startsWith(`${letter}、`)
  }
  return checkAnswer(quiz, opt)
}

export default function QuizCard({ content, sessionId = '', topic = '' }) {
  const quizzes = useMemo(() => parseQuizzes(content), [content])
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState({})
  const [saving, setSaving] = useState({})
  const [serverCorrect, setServerCorrect] = useState({})

  if (!quizzes?.length) return null

  const isItemCorrect = (i) =>
    submitted[i] && (serverCorrect[i] ?? checkAnswer(quizzes[i], answers[i]))

  const allSubmitted = quizzes.every((_, i) => submitted[i])
  const correctCount = quizzes.filter((_, i) => isItemCorrect(i)).length

  const persistAnswer = async (quiz, i, userAnswer) => {
    setSaving((p) => ({ ...p, [i]: true }))
    try {
      const res = await saveQuizAnswer({
        session_id: sessionId || null,
        topic: topic || quiz.topic || '未分类',
        quiz_type: quiz.type || '',
        difficulty: quiz.difficulty || '',
        question: quiz.question || '',
        student_answer: userAnswer,
        correct_answer: quiz.answer || '',
      })
      setServerCorrect((p) => ({ ...p, [i]: Boolean(res.is_correct) }))
    } catch {
      setServerCorrect((p) => ({ ...p, [i]: checkAnswer(quiz, userAnswer) }))
    } finally {
      setSaving((p) => ({ ...p, [i]: false }))
    }
  }

  const submitOne = async (i) => {
    const quiz = quizzes[i]
    const userAnswer = answers[i] || ''
    setSubmitted((prev) => ({ ...prev, [i]: true }))
    await persistAnswer(quiz, i, userAnswer)
  }

  const submitAll = async () => {
    const all = {}
    quizzes.forEach((_, i) => {
      all[i] = true
    })
    setSubmitted(all)
    await Promise.all(
      quizzes.map((quiz, i) => (answers[i] ? persistAnswer(quiz, i, answers[i]) : Promise.resolve()))
    )
  }

  return (
    <div className="space-y-4">
      {quizzes.map((quiz, i) => {
        const done = submitted[i]
        const correct = isItemCorrect(i)
        return (
          <div
            key={i}
            className={`rounded-2xl border p-4 shadow-xs transition-all ${
              done
                ? correct
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : 'border-red-300 bg-red-50/60'
                : 'border-slate-200 bg-white/90 hover:border-brand-200 hover:shadow-soft'
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TYPE_COLORS[quiz.type] || 'bg-slate-100 text-slate-600'}`}>
                {quiz.type || '习题'}
              </span>
              {quiz.difficulty && (
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${DIFFICULTY_COLORS[quiz.difficulty] || 'bg-slate-100'}`}>
                  {quiz.difficulty}
                </span>
              )}
              <span className="ml-auto text-xs text-slate-400">第 {i + 1} 题</span>
            </div>

            <p className="mb-3 text-sm font-medium text-slate-800">{quiz.question}</p>

            {quiz.type === '选择' && quiz.options?.length > 0 && (
              <div className="mb-3 space-y-1.5">
                {quiz.options.map((opt, j) => {
                  const selected = answers[i] === opt
                  const isAns = done && isCorrectOption(quiz, opt)
                  let cls = 'border-slate-200 hover:border-brand-300 hover:bg-brand-50/50'
                  if (done) {
                    if (isAns) cls = 'border-emerald-400 bg-emerald-50'
                    else if (selected) cls = 'border-red-400 bg-red-50'
                    else cls = 'border-slate-200 opacity-50'
                  } else if (selected) cls = 'border-brand-400 bg-brand-50'
                  return (
                    <button
                      key={j}
                      type="button"
                      disabled={done}
                      onClick={() => setAnswers((p) => ({ ...p, [i]: opt }))}
                    className={`w-full rounded-xl border px-3 py-2 text-left text-sm transition-all ${cls}`}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>
            )}

            {(quiz.type === '填空' || !quiz.type || quiz.type === '简答' || quiz.type === '应用') && (
              <div className="mb-3">
                <input
                  type="text"
                  value={answers[i] || ''}
                  onChange={(e) => setAnswers((p) => ({ ...p, [i]: e.target.value }))}
                  disabled={done}
                  placeholder="输入你的答案..."
                  className="input-field"
                />
                {done && quiz.answer && (
                  <p className="mt-2 text-xs text-slate-500">参考答案：{quiz.answer}</p>
                )}
              </div>
            )}

            {done && quiz.explanation && (
              <p className={`text-xs ${correct ? 'text-emerald-700' : 'text-red-700'}`}>{quiz.explanation}</p>
            )}

            {!done && (
              <button
                type="button"
                onClick={() => submitOne(i)}
                disabled={saving[i]}
                className="btn-secondary py-1.5 text-xs"
              >
                {saving[i] ? '保存中…' : '提交本题'}
              </button>
            )}
          </div>
        )
      })}

      {!allSubmitted && quizzes.length > 1 && (
        <button type="button" onClick={submitAll} className="btn-primary w-full">
          全部提交
        </button>
      )}

      {allSubmitted && (
        <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4 text-center shadow-soft">
          <div className="text-lg font-bold text-slate-800">
            得分 {correctCount} / {quizzes.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">答题记录已同步至学习画像与评估模块</p>
        </div>
      )}
    </div>
  )
}

export function isQuizContent(content) {
  return parseQuizzes(content)?.length > 0
}
