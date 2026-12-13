import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildHtmlPrompt, looksLikeHtml, sanitizeHtml } from '../lib/ai/html'
import { toDraftContract } from '../lib/drafts'
import { STUDIO_TEMPLATES, TEMPLATE_CATEGORIES, templatesByCategory } from '../lib/studio/templates'

describe('html posts', () => {
  it('takes scripts and handlers out', () => {
    const html = '<div onclick="steal()"><script>alert(1)</script><p>Hello</p></div>'
    const clean = sanitizeHtml(html)
    assert.ok(!clean.includes('script'), clean)
    assert.ok(!clean.includes('onclick'), clean)
    assert.ok(clean.includes('Hello'), clean)
  })

  it('keeps the tags a post may use', () => {
    const html = '<h2>Title</h2><p>Body</p><ul><li>One</li></ul>'
    const clean = sanitizeHtml(html)
    assert.ok(clean.includes('<h2>'), clean)
    assert.ok(clean.includes('<li>'), clean)
  })

  it('takes javascript urls out', () => {
    const clean = sanitizeHtml('<a href="javascript:alert(1)">click</a>')
    assert.ok(!clean.includes('javascript:'), clean)
  })

  it('knows a document from a fragment', () => {
    assert.equal(looksLikeHtml('<p>Hello</p>'), true)
    assert.equal(looksLikeHtml('just words'), false)
  })

  it('asks for a document and nothing else', () => {
    const prompt = buildHtmlPrompt('a launch', { name: 'Telegram', description: 'posts' })
    assert.ok(prompt.includes('a launch'))
    assert.ok(prompt.includes('Telegram'))
  })
})

describe('studio templates', () => {
  it('gives every template a category, a prompt and a preview', () => {
    for (const template of STUDIO_TEMPLATES) {
      assert.ok(template.id.length > 0)
      assert.ok(TEMPLATE_CATEGORIES.includes(template.category as never), `${template.id} has no known category`)
      assert.ok(template.prompt.length > 20, `${template.id} has no prompt`)
      assert.ok(template.preview.mark.length > 0, `${template.id} has no preview mark`)
    }
  })

  it('never repeats an id', () => {
    const ids = STUDIO_TEMPLATES.map((template) => template.id)
    assert.equal(new Set(ids).size, ids.length)
  })

  it('fills every category', () => {
    const groups = templatesByCategory()
    assert.equal(groups.length, TEMPLATE_CATEGORIES.length)
    for (const group of groups) {
      assert.ok(group.templates.length > 0, `${group.category} is empty`)
    }
  })
})

describe('drafts', () => {
  it('reads the stored values', () => {
    const draft = toDraftContract({
      id: 'draft-1',
      title: null,
      content: 'A post',
      mode: 'post',
      html: null,
      imageUrl: null,
      tone: 'professional',
      platforms: '["telegram"]',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-02T00:00:00Z'),
    })
    assert.equal(draft.mode, 'post')
    assert.deepEqual(draft.platforms, ['telegram'])
    assert.equal(draft.tone, 'professional')
  })

  it('falls back to the post mode when the stored one is unknown', () => {
    const draft = toDraftContract({
      id: 'draft-2',
      title: null,
      content: '',
      mode: 'nonsense',
      html: null,
      imageUrl: null,
      tone: null,
      platforms: '[]',
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    assert.equal(draft.mode, 'post')
  })
})
