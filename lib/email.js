// Server-only: sends email through Resend's HTTP API (https://resend.com).
// Needs RESEND_API_KEY and FOUNDER_EMAIL. RESEND_FROM is optional.

import { escapeHtml } from './founderMessage.js'

const RESEND_URL = 'https://api.resend.com/emails'
const DEFAULT_FROM = 'DasherPro <onboarding@resend.dev>'
const REQUEST_TIMEOUT_MS = 8000

/**
 * Emails the founder a member's message. Reply-To is the member, so hitting
 * "Reply" answers them directly.
 * @returns {Promise<{sent: boolean, reason?: string}>}
 */
export async function sendFounderMessageEmail({ memberEmail, emailVerified, memberNumber, city, message }) {
  const apiKey = process.env.RESEND_API_KEY
  const to = process.env.FOUNDER_EMAIL
  if (!apiKey || !to) {
    return { sent: false, reason: 'RESEND_API_KEY or FOUNDER_EMAIL not set' }
  }

  const who = memberNumber ? `Founding member ${memberNumber}` : 'Annual member'
  const verifiedNote = emailVerified ? 'email verified' : 'EMAIL NOT VERIFIED: check before replying'
  const html = `
    <div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#111">
      <p style="margin:0 0 4px"><strong>${escapeHtml(who)}</strong> · ${escapeHtml(memberEmail)} (${escapeHtml(verifiedNote)})</p>
      <p style="margin:0 0 16px;color:#666">City: ${escapeHtml(city || 'not set')}</p>
      <div style="white-space:pre-wrap;padding:14px 16px;background:#f4f4f2;border-radius:10px">${escapeHtml(message)}</div>
      <p style="margin:16px 0 0;color:#666;font-size:13px">Reply to this email to answer them directly.</p>
    </div>`

  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      from: process.env.RESEND_FROM || DEFAULT_FROM,
      to: [to],
      reply_to: memberEmail || undefined,
      subject: `DasherPro: message from ${who}`,
      html,
      text: `${who} (${memberEmail}, ${verifiedNote})\nCity: ${city || 'not set'}\n\n${message}`,
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    return { sent: false, reason: `Resend ${res.status}: ${detail.slice(0, 200)}` }
  }
  return { sent: true }
}
