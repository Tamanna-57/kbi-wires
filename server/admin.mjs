/*
  The admin API, shared by the Vercel function (api/admin.js) and the dev server (content/plugin.mjs).

  One shared password, as on the MCIL site: whoever knows it edits the site. Sessions are a
  signed cookie, so there is nothing to store. What an admin saves is an override per section
  (content/overrides.json), laid over the page's own text when the site is built.

  Where saves go:
  - ADMIN_GITHUB_TOKEN set (on Vercel): each save is a commit to the repository, made as Tamanna
    Arora; Vercel rebuilds the site from it, so the change is live in about a minute and every
    edit is in the repository's history.
  - otherwise (a laptop): content/overrides.json and public/uploads/ on disk.

  Environment:
    ADMIN_PASSWORD        required; unset, every login is refused (the panel is closed, not open)
    ADMIN_SESSION_SECRET  optional; signs the session cookie (defaults to the password)
    ADMIN_GITHUB_TOKEN          fine-grained token with Contents read and write on the repository
    GITHUB_REPO           default Tamanna-57/kbi-wires
    GITHUB_BRANCH         default main (the branch Vercel publishes)
    COMMIT_NAME / COMMIT_EMAIL   who the commits are made as (default Tamanna Arora)
*/
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const SECTIONS = ["seo", "opening", "hero", "about", "products", "process", "customers", "quality", "contact"];
const OVERRIDES_PATH = "content/overrides.json";
const UPLOAD_DIR = "public/uploads";
const COOKIE = "kbi_admin";
const MAX_AGE = 60 * 60 * 24 * 7; // a week
const MAX_SECTION_BYTES = 200_000;
const MAX_IMAGE_BYTES = 3_000_000; // under Vercel's 4.5 MB request limit once base64-encoded
const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }; // no SVG: it can carry script

/* ---------- Sessions: a signed, expiring cookie ---------- */
const env = (k, d) => (process.env[k] && process.env[k].length ? process.env[k] : d);
const secret = () => env("ADMIN_SESSION_SECRET", env("ADMIN_PASSWORD", null));
const sign = (payload) => createHmac("sha256", secret()).update(payload).digest("hex");
const equal = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
function makeToken() {
  const payload = `admin.${Date.now() + MAX_AGE * 1000}`;
  return `${payload}.${sign(payload)}`;
}
function validToken(token) {
  if (!token || !secret()) return false;
  const [scope, expires, mac] = String(token).split(".");
  if (scope !== "admin" || !(Number(expires) > Date.now())) return false;
  return equal(mac, sign(`${scope}.${expires}`));
}
function cookie(value, maxAge, secure) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}
const readCookie = (header, name) =>
  String(header || "")
    .split(";")
    .map((p) => p.trim().split("="))
    .find(([k]) => k === name)?.[1];

/* ---------- Stores ---------- */
function githubStore() {
  const token = env("ADMIN_GITHUB_TOKEN", null);
  const repo = env("GITHUB_REPO", "Tamanna-57/kbi-wires");
  const branch = env("GITHUB_BRANCH", "main");
  const who = { name: env("COMMIT_NAME", "Tamanna Arora"), email: env("COMMIT_EMAIL", "178640235+Tamanna-57@users.noreply.github.com") };
  const api = async (url, init = {}) => {
    const res = await fetch(`https://api.github.com/repos/${repo}${url}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "kbi-wires-admin",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    return res;
  };
  const read = async () => {
    const res = await api(`/contents/${OVERRIDES_PATH}?ref=${encodeURIComponent(branch)}`);
    if (res.status === 404) return { overrides: {}, version: null };
    if (!res.ok) throw new Error(`GitHub read failed (${res.status})`);
    const file = await res.json();
    return { overrides: JSON.parse(Buffer.from(file.content, "base64").toString("utf8") || "{}"), version: file.sha };
  };
  const put = async (filePath, base64, message, sha) => {
    const res = await api(`/contents/${filePath}`, {
      method: "PUT",
      body: JSON.stringify({ message, content: base64, branch, committer: who, author: who, ...(sha ? { sha } : {}) }),
    });
    if (!res.ok) {
      const err = new Error(`GitHub save failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return (await res.json()).commit.sha;
  };
  return {
    kind: "github",
    read,
    // read, change, write; if someone else saved in between, do it once more on top of theirs
    async update(change, message) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const { overrides, version } = await read();
        const next = change(overrides);
        try {
          const commit = await put(OVERRIDES_PATH, Buffer.from(`${JSON.stringify(next, null, 2)}\n`).toString("base64"), message, version);
          return { overrides: next, commit };
        } catch (e) {
          if (e.status !== 409 && e.status !== 422) throw e;
        }
      }
      throw new Error("Someone else saved at the same moment. Please save again.");
    },
    async upload(fileName, buffer, message) {
      const commit = await put(`${UPLOAD_DIR}/${fileName}`, buffer.toString("base64"), message);
      return { url: `/uploads/${fileName}`, commit };
    },
    // Vercel reports its build of each commit back to GitHub as a commit status
    async status(commit) {
      const res = await api(`/commits/${encodeURIComponent(commit)}/status`);
      if (!res.ok) return { state: "unknown" };
      const data = await res.json();
      const vercel = (data.statuses || []).find((s) => /vercel/i.test(s.context || ""));
      return { state: vercel ? vercel.state : "pending" };
    },
  };
}

function fileStore(root) {
  const file = path.join(root, OVERRIDES_PATH);
  const read = async () => {
    try {
      const text = await fs.readFile(file, "utf8");
      return { overrides: JSON.parse(text || "{}"), version: String(text.length) };
    } catch (e) {
      if (e.code === "ENOENT") return { overrides: {}, version: null };
      throw e;
    }
  };
  return {
    kind: "files",
    read,
    async update(change) {
      const { overrides } = await read();
      const next = change(overrides);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, `${JSON.stringify(next, null, 2)}\n`);
      return { overrides: next, commit: null };
    },
    async upload(fileName, buffer) {
      const dir = path.join(root, UPLOAD_DIR);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, fileName), buffer);
      return { url: `/uploads/${fileName}`, commit: null };
    },
    async status() {
      return { state: "success" };
    },
  };
}

export function pickStore(root = process.cwd()) {
  if (env("ADMIN_GITHUB_TOKEN", null)) return githubStore();
  if (process.env.VERCEL) return null; // a deployment without a token cannot save anywhere
  return fileStore(root);
}

/* ---------- Checks ---------- */
const json = (status, body, headers = {}) => ({ status, body, headers });
const slug = (s) =>
  String(s || "image")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "image";
// every string trimmed and capped, nothing but plain data
function clean(value, depth = 0) {
  if (depth > 8) throw new Error("Too deeply nested");
  if (typeof value === "string") return value.slice(0, 5000);
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => clean(v, depth + 1));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (!/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(k)) continue;
      out[k] = clean(v, depth + 1);
    }
    return out;
  }
  return undefined;
}
// a change must come from the admin page on this same site (no cross-site requests)
function sameOrigin(headers) {
  const origin = headers.origin;
  const host = headers["x-forwarded-host"] || headers.host;
  if (!origin) return headers["sec-fetch-site"] === "same-origin";
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- The API ---------- */
export async function handleAdmin({ method, query = {}, body = {}, headers = {} }, { root, store = pickStore(root) } = {}) {
  const secure = headers["x-forwarded-proto"] === "https";
  const signedIn = validToken(readCookie(headers.cookie, COOKIE));
  const op = method === "GET" ? query.op : body?.op;

  if (method === "GET" && op === "session") {
    return json(200, { admin: signedIn, closed: !env("ADMIN_PASSWORD", null), saving: store ? store.kind : "off" });
  }
  if (method === "POST" && !sameOrigin(headers)) return json(403, { error: "Changes can only be made from the admin page." });

  if (method === "POST" && op === "login") {
    const password = env("ADMIN_PASSWORD", null);
    if (!password) return json(503, { error: "The admin is closed: no password has been set (ADMIN_PASSWORD)." });
    if (typeof body.password !== "string" || !equal(body.password, password)) {
      await sleep(700); // slow down guessing
      return json(401, { error: "That password isn't right." });
    }
    return json(200, { ok: true }, { "Set-Cookie": cookie(makeToken(), MAX_AGE, secure) });
  }
  if (method === "POST" && op === "logout") return json(200, { ok: true }, { "Set-Cookie": cookie("", 0, secure) });

  if (!signedIn) return json(401, { error: "Please sign in again." });
  if (!store) return json(503, { error: "Saving isn't set up on this deployment yet: add ADMIN_GITHUB_TOKEN in Vercel." });

  try {
    if (method === "GET" && op === "content") {
      const { overrides } = await store.read();
      return json(200, { overrides, saving: store.kind });
    }
    if (method === "GET" && op === "status") {
      if (!query.commit) return json(400, { error: "No commit given." });
      return json(200, await store.status(String(query.commit)));
    }
    if (method === "POST" && (op === "save" || op === "restore")) {
      const section = body.section;
      if (!SECTIONS.includes(section)) return json(400, { error: "Unknown section." });
      let value;
      if (op === "save") {
        value = clean(body.value);
        if (!value || typeof value !== "object" || Array.isArray(value)) return json(400, { error: "Nothing to save." });
        if (JSON.stringify(value).length > MAX_SECTION_BYTES) return json(413, { error: "That section is too large to save." });
      }
      const label = body.label ? String(body.label).slice(0, 60) : section;
      const { overrides, commit } = await store.update((current) => {
        const next = { ...current };
        if (op === "save") next[section] = value;
        else delete next[section];
        return next;
      }, op === "save" ? `Website: update ${label}` : `Website: restore ${label} to the original`);
      return json(200, { overrides, commit });
    }
    if (method === "POST" && op === "upload") {
      const ext = IMAGE_TYPES[body.type];
      if (!ext) return json(415, { error: "Use a JPEG, PNG or WebP image." });
      const buffer = Buffer.from(String(body.data || ""), "base64");
      if (!buffer.length) return json(400, { error: "The image is empty." });
      if (buffer.length > MAX_IMAGE_BYTES) return json(413, { error: "That image is too large (3 MB at most after resizing)." });
      const fileName = `${slug(body.name)}-${randomBytes(3).toString("hex")}.${ext}`;
      return json(200, await store.upload(fileName, buffer, `Website: add image ${fileName}`));
    }
    return json(404, { error: "Unknown request." });
  } catch (e) {
    return json(500, { error: e.message || "Something went wrong while saving." });
  }
}
