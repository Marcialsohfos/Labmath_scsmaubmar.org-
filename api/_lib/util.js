const crypto = require('crypto');
const auth = require('./auth');

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
function body(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === 'string') { try { return JSON.parse(b); } catch { return {}; } }
  return b;
}
// Protection CSRF : les requêtes qui modifient des données doivent venir du même site.
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === (req.headers['x-forwarded-host'] || req.headers.host); } catch { return false; }
}
// Retourne true si la requête peut continuer
function guard(req, res, methods, { admin = false } = {}) {
  if (!methods.includes(req.method)) {
    res.setHeader('Allow', methods.join(', '));
    send(res, 405, { ok: false, error: 'Méthode non autorisée' });
    return false;
  }
  if (req.method !== 'GET' && !sameOrigin(req)) { send(res, 403, { ok: false, error: 'Origine refusée' }); return false; }
  if (admin && !auth.isAdmin(req)) { send(res, 401, { ok: false, error: 'Non connecté' }); return false; }
  return true;
}
const ipHash = (req) => crypto.createHash('sha256')
  .update(String((req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '')).split(',')[0].trim()).digest('hex').slice(0, 16);

// Notification e-mail facultative (Resend). Ne bloque jamais la requête.
async function notify(subject, text, replyTo) {
  const key = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!key || !to) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'Lab_Math <onboarding@resend.dev>', to: [to], subject, text, reply_to: replyTo })
    });
  } catch {}
}
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 200;

module.exports = { send, body, guard, ipHash, notify, clean, isEmail };
