# KBI Wires — one-page website (first draft)

Single-page site for the Alwar steel wire plant. On desktop, scrolling down moves the page sideways through seven sections; the header nav highlights the current section and a thin "wire" under the header is drawn left to right as you go. On tablets, phones and with reduced motion turned on, the sections stack vertically.

## Run locally

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. `npm run build` outputs a static site to `dist/`.

## Structure

- `index.html` — all content and sections
- `src/style.css` — design tokens and layout
- `src/main.js` — horizontal scroll (GSAP ScrollTrigger), nav highlighting, enquiry form
- `public/images/` — draft photos (see below); replace with your own plant and product photos using the same file names

## Design tokens

| Token | Hex | Use |
| --- | --- | --- |
| Zinc | `#eef0ee` | Page background |
| Graphite | `#1b2126` | Text, primary buttons |
| Steel | `#5e6a72` | Secondary text |
| Hairline | `#c7cdd1` | Rules, the header wire |
| Tempered blue | `#2d45a8` | Single accent (colour of heat-tempered steel) |
| Mill | `#1e272e` | Dark quality panel |

Typeface: Geist (variable), one family throughout.

## Reference sites

Tecnofil, Global Steel Wire and Surana Wires were reviewed for structure. Ideas carried over: a short hero line over a strong photo, products shown as photo tiles with key specs, applications by industry, a catalogue download, the manufacturing process, and certifications.

## Still to confirm before launch

These are placeholders in the draft, marked with `TODO` comments in `index.html`:

- Company figures: capacity, wire range, year founded, customer count
- Product list and spec ranges
- Certifications (ISO, BIS, IS standards)
- Plant address, phone and email
- All images: the draft uses photos taken from the three competitor reference sites (Tecnofil, Global Steel Wire, Surana Wires), some of them licensed stock. They are for internal review only and must be replaced with your own photography before the site goes public.
- Enquiry form: front-end only; needs a backend or form service to send email
