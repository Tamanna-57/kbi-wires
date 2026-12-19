/*
  /api/admin on Vercel: the admin panel's API (server/admin.mjs does the work).
  Needs ADMIN_PASSWORD and ADMIN_GITHUB_TOKEN set on the Vercel project (see README, "The admin panel").
*/
import { handleAdmin } from "../server/admin.mjs";

export default async function handler(req, res) {
  const out = await handleAdmin({ method: req.method, query: req.query || {}, body: req.body || {}, headers: req.headers });
  for (const [key, value] of Object.entries(out.headers)) res.setHeader(key, value);
  res.setHeader("Cache-Control", "no-store");
  res.status(out.status).json(out.body);
}
