/**
 * Shown in place of a Pro Annual perk when the user is on another plan.
 * @param {{ title: string, pitch: string, onUpgrade?: () => void, upgradeError?: string }} props
 */
export default function AnnualLockedCard({ title, pitch, onUpgrade, upgradeError }) {
  return (
    <div className="dash-card" style={{ textAlign: 'center', padding: '36px 24px' }}>
      <div style={{ fontSize: 30, marginBottom: 10 }} aria-hidden="true">🔒</div>
      <h3 style={{ justifyContent: 'center' }}>{title}</h3>
      <p style={{ fontSize: 13, color: 'var(--gray)', lineHeight: 1.6, maxWidth: 420, margin: '0 auto 10px' }}>{pitch}</p>
      <p style={{ fontSize: 12, color: 'var(--green-dark)', fontWeight: 600, marginBottom: onUpgrade ? 16 : 0 }}>Included with Pro Annual · $99/year</p>
      {onUpgrade && <button className="chat-send" onClick={onUpgrade}>Switch to Pro Annual →</button>}
      {upgradeError && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{upgradeError}</p>}
    </div>
  )
}
