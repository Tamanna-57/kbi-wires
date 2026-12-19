/*
  The content build step (registered in vite.config.mjs).

  - Fills index.html with the site's content: the page's own text, with whatever has been saved
    in /admin (content/overrides.json) laid over it. This happens at build time, so visitors get
    finished HTML with nothing extra to load.
  - Publishes the page's own text as /admin/content-defaults.json, which the admin panel edits
    against and "Restore original" returns to.
  - In the dev server, answers /api/admin itself (saving to files on disk), so the whole admin
    can be tried on a laptop before anything reaches GitHub or Vercel.
*/
import { readFileSync } from "node:fs";
import path from "node:path";
import { extract, render } from "./render.mjs";
import { mergeContent } from "../src/content/paths.js";
import { handleAdmin } from "../server/admin.mjs";

const readJson = (req, limit = 5_000_000) =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) reject(new Error("Request too large"));
      else chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });

export default function content({ root = process.cwd() } = {}) {
  const indexPath = path.join(root, "index.html");
  const overrides = () => {
    try {
      return JSON.parse(readFileSync(path.join(root, "content/overrides.json"), "utf8") || "{}");
    } catch {
      return {}; // unreadable overrides: the page as written in the code (never a broken build)
    }
  };
  const defaults = () => extract(readFileSync(indexPath, "utf8"));

  return {
    name: "kbi-content",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (path.resolve(ctx.filename) !== indexPath) return html;
        return render(html, mergeContent(extract(html), overrides()));
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "admin/content-defaults.json", source: JSON.stringify(defaults()) });
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, "http://localhost");
        if (url.pathname === "/admin/content-defaults.json") {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(defaults()));
          return;
        }
        if (url.pathname !== "/api/admin") return next();
        try {
          const body = req.method === "POST" ? await readJson(req) : {};
          const out = await handleAdmin(
            { method: req.method, query: Object.fromEntries(url.searchParams), body, headers: req.headers },
            { root },
          );
          res.statusCode = out.status;
          for (const [key, value] of Object.entries(out.headers)) res.setHeader(key, value);
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          res.end(JSON.stringify(out.body));
        } catch (e) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}
