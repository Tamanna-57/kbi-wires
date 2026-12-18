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
- `src/intro.js` — opening sequence in 3D (three.js, loaded only when it plays): a galvanised wire runs in from the left and winds along a steel core like a solenoid seen from the side, then its free end pulls the hero in from the right. If WebGL is unavailable it goes straight to the page. Any scroll, key or tap fast-forwards it; it is skipped for reduced motion and when the page opens on a section link (`/#contact`)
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

## Seeded data and where it came from

Starter content, to be confirmed or changed:

| Content | Source |
| --- | --- |
| Founded 1981 in Faridabad; Alwar plant makes galvanised steel tape, wire and strip for power and telecom cables | khandelwalbusar.com (home and products pages) |
| Alwar plant opened 2005; new wire and strip (GWS) line added June 2025 | khandelwalbusar.com timeline and notice board |
| Plant address: Plot A-22, Matsya Industrial Area, Alwar 301030 | GST register (GSTIN 08AABCK2365E1ZR); the company site gives PIN 301001 |
| Sales phone +91 99999 73404, email alwar@khandelwalbusar.com | khandelwalbusar.com/contact_us |
| Customer list | Provided by the client |
| IS 3975 reference and process stages | Standard practice for cable armouring tape, wire and strip; not confirmed for this plant |

No public source gives the Alwar plant's capacity, so the site does not show one.

## Still to confirm before launch

- Plant capacity, size ranges and zinc coating weights, to add to the company figures and product cards
- Process stages used at the Alwar plant
- Images: the hero, wire coil and plant photos come from competitor reference sites and must be replaced with your own photography before the site goes public; the tape photo is from khandelwalbusar.com
- Enquiry form: front-end only; needs a backend or form service to send email
- Remove the `noindex` tag in `index.html` when the site is ready to be found in search
