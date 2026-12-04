import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

export default function RouteProgress() {
  const location = useLocation()
  const [phase, setPhase] = useState('idle')

  useEffect(() => {
    setPhase('running')
    const finish = window.setTimeout(() => setPhase('finishing'), 280)
    const hide = window.setTimeout(() => setPhase('idle'), 620)
    return () => {
      window.clearTimeout(finish)
      window.clearTimeout(hide)
    }
  }, [location.pathname, location.search])

  if (phase === 'idle') return null
  return (
    <div className={`route-progress route-progress-${phase}`} aria-hidden="true">
      <span />
    </div>
  )
}
