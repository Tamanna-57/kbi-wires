/*
  Content paths and merging, shared by the build (content/plugin.mjs), the admin API
  (server/admin.mjs) and the admin page (src/admin).

  Every editable value on the page has a path such as "hero.title" or
  "products.items.0.specs". The page itself (index.html) is the baseline: its
  markup holds today's text. What an admin saves is kept separately as an
  override per section and merged over that baseline, as on the MCIL site:

  - objects merge key by key, so a section nobody has touched keeps following
    the page as it is written in the code;
  - lists replace wholesale, because a list is something the admin curates
    (add, remove, reorder) and a cleverer merge would make deleting impossible.
*/

export function getAt(root, path) {
  if (!path) return root;
  let node = root;
  for (const key of String(path).split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = node[key];
  }
  return node;
}

export function setAt(root, path, value) {
  const keys = String(path).split(".");
  let node = root;
  keys.forEach((key, i) => {
    if (i === keys.length - 1) {
      node[key] = value;
      return;
    }
    const nextIsIndex = /^\d+$/.test(keys[i + 1]);
    if (node[key] === null || typeof node[key] !== "object") node[key] = nextIsIndex ? [] : {};
    node = node[key];
  });
  return root;
}

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Override wins; objects merge key by key, everything else (lists included) replaces. */
export function merge(base, override) {
  if (override === undefined) return base;
  if (!isPlainObject(base) || !isPlainObject(override)) return override;
  const out = { ...base };
  for (const [key, value] of Object.entries(override)) out[key] = merge(base[key], value);
  return out;
}

/** The page's content: the baseline with every saved section laid over it. */
export function mergeContent(defaults, overrides = {}) {
  const out = { ...defaults };
  for (const [section, value] of Object.entries(overrides || {})) out[section] = merge(defaults[section], value);
  return out;
}

/* ---------- Filters: values the page derives from content rather than stores ---------- */
export const FILTERS = {
  slug: (v) =>
    String(v ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, ""),
  initial: (v) => (String(v ?? "").trim()[0] || "").toUpperCase(),
  tel: (v) => `tel:${String(v ?? "").replace(/[^\d+]/g, "")}`,
  mailto: (v) => `mailto:${String(v ?? "").trim()}`,
  maps: (v) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(v ?? "").trim())}`,
  lower: (v) => String(v ?? "").toLowerCase(),
};

/** "products.items.0.title|slug" → { path, filter } */
export function parseBinding(spec) {
  const [path, filter] = String(spec).trim().split("|").map((s) => s.trim());
  return { path, filter: filter || null };
}
