// Cifrado con las funciones del propio navegador (PBKDF2 + AES-GCM).
const ITERACIONES = 600000;
const enc = new TextEncoder(), dec = new TextDecoder();

export function aB64(bytes) {
  const b = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
export const deB64 = s => Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0));
export const textoAB64 = t => aB64(enc.encode(t));

const importar = bytes => crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
export const nuevaLlave = () => aB64(crypto.getRandomValues(new Uint8Array(32)));

export async function cifrar(llaveB64, objeto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importar(deB64(llaveB64)), enc.encode(JSON.stringify(objeto)));
  return { iv: aB64(iv), ct: aB64(ct) };
}
export async function descifrar(llaveB64, caja) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(caja.iv) }, await importar(deB64(llaveB64)), deB64(caja.ct));
  return JSON.parse(dec.decode(pt));
}

async function derivar(clave, sal, iteraciones) {
  const base = await crypto.subtle.importKey("raw", enc.encode(clave.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return aB64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: deB64(sal), iterations: iteraciones }, base, 256));
}
// Guarda la llave del usuario protegida por su contraseña.
export async function protegerConClave(clave, llaveUsuario) {
  const sal = aB64(crypto.getRandomValues(new Uint8Array(16)));
  return { sal, iter: ITERACIONES, llave: await cifrar(await derivar(clave, sal, ITERACIONES), llaveUsuario) };
}
export async function abrirConClave(clave, registro) {
  return descifrar(await derivar(clave, registro.sal, registro.iter), registro.llave);
}

export function idAleatorio(n = 10) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  let r = "";
  while (r.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 248 && r.length < n) r += abc[b % 31];
  return r;
}
export const claveSugerida = () => [4, 4, 4].map(idAleatorio).join("-");
