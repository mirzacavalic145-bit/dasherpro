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

import { planKeyFromPriceId, isActiveSubscription, aiMonthlyLimit } from '../lib/plans.js'

test('planKeyFromPriceId maps Stripe price IDs to plan keys', () => {
  const prices = { hustler: 'price_h', pro: 'price_p', annual: 'price_a' }
  assert.equal(planKeyFromPriceId('price_a', prices), 'annual')
  assert.equal(planKeyFromPriceId('price_h', prices), 'hustler')
  assert.equal(planKeyFromPriceId('price_unknown', prices), null)
  assert.equal(planKeyFromPriceId(undefined, prices), null)
  assert.equal(planKeyFromPriceId('price_a', { annual: undefined }), null)
})

test('isActiveSubscription accepts active and trialing only', () => {
  assert.equal(isActiveSubscription({ status: 'active' }), true)
  assert.equal(isActiveSubscription({ status: 'trialing' }), true)
  assert.equal(isActiveSubscription({ status: 'past_due' }), false)
  assert.equal(isActiveSubscription(null), false)
})

test('aiMonthlyLimit is unlimited (null) only for Pro and Annual', () => {
  assert.equal(aiMonthlyLimit('pro'), null)
  assert.equal(aiMonthlyLimit('annual'), null)
})

test('aiMonthlyLimit fails closed: Hustler and any unknown plan get 10', () => {
  for (const plan of ['hustler', null, undefined, 'free', 'Pro', '']) {
    assert.equal(aiMonthlyLimit(plan), 10)
  }
})
