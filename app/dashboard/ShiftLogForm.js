'use client'
import { useState } from 'react'
import { getSupabase } from '../../lib/supabase'
import { validateShift, localToday } from '../../lib/shiftLog'

const EMPTY = Object.freeze({ earnings: '', miles: '', hours: '' })

/** @param {{ onAdded: (shift: object) => void }} props */
export default function ShiftLogForm({ onAdded }) {
  const [date, setDate] = useState(localToday)
  const [fields, setFields] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const setField = key => e => setFields(f => ({ ...f, [key]: e.target.value }))

  const save = async () => {
    const today = localToday()
    const check = validateShift({ date, ...fields }, today)
    if (!check.ok) { setError(check.error); return }
    setSaving(true)
    setError('')
    const { data, error: dbError } = await getSupabase()
      .from('shift_logs')
      .insert(check.shift)
      .select('id, shift_date, earnings, miles, hours')
      .single()
    setSaving(false)
    if (dbError) {
      console.error('Shift save failed:', dbError.message)
      setError('Could not save this shift. Please try again.')
      return
    }
    onAdded(data)
    setFields(EMPTY)
  }

  return (
    <div className="dash-card no-print">
      <h3>➕ Log a shift</h3>
      <p style={{ fontSize: 13, color: 'var(--gray)', marginBottom: 14, lineHeight: 1.5 }}>
        After each dash, add your total pay and miles from the Dasher app. Your yearly report builds itself.
      </p>
      <div className="shift-form-grid">
        <div className="inp-group"><label>Date</label><input type="date" value={date} max={localToday()} onChange={e => setDate(e.target.value)} /></div>
        <div className="inp-group"><label>Earnings ($)</label><input type="number" min="0" step="0.01" placeholder="e.g. 112.40" value={fields.earnings} onChange={setField('earnings')} /></div>
        <div className="inp-group"><label>Miles</label><input type="number" min="0" step="0.1" placeholder="e.g. 46" value={fields.miles} onChange={setField('miles')} /></div>
        <div className="inp-group"><label>Hours (optional)</label><input type="number" min="0" step="0.25" placeholder="e.g. 4.5" value={fields.hours} onChange={setField('hours')} /></div>
      </div>
      <button className="chat-send" style={{ marginTop: 14 }} onClick={save} disabled={saving || !fields.earnings || !fields.miles}>
        {saving ? 'Saving…' : 'Add shift'}
      </button>
      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{error}</p>}
    </div>
  )
}
