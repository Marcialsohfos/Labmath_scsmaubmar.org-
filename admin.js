/* Administration Lab_Math */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (d, time) => { const t = Date.parse(d); return t ? new Date(t).toLocaleString('fr-FR', time ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }) : ''; };
  const MAX_UPLOAD = 3.2 * 1024 * 1024;

  let schema = {}, items = {}, messages = [], summary = {}, tab = 'activites', query = '', editing = null, form = {}, lastUnread = null;

  // ---------- réseau ----------
  async function api(url, opts = {}) {
    const r = await fetch(url, { credentials: 'same-origin', ...opts,
      headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) } });
    if (r.status === 401) { location.href = 'login.html'; throw new Error('Session expirée'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
    return j;
  }
  function toast(msg, err) {
    const t = document.createElement('div'); t.className = 'ad-toast' + (err ? ' err' : ''); t.textContent = msg;
    $('#ad-toasts').appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3200);
  }

  // ---------- chargement ----------
  async function refresh(silent) {
    const j = await api('/api/items');
    items = j.items; summary = j;
    const m = await api('/api/messages');
    const unread = m.unread;
    if (lastUnread !== null && unread > lastUnread) toast(`Nouveau message reçu (${unread - lastUnread})`);
    lastUnread = unread; messages = m.messages;
    renderBanner(); renderStats(); renderTabs(); if (!silent || !editing) renderPanel();
    document.title = (unread ? `(${unread}) ` : '') + 'Administration - Lab_Math';
  }
  function renderBanner() {
    $('#ad-banner').innerHTML = summary.storage === 'temporaire'
      ? '<div class="ad-warn"><i class="fas fa-triangle-exclamation"></i> <strong>Base de données non connectée.</strong> Les données sont temporaires et seront perdues. Sur Vercel : Storage → Marketplace → Upstash Redis, puis redéployez.</div>' : '';
  }
  function renderStats() {
    const cols = Object.keys(schema);
    $('#ad-stats').innerHTML = cols.map((c) => {
      const all = items[c] || [], pub = all.filter((i) => i.est_publie).length;
      return `<button class="ad-stat" data-tab="${c}" type="button"><i class="fas ${schema[c].icon}"></i><strong>${pub}</strong><small>${esc(schema[c].label)} publié${pub > 1 ? 's' : ''}${all.length > pub ? ` · ${all.length - pub} brouillon${all.length - pub > 1 ? 's' : ''}` : ''}</small></button>`;
    }).join('') + `<button class="ad-stat" data-tab="messages" type="button"><i class="fas fa-envelope"></i><strong>${messages.filter((m) => !m.lu).length}</strong><small>Message${messages.filter((m) => !m.lu).length > 1 ? 's' : ''} non lu${messages.filter((m) => !m.lu).length > 1 ? 's' : ''} (${messages.length} au total)</small></button>`;
    const bm = $('#badge-mem'); bm.hidden = !summary.memberships_pending; bm.textContent = summary.memberships_pending || '';
  }
  function renderTabs() {
    const unread = messages.filter((m) => !m.lu).length;
    $('#ad-tabs').innerHTML = Object.keys(schema).map((c) =>
      `<button class="ad-tab${tab === c ? ' active' : ''}" role="tab" aria-selected="${tab === c}" data-tab="${c}" type="button"><i class="fas ${schema[c].icon}"></i> ${esc(schema[c].label)}</button>`).join('')
      + `<button class="ad-tab${tab === 'messages' ? ' active' : ''}" role="tab" aria-selected="${tab === 'messages'}" data-tab="messages" type="button"><i class="fas fa-envelope"></i> Messages${unread ? ` <b class="ad-badge">${unread}</b>` : ''}</button>`;
  }

  // ---------- liste ----------
  function renderPanel() { tab === 'messages' ? renderMessages() : renderList(); }
  function renderList() {
    const cfg = schema[tab]; const q = query.toLowerCase();
    const list = (items[tab] || []).filter((i) => !q || (i.titre + ' ' + (i.categorie || '')).toLowerCase().includes(q));
    $('#ad-panel').innerHTML = `
      <div class="ad-bar"><h2>${esc(cfg.label)}</h2>
        <input type="search" id="ad-q" placeholder="Rechercher…" value="${esc(query)}" aria-label="Rechercher">
        <button class="ad-btn ad-btn-primary" id="ad-new" type="button"><i class="fas fa-plus"></i> Ajouter</button></div>
      <div class="ad-list">${list.length ? list.map((i) => `
        <article class="ad-row" data-id="${esc(i.id)}">
          <div class="ad-thumb">${i.image_url ? `<img src="${esc(i.image_url)}" alt="" onerror="this.remove()">` : `<i class="fas ${cfg.icon}"></i>`}</div>
          <div><h3>${esc(i.titre)}</h3><small>${esc([i.categorie, i.statut, fmt(i.date_creation)].filter(Boolean).join(' · '))}</small></div>
          <label class="ad-switch" title="Visible sur le site"><input type="checkbox" data-act="pub" ${i.est_publie ? 'checked' : ''}><span></span>${i.est_publie ? 'Publié' : 'Brouillon'}</label>
          <div class="ad-actions">
            <a class="ad-icon" title="Voir sur le site" aria-label="Voir sur le site" target="_blank" rel="noopener" href="detail.html?c=${tab}&id=${encodeURIComponent(i.id)}"><i class="fas fa-eye"></i></a>
            <button class="ad-icon" data-act="edit" title="Modifier" aria-label="Modifier" type="button"><i class="fas fa-pen"></i></button>
            <button class="ad-icon del" data-act="del" title="Supprimer" aria-label="Supprimer" type="button"><i class="fas fa-trash"></i></button>
          </div>
        </article>`).join('') : `<div class="ad-empty"><i class="fas ${cfg.icon}" style="font-size:2rem;margin-bottom:.6rem"></i><p>${q ? 'Aucun résultat.' : `Aucun élément. Cliquez sur « Ajouter » pour publier votre première ${esc(cfg.singular)}.`}</p></div>`}</div>`;
  }

  // ---------- messages ----------
  function renderMessages() {
    $('#ad-panel').innerHTML = `<div class="ad-bar"><h2>Messages reçus</h2>
      <button class="ad-btn" id="ad-reload" type="button"><i class="fas fa-rotate"></i> Actualiser</button></div>
      <div class="ad-list">${messages.length ? messages.map((m) => `
      <article class="ad-msg${m.lu ? '' : ' unread'}" data-id="${esc(m.id)}">
        <button class="ad-msg-head" data-act="toggle" type="button" aria-expanded="false">
          <div><strong>${esc(m.sujet)}</strong><small>${esc(m.nom)} · ${esc(m.email)}</small></div>
          <small>${m.lu ? '' : '<b class="ad-badge">Nouveau</b> '}${esc(fmt(m.date, true))}</small>
        </button>
        <div class="ad-msg-body" hidden>
          <p class="txt">${esc(m.contenu)}</p>
          <div class="ad-msg-actions">
            <a class="ad-btn ad-btn-primary" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + m.sujet)}&body=${encodeURIComponent('\n\n---\nLe ' + fmt(m.date, true) + ', ' + m.nom + ' a écrit :\n' + m.contenu)}"><i class="fas fa-reply"></i> Répondre par e-mail</a>
            <button class="ad-btn" data-act="read" type="button"><i class="fas ${m.lu ? 'fa-envelope' : 'fa-envelope-open'}"></i> Marquer ${m.lu ? 'non lu' : 'comme lu'}</button>
            <button class="ad-btn ad-btn-danger" data-act="delmsg" type="button"><i class="fas fa-trash"></i> Supprimer</button>
          </div>
          <p class="meta">De : ${esc(m.nom)} &lt;<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>&gt;</p>
        </div>
      </article>`).join('') : '<div class="ad-empty"><i class="fas fa-inbox" style="font-size:2rem;margin-bottom:.6rem"></i><p>Aucun message pour le moment. Ceux envoyés depuis la page Contact arriveront ici.</p></div>'}</div>`;
  }
  async function setRead(id, lu) {
    const m = messages.find((x) => x.id === id); if (!m || m.lu === lu) return;
    await api('/api/messages', { method: 'PATCH', body: JSON.stringify({ id, lu }) });
    m.lu = lu; lastUnread = messages.filter((x) => !x.lu).length; renderStats(); renderTabs();
    document.title = (lastUnread ? `(${lastUnread}) ` : '') + 'Administration - Lab_Math';
  }

  // ---------- formulaire ----------
  function openForm(item) {
    const cfg = schema[tab]; editing = item ? item.id : '';
    form = {};
    cfg.fields.forEach((f) => { form[f.key] = item ? (item[f.key] ?? (['tags', 'links', 'gallery'].includes(f.type) ? [] : '')) : (['tags', 'links', 'gallery'].includes(f.type) ? [] : f.type === 'bool' ? false : f.type === 'number' ? 0 : ''); });
    form.est_publie = item ? !!item.est_publie : true;
    $('#ad-modal-title').textContent = (item ? 'Modifier : ' : 'Ajouter : ') + cfg.singular;
    $('#ad-formerr').textContent = '';
    drawFields(); $('#ad-modal').hidden = false; document.body.style.overflow = 'hidden';
    const first = $('#ad-fields input, #ad-fields textarea'); if (first) first.focus();
  }
  function closeForm() { $('#ad-modal').hidden = true; document.body.style.overflow = ''; editing = null; }

  function fieldHTML(f) {
    const v = form[f.key], id = 'f_' + f.key, req = f.required ? ' <b>*</b>' : '';
    const lbl = `<label class="lbl" for="${id}">${esc(f.label)}${req}</label>`;
    switch (f.type) {
      case 'text': return `${lbl}<input type="text" id="${id}" data-k="${f.key}" maxlength="200" value="${esc(v)}">`;
      case 'url': return `${lbl}<input type="url" id="${id}" data-k="${f.key}" placeholder="https://…" value="${esc(v)}">`;
      case 'email': return `${lbl}<input type="email" id="${id}" data-k="${f.key}" value="${esc(v)}">`;
      case 'date': return `${lbl}<input type="date" id="${id}" data-k="${f.key}" value="${esc(String(v).slice(0, 10))}">`;
      case 'number': return `${lbl}<input type="number" id="${id}" data-k="${f.key}" min="${f.min ?? ''}" max="${f.max ?? ''}" value="${esc(v)}">`;
      case 'select': return `${lbl}<select id="${id}" data-k="${f.key}"><option value="">— Choisir —</option>${f.options.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      case 'textarea': return `${lbl}<textarea id="${id}" data-k="${f.key}" ${f.max ? `maxlength="${f.max}"` : ''}>${esc(v)}</textarea>${f.max ? '<div class="hint">400 caractères maximum.</div>' : '<div class="hint">Séparez les paragraphes par une ligne vide. Les adresses http(s) deviennent cliquables.</div>'}`;
      case 'tags': return `${lbl}<input type="text" id="${id}" data-k="${f.key}" value="${esc((v || []).join(', '))}">`;
      case 'bool': return `<label class="ad-check"><input type="checkbox" data-k="${f.key}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
      case 'image': return `${lbl}<div class="ad-img"><div class="prev">${v ? `<img src="${esc(v)}" alt="" onerror="this.remove()">` : '<i class="fas fa-image"></i>'}</div>
        <div class="ctl"><input type="url" id="${id}" data-k="${f.key}" placeholder="Coller une adresse d'image…" value="${esc(v)}">
        <div><button type="button" class="ad-btn" data-upload="${f.key}"><i class="fas fa-upload"></i> Téléverser une image</button>
        ${v ? `<button type="button" class="ad-btn" data-clear="${f.key}"><i class="fas fa-xmark"></i> Retirer</button>` : ''}</div></div></div>`;
      case 'gallery': return `<span class="lbl">${esc(f.label)}</span><div class="ad-gal">${(v || []).map((u, n) => `<div class="g"><img src="${esc(u)}" alt=""><button type="button" data-gdel="${f.key}:${n}" aria-label="Retirer">×</button></div>`).join('')}</div>
        <button type="button" class="ad-btn" data-upload-gal="${f.key}"><i class="fas fa-images"></i> Ajouter des images</button>`;
      case 'links': return `<span class="lbl">${esc(f.label)}</span>${(v || []).map((l, n) => `<div class="ad-linkrow">
        <input type="text" data-lk="${f.key}:${n}:label" placeholder="Texte du lien" value="${esc(l.label)}" aria-label="Texte du lien">
        <input type="url" data-lk="${f.key}:${n}:url" placeholder="https://…" value="${esc(l.url)}" aria-label="Adresse du lien">
        <button type="button" class="ad-icon" data-lup="${f.key}:${n}" title="Téléverser un document (PDF, image)" aria-label="Téléverser un document"><i class="fas fa-paperclip"></i></button>
        <button type="button" class="ad-icon del" data-ldel="${f.key}:${n}" aria-label="Retirer le lien"><i class="fas fa-trash"></i></button></div>`).join('')}
        <button type="button" class="ad-btn" data-ladd="${f.key}"><i class="fas fa-plus"></i> Ajouter un lien</button>`;
    }
    return '';
  }
  function drawFields() {
    const cfg = schema[tab];
    $('#ad-fields').innerHTML = cfg.fields.map((f) => `<div class="ad-field">${fieldHTML(f)}</div>`).join('') +
      `<div class="ad-pub"><label class="ad-check"><input type="checkbox" data-k="est_publie" ${form.est_publie ? 'checked' : ''}> <span><strong>Publier sur le site</strong><br><small style="color:var(--text-dim)">Décoché : enregistré comme brouillon, invisible des visiteurs.</small></span></label></div>`;
  }
  function readInputs() {
    $('#ad-fields').querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k, f = schema[tab].fields.find((x) => x.key === k);
      if (el.type === 'checkbox') form[k] = el.checked;
      else if (f && f.type === 'tags') form[k] = el.value.split(',').map((s) => s.trim()).filter(Boolean);
      else form[k] = el.value;
    });
    $('#ad-fields').querySelectorAll('[data-lk]').forEach((el) => { const [k, n, p] = el.dataset.lk.split(':'); form[k][+n][p] = el.value; });
  }

  // ---------- téléversement ----------
  function pickFile(accept, multiple) {
    return new Promise((res) => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple;
      i.onchange = () => res([...i.files]); i.click();
    });
  }
  function shrink(file) {
    return new Promise((resolve, reject) => {
      if (file.type === 'application/pdf' || file.type === 'image/gif') return resolve(file);
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        c.toBlob((b) => {
          if (b && b.size > MAX_UPLOAD && type === 'image/png') c.toBlob((j) => resolve(j), 'image/jpeg', 0.85); else resolve(b || file);
        }, type, 0.86);
      };
      img.onerror = () => reject(new Error("Image illisible"));
      img.src = url;
    });
  }
  async function upload(file) {
    const blob = await shrink(file);
    if (blob.size > MAX_UPLOAD) throw new Error('Fichier trop volumineux (3 Mo maximum).');
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
    const j = await api('/api/upload', { method: 'POST', body: JSON.stringify({ filename: file.name, contentType: blob.type, data }) });
    return j.url;
  }
  async function withUpload(fn) {
    toast('Envoi en cours…');
    try { await fn(); } catch (e) { toast(e.message, true); }
  }

  // ---------- événements ----------
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const tabBtn = t.closest('[data-tab]');
    if (tabBtn) { tab = tabBtn.dataset.tab; query = ''; renderTabs(); renderPanel(); window.scrollTo({ top: 0 }); return; }
    if (t.closest('#ad-new')) return openForm(null);
    if (t.closest('#ad-reload')) { await refresh(); return toast('Actualisé'); }
    if (t.closest('#btn-logout')) { await fetch('/api/session', { method: 'DELETE', credentials: 'same-origin' }); location.href = 'login.html'; return; }
    if (t.closest('#ad-close') || t.closest('#ad-cancel')) return closeForm();

    const row = t.closest('.ad-row'), act = t.closest('[data-act]');
    if (row && act && act.dataset.act === 'edit') return openForm((items[tab] || []).find((i) => i.id === row.dataset.id));
    if (row && act && act.dataset.act === 'del') {
      const it = (items[tab] || []).find((i) => i.id === row.dataset.id);
      if (!confirm(`Supprimer « ${it.titre} » définitivement ?`)) return;
      try { await api(`/api/items?collection=${tab}&id=${encodeURIComponent(it.id)}`, { method: 'DELETE' }); toast('Supprimé'); await refresh(); } catch (err) { toast(err.message, true); }
      return;
    }
    const msg = t.closest('.ad-msg');
    if (msg && act) {
      const id = msg.dataset.id;
      if (act.dataset.act === 'toggle') {
        const body = $('.ad-msg-body', msg), open = body.hidden; body.hidden = !open; act.setAttribute('aria-expanded', open);
        if (open) { try { await setRead(id, true); msg.classList.remove('unread'); const b = $('.ad-badge', act); if (b) b.remove(); } catch (er) { toast(er.message, true); } }
      } else if (act.dataset.act === 'read') {
        const m = messages.find((x) => x.id === id); try { await setRead(id, !m.lu); renderMessages(); } catch (er) { toast(er.message, true); }
      } else if (act.dataset.act === 'delmsg') {
        if (!confirm('Supprimer ce message ?')) return;
        try { await api(`/api/messages?id=${encodeURIComponent(id)}`, { method: 'DELETE' }); await refresh(); toast('Message supprimé'); } catch (er) { toast(er.message, true); }
      }
      return;
    }

    // dans le formulaire
    if (!t.closest('#ad-form')) return;
    const d = (a) => { const el = t.closest(`[${a}]`); return el ? el.getAttribute(a) : null; };
    let k;
    if ((k = d('data-upload'))) { const [f] = await pickFile('image/*'); if (f) { readInputs(); await withUpload(async () => { form[k] = await upload(f); drawFields(); toast('Image ajoutée'); }); } }
    else if ((k = d('data-clear'))) { readInputs(); form[k] = ''; drawFields(); }
    else if ((k = d('data-upload-gal'))) { const fs = await pickFile('image/*', true); if (fs.length) { readInputs(); await withUpload(async () => { for (const f of fs.slice(0, 12 - form[k].length)) form[k].push(await upload(f)); drawFields(); toast('Images ajoutées'); }); } }
    else if ((k = d('data-gdel'))) { readInputs(); const [key, n] = k.split(':'); form[key].splice(+n, 1); drawFields(); }
    else if ((k = d('data-ladd'))) { readInputs(); form[k].push({ label: '', url: '' }); drawFields(); }
    else if ((k = d('data-ldel'))) { readInputs(); const [key, n] = k.split(':'); form[key].splice(+n, 1); drawFields(); }
    else if ((k = d('data-lup'))) { const [f] = await pickFile('application/pdf,image/*'); if (f) { readInputs(); const [key, n] = k.split(':'); await withUpload(async () => { const u = await upload(f); form[key][+n].url = u; if (!form[key][+n].label) form[key][+n].label = f.name; drawFields(); toast('Fichier ajouté'); }); } }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'ad-q') { query = e.target.value; const pos = e.target.selectionStart; renderList(); const q = $('#ad-q'); q.focus(); q.setSelectionRange(pos, pos); } });
  document.addEventListener('change', async (e) => {
    const cb = e.target.closest('[data-act="pub"]'); if (!cb) return;
    const id = cb.closest('.ad-row').dataset.id;
    try { await api('/api/items', { method: 'PUT', body: JSON.stringify({ collection: tab, item: { id, est_publie: cb.checked } }) }); toast(cb.checked ? 'Publié sur le site' : 'Repassé en brouillon'); await refresh(); }
    catch (err) { cb.checked = !cb.checked; toast(err.message, true); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#ad-modal').hidden) closeForm(); });

  $('#ad-form').addEventListener('submit', async (e) => {
    e.preventDefault(); readInputs();
    const miss = schema[tab].fields.filter((f) => f.required && !String(form[f.key] || '').trim()).map((f) => f.label);
    if (miss.length) { $('#ad-formerr').textContent = 'À remplir : ' + miss.join(', '); return; }
    const btn = $('#ad-save'); btn.disabled = true; $('#ad-formerr').textContent = '';
    try {
      const wasNew = !editing; const item = { ...form }; if (editing) item.id = editing;
      await api('/api/items', { method: editing ? 'PUT' : 'POST', body: JSON.stringify({ collection: tab, item }) });
      closeForm(); toast(wasNew ? 'Ajouté. Visible sur le site dès maintenant.' : 'Modifications enregistrées'); await refresh();
    } catch (err) { $('#ad-formerr').textContent = err.message; }
    btn.disabled = false;
  });

  // ---------- démarrage ----------
  (async function init() {
    try {
      await api('/api/session');
      schema = await (await fetch('schema.json')).json();
      await refresh();
      setInterval(() => { if (!document.hidden) refresh(true).catch(() => {}); }, 30000);
    } catch (e) { if (e.message !== 'Session expirée') $('#ad-panel').innerHTML = `<div class="ad-empty">${esc(e.message)}</div>`; }
  })();
})();
