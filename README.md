# Alier — storefront prototype

A static e-commerce prototype for **Alier**, skincare built for the heat.
Plain HTML, CSS and JavaScript — no framework, no build step, no dependencies.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 4173
```

Then visit <http://localhost:4173>.

## What works

- **Home** — packaging key visual hero, tabbed product row, shop by step, the
  three-step routine, sticky product feature, journal, kits and gift cards,
  testimonials and a welcome offer (shown once).
- **Shop** — filter by step, collection and price, sort, shareable URLs
  (`shop.html?step=kits&sort=price-asc`).
- **Product** — image gallery, size options, quantity, key ingredients,
  kit contents and related products (`product.html?id=deep-dive`).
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
| `js/data.js` | Products, prices, kits, journal articles, FAQs — edit content here |
| `js/app.js` | Header, footer, bag, favorites, search, forms |
| `js/pages.js` | Per-page behaviour (home, shop, product, journal, …) |
| `assets/` | Images (WebP), packaging vectors and fonts exported from the brand's Figma file |

## Notes

- Product copy, ingredient lists, prices, reviews and the 97% / 99% figures are
  placeholders written for the prototype and need replacing before launch.
- Fonts are Inter and Instrument Serif (SIL Open Font License), self-hosted in `assets/fonts`.
