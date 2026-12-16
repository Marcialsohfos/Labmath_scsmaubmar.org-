// Demande d'adhésion (publique).
const store = require('./_lib/store');
const { send, body, guard, ipHash, notify, clean, isEmail } = require('./_lib/util');

module.exports = async (req, res) => {
  if (!guard(req, res, ['POST'])) return;
  try {
    if ((await store.hit('mem:' + ipHash(req), 3600)) > 5)
      return send(res, 429, { ok: false, error: 'Trop de demandes. Réessayez plus tard.' });
    const b = body(req);
    const m = {
      id: 'ADH-' + store.newId().toUpperCase(),
      prenom: clean(b.prenom, 100), nom: clean(b.nom, 100), email: clean(b.email, 200).toLowerCase(),
      telephone: clean(b.telephone, 40), dateNaissance: clean(b.dateNaissance, 20), nationalite: clean(b.nationalite, 80),
      adresse: clean(b.adresse, 200), ville: clean(b.ville, 100), pays: clean(b.pays, 100),
      titre: clean(b.titre, 120), institution: clean(b.institution, 160), domaine: clean(b.domaine, 120),
      presentation: clean(b.presentation, 3000), motivation: clean(b.motivation, 3000),
      interets: clean(b.interets, 1000), liens: clean(b.liens, 1000), newsletter: b.newsletter === true,
      date_soumission: new Date().toISOString(), statut: 'en_attente'
    };
    if (!m.prenom || !m.nom || !isEmail(m.email))
      return send(res, 400, { ok: false, error: 'Prénom, nom et e-mail valide obligatoires.' });
    const dup = (await store.list('memberships')).find((x) => x.email === m.email && x.statut !== 'refuse');
    if (dup) return send(res, 409, { ok: false, error: 'Une demande existe déjà avec cet e-mail.' });
    await store.put('memberships', m);
    await notify('[Lab_Math] Nouvelle demande d\'adhésion', `${m.prenom} ${m.nom} <${m.email}>\nDomaine : ${m.domaine}\n\n${m.motivation}`, m.email);
    return send(res, 201, { ok: true, id: m.id });
  } catch (e) { console.error(e); send(res, 500, { ok: false, error: 'Erreur serveur' }); }
};
