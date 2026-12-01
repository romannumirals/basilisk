// Basilisk front end: contour hero, filters, reader drawer, search, pulse chart, colourways.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ROOT = window.WS_ROOT || '';
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (d) => new Date(d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const CATS = ['Energy', 'Transport', 'Cities', 'Nature', 'Policy', 'Business', 'Science'];
  const catColor = (c) => `var(--c${CATS.indexOf(c) + 1 || 1})`;

  // ---------- colourways ----------
  const THEMES = [
    ['arctic', 'Arctic', 'Deep navy, ice blue, lavender', ['#0a1120', '#122038', '#7fd6ff', '#b9a6ff']],
    ['ultraviolet', 'Ultraviolet', 'Night violet, soft pink', ['#0d0618', '#1b0f31', '#b98bff', '#ff7ad9']],
    ['molten', 'Molten', 'Near black, lava orange', ['#140805', '#24130d', '#ff6a2b', '#ffb000']],
    ['lemon', 'Ink and Lemon', 'Black, highlighter yellow', ['#111111', '#1e1e1e', '#f5f500', '#ff5c8a']],
    ['ice', 'Ice', 'Light, electric blue', ['#eaf2ff', '#ffffff', '#1b3cff', '#7a4dff']],
  ];
  const panel = $('.theme-panel');
  const drawThemes = () => {
    const cur = document.documentElement.dataset.theme;
    panel.innerHTML = `<h4>Colourway</h4>${THEMES.map(([id, name, note, sw]) => `<button class="theme-opt" data-theme-id="${id}" aria-pressed="${cur === id}"><span class="theme-sw">${sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span><span>${name}<small>${note}</small></span></button>`).join('')}`;
  };
  document.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-theme-id]');
    if (opt) {
      document.documentElement.dataset.theme = opt.dataset.themeId;
      try { localStorage.setItem('ws-theme', opt.dataset.themeId); } catch {} // raw string, read by the boot script in <head>
      drawThemes(); dispatchEvent(new Event('themechange')); return;
    }
    if (e.target.closest('[data-open-themes]')) { drawThemes(); panel.hidden = !panel.hidden; return; }
    if (!panel.hidden && !e.target.closest('.theme-panel')) panel.hidden = true;
  });

  // ---------- chrome ----------
  const bar = $('.topbar');
  const onScroll = () => {
    bar.classList.toggle('scrolled', scrollY > 20);
    const prog = $('.progress');
    if (prog) prog.style.width = `${Math.min(100, (scrollY / (document.body.scrollHeight - innerHeight)) * 100)}%`;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: 0.1 });
  const observe = () => $$('.reveal:not(.in)').forEach((el) => io.observe(el));
  observe();

  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.card');
    if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`); }
  });

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-share]');
    if (!b) return;
    const url = b.dataset.url ? new URL(b.dataset.url, location.href).href : location.href;
    try { if (navigator.share) await navigator.share({ url, title: document.title }); else { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } } catch {}
  });

  // ---------- contour field (shared by hero and lead art) ----------
  function contours(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w, h, cols, rows, t = opts.seed || 0, mouse = { x: -1e3, y: -1e3 }, raf, visible = true;
    const CELL = opts.cell || 14;
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL) + 1; rows = Math.ceil(h / CELL) + 1;
    };
    // cheap smooth noise from layered sines
    const field = (x, y) => {
      const nx = x / w, ny = y / h;
      let v = Math.sin(nx * 5.1 + t * 0.6) * Math.cos(ny * 4.3 - t * 0.4)
        + 0.6 * Math.sin((nx + ny) * 7.7 + t * 0.9 + (opts.seed || 0))
        + 0.4 * Math.cos(nx * 11.3 - ny * 6.1 - t * 0.5);
      const dx = x - mouse.x, dy = y - mouse.y;
      v += 1.6 * Math.exp(-(dx * dx + dy * dy) / 14000);
      return v;
    };
    const LEVELS = opts.levels || 9;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const grid = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) grid[j * cols + i] = field(i * CELL, j * CELL);
      const accent = cssVar('--accent'), muted = cssVar('--muted');
      for (let l = 0; l < LEVELS; l++) {
        const iso = -2 + (l / (LEVELS - 1)) * 4.4;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
          const a = grid[j * cols + i], b = grid[j * cols + i + 1], c = grid[(j + 1) * cols + i + 1], d = grid[(j + 1) * cols + i];
          const idx = (a > iso) | ((b > iso) << 1) | ((c > iso) << 2) | ((d > iso) << 3);
          if (idx === 0 || idx === 15) continue;
          const x = i * CELL, y = j * CELL, lerp = (p, q) => (iso - p) / (q - p);
          const T = [x + CELL * lerp(a, b), y], R = [x + CELL, y + CELL * lerp(b, c)], B = [x + CELL * lerp(d, c), y + CELL], L = [x, y + CELL * lerp(a, d)];
          const segs = { 1: [L, T], 2: [T, R], 3: [L, R], 4: [R, B], 5: [L, T, R, B], 6: [T, B], 7: [L, B], 8: [B, L], 9: [B, T], 10: [T, R, B, L], 11: [B, R], 12: [R, L], 13: [R, T], 14: [T, L] }[idx];
          for (let s = 0; s < segs.length; s += 2) { ctx.moveTo(...segs[s]); ctx.lineTo(...segs[s + 1]); }
        }
        const hot = l === LEVELS - 2 || l === LEVELS - 1;
        ctx.strokeStyle = hot ? accent : muted;
        ctx.globalAlpha = hot ? 0.9 : 0.18 + (l / LEVELS) * 0.25;
        ctx.lineWidth = hot ? 1.4 : 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    const loop = () => { t += 0.006; draw(); if (!still && visible) raf = requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) loop(); }).observe(canvas);
    canvas.parentElement.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; if (still) draw(); });
    canvas.parentElement.addEventListener('pointerleave', () => { mouse = { x: -1e3, y: -1e3 }; });
    addEventListener('resize', () => { resize(); draw(); });
    addEventListener('themechange', draw);
    resize(); loop();
  }

  // ---------- search (all pages) ----------
  const dataEl = $('#ws-data');
  const loadData = async () => dataEl ? JSON.parse(dataEl.textContent) : (await fetch(`${ROOT}data.json`)).json();
  const searchEl = $('.search');
  let searchData;
  const openSearch = async () => {
    searchData ??= await loadData().catch(() => ({ posts: [], blogs: [] }));
    searchEl.innerHTML = `<div class="search-box"><input placeholder="Search stories and long reads" aria-label="Search"><div class="results"></div></div>`;
    searchEl.hidden = false;
    const input = $('input', searchEl), out = $('.results', searchEl);
    const all = [...searchData.blogs.map((b) => ({ t: b.title, d: b.dek, k: `Blog · ${b.category}`, href: `${ROOT}blog/${b.slug}.html` })),
      ...searchData.posts.map((p) => ({ t: p.title, d: p.summary, k: `${p.category} · ${p.source}`, href: `${ROOT}news/${p.slug}.html` }))];
    const render = () => {
      const q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const hits = all.filter((r) => q.every((w) => `${r.t} ${r.d} ${r.k}`.toLowerCase().includes(w))).slice(0, 12);
      out.innerHTML = hits.map((r, i) => `<a href="${r.href}" class="${i ? '' : 'on'}"><small>${esc(r.k)}</small>${esc(r.t)}</a>`).join('') || '<p class="muted" style="padding:16px">Nothing yet. Try another word.</p>';
    };
    input.addEventListener('input', render);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('.results a', searchEl)?.click(); });
    render(); input.focus();
  };
  searchEl.addEventListener('click', (e) => { if (e.target === searchEl) searchEl.hidden = true; });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-open-search]')) openSearch(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
    if (e.key === 'Escape') { searchEl.hidden = true; panel.hidden = true; closeReader?.(); }
  });

  // ---------- home ----------
  if (!dataEl) return;
  const { posts, blogs } = JSON.parse(dataEl.textContent);
  window.WS_DATA = { posts, blogs, catColor, openStory: (id) => (location.hash = `story/${id}`) };
  contours($('.hero .contours'));

  $('.ticker-track').innerHTML = [...posts.slice(0, 10), ...posts.slice(0, 10)].map((p) => `<a href="#story/${p.id}"><b>${esc(p.category)}</b>${esc(p.title)}</a>`).join('');

  let active = 'All', shown = 9, day = null;
  const saved = new Set(store.get('ws-saved', []));
  const counts = Object.fromEntries(CATS.map((c) => [c, posts.filter((p) => p.category === c).length]));
  const tabs = ['All', ...CATS.filter((c) => counts[c]), ...(saved.size ? ['Saved'] : [])];
  const drawFilters = () => {
    $('.filters').innerHTML = tabs.map((c) => `<button class="chip" role="tab" data-cat="${c}" aria-selected="${c === active}" style="--cat:${catColor(c)}">${CATS.includes(c) ? '<i></i>' : ''}${c}<small>${c === 'All' ? posts.length : c === 'Saved' ? saved.size : counts[c]}</small></button>`).join('');
  };

  const card = (p) => `<button class="card reveal" data-id="${p.id}" style="--cat:${catColor(p.category)}">
<span class="tag">${esc(p.category)}</span><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p>
<span class="meta"><span>${esc(p.source)} · ${fmt(p.date)}</span><span class="save" role="button" data-save="${p.id}" aria-pressed="${saved.has(p.id)}" aria-label="Save">${saved.has(p.id) ? '★' : '☆'}</span></span></button>`;

  const visible = () => posts.filter((p) => (active === 'All' || (active === 'Saved' ? saved.has(p.id) : p.category === active)) && (!day || new Date(p.date).toDateString() === day));

  const drawGrid = () => {
    const list = visible();
    const lead = active === 'All' && !day ? (list.find((p) => p.featured) || list[0]) : null;
    const rest = list.filter((p) => p !== lead);
    $('.lead-wrap').innerHTML = lead ? `<button class="lead reveal" data-id="${lead.id}" style="--cat:${catColor(lead.category)}"><div class="lead-art"><canvas></canvas></div>
<div class="lead-body"><p class="eyebrow"><span class="tag">${esc(lead.category)}</span>Lead story</p><h3>${esc(lead.title)}</h3><p class="muted" style="margin:0">${esc(lead.summary)}</p><span class="eyebrow">${esc(lead.source)} · ${fmt(lead.date)}</span></div></button>` : '';
    if (lead) contours($('.lead-art canvas'), { cell: 12, levels: 7, seed: 3 });
    $('.grid').innerHTML = rest.slice(0, shown).map(card).join('') || `<div class="empty">${active === 'Saved' ? 'Star a story to keep it here.' : 'No stories here yet.'}</div>`;
    $('.more').hidden = rest.length <= shown;
    observe(); dispatchEvent(new CustomEvent('ws:render'));
  };

  $('.filters').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    active = c.dataset.cat; day = null; shown = 9; drawFilters(); drawGrid(); drawPulse();
  });
  $('.more').addEventListener('click', () => { shown += 9; drawGrid(); });
  // endless feed: load the next batch as the reader nears the bottom
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !$('.more').hidden) { shown += 9; drawGrid(); } }, { rootMargin: '600px' }).observe($('.more'));
  window.WS_DATA.setFilter = (c) => { active = c; day = null; shown = 9; drawFilters(); drawGrid(); drawPulse(); };

  // pulse: last 7 days of stories, stacked by category
  const drawPulse = () => {
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); return d; });
    const per = days.map((d) => posts.filter((p) => new Date(p.date).toDateString() === d.toDateString()));
    const max = Math.max(1, ...per.map((l) => l.length));
    $('.pulse').innerHTML = days.map((d, i) => `<button class="day" data-day="${d.toDateString()}" aria-label="${per[i].length} stories on ${fmt(d)}" style="opacity:${day && day !== d.toDateString() ? 0.35 : 1}">
${CATS.map((c) => { const n = per[i].filter((p) => p.category === c).length; return n ? `<span style="--cat:${catColor(c)};height:${(n / max) * 100}%"></span>` : ''; }).join('')}<label>${d.toLocaleDateString('en-CA', { weekday: 'short' })}</label></button>`).join('');
  };
  $('.pulse').addEventListener('click', (e) => {
    const d = e.target.closest('.day'); if (!d) return;
    day = day === d.dataset.day ? null : d.dataset.day; active = 'All'; drawFilters(); drawGrid(); drawPulse();
    if (day) $('#news').scrollIntoView();
  });

  $('.blog-row').innerHTML = blogs.slice(0, 3).map((b) => `<a class="post reveal" href="blog/${b.slug}.html" style="--cat:${catColor(b.category)}"><span class="eyebrow"><span class="tag">${esc(b.category)}</span>${b.minutes} min read</span><h3>${esc(b.title)}</h3><p>${esc(b.dek)}</p><span class="go">Read <span aria-hidden="true">&rarr;</span></span></a>`).join('') || '<div class="empty">Long reads are on the way.</div>';

  // reader drawer, deep linkable via #story/<id>
  const reader = $('.reader'), rp = $('.reader-panel');
  const openReader = (id) => {
    const i = posts.findIndex((p) => p.id === id); if (i < 0) return;
    const p = posts[i], prev = posts[i - 1], next = posts[i + 1];
    rp.style.setProperty('--cat', catColor(p.category));
    rp.innerHTML = `<button class="x" data-close aria-label="Close">✕</button>
<p class="eyebrow"><span class="tag">${esc(p.category)}</span>${fmt(p.date)} · ${esc(p.source)}</p><h2>${esc(p.title)}</h2><p class="lede">${esc(p.summary)}</p>
${p.take ? `<div class="take"><span class="eyebrow">Our take</span><p>${esc(p.take)}</p></div>` : ''}
<div class="article-actions"><a class="pill solid" href="${esc(p.link)}" target="_blank" rel="noopener">Full story at ${esc(p.source)} ↗</a><button class="pill" data-share data-url="news/${p.slug}.html">Share</button><button class="pill" data-save="${p.id}" aria-pressed="${saved.has(p.id)}">${saved.has(p.id) ? '★ Saved' : '☆ Save'}</button></div>
<div class="nextprev">${prev ? `<a class="pill" href="#story/${prev.id}">← Newer</a>` : '<span></span>'}${next ? `<a class="pill" href="#story/${next.id}">Older →</a>` : ''}</div>`;
    reader.hidden = false; requestAnimationFrame(() => reader.classList.add('open'));
    dispatchEvent(new CustomEvent('ws:read', { detail: { id: p.id, panel: rp } }));
    document.body.style.overflow = 'hidden'; $('.x', rp).focus();
  };
  var closeReader = () => {
    if (reader.hidden) return;
    reader.classList.remove('open'); document.body.style.overflow = '';
    setTimeout(() => (reader.hidden = true), 400);
    if (location.hash.startsWith('#story/')) history.replaceState(null, '', location.pathname + '#news');
  };
  const route = () => { const m = location.hash.match(/^#story\/(\w+)/); m ? openReader(m[1]) : closeReader(); };
  addEventListener('hashchange', route); route();

  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-save]');
    if (s) {
      e.stopPropagation(); const id = s.dataset.save;
      saved.has(id) ? saved.delete(id) : saved.add(id); store.set('ws-saved', [...saved]);
      if (saved.size && !tabs.includes('Saved')) tabs.push('Saved');
      const on = saved.has(id);
      $$(`[data-save="${id}"]`).forEach((el) => { el.setAttribute('aria-pressed', on); el.textContent = el.classList.contains('save') ? (on ? '★' : '☆') : on ? '★ Saved' : '☆ Save'; });
      drawFilters(); if (active === 'Saved') drawGrid();
      return;
    }
    if (e.target.closest('[data-close]')) return closeReader();
    const c = e.target.closest('.card[data-id], .lead[data-id]');
    if (c) location.hash = `story/${c.dataset.id}`;
  });

  drawFilters(); drawGrid(); drawPulse();
})();
