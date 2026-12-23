// Copia en el dispositivo: borradores sin subir, fotos y caché de inspecciones.
let promesa;
function abrir() {
  return promesa ??= new Promise((ok, mal) => {
    const r = indexedDB.open("check-autos", 1);
    r.onupgradeneeded = () => ["borradores", "blobs", "fotos"].forEach(n => r.result.createObjectStore(n));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
async function op(almacen, modo, fn) {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction(almacen, modo), q = fn(t.objectStore(almacen));
    t.oncomplete = () => ok(q.result);
    t.onerror = t.onabort = () => mal(t.error);
  });
}
export const leer = (a, k) => op(a, "readonly", s => s.get(k));
export const todos = a => op(a, "readonly", s => s.getAll());
export const claves = a => op(a, "readonly", s => s.getAllKeys());
export const poner = (a, k, v) => op(a, "readwrite", s => s.put(v, k));
export const quitar = (a, k) => op(a, "readwrite", s => s.delete(k));
export const vaciar = a => op(a, "readwrite", s => s.clear());
