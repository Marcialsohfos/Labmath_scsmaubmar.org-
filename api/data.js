// Données publiques : uniquement les éléments publiés + compteurs calculés.
const store = require('./_lib/store');
const { send, guard } = require('./_lib/util');
const { COLLECTIONS } = require('./_lib/sanitize');

const time = (i) => Date.parse(i.date_creation) || 0;

module.exports = async (req, res) => {
  if (!guard(req, res, ['GET'])) return;
  try {
    const items = {}, compteurs = {};
    await Promise.all(COLLECTIONS.map(async (col) => {
      const all = (await store.list(col)).filter((i) => i.est_publie === true || i.est_publie === 'true');
      all.sort((a, b) => (b.important ? 1 : 0) - (a.important ? 1 : 0) || time(b) - time(a));
      items[col] = all;
      compteurs[col] = all.length;
    }));
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=50');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: true, compteurs, items, generated: new Date().toISOString() }));
  } catch (e) {
    console.error(e);
    send(res, 500, { ok: false, error: 'Erreur serveur' });
  }
};
