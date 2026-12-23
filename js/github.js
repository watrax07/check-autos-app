import { CONFIG } from "./config.js";

export class ErrorGitHub extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}
const MENSAJES = {
  0: "Sin conexión a internet.",
  401: "La llave de GitHub venció o fue anulada. El administrador debe renovarla.",
  403: "GitHub no permitió la operación: faltan permisos en la llave o se alcanzó el límite de uso. Intenta en unos minutos.",
  404: "GitHub no encontró el repositorio o el archivo, o la llave no tiene acceso.",
  409: "Esta información cambió en otro dispositivo.",
};

async function pedir(ruta, { token, metodo = "GET", cuerpo, crudo } = {}) {
  const headers = { Accept: crudo ? "application/vnd.github.raw+json" : "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let r;
  try {
    r = await fetch(CONFIG.api + ruta, { method: metodo, headers, cache: "no-store", body: cuerpo && JSON.stringify(cuerpo) });
  } catch { throw new ErrorGitHub(0, MENSAJES[0]); }
  if (!r.ok) throw new ErrorGitHub(r.status, MENSAJES[r.status] || `GitHub respondió con el error ${r.status}.`);
  return r;
}

const base = repo => `/repos/${CONFIG.dueno}/${repo}`;
const seguro = ruta => ruta.split("/").map(encodeURIComponent).join("/");
const esperar = ms => new Promise(r => setTimeout(r, ms));

export const infoRepo = async (repo, token) => (await pedir(base(repo), { token })).json();
export const leerTexto = async (repo, ruta, token) => (await pedir(`${base(repo)}/contents/${seguro(ruta)}`, { token, crudo: true })).text();
export const leerArchivo = async (repo, ruta, token) => (await pedir(`${base(repo)}/contents/${seguro(ruta)}`, { token, crudo: true })).blob();
export const leerBlob = async (repo, sha, token) => (await pedir(`${base(repo)}/git/blobs/${sha}`, { token, crudo: true })).text();
export const shaDe = async (repo, ruta, token) => {
  try { return (await (await pedir(`${base(repo)}/contents/${seguro(ruta)}`, { token })).json()).sha; }
  catch (e) { if (e.estado === 404) return undefined; throw e; }
};

export async function listarArbol(repo, token) {
  try {
    const r = await (await pedir(`${base(repo)}/git/trees/HEAD?recursive=1`, { token })).json();
    if (r.truncated) console.warn("GitHub recortó el listado: hay demasiados archivos.");
    return r.tree.filter(x => x.type === "blob");
  } catch (e) { if (e.estado === 409) return []; throw e; } // repositorio vacío
}

// Dos técnicos guardando a la vez producen un 409 pasajero: se reintenta. Si el
// archivo realmente cambió, el 409 se mantiene y se informa.
async function conReintento(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) { if (e.estado !== 409 || i >= 3) throw e; await esperar(400 * 2 ** i + Math.random() * 300); }
  }
}
export const escribir = (repo, ruta, contenidoB64, mensaje, { token, sha }) => conReintento(async () =>
  (await (await pedir(`${base(repo)}/contents/${seguro(ruta)}`, { token, metodo: "PUT", cuerpo: { message: mensaje, content: contenidoB64, sha } })).json()).content.sha);
export const borrar = (repo, ruta, sha, mensaje, token) => conReintento(() =>
  pedir(`${base(repo)}/contents/${seguro(ruta)}`, { token, metodo: "DELETE", cuerpo: { message: mensaje, sha } }));
