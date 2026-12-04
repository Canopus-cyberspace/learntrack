import { Link } from 'react-router-dom'
import { brand } from '../brand'
import logoIcon from '../../../branding/logo-final/learntrack-logo-primary-stacked.png'

const ICON_SIZES = { sm: 28, md: 36, lg: 44, xl: 52 }
const STACKED_WIDTH = { sm: 120, md: 160, lg: 220, xl: 280, hero: 340 }

/** 图标版 Logo */
export function LogoMark({ size = 36, className = '' }) {
  return (
    <img
      src={logoIcon}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      draggable={false}
    />
  )
}

/** 竖版完整 Logo（图标 + LearnTrack + 学径） */
export function LogoStacked({ width = 220, className = '' }) {
  return (
    <img
      src={brand.logos.stacked}
      alt={`${brand.nameCn} ${brand.nameEn}`}
      width={width}
      className={`h-auto object-contain ${className}`}
      draggable={false}
    />
  )
}

export default function Logo({
  size = 'md',
  variant = 'horizontal',
  showText = true,
  subtitle,
  className = '',
  textClassName = '',
  to,
}) {
  if (variant === 'stacked') {
    const w = STACKED_WIDTH[size] || STACKED_WIDTH.md
    const img = <LogoStacked width={w} className={className} />
    if (to) {
      return (
        <Link to={to} className="inline-block transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]">
          {img}
        </Link>
      )
    }
    return img
  }

  const iconSize = ICON_SIZES[size] || ICON_SIZES.md

  const inner = (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark size={iconSize} />
      {showText && (
        <div className={`min-w-0 ${textClassName}`}>
          <div className="truncate text-sm font-bold leading-tight text-slate-900">
            <span className="text-brand-600">{brand.nameEn.slice(0, 5)}</span>
            <span className="text-brand-300">{brand.nameEn.slice(5)}</span>
          </div>
          <div className="truncate text-[10px] leading-tight text-slate-400">
            {subtitle ?? brand.nameCn}
          </div>
        </div>
      )}
    </div>
  )

  if (to) {
    return (
      <Link to={to} className="block transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]">
        {inner}
      </Link>
    )
  }
  return inner
}
