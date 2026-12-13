import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { looksLikeReasoning, stripReasoning } from '../lib/ai/clean'

describe('reasoning that leaked into the answer', () => {
  it('takes a think block out', () => {
    const answer = '<think>the model planned for a while</think>\nHere is the post.'
    assert.equal(stripReasoning(answer), 'Here is the post.')
  })

  it('takes an open think block out', () => {
    assert.equal(stripReasoning('<think>still planning and never finished'), '')
  })

  it('takes the planning away when the handover is marked', () => {
    const answer = [
      'We need to write a post about launches. Let me count the characters.',
      '',
      "I'll write something like:",
      '🚀 Our new engine is live.',
    ].join('\n')
    assert.equal(stripReasoning(answer), '🚀 Our new engine is live.')
  })

  it('knows when the answer is still planning', () => {
    const planning = [
      'We need to write a post for Telegram. Must be under 4096 characters.',
      'Check character count. Let us count roughly.',
      'String:',
    ].join('\n')
    assert.equal(looksLikeReasoning(planning), true)
  })

  it('does not call a finished post planning', () => {
    const post = '🚀 Today’s top Hacker News highlights: Rust 2024 release notes, quantum computing, and open source security tools.'
    assert.equal(looksLikeReasoning(post), false)
  })

  it('keeps a post that merely contains the word post', () => {
    const post = 'Our new release is out. Read the full post on the blog.'
    assert.equal(looksLikeReasoning(post), false)
    assert.equal(stripReasoning(post), post)
  })
})
