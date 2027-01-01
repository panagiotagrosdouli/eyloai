const PRIVATE_FORMATS = [
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{8,}\b/i],
  ['OpenAI or Stripe secret key', /\b(?:sk-(?:proj|ant)-[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9_-]{8,}|rk_(?:live|test)_[A-Za-z0-9_-]{8,})\b/i],
  ['Stripe webhook secret', /\bwhsec_[A-Za-z0-9_-]{16,}\b/i],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/i],
  ['GitLab token', /\bglpat-[A-Za-z0-9_-]{20,}\b/i],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/i],
  ['Slack app token', /\bxapp-[A-Za-z0-9-]{20,}\b/i],
  ['AWS access key ID', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['DigitalOcean token', /\bdop_v1_[a-f0-9]{64}\b/i],
  ['Vercel token', /\bvercel_[A-Za-z0-9_-]{24,}\b/i],
  ['npm token', /\bnpm_[A-Za-z0-9]{30,}\b/],
  ['PyPI token', /\bpypi-[A-Za-z0-9_-]{30,}\b/i],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{30,}\b/],
  ['SendGrid token', /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/],
  ['Resend or Brevo token', /\b(?:re_[A-Za-z0-9_-]{24,}|xkeysib-[A-Za-z0-9_-]{20,})\b/i],
  ['Google OAuth client secret', /\bGOCSPX-[A-Za-z0-9_-]{20,}\b/],
  ['Private key block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['Azure storage key', /\bAccountKey\s*=\s*[A-Za-z0-9+/]{20,}={0,2}/i],
  ['Embedded URL credentials', /\bhttps?:\/\/[^\s/:@]+:[^\s/@]+@[^\s/]+/i],
  ['Credential assignment', /\b(?:aws_secret_access_key|client_secret|private_key|refresh_token)\s*[:=]\s*["']?[A-Za-z0-9_+/=-]{16,}/i],
];

function jwtHasServiceRole(value) {
  const tokens = String(value || '').matchAll(/\b[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+\b/g);
  for (const match of tokens) {
    try {
      const claims = JSON.parse(Buffer.from(match[1], 'base64url').toString());
      if (claims?.role === 'service_role') return true;
    } catch {
      // An unrelated or malformed JWT does not hide a later credential token.
    }
  }
  return false;
}

/** Return only pattern labels; credential text is never returned or logged. */
export function privateCredentialFindings(value) {
  const text = String(value || '');
  const findings = PRIVATE_FORMATS
    .filter(([, pattern]) => pattern.test(text))
    .map(([name]) => name);
  if (jwtHasServiceRole(text)) findings.push('Supabase service-role JWT');
  return [...new Set(findings)];
}

/** Inspect textual frontend outputs and return filenames plus pattern labels only. */
export function findCredentialExposuresInFrontendBundle(bundle) {
  const results = [];
  for (const [fileName, item] of Object.entries(bundle || {})) {
    const isFrontendText = item?.type === 'chunk' || /\.(?:js|mjs|css|html|map)$/i.test(fileName);
    if (!isFrontendText) continue;
    const source = item?.type === 'chunk' ? item.code : item?.source;
    const text = typeof source === 'string'
      ? source
      : source instanceof Uint8Array ? new TextDecoder().decode(source) : '';
    const findings = privateCredentialFindings(text);
    if (findings.length) results.push({ fileName, findings });
  }
  return results;
}

/** Return browser-prefixed variables that would expose server credentials. */
export function unsafePublicEnvironmentVariables(env = process.env) {
  const unsafe = [];
  for (const [key, value] of Object.entries(env)) {
    if (!key.startsWith('VITE_') || !String(value || '').trim()) continue;
    if (/SECRET|SERVICE_ROLE|OPENAI_API_KEY|AI_GATEWAY_API_KEY|GROQ_API_KEY|RESEND_API_KEY|LIVEKIT_API_KEY|CRON_SECRET/i.test(key)
      || privateCredentialFindings(value).length) {
      unsafe.push(key);
    }
  }
  return unsafe.sort();
}
