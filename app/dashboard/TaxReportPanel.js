'use client'
import { useEffect, useMemo, useState } from 'react'
import { getSupabase } from '../../lib/supabase'
import { buildYearReport, reportToCsv, SET_ASIDE_RATE } from '../../lib/taxReport'
import ShiftLogForm from './ShiftLogForm'

// Supabase returns at most 1000 rows per request, so read the year in pages
const PAGE_SIZE = 1000
const MAX_PAGES = 10
const YEARS_SHOWN = 3
const NO_ROWS = Object.freeze([])
const RECENT_SHIFTS_SHOWN = 15

const money = n => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function downloadCsv(report) {
  const blob = new Blob([reportToCsv(report)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `dasherpro-tax-report-${report.year}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function fetchYearShifts(year) {
  const pages = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE
    const { data, error } = await getSupabase()
      .from('shift_logs')
      .select('id, shift_date, earnings, miles, hours')
      .gte('shift_date', `${year}-01-01`)
      .lte('shift_date', `${year}-12-31`)
      .order('shift_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    pages.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) break
  }
  return pages
}

export default function TaxReportPanel() {
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: YEARS_SHOWN }, (_, i) => thisYear - i)
  const [year, setYear] = useState(thisYear)
  // Rows are stored with the year they belong to, so a slow response for one
  // year can never be shown or exported as another year's report.
  const [loaded, setLoaded] = useState({ year: null, rows: [] })
  const [reloadKey, setReloadKey] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setError('')
    fetchYearShifts(year)
      .then(rows => { if (!cancelled) setLoaded({ year, rows }) })
      .catch(err => {
        console.error('Shift load failed:', err.message)
        if (!cancelled) {
          setError('Could not load your shifts. Please refresh.')
          setLoaded({ year, rows: [] })
        }
      })
    return () => { cancelled = true }
  }, [year, reloadKey])

  const loading = loaded.year !== year
  const shifts = loading ? NO_ROWS : loaded.rows
  const report = useMemo(() => buildYearReport(shifts, year), [shifts, year])

  // Re-fetch after adding so the list and totals always match the database
  const onAdded = () => setReloadKey(k => k + 1)

  const remove = async id => {
    if (!window.confirm('Delete this shift from your log?')) return
    const { error: dbError } = await getSupabase().from('shift_logs').delete().eq('id', id)
    if (dbError) { setError('Could not delete that shift.'); return }
    setLoaded(prev => ({ ...prev, rows: prev.rows.filter(s => s.id !== id) }))
  }

  const { totals } = report

  return (
    <>
      <ShiftLogForm onAdded={onAdded} />

      <div className="dash-card print-area">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <h3 style={{ margin: 0 }}>🧾 {year} tax report</h3>
          <div className="no-print" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {years.map(y => (
              <button key={y} className="qbtn" onClick={() => setYear(y)}
                style={y === year ? { background: 'var(--black)', color: 'var(--white)', borderColor: 'var(--black)' } : undefined}>{y}</button>
            ))}
          </div>
        </div>

        {error && <div className="warn-box" style={{ marginBottom: 14 }}>{error}</div>}

        <div className="report-totals">
          {[
            ['Total earnings', money(totals.earnings), '', `${totals.shifts} shifts logged`],
            ['Business miles', totals.miles.toLocaleString('en-US'), '', `${totals.hours} hours`],
            ['Mileage deduction', money(totals.deduction), 'clr-green', `At $${report.rate}/mile (IRS ${year})`],
            [`Set aside (${Math.round(SET_ASIDE_RATE * 100)}%)`, money(totals.setAside), 'clr-red', `On ${money(totals.taxable)} taxable`],
          ].map(([label, val, cls, note]) => (
            <div key={label} style={{ background: 'var(--gray-light)', borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 12, color: 'var(--gray)', marginBottom: 6 }}>{label}</div>
              <div className={`metric-val ${cls}`} style={{ fontSize: 22 }}>{val}</div>
              <div style={{ fontSize: 11, color: 'var(--gray)', marginTop: 4 }}>{note}</div>
            </div>
          ))}
        </div>

        <div style={{ overflowX: 'auto', marginTop: 18 }}>
          <table className="report-table">
            <thead><tr><th>Month</th><th>Shifts</th><th>Earnings</th><th>Miles</th><th>Deduction</th></tr></thead>
            <tbody>
              {report.months.map(m => (
                <tr key={m.month} className={m.shifts ? '' : 'report-empty'}>
                  <td>{m.label}</td><td>{m.shifts}</td><td>{money(m.earnings)}</td><td>{m.miles}</td><td>{money(m.deduction)}</td>
                </tr>
              ))}
              <tr className="report-total-row">
                <td>Total</td><td>{totals.shifts}</td><td>{money(totals.earnings)}</td><td>{totals.miles}</td><td>{money(totals.deduction)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
          <button className="chat-send" onClick={() => downloadCsv(report)} disabled={loading}>⬇ Download spreadsheet</button>
          <button className="qbtn" onClick={() => window.print()} disabled={loading}>🖨 Save as PDF</button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--gray)', marginTop: 12, lineHeight: 1.5 }}>
          Estimates only, not tax advice. Give this report to your tax preparer or use it for Schedule C (line 9: car and truck expenses).
        </p>
      </div>

      <div className="dash-card no-print">
        <h3>📋 Recent shifts in {year}</h3>
        {loading && <div className="loading-shimmer" style={{ width: '80%' }} />}
        {!loading && shifts.length === 0 && <p style={{ fontSize: 13, color: 'var(--gray)' }}>No shifts logged for {year} yet.</p>}
        {shifts.slice(0, RECENT_SHIFTS_SHOWN).map(s => (
          <div key={s.id} className="shift-row">
            <span style={{ minWidth: 92 }}>{s.shift_date}</span>
            <span style={{ fontWeight: 600 }}>{money(Number(s.earnings))}</span>
            <span style={{ color: 'var(--gray)' }}>{Number(s.miles)} mi{s.hours ? ` · ${Number(s.hours)} h` : ''}</span>
            <button className="shift-del" onClick={() => remove(s.id)} aria-label={`Delete shift on ${s.shift_date}`}>✕</button>
          </div>
        ))}
        {shifts.length > RECENT_SHIFTS_SHOWN && (
          <p style={{ fontSize: 12, color: 'var(--gray)', marginTop: 8 }}>+ {shifts.length - RECENT_SHIFTS_SHOWN} older shifts included in the report</p>
        )}
      </div>
    </>
  )
}
