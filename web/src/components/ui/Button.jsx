const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
}

const SIZES = {
  sm: 'min-h-8 px-3 py-1.5 text-xs',
  md: '',
  lg: 'min-h-12 px-6 py-3 text-base',
  icon: 'h-10 w-10 px-0 py-0',
}

export default function Button({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  className = '',
  type,
  children,
  ...props
}) {
  const resolvedType = Component === 'button' ? type || 'button' : undefined

  return (
    <Component
      type={resolvedType}
      className={`${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || ''} ${className}`}
      {...props}
    >
      {children}
    </Component>
  )
}

