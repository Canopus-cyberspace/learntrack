const VARIANTS = {
  brand: 'badge-brand',
  success: 'badge-success',
  warning: 'badge-warning',
  neutral: 'badge-neutral',
  danger: 'badge border border-red-200 bg-red-50 text-red-700',
}

export default function Badge({ variant = 'neutral', className = '', children }) {
  return (
    <span className={`${VARIANTS[variant] || VARIANTS.neutral} ${className}`}>
      {children}
    </span>
  )
}

