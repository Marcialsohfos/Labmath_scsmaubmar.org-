const schema = require('../../schema.json');

const text = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
function url(v, { mail = false } = {}) {
  const s = text(v, 2000);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const u = new URL(s);
    const ok = ['http:', 'https:'].concat(mail ? ['mailto:', 'tel:'] : []);
    return ok.includes(u.protocol) ? s : '';
  } catch { return ''; }
}
function date(v) { const s = text(v, 40); return s && !isNaN(Date.parse(s)) ? s : ''; }

function field(f, v) {
  switch (f.type) {
    case 'text': return text(v, 200);
    case 'textarea': return text(v, f.max || 20000);
    case 'url': case 'image': return url(v);
    case 'email': { const s = text(v, 200); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : ''; }
    case 'date': return date(v);
    case 'select': return f.options.includes(v) ? v : '';
    case 'number': { const n = Number(v); return Number.isFinite(n) ? Math.min(f.max ?? 1e9, Math.max(f.min ?? -1e9, Math.round(n))) : 0; }
    case 'bool': return v === true || v === 'true';
    case 'tags': {
      const arr = Array.isArray(v) ? v : String(v ?? '').split(',');
      return arr.map((t) => text(t, 40)).filter(Boolean).slice(0, 30);
    }
    case 'links': return (Array.isArray(v) ? v : []).slice(0, 20)
      .map((l) => ({ label: text(l && l.label, 100), url: url(l && l.url, { mail: true }) }))
      .filter((l) => l.url).map((l) => ({ label: l.label || l.url, url: l.url }));
    case 'gallery': return (Array.isArray(v) ? v : []).slice(0, 12).map((u) => url(u)).filter(Boolean);
    default: return undefined;
  }
}
// Ne garde que les champs du schéma ; "partial" : seulement ceux présents
function item(col, input, partial = false) {
  const out = {};
  for (const f of schema[col].fields) {
    if (partial && !(f.key in input)) continue;
    out[f.key] = field(f, input[f.key]);
  }
  if (!partial || 'est_publie' in input) out.est_publie = input.est_publie === true || input.est_publie === 'true';
  return out;
}
function missing(col, data) {
  return schema[col].fields.filter((f) => f.required && !data[f.key]).map((f) => f.label);
}
const COLLECTIONS = Object.keys(schema);
module.exports = { item, missing, COLLECTIONS, schema };
