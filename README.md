# Alter — storefront prototype

A static e-commerce prototype for **Alter**, a contemporary fragrance house whose
scents are inspired by human archetypes: the Rebel, the Nomad, the Collector,
the Scholar and the Creator.
Plain HTML, CSS and JavaScript — no framework, no build step, no dependencies.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 4173
```

Then visit <http://localhost:4173>.

## What works

- **Home** — campaign hero, tabbed fragrance/set row, shop by archetype, the
  collection line-up, featured archetype, journal, Discovery Set and gift cards,
  testimonials and a welcome offer (shown once).
- **Shop** — filter by archetype, collection and price, sort, shareable URLs
  (`shop.html?step=sets&sort=price-asc`).
- **Product** — image gallery, size options, quantity, fragrance notes,
  set contents and related products (`product.html?id=fearless-rebel`).
- **Bag** — slide-in drawer with quantities, free-shipping progress and promo
  codes (`WELCOME10`). Saved in the browser, so it survives page changes and reloads.
- **Favorites**, **search** (press `/`), **journal** articles, **help** and **legal** pages.

Checkout is intentionally out of scope: the button explains that and takes no payment.
Newsletter, contact and welcome forms validate input but do not send anything.

## Structure

| Path | Purpose |
| --- | --- |
| `*.html` | One file per page; shared header, footer and bag are injected by `js/app.js` |
| `css/styles.css` | All styles and design tokens (palette, type, spacing) |
| `tokens.html` | Live overview of every design token |
| `js/data.js` | Fragrances, archetypes, prices, sets, journal articles, FAQs — edit content here |
| `js/app.js` | Header, footer, bag, favorites, search, forms |
| `js/pages.js` | Per-page behaviour (home, shop, product, journal, …) |
| `assets/` | ALTÉR campaign and product images (WebP) and the wordmark |

## Notes

- Notes come from the packaging. Product copy, ingredient lists, prices and
  reviews are placeholders written for the prototype and need replacing before launch.
- Fonts are Inter (headings, Display cut) and Geist (body), loaded from Google Fonts.
