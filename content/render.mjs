/*
  Reads and fills the content markers in index.html (at build time and in the dev server).

  Markers, all inert in the browser:
    data-edit="hero.title"                text of the element
    data-edit-attr="href:contact.phone|tel; content:seo.description"
                                          attributes, optionally through a filter (src/content/paths.js)
    data-list="products.items"            a repeatable list; its first [data-item] child is the
                                          template for every row; inside a row, paths starting
                                          with "." are relative to that row ("." is the row itself)
    data-if=".logo" / data-unless=".logo" keep the element only when the value is set / unset
    data-class="station-zinc:.zinc"       add the class when the value is true
    data-index                            the row's number, counting from 1

  extract(html) reads today's text out of the markup: that is the baseline the admin
  edits against and what "Restore original" returns to. render(html, content) writes
  content back in. A value written with a filter is derived, so it is never extracted.
*/
import { parseHTML } from "linkedom";
import { getAt, setAt, FILTERS, parseBinding } from "../src/content/paths.js";

const text = (el) => el.textContent.replace(/\s+/g, " ").trim();
const pairs = (spec) =>
  String(spec)
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(":");
      return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
    });
const isRelative = (path) => path.startsWith(".");
const relKey = (path) => path.slice(1); // ".name" → "name", "." → ""
const elements = (node) => [...node.children];

/* ---------- Reading the baseline out of the markup ---------- */
export function extract(html) {
  const { document } = parseHTML(html);
  const root = {};
  // write a value only where nothing has been read yet, so the first occurrence on the page wins
  const put = (ctx, path, value) => {
    if (isRelative(path)) {
      const key = relKey(path);
      if (!key) return; // the row itself: handled by the list
      if (getAt(ctx.item, key) === undefined) setAt(ctx.item, key, value);
    } else if (getAt(root, path) === undefined) setAt(root, path, value);
  };
  const listAt = (ctx, path) => {
    const owner = isRelative(path) ? ctx.item : root;
    const key = isRelative(path) ? relKey(path) : path;
    let arr = getAt(owner, key);
    if (!Array.isArray(arr)) {
      arr = [];
      setAt(owner, key, arr);
    }
    return arr;
  };

  const walk = (el, ctx) => {
    const list = el.getAttribute("data-list");
    if (list) {
      const arr = listAt(ctx, list);
      elements(el)
        .filter((c) => c.hasAttribute("data-item"))
        .forEach((itemEl, i) => {
          const own = itemEl.getAttribute("data-edit");
          if (own === ".") {
            if (arr[i] === undefined) arr[i] = text(itemEl); // a list of plain strings
            return;
          }
          if (arr[i] === undefined || typeof arr[i] !== "object") arr[i] = {};
          walk(itemEl, { item: arr[i] });
        });
      return;
    }
    const edit = el.getAttribute("data-edit");
    if (edit) {
      const { path, filter } = parseBinding(edit);
      if (!filter) put(ctx, path, text(el));
    }
    const attrs = el.getAttribute("data-edit-attr");
    if (attrs) {
      for (const [attr, spec] of pairs(attrs)) {
        const { path, filter } = parseBinding(spec);
        if (!filter && el.hasAttribute(attr)) put(ctx, path, el.getAttribute(attr));
      }
    }
    const cls = el.getAttribute("data-class");
    if (cls) for (const [name, path] of pairs(cls)) put(ctx, path, el.classList.contains(name));
    if (!edit) elements(el).forEach((c) => walk(c, ctx));
  };
  walk(document.documentElement, { item: null });
  return root;
}

/* ---------- Writing content into the markup ---------- */
export function render(html, content) {
  const { document } = parseHTML(html);
  const resolve = (ctx, spec) => {
    const { path, filter } = parseBinding(spec);
    const value = isRelative(path) ? (relKey(path) ? getAt(ctx.item, relKey(path)) : ctx.item) : getAt(content, path);
    if (value === undefined || value === null) return undefined;
    return filter && FILTERS[filter] ? FILTERS[filter](value) : value;
  };
  const truthy = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v) && v !== "false");

  const walk = (el, ctx) => {
    const ifSpec = el.getAttribute("data-if");
    if (ifSpec && !truthy(resolve(ctx, ifSpec))) return el.remove();
    const unless = el.getAttribute("data-unless");
    if (unless && truthy(resolve(ctx, unless))) return el.remove();

    const list = el.getAttribute("data-list");
    if (list) {
      const rows = resolve(ctx, list);
      const items = elements(el).filter((c) => c.hasAttribute("data-item"));
      if (!Array.isArray(rows) || !items.length) return;
      const template = items[0].cloneNode(true);
      // keep the spacing the markup had between rows
      const gap = items[0].nextSibling && items[0].nextSibling.nodeType === 3 ? items[0].nextSibling.textContent : "\n";
      rows.forEach((row, index) => {
        const clone = template.cloneNode(true);
        el.insertBefore(clone, items[0]);
        el.insertBefore(document.createTextNode(gap), items[0]);
        walk(clone, { item: row, index });
      });
      items.forEach((item) => item.remove());
      return;
    }

    const edit = el.getAttribute("data-edit");
    if (edit) {
      const value = resolve(ctx, edit);
      if (value !== undefined) el.textContent = String(value);
    }
    const attrs = el.getAttribute("data-edit-attr");
    if (attrs) {
      for (const [attr, spec] of pairs(attrs)) {
        const value = resolve(ctx, spec);
        if (value !== undefined) el.setAttribute(attr, String(value));
      }
    }
    const cls = el.getAttribute("data-class");
    if (cls) for (const [name, path] of pairs(cls)) el.classList.toggle(name, truthy(resolve(ctx, path)));
    if (el.hasAttribute("data-index") && ctx.index !== undefined) el.textContent = String(ctx.index + 1);
    if (!edit) elements(el).forEach((c) => walk(c, ctx));
  };
  walk(document.documentElement, { item: null });
  return document.toString();
}
