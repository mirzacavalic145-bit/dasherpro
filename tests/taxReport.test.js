import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mileageRateFor, buildYearReport, reportToCsv } from '../lib/taxReport.js'

test('mileageRateFor returns the IRS rate for known years', () => {
  assert.equal(mileageRateFor(2024), 0.67)
  assert.equal(mileageRateFor(2025), 0.7)
})

test('mileageRateFor falls back to the latest known rate for future years', () => {
  const latest = mileageRateFor(2026)
  assert.equal(mileageRateFor(2031), latest)
})

test('mileageRateFor falls back to the earliest known rate for old years', () => {
  assert.equal(mileageRateFor(1999), mileageRateFor(2023))
})

test('buildYearReport sums shifts by month and ignores other years', () => {
  const shifts = [
    { shift_date: '2025-01-03', earnings: '100.50', miles: '40', hours: '4' },
    { shift_date: '2025-01-20', earnings: 50, miles: 10.5, hours: null },
    { shift_date: '2025-03-09', earnings: 200, miles: 100, hours: 6 },
    { shift_date: '2024-12-31', earnings: 999, miles: 999, hours: 9 },
  ]
  const r = buildYearReport(shifts, 2025)

  assert.equal(r.year, 2025)
  assert.equal(r.rate, 0.7)
  assert.equal(r.months.length, 12)
  assert.deepEqual(
    { ...r.months[0], label: undefined },
    { month: 1, label: undefined, shifts: 2, earnings: 150.5, miles: 50.5, hours: 4, deduction: 35.35 }
  )
  assert.equal(r.months[1].shifts, 0)
  assert.equal(r.months[2].earnings, 200)

  assert.equal(r.totals.shifts, 3)
  assert.equal(r.totals.earnings, 350.5)
  assert.equal(r.totals.miles, 150.5)
  assert.equal(r.totals.hours, 10)
  assert.equal(r.totals.deduction, 105.35)
  assert.equal(r.totals.taxable, 245.15)
  assert.equal(r.totals.setAside, 68.64)
})

test('buildYearReport never reports negative taxable income', () => {
  const r = buildYearReport([{ shift_date: '2025-05-01', earnings: 10, miles: 100, hours: 1 }], 2025)
  assert.equal(r.totals.taxable, 0)
  assert.equal(r.totals.setAside, 0)
})

test('buildYearReport handles no shifts', () => {
  const r = buildYearReport([], 2025)
  assert.equal(r.totals.shifts, 0)
  assert.equal(r.totals.earnings, 0)
})

test('buildYearReport does not mutate its input', () => {
  const shifts = Object.freeze([Object.freeze({ shift_date: '2025-02-02', earnings: 5, miles: 1, hours: 1 })])
  assert.doesNotThrow(() => buildYearReport(shifts, 2025))
})

test('reportToCsv has a header, 12 month rows, a total row and the summary', () => {
  const r = buildYearReport([{ shift_date: '2025-01-03', earnings: 100, miles: 10, hours: 2 }], 2025)
  const lines = reportToCsv(r).trim().split('\n')
  assert.equal(lines[0], 'Month,Shifts,Earnings ($),Miles,Hours,Mileage deduction ($)')
  assert.equal(lines[1], 'January,1,100.00,10.0,2.0,7.00')
  assert.equal(lines[13], 'Total,1,100.00,10.0,2.0,7.00')
  assert.ok(lines.some(l => l.startsWith('IRS mileage rate,0.700')))
  assert.ok(lines.some(l => l.startsWith('Suggested set-aside (28%),26.04')))
})
