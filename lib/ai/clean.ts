/**
 * Reasoning models answer with their planning first and the answer after it.
 * A post must be the text, so the planning is taken out before it is shown
 * or published.
 */

const THINK_BLOCK = /<think>[\s\S]*?<\/think>/gi
const THINK_BLOCK_OPEN = /<think>[\s\S]*$/i

/** Phrases a model uses when it starts handing over the finished text. */
const HANDOFF_MARKERS = [
  /^\s*(?:here(?:'s| is)\s+(?:the\s+|a\s+|my\s+)?(?:final\s+)?(?:post|version|text|output|draft|response))\s*:?\s*$/im,
  /^\s*(?:final\s+)?(?:post|output|draft|answer|string|version)\s*:\s*$/im,
  /^\s*i(?:'ll| will| am going to)\s+write\b.*:?\s*$/im,
  /^\s*(?:let(?:'s| us| me)?\s+)?(?:me\s+)?draft\b.*:?\s*$/im,
  /^\s*\*\*(?:post|draft|final answer)\:?\*\*\s*$/im,
]

/** Where a model starts planning again after the answer. */
const PLANNING_RESTART = [
  /^\s*now\s+count/im,
  /^\s*count(?:ing)?\s+characters/im,
  /^\s*check\s+(?:the\s+)?characters?/im,
  /^\s*let\s+me\b/im,
  /^\s*i(?:'ll| will)\s+(?:count|verify|check|double|make\s+sure)/im,
  /^\s*(?:wait|alright|okay)\b[^:]{0,40}:/im,
  /^\s*note\s*:/im,
  /^\s*sum\b/im,
  /^\s*total\b/im,
  /^\s*character\s+count\b/im,
]

/** Words that only appear while a model is still planning. */
const PLANNING_WORDS = [
  'let me count',
  'let us count',
  "let's count",
  'i will count',
  "i'll count",
  'let me draft',
  "i'll draft",
  'let me write',
  "i'll write",
  'thinking process',
  'step 1',
  'first, i',
  'next, i',
  'finally, i',
  'character count',
  'count characters',
  'output format:',
  'hard limit:',
  'purpose:',
  'constraints:',
  'we need to write',
  'i need to write',
  'the prompt says',
  'must be under',
  'no preamble',
]

export function stripReasoning(text: string): string {
  let result = text
    .replace(THINK_BLOCK, '')
    .replace(THINK_BLOCK_OPEN, '')
    // A model that counts the characters leaves the count behind.
    .replace(/[ \t]*~\d{1,5}[ \t]*$/gm, '')
    .trim()

  // The answer starts where the model hands it over.
  for (const marker of HANDOFF_MARKERS) {
    const match = marker.exec(result)
    if (match && match.index > 0) {
      const after = result.slice(match.index + match[0].length).trim()
      if (after) result = after
      break
    }
  }

  // And it ends where the model picks up its planning again.
  for (const marker of PLANNING_RESTART) {
    const match = marker.exec(result)
    if (match && match.index > 0) {
      const before = result.slice(0, match.index).trim()
      if (before) result = before
      break
    }
  }

  return result.trim()
}

/** Whether the answer is still the planning of the model. */
export function looksLikeReasoning(text: string): boolean {
  const lower = text.toLowerCase()
  if (!lower.trim()) return true

  const markers = PLANNING_WORDS.filter((word) => lower.includes(word)).length
  const hasPostMarker = HANDOFF_MARKERS.some((marker) => marker.test(text))

  // A handover marker only settles it when the answer is not full of planning.
  if (hasPostMarker && markers < 3) return false
  return markers >= 2
}
