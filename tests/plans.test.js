import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isAnnualMember, planLabel, formatFoundingNumber } from '../lib/plans.js'

test('isAnnualMember is true only for an active or trialing annual plan', () => {
  assert.equal(isAnnualMember({ plan: 'annual', status: 'active' }), true)
  assert.equal(isAnnualMember({ plan: 'annual', status: 'trialing' }), true)
  assert.equal(isAnnualMember({ plan: 'annual', status: 'cancelled' }), false)
  assert.equal(isAnnualMember({ plan: 'pro', status: 'active' }), false)
  assert.equal(isAnnualMember(null), false)
})

test('planLabel returns the display name for each plan', () => {
  assert.equal(planLabel('hustler').name, 'Hustler')
  assert.equal(planLabel('pro').name, 'Pro Dasher')
  assert.equal(planLabel('annual').name, 'Pro Annual')
})

test('planLabel falls back safely for unknown plans', () => {
  assert.equal(planLabel('mystery').name, 'Member')
  assert.equal(planLabel(undefined).name, 'Member')
})

test('formatFoundingNumber pads small numbers', () => {
  assert.equal(formatFoundingNumber(7), '#007')
  assert.equal(formatFoundingNumber(1234), '#1234')
  assert.equal(formatFoundingNumber(null), '')
})
