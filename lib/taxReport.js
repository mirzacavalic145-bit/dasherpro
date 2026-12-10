// Yearly tax report: pure functions, safe to use in the browser and in tests.

// IRS standard mileage rates for business use ($/mile).
// Add the new year here each December when the IRS announces it.
export const IRS_MILEAGE_RATES = Object.freeze({
  2023: 0.655,
  2024: 0.67,
  2025: 0.70,
  2026: 0.725,
})

// Same rough self-employment + federal estimate the Tax tracker uses.
export const SET_ASIDE_RATE = 0.28

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const KNOWN_YEARS = Object.keys(IRS_MILEAGE_RATES).map(Number).sort((a, b) => a - b)

const round2 = n => Math.round(n * 100) / 100
const toNum = v => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** @param {number} year @returns {number} */
export function mileageRateFor(year) {
  if (IRS_MILEAGE_RATES[year] !== undefined) return IRS_MILEAGE_RATES[year]
  const fallbackYear = year < KNOWN_YEARS[0]
    ? KNOWN_YEARS[0]
    : KNOWN_YEARS.filter(y => y <= year).at(-1)
  return IRS_MILEAGE_RATES[fallbackYear]
}

/**
 * @param {Array<{shift_date: string, earnings: number|string, miles: number|string, hours?: number|string|null}>} shifts
 * @param {number} year
 */
export function buildYearReport(shifts, year) {
  const rate = mileageRateFor(year)
  const prefix = `${year}-`

  const months = MONTH_NAMES.map((label, i) => {
    const monthKey = `${prefix}${String(i + 1).padStart(2, '0')}`
    const inMonth = shifts.filter(s => String(s.shift_date).startsWith(monthKey))
    const miles = round2(inMonth.reduce((sum, s) => sum + toNum(s.miles), 0))
    return {
      month: i + 1,
      label,
      shifts: inMonth.length,
      earnings: round2(inMonth.reduce((sum, s) => sum + toNum(s.earnings), 0)),
      miles,
      hours: round2(inMonth.reduce((sum, s) => sum + toNum(s.hours), 0)),
      deduction: round2(miles * rate),
    }
  })

  const sum = key => round2(months.reduce((total, m) => total + m[key], 0))
  const earnings = sum('earnings')
  const miles = sum('miles')
  const deduction = round2(miles * rate)
  const taxable = round2(Math.max(0, earnings - deduction))

  return {
    year,
    rate,
    months,
    totals: {
      shifts: months.reduce((total, m) => total + m.shifts, 0),
      earnings,
      miles,
      hours: sum('hours'),
      deduction,
      taxable,
      setAside: round2(taxable * SET_ASIDE_RATE),
    },
  }
}

const csvCell = v => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csvRow = cells => cells.map(csvCell).join(',')

/** @param {ReturnType<typeof buildYearReport>} report @returns {string} */
export function reportToCsv(report) {
  const { months, totals, rate, year } = report
  const row = (label, m) => csvRow([
    label, m.shifts, m.earnings.toFixed(2), m.miles.toFixed(1), m.hours.toFixed(1), m.deduction.toFixed(2),
  ])

  const lines = [
    csvRow(['Month', 'Shifts', 'Earnings ($)', 'Miles', 'Hours', 'Mileage deduction ($)']),
    ...months.map(m => row(m.label, m)),
    row('Total', totals),
    '',
    csvRow(['Tax year', year]),
    csvRow(['IRS mileage rate', rate.toFixed(3)]),
    csvRow(['Taxable income after mileage', totals.taxable.toFixed(2)]),
    csvRow([`Suggested set-aside (${Math.round(SET_ASIDE_RATE * 100)}%)`, totals.setAside.toFixed(2)]),
    csvRow(['Estimates only. Confirm with a tax professional.']),
  ]
  return lines.join('\n') + '\n'
}
