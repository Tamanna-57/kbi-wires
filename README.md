# KBI Wires — one-page website (first draft)....

Single-page site for the Alwar steel wire plant. On desktop, scrolling down moves the page sideways through seven sections; the header nav highlights the current section and a thin "wire" under the header is drawn left to right as you go. On tablets, phones and with reduced motion turned on, the sections stack vertically. Until the stylesheet applies, the page shows plain zinc rather than unstyled content. Stacked sections are clipped to the screen width, so cards that slide in from the side never make the page wider than the phone; on touch screens small links (text links, phone, email, Copy) get a finger-sized tap area without changing how they look.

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
- `src/intro.js` and `src/intro-line.js` — opening sequence: the Alwar plant's wire drawing line in 3D (three.js), built after the plant's reference film and in the site's colours. The camera trucks along it, the way the wire goes: the black rod is paid off its coil over the mast, descaled on the bending rollers and in the cleaning box, drawn down through the dies of four identical blocks (it gets thinner and brighter at each one), and laid into a coil by the coiler, whose loops slide out along the arch and drop onto the floor stand, where the coil grows. Each stage is named in a small box on the machine itself, with a line down to it, as in the reference film: the box pops up as the machine comes into view and moves with it (where each points is `MARKS` in `src/intro-line.js`). The whole run takes about 7 seconds. As the camera settles on the coil, a bold wire runs straight and level off its top to the right edge and pulls the hero in, in 0.8 seconds. Phones see the same line from a little further back. three.js and the line are only downloaded when the sequence plays; if they haven't loaded within 3 seconds, or the browser has no WebGL, the page opens straight away, and a device too slow to animate it smoothly gets a fast run. Any scroll, key or tap fast-forwards it; it is skipped for reduced motion, for visitors who have asked their browser to save data, and when the page opens on a section link (`/#contact`)
- Navigation — on hover each letter rolls up and a blue copy rolls in, left to right; a small marker sits under the section you are in. Clicking a link scrolls to its section without adding "#section" to the address, so reloading the page plays the opening sequence again. On tablets and phones the links open from a round menu button beside "Request a quote" (two lines that cross into a close mark): large section names with a blue dot on the current one, and a tap-to-call line for sales. Choosing a section closes the menu and glides there; Escape also closes it. On the smallest phones (under 350px) the header keeps only the name and the menu button
- Company — the four figures (45+, 2005, 2025, 15+) rise in one by one as each comes into view, and their digits roll into place like a meter (digit reels in `src/main.js`)
- Products — the two cards are dealt in from the right as the section scrolls in, the tape card sweeping over the wire card before it settles (`productDeck` in `src/main.js`). Each card ends with a "Request a quote" link that opens Contact with that product already chosen
- Process — a production line: a wire runs along the six stages as you scroll and each stage lights up as it arrives; the wire is raw steel until stage 4 (galvanising) and silver after it (`processLine` in `src/main.js`).
- Customers — one column of names per product, from the client's lists (galvanised steel tape and galvanised wire and strip), each headed by its product photo and an arrow for the way it moves. The names are set large and centred, with no boxes; the columns run continuously, tape downwards and wire upwards, fading out at the top and bottom. Pointing at a name pauses the columns, turns that company blue (in both columns if it takes both products: Delton, Paramount, Tirupati) and shows its logo or initial in a round badge beside the pointer; nothing else fades. A "Pause the lists" button stops and restarts them. On phones the columns become rows running sideways; for reduced motion they stand still and list every company (`customerReels` in `src/main.js`)
- Process frames — a border draws round each stage's image as you scroll, locked to the scroll, and closes while the image is in full view; silver from galvanising on
- Contact — the enquiry is one sentence the buyer completes (product, size, quantity, city). The size hint changes with the product (for example 2.5 mm for wire) and quantity takes numbers only. Beside the form, a preview of the email fills in as the buyer types and says what is still needed before it is ready to send. The phone number and email each have a Copy button. There is no form backend yet, so "Send enquiry" opens the buyer's email app with the enquiry addressed to alwar@khandelwalbusar.com. On phones the preview is hidden
- `tools/renders/` — renders the product and process images in 3D (three.js, like the intro). With `npm run dev` running, open `/tools/renders/?scene=tape&w=1600&h=1200` (scenes: `tape`, `wire`, `steel`, `drawing`, `cleaning`, `galvanising`, `testing`, `dispatch`) and save the canvas
- `admin/`, `src/admin/` — the admin panel (`/admin`); `server/admin.mjs` and `api/admin.js` — its API
- `content/` — the content build step (`plugin.mjs`, `render.mjs`) and what the admin has saved (`overrides.json`)
- `public/images/` — draft photos (see below); replace with your own plant and product photos using the same file names
- Logo — the group's monogram, the same files as on the MCIL site (dnayashoffice-debug/mcil-website): `public/images/logo-mark.png` is its `public/images/mcil-mark.png`, shown in the header beside "KBI Wires" and drawn in the header's colour (`.brand-mark` in `src/style.css`); `public/icon.png` (browser tab) and `public/apple-touch-icon.png` (phone home screen) are its `src/app/icon.png` and `src/app/apple-icon.png`

## The admin panel

`/admin` is a password-protected editor for the site's text, photos and lists, built on the same
lines as the MCIL site's. Whoever has the password can change the copy, the figures, the two
products, the process stages, both customer lists (with logos), the quality checks, the contact
details, the stage names in the opening film and the search title, and upload photos. Nothing in
it requires touching the code.

### How editing works

- **The page is the baseline.** The text in `index.html` is the original. What an admin saves is
  kept separately, per section, in `content/overrides.json`, and laid over that original when
  the site is built (`content/plugin.mjs`). A section nobody has edited keeps following the code.
- **Restore original** on any section removes its saved change and brings back exactly what the
  code has.
- **Lists are saved whole** (customers, stages, features, checks): add, remove, duplicate and
  reorder rows, then save.
- **Each save is a commit.** On Vercel the admin commits `content/overrides.json` (and any
  uploaded photo, in `public/uploads/`) to the repository as Tamanna Arora. Vercel rebuilds the
  site from that commit, so a change is live in about a minute; the panel says when it is. Every
  edit is in the repository's history, so any change can be looked up or undone there.
- **Visitors get finished pages.** The content is written into the HTML at build time, so the
  site loads nothing extra and search engines see the edited text.

### Setting it up on Vercel (once)

1. **A password.** In the Vercel project, Settings → Environment Variables, add `ADMIN_PASSWORD`
   (Production). With no password set, the panel refuses every login rather than being open.
2. **A GitHub token, so saves can be committed.** On GitHub (signed in as Tamanna-57): Settings →
   Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   Repository access: only `Tamanna-57/kbi-wires`. Permissions: **Contents: Read and write** and
   **Commit statuses: Read-only**. Add it to Vercel as `ADMIN_GITHUB_TOKEN` (Production).
3. Redeploy (or merge anything), then go to `https://kbi-wires.vercel.app/admin`.

| Variable | Required | What it does |
| --- | --- | --- |
| `ADMIN_PASSWORD` | yes | The shared admin password. Unset, every login is refused. |
| `ADMIN_GITHUB_TOKEN` | yes, on Vercel | Lets the admin commit saves to the repository. |
| `ADMIN_SESSION_SECRET` | no | Signs the session cookie. Defaults to the password, so changing the password signs everyone out. |
| `GITHUB_REPO` | no | Default `Tamanna-57/kbi-wires`. |
| `GITHUB_BRANCH` | no | Default `main`, the branch Vercel publishes. |
| `COMMIT_NAME`, `COMMIT_EMAIL` | no | Who the commits are made as. Default Tamanna Arora. |

### Trying it on a laptop

```bash
echo "ADMIN_PASSWORD=choose-one" > .env.local
npm run dev        # http://localhost:5173/admin
```

Without `ADMIN_GITHUB_TOKEN`, saves go to `content/overrides.json` and `public/uploads/` on disk,
and a reload of the site shows them.

### Making something new editable

1. Mark it in `index.html`: `data-edit="section.key"` for text, `data-edit-attr="src:section.key"`
   for an attribute, `data-list="section.key"` on a list with a `data-item` row inside it (paths
   inside a row start with a dot). The markers are explained at the top of `content/render.mjs`.
2. Describe it in `src/admin/schema.js`. The panel has no hand-written forms; a new
   `{ type: "text", key: "…", label: "…" }` is all a new box takes.

Photos are resized in the browser before upload (2000 pixels on the long side) and must be JPEG,
PNG or WebP; logos keep their transparency.

## Design tokens

| Token | Hex | Use |
| --- | --- | --- |
| Zinc | `#eef0ee` | Page background |
| Graphite | `#1b2126` | Text, primary buttons |
| Steel | `#5e6a72` | Secondary text |
| Hairline | `#c7cdd1` | Rules, the header wire |
| Tempered blue | `#2d45a8` | Single accent (colour of heat-tempered steel) |
| Mill | `#1e272e` | Dark panels: process, quality |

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
| Customer logos (Delton, Paramount, Special Cables, Tirupati Plastomatics) | Symbol cropped from each company's own website header (`public/images/customers/`); the other customers show an initial until you have their logos. Havells' site blocks automated downloads, so it needs adding by hand |
| IS 3975 reference and process stages | Standard practice for cable armouring tape, wire and strip; not confirmed for this plant |

No public source gives the Alwar plant's capacity, so the site does not show one.

## Still to confirm before launch

- Plant capacity, size ranges and zinc coating weights, to add to the company figures and product cards
- Process stages used at the Alwar plant
- Images: the tape photo is KBI's own, from khandelwalbusar.com, but only 250×250 px; replace it with a sharper photo. The wire photo (Global Steel Wire) and the hero and quality photos (Tecnofil) come from competitor reference sites and must be replaced with your own photography before the site goes public. The process images are 3D renders made for this site (`tools/renders`), so they can stay until you have photographs; the renderer can also make product images (`tape`, `wire` scenes)
- Enquiry form: opens the visitor's email app (mailto); connect a form service if you want enquiries to arrive without it
- Remove the `noindex` tag in `index.html` when the site is ready to be found in search
