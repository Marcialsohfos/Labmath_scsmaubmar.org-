// Gestion du contenu par l'administrateur (création, modification, suppression).
const store = require('./_lib/store');
const S = require('./_lib/sanitize');
const { send, body, guard } = require('./_lib/util');

const time = (i) => Date.parse(i.date_creation) || 0;

module.exports = async (req, res) => {
  if (!guard(req, res, ['GET', 'POST', 'PUT', 'DELETE'], { admin: true })) return;
  try {
    const q = req.query || {};
    if (req.method === 'GET') {
      const items = {};
      await Promise.all(S.COLLECTIONS.map(async (c) => {
        items[c] = (await store.list(c)).sort((a, b) => time(b) - time(a));
      }));
      const msgs = await store.list('messages');
      const mem = await store.list('memberships');
      return send(res, 200, {
        ok: true, items, storage: store.mode(),
        messages_total: msgs.length,
        messages_unread: msgs.filter((m) => !m.lu).length,
        memberships_pending: mem.filter((m) => m.statut === 'en_attente').length
      });
    }
    const b = body(req);
    const col = req.method === 'DELETE' ? q.collection : b.collection;
    if (!S.COLLECTIONS.includes(col)) return send(res, 400, { ok: false, error: 'Collection inconnue' });

    if (req.method === 'DELETE') {
      const ok = await store.del(col, String(q.id || ''));
      return send(res, ok ? 200 : 404, { ok });
    }
    if (req.method === 'POST') {
      const data = S.item(col, b.item || {});
      const miss = S.missing(col, data);
      if (miss.length) return send(res, 400, { ok: false, error: 'Champs obligatoires : ' + miss.join(', ') });
      const now = new Date().toISOString();
      const created = await store.put(col, { id: store.newId(), ...data, date_creation: now, date_modification: now });
      return send(res, 201, { ok: true, item: created });
    }
    // PUT : mise à jour partielle
    const id = String((b.item && b.item.id) || '');
    const existing = await store.get(col, id);
    if (!existing) return send(res, 404, { ok: false, error: 'Élément introuvable' });
    const merged = { ...existing, ...S.item(col, b.item, true), id, date_modification: new Date().toISOString() };
    const miss = S.missing(col, merged);
    if (miss.length) return send(res, 400, { ok: false, error: 'Champs obligatoires : ' + miss.join(', ') });
    return send(res, 200, { ok: true, item: await store.put(col, merged) });
  } catch (e) { console.error(e); send(res, 500, { ok: false, error: 'Erreur serveur' }); }
};
