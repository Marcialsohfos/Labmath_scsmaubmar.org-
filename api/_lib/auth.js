const crypto = require('crypto');

const b64 = (b) => Buffer.from(b).toString('base64url');
function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.ADMIN_PASSWORD) return 'derive:' + crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest('hex');
  return null;
}
const sig = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

function makeToken(user) {
  const payload = b64(JSON.stringify({ u: user, exp: Date.now() + 7 * 24 * 3600 * 1000 }));
  return payload + '.' + sig(payload);
}
function readToken(token) {
  if (!token || !secret()) return null;
  const [payload, s] = token.split('.');
  if (!payload || !s) return null;
  const expected = sig(payload);
  const a = Buffer.from(s), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch { return null; }
}
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
const isAdmin = (req) => !!readToken(cookies(req).lm_session);

function sessionCookie(token, maxAge) {
  return `lm_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function sameHash(a, b) {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}
function checkCredentials(user, pass) {
  const U = process.env.ADMIN_USERNAME || 'admin';
  const P = process.env.ADMIN_PASSWORD;
  if (!P) return 'not_configured';
  return sameHash(user, U) && sameHash(pass, P) ? 'ok' : 'bad';
}

module.exports = { isAdmin, makeToken, sessionCookie, checkCredentials, secret };
