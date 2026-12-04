import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 浏览器语音输入（Web Speech API）
 * Chrome / Edge 支持较好；需 HTTPS 或 localhost。
 */
export function useSpeechInput({ lang = 'zh-CN', onTranscript } = {}) {
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const recognitionRef = useRef(null)

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setSupported(false)
      return
    }
    setSupported(true)
    const recognition = new SpeechRecognition()
    recognition.lang = lang
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onresult = (event) => {
      let text = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        text += event.results[i][0].transcript
      }
      const isFinal = event.results[event.results.length - 1]?.isFinal
      onTranscript?.(text, isFinal)
    }

    recognition.onend = () => setListening(false)
    recognition.onerror = () => setListening(false)

    recognitionRef.current = recognition
    return () => {
      try {
        recognition.stop()
      } catch {
        // ignore
      }
    }
  }, [lang, onTranscript])

  const start = useCallback(() => {
    const rec = recognitionRef.current
    if (!rec || listening) return
    try {
      rec.start()
      setListening(true)
    } catch {
      // 重复 start 时忽略
    }
  }, [listening])

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    setListening(false)
  }, [])

  const toggle = useCallback(() => {
    if (listening) stop()
    else start()
  }, [listening, start, stop])

  return { listening, supported, start, stop, toggle }
}
