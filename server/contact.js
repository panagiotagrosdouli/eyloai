import { applyCors, isAllowedBrowserOrigin } from '../src/lib/api-cors.mjs';
import { consumeContactQuota } from './discovery-rate-limit.mjs';
const MAX_BODY_BYTES = 12000;
const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const clean = (value, max) => String(value || '').trim().slice(0, max);
const htmlEscape = value => value.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

export function createContactHandler({ consumeQuota = consumeContactQuota } = {}) {
return async function handler(req, res) {
  if (applyCors(req, res, ["POST"])) return;
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!isAllowedBrowserOrigin(origin, host)) {
    return res.status(403).json({ error: 'Invalid request origin.' });
  }
  const rawSize = Number(req.headers['content-length'] || 0);
  if (rawSize > MAX_BODY_BYTES) return res.status(413).json({ error: 'Request too large.' });
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  if (body.website) return res.status(200).json({ ok: true });
  const name = clean(body.name, 100);
  const email = clean(body.email, 200);
  const interest = clean(body.interest, 80);
  const message = clean(body.message, 2400);
  if (name.length < 2 || !validEmail(email) || !['Research & Evidence', 'AI & Engineering', 'Design & Partnerships', 'Other'].includes(interest) || message.length < 20) {
    return res.status(400).json({ error: 'Please complete all fields with valid information.' });
  }
  if (process.env.CONTACT_PUBLIC_ENABLED !== '1' || !process.env.RESEND_API_KEY || !process.env.CONTACT_TO_EMAIL || !process.env.RESEND_FROM_EMAIL) {
    return res.status(503).json({ error: 'The contact form is currently unavailable. Please try again later.' });
  }
  // Do not call the mail provider when the shared limiter cannot be verified.
  let quota;
  try { quota = await consumeQuota(req); } catch { quota = null; }
  if (quota?.status !== 'available' || typeof quota.allowed !== 'boolean') {
    return res.status(503).json({ error: 'The contact form is currently unavailable. Please try again later.' });
  }
  if (!quota.allowed) {
    res.setHeader('Retry-After', String(Math.max(1, quota.retryAfterSeconds || 1)));
    return res.status(429).json({ error: 'Contact request limit reached. Please try again later.' });
  }
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL,
        to: [process.env.CONTACT_TO_EMAIL],
        reply_to: email,
        subject: `EYLO collaboration interest: ${interest}`,
        html: `<h2>EYLO collaboration inquiry</h2><p><b>Name:</b> ${htmlEscape(name)}</p><p><b>Email:</b> ${htmlEscape(email)}</p><p><b>Area:</b> ${htmlEscape(interest)}</p><p><b>Message:</b></p><p style="white-space:pre-wrap">${htmlEscape(message)}</p>`,
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) {
      console.error('EYLO contact provider rejected request, HTTP status:', result.status);
      return res.status(502).json({ error: 'Message could not be delivered. Please try again.' });
    }
    // The Resend send API returns an email ID after accepting a message.
    // HTTP success alone does not establish a valid acceptance receipt.
    const receipt = await result.json().catch(() => null);
    if (typeof receipt?.id !== 'string' || !receipt.id.trim()) {
      console.error('EYLO contact provider returned an invalid acceptance receipt.');
      return res.status(502).json({ error: 'Message acceptance could not be confirmed.' });
    }
    return res.status(200).json({ ok: true, delivery_status: 'accepted_by_provider' });
  } catch {
    // Avoid logging arbitrary upstream error text, which can include request data.
    console.error('EYLO contact provider request failed.');
    return res.status(502).json({ error: 'Message could not be delivered. Please try again.' });
  }
};
}

export default createContactHandler();
