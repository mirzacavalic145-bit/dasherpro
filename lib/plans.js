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
