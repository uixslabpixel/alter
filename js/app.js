/* Alier — shared storefront behaviour.
   Builds the header, footer, bag drawer, search and welcome offer on every page,
   and exposes a small API (window.Shop) for the page scripts. */
(function () {
  'use strict';

  const { PRODUCTS, STEPS, ARTICLES, FREE_SHIPPING, PROMOS } = window.ALIER;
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
    cart: read('alier.cart', []).filter((l) => product(l.id) && product(l.id).variants[l.v]),
    favs: read('alier.favs', []).filter((id) => product(id)),
    promo: read('alier.promo', null),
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
    write('alier.cart', state.cart);
    write('alier.promo', state.promo);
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
    write('alier.favs', state.favs);
    $$(`.fav[data-fav="${id}"]`).forEach((b) => b.setAttribute('aria-pressed', String(isFav(id))));
    updateCounts();
    document.dispatchEvent(new CustomEvent('favs:change'));
    toast(isFav(id) ? 'Saved to favorites' : 'Removed from favorites');
  }

  /* ---------- templates ---------- */
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.4A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 8.5 1.8c0 6.2-8.5 11.1-8.5 11.1Z"/></svg>';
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

  /* ---------- chrome ---------- */
  const page = document.body.dataset.page || '';
  const NAV = [
    ['Shop', 'shop.html', 'shop'],
    ['Kits', 'shop.html?step=kits', 'kits'],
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
      <a class="logo" href="index.html" aria-label="Alier — home"></a>
      <nav class="right" aria-label="Utilities">
        <button class="hide-m" data-open="search">Search</button>
        <a class="hide-m" href="favorites.html"${cur('favorites')}>Favorites <span data-count="favs"></span></a>
        <button data-open="bag">Bag (<span data-count="cart">0</span>)</button>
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
        <div>
          <h2 class="h-md">Stay in the loop</h2>
          <p>Be the first to know about new drops and exclusive offers.</p>
        </div>
        <form data-form="newsletter" novalidate>
          <div class="field-row">
            <input class="input" type="email" name="email" placeholder="Email address" aria-label="Email address" autocomplete="email" required>
            <button class="btn">Subscribe</button>
          </div>
          <p class="form-note" role="status"></p>
        </form>
      </section>
      <div class="footer-main">
        <div class="footer-brand">
          <a class="logo" href="index.html" aria-label="Alier — home"></a>
          <p>Built for the heat. Invisible on the skin.</p>
        </div>
        <div class="footer-cols">
          <div><h4>Shop</h4>
            <a href="shop.html">All products</a><a href="shop.html?step=cleanse">Cleanse</a><a href="shop.html?step=hydrate">Hydrate</a><a href="shop.html?step=protect">Protect</a><a href="shop.html?step=kits">Kits</a></div>
          <div><h4>Company</h4>
            <a href="about.html">About us</a><a href="about.html#values">Values</a><a href="journal.html">Journal</a><a href="product.html?id=gift-card">Gift cards</a></div>
          <div><h4>Help</h4>
            <a href="help.html">FAQs</a><a href="help.html#shipping">Shipping</a><a href="help.html#returns">Returns</a><a href="help.html#contact">Contact</a></div>
          <div><h4>Legal</h4>
            <a href="legal.html#terms">Terms of service</a><a href="legal.html#privacy">Privacy policy</a><a href="legal.html#returns">Return policy</a></div>
        </div>
      </div>
      <div class="footer-base">
        <span>©${new Date().getFullYear()} Alier</span>
        <span>Prototype storefront — no real orders are taken.</span>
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
      lines.innerHTML = `
        <div class="empty">
          <img src="assets/svg/icon-cleanser.svg" alt="" width="44" height="39">
          <p>Your bag is empty. Start with the three-step routine.</p>
          <a class="btn" href="shop.html">Shop all</a>
        </div>`;
      $('[data-foot]').hidden = true;
      return;
    }

    lines.innerHTML = state.cart
      .map((l, i) => {
        const { p, v, total: t } = lineInfo(l);
        return `
        <div class="line">
          <a class="thumb" href="${productUrl(p)}"><img src="${p.card}" alt="" width="92" height="92"></a>
          <div class="meta">
            <div><a href="${productUrl(p)}">${esc(p.name)}</a><small>${esc(p.type)} · ${esc(v.label)}</small></div>
            <div class="qty" role="group" aria-label="Quantity for ${esc(p.name)}">
              <button data-qty="${i}" data-d="-1" aria-label="Decrease quantity">−</button>
              <output>${l.qty}</output>
              <button data-qty="${i}" data-d="1" aria-label="Increase quantity">+</button>
            </div>
          </div>
          <div class="side"><span>${money(t)}</span><button class="remove" data-remove="${i}">Remove</button></div>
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
      out.innerHTML = `<h4>Popular</h4><div class="search-suggest">${['Sunscreen', 'Cleanser', 'Moisturizer', 'Kits', 'SPF 50+']
        .map((s) => `<button class="pill" data-suggest="${s}">${s}</button>`)
        .join('')}</div>`;
      return;
    }
    const hit = (text) => text.toLowerCase().includes(q);
    const products = PRODUCTS.filter((p) => hit([p.name, p.type, stepLabel(p), p.short, (p.benefits || []).join(' ')].join(' ')));
    const posts = ARTICLES.filter((a) => hit([a.title, a.tags.join(' '), a.excerpt].join(' ')));
    if (!products.length && !posts.length) {
      out.innerHTML = `<p class="muted">No results for “${esc(q)}”. Try “sunscreen” or “kit”.</p>`;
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

  /* ---------- welcome offer (home only, once) ---------- */
  function welcomeOffer() {
    if (page !== 'home' || read('alier.welcome', false)) return;
    document.body.insertAdjacentHTML(
      'beforeend',
      `
      <div class="modal" id="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div class="modal-card">
          <img src="assets/img/solo-sunscreen.webp" alt="" width="300" height="360">
          <div class="body">
            <span class="eyebrow muted">Welcome offer</span>
            <h2 class="h-md" id="welcome-title">Enjoy 10% off your first order</h2>
            <form data-form="welcome" novalidate style="width:100%;display:grid;justify-items:center">
              <div class="field-row">
                <input class="input" type="email" name="email" placeholder="Email address" aria-label="Email address" autocomplete="email" required>
                <button class="btn">Sign up</button>
              </div>
              <p class="form-note" role="status"></p>
            </form>
          </div>
          <button class="x" data-dismiss aria-label="Close">${CLOSE}</button>
        </div>
      </div>`
    );
    const modal = $('#welcome');
    const dismiss = () => {
      modal.classList.remove('open');
      $('.scrim').classList.remove('show');
      write('alier.welcome', true);
    };
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-dismiss]')) dismiss();
    });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && modal.classList.contains('open') && dismiss());
    setTimeout(() => {
      if ($('.drawer.open, .search.open') || document.body.classList.contains('menu-open')) return;
      modal.classList.add('open');
      $('.scrim').classList.add('show');
    }, 9000);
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
      write('alier.welcome', true);
      form.innerHTML = `<p>Use this code in your bag:</p><p style="margin-top:10px"><span class="code">WELCOME10</span></p>`;
      return;
    }
    form.reset();
    say('You are on the list. Welcome to Alier.', true);
  }

  /* ---------- reveal ---------- */
  let io;
  function observe(root = document) {
    const els = $$('.reveal:not(.in)', root);
    if (!('IntersectionObserver' in window)) return els.forEach((el) => el.classList.add('in'));
    io =
      io ||
      new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('in');
              io.unobserve(e.target);
            }
          }),
        { rootMargin: '0px 0px -6% 0px', threshold: 0.05 }
      );
    els.forEach((el) => io.observe(el));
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
      if (e.key === 'alier.cart') {
        state.cart = read('alier.cart', []);
        renderCart();
      }
    });
  }

  window.Shop = { $, $$, esc, money, product, productUrl, stepLabel, cardHtml, priceHtml, badgeHtml, addToCart, isFav, state, observe, toast, openPanel, closeAll, HEART };

  document.documentElement.classList.remove('no-js');
  buildChrome();
  bind();
  renderCart();
  welcomeOffer();
  document.addEventListener('DOMContentLoaded', () => observe());
  if (document.readyState !== 'loading') observe();
})();
