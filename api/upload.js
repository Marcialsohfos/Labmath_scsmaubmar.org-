// Envoi d'images / PDF vers Vercel Blob (admin). Corps JSON base64 (< 4,5 Mo sur Vercel).
const { guard, body, send } = require('./_lib/util');

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };

module.exports = async (req, res) => {
  if (!guard(req, res, ['POST'], { admin: true })) return;
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      return send(res, 503, { ok: false, error: "Stockage de fichiers non configuré (créez un Blob store sur Vercel). Vous pouvez coller l'adresse d'une image à la place." });
    const { filename, contentType, data } = body(req);
    const ext = TYPES[contentType];
    if (!ext) return send(res, 400, { ok: false, error: 'Format non accepté (JPEG, PNG, WebP, GIF ou PDF).' });
    const buf = Buffer.from(String(data || ''), 'base64');
    if (!buf.length || buf.length > 3.4 * 1024 * 1024) return send(res, 413, { ok: false, error: 'Fichier trop volumineux (3 Mo maximum).' });
    const base = String(filename || 'fichier').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 50) || 'fichier';
    const { put } = require('@vercel/blob');
    const blob = await put(`labmath/${base}.${ext}`, buf, { access: 'public', addRandomSuffix: true, contentType });
    return send(res, 200, { ok: true, url: blob.url });
  } catch (e) { console.error(e); send(res, 500, { ok: false, error: "Échec de l'envoi du fichier" }); }
};
