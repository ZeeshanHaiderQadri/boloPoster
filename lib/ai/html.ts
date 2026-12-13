/**
 * Posts that are built as a document rather than as plain text.
 *
 * The model writes the html, and the html is cleaned before anybody sees it:
 * a post may not run code, and it may not pull anything from the network.
 */

const BLOCKED_TAGS = ['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'style']
const ALLOWED_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub',
  'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul',
])

export function buildHtmlPrompt(topic: string, platform?: { name: string; description: string }): string {
  const target = platform?.name ?? 'a social platform'
  return [
    `Build a short, well designed html post for ${target}.`,
    '',
    `The idea: ${topic}`,
    '',
    'Rules:',
    '- one document, inline styles only, no scripts and no external stylesheets',
    '- a readable width of about 600 pixels, centred',
    '- a clear headline, a short body and a closing line',
    '- no markdown, only html',
    '- return the html and nothing else',
  ].join('\n')
}

/** Takes the dangerous parts out of a generated document. */
export function sanitizeHtml(html: string): string {
  let result = html

  // Remove the parts that run or load code.
  for (const tag of BLOCKED_TAGS) {
    result = result.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>`, 'gi'), '')
    result = result.replace(new RegExp(`<${tag}\\b[^>]*/?>`, 'gi'), '')
  }

  // Remove event handlers and javascript urls.
  result = result.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  result = result.replace(/href\s*=\s*("|')\s*javascript:[^"']*\1/gi, 'href="#"')
  result = result.replace(/src\s*=\s*("|')\s*javascript:[^"']*\1/gi, 'src=""')

  // Keep only the tags that may stay.
  result = result.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g, (match, tag: string) => {
    const name = tag.toLowerCase()
    if (!ALLOWED_TAGS.has(name)) return ''
    return match
  })

  return result.trim()
}

/** Whether the document still holds something worth showing. */
export function looksLikeHtml(html: string): boolean {
  return /<(p|h1|h2|h3|div|ul|ol|img|table|blockquote|figure)\b/i.test(html)
}
