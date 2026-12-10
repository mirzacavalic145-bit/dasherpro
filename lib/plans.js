// Plan info that is safe to load in the browser (lib/stripe.js is server-only).

export const ACTIVE_STATUSES = Object.freeze(['active', 'trialing'])

const PLAN_LABELS = Object.freeze({
  hustler: Object.freeze({ name: 'Hustler', desc: '10 AI queries/mo · Your city' }),
  pro: Object.freeze({ name: 'Pro Dasher', desc: 'Unlimited AI · All cities' }),
  annual: Object.freeze({ name: 'Pro Annual', desc: 'All Pro features + founder perks' }),
})

const FALLBACK_LABEL = Object.freeze({ name: 'Member', desc: 'DasherPro' })

/** @param {{plan?: string, status?: string} | null | undefined} sub */
export function isAnnualMember(sub) {
  return Boolean(sub) && sub.plan === 'annual' && ACTIVE_STATUSES.includes(sub.status)
}

/** @param {string | undefined} plan */
export function planLabel(plan) {
  return PLAN_LABELS[plan] ?? FALLBACK_LABEL
}

/** @param {number | null | undefined} n */
export function formatFoundingNumber(n) {
  if (!Number.isFinite(Number(n)) || n === null) return ''
  return `#${String(n).padStart(3, '0')}`
}

// AI coach questions per calendar month. Only these plans are unlimited;
// Hustler and any unknown/missing plan get the limit (fails closed).
const UNLIMITED_AI_PLANS = Object.freeze(['pro', 'annual'])
const DEFAULT_AI_MONTHLY_LIMIT = 10

/** @param {{status?: string} | null | undefined} sub */
export function isActiveSubscription(sub) {
  return Boolean(sub) && ACTIVE_STATUSES.includes(sub.status)
}

/** @param {string | null | undefined} plan @returns {number | null} */
export function aiMonthlyLimit(plan) {
  return UNLIMITED_AI_PLANS.includes(plan) ? null : DEFAULT_AI_MONTHLY_LIMIT
}

/**
 * @param {string | null | undefined} priceId
 * @param {Record<string, string | undefined>} pricesByPlan  e.g. { pro: 'price_123' }
 * @returns {string | null}
 */
export function planKeyFromPriceId(priceId, pricesByPlan) {
  if (!priceId) return null
  const match = Object.entries(pricesByPlan).find(([, id]) => id && id === priceId)
  return match ? match[0] : null
}
