import io

# 1. the cleanup knows where the answer starts and where the planning resumes
p = 'lib/ai/clean.ts'
s = io.open(p, encoding='utf-8').read()

old = """/** Phrases a model uses when it starts handing over the finished text. */
const HANDOFF_MARKERS = [
  /^\\s*(?:here(?:'s| is)\\s+(?:the\\s+|a\\s+|my\\s+)?(?:final\\s+)?(?:post|version|text|output|draft|response))\\s*:?\\s*$/im,
  /^\\s*(?:final\\s+)?(?:post|output|draft|answer)\\s*:\\s*$/im,
  /^\\s*i(?:'ll| will| am going to)\\s+write\\b.*:?\\s*$/im,
  /^\\s*(?:let(?:'s| me)?\\s+)?(?:me\\s+)?draft\\b.*:?\\s*$/im,
  /^\\s*\\*\\*post:?\\*\\*\\s*$/im,
]"""

new = """/** Phrases a model uses when it starts handing over the finished text. */
const HANDOFF_MARKERS = [
  /^\\s*(?:here(?:'s| is)\\s+(?:the\\s+|a\\s+|my\\s+)?(?:final\\s+)?(?:post|version|text|output|draft|response))\\s*:?\\s*$/im,
  /^\\s*(?:final\\s+)?(?:post|output|draft|answer|string|version)\\s*:\\s*$/im,
  /^\\s*i(?:'ll| will| am going to)\\s+write\\b.*:?\\s*$/im,
  /^\\s*(?:let(?:'s| me)?\\s+)?(?:me\\s+)?draft\\b.*:?\\s*$/im,
  /^\\s*\\*\\*(?:post|draft|final answer)\\:?\\*\\*\\s*$/im,
]

/** Where a model starts planning again after the answer. */
const PLANNING_RESTART = [
  /^\\s*now\\s+count/im,
  /^\\s*count(?:ing)?\\s+characters/im,
  /^\\s*check\\s+(?:the\\s+)?characters?/im,
  /^\\s*let\\s+me\\b/im,
  /^\\s*i(?:'ll| will)\\s+(?:count|verify|check|double|make\\s+sure)/im,
  /^\\s*(?:wait|alright|okay)\\b[^:]{0,40}:/im,
  /^\\s*note\\s*:/im,
]"""

assert old in s, 'handoff markers not found'
s = s.replace(old, new)

old2 = """  for (const marker of HANDOFF_MARKERS) {
    const match = marker.exec(result)
    if (match && match.index > 0) {
      const after = result.slice(match.index + match[0].length).trim()
      if (after) result = after
      break
    }
  }

  return result.trim()"""

new2 = """  for (const marker of HANDOFF_MARKERS) {
    const match = marker.exec(result)
    if (match && match.index > 0) {
      const after = result.slice(match.index + match[0].length).trim()
      if (after) result = after
      break
    }
  }

  // The model may pick up its planning again after the answer. The post ends
  // where the planning starts.
  for (const marker of PLANNING_RESTART) {
    const match = marker.exec(result)
    if (match && match.index > 0) {
      const before = result.slice(0, match.index).trim()
      if (before) result = before
      break
    }
  }

  return result.trim()"""

assert old2 in s, 'strip body not found'
s = s.replace(old2, new2)

io.open(p, 'w', encoding='utf-8').write(s)
print('the cleanup finds the edges of the post')

# 2. a reasoning model is told to think quietly
p = 'lib/ai/generate.ts'
s = io.open(p, encoding='utf-8').read()

old3 = """      const data = await postJson(
        `${endpoint.baseUrl.replace(/\\/$/, '')}/chat/completions`,
        {
          model,
          messages: [
            ...(options.system ? [{ role: 'system', content: options.system }] : []),
            { role: 'user', content: prompt },
          ],
          ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
        },
        headers,
      )"""

new3 = """      const data = await postJson(
        `${endpoint.baseUrl.replace(/\\/$/, '')}/chat/completions`,
        {
          model,
          messages: [
            ...(options.system ? [{ role: 'system', content: options.system }] : []),
            { role: 'user', content: prompt },
          ],
          ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
          // Reasoning models should answer instead of writing out their plan.
          chat_template_kwargs: { enable_thinking: false },
        },
        headers,
      )"""

assert old3 in s, 'custom endpoint call not found'
s = s.replace(old3, new3)

io.open(p, 'w', encoding='utf-8').write(s)
print('reasoning models are told to think quietly')
