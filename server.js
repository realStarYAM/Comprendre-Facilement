// Comprendre Facilement — petit serveur local, facultatif.
// L'application est 100 % statique : l'IA tourne dans le navigateur (WebLLM).
// Ce serveur sert seulement à tester sur l'ordinateur : npm start, puis http://localhost:3000
// En ligne, déposez index.html, sw.js (et modele-perso.json, si vous avez un modèle adapté)
// sur n'importe quel hébergement HTTPS.
//
// Fichiers servis : index.html, sw.js, modele-perso.json, et le dossier modeles/ (pour tester un modèle
// adapté hébergé soi-même). Le reste du projet (dataset, entraînement…) n'est jamais servi.

import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const MODELES = path.join(ICI, "modeles");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const FICHIERS = { "/": "index.html", "/index.html": "index.html", "/sw.js": "sw.js", "/modele-perso.json": "modele-perso.json" };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm", ".bin": "application/octet-stream", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8" };

function introuvable(res) {
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Page introuvable.");
}

http.createServer(async (req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname); } catch { return introuvable(res); }
  let fichier = FICHIERS[pathname] && path.join(ICI, FICHIERS[pathname]);
  if (!fichier && pathname.startsWith("/modeles/")) {
    const p = path.resolve(MODELES, "." + pathname.slice("/modeles".length));
    if (p.startsWith(MODELES + path.sep)) fichier = p; // jamais en dehors de modeles/
  }
  if (!fichier) return introuvable(res);
  try {
    const s = await stat(fichier);
    if (!s.isFile()) return introuvable(res);
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(fichier)] || "application/octet-stream",
      "Content-Length": s.size,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    });
    if (req.method === "HEAD") return res.end();
    createReadStream(fichier).pipe(res);
  } catch (e) {
    if (e.code === "ENOENT") return introuvable(res);
    console.error(e);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Erreur du serveur.");
  }
}).listen(PORT, HOST, () => {
  console.log(`Comprendre Facilement : http://localhost:${PORT}`);
  if (HOST === "0.0.0.0") console.log("Attention : sur un téléphone, WebGPU demande une adresse https:// (pas http://adresse-ip).");
});
