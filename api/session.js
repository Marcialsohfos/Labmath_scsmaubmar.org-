const auth = require('./_lib/auth');
const store = require('./_lib/store');
const { send, body, guard, ipHash } = require('./_lib/util');

module.exports = async (req, res) => {
  if (!guard(req, res, ['GET', 'POST', 'DELETE'])) return;
  if (req.method === 'GET') return send(res, auth.isAdmin(req) ? 200 : 401, { ok: auth.isAdmin(req), admin: auth.isAdmin(req) });
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', auth.sessionCookie('', 0));
    return send(res, 200, { ok: true });
  }
  try {
    if ((await store.hit('login:' + ipHash(req), 900)) > 8)
      return send(res, 429, { ok: false, error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
    const { username, password } = body(req);
    const r = auth.checkCredentials(String(username || ''), String(password || ''));
    if (r === 'not_configured')
      return send(res, 503, { ok: false, error: "Le serveur n'est pas configuré : définissez la variable ADMIN_PASSWORD sur Vercel." });
    if (r !== 'ok') return send(res, 401, { ok: false, error: 'Identifiants incorrects' });
    res.setHeader('Set-Cookie', auth.sessionCookie(auth.makeToken(String(username)), 7 * 24 * 3600));
    return send(res, 200, { ok: true });
  } catch (e) { console.error(e); send(res, 500, { ok: false, error: 'Erreur serveur' }); }
};
