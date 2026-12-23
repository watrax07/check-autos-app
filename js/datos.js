import { CONFIG } from "./config.js";
import * as gh from "./github.js";
import * as local from "./local.js";
import { cifrar, descifrar, protegerConClave, abrirConClave, nuevaLlave, idAleatorio, textoAB64, aB64 } from "./cripto.js";

const { repoPagina, repoDatos, archivoAccesos } = CONFIG;
const CLAVE_SESION = "check-autos-sesion";
export let sesion = null; // {usuario, llave, id, nombre, rol, token, llaveAdmin?}
const ahora = () => new Date().toISOString();

/* ---------- Accesos: archivo público con todo su contenido cifrado ---------- */
// Sin llave GitHub permite pocas consultas por hora y por conexión, así que se usa la de la
// sesión si la hay y, como último recurso, la copia publicada junto a la página.
async function leerAccesos(token = sesion?.tokenAdmin || sesion?.token) {
  try { return JSON.parse(await gh.leerTexto(repoPagina, archivoAccesos, token)); }
  catch (e) {
    if (token && [401, 403, 404].includes(e.estado)) return leerAccesos(null); // llave renovada, vencida o sin permiso
    if (e.estado === 404) return null;
    const r = await fetch(archivoAccesos, { cache: "no-store" }).catch(() => null);
    if (r?.ok) return r.json();
    e.sinCopia = r?.status === 404;
    throw e;
  }
}
export async function estaConfigurado() {
  try { return !!(await leerAccesos()); }
  catch (e) { if (e.sinCopia) return false; throw e; } // nunca se publicó: falta configurar
}
const normalizar = u => u.trim().toLowerCase();

async function abrirSesion(accesos, usuario, llave) {
  const reg = Object.hasOwn(accesos.usuarios, usuario) && accesos.usuarios[usuario];
  if (!reg) throw new Error("sin acceso");
  const datos = await descifrar(llave, reg.caja);
  sesion = { usuario, llave, ...datos };
  if (sesion.llaveAdmin) sesion.tokenAdmin = (await descifrar(sesion.llaveAdmin, accesos.admin)).tokenAdmin;
  localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
}
export async function entrar(usuario, clave) {
  usuario = normalizar(usuario);
  const accesos = await leerAccesos();
  const reg = accesos && Object.hasOwn(accesos.usuarios, usuario) && accesos.usuarios[usuario];
  try { await abrirSesion(accesos, usuario, await abrirConClave(clave, reg)); }
  catch { throw new Error("Usuario o contraseña incorrectos."); }
}
// Reabre la sesión guardada. Si el admin quitó el acceso, se cierra.
export async function recuperarSesion() {
  let guardada;
  try { guardada = JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch { /* dato dañado */ }
  if (!guardada) return;
  let accesos;
  try { accesos = await leerAccesos(guardada.tokenAdmin || guardada.token); } catch { sesion = guardada; return; } // sin internet: se sigue trabajando
  try { await abrirSesion(accesos, guardada.usuario, guardada.llave); } catch { await salir(); }
}
export async function salir() {
  sesion = null;
  localStorage.removeItem(CLAVE_SESION);
  await local.vaciar("blobs");
  const enUso = new Set((await local.todos("borradores")).flatMap(b => b.fotos.map(f => f.id)));
  for (const k of await local.claves("fotos")) if (!enUso.has(k)) await local.quitar("fotos", k);
}

/* ---------- Administración de usuarios ---------- */
export function validarClave(c) { if (c.length < 12) throw new Error("La contraseña debe tener al menos 12 caracteres."); }
function validarUsuario(u) { if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Error("El usuario debe tener de 3 a 30 letras sin tilde, números, punto o guion."); }

async function comprobarLlaves(tokenAdmin, tokenDatos) {
  if (tokenAdmin === tokenDatos) throw new Error("Las dos llaves deben ser distintas.");
  let repo;
  try { repo = await gh.infoRepo(repoDatos, tokenDatos); }
  catch (e) { throw new Error(`Llave de datos: ${e.message}`); }
  if (!repo.private) throw new Error(`El repositorio ${repoDatos} es público. Cámbialo a privado antes de continuar.`);
  try {
    const sha = await gh.shaDe(repoDatos, "README.md", tokenDatos);
    await gh.escribir(repoDatos, "README.md", textoAB64("# Datos de Check Autos\n\nInspecciones y fotos. Este repositorio debe seguir siendo PRIVADO.\n"), "Comprobar llave de datos", { token: tokenDatos, sha });
  } catch (e) { throw new Error(`Llave de datos: ${e.message}`); }
}
const cajaDe = (u, tokenDatos, llaveAdmin) =>
  cifrar(u.llave, { id: u.id, nombre: u.nombre, rol: u.rol, token: tokenDatos, ...(u.rol === "admin" && { llaveAdmin }) });
const guardarAccesos = (accesos, mensaje, token, sha) =>
  gh.escribir(repoPagina, archivoAccesos, textoAB64(JSON.stringify(accesos, null, 1)), mensaje, { token, sha });

export async function configurar({ nombre, usuario, clave, tokenAdmin, tokenDatos }) {
  usuario = normalizar(usuario); validarUsuario(usuario); validarClave(clave);
  await comprobarLlaves(tokenAdmin, tokenDatos);
  const llaveAdmin = nuevaLlave();
  const u = { id: idAleatorio(), usuario, nombre: nombre.trim(), rol: "admin", activo: true, creado: ahora(), llave: nuevaLlave() };
  const accesos = {
    version: 1,
    usuarios: { [usuario]: { ...await protegerConClave(clave, u.llave), caja: await cajaDe(u, tokenDatos, llaveAdmin) } },
    admin: await cifrar(llaveAdmin, { tokenAdmin, tokenDatos, usuarios: [u] }),
  };
  try { await guardarAccesos(accesos, "Configurar accesos", tokenAdmin); }
  catch (e) { throw new Error(`Llave de administrador: ${e.message}`); }
  await abrirSesion(accesos, usuario, u.llave);
}

// Lee, cambia y guarda los accesos. `sha` evita pisar el cambio de otro admin.
async function cambiarAccesos(mensaje, fn, tokenNuevo) {
  const token = tokenNuevo || sesion.tokenAdmin;
  const sha = await gh.shaDe(repoPagina, archivoAccesos, token);
  const accesos = JSON.parse(await gh.leerTexto(repoPagina, archivoAccesos, token));
  const priv = await descifrar(sesion.llaveAdmin, accesos.admin);
  await fn(accesos, priv);
  accesos.admin = await cifrar(sesion.llaveAdmin, priv);
  await guardarAccesos(accesos, mensaje, token, sha);
  await abrirSesion(accesos, sesion.usuario, sesion.llave);
}
export async function listarUsuarios() {
  return (await descifrar(sesion.llaveAdmin, (await leerAccesos()).admin)).usuarios;
}
export function crearUsuario({ nombre, usuario, clave, rol }) {
  usuario = normalizar(usuario); validarUsuario(usuario); validarClave(clave);
  return cambiarAccesos("Crear usuario", async (acc, priv) => {
    if (priv.usuarios.some(x => x.usuario === usuario)) throw new Error("Ese usuario ya existe.");
    const u = { id: idAleatorio(), usuario, nombre: nombre.trim(), rol, activo: true, creado: ahora(), llave: nuevaLlave() };
    priv.usuarios.push(u);
    acc.usuarios[usuario] = { ...await protegerConClave(clave, u.llave), caja: await cajaDe(u, priv.tokenDatos, sesion.llaveAdmin) };
  });
}
// También sirve para reactivar. A los demás se les cambia la llave, lo que cierra sus sesiones abiertas.
export function cambiarClave(id, clave) {
  validarClave(clave);
  return cambiarAccesos("Cambiar contraseña", async (acc, priv) => {
    const u = priv.usuarios.find(x => x.id === id);
    if (id !== sesion.id) u.llave = nuevaLlave();
    u.activo = true;
    acc.usuarios[u.usuario] = { ...await protegerConClave(clave, u.llave), caja: await cajaDe(u, priv.tokenDatos, sesion.llaveAdmin) };
  });
}
export function desactivar(id) {
  if (id === sesion.id) throw new Error("No puedes desactivar tu propio usuario.");
  return cambiarAccesos("Desactivar usuario", async (acc, priv) => {
    const u = priv.usuarios.find(x => x.id === id);
    u.activo = false;
    delete acc.usuarios[u.usuario];
  });
}
export async function renovarLlaves(tokenAdmin, tokenDatos) {
  await comprobarLlaves(tokenAdmin, tokenDatos);
  await cambiarAccesos("Renovar llaves", async (acc, priv) => {
    Object.assign(priv, { tokenAdmin, tokenDatos });
    for (const u of priv.usuarios) if (u.activo) acc.usuarios[u.usuario].caja = await cajaDe(u, tokenDatos, sesion.llaveAdmin);
  }, tokenAdmin);
}

/* ---------- Inspecciones ---------- */
export const esAdmin = () => sesion?.rol === "admin";
const rutaInsp = i => `inspecciones/${i.tecnico.id}/${i.id}.json`;
const rutaFoto = (i, f) => `fotos/${i.id}/${f}.jpg`;

export function anotar(insp, accion) {
  const h = insp.historial, u = h[h.length - 1];
  if (accion === "editó" && u?.accion === "editó" && u.id === sesion.id && Date.now() - new Date(u.fecha) < 30 * 60000) u.fecha = ahora();
  else h.push({ fecha: ahora(), id: sesion.id, quien: sesion.nombre, accion });
}
export function nueva(fecha, plan) {
  const insp = {
    v: 2, plan, extras: [], id: idAleatorio(12), folio: `CA-${fecha.slice(2).replaceAll("-", "")}-${idAleatorio(4).toUpperCase()}`,
    tecnico: { id: sesion.id, nombre: sesion.nombre }, estado: "borrador", creada: ahora(), actualizada: ahora(), finalizada: null,
    vehiculo: { placa: "", modelo: "", anio: "", km: "", cliente: "", vin: "", motor: "", fecha },
    checks: {}, danos: [], fotos: [], dictamen: "", conclusiones: "", historial: [],
  };
  anotar(insp, "creó");
  return insp;
}
export const guardarLocal = insp => local.poner("borradores", insp.id, { ...insp, _editor: sesion.id, _pendiente: true });

async function enLotes(lista, n, fn) {
  const res = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < lista.length) { const k = i++; res[k] = await fn(lista[k]); } }));
  return res;
}
// Devuelve {lista, error}: sin conexión se muestra lo que haya en el dispositivo.
export async function listar() {
  const mios = (await local.todos("borradores")).filter(b => b._editor === sesion.id);
  const porId = new Map(); let error = null;
  try {
    const prefijo = esAdmin() ? "inspecciones/" : `inspecciones/${sesion.id}/`;
    const archivos = (await gh.listarArbol(repoDatos, sesion.token)).filter(a => a.path.startsWith(prefijo) && a.path.endsWith(".json"));
    const leidas = await enLotes(archivos, 8, async a => {
      let texto = await local.leer("blobs", a.sha);
      if (!texto) { texto = await gh.leerBlob(repoDatos, a.sha, sesion.token); await local.poner("blobs", a.sha, texto); }
      return { ...JSON.parse(texto), _sha: a.sha };
    });
    leidas.forEach(i => porId.set(i.id, i));
  } catch (e) { error = e; }
  mios.forEach(b => porId.set(b.id, b));
  return { lista: [...porId.values()].sort((a, b) => b.creada.localeCompare(a.creada)), error };
}

const limpiar = insp => JSON.stringify(insp, (k, v) => k.startsWith("_") || k === "subida" ? undefined : v, 1);

// Sube fotos nuevas y luego la ficha. `insp` puede seguir editándose mientras tanto.
export async function subir(insp, avisar = () => {}) {
  const pendientes = insp.fotos.filter(f => f.subida === false);
  for (const [n, f] of pendientes.entries()) {
    avisar(`Subiendo foto ${n + 1} de ${pendientes.length}…`);
    const blob = await local.leer("fotos", f.id);
    if (!blob) throw new Error(`La foto "${f.titulo}" ya no está en este dispositivo. Quítala y vuelve a agregarla.`);
    try { await gh.escribir(repoDatos, rutaFoto(insp, f.id), aB64(await blob.arrayBuffer()), `Foto ${insp.folio}`, { token: sesion.token }); }
    catch (e) { if (e.estado !== 422) throw e; } // 422: ya se había subido en un intento anterior
    f.subida = true;
  }
  avisar("Guardando…");
  const revision = insp._rev;
  insp.actualizada = ahora();
  const texto = limpiar(insp), ultimo = insp.historial.at(-1);
  insp._sha = await gh.escribir(repoDatos, rutaInsp(insp), textoAB64(texto), `${sesion.nombre} ${ultimo.accion} ${insp.folio}`, { token: sesion.token, sha: insp._sha });
  await local.poner("blobs", insp._sha, texto);
  insp._subida = revision;
  if (insp._rev === revision) await local.quitar("borradores", insp.id); else await guardarLocal(insp);
}
// La versión del repositorio cambió: se toma su sha para poder reemplazarla.
export async function tomarControl(insp) { insp._sha = await gh.shaDe(repoDatos, rutaInsp(insp), sesion.token); }
export async function eliminar(insp) {
  if (insp._sha) {
    await gh.borrar(repoDatos, rutaInsp(insp), insp._sha, `${sesion.nombre} eliminó ${insp.folio}`, sesion.token);
    for (const a of (await gh.listarArbol(repoDatos, sesion.token)).filter(a => a.path.startsWith(`fotos/${insp.id}/`)))
      await gh.borrar(repoDatos, a.path, a.sha, `Eliminar foto ${insp.folio}`, sesion.token);
  }
  await local.quitar("borradores", insp.id);
}
export async function fotoBlob(insp, f) {
  let b = await local.leer("fotos", f.id);
  if (!b) {
    b = new Blob([await gh.leerArchivo(repoDatos, rutaFoto(insp, f.id), sesion.token)], { type: "image/jpeg" });
    await local.poner("fotos", f.id, b);
  }
  return b;
}
// Reduce la foto para que suba rápido y respeta la orientación de la cámara.
export async function agregarFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error(`"${archivo.name}" no se puede leer. Usa una foto JPG o PNG.`); }
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.82)), id = idAleatorio(12);
    await local.poner("fotos", id, blob);
    return id;
  } finally { URL.revokeObjectURL(url); }
}
