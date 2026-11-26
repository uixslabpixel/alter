/* Alter — page scripts. Each page sets <body data-page="…">. */
(function () {
  'use strict';

  const { PRODUCTS, STEPS, COLLECTIONS, ARTICLES, TESTIMONIALS, FAQ } = window.ALTER;
  const { $, $$, esc, money, product, productUrl, stepLabel, cardHtml, priceHtml, addToCart, isFav, state, observe, openPanel, HEART } = window.Shop;
  const page = document.body.dataset.page;
  const params = new URLSearchParams(location.search);
  const cards = (list) => list.map((p) => cardHtml(p)).join('');
  const byIds = (ids) => ids.map(product).filter(Boolean);

  const postHtml = (a) => `
    <article class="post reveal">
      <a class="media" href="article.html?id=${a.id}"><img src="${a.image}" alt="" loading="lazy" width="700" height="700"></a>
      <div class="chips">${a.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>
      <h3><a href="article.html?id=${a.id}">${esc(a.title)}</a></h3>
      <a class="link" href="article.html?id=${a.id}">Read more</a>
    </article>`;

  /* accordions used on product + help pages */
  function bindAccordions(root = document) {
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('.acc > button, .fgroup > button');
      if (!btn) return;
      const open = btn.parentElement.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });
  }
  const accHtml = (title, body, open) => `
    <div class="acc${open ? ' open' : ''}">
      <button aria-expanded="${!!open}">${esc(title)}<i></i></button>
      <div class="panel"><div>${body}</div></div>
    </div>`;

  /* ------------------------------------------------ hero parallax (home) */
  /* Each .hl layer has data-depth (0 = still, 1 = moves the most).
     progress: 0 when the hero top is at the top of the viewport,
               1 when the hero has scrolled fully out of view. */
  /* Layers below depth 0.5 lag behind the scroll (feel far away),
     layers above 0.5 move slightly faster (feel close). With the current
     depths: the wordmark (0.15) lags ~25% of the screen, while boxes,
     shadows and reflections (all 0.6, so they stay together) lead by ~8% —
     the products slide up over the wordmark. (~7% at strength 0.7) */
  const PARALLAX_STRENGTH = 0.7;
  function layerOffset(progress, depth) {
    return progress * innerHeight * (0.5 - depth) * PARALLAX_STRENGTH;
  }

  function heroParallax() {
    const hero = $('.hero');
    const layers = $$('.hl[data-depth]');
    if (!hero || !layers.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const r = hero.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -r.top / r.height));
      layers.forEach((el) => {
        const y = layerOffset(progress, Number(el.dataset.depth)) || 0;
        el.style.transform = `translate3d(0, ${y}px, 0)`;
      });
    };
    addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ====================================================================== home */
  function home() {
    heroParallax();
    // tabbed product row
    const sets = {
      bestsellers: byIds(['fearless-rebel', 'wandering-nomad', 'thoughtful-collector', 'curious-scholar']),
      kits: byIds(['discovery-set', 'icons-trio', 'full-collection', 'gift-card']),
    };
    const grid = $('#home-grid');
    const show = (key) => {
      grid.innerHTML = cards(sets[key]);
      $$('#home-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
      $('#home-tabs-link').href = key === 'kits' ? 'shop.html?step=sets' : 'shop.html';
      observe(grid);
    };
    $('#home-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) show(b.dataset.tab);
    });
    show('bestsellers');

    // featured product inside the sticky split
    $('#home-feature').innerHTML = cardHtml(product('fearless-rebel'), { reveal: false });

    // journal
    $('#home-posts').innerHTML = ARTICLES.slice(0, 3).map(postHtml).join('');

    // testimonials
    const track = $('#quote-track');
    const dots = $('#quote-dots');
    track.innerHTML = TESTIMONIALS.map((t, i) => {
      const p = product(t.product);
      return `<figure class="quote" data-i="${i}">
        <blockquote>${esc(t.quote)}</blockquote>
        <figcaption class="who">${esc(t.name)}<a href="${productUrl(p)}">${esc(p.name)} — view product</a></figcaption>
      </figure>`;
    }).join('');
    dots.innerHTML = TESTIMONIALS.map((_, i) => `<button data-i="${i}" aria-label="Show review ${i + 1}"></button>`).join('');
    let active = 0;
    let timer;
    const go = (i) => {
      active = (i + TESTIMONIALS.length) % TESTIMONIALS.length;
      const el = track.children[active];
      const offset = el.offsetLeft + el.offsetWidth / 2 - track.parentElement.clientWidth / 2;
      track.style.transform = `translateX(${-offset}px)`;
      [...track.children].forEach((c, n) => c.classList.toggle('active', n === active));
      [...dots.children].forEach((d, n) => d.setAttribute('aria-current', String(n === active)));
    };
    const auto = () => {
      clearInterval(timer);
      timer = setInterval(() => go(active + 1), 6500);
    };
    const pick = (e) => {
      const el = e.target.closest('[data-i]');
      if (!el || e.target.closest('a')) return;
      go(Number(el.dataset.i));
      auto();
    };
    track.addEventListener('click', pick);
    dots.addEventListener('click', pick);
    window.addEventListener('resize', () => go(active));
    go(0);
    auto();

    // social tiles (duplicated once for a seamless loop)
    const tiles = [1, 2, 3, 4, 5, 6].map((n) => `<img src="assets/img/tile-${n}.webp" alt="" loading="lazy" width="300" height="300">`).join('');
    $('#tiles').innerHTML = tiles + tiles;
  }

  /* ====================================================================== shop */
  function shop() {
    const PRICES = {
      'under-80': ['Under $80', (n) => n < 80],
      '80-150': ['$80 – $150', (n) => n >= 80 && n <= 150],
      'over-150': ['Over $150', (n) => n > 150],
    };
    const GROUPS = [
      { key: 'step', label: 'Archetype', options: Object.entries(STEPS).map(([k, v]) => [k, v.label]), test: (p, k) => p.step === k },
      { key: 'collection', label: 'Collections', options: [['bestsellers', 'Bestsellers'], ['new', 'New arrivals'], ['sale', 'On sale']], test: (p, k) => p.collections.includes(k) },
      { key: 'price', label: 'Price', options: Object.entries(PRICES).map(([k, v]) => [k, v[0]]), test: (p, k) => PRICES[k][1](p.price) },
    ];
    const SORTS = {
      featured: () => 0,
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      'name-asc': (a, b) => a.name.localeCompare(b.name),
      'name-desc': (a, b) => b.name.localeCompare(a.name),
    };
    const sel = {};
    GROUPS.forEach((g) => {
      const valid = g.options.map((o) => o[0]);
      sel[g.key] = (params.get(g.key) || '').split(',').filter((v) => valid.includes(v));
    });
    let sort = SORTS[params.get('sort')] ? params.get('sort') : 'featured';

    const matches = (p, skip) => GROUPS.every((g) => g.key === skip || !sel[g.key].length || sel[g.key].some((k) => g.test(p, k)));

    const filtersEl = $('#filters');
    const gridEl = $('#shop-grid');
    $('#sort').value = sort;

    function render() {
      const list = PRODUCTS.filter((p) => matches(p)).sort(SORTS[sort]);
      const total = GROUPS.reduce((n, g) => n + sel[g.key].length, 0);

      // heading follows a single step filter, like a category page
      const only = sel.step.length === 1 && !sel.collection.length && !sel.price.length ? STEPS[sel.step[0]] : null;
      const coll = !sel.step.length && sel.collection.length === 1 && !sel.price.length ? COLLECTIONS[sel.collection[0]] : null;
      $('#shop-title').textContent = only ? only.label : coll || 'Shop All';
      $('#shop-lede').textContent = only ? only.blurb : 'Five fragrances inspired by human archetypes. Find the character that feels like you — or the one you want to become.';
      $('#shop-image').src = only ? only.image : 'assets/img/lineup.webp';
      document.title = `${only ? only.label : coll || 'Shop All'} — Alter`;

      $('#filter-count').textContent = `(${total})`;
      $('#filter-clear').hidden = !total;
      $('#result-count').textContent = `${list.length} product${list.length === 1 ? '' : 's'}`;
      $('#filters-apply').textContent = `Show ${list.length} product${list.length === 1 ? '' : 's'}`;

      filtersEl.innerHTML = GROUPS.map(
        (g) => `
        <div class="fgroup open">
          <button aria-expanded="true">${g.label}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="m1 1 4 4 4-4"/></svg></button>
          <div class="opts">${g.options
            .map(([k, label]) => {
              const n = PRODUCTS.filter((p) => matches(p, g.key) && g.test(p, k)).length;
              return `<label class="check"><input type="checkbox" data-group="${g.key}" value="${k}"${sel[g.key].includes(k) ? ' checked' : ''}>${esc(label)}<span class="n">${n}</span></label>`;
            })
            .join('')}</div>
        </div>`
      ).join('');

      $('#active-filters').innerHTML = GROUPS.flatMap((g) =>
        sel[g.key].map((k) => `<button data-drop="${g.key}:${k}" aria-label="Remove filter ${esc(g.options.find((o) => o[0] === k)[1])}">${esc(g.options.find((o) => o[0] === k)[1])} ×</button>`)
      ).join('');

      gridEl.innerHTML = list.length
        ? cards(list)
        : `<div class="empty" style="grid-column:1/-1"><p>No products match these filters.</p><button class="btn btn-ghost" data-clear>Clear filters</button></div>`;
      observe(gridEl);

      const next = new URLSearchParams();
      GROUPS.forEach((g) => sel[g.key].length && next.set(g.key, sel[g.key].join(',')));
      if (sort !== 'featured') next.set('sort', sort);
      const qs = next.toString().replace(/%2C/g, ',');
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
    }

    const clear = () => {
      GROUPS.forEach((g) => (sel[g.key] = []));
      render();
    };
    filtersEl.addEventListener('change', (e) => {
      const g = e.target.dataset.group;
      if (!g) return;
      sel[g] = e.target.checked ? [...sel[g], e.target.value] : sel[g].filter((v) => v !== e.target.value);
      render();
    });
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-clear], #filter-clear')) return clear();
      const drop = e.target.closest('[data-drop]');
      if (drop) {
        const [g, k] = drop.dataset.drop.split(':');
        sel[g] = sel[g].filter((v) => v !== k);
        return render();
      }
      if (e.target.closest('#filter-toggle')) openPanel($('#filters-panel'));
    });
    $('#sort').addEventListener('change', (e) => {
      sort = e.target.value;
      render();
    });
    bindAccordions(filtersEl);
    render();
  }

  /* ====================================================================== product */
  function productPage() {
    const p = product(params.get('id'));
    const main = $('#product');
    if (!p) {
      main.innerHTML = `<div class="notfound wrap"><h1 class="h-lg">Product not found</h1><p class="muted">It may have been renamed or removed.</p><a class="btn" href="shop.html">Shop all</a></div>`;
      return;
    }
    document.title = `${p.name} — ${p.type} — Alter`;
    let v = 0;
    let qty = 1;
    const isKit = !!p.contains;

    const accordions = [
      p.information && ['Information', `<p>${esc(p.information)}</p>`],
      p.notes && ['Notes', `<p>${p.notes.map(esc).join(' · ')}</p>`],
      p.benefits && ['Benefits', `<ul>${p.benefits.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`],
      p.ingredients && ['Ingredients', `<p>${esc(p.ingredients)}</p>`],
      ['Shipping & returns', `<p>Dispatched within one working day. Free standard delivery over $100, and returns within 30 days. <a class="link" href="help.html#shipping">Read more</a></p>`],
    ].filter(Boolean);

    main.innerHTML = `
      <section class="pdp wrap">
        <div class="gallery">
          <div class="thumbs" role="tablist" aria-label="Product images">
            ${p.images.map((src, i) => `<button role="tab" data-img="${i}" aria-current="${i === 0}" aria-label="Image ${i + 1}"><img src="${src}" alt="" width="76" height="76"></button>`).join('')}
          </div>
          <div class="stage">
            <i class="bar" style="background:${p.tint}"></i>
            ${p.images.map((src, i) => `<img src="${src}" alt="${i === 0 ? esc(p.name + ' — ' + p.type) : ''}" class="${i === 0 ? 'on' : ''}"${i ? ' loading="lazy"' : ''} width="900" height="972">`).join('')}
          </div>
        </div>
        <div class="buy">
          <nav class="crumbs" aria-label="Breadcrumb"><a href="shop.html">Shop</a><span>/</span><a href="shop.html?step=${p.step}">${esc(stepLabel(p))}</a></nav>
          <div class="top">
            <h1>${esc(p.name)}</h1>
            <button class="fav" data-fav="${p.id}" aria-pressed="${isFav(p.id)}" aria-label="Save to favorites">${HEART}</button>
          </div>
          <p class="type">${esc(p.type)} · ${esc(p.size)}</p>
          <div id="pdp-price"></div>
          <p class="desc">${esc(p.description)}</p>
          ${
            p.variants.length > 1
              ? `<p class="opt-label">${p.id === 'gift-card' ? 'Amount' : 'Size'}</p>
                 <div class="opts-row" id="pdp-opts">${p.variants
                   .map((o, i) => `<button class="opt" data-v="${i}" aria-pressed="${i === 0}">${esc(o.label)}${o.compareAt ? `<small>Save ${money(o.compareAt - o.price)}</small>` : ''}</button>`)
                   .join('')}</div>`
              : ''
          }
          ${
            isKit
              ? `<p class="opt-label">What’s inside</p><div class="inside">${p.contains
                  .map(product)
                  .map((c) => `<a href="${productUrl(c)}"><img src="${c.card}" alt="" width="54" height="54"><span>${esc(c.name)}<small>${esc(c.type)} · ${esc(c.size)}</small></span><span class="muted">${money(c.price)}</span></a>`)
                  .join('')}</div>`
              : ''
          }
          <div class="buy-row">
            <div class="qty lg" role="group" aria-label="Quantity">
              <button data-step="-1" aria-label="Decrease quantity" disabled>−</button>
              <output id="pdp-qty">1</output>
              <button data-step="1" aria-label="Increase quantity">+</button>
            </div>
            <button class="btn btn-lg" id="pdp-add">Add to bag</button>
          </div>
          <p class="ship">Free shipping over $100 · 30-day returns</p>
          <div class="accordion">${accordions.map(([t, b], i) => accHtml(t, b, i === 0)).join('')}</div>
        </div>
      </section>

      ${
        p.howTo
          ? `<section class="use section">
              <div class="media reveal"><img src="${p.useImage}" alt="" loading="lazy" width="720" height="760"></div>
              <div class="text reveal">
                <div><h3>How to wear</h3><p>${esc(p.howTo)}</p></div>
                <div><h3>Character</h3><p>${esc(p.texture)}</p></div>
              </div>
            </section>`
          : ''
      }

      <section class="wrap section-tight">
        <ul class="perks reveal">
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/></svg>Inspired by archetypes</li>
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v3H9zM7 6h10v15H7zM10 11h4"/></svg>Eau de parfum</li>
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18"/></svg>Unisex</li>
          <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v11H4zM3 6h18v3H3zM12 6v14"/></svg>Gift-ready box</li>
        </ul>
      </section>

      ${
        p.keyIngredients
          ? `<section class="wrap section keys">
              <div class="keys-list reveal">
                <span class="eyebrow">The notes</span>
                ${p.keyIngredients.map((k, i) => `<div class="key${i === 0 ? ' open' : ''}"><button aria-expanded="${i === 0}">${esc(k.name)}</button><div class="panel"><p>${esc(k.text)}</p></div></div>`).join('')}
              </div>
              <div class="media reveal"><img src="${p.ingredientImage}" alt="" loading="lazy" width="700" height="700"></div>
            </section>`
          : ''
      }

      ${
        p.specs
          ? `<section class="wrap section-tight">
              <ul class="spec reveal">${p.specs.map(([k, val, text]) => `<li><div><small>${esc(k)}_</small><strong>${esc(val)}</strong></div><p>${esc(text)}</p></li>`).join('')}</ul>
            </section>`
          : ''
      }

      <section class="wrap section">
        <div class="section-head"><h2 class="h-md">You may also like</h2><a class="btn btn-ghost" href="shop.html">Shop all</a></div>
        <div class="grid">${cards(
          [...PRODUCTS.filter((o) => o.id !== p.id && (isKit ? !!o.contains : (o.contains || []).includes(p.id) || o.step !== 'gift')), ...PRODUCTS]
            .filter((o, i, a) => o.id !== p.id && a.indexOf(o) === i)
            .slice(0, 4)
        )}</div>
      </section>`;

    const renderPrice = () => {
      $('#pdp-price').innerHTML = priceHtml(p, v).replace('From ', '');
      $('#pdp-add').textContent = `Add to bag — ${money(p.variants[v].price * qty)}`;
      $('#pdp-qty').textContent = qty;
      $('[data-step="-1"]', main).disabled = qty <= 1;
    };
    renderPrice();

    main.addEventListener('click', (e) => {
      const thumb = e.target.closest('[data-img]');
      if (thumb) {
        const i = Number(thumb.dataset.img);
        $$('.thumbs button', main).forEach((b, n) => b.setAttribute('aria-current', String(n === i)));
        $$('.stage img', main).forEach((im, n) => im.classList.toggle('on', n === i));
        return;
      }
      const opt = e.target.closest('[data-v]');
      if (opt && opt.closest('#pdp-opts')) {
        v = Number(opt.dataset.v);
        $$('#pdp-opts .opt').forEach((b, n) => b.setAttribute('aria-pressed', String(n === v)));
        return renderPrice();
      }
      const step = e.target.closest('[data-step]');
      if (step) {
        qty = Math.max(1, Math.min(20, qty + Number(step.dataset.step)));
        return renderPrice();
      }
      if (e.target.closest('#pdp-add')) {
        addToCart(p.id, v, qty);
        qty = 1;
        return renderPrice();
      }
      const key = e.target.closest('.key > button');
      if (key) {
        $$('.key', main).forEach((k) => {
          const on = k === key.parentElement;
          k.classList.toggle('open', on);
          k.firstElementChild.setAttribute('aria-expanded', String(on));
        });
      }
    });
    bindAccordions(main);
    observe(main);
  }

  /* ====================================================================== journal */
  function journal() {
    $('#posts').innerHTML = ARTICLES.map(postHtml).join('');
  }

  function article() {
    const a = ARTICLES.find((x) => x.id === params.get('id'));
    const main = $('#article');
    if (!a) {
      main.innerHTML = `<div class="notfound wrap"><h1 class="h-lg">Story not found</h1><a class="btn" href="journal.html">Back to the journal</a></div>`;
      return;
    }
    document.title = `${a.title} — Alter Journal`;
    const p = product(a.product);
    main.innerHTML = `
      <article class="wrap">
        <header class="article-head">
          <div class="chips" style="margin:0">${a.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>
          <h1 class="h-lg">${esc(a.title)}</h1>
          <p class="muted">${esc(a.date)} · ${esc(a.read)}</p>
        </header>
        <div class="cover reveal"><img src="${a.image}" alt="" width="1400" height="735"></div>
        <div class="article">
          <div class="prose">
            <p style="font-size:19px;line-height:1.45">${esc(a.excerpt)}</p>
            ${a.body.map(([t, text]) => (t === 'h' ? `<h2>${esc(text)}</h2>` : `<p>${esc(text)}</p>`)).join('')}
          </div>
          <aside class="article-product">
            <a href="${productUrl(p)}"><img src="${p.card}" alt="" width="120" height="120"></a>
            <div><span class="eyebrow muted">Featured in this story</span><p class="h-sm" style="margin:4px 0 2px"><a href="${productUrl(p)}">${esc(p.name)}</a></p>${priceHtml(p)}</div>
            <button class="btn" data-add="${p.id}">Add to bag</button>
          </aside>
        </div>
      </article>
      <section class="wrap section">
        <div class="section-head"><h2 class="h-md">Keep reading</h2><a class="btn btn-ghost" href="journal.html">View all</a></div>
        <div class="posts">${ARTICLES.filter((x) => x.id !== a.id).slice(0, 3).map(postHtml).join('')}</div>
      </section>`;
  }

  /* ====================================================================== favorites */
  function favorites() {
    const el = $('#fav-grid');
    const render = () => {
      const list = byIds(state.favs);
      $('#fav-count').textContent = list.length ? `${list.length} saved` : '';
      el.innerHTML = list.length
        ? cards(list)
        : `<div class="empty" style="grid-column:1/-1"><p>Nothing saved yet. Tap the heart on any product to keep it here.</p><a class="btn" href="shop.html">Shop all</a></div>`;
      observe(el);
    };
    document.addEventListener('favs:change', render);
    render();
  }

  /* ====================================================================== help */
  function help() {
    $('#faq').innerHTML = FAQ.map(([q, a], i) => accHtml(q, `<p>${esc(a)}</p>`, i === 0)).join('');
    bindAccordions($('#faq'));
  }

  ({ home, shop, product: productPage, journal, article, favorites, help }[page] || (() => {}))();
  observe();
})();
