// Basilisk ad slots. Creatives, logo, images and video come from site.config.json "ads" (window.COIL_ADS).
// Slots: [data-ad="banner"], [data-ad="rect"], an in-feed card in the news grid,
// and a full-screen video slide inside the briefing deck (engage.js calls window.COIL_AD_HTML).
(() => {
  const A = window.COIL_ADS;
  if (!A || !A.creatives?.length) return;
  const R = window.WS_ROOT || '';
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let n = Math.floor(Math.random() * A.creatives.length);
  const next = () => A.creatives[n++ % A.creatives.length];
  const label = `<span class="ad-label">Sponsored</span>`;
  const logo = A.logo ? `<img class="ad-logo on-dark" src="${R}${A.logo}" alt="${esc(A.advertiser)}"><img class="ad-logo on-light" src="${R}${A.logo.replace('.svg', '-dark.svg')}" alt="${esc(A.advertiser)}">` : `<strong>${esc(A.advertiser)}</strong>`;

  const unit = (kind, c = next()) => `<a class="ad-unit ad-${kind}" href="${esc(A.url)}" target="_blank" rel="sponsored noopener">
<span class="ad-copy"><span class="ad-top">${logo}${label}</span><strong>${esc(c.headline)}</strong><span class="ad-body">${esc(c.body)}</span><span class="ad-cta">${esc(c.cta)} <span aria-hidden="true">→</span></span></span></a>`;

  document.querySelectorAll('[data-ad]').forEach((slot) => { slot.innerHTML = unit(slot.dataset.ad); });

  // one native card in the feed, after the 5th story, re-added on every redraw
  addEventListener('ws:render', () => {
    const grid = document.querySelector('.grid');
    if (!grid || grid.querySelector('.ad-feed')) return;
    const cards = grid.querySelectorAll('.card');
    if (cards.length >= 5) cards[4].insertAdjacentHTML('afterend', unit('feed'));
  });

  // briefing deck: their 15 second vertical video, story-ad style
  // briefing deck: a full-screen logo and text slide, same as the other ads
  window.COIL_AD_HTML = () => unit('slide');
  // play the video only while its slide is on screen
  new MutationObserver(() => {
    document.querySelectorAll('.ad-slide video').forEach((v) => {
      const on = v.closest('.slide')?.classList.contains('on');
      if (on && v.paused) v.play().catch(() => {}); else if (!on && !v.paused) v.pause();
    });
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
