import DOMPurify from 'dompurify'

const COLOR_ALLOWLIST = new Set(['red', 'blue', 'green', 'orange', 'black', 'gray', 'grey', 'purple', 'teal'])

export function sanitize(html: string): string {
  if (!html) return ''
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'strong', 'i', 'em', 'u', 'br', 'span', 'div', 'p', 'ul', 'ol', 'li'],
    ALLOWED_ATTR: ['style'],
  })
}

export function htmlToText(html: string): string {
  if (!html) return ''
  const clean = DOMPurify.sanitize(html, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] })
  return clean.replace(/&nbsp;/g, ' ').trim()
}

export function parseFlowState(html: string): { text: string; color: string | null } {
  if (!html) return { text: '', color: null }

  // Extract text content
  const text = htmlToText(html)

  // Look for color in style attribute
  let color: string | null = null
  const styleMatch = html.match(/style=['"]([^'"]+)['"]/i)
  if (styleMatch?.[1]) {
    const styleStr = styleMatch[1]
    const colorMatch = styleStr.match(/color\s*:\s*([^;]+)/i)
    if (colorMatch?.[1]) {
      const rawColor = colorMatch[1].trim().toLowerCase()
      if (COLOR_ALLOWLIST.has(rawColor) || /^#([0-9a-f]{3}){1,2}$/i.test(rawColor)) {
        color = rawColor
      }
    }
  }

  return { text, color }
}
