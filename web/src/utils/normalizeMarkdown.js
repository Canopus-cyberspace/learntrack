/** 规范化 LLM 输出的 Markdown，便于正确渲染公式与表格 */
export function normalizeMarkdown(content) {
  if (!content) return ''
  return content
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\\n/g, '\n')
}
