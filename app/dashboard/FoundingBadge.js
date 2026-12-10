import { formatFoundingNumber } from '../../lib/plans'

/**
 * Gold "★ FOUNDING MEMBER #007" pill for Pro Annual members.
 * @param {{ number: number | null, variant?: 'dark' | 'light' }} props
 */
export default function FoundingBadge({ number, variant = 'dark' }) {
  if (!number) return null
  return (
    <span className={`founder-badge founder-badge-${variant}`} title={`Founding member ${formatFoundingNumber(number)}`}>
      <span aria-hidden="true">★</span>
      Founding member
      <span className="founder-badge-num">{formatFoundingNumber(number)}</span>
    </span>
  )
}
