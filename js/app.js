/* Alter — shared storefront behaviour.
   Builds the header, footer, bag drawer, search and welcome offer on every page,
   and exposes a small API (window.Shop) for the page scripts. */
(function () {
  'use strict';

  const { PRODUCTS, STEPS, ARTICLES, FREE_SHIPPING, PROMOS } = window.ALTER;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '$' + Number(n).toFixed(2);
  const product = (id) => PRODUCTS.find((p) => p.id === id);
  const productUrl = (p) => `product.html?id=${p.id}`;
  const stepLabel = (p) => (STEPS[p.step] ? STEPS[p.step].label : p.type);

  /* ---------- persistence ---------- */
  const read = (key, fallback) => {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* storage unavailable (private mode): state simply lasts for this page */
    }
  };

  /* ---------- bag ---------- */
  const state = {
    cart: read('alter.cart', []).filter((l) => product(l.id) && product(l.id).variants[l.v]),
    favs: read('alter.favs', []).filter((id) => product(id)),
    promo: read('alter.promo', null),
  };
  if (state.promo && !PROMOS[state.promo]) state.promo = null;

  const lineInfo = (l) => {
    const p = product(l.id);
    const v = p.variants[l.v];
    return { p, v, total: v.price * l.qty };
  };
  const cartCount = () => state.cart.reduce((n, l) => n + l.qty, 0);
  const cartSubtotal = () => state.cart.reduce((n, l) => n + lineInfo(l).total, 0);

  function saveCart() {
    write('alter.cart', state.cart);
    write('alter.promo', state.promo);
    renderCart();
    document.dispatchEvent(new CustomEvent('cart:change'));
  }
  function addToCart(id, v = 0, qty = 1, open = true) {
    const line = state.cart.find((l) => l.id === id && l.v === v);
    if (line) line.qty = Math.min(99, line.qty + qty);
    else state.cart.push({ id, v, qty });
    saveCart();
    if (open) openDrawer();
  }
  function setQty(index, qty) {
    if (qty <= 0) state.cart.splice(index, 1);
    else state.cart[index].qty = Math.min(99, qty);
    saveCart();
  }

  /* ---------- favourites ---------- */
  const isFav = (id) => state.favs.includes(id);
  function toggleFav(id) {
    if (isFav(id)) state.favs = state.favs.filter((f) => f !== id);
    else state.favs.push(id);
    write('alter.favs', state.favs);
    $$(`.fav[data-fav="${id}"]`).forEach((b) => b.setAttribute('aria-pressed', String(isFav(id))));
    updateCounts();
    document.dispatchEvent(new CustomEvent('favs:change'));
    toast(isFav(id) ? 'Saved to favorites' : 'Removed from favorites');
  }

  /* ---------- templates ---------- */
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.4A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 8.5 1.8c0 6.2-8.5 11.1-8.5 11.1Z"/></svg>';
  // small line icons for the header utilities (Figma: Search / heart / cart)
  const ICON_SEARCH = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg>';
  const ICON_HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.4A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 8.5 1.8c0 6.2-8.5 11.1-8.5 11.1Z"/></svg>';
  const ICON_BAG = '<svg viewBox="0 0 20 18" aria-hidden="true"><path d="M1 1.5h3l2 10h10.5l2-7H5"/><circle cx="7.5" cy="15.5" r="1.2"/><circle cx="15" cy="15.5" r="1.2"/></svg>';
  const TRASH = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4.2h11M6.2 4.2V2.6h3.6v1.6M3.9 4.2l.7 9.2h6.8l.7-9.2M6.7 6.8v4.2M9.3 6.8v4.2"/></svg>';
  const CLOSE = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="m1 1 12 12M13 1 1 13"/></svg>';

  function priceHtml(p, v = 0) {
    const variant = p.variants[v];
    const from = p.id === 'gift-card' && v === 0 ? 'From ' : '';
    return variant.compareAt
      ? `<span class="price"><s>${money(variant.compareAt)}</s>${money(variant.price)}</span>`
      : `<span class="price">${from}${money(variant.price)}</span>`;
  }
  function badgeHtml(p) {
    const v = p.variants[0];
    if (v.compareAt) return `<span class="badge sale">-${Math.round((1 - v.price / v.compareAt) * 100)}%</span>`;
    return p.badge ? `<span class="badge">${esc(p.badge)}</span>` : '';
  }
  function cardHtml(p, opts = {}) {
    const quick = p.variants.length > 1 && p.id === 'gift-card' ? 'Choose amount' : 'Add to bag';
    return `
    <article class="card${opts.reveal === false ? '' : ' reveal'}" data-id="${p.id}">
      <a class="card-media" href="${productUrl(p)}" aria-label="${esc(p.name)}">
        <img src="${p.card}" alt="${esc(p.name)} — ${esc(p.type)}" loading="lazy" width="700" height="770">
        <img class="alt" src="${p.hover}" alt="" loading="lazy" width="700" height="770">
      </a>
      ${badgeHtml(p)}
      <button class="fav" data-fav="${p.id}" aria-pressed="${isFav(p.id)}" aria-label="Save ${esc(p.name)} to favorites">${HEART}</button>
      ${opts.quick === false ? '' : `<button class="quick" data-quick="${p.id}">${quick} +</button>`}
      <div class="card-info">
        <a href="${productUrl(p)}"><span class="name">${esc(p.name)}</span><span class="cat">${esc(stepLabel(p))} · ${esc(p.size)}</span></a>
        ${priceHtml(p)}
      </div>
    </article>`;
  }

  /* ---------- card hover: morphing ink splatter ----------
     The box image is masked by an animated SVG (built below as a data URL).
     Its blobs shrink at different speeds and drift toward the centre, and the
     turbulence that roughens their edges changes while they shrink, so the
     edge boils and spreads instead of just scaling. A new data URL restarts
     the SVG's own timeline; a negative `begin` lets a reversal pick up from
     wherever the previous run had got to. */
  // tuned values: duration (ms), easing (cubic-bezier), edge raggedness
  const SPLAT = {
    ms: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 500,
    ease: '0.65 0 0.35 1',
    intensity: 0.4, // multiplies the noise displacement on the blob edges
  };
  // [cx, cy, r, share of the run it takes to vanish] in a 100 x 110 card
  const SPLAT_BLOBS = [
    [50, 55, 0, 1], // r is set per run: just past the corners (74 away) plus the splatter reach
    [16, 18, 17, 0.62],
    [86, 22, 15, 0.7],
    [90, 82, 16, 0.58],
    [12, 90, 14, 0.72],
    [54, 6, 11, 0.55],
    [44, 106, 12, 0.6],
    [24, 58, 10, 0.8],
    [78, 50, 9, 0.85],
  ];

  function splatSvg(out, beginMs) {
    const SPLAT_MS = SPLAT.ms;
    const SPLINE = `calcMode="spline" keyTimes="0;1" keySplines="${SPLAT.ease}"`;
    const seed = Math.floor(Math.random() * 999);
    const at = `begin="${beginMs}ms" fill="freeze"`;
    const k = SPLAT.intensity;
    const d = (v) => Math.round(v * k); // displacement scaled by intensity
    const blobs = SPLAT_BLOBS.map(([cx, cy, r, share], i) => {
      if (i === 0) r = 74 + d(9); // big blob covers the card even with ragged edges
      const dur = Math.round(SPLAT_MS * share);
      // out: shrink and drift inward; in: the reverse, ending where it started
      const rv = out ? `${r};0` : `0;${r}`;
      const mx = ((cx + 50) / 2).toFixed(1);
      const my = ((cy + 55) / 2).toFixed(1);
      const xv = out ? `${cx};${mx}` : `${mx};${cx}`;
      const yv = out ? `${cy};${my}` : `${my};${cy}`;
      const begin = out ? beginMs : beginMs + (SPLAT_MS - dur); // grow back last-in-first-out
      const a = `dur="${dur}ms" begin="${begin}ms" fill="freeze" ${SPLINE}`;
      return `<circle cx="${cx}" cy="${cy}" r="${out ? r : 0}">` +
        `<animate attributeName="r" values="${rv}" ${a}/>` +
        `<animate attributeName="cx" values="${xv}" ${a}/>` +
        `<animate attributeName="cy" values="${yv}" ${a}/></circle>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 110" preserveAspectRatio="none">` +
      `<filter id="s" x="-30%" y="-30%" width="160%" height="160%">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="${seed}">` +
      `<animate attributeName="baseFrequency" values="0.03;0.075" dur="${SPLAT_MS}ms" ${at}/></feTurbulence>` +
      `<feDisplacementMap in="SourceGraphic" scale="10" xChannelSelector="R" yChannelSelector="G">` +
      `<animate attributeName="scale" values="${d(14)};${d(34)};${d(18)}" keyTimes="0;0.5;1" dur="${SPLAT_MS}ms" ${at}/></feDisplacementMap>` +
      `</filter><g filter="url(#s)">${blobs}</g></svg>`;
  }

  function splat(card, out) {
    const img = card.querySelector('.card-media img:not(.alt)');
    if (!img) return;
    const SPLAT_MS = SPLAT.ms;
    const now = performance.now();
    const prev = img._splat;
    // progress already made in the opposite direction, so a reversal is seamless
    const done = prev && prev.out !== out ? Math.max(0, 1 - Math.min(1, (now - prev.start) / SPLAT_MS)) : 0;
    const beginMs = -Math.round(done * SPLAT_MS);
    img._splat = { out, start: now + beginMs };
    clearTimeout(img._splatEnd);
    const url = `url("data:image/svg+xml,${encodeURIComponent(splatSvg(out, beginMs))}")`;
    img.style.webkitMaskImage = url;
    img.style.maskImage = url;
    // back at rest: drop the mask so the box is a plain image again
    if (!out) {
      img._splatEnd = setTimeout(() => {
        img.style.webkitMaskImage = '';
        img.style.maskImage = '';
        img._splat = null;
      }, SPLAT_MS + beginMs + 80);
    }
  }
  for (const [type, out] of [['pointerover', true], ['pointerout', false]]) {
    document.addEventListener(type, (e) => {
      const card = e.target.closest && e.target.closest('.card');
      if (!card || card.contains(e.relatedTarget)) return;
      splat(card, out);
    });
  }

  /* ---------- button hover: "Drop × Wave" ----------
     Text-only buttons get two stacked copies of their label, split into
     letters, for the hover in css/styles.css. Buttons with icons or other
     markup keep their content and only get the pouring fill. A
     MutationObserver re-splits labels that are rendered or rewritten later
     (product cards, "Add to bag — $78"). */
  const ROLL = '.btn, .quick, .step-card .label';
  function letters(text) {
    const a = [...text];
    const mid = (a.length - 1) / 2;
    return a
      .map((c, i) => `<span class="ch" style="--w:${Math.round(Math.abs(i - mid))}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`)
      .join('');
  }
  function rollLabel(el) {
    if (el.children.length) return; // already split, or has icons/markup
    const text = el.textContent.trim();
    if (!text) return;
    // Screen readers: links/buttons are named by aria-label (kept in sync when the
    // text changes, unless the page set its own); other elements keep the first copy.
    const control = el.matches('a, button');
    if (control && (!el.hasAttribute('aria-label') || 'rollLabel' in el.dataset)) {
      el.setAttribute('aria-label', text);
      el.dataset.rollLabel = '';
    }
    el.innerHTML =
      `<span class="roll"${control ? ' aria-hidden="true"' : ''}>` +
      `<span>${letters(text)}</span><span aria-hidden="true">${letters(text)}</span></span>`;
  }
  function rollAll(root = document) {
    if (root.matches && root.matches(ROLL)) rollLabel(root);
    if (root.querySelectorAll) root.querySelectorAll(ROLL).forEach(rollLabel);
  }
  new MutationObserver((list) => {
    for (const m of list) {
      const owner = m.target.closest && m.target.closest(ROLL);
      if (owner) rollLabel(owner);
      m.addedNodes.forEach((n) => n.nodeType === 1 && rollAll(n));
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => rollAll());
  rollAll();

  /* ---------- chrome ---------- */
  const page = document.body.dataset.page || '';
  const NAV = [
    ['Shop', 'shop.html', 'shop'],
    ['Sets', 'shop.html?step=sets', 'kits'],
    ['About', 'about.html', 'about'],
    ['Journal', 'journal.html', 'journal'],
  ];
  const cur = (key) => (key === page || (key === 'journal' && page === 'article') ? ' aria-current="page"' : '');

  function buildChrome() {
    const overlay = document.body.dataset.header === 'overlay';
    const header = document.createElement('header');
    header.className = 'header ' + (overlay ? 'overlay' : 'solid');
    header.innerHTML = `
      <nav class="left" aria-label="Main">
        <button class="menu-btn" aria-label="Menu" aria-expanded="false"><span></span><span></span></button>
        ${NAV.map(([l, h, k]) => `<a href="${h}"${k === 'kits' ? '' : cur(k)}>${l}</a>`).join('')}
      </nav>
      <a class="logo" href="index.html" aria-label="Alter — home"></a>
      <nav class="right" aria-label="Utilities">
        <button class="hide-m nav-ico" data-open="search">${ICON_SEARCH}Search</button>
        <a class="hide-m nav-ico" href="favorites.html"${cur('favorites')}>${ICON_HEART}<span>Favorites <span data-count="favs"></span></span></a>
        <button class="nav-ico bag" data-open="bag">${ICON_BAG}<span>Bag (<span data-count="cart">0</span>)</span></button>
      </nav>`;
    document.body.prepend(header);

    const menu = document.createElement('div');
    menu.className = 'mobile-menu';
    menu.innerHTML = `
      <div class="big">${NAV.map(([l, h]) => `<a href="${h}">${l}</a>`).join('')}</div>
      <div class="small">
        <button data-open="search" style="text-align:left">Search</button>
        <a href="favorites.html">Favorites</a>
        <a href="help.html">Help &amp; FAQ</a>
        <a href="help.html#contact">Contact</a>
      </div>`;
    header.after(menu);

    const footer = $('#site-footer');
    if (footer) {
      footer.className = 'footer wrap';
      footer.innerHTML = `
      <section class="newsletter">
        <figure class="nl-stamp" aria-hidden="true"><img src="assets/img/friends-gift.webp" alt="" loading="lazy" width="815" height="660"></figure>
        <div class="newsletter-head">
          <span class="eyebrow muted">Newsletter</span>
          <h2 class="h-md">Stay in the loop</h2>
          <p>New drops, restocks and members-only offers. One email a month, never more.</p>
        </div>
        <form class="newsletter-form" data-form="newsletter" novalidate>
          <div class="field-row newsletter-field">
            <input class="input" type="email" name="email" placeholder="Your email address" aria-label="Email address" autocomplete="email" required>
            <button class="btn">Subscribe</button>
          </div>
          <p class="form-note" role="status"></p>
          <ul class="newsletter-perks">
            <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>Early access to drops</li>
            <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>Members-only offers</li>
            <li><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>Unsubscribe anytime</li>
          </ul>
        </form>
      </section>
      <div class="footer-main">
        <div class="footer-brand">
          <a class="logo" href="index.html" aria-label="Alter — home"></a>
          <p>Wear who you are. Or who you choose to become.</p>
          <div class="footer-social">
            <a href="#" aria-label="Alter on Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="0.6"/></svg></a>
            <a href="#" aria-label="Alter on TikTok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 3v11.6a3.6 3.6 0 1 1-3.6-3.6"/><path d="M13.5 3c.4 2.6 2.4 4.4 5 4.6"/></svg></a>
          </div>
        </div>
        <div class="footer-cols">
          <div><h4>Shop</h4>
            <a href="shop.html">All fragrances</a><a href="shop.html?step=rebel">The Rebel</a><a href="shop.html?step=nomad">The Nomad</a><a href="shop.html?step=collector">The Collector</a><a href="shop.html?step=scholar">The Scholar</a><a href="shop.html?step=creator">The Creator</a><a href="shop.html?step=sets">Sets</a></div>
          <div><h4>Company</h4>
            <a href="about.html">About us</a><a href="about.html#values">Values</a><a href="journal.html">Journal</a><a href="product.html?id=gift-card">Gift cards</a></div>
          <div><h4>Help</h4>
            <a href="help.html">FAQs</a><a href="help.html#shipping">Shipping</a><a href="help.html#returns">Returns</a><a href="help.html#contact">Contact</a></div>
          <div><h4>Legal</h4>
            <a href="legal.html#terms">Terms of service</a><a href="legal.html#privacy">Privacy policy</a><a href="legal.html#returns">Return policy</a></div>
        </div>
      </div>
      <div class="footer-base">
        <span>©${new Date().getFullYear()} Altér by PnP x SlabPixel</span>
      </div>
      <div class="footer-word" aria-hidden="true"></div>`;
    }

    document.body.insertAdjacentHTML(
      'beforeend',
      `
      <div class="scrim" data-close></div>
      <aside class="drawer" id="bag" aria-label="Shopping bag" aria-hidden="true">
        <div class="drawer-head"><span data-bag-title>Your bag</span><button class="x" data-close aria-label="Close bag">${CLOSE}</button></div>
        <div class="ship-meter" data-ship></div>
        <div class="drawer-body" data-lines></div>
        <div class="drawer-foot" data-foot></div>
      </aside>
      <div class="search" id="search" role="dialog" aria-label="Search" aria-hidden="true">
        <div class="search-bar">
          <input type="search" placeholder="Search products and stories" aria-label="Search" autocomplete="off">
          <button class="x" data-close aria-label="Close search">${CLOSE}</button>
        </div>
        <div class="search-results" data-results></div>
      </div>
      <div class="toast" role="status" aria-live="polite"></div>`
    );

    // header state
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > (overlay ? window.innerHeight * 0.32 : 4));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    $('.menu-btn', header).addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      $('.menu-btn', header).setAttribute('aria-expanded', String(open));
      header.classList.toggle('solid', open || !overlay);
      document.body.classList.toggle('lock', open);
    });
  }

  function updateCounts() {
    $$('[data-count="cart"]').forEach((n) => (n.textContent = cartCount()));
    $$('[data-count="favs"]').forEach((n) => (n.textContent = state.favs.length ? `(${state.favs.length})` : ''));
  }

  /* ---------- bag drawer ---------- */
  let checkoutNote = '';
  function renderCart() {
    updateCounts();
    const lines = $('[data-lines]');
    if (!lines) return;
    const count = cartCount();
    $('[data-bag-title]').textContent = count ? `${count} item${count > 1 ? 's' : ''} in bag` : 'Your bag';

    const subtotal = cartSubtotal();
    const rate = state.promo ? PROMOS[state.promo] : 0;
    // gift cards are not discounted by promo codes
    const discountable = state.cart.reduce((n, l) => n + (l.id === 'gift-card' ? 0 : lineInfo(l).total), 0);
    const discount = Math.round(discountable * rate * 100) / 100;
    const total = subtotal - discount;
    const left = FREE_SHIPPING - total;

    const ship = $('[data-ship]');
    ship.hidden = !count;
    ship.innerHTML = `
      <span>${left > 0 ? `You are ${money(left)} away from free shipping` : 'You have unlocked free shipping'}</span>
      <div class="track"><i style="width:${Math.max(4, Math.min(100, (total / FREE_SHIPPING) * 100))}%"></i></div>`;

    if (!count) {
      // a fan of the five boxes as stamps, centre one on top
      const fan = ['nomad', 'rebel', 'collector', 'creator', 'scholar']
        .map((k, i) => `<span class="perf" style="--i:${i - 2}"><img src="assets/img/${k}-box.webp" alt="" loading="lazy"></span>`)
        .join('');
      lines.innerHTML = `
        <div class="bag-empty">
          <div class="bag-fan" aria-hidden="true">${fan}</div>
          <h3>Your bag is empty</h3>
          <p>Every Altér scent is a character. Find the one that sounds like you.</p>
          <div class="bag-empty-actions">
            <a class="btn" href="shop.html">Explore Product</a>
            <a class="btn btn-ghost" href="${productUrl(product('discovery-set'))}">Try all five · ${money(product('discovery-set').price)}</a>
          </div>
        </div>`;
      $('[data-foot]').hidden = true;
      return;
    }

    lines.innerHTML = state.cart
      .map((l, i) => {
        const { p, v, total: t } = lineInfo(l);
        return `
        <div class="line">
          <a class="thumb perf" href="${productUrl(p)}"><img src="${p.card}" alt="" width="92" height="92"></a>
          <div class="meta">
            <div><a href="${productUrl(p)}">${esc(p.name)}</a><small>${esc(p.type)} · ${esc(v.label)}</small></div>
            <div class="ctrl">
              <div class="qty" role="group" aria-label="Quantity for ${esc(p.name)}">
                <button data-qty="${i}" data-d="-1" aria-label="Decrease quantity">−</button>
                <output>${l.qty}</output>
                <button data-qty="${i}" data-d="1" aria-label="Increase quantity">+</button>
              </div>
              <button class="remove" data-remove="${i}" aria-label="Remove ${esc(p.name)}">${TRASH}</button>
            </div>
          </div>
          <div class="side"><span>${money(t)}</span></div>
        </div>`;
      })
      .join('');

    const foot = $('[data-foot]');
    foot.hidden = false;
    foot.innerHTML = `
      <form class="promo-form" data-form="promo" novalidate>
        <input class="input" name="code" placeholder="Promo code" aria-label="Promo code" value="${state.promo ? esc(state.promo) : ''}" autocomplete="off">
        <button class="btn btn-ghost">${state.promo ? 'Remove' : 'Apply'}</button>
      </form>
      <div class="totals">
        <div><span>Subtotal</span><span>${money(subtotal)}</span></div>
        ${discount ? `<div><span>${esc(state.promo)} (−${Math.round(rate * 100)}%)</span><span>−${money(discount)}</span></div>` : ''}
        <div><span>Shipping</span><span>${left > 0 ? 'Calculated at checkout' : 'Free'}</span></div>
        <div class="total"><span>Total</span><span>${money(total)}</span></div>
      </div>
      <button class="btn btn-lg btn-block" data-checkout>Checkout</button>
      <p class="drawer-note" role="status">${checkoutNote}</p>`;
  }

  /* ---------- panels ---------- */
  let lastFocus = null;
  function closeAll() {
    $$('.drawer.open, .search.open, .filters.open').forEach((el) => {
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
    });
    $('.scrim').classList.remove('show');
    if (!document.body.classList.contains('menu-open')) document.body.classList.remove('lock');
    if (lastFocus) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  function openPanel(el) {
    closeAll();
    if (document.body.classList.contains('menu-open')) $('.menu-btn').click();
    lastFocus = document.activeElement;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    $('.scrim').classList.add('show');
    document.body.classList.add('lock');
  }
  function openDrawer() {
    checkoutNote = '';
    renderCart();
    openPanel($('#bag'));
    $('#bag .x').focus({ preventScroll: true });
  }
  function openSearch() {
    openPanel($('#search'));
    const input = $('#search input');
    input.value = '';
    renderSearch('');
    setTimeout(() => input.focus(), 60);
  }

  function renderSearch(q) {
    const out = $('[data-results]');
    q = q.trim().toLowerCase();
    if (!q) {
      out.innerHTML = `<h4>Popular</h4><div class="search-suggest">${['Rebel', 'Nomad', 'Leather', 'Vanilla', 'Discovery']
        .map((s) => `<button class="pill" data-suggest="${s}">${s}</button>`)
        .join('')}</div>`;
      return;
    }
    const hit = (text) => text.toLowerCase().includes(q);
    const products = PRODUCTS.filter((p) => hit([p.name, p.type, stepLabel(p), p.short, (p.benefits || []).join(' '), (p.notes || []).join(' ')].join(' ')));
    const posts = ARTICLES.filter((a) => hit([a.title, a.tags.join(' '), a.excerpt].join(' ')));
    if (!products.length && !posts.length) {
      out.innerHTML = `<p class="muted">No results for “${esc(q)}”. Try “rebel” or “vanilla”.</p>`;
      return;
    }
    out.innerHTML =
      (products.length ? `<h4>Products (${products.length})</h4><div class="search-grid">${products.map((p) => cardHtml(p, { reveal: false, quick: false })).join('')}</div>` : '') +
      (posts.length ? `<h4>Journal (${posts.length})</h4><div class="search-list">${posts.map((a) => `<a href="article.html?id=${a.id}">${esc(a.title)}</a>`).join('')}</div>` : '');
  }

  let toastTimer;
  function toast(msg) {
    const t = $('.toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------- welcome offer (home only, once) ----------
     The card is a postage stamp, like the perforated label on every bottle:
     a photo on the left, a dashed perforation, the offer on the right, and a
     round postmark over the seam. Shown on home 2s after every load. */
  function welcomeOffer() {
    if (page !== 'home') return;
    document.body.insertAdjacentHTML(
      'beforeend',
      `
      <div class="modal" id="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div class="stamp">
          <div class="stamp-inner">
            <figure class="stamp-photo">
              <img src="assets/img/creator-model.webp" alt="" width="700" height="770">
              <span class="stamp-value" aria-hidden="true">10<small>%</small></span>
            </figure>
            <svg class="postmark" viewBox="0 0 120 120" aria-hidden="true">
              <defs><path id="pm-ring" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1 -92 0"/></defs>
              <circle cx="60" cy="60" r="57"/><circle cx="60" cy="60" r="35"/>
              <text><textPath href="#pm-ring">ALTÉR · WELCOME · FIRST ORDER · ALTÉR · WELCOME ·</textPath></text>
              <path class="pm-wave" d="M30 54q7.5-6 15 0t15 0t15 0t15 0M30 66q7.5-6 15 0t15 0t15 0t15 0"/>
            </svg>
            <div class="stamp-body">
              <span class="eyebrow">Welcome offer</span>
              <h2 id="welcome-title">10% off your<br>first character.</h2>
              <p class="stamp-lede">Join the list for new archetypes and stories, and get a code for 10% off your first order.</p>
              <form data-form="welcome" novalidate>
                <div class="field-row">
                  <input class="input" type="email" name="email" placeholder="Email address" aria-label="Email address" autocomplete="email" required>
                  <button class="btn">Sign up</button>
                </div>
                <p class="form-note" role="status"></p>
              </form>
            </div>
            <button class="x" data-dismiss aria-label="Close">${CLOSE}</button>
          </div>
        </div>
      </div>`
    );
    const modal = $('#welcome');
    const dismiss = () => {
      modal.classList.remove('open');
      $('.scrim').classList.remove('show');
      write('alter.welcome', true);
    };
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-dismiss]')) dismiss();
    });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && modal.classList.contains('open') && dismiss());
    setTimeout(() => {
      if ($('.drawer.open, .search.open') || document.body.classList.contains('menu-open')) return;
      modal.classList.add('open');
      $('.scrim').classList.add('show');
    }, 2000);
    // the code in the success state copies itself
    modal.addEventListener('click', (e) => {
      const b = e.target.closest('[data-copy]');
      if (!b) return;
      navigator.clipboard?.writeText(b.dataset.copy).catch(() => {});
      b.dataset.copied = '';
      setTimeout(() => delete b.dataset.copied, 1600);
    });
  }

  /* ---------- forms (simulated: nothing is sent anywhere) ---------- */
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  function handleForm(form) {
    const kind = form.dataset.form;
    const note = $('.form-note', form);
    const say = (msg, ok) => {
      if (!note) return;
      note.textContent = msg;
      note.className = 'form-note ' + (ok ? 'ok' : 'err');
    };
    if (kind === 'promo') {
      if (state.promo) {
        state.promo = null;
        checkoutNote = '';
      } else {
        const code = form.code.value.trim().toUpperCase();
        if (!code) return;
        if (PROMOS[code]) {
          state.promo = code;
          checkoutNote = `${code} applied.`;
        } else {
          checkoutNote = `“${esc(code)}” is not a valid code.`;
        }
      }
      saveCart();
      return;
    }
    const email = form.email ? form.email.value.trim() : '';
    if (form.email && !validEmail(email)) return say('Please enter a valid email address.', false);
    if (kind === 'contact') {
      if (!form.message.value.trim()) return say('Please add a message.', false);
      form.reset();
      return say('Thanks — we will get back to you within two working days.', true);
    }
    if (kind === 'welcome') {
      write('alter.welcome', true);
      form.innerHTML = `<div class="stamp-done"><button type="button" class="code" data-copy="WELCOME10" aria-label="Copy code WELCOME10">WELCOME10</button><p>Use it in your bag at checkout.</p></div>`;
      return;
    }
    form.reset();
    say('You are on the list. Welcome to Alter.', true);
  }

  /* ---------- reveal ---------- */
  /* Scroll-triggered reveals are switched off for now: every .reveal is
     marked as shown straight away (see the note in css/styles.css). */
  function observe(root = document) {
    $$('.reveal:not(.in)', root).forEach((el) => el.classList.add('in'));
  }

  /* ---------- global events ---------- */
  function bind() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      const fav = t.closest('[data-fav]');
      if (fav) {
        e.preventDefault();
        fav.classList.remove('pop');
        void fav.offsetWidth;
        fav.classList.add('pop');
        return toggleFav(fav.dataset.fav);
      }
      const quick = t.closest('[data-quick]');
      if (quick) {
        const p = product(quick.dataset.quick);
        if (p.id === 'gift-card') return (location.href = productUrl(p));
        return addToCart(p.id, 0, 1);
      }
      const add = t.closest('[data-add]');
      if (add) return addToCart(add.dataset.add, Number(add.dataset.v || 0), Number(add.dataset.q || 1));
      const open = t.closest('[data-open]');
      if (open) return open.dataset.open === 'bag' ? openDrawer() : openSearch();
      if (t.closest('[data-close]')) return closeAll();
      const q = t.closest('[data-qty]');
      if (q) return setQty(Number(q.dataset.qty), state.cart[Number(q.dataset.qty)].qty + Number(q.dataset.d));
      const rm = t.closest('[data-remove]');
      if (rm) return setQty(Number(rm.dataset.remove), 0);
      const sug = t.closest('[data-suggest]');
      if (sug) {
        const input = $('#search input');
        input.value = sug.dataset.suggest;
        renderSearch(input.value);
        return input.focus();
      }
      if (t.closest('[data-checkout]')) {
        checkoutNote = 'Checkout is not part of this prototype — your bag is saved on this device.';
        return renderCart();
      }
    });
    document.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-form]');
      if (!form) return;
      e.preventDefault();
      handleForm(form);
    });
    document.addEventListener('input', (e) => {
      if (e.target.matches('#search input')) renderSearch(e.target.value);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('.drawer.open, .search.open, .filters.open')) closeAll();
        else if (document.body.classList.contains('menu-open')) $('.menu-btn').click();
      }
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) {
        e.preventDefault();
        openSearch();
      }
    });
    // keep several open tabs in sync
    window.addEventListener('storage', (e) => {
      if (e.key === 'alter.cart') {
        state.cart = read('alter.cart', []);
        renderCart();
      }
    });
  }

  window.Shop = { $, $$, esc, money, product, productUrl, stepLabel, cardHtml, priceHtml, badgeHtml, addToCart, isFav, state, observe, toast, openPanel, closeAll, HEART };

  document.documentElement.classList.remove('no-js');
  // overscroll colour (see styles.css): which edge of the page is nearer
  const edge = () => {
    const root = document.documentElement;
    root.dataset.edge = scrollY + innerHeight / 2 > root.scrollHeight / 2 ? 'bottom' : 'top';
  };
  addEventListener('scroll', edge, { passive: true });
  edge();
  buildChrome();
  bind();
  renderCart();
  welcomeOffer();
  document.addEventListener('DOMContentLoaded', () => observe());
  if (document.readyState !== 'loading') observe();
})();
