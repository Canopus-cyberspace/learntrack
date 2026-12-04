import { brand } from './brand'

export const appConfig = {
  name: import.meta.env.VITE_APP_NAME || brand.nameEn,
  nameCn: brand.nameCn,
  slogan: import.meta.env.VITE_APP_SLOGAN || brand.slogan,
  apiBase: import.meta.env.VITE_API_BASE || '/api',
  /** 流式接口直连后端，绕过 Vite 代理对 SSE 的缓冲 */
  streamApiBase:
    import.meta.env.DEV && import.meta.env.VITE_DEV_API_TARGET
      ? `${import.meta.env.VITE_DEV_API_TARGET.replace(/\/$/, '')}/api`
      : import.meta.env.VITE_STREAM_API_BASE || import.meta.env.VITE_API_BASE || '/api',
}
