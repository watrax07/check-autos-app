// Prueba la página en esta PC con un GitHub simulado en memoria (no toca el real).
// Uso: node pruebas/servidor-local.mjs   Llaves de prueba: admin-local y datos-local
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, sep, extname } from "node:path";
const raiz = resolve(import.meta.dirname, ".."), puerto = Number(process.env.PORT || 8765);
const repos = { "check-autos-app": new Map(), "check-datos": new Map() };
const permisos = { "admin-local": ["check-autos-app", "check-datos"], "datos-local": ["check-datos"], "admin-local-2": ["check-autos-app", "check-datos"], "datos-local-2": ["check-datos"] };
const anuladas = new Set();
const tipos = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json" };
const sha = b => createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");

createServer(async (q, r) => {
  const url = new URL(q.url, "http://x"), ruta = decodeURIComponent(url.pathname);
  const json = (c, o) => { r.writeHead(c, { "Content-Type": "application/json" }); r.end(JSON.stringify(o)); };
  const error = c => json(c, { message: `Error ${c}` });
  if (ruta.startsWith("/anular/")) { anuladas.add(ruta.slice(8)); return json(200, {}); }
  if (!ruta.startsWith("/api/")) {
    const f = resolve(raiz, "." + (ruta === "/" ? "/index.html" : ruta));
    if (!f.startsWith(raiz + sep) || f.includes(`${sep}.git`)) return error(404);
    try {
      let c = await readFile(f);
      if (ruta === "/js/config.js") c = String(c).replace("https://api.github.com", "/api");
      r.writeHead(200, { "Content-Type": tipos[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); return r.end(c);
    } catch { return error(404); }
  }
  const [, , , , repo, zona, ...resto] = ruta.split("/"), token = q.headers.authorization?.slice(7), a = repos[repo];
  if (token && (!permisos[token] || anuladas.has(token))) return error(401);
  const puede = permisos[token]?.includes(repo), crudo = q.headers.accept?.includes("raw");
  if (!a || (repo === "check-datos" && !puede)) return error(404);
  if (!zona) return json(200, { private: repo === "check-datos" });
  if (zona === "git" && resto[0] === "trees") return a.size ? json(200, { truncated: false, tree: [...a].map(([path, b]) => ({ path, type: "blob", sha: sha(b) })) }) : error(409);
  if (zona === "git" && resto[0] === "blobs") { const b = [...a.values()].find(b => sha(b) === resto[1]); return b ? r.end(b) : error(404); }
  const nombre = resto.join("/"), actual = a.get(nombre);
  if (q.method === "GET") return !actual ? error(404) : crudo ? r.end(actual) : json(200, { sha: sha(actual) });
  if (!puede) return error(403);
  let t = ""; for await (const p of q) t += p; const c = JSON.parse(t);
  if (actual && !c.sha) return error(422);
  if (actual ? c.sha !== sha(actual) : c.sha) return error(409);
  if (q.method === "DELETE") { a.delete(nombre); return json(200, {}); }
  const b = Buffer.from(c.content, "base64"); a.set(nombre, b); json(actual ? 200 : 201, { content: { sha: sha(b) } });
}).listen(puerto, "127.0.0.1", () => console.log(`Listo: http://127.0.0.1:${puerto}`));
