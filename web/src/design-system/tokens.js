/**
 * LearnTrack design tokens.
 *
 * Figma naming convention:
 *   Primitive / Brand / 500  -> primitive.brand.500
 *   Semantic / Surface / App -> semantic.surface.app
 *   Radius / Card            -> radius.card
 *
 * CSS variables in index.css are the runtime source used by Tailwind. This
 * object mirrors the same names so Figma variables and code can be compared
 * without translating product concepts page by page.
 */
export const designTokens = {
  primitive: {
    brand: {
      50: '#f0faf7',
      100: '#dcf3ec',
      200: '#b8e6d6',
      300: '#8ed4b8',
      400: '#5db89a',
      500: '#2a7f76',
      600: '#226860',
      700: '#1c524c',
      800: '#173f3b',
      900: '#12302d',
    },
  },
  semantic: {
    surface: {
      app: '#f4f7f6',
      canvas: '#ffffff',
      raised: 'rgba(255, 255, 255, 0.92)',
      inverse: '#17201f',
    },
    text: {
      primary: '#0f172a',
      secondary: '#475569',
      muted: '#94a3b8',
      inverse: '#ffffff',
    },
    border: {
      subtle: 'rgba(226, 232, 240, 0.82)',
      brand: 'rgba(184, 230, 214, 0.9)',
    },
    action: {
      primary: '#226860',
      primaryHover: '#1c524c',
      focus: 'rgba(42, 127, 118, 0.18)',
    },
  },
  typography: {
    family: {
      sans: 'Plus Jakarta Sans, Noto Sans SC, system-ui, sans-serif',
      mono: 'JetBrains Mono, Consolas, monospace',
    },
  },
  radius: {
    control: 12,
    card: 20,
    panel: 28,
    pill: 999,
  },
  spacing: {
    unit: 4,
    pageDesktop: 32,
    pageMobile: 16,
    section: 24,
  },
}

export const componentSpec = {
  button: {
    variants: ['primary', 'secondary', 'ghost', 'danger'],
    sizes: ['sm', 'md', 'lg', 'icon'],
  },
  badge: {
    variants: ['brand', 'success', 'warning', 'neutral', 'danger'],
  },
  surface: {
    variants: ['raised', 'flat', 'interactive', 'inverse'],
  },
}

