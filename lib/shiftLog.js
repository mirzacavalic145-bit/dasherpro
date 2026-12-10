// Validation for shift log entries. Limits match the shift_logs table checks.

export const SHIFT_LIMITS = Object.freeze({
  earnings: 100000,
  miles: 2000,
  hours: 24,
  earliestYear: 2000,
})

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isRealDate(s) {
  if (!DATE_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

function parseAmount(raw, max, label, { optional = false } = {}) {
  if (raw === '' || raw === null || raw === undefined) {
    return optional ? { ok: true, value: null } : { ok: false, error: `${label} is required.` }
  }
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: `${label} must be a positive number.` }
  if (n > max) return { ok: false, error: `${label} looks too high (max ${max}).` }
  return { ok: true, value: Math.round(n * 100) / 100 }
}

/**
 * @param {{date: string, earnings: unknown, miles: unknown, hours?: unknown}} input
 * @param {string} today  YYYY-MM-DD in the user's local time
 */
export function validateShift(input, today) {
  const date = String(input.date ?? '')
  if (!isRealDate(date)) return { ok: false, error: 'Pick a valid date.' }
  if (date > today) return { ok: false, error: "Date can't be in the future." }
  if (Number(date.slice(0, 4)) < SHIFT_LIMITS.earliestYear) return { ok: false, error: 'Date is too far in the past.' }

  const earnings = parseAmount(input.earnings, SHIFT_LIMITS.earnings, 'Earnings')
  if (!earnings.ok) return earnings
  const miles = parseAmount(input.miles, SHIFT_LIMITS.miles, 'Miles')
  if (!miles.ok) return miles
  const hours = parseAmount(input.hours, SHIFT_LIMITS.hours, 'Hours', { optional: true })
  if (!hours.ok) return hours

  return {
    ok: true,
    shift: { shift_date: date, earnings: earnings.value, miles: miles.value, hours: hours.value },
  }
}

/** Today's date as YYYY-MM-DD in local time. */
export function localToday() {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
