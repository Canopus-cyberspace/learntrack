import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

export default function PointerAura() {
  const location = useLocation()
  const auraRef = useRef(null)
  const dotRef = useRef(null)

  useEffect(() => {
    if (location.pathname === '/lab') return undefined
    let frame = 0
    const handleMove = (event) => {
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`
        if (auraRef.current) auraRef.current.style.transform = transform
        if (dotRef.current) dotRef.current.style.transform = transform
      })
    }
    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', handleMove)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [location.pathname])

  if (location.pathname === '/lab') return null

  return (
    <>
      <div ref={auraRef} className="global-pointer-aura" aria-hidden="true" />
      <div ref={dotRef} className="global-pointer-dot" aria-hidden="true" />
    </>
  )
}

