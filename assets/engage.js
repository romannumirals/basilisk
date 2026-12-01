// Basilisk engagement layer. Everything stays in the reader's own browser.
// Ideas used: goal gradient (progress ring), completion drive (caught up state),
// streaks, novelty ("new since your last visit"), curiosity gap (up next teasers),
// low friction (2 minute briefing deck), personal relevance (topic affinity).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'ws-eng';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const st = Object.assign({ read: [], aff: {}, streak: 0 }, load());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

  // ---------- visit + streak ----------
  const today = dayKey();
  if (!sessionStorage.getItem('ws-session')) {
    try { sessionStorage.setItem('ws-session', '1'); } catch {}
    st.prevVisit = st.lastVisit || 0;
    st.lastVisit = Date.now();
    const y = dayKey(new Date(Date.now() - 864e5));
    st.streak = st.lastDay === today ? st.streak : st.lastDay === y ? st.streak + 1 : 1;
    st.lastDay = today;
    save();
  }
  const read = new Set(st.read);

  // ---------- page-wide effects ----------
  const spot = $('.spot');
  addEventListener('pointermove', (e) => { if (spot) { spot.style.setProperty('--x', `${e.clientX}px`); spot.style.setProperty('--y', `${e.clientY}px`); } }, { passive: true });
  const rotor = $('.rotor');
  if (rotor && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const words = ['moves.', 'builds.', 'grows.', 'happens.', 'turns.'];
    let i = 0;
    setInterval(() => {
      rotor.classList.add('out');
      setTimeout(() => { i = (i + 1) % words.length; rotor.textContent = words[i]; rotor.classList.remove('out'); }, 380);
    }, 2800);
  }
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.card, .post');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -5, ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
    c.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
  });
  document.addEventListener('pointerout', (e) => { const c = e.target.closest?.('.card, .post'); if (c && !c.contains(e.relatedTarget)) c.style.transform = ''; });

  // streak chip (all pages)
  const chip = $('.streak');
  const drawStreak = () => {
    if (!chip || st.streak < 2) return;
    chip.hidden = false;
    chip.innerHTML = `<span class="flame"></span>${st.streak} day streak`;
    chip.title = 'Days in a row you have checked in';
  };
  drawStreak();

  const D = window.WS_DATA;
  if (!D) return; // story and blog pages stop here
  const { posts, blogs, catColor, openStory } = D;
  const TODAY_SET = posts.slice(0, 12);
  const readCount = () => TODAY_SET.filter((p) => read.has(p.id)).length;
  const isNew = (p) => st.prevVisit && new Date(p.publishedAt || p.date).getTime() > st.prevVisit && !read.has(p.id);

  // ---------- "today" panel with progress ring ----------
  const ring = (n, total, size = 54) => {
    const r = size / 2 - 4, c = 2 * Math.PI * r, f = total ? n / total : 0;
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"/></svg>`;
  };
  const todayEl = $('.today');
  const drawToday = () => {
    if (!todayEl) return;
    const n = readCount(), total = TODAY_SET.length, fresh = posts.filter(isNew).length;
    const left = total - n;
    const line = left === 0 ? '<strong>You are all caught up.</strong> New stories land every morning.'
      : fresh ? `<strong><span class="count" data-to="${fresh}">0</span> new</strong> since your last visit. ${left} to go to be caught up.`
      : n ? `<strong>${n} of ${total}</strong> read. Just ${left} more to be fully caught up.`
      : `<strong><span class="count" data-to="${total}">0</span> stories</strong> worth your time today. About ${Math.max(1, Math.round(total * 0.2))} minutes.`;
    todayEl.hidden = false;
    todayEl.innerHTML = `${ring(n, total)}<p>${line}</p>`;
    $$('.count', todayEl).forEach((el) => {
      const to = +el.dataset.to, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  };
  drawToday();

  // ---------- card states ----------
  const decorate = () => {
    $$('.card[data-id], .lead[data-id]').forEach((c) => {
      const p = posts.find((x) => x.id === c.dataset.id);
      if (!p) return;
      c.classList.toggle('is-read', read.has(p.id));
      if (isNew(p) && !$('.new-badge', c)) c.insertAdjacentHTML('afterbegin', '<span class="new-badge">New</span>');
      const words = (p.summary || '').split(/\s+/).length;
      const meta = $('.meta span', c);
      if (meta && !meta.dataset.t) { meta.dataset.t = 1; meta.insertAdjacentHTML('beforeend', ` · ${Math.max(20, Math.round((words / 230) * 60 / 10) * 10)} sec`); }
    });
  };
  addEventListener('ws:render', decorate);
  decorate();

  // ---------- reading: mark, learn, tease the next one ----------
  const nextFor = (p) => {
    const unread = posts.filter((x) => x.id !== p.id && !read.has(x.id));
    const score = (x) => (st.aff[x.category] || 0) * 2 + (x.category === p.category ? 3 : 0) - posts.indexOf(x) * 0.15;
    return unread.sort((a, b) => score(b) - score(a))[0];
  };
  const markRead = (p) => {
    if (read.has(p.id)) return;
    read.add(p.id); st.read = [...read].slice(-300);
    st.aff[p.category] = (st.aff[p.category] || 0) + 1;
    save(); drawToday(); decorate();
  };
  addEventListener('ws:read', (e) => {
    const p = posts.find((x) => x.id === e.detail.id);
    if (!p) return;
    markRead(p);
    const nx = nextFor(p), left = TODAY_SET.length - readCount();
    const panel = e.detail.panel;
    $('.nextprev', panel)?.remove();
    panel.querySelector('.article-actions')?.insertAdjacentHTML('afterend', `<div class="react"><span class="eyebrow">How was this?</span>${[['useful', 'Useful'], ['wow', 'Surprising'], ['more', 'More like this']].map(([k, l]) => `<button class="react-btn" data-react="${k}" data-cat="${esc(p.category)}">${l}</button>`).join('')}</div>`);
    panel.insertAdjacentHTML('beforeend', nx
      ? `<div class="upnext" style="--cat:${catColor(nx.category)}"><span class="eyebrow">Up next${left > 0 ? ` · ${left} left to be caught up` : ''}</span>
<button class="upnext-card" data-next="${nx.id}"><span class="tag">${esc(nx.category)}</span><strong>${esc(nx.title)}</strong><span class="muted">${esc(nx.summary.split('. ')[0])}.</span><span class="go">Next story in <b class="cd">8</b>s <kbd>→</kbd></span><span class="cd-bar"></span></button><button class="link-btn" data-stop-auto>Stay on this story</button></div>`
      : `<div class="upnext done">${ring(1, 1, 44)}<div><strong>That is everything for now.</strong><p class="muted">Fresh stories land every morning. Try a long read while you are here.</p>${blogs[0] ? `<a class="pill" href="blog/${blogs[0].slug}.html">${esc(blogs[0].title)}</a>` : ''}</div></div>`);
  });
  document.addEventListener('click', (e) => { const n = e.target.closest('[data-next]'); if (n) { stopAuto(); openStory(n.dataset.next); } });
  // autoplay the next story, cancelled by any sign the reader is still busy
  let auto;
  const stopAuto = () => { clearInterval(auto); auto = null; $$('.upnext .go').forEach((g) => (g.innerHTML = 'Keep reading <kbd>→</kbd>')); $$('.cd-bar, [data-stop-auto]').forEach((x) => x.remove()); };
  addEventListener('ws:read', () => {
    clearInterval(auto);
    let s = 8; const card = $('.reader-panel .upnext-card');
    if (!card) return;
    auto = setInterval(() => { s--; const cd = $('.reader-panel .cd'); if (cd) cd.textContent = s; if (s <= 0) { const id = card.dataset.next; stopAuto(); openStory(id); } }, 1000);
    const panel = $('.reader-panel');
    ['wheel', 'touchmove', 'keydown'].forEach((ev) => panel.addEventListener(ev, (x) => { if (x.key !== 'ArrowRight') stopAuto(); }, { once: true }));
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-stop-auto], [data-close]')) stopAuto();
    const r = e.target.closest('[data-react]');
    if (r) {
      st.aff[r.dataset.cat] = (st.aff[r.dataset.cat] || 0) + (r.dataset.react === 'more' ? 3 : 1); save();
      $$('.react-btn', r.parentElement).forEach((b) => b.classList.toggle('on', b === r));
      r.insertAdjacentHTML('beforeend', '<i class="burst"></i>');
      drawForYou();
    }
  });
  document.addEventListener('keydown', (e) => {
    if ($('.reader.open') && (e.key === 'ArrowRight' || e.key === 'j')) $('[data-next]')?.click();
  });

  // ---------- briefing deck ----------
  const deck = document.createElement('div');
  deck.className = 'deck'; deck.hidden = true;
  document.body.append(deck);
  let slides = [], at = 0, timer, t0, paused = false, elapsed = 0;
  const DUR = 9000;

  const slideHTML = (p, i) => `<div class="slide" style="--cat:${catColor(p.category)}"><div class="slide-glow"></div>
<span class="eyebrow"><span class="tag">${esc(p.category)}</span>${esc(p.source)}</span>
<h2>${esc(p.title)}</h2><p>${esc(p.summary)}</p>
<div class="slide-actions"><a class="pill" href="${esc(p.link)}" target="_blank" rel="noopener">Full story ↗</a><button class="pill" data-deck-open="${p.id}">Our take and more</button></div>
<span class="slide-n">${slides.filter((s, k) => s && !s.ad && k <= i).length} / ${slides.filter((s) => s && !s.ad).length}</span></div>`;

  const endHTML = () => `<div class="slide end"><div class="slide-glow"></div>${ring(1, 1, 80)}
<h2>You are caught up.</h2><p>${st.streak >= 2 ? `That is ${st.streak} days in a row. ` : ''}New stories land every morning. Come back tomorrow to keep your streak going.</p>
${blogs[0] ? `<a class="end-read" href="blog/${blogs[0].slug}.html"><span class="eyebrow">Got 3 more minutes?</span><strong>${esc(blogs[0].title)}</strong></a>` : ''}
<div class="slide-actions"><button class="pill solid" data-deck-close>Browse everything</button></div></div>`;

  const show = (i) => {
    at = Math.max(0, Math.min(slides.length - 1, i));
    $$('.slide', deck).forEach((s, k) => s.classList.toggle('on', k === at));
    $$('.bars i', deck).forEach((b, k) => { b.style.setProperty('--p', k < at ? 1 : 0); b.classList.toggle('now', k === at); });
    const p = slides[at];
    if (p?.ad) {} else if (p) markRead(p); else confetti();
    elapsed = 0; t0 = performance.now(); tick();
  };
  const tick = () => {
    cancelAnimationFrame(timer);
    if (deck.hidden || !slides[at]) return;
    const loop = (t) => {
      if (!paused) elapsed += t - t0;
      t0 = t;
      const bar = $$('.bars i', deck)[at];
      if (bar) bar.style.setProperty('--p', Math.min(1, elapsed / DUR));
      if (elapsed >= DUR) return show(at + 1);
      timer = requestAnimationFrame(loop);
    };
    timer = requestAnimationFrame(loop);
  };
  const openDeck = (cat) => {
    const pool = cat ? posts.filter((p) => p.category === cat) : posts;
    const unread = pool.filter((p) => !read.has(p.id));
    slides = [...(unread.length >= (cat ? 1 : 3) ? unread : pool).slice(0, 8), null];
    if (window.COIL_AD_HTML && slides.length > 5) slides.splice(4, 0, { ad: true });
    deck.innerHTML = `<div class="bars">${slides.map(() => '<i></i>').join('')}</div><button class="x" data-deck-close aria-label="Close">✕</button>
<div class="slides">${slides.map((p, i) => (p?.ad ? `<div class="slide ad-slide">${window.COIL_AD_HTML()}</div>` : p ? slideHTML(p, i) : endHTML())).join('')}</div>
<button class="tap prev" aria-label="Previous"></button><button class="tap next" aria-label="Next"></button>`;
    deck.hidden = false; document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => deck.classList.add('open'));
    show(0);
  };
  const closeDeck = () => {
    deck.classList.remove('open'); document.body.style.overflow = '';
    cancelAnimationFrame(timer); setTimeout(() => (deck.hidden = true), 300);
    if (location.hash === '#briefing') history.replaceState(null, '', location.pathname);
  };
  deck.addEventListener('click', (e) => {
    if (e.target.closest('[data-deck-close]')) { closeDeck(); $('#news')?.scrollIntoView(); return; }
    const o = e.target.closest('[data-deck-open]');
    if (o) { closeDeck(); setTimeout(() => openStory(o.dataset.deckOpen), 320); return; }
    if (e.target.closest('.tap.next')) show(at + 1);
    if (e.target.closest('.tap.prev')) show(at - 1);
  });
  deck.addEventListener('pointerdown', (e) => { if (e.target.closest('.tap')) paused = true; deck.dataset.sx = e.clientX; deck.dataset.sy = e.clientY; });
  deck.addEventListener('pointerup', (e) => {
    paused = false;
    const dx = e.clientX - (+deck.dataset.sx || e.clientX), dy = e.clientY - (+deck.dataset.sy || e.clientY);
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 60) show(at + ((Math.abs(dy) > Math.abs(dx) ? dy : dx) < 0 ? 1 : -1));
  });
  let wheelLock = 0;
  deck.addEventListener('wheel', (e) => { e.preventDefault(); if (Date.now() < wheelLock || Math.abs(e.deltaY) < 25) return; wheelLock = Date.now() + 700; show(at + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });
  document.addEventListener('keydown', (e) => {
    if (deck.hidden) return;
    if (['ArrowRight', 'ArrowDown', ' '].includes(e.key)) { e.preventDefault(); show(at + 1); }
    if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); show(at - 1); }
    if (e.key === 'Escape') closeDeck();
  });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-briefing]'); if (b) openDeck(b.dataset.briefing || undefined); });
  if (location.hash === '#briefing') openDeck();
  addEventListener('hashchange', () => location.hash === '#briefing' && openDeck());

  // ---------- confetti on being caught up ----------
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div'); box.className = 'confetti';
    const cols = ['--c1', '--c2', '--c3', '--c4', '--c5'];
    box.innerHTML = Array.from({ length: 60 }, (_, i) => `<i style="--dx:${(Math.random() - 0.5) * 900}px;--dy:${-200 - Math.random() * 500}px;--r:${Math.random() * 720}deg;--d:${0.9 + Math.random() * 0.8}s;background:var(${cols[i % 5]})"></i>`).join('');
    document.body.append(box); setTimeout(() => box.remove(), 2200);
  }
  addEventListener('ws:read', () => { if (readCount() === TODAY_SET.length && !(st.celebrated || []).includes(today)) { st.celebrated = [today]; save(); confetti(); } });

  // ---------- topic bubbles with unread rings ----------
  const bubbles = $('.bubbles');
  const drawBubbles = () => {
    if (!bubbles) return;
    const cats = [...new Set(posts.map((p) => p.category))].sort((a, b) => (st.aff[b] || 0) - (st.aff[a] || 0));
    bubbles.innerHTML = `<button class="bubble" data-briefing><span class="b-ring all"><span>All</span></span><small>Briefing</small></button>` + cats.map((c) => {
      const un = posts.filter((p) => p.category === c && !read.has(p.id)).length;
      return `<button class="bubble${un ? '' : ' seen'}" data-briefing="${esc(c)}" style="--cat:${catColor(c)}"><span class="b-ring"><span>${esc(c.slice(0, 2))}</span>${un ? `<em>${un}</em>` : ''}</span><small>${esc(c)}</small></button>`;
    }).join('');
  };
  drawBubbles(); addEventListener('ws:read', drawBubbles);

  // ---------- because you read ----------
  const fy = $('.foryou');
  function drawForYou() {
    if (!fy) return;
    const top = Object.entries(st.aff).sort((a, b) => b[1] - a[1])[0];
    const picks = top && top[1] >= 2 ? posts.filter((p) => p.category === top[0] && !read.has(p.id)).slice(0, 6) : [];
    fy.hidden = !picks.length;
    if (!picks.length) return;
    fy.innerHTML = `<div class="fy-head"><span class="eyebrow">Picked for you</span><h3>Because you read ${esc(top[0])}</h3></div><div class="fy-row">${picks.map((p) => `<button class="fy-card" data-next="${p.id}" style="--cat:${catColor(p.category)}"><span class="tag">${esc(p.category)}</span><strong>${esc(p.title)}</strong><span class="muted">${esc(p.source)}</span></button>`).join('')}</div>`;
  }
  drawForYou(); addEventListener('ws:read', drawForYou);

  // ---------- floating "new stories" pill ----------
  const freshCount = posts.filter(isNew).length;
  if (freshCount) {
    const pill = document.createElement('button');
    pill.className = 'new-pill'; pill.innerHTML = `<span>↑</span> ${freshCount} new ${freshCount === 1 ? 'story' : 'stories'}`;
    document.body.append(pill);
    pill.addEventListener('click', () => { $('#news').scrollIntoView({ behavior: 'smooth' }); pill.hidden = true; });
    addEventListener('scroll', () => pill.classList.toggle('show', scrollY > innerHeight * 1.2), { passive: true });
  }

  // ---------- leaving early? a gentle nudge, once per visit ----------
  document.addEventListener('mouseout', (e) => {
    if (e.clientY > 0 || e.relatedTarget || sessionStorage.getItem('ws-nudged') || readCount() >= TODAY_SET.length) return;
    try { sessionStorage.setItem('ws-nudged', '1'); } catch {}
    const n = document.createElement('div');
    n.className = 'nudge';
    n.innerHTML = `${ring(readCount(), TODAY_SET.length, 40)}<p><strong>${TODAY_SET.length - readCount()} stories left</strong> to be caught up. Two minutes, tops.</p><button class="pill solid" data-briefing>Catch up</button><button class="x small" aria-label="Dismiss">✕</button>`;
    document.body.append(n);
    requestAnimationFrame(() => n.classList.add('in'));
    n.addEventListener('click', (ev) => { if (ev.target.closest('.x, [data-briefing]')) n.remove(); });
    setTimeout(() => n.remove(), 12000);
  });
})();
