// Gestion des adhésions (admin).
const store = require('./_lib/store');
const { guard, body, send } = require('./_lib/util');

module.exports = async (req, res) => {
  if (!guard(req, res, ['GET', 'POST'], { admin: true })) return;
  try {
    if (req.method === 'GET') {
      const all = (await store.list('memberships')).sort((a, b) => Date.parse(b.date_soumission) - Date.parse(a.date_soumission));
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify(all));
    }
    const { id, status } = body(req);
    if (!['accepte', 'refuse', 'en_attente'].includes(status)) return send(res, 400, { ok: false, error: 'Statut invalide' });
    const m = await store.get('memberships', String(id || ''));
    if (!m) return send(res, 404, { ok: false, error: 'Demande introuvable' });
    m.statut = status; m.date_decision = new Date().toISOString();
    await store.put('memberships', m);
    return send(res, 200, { ok: true });
  } catch (e) { console.error(e); send(res, 500, { ok: false, error: 'Erreur serveur' }); }
};
