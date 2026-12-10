import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateFounderMessage, escapeHtml, MAX_MESSAGE_LENGTH } from '../lib/founderMessage.js'

test('accepts a normal message and trims it', () => {
  assert.deepEqual(validateFounderMessage('  Love the app!  '), { ok: true, message: 'Love the app!' })
})

test('rejects empty, blank and non-string messages', () => {
  for (const bad of ['', '   ', null, undefined, 42, {}]) {
    assert.equal(validateFounderMessage(bad).ok, false)
  }
})

test('rejects messages over the limit', () => {
  const r = validateFounderMessage('a'.repeat(MAX_MESSAGE_LENGTH + 1))
  assert.equal(r.ok, false)
  assert.match(r.error, /2000/)
})

test('accepts a message exactly at the limit', () => {
  assert.equal(validateFounderMessage('a'.repeat(MAX_MESSAGE_LENGTH)).ok, true)
})

test('escapeHtml neutralises markup', () => {
  assert.equal(escapeHtml(`<script>"x" & 'y'</script>`), '&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;')
  assert.equal(escapeHtml(null), '')
})

test('strips NUL characters that Postgres would reject', () => {
  assert.deepEqual(validateFounderMessage('hi\u0000 there'), { ok: true, message: 'hi there' })
  assert.equal(validateFounderMessage('\u0000\u0000').ok, false)
})
