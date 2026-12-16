// Stockage : Upstash Redis (persistant) ou fichier /tmp (temporaire, pour les tests locaux).
const fs = require('fs');
const crypto = require('crypto');
const seed = require('../../data/seed.json');

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const TMP = '/tmp/labmath-store.json';

let redis = null;
if (URL_ && TOKEN) {
  const { Redis } = require('@upstash/redis');
  redis = new Redis({ url: URL_, token: TOKEN });
}

const mode = () => (redis ? 'redis' : 'temporaire');
const key = (col) => 'lm:' + col;
const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

// ---------- fichier temporaire ----------
let mem = null;
function loadMem() {
  if (mem) return mem;
  try { mem = JSON.parse(fs.readFileSync(TMP, 'utf8')); } catch { mem = null; }
  if (!mem) {
    mem = { counters: {} };
    for (const [col, items] of Object.entries(seed)) {
      mem[col] = {};
      items.forEach((i) => { mem[col][i.id] = i; });
    }
    saveMem();
  }
  return mem;
}
function saveMem() { try { fs.writeFileSync(TMP, JSON.stringify(mem)); } catch {} }

// ---------- graine Redis (une seule fois) ----------
let seeded = false;
async function ensureSeed() {
  if (seeded || !redis) return;
  if (!(await redis.get('lm:seeded'))) {
    for (const [col, items] of Object.entries(seed)) {
      if (!items.length) continue;
      const obj = {};
      items.forEach((i) => { obj[i.id] = JSON.stringify(i); });
      await redis.hset(key(col), obj);
    }
    await redis.set('lm:seeded', '1');
  }
  seeded = true;
}

async function list(col) {
  if (!redis) return Object.values(loadMem()[col] || {});
  await ensureSeed();
  const all = await redis.hgetall(key(col));
  return all ? Object.values(all).map(parse) : [];
}
async function get(col, id) {
  if (!redis) return (loadMem()[col] || {})[id] || null;
  await ensureSeed();
  const v = await redis.hget(key(col), id);
  return v ? parse(v) : null;
}
async function put(col, item) {
  if (!redis) { const m = loadMem(); (m[col] = m[col] || {})[item.id] = item; saveMem(); return item; }
  await ensureSeed();
  await redis.hset(key(col), { [item.id]: JSON.stringify(item) });
  return item;
}
async function del(col, id) {
  if (!redis) { const m = loadMem(); const had = !!(m[col] || {})[id]; if (had) { delete m[col][id]; saveMem(); } return had; }
  await ensureSeed();
  return (await redis.hdel(key(col), id)) > 0;
}
// Compteur avec expiration (limitation de débit)
async function hit(name, ttl) {
  if (redis) {
    const n = await redis.incr('lm:rl:' + name);
    if (n === 1) await redis.expire('lm:rl:' + name, ttl);
    return n;
  }
  const m = loadMem(); const now = Date.now();
  const c = m.counters[name];
  if (!c || c.exp < now) m.counters[name] = { n: 1, exp: now + ttl * 1000 };
  else c.n += 1;
  return m.counters[name].n;
}
const newId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

module.exports = { list, get, put, del, hit, mode, newId };
