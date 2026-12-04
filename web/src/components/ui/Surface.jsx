const VARIANTS = {
  raised: 'card-elevated',
  flat: 'card-flat',
  interactive: 'card-interactive',
  inverse: 'panel-dark',
}

export default function Surface({ as: Component = 'div', variant = 'raised', className = '', children, ...props }) {
  return (
    <Component className={`${VARIANTS[variant] || VARIANTS.raised} ${className}`} {...props}>
      {children}
    </Component>
  )
}

