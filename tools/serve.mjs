#!/usr/bin/env node
// Petit serveur web statique pour tester l'application (ordinateur, ou iPad sur le même Wi-Fi).
//   npm run serve            -> http://localhost:8080/app.html
//   PORT=9000 npm run serve
// Usage local uniquement : pas de HTTPS ; sur une adresse IP du réseau local, l'intégrité ne peut
// pas être vérifiée par le navigateur (bandeau d'avertissement visible). Aucune dépendance.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".md": "text/plain; charset=utf-8",
};

export function startServer({ port = 8080, host = "0.0.0.0", root = ROOT, quiet = false } = {}) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://x");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const abs = path.resolve(root, "." + rel);
      if (!abs.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      const st = await stat(abs);
      if (!st.isFile()) { res.writeHead(404).end(); return; }
      const body = await readFile(abs);
      res.writeHead(200, { "Content-Type": TYPES[path.extname(abs).toLowerCase()] || "application/octet-stream",
        "Content-Length": body.length, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("introuvable");
    }
  });
  return new Promise((resolve) => server.listen(port, host, () => {
    const p = server.address().port;
    if (!quiet) {
      console.log(`Serveur : http://localhost:${p}/app.html  (ancienne version : /annales.html)`);
      for (const list of Object.values(networkInterfaces())) for (const a of list || []) {
        if (a.family === "IPv4" && !a.internal) console.log(`  depuis l'iPad (même Wi-Fi) : http://${a.address}:${p}/app.html`);
      }
    }
    resolve({ server, port: p, close: () => new Promise((r) => server.close(r)) });
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer({ port: Number(process.env.PORT) || 8080 });
}
