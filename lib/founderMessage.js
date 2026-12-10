// Validation for "Message the founder": shared by the API route and the UI.

export const MAX_MESSAGE_LENGTH = 2000
export const MAX_MESSAGES_PER_DAY = 5

/** @param {unknown} raw @returns {{ok: true, message: string} | {ok: false, error: string}} */
export function validateFounderMessage(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Message is required.' }
  // Postgres rejects NUL characters in text
  const message = raw.replace(/\u0000/g, '').trim()
  if (!message) return { ok: false, error: 'Message is required.' }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, error: `Message must be ${MAX_MESSAGE_LENGTH} characters or less.` }
  }
  return { ok: true, message }
}

/** @param {unknown} value @returns {string} */
export function escapeHtml(value) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
