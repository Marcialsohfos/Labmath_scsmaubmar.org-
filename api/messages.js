// POST public : message du formulaire de contact. GET/PATCH/DELETE : boîte de réception admin.
const store = require('./_lib/store');
const auth = require('./_lib/auth');
const { send, body, guard, ipHash, notify, clean, isEmail } = require('./_lib/util');

module.exports = async (req, res) => {
  if (!guard(req, res, ['GET', 'POST', 'PATCH', 'DELETE'])) return;
  try {
    if (req.method === 'POST') {
      const b = body(req);
      if (b.website) return send(res, 200, { ok: true }); // champ piège pour les robots
      if ((await store.hit('msg:' + ipHash(req), 3600)) > 5)
        return send(res, 429, { ok: false, error: 'Trop de messages envoyés. Réessayez plus tard.' });
      const m = {
        id: store.newId(), nom: clean(b.nom, 120), email: clean(b.email, 200),
        sujet: clean(b.sujet, 200), contenu: clean(b.contenu, 5000),
        date: new Date().toISOString(), lu: false
      };
      if (!m.nom || !m.sujet || !m.contenu) return send(res, 400, { ok: false, error: 'Tous les champs sont obligatoires.' });
      if (!isEmail(m.email)) return send(res, 400, { ok: false, error: 'Adresse e-mail invalide.' });
      await store.put('messages', m);
      await notify('[Lab_Math] ' + m.sujet, `De : ${m.nom} <${m.email}>\n\n${m.contenu}`, m.email);
      return send(res, 201, { ok: true });
    }
    if (!auth.isAdmin(req)) return send(res, 401, { ok: false, error: 'Non connecté' });
    if (req.method === 'GET') {
      const all = (await store.list('messages')).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      return send(res, 200, { ok: true, messages: all, unread: all.filter((m) => !m.lu).length });
    }
    if (req.method === 'PATCH') {
      const b = body(req);
      const m = await store.get('messages', String(b.id || ''));
      if (!m) return send(res, 404, { ok: false, error: 'Message introuvable' });
      m.lu = b.lu !== false;
      await store.put('messages', m);
      return send(res, 200, { ok: true, message: m });
    }
    const ok = await store.del('messages', String((req.query || {}).id || ''));
    return send(res, ok ? 200 : 404, { ok });
  } catch (e) { console.error(e); send(res, 500, { ok: false, error: 'Erreur serveur' }); }
};
