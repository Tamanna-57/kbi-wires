/*
  The admin panel (/admin): sign in with the shared password, change the site's text, photos
  and lists, and save. The forms are drawn from src/admin/schema.js; the API is server/admin.mjs.

  Each section is edited as a whole and saved as one change. "Restore original" removes the
  section's saved change, so the page goes back to the text written in the code.
*/
import "@fontsource-variable/geist";
import "./admin.css";
import { SECTIONS } from "./schema.js";
import { merge } from "../content/paths.js";

const app = document.getElementById("app");
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const state = {
  defaults: {},
  overrides: {},
  working: {},
  dirty: new Set(),
  open: new Set(), // list rows opened by the admin, so they stay open while the form redraws
  current: location.hash.slice(1) || SECTIONS[0].id,
  saving: "files",
  previews: new Map(), // uploaded image → the picture itself, until the site has been rebuilt with it
  busy: false,
  note: null, // { kind: "ok" | "wait" | "error", text, link? }
};

/* ---------- Small DOM helper ---------- */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
let uid = 0;
const nextId = () => `f${++uid}`;

/* ---------- API ---------- */
async function api(params, body) {
  const res = await fetch(body ? "/api/admin" : `/api/admin?${new URLSearchParams(params)}`, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* an empty or broken answer */
  }
  if (!res.ok) {
    const err = new Error(data.error || `The server answered ${res.status}.`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ---------- Start: are we signed in? ---------- */
async function boot() {
  app.replaceChildren(h("p", { class: "loading" }, "Loading…"));
  try {
    const session = await api({ op: "session" });
    if (session.closed) return closed();
    if (!session.admin) return login();
    await load();
  } catch (e) {
    app.replaceChildren(h("div", { class: "gate" }, h("h1", {}, "The admin couldn't start"), h("p", {}, e.message)));
  }
}

function closed() {
  app.replaceChildren(
    h(
      "main",
      { class: "gate" },
      h("p", { class: "gate-brand" }, "KBI Wires"),
      h("h1", {}, "The admin is closed"),
      h("p", {}, "No admin password has been set for this site. Add ADMIN_PASSWORD in the Vercel project's environment variables, then reload this page."),
    ),
  );
}

function login(message) {
  const id = nextId();
  const error = h("p", { class: "gate-error", role: "alert" }, message || "");
  const input = h("input", { id, type: "password", autocomplete: "current-password", required: true });
  const button = h("button", { class: "btn btn-primary", type: "submit" }, "Sign in");
  const form = h(
    "form",
    {
      class: "gate",
      onsubmit: async (e) => {
        e.preventDefault();
        button.disabled = true;
        error.textContent = "";
        try {
          await api(null, { op: "login", password: input.value });
          await load();
        } catch (err) {
          error.textContent = err.message;
          button.disabled = false;
          input.select();
        }
      },
    },
    h("p", { class: "gate-brand" }, "KBI Wires"),
    h("h1", {}, "Sign in to edit the website"),
    h("label", { for: id }, "Admin password"),
    input,
    error,
    button,
    h("p", { class: "gate-note" }, h("a", { href: "/" }, "Back to the website")),
  );
  app.replaceChildren(form);
  input.focus();
}

async function load() {
  const [defaults, content] = await Promise.all([
    fetch("/admin/content-defaults.json", { cache: "no-store" }).then((r) => r.json()),
    api({ op: "content" }),
  ]);
  state.defaults = defaults;
  state.overrides = content.overrides || {};
  state.saving = content.saving;
  for (const s of SECTIONS) state.working[s.id] = clone(merge(defaults[s.id], state.overrides[s.id]));
  state.dirty.clear();
  if (!SECTIONS.some((s) => s.id === state.current)) state.current = SECTIONS[0].id;
  draw();
}

/* ---------- The workspace ---------- */
function draw() {
  const section = SECTIONS.find((s) => s.id === state.current);
  const nav = h(
    "nav",
    { class: "side", "aria-label": "Sections" },
    h("p", { class: "side-brand" }, "KBI Wires", h("span", {}, "Website editor")),
    h(
      "ul",
      {},
      SECTIONS.map((s) =>
        h(
          "li",
          {},
          h(
            "a",
            {
              href: `#${s.id}`,
              "aria-current": s.id === state.current ? "page" : null,
              onclick: (e) => {
                e.preventDefault();
                state.current = s.id;
                history.replaceState(null, "", `#${s.id}`);
                state.note = null;
                draw();
                document.querySelector(".main")?.scrollTo(0, 0);
              },
            },
            s.label,
            state.dirty.has(s.id) ? h("span", { class: "dot dot-unsaved", title: "Unsaved changes" }) : state.overrides[s.id] ? h("span", { class: "dot", title: "Changed from the original" }) : null,
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "side-foot" },
      h("a", { class: "side-link", href: "/", target: "_blank", rel: "noopener" }, "View the website"),
      h(
        "button",
        {
          class: "side-link",
          type: "button",
          onclick: async () => {
            if (state.dirty.size && !confirm("You have unsaved changes. Sign out anyway?")) return;
            await api(null, { op: "logout" }).catch(() => {});
            state.dirty.clear();
            login("You're signed out.");
          },
        },
        "Sign out",
      ),
    ),
  );

  const body = h("div", { class: "fields" });
  const value = state.working[section.id];
  section.fields.forEach((f) => body.append(field(f, value, section.id)));

  const main = h(
    "main",
    { class: "main" },
    h("header", { class: "main-head" }, h("h1", {}, section.label), h("p", {}, section.blurb)),
    body,
    footer(section),
  );
  app.replaceChildren(h("div", { class: "shell" }, nav, main));
}

function footer(section) {
  const dirty = state.dirty.has(section.id);
  const edited = Boolean(state.overrides[section.id]);
  const note = state.note;
  return h(
    "div",
    { class: "bar" },
    h(
      "p",
      { class: `bar-note ${note ? `is-${note.kind}` : ""}`, role: "status" },
      note ? [note.text, note.link ? [" ", h("a", { href: note.link, target: "_blank", rel: "noopener" }, "View it")] : null] : dirty ? "You have unsaved changes." : edited ? "This section has been changed from the original." : "This section shows the original text.",
    ),
    h(
      "div",
      { class: "bar-actions" },
      edited && !dirty
        ? h("button", { class: "btn btn-quiet", type: "button", disabled: state.busy, onclick: () => restore(section) }, "Restore original")
        : null,
      dirty ? h("button", { class: "btn btn-quiet", type: "button", disabled: state.busy, onclick: () => discard(section) }, "Discard changes") : null,
      h("button", { class: "btn btn-primary", type: "button", disabled: !dirty || state.busy, onclick: () => save(section) }, state.busy ? "Saving…" : "Save changes"),
    ),
  );
}

function touched(sectionId) {
  state.dirty.add(sectionId);
  state.note = null;
  // redraw only the bar and the nav marker, so the field being typed in keeps its focus
  const section = SECTIONS.find((s) => s.id === sectionId);
  document.querySelector(".bar")?.replaceWith(footer(section));
  const link = document.querySelector(`.side a[href="#${sectionId}"]`);
  if (link && !link.querySelector(".dot-unsaved")) {
    link.querySelector(".dot")?.remove();
    link.append(h("span", { class: "dot dot-unsaved", title: "Unsaved changes" }));
  }
}

/* ---------- Saving ---------- */
async function save(section) {
  state.busy = true;
  draw();
  try {
    const out = await api(null, { op: "save", section: section.id, value: state.working[section.id], label: section.label });
    state.overrides = out.overrides;
    state.dirty.delete(section.id);
    published(out.commit);
  } catch (e) {
    state.note = { kind: "error", text: e.status === 401 ? "You were signed out. Copy anything important, then reload and sign in." : e.message };
  }
  state.busy = false;
  draw();
}

async function restore(section) {
  if (!confirm(`Put “${section.label}” back to the original text and photos? Your changes to this section will be removed.`)) return;
  state.busy = true;
  draw();
  try {
    const out = await api(null, { op: "restore", section: section.id, label: section.label });
    state.overrides = out.overrides;
    state.working[section.id] = clone(state.defaults[section.id]);
    state.dirty.delete(section.id);
    published(out.commit);
  } catch (e) {
    state.note = { kind: "error", text: e.message };
  }
  state.busy = false;
  draw();
}

function discard(section) {
  state.working[section.id] = clone(merge(state.defaults[section.id], state.overrides[section.id]));
  state.dirty.delete(section.id);
  state.note = null;
  draw();
}

// with GitHub saving, Vercel rebuilds the site from the commit: follow it until it is live
function published(commit) {
  if (!commit) {
    state.note = { kind: "ok", text: "Saved. Reload the website to see it.", link: "/" };
    return;
  }
  state.note = { kind: "wait", text: "Saved. Publishing to the website, which takes about a minute…" };
  const started = Date.now();
  const poll = async () => {
    let s = { state: "pending" };
    try {
      s = await api({ op: "status", commit });
    } catch {
      /* try again */
    }
    if (s.state === "success") state.note = { kind: "ok", text: "Live on the website.", link: "/" };
    else if (s.state === "failure" || s.state === "error") state.note = { kind: "error", text: "Saved, but the website didn't rebuild. Check the latest deployment in Vercel." };
    else if (Date.now() - started > 4 * 60_000) state.note = { kind: "wait", text: "Saved. Publishing is taking longer than usual; it should appear shortly." };
    else return setTimeout(poll, 5000);
    if (!state.busy) draw();
  };
  setTimeout(poll, 5000);
}

window.addEventListener("beforeunload", (e) => {
  if (state.dirty.size) e.preventDefault();
});

/* ---------- Fields ---------- */
function field(f, owner, sectionId) {
  const set = (v) => {
    owner[f.key] = v;
    touched(sectionId);
  };
  const id = nextId();
  const help = f.help ? h("p", { class: "help", id: `${id}-help` }, f.help) : null;
  const describedBy = f.help ? `${id}-help` : null;

  if (f.type === "text" || f.type === "textarea") {
    const input =
      f.type === "text"
        ? h("input", { id, type: "text", value: owner[f.key] ?? "", "aria-describedby": describedBy, oninput: (e) => set(e.target.value) })
        : h("textarea", { id, rows: f.rows || 3, "aria-describedby": describedBy, oninput: (e) => set(e.target.value) });
    if (f.type === "textarea") input.value = owner[f.key] ?? "";
    return h("div", { class: "field" }, h("label", { for: id }, f.label), input, help);
  }

  if (f.type === "boolean") {
    return h(
      "div",
      { class: "field field-check" },
      h("input", { id, type: "checkbox", checked: Boolean(owner[f.key]), onchange: (e) => set(e.target.checked) }),
      h("label", { for: id }, f.label),
      help,
    );
  }

  if (f.type === "image") return imageField(f, owner, sectionId, id, help);
  if (f.type === "strings") return stringsField(f, owner, sectionId, id, help);
  if (f.type === "list") return listField(f, owner, sectionId, help);
  return h("p", {}, `Unknown field ${f.key}`);
}

function imageField(f, owner, sectionId, id, help) {
  const wrap = h("div", { class: "field field-image" });
  const redraw = () => wrap.replaceWith(imageField(f, owner, sectionId, id, help));
  const url = owner[f.key];
  const status = h("p", { class: "help", role: "status" });
  const file = h("input", {
    id,
    type: "file",
    accept: "image/jpeg,image/png,image/webp",
    class: "sr-only",
    onchange: async (e) => {
      const chosen = e.target.files[0];
      if (!chosen) return;
      status.textContent = "Uploading…";
      try {
        const img = await prepareImage(chosen);
        const out = await api(null, { op: "upload", name: chosen.name, type: img.type, data: img.base64 });
        state.previews.set(out.url, img.dataUrl);
        owner[f.key] = out.url;
        touched(sectionId);
        redraw();
      } catch (err) {
        status.textContent = err.message;
      }
    },
  });
  wrap.append(
    h("span", { class: "label" }, f.label),
    h(
      "div",
      { class: "image-row" },
      url ? h("img", { class: "thumb", src: state.previews.get(url) || url, alt: "" }) : h("span", { class: "thumb thumb-empty" }, "No image"),
      h(
        "div",
        { class: "image-actions" },
        h("label", { class: "btn btn-quiet", for: id }, url ? "Replace" : "Upload"),
        file,
        f.optional && url
          ? h(
              "button",
              {
                class: "btn btn-quiet",
                type: "button",
                onclick: () => {
                  owner[f.key] = "";
                  touched(sectionId);
                  redraw();
                },
              },
              "Remove",
            )
          : null,
      ),
    ),
    status,
    help,
  );
  return wrap;
}

function stringsField(f, owner, sectionId, id, help) {
  if (!Array.isArray(owner[f.key])) owner[f.key] = [];
  const items = owner[f.key];
  const wrap = h("fieldset", { class: "field field-strings" }, h("legend", {}, f.label));
  const redraw = () => wrap.replaceWith(stringsField(f, owner, sectionId, id, help));
  items.forEach((text, i) => {
    const inputId = `${id}-${i}`;
    wrap.append(
      h(
        "div",
        { class: "string-row" },
        h("label", { class: "sr-only", for: inputId }, `${f.label} ${i + 1}`),
        h("input", {
          id: inputId,
          type: "text",
          value: text,
          oninput: (e) => {
            items[i] = e.target.value;
            touched(sectionId);
          },
        }),
        f.fixed ? null : rowTools(items, i, sectionId, redraw, { label: `${f.label} ${i + 1}`, duplicate: false }),
      ),
    );
  });
  if (!f.fixed)
    wrap.append(
      h(
        "button",
        {
          class: "btn btn-add",
          type: "button",
          onclick: () => {
            items.push("");
            touched(sectionId);
            redraw();
            document.getElementById(`${id}-${items.length - 1}`)?.focus();
          },
        },
        `+ ${f.addLabel || "Add"}`,
      ),
    );
  if (help) wrap.append(help);
  return wrap;
}

function listField(f, owner, sectionId, help) {
  if (!Array.isArray(owner[f.key])) owner[f.key] = [];
  const rows = owner[f.key];
  const wrap = h("section", { class: "field field-list" }, h("h2", {}, f.label), help);
  const redraw = () => wrap.replaceWith(listField(f, owner, sectionId, help));
  rows.forEach((row, i) => {
    const key = `${sectionId}.${f.key}.${i}`;
    const isOpen = state.open.has(key);
    const title = (row && row[f.titleKey]) || "Untitled";
    const body = h("div", { class: "row-body", hidden: !isOpen });
    f.fields.forEach((sub) => body.append(field(sub, row, sectionId)));
    wrap.append(
      h(
        "div",
        { class: "row" },
        h(
          "div",
          { class: "row-head" },
          h(
            "button",
            {
              class: "row-toggle",
              type: "button",
              "aria-expanded": String(isOpen),
              onclick: () => {
                if (isOpen) state.open.delete(key);
                else state.open.add(key);
                redraw();
              },
            },
            h("span", { class: "row-n" }, String(i + 1)),
            h("span", { class: "row-title" }, title),
          ),
          f.fixed ? null : rowTools(rows, i, sectionId, redraw, { label: title, duplicate: true }),
        ),
        body,
      ),
    );
  });
  if (!f.fixed)
    wrap.append(
      h(
        "button",
        {
          class: "btn btn-add",
          type: "button",
          onclick: () => {
            rows.push(clone(f.template) || {});
            state.open.add(`${sectionId}.${f.key}.${rows.length - 1}`);
            touched(sectionId);
            redraw();
          },
        },
        `+ ${f.addLabel || "Add"}`,
      ),
    );
  return wrap;
}

// move up, move down, duplicate, remove
function rowTools(items, i, sectionId, redraw, { label, duplicate }) {
  const act = (fn) => () => {
    fn();
    touched(sectionId);
    redraw();
  };
  const swap = (a, b) => ([items[a], items[b]] = [items[b], items[a]]);
  return h(
    "div",
    { class: "row-tools" },
    h("button", { type: "button", class: "icon", title: "Move up", "aria-label": `Move ${label} up`, disabled: i === 0, onclick: act(() => swap(i, i - 1)) }, "↑"),
    h("button", { type: "button", class: "icon", title: "Move down", "aria-label": `Move ${label} down`, disabled: i === items.length - 1, onclick: act(() => swap(i, i + 1)) }, "↓"),
    duplicate ? h("button", { type: "button", class: "icon", title: "Duplicate", "aria-label": `Duplicate ${label}`, onclick: act(() => items.splice(i + 1, 0, clone(items[i]))) }, "⧉") : null,
    h(
      "button",
      {
        type: "button",
        class: "icon icon-danger",
        title: "Remove",
        "aria-label": `Remove ${label}`,
        onclick: () => {
          if (typeof items[i] === "object" && !confirm(`Remove “${label}”?`)) return;
          act(() => items.splice(i, 1))();
        },
      },
      "×",
    ),
  );
}

/* ---------- Images: resized in the browser before upload ---------- */
async function prepareImage(file, maxSide = 2000) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPEG, PNG or WebP image.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.round(bitmap.width * scale),
    height: Math.round(bitmap.height * scale),
  });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // PNGs keep their transparency (logos); everything else is saved as JPEG
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  const blob = await new Promise((r) => canvas.toBlob(r, type, 0.86));
  if (blob.size > 3_000_000) throw new Error("That image is still too large after resizing. Try a smaller one.");
  const dataUrl = await new Promise((r) => {
    const reader = new FileReader();
    reader.onload = () => r(reader.result);
    reader.readAsDataURL(blob);
  });
  return { type, dataUrl, base64: dataUrl.split(",")[1] };
}

boot();
