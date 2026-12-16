/* Lab_Math – script public : données dynamiques, listes, pages de détail, contact */
(function () {
  'use strict';
  const LM = {};
  const CACHE_KEY = 'lm_cache_v1';
  const PAGE_SIZE = 9;
  let schema = null, dataPromise = null;

  // ---------- utilitaires ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => { try { const x = new URL(u, location.origin); return ['http:', 'https:', 'mailto:', 'tel:'].includes(x.protocol) ? u : '#'; } catch { return '#'; } };
  const fmtDate = (d) => { const t = Date.parse(d); return t ? new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n).trim() + '…' : s; };
  const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
  const $ = (s, r) => (r || document).querySelector(s);
  const detailUrl = (c, id) => `detail.html?c=${encodeURIComponent(c)}&id=${encodeURIComponent(id)}`;
  LM.esc = esc;

  // Texte long : paragraphes, retours à la ligne et liens cliquables, le tout échappé
  function rich(text) {
    return esc(text).split(/\n{2,}/).map((p) =>
      '<p>' + p.replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>') + '</p>').join('');
  }
  function animateNumber(el, target) {
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || target === 0) { el.textContent = target; return; }
    let cur = 0; const step = Math.max(1, target / 60);
    const t = setInterval(() => { cur += step; if (cur >= target) { el.textContent = target; clearInterval(t); } else el.textContent = Math.floor(cur); }, 16);
  }

  // ---------- données ----------
  LM.loadSchema = () => schema ? Promise.resolve(schema) : fetch('schema.json').then((r) => r.json()).then((s) => (schema = s));
  LM.loadData = function () {
    if (!dataPromise) {
      dataPromise = fetch('/api/data', { cache: 'no-cache' })
        .then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then((d) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(d)); } catch {} return d; })
        .catch(() => {
          try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (c) { c.offline = true; return c; } } catch {}
          return { ok: false, compteurs: {}, items: {} };
        });
    }
    return dataPromise;
  };

  // ---------- navigation responsive ----------
  LM.initNav = function () {
    const t = $('#navToggle'), m = $('.nav-menu');
    if (!t || !m || t.dataset.bound) return;
    t.dataset.bound = '1';
    t.setAttribute('aria-expanded', 'false');
    t.addEventListener('click', () => { const o = m.classList.toggle('active'); t.setAttribute('aria-expanded', o); });
    m.addEventListener('click', (e) => { if (e.target.closest('a')) { m.classList.remove('active'); t.setAttribute('aria-expanded', 'false'); } });
  };

  // ---------- cartes ----------
  function statusClass(s) { return 'lm-status lm-status-' + slug(s); }
  function cardHTML(col, it, sch) {
    const cfg = sch[col];
    const media = it.image_url
      ? `<div class="lm-card-media"><img src="${esc(safeUrl(it.image_url))}" alt="" loading="lazy" onerror="this.parentNode.classList.add('lm-noimg');this.remove()"></div>`
      : `<div class="lm-card-media lm-noimg"><i class="fas ${cfg.icon}"></i></div>`;
    const date = it.date_evenement || it.date_debut || it.date_creation;
    const exp = col === 'annonces' && it.date_expiration && Date.parse(it.date_expiration) < Date.now();
    const urgent = col === 'annonces' && it.important;
    return `
    <a class="lm-card ${urgent ? 'lm-card-top' : ''}" href="${detailUrl(col, it.id)}" aria-label="${esc(it.titre)} : voir les détails">
      ${media}
      <div class="lm-card-body">
        <div class="lm-card-meta">
          ${it.categorie ? `<span class="lm-chip">${esc(it.categorie)}</span>` : ''}
          ${it.statut ? `<span class="${statusClass(it.statut)}">${esc(it.statut)}</span>` : ''}
          ${urgent ? '<span class="lm-chip lm-chip-hot"><i class="fas fa-star"></i> À la une</span>' : ''}
          ${exp ? '<span class="lm-status lm-status-expiree">Expirée</span>' : ''}
        </div>
        <h3>${esc(it.titre)}</h3>
        <p>${esc(cut(it.description, 140))}</p>
        ${typeof it.avancement === 'number' && it.statut && it.statut !== 'Terminé' && col === 'realisations'
          ? `<div class="lm-progress" aria-label="Avancement ${it.avancement}%"><span style="width:${it.avancement}%"></span></div><small class="lm-progress-txt">${it.avancement}% réalisé</small>` : ''}
        ${(it.technologies || []).length ? `<div class="lm-tags">${it.technologies.slice(0, 4).map((t) => `<span class="tech-tag">${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="lm-card-foot">
          <span class="lm-date"><i class="far fa-calendar"></i> ${esc(fmtDate(date))}</span>
          <span class="lm-more">Voir les détails <i class="fas fa-chevron-right"></i></span>
        </div>
      </div>
    </a>`;
  }
  const skeleton = (n = 3) => Array.from({ length: n }, () => '<div class="lm-card lm-skel"><div class="lm-card-media"></div><div class="lm-card-body"><i></i><i></i><i></i></div></div>').join('');

  // ---------- page liste ----------
  LM.initList = async function (box) {
    const col = box.dataset.collection;
    const grid = $('.lm-grid', box), bar = $('.lm-toolbar', box), count = $('.lm-count', box), more = $('.lm-more-btn', box);
    grid.innerHTML = skeleton();
    const [sch, data] = await Promise.all([LM.loadSchema(), LM.loadData()]);
    const items = (data.items && data.items[col]) || [];
    const cfg = sch[col];
    let cat = 'all', q = '', shown = PAGE_SIZE;

    const cats = [...new Set(items.map((i) => i.categorie).filter(Boolean))];
    if (cats.length > 1) {
      $('.lm-chips', bar).innerHTML = [['all', 'Tous', items.length]].concat(cats.map((c) => [c, c, items.filter((i) => i.categorie === c).length]))
        .map(([v, l, n]) => `<button type="button" class="lm-filter${v === 'all' ? ' active' : ''}" data-v="${esc(v)}">${esc(l)} <b>${n}</b></button>`).join('');
    }
    function draw() {
      const list = items.filter((i) => (cat === 'all' || i.categorie === cat) &&
        (!q || [i.titre, i.description, i.categorie, (i.tags || []).join(' '), (i.technologies || []).join(' ')].join(' ').toLowerCase().includes(q)));
      if (count) count.textContent = `${list.length} ${list.length > 1 ? cfg.label.toLowerCase() : cfg.singular}`;
      if (!list.length) {
        grid.innerHTML = `<div class="lm-empty"><i class="fas ${cfg.icon}"></i><p>${items.length ? 'Aucun résultat pour cette recherche.' : `Aucun élément publié pour le moment. Revenez bientôt.`}</p></div>`;
        if (more) more.hidden = true; return;
      }
      grid.innerHTML = list.slice(0, shown).map((i) => cardHTML(col, i, sch)).join('');
      if (more) more.hidden = list.length <= shown;
    }
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('.lm-filter'); if (!b) return;
      cat = b.dataset.v; shown = PAGE_SIZE;
      bar.querySelectorAll('.lm-filter').forEach((x) => x.classList.toggle('active', x === b)); draw();
    });
    const s = $('input[type=search]', bar);
    if (s) s.addEventListener('input', () => { q = s.value.trim().toLowerCase(); shown = PAGE_SIZE; draw(); });
    if (more) more.addEventListener('click', () => { shown += PAGE_SIZE; draw(); });
    draw();
    if (data.offline) grid.insertAdjacentHTML('beforebegin', '<p class="lm-offline">Connexion indisponible : affichage de la dernière version enregistrée.</p>');
  };

  // ---------- accueil ----------
  LM.initHome = async function () {
    const [sch, data] = await Promise.all([LM.loadSchema(), LM.loadData()]);
    const c = data.compteurs || {};
    document.querySelectorAll('[data-stat]').forEach((el) => animateNumber(el, c[el.dataset.stat] || 0));
    const map = { 'activites-container': 'activites', 'realisations-container': 'realisations', 'formations-home-container': 'formations',
      'partenaires-home-container': 'partenaires', 'annonces-home-container': 'annonces' };
    Object.entries(map).forEach(([id, col]) => {
      const el = document.getElementById(id); if (!el) return;
      const list = ((data.items || {})[col] || []).slice(0, 3);
      el.innerHTML = list.length ? list.map((i) => cardHTML(col, i, sch)).join('')
        : `<div class="lm-empty"><i class="fas ${sch[col].icon}"></i><p>Rien de publié pour le moment.</p></div>`;
      const section = el.closest('section');
      if (section && col === 'annonces' && !list.length) section.hidden = true;
    });
  };

  // ---------- page de détail ----------
  LM.initDetail = async function () {
    const root = $('#detail'); const p = new URLSearchParams(location.search);
    const col = p.get('c'), id = p.get('id');
    const [sch, data] = await Promise.all([LM.loadSchema(), LM.loadData()]);
    const cfg = sch[col];
    const it = cfg && ((data.items || {})[col] || []).find((x) => x.id === id);
    if (!it) {
      root.innerHTML = `<div class="lm-empty"><i class="fas fa-circle-question"></i><p>Cet élément n'existe plus ou n'est pas publié.</p>
        <a class="btn btn-primary" href="${cfg ? cfg.page : 'index.html'}">Retour à la liste</a></div>`;
      document.title = 'Introuvable - Lab_Math'; return;
    }
    document.title = `${it.titre} - Lab_Math`;
    const md = $('meta[name=description]'); if (md) md.content = cut(it.description, 160);

    const fields = cfg.fields;
    const facts = [], ctas = [], sections = [];
    fields.forEach((f) => {
      const v = it[f.key];
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      if (f.fact) facts.push(`<li><i class="fas ${f.icon || 'fa-circle'}"></i><span><small>${esc(f.fact)}</small>${esc(f.type === 'date' ? fmtDate(v) : v)}</span></li>`);
      else if (f.cta) ctas.push(`<a class="btn ${ctas.length ? 'btn-outline' : 'btn-primary'}" target="_blank" rel="noopener noreferrer" href="${esc(f.type === 'email' ? 'mailto:' + v : safeUrl(v))}"><i class="${f.icon && f.icon.includes('brands') ? f.icon : 'fas ' + (f.icon || 'fa-link')}"></i> ${esc(f.cta)}</a>`);
      else if (f.section && f.type === 'textarea') sections.push(`<section class="lm-sec"><h2>${esc(f.section)}</h2><div class="lm-rich">${rich(v)}</div></section>`);
      else if (f.section && f.type === 'tags') sections.push(`<section class="lm-sec"><h2>${esc(f.section)}</h2><div class="lm-tags">${v.map((t) => `<span class="tech-tag">${esc(t)}</span>`).join('')}</div></section>`);
    });
    if (it.tags && it.tags.length) sections.push(`<section class="lm-sec"><h2>Mots-clés</h2><div class="lm-tags">${it.tags.map((t) => `<span class="tech-tag">${esc(t)}</span>`).join('')}</div></section>`);
    if (it.liens && it.liens.length) sections.push(`<section class="lm-sec"><h2>Liens utiles</h2><ul class="lm-links">${it.liens.map((l) =>
      `<li><a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer"><i class="fas fa-arrow-up-right-from-square"></i><span>${esc(l.label)}<small>${esc(cut(l.url.replace(/^https?:\/\//, ''), 60))}</small></span></a></li>`).join('')}</ul></section>`);
    if (it.galerie && it.galerie.length) sections.push(`<section class="lm-sec"><h2>Galerie</h2><div class="lm-gallery">${it.galerie.map((u, n) =>
      `<button type="button" data-n="${n}" aria-label="Agrandir l'image ${n + 1}"><img src="${esc(safeUrl(u))}" alt="" loading="lazy"></button>`).join('')}</div></section>`);

    const prog = (col === 'realisations' && typeof it.avancement === 'number')
      ? `<div class="lm-side-box"><strong>Avancement</strong><div class="lm-progress"><span style="width:${it.avancement}%"></span></div><small class="lm-progress-txt">${it.avancement}% réalisé</small></div>` : '';
    const related = ((data.items || {})[col] || []).filter((x) => x.id !== id).slice(0, 3);

    root.innerHTML = `
      <nav class="lm-crumbs" aria-label="Fil d'Ariane"><a href="index.html">Accueil</a><span>/</span><a href="${cfg.page}">${esc(cfg.label)}</a><span>/</span><b>${esc(cut(it.titre, 50))}</b></nav>
      <header class="lm-dhead">
        <div class="lm-card-meta">
          ${it.categorie ? `<span class="lm-chip">${esc(it.categorie)}</span>` : ''}
          ${it.statut ? `<span class="${statusClass(it.statut)}">${esc(it.statut)}</span>` : ''}
        </div>
        <h1>${esc(it.titre)}</h1>
        <p class="lm-lead">${esc(it.description)}</p>
        <small class="lm-pub"><i class="far fa-clock"></i> Publié le ${esc(fmtDate(it.date_creation))}${it.date_modification && it.date_modification.slice(0, 10) !== (it.date_creation || '').slice(0, 10) ? ` · mis à jour le ${esc(fmtDate(it.date_modification))}` : ''}</small>
      </header>
      ${it.image_url ? `<button type="button" class="lm-cover" data-cover aria-label="Agrandir l'image"><img src="${esc(safeUrl(it.image_url))}" alt="" onerror="this.parentNode.remove()"></button>` : ''}
      <div class="lm-dgrid">
        <div class="lm-dmain">${sections.join('') || '<p class="lm-muted">Aucun détail supplémentaire pour le moment.</p>'}</div>
        <aside class="lm-dside">
          ${prog}
          ${ctas.length ? `<div class="lm-side-box lm-ctas">${ctas.join('')}</div>` : ''}
          ${facts.length ? `<ul class="lm-facts">${facts.join('')}</ul>` : ''}
          <div class="lm-side-box"><strong>Partager</strong><div class="lm-share">
            <button type="button" class="btn btn-outline btn-small" id="lm-copy"><i class="far fa-copy"></i> Copier le lien</button>
            ${navigator.share ? '<button type="button" class="btn btn-outline btn-small" id="lm-share"><i class="fas fa-share-nodes"></i> Partager</button>' : ''}
          </div></div>
        </aside>
      </div>
      ${related.length ? `<section class="lm-related"><h2>Autres ${esc(cfg.label.toLowerCase())}</h2><div class="lm-grid">${related.map((r) => cardHTML(col, r, sch)).join('')}</div></section>` : ''}
      <p class="lm-back"><a class="btn btn-outline" href="${cfg.page}"><i class="fas fa-chevron-left"></i> Retour à la liste</a></p>`;

    // actions
    const copy = $('#lm-copy'); if (copy) copy.onclick = async () => { try { await navigator.clipboard.writeText(location.href); copy.innerHTML = '<i class="fas fa-check"></i> Lien copié'; } catch { prompt('Copiez le lien :', location.href); } };
    const sh = $('#lm-share'); if (sh) sh.onclick = () => navigator.share({ title: it.titre, url: location.href }).catch(() => {});
    // visionneuse d'images
    const imgs = [it.image_url].filter(Boolean).concat(it.galerie || []);
    const open = (u) => lightbox(imgs, Math.max(0, imgs.indexOf(u)));
    const cov = $('[data-cover]'); if (cov) cov.onclick = () => open(it.image_url);
    root.querySelectorAll('.lm-gallery button').forEach((b) => b.onclick = () => open(it.galerie[+b.dataset.n]));
  };

  function lightbox(list, i) {
    const box = document.createElement('div');
    box.className = 'lm-lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const draw = () => {
      box.innerHTML = `<button class="lm-lb-x" aria-label="Fermer"><i class="fas fa-xmark"></i></button>
        ${list.length > 1 ? '<button class="lm-lb-n lm-lb-prev" aria-label="Précédente"><i class="fas fa-chevron-left"></i></button><button class="lm-lb-n lm-lb-next" aria-label="Suivante"><i class="fas fa-chevron-right"></i></button>' : ''}
        <img src="${esc(safeUrl(list[i]))}" alt=""><span class="lm-lb-c">${i + 1} / ${list.length}</span>`;
    };
    const go = (d) => { i = (i + d + list.length) % list.length; draw(); };
    const close = () => { box.remove(); document.removeEventListener('keydown', key); document.body.style.overflow = ''; };
    const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); };
    box.addEventListener('click', (e) => { if (e.target.closest('.lm-lb-x') || e.target === box) close(); else if (e.target.closest('.lm-lb-prev')) go(-1); else if (e.target.closest('.lm-lb-next')) go(1); });
    document.addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    draw(); document.body.appendChild(box);
  }

  // ---------- contact ----------
  LM.initContact = function () {
    const form = $('#contactForm'); if (!form) return;
    const note = document.createElement('p'); note.className = 'lm-formnote'; note.setAttribute('role', 'status'); form.appendChild(note);
    const hp = document.createElement('input'); hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true'); hp.style.cssText = 'position:absolute;left:-9999px;opacity:0';
    form.appendChild(hp);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type=submit], button'); const label = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Envoi…'; note.textContent = ''; note.className = 'lm-formnote';
      try {
        const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          nom: $('#name').value, email: $('#email').value, sujet: $('#subject').value, contenu: $('#message').value, website: hp.value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Erreur lors de l\'envoi.');
        form.reset(); note.textContent = 'Message envoyé. Nous vous répondrons par e-mail.'; note.classList.add('ok');
      } catch (err) { note.textContent = err.message; note.classList.add('err'); }
      btn.disabled = false; btn.innerHTML = label;
    });
  };

  // ---------- démarrage ----------
  document.addEventListener('DOMContentLoaded', () => {
    LM.initNav();
    const y = document.getElementById('currentYear'); if (y) y.textContent = new Date().getFullYear();
    document.querySelectorAll('.lm-list').forEach(LM.initList);
    if ($('#detail')) LM.initDetail();
    LM.initContact();
    if (document.body.dataset.home !== undefined) LM.initHome();
  });
  window.LM = LM;
})();
