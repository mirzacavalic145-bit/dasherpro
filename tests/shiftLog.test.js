import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateShift } from '../lib/shiftLog.js'

const TODAY = '2026-12-10'

test('accepts a valid shift and converts numbers', () => {
  assert.deepEqual(
    validateShift({ date: '2026-12-09', earnings: '120.50', miles: '48', hours: '5.5' }, TODAY),
    { ok: true, shift: { shift_date: '2026-12-09', earnings: 120.5, miles: 48, hours: 5.5 } }
  )
})

test('hours are optional', () => {
  const r = validateShift({ date: TODAY, earnings: '10', miles: '2', hours: '' }, TODAY)
  assert.equal(r.ok, true)
  assert.equal(r.shift.hours, null)
})

test('rejects bad or future dates', () => {
  assert.equal(validateShift({ date: '12/09/2026', earnings: 1, miles: 1 }, TODAY).ok, false)
  assert.equal(validateShift({ date: '2026-02-30', earnings: 1, miles: 1 }, TODAY).ok, false)
  assert.equal(validateShift({ date: '2026-12-11', earnings: 1, miles: 1 }, TODAY).ok, false)
  assert.equal(validateShift({ date: '1999-01-01', earnings: 1, miles: 1 }, TODAY).ok, false)
})

test('rejects missing, negative or absurd amounts', () => {
  assert.equal(validateShift({ date: TODAY, earnings: '', miles: 1 }, TODAY).ok, false)
  assert.equal(validateShift({ date: TODAY, earnings: -5, miles: 1 }, TODAY).ok, false)
  assert.equal(validateShift({ date: TODAY, earnings: 5, miles: 5000 }, TODAY).ok, false)
  assert.equal(validateShift({ date: TODAY, earnings: 5, miles: 1, hours: 30 }, TODAY).ok, false)
  assert.equal(validateShift({ date: TODAY, earnings: 'abc', miles: 1 }, TODAY).ok, false)
})
